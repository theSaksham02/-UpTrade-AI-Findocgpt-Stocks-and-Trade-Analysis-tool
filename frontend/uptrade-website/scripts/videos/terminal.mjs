// Films the real terminal for the homepage: public/video/terminal-{wide,tall}.mp4 plus a still of each.
// Needs the site running (npm run build && npx next start -p 3320) and ffmpeg.
// Usage: node scripts/videos/terminal.mjs [address]
// The page's own animations are slowed down while each frame is photographed, then played back at full speed.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const site = process.argv[2] || 'http://localhost:3320', FPS = 30, SLOW = 0.35
const out = join(dirname(fileURLToPath(import.meta.url)), '../../public/video')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH })

/** Move across the chart, so the big price follows. `k` runs from 0 to 1. */
const along = (box, from, to) => (p, k) => p.mouse.move(box.x + box.width * (from + (to - from) * k), box.y + box.height * 0.4)

// Each step: seconds on screen, what happens at its start, what moves during it
const SHOTS = {
    wide: {
        view: { viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 }, crf: 24,
        warm: ['TSLA', 'BTC-USD', 'AAPL'],
        steps: (box) => [
            { s: 1 },
            // Stop on two days, so the price can be read
            { s: 0.3, during: along(box, 0.72, 0.52) }, { s: 0.9 },
            { s: 0.3, during: along(box, 0.52, 0.22) }, { s: 0.9 },
            { s: 0.9, at: (p) => p.mouse.move(800, 5) },
            { s: 2, key: 'TSLA' },
            { s: 2, key: 'BTC-USD' },
            { s: 1.4, key: 'AAPL' },
        ],
    },
    tall: {
        view: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, crf: 25,
        warm: ['TSLA', 'BTC-USD', 'AAPL'],
        steps: () => [{ s: 1.4 }, { s: 2, key: 'TSLA' }, { s: 2, key: 'BTC-USD' }, { s: 1.4, key: 'AAPL' }],
    },
}

async function film(name, i) {
    const shot = SHOTS[name]
    const page = await (await browser.newContext({ ...shot.view, extraHTTPHeaders: { 'x-forwarded-for': `10.20.${Date.now() % 250}.${i}` } })).newPage()
    // Only the stocks in the film, in order, so one key press moves to the next
    await page.addInitScript((list) => {
        localStorage.setItem('uptrade.watchlist', JSON.stringify(list))
        localStorage.setItem('uptrade.charts', JSON.stringify(['AAPL', 'MSFT', 'NVDA', 'TSLA']))
    }, ['AAPL', 'TSLA', 'BTC-USD', 'NVDA', 'MSFT', 'AMZN', 'GOOGL', 'META', 'SPY', 'QQQ', 'ETH-USD'])
    await page.goto(`${site}/app`)
    const ready = () => page.waitForFunction(() => !/•••|Scoring/.test(document.body.innerText) && /Forecast, next/.test(document.body.innerText), null, { timeout: 30_000 })
    const go = async (key) => {
        // Arrow keys step through the list; Bitcoin back to Apple is two steps up
        const steps = { TSLA: ['ArrowDown'], 'BTC-USD': ['ArrowDown'], AAPL: ['ArrowUp', 'ArrowUp'] }[key]
        for (const k of steps) await page.keyboard.press(k)
    }
    await ready()
    for (const s of shot.warm) { await go(s); await page.waitForTimeout(400); await ready(); await page.waitForTimeout(1500) }
    const box = await page.locator('main canvas').first().boundingBox()

    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Animation.enable')
    await cdp.send('Animation.setPlaybackRate', { playbackRate: SLOW })
    const frames = []
    const began = performance.now()
    let mark = 0 // seconds of film so far
    for (const step of shot.steps(box)) {
        if (step.key) await go(step.key); else await step.at?.(page)
        const end = mark + step.s
        for (;;) {
            const t = ((performance.now() - began) / 1000) * SLOW
            if (t >= end) break
            await step.during?.(page, Math.min(1, Math.max(0, (t - mark) / step.s)))
            frames.push({ t, jpg: await page.screenshot({ type: 'jpeg', quality: 95 }) })
        }
        mark = end
    }
    const still = await page.evaluate(async (jpg) => {
        const img = Object.assign(new Image(), { src: `data:image/jpeg;base64,${jpg}` })
        await img.decode()
        const cv = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
        cv.getContext('2d').drawImage(img, 0, 0)
        return cv.toDataURL('image/webp', 0.82).split(',')[1]
    }, frames[0].jpg.toString('base64'))
    await writeFile(join(out, `terminal-${name}.webp`), Buffer.from(still, 'base64'))

    const file = join(out, `terminal-${name}.mp4`)
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(shot.crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] })
    let at = 0
    for (let n = 0; n < mark * FPS; n++) {
        while (at + 1 < frames.length && frames[at + 1].t <= n / FPS) at++
        if (!ff.stdin.write(frames[at].jpg)) await once(ff.stdin, 'drain')
    }
    ff.stdin.end()
    const [code] = await once(ff, 'close')
    if (code) throw new Error(`ffmpeg failed on ${file}`)
    console.log(name, `${mark}s, ${frames.length} frames photographed, ${((await stat(file)).size / 1e6).toFixed(2)} MB`)
}
await Promise.all(Object.keys(SHOTS).map(film))
await browser.close()
