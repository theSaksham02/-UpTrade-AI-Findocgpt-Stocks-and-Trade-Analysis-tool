import { ImageResponse } from 'next/og'
import { CORAL, INK } from '@/lib/theme'

export const alt = 'UpTrade — see what your trading habits cost you'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'


const WORDMARK = 'UpTrade'
const TAGLINE = 'See what your trading habits cost you.'
const SUBLINE = 'Runs in your browser · nothing uploaded · free beta'

// Figtree to match the site. If Google Fonts can't be reached
// at build time the image still renders with the default sans.
async function loadDisplayFont(): Promise<ArrayBuffer | null> {
  try {
    const text = encodeURIComponent(WORDMARK + TAGLINE + SUBLINE)
    const css = await (
      await fetch(`https://fonts.googleapis.com/css2?family=Figtree:wght@700&text=${text}`)
    ).text()
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1]
    if (!url) return null
    const res = await fetch(url)
    return res.ok ? await res.arrayBuffer() : null
  } catch {
    return null
  }
}

export default async function OpengraphImage() {
  const font = await loadDisplayFont()
  const display = font ? 'Figtree' : 'sans-serif'

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: CORAL, color: INK, padding: '64px 72px', fontFamily: display }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <svg width="60" height="48" viewBox="0 0 24 19"><path d="M1 16h8.5V9.5h5V3H23" fill="none" stroke={INK} strokeWidth="4.2" /></svg>
          <div style={{ fontSize: 52, letterSpacing: -1.5 }}>{WORDMARK}</div>
        </div>
        <div style={{ fontSize: 108, lineHeight: 1, letterSpacing: -4, maxWidth: 1000 }}>{TAGLINE}</div>
        <div style={{ display: 'flex', fontSize: 30 }}>{SUBLINE}</div>
      </div>
    ),
    {
      ...size,
      fonts: font ? [{ name: 'Figtree', data: font, style: 'normal', weight: 700 }] : undefined,
    },
  )
}
