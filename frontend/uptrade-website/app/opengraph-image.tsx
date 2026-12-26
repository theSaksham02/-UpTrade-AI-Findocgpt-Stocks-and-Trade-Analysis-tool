import { ImageResponse } from 'next/og'
import { CORAL, INK } from '@/lib/theme'

export const alt = 'UpTrade — see what your trading habits cost you'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'


const WORDMARK = 'UpTrade'
const TAGLINE = 'See what your trading habits cost you'
const SUBLINE = 'Free in beta. Your file stays in your browser.'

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
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: CORAL, color: INK, fontFamily: display }}>
        {/* The logo's line, big: steps up, one bad run down, then up again */}
        <svg width="1200" height="630" viewBox="0 0 1200 630" style={{ position: 'absolute', left: 0, top: 0 }}>
          <path d="M-20 582H610V524H740V462H850V542H930V600H1000V486H1080V396H1220" fill="none" stroke={INK} strokeWidth="26" />
        </svg>
        <div style={{ display: 'flex', flexDirection: 'column', padding: '56px 68px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <svg width="54" height="43" viewBox="0 0 24 19"><path d="M1 16h8.5V9.5h5V3H23" fill="none" stroke={INK} strokeWidth="4.2" /></svg>
            <div style={{ fontSize: 48, letterSpacing: -1.5 }}>{WORDMARK}</div>
          </div>
          <div style={{ marginTop: 46, fontSize: 104, lineHeight: 1, letterSpacing: -4, maxWidth: 1090 }}>{TAGLINE}</div>
          <div style={{ display: 'flex', marginTop: 34, fontSize: 32 }}>{SUBLINE}</div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: font ? [{ name: 'Figtree', data: font, style: 'normal', weight: 700 }] : undefined,
    },
  )
}
