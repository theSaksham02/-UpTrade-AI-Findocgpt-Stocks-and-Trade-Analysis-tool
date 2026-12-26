// Draws the scenes in scenes.js and saves them to public/video as MP4s with a still for each.
//   node scripts/videos/render.mjs               every scene
//   node scripts/videos/render.mjs home          one scene
//   node scripts/videos/render.mjs home --stills  a few frames only, into the folder in STILLS_DIR
// Needs ffmpeg. Set CHROME_PATH to use a browser other than Playwright's own.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const here = dirname(fileURLToPath(import.meta.url)), out = join(here, '../../public/video')
const FPS = 30
const SHAPES = { wide: [1600, 900], tall: [900, 1400] }
const args = process.argv.slice(2), stills = args.includes('--stills'), only = args.filter((a) => !a.startsWith('--'))

const source = (await readFile(join(here, 'scenes.js'), 'utf8')).replace('export const SCENES', 'window.SCENES')
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })

async function open(w, h) {
    const page = await browser.newPage()
    await page.setContent(`<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@600&display=block" rel="stylesheet"><canvas width="${w}" height="${h}"></canvas>`)
    await page.evaluate(() => document.fonts.load('600 22px Figtree'))
    await page.addScriptTag({ content: source })
    const frame = (name, t, type, q) => page.evaluate(([name, t, type, q]) => {
        const cv = document.querySelector('canvas')
        window.SCENES[name].draw(cv.getContext('2d'), cv.width, cv.height, t)
        return cv.toDataURL(type, q).split(',')[1]
    }, [name, t, type, q]).then((b) => Buffer.from(b, 'base64'))
    return { page, frame }
}

const probe = await open(16, 16)
const scenes = await probe.page.evaluate(() => Object.fromEntries(Object.entries(window.SCENES).map(([k, v]) => [k, { seconds: v.seconds, still: v.still, tall: v.tall, crf: v.crf }])))
await probe.page.close()
await mkdir(out, { recursive: true })

const jobs = Object.keys(scenes).filter((n) => !only.length || only.includes(n)).flatMap((n) => Object.entries(SHAPES).map(([shape, size]) => ({ n, shape, size: (shape === 'tall' && scenes[n].tall) || size })))
await Promise.all(jobs.map(async ({ n, shape, size: [w, h] }) => {
    const { page, frame } = await open(w, h)
    if (stills) {
        for (const t of [0, 0.2, 0.45, 0.55, 0.66, 0.85]) await writeFile(join(process.env.STILLS_DIR, `${n}-${shape}-${t}.jpg`), await frame(n, t, 'image/jpeg', 0.8))
        return page.close()
    }
    const file = join(out, `${n}-${shape}.mp4`)
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-',
        '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(scenes[n].crf ?? 25), '-pix_fmt', 'yuv420p',
        '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] })
    const total = scenes[n].seconds * FPS
    // The video opens on the same frame as its still, so nothing jumps when it starts
    for (let i = 0; i < total; i++) if (!ff.stdin.write(await frame(n, (scenes[n].still + i / total) % 1, 'image/jpeg', 0.95))) await once(ff.stdin, 'drain')
    ff.stdin.end()
    const [code] = await once(ff, 'close')
    if (code) throw new Error(`ffmpeg failed on ${file}`)
    await writeFile(join(out, `${n}-${shape}.webp`), await frame(n, scenes[n].still, 'image/webp', 0.8))
    console.log(`${n}-${shape}.mp4`, `${((await stat(file)).size / 1e6).toFixed(2)} MB`)
    await page.close()
}))
await browser.close()
