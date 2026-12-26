import { ImageResponse } from 'next/og'
import { LOGO, LOGO_DOT, LOGO_TRADE, LOGO_UP } from '@/lib/logo'
import { CORAL, INK, PAPER } from '@/lib/theme'

export const alt = 'UpTrade — see what your trading habits cost you'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

const TAGLINE = 'See what your trading habits cost you'
const SUBLINE = 'Free in beta. Your file stays in your browser.'

// Figtree to match the site. If Google Fonts can't be reached
// at build time the image still renders with the default sans.
async function loadDisplayFont(): Promise<ArrayBuffer | null> {
  try {
    const text = encodeURIComponent(TAGLINE + SUBLINE)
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
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '54px 60px 60px', background: CORAL, color: INK, fontFamily: display }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 88, lineHeight: 1, letterSpacing: -3.4, maxWidth: 1060 }}>{TAGLINE}</div>
          <div style={{ display: 'flex', marginTop: 24, fontSize: 32 }}>{SUBLINE}</div>
        </div>
        <svg width="1080" height={(1080 / LOGO.width) * LOGO.height} viewBox={`0 0 ${LOGO.width} ${LOGO.height}`}>
          <path d={LOGO_UP} fill={INK} /><circle {...LOGO_DOT} fill={PAPER} /><path d={LOGO_TRADE} fill={INK} />
        </svg>
      </div>
    ),
    {
      ...size,
      fonts: font ? [{ name: 'Figtree', data: font, style: 'normal', weight: 700 }] : undefined,
    },
  )
}
