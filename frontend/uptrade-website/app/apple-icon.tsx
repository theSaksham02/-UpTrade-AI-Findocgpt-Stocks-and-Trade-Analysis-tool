import { ImageResponse } from 'next/og'
import { LOGO, LOGO_DOT, LOGO_UP } from '@/lib/logo'
import { CORAL, INK, PAPER } from '@/lib/theme'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

// Same drawing as icon.svg, for phone home screens
export default function AppleIcon() {
    return new ImageResponse(
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: CORAL }}>
            <svg width="130" height={(130 / LOGO.upWidth) * LOGO.height} viewBox={`0 0 ${LOGO.upWidth} ${LOGO.height}`} style={{ marginTop: 6 }}>
                <path d={LOGO_UP} fill={INK} /><circle {...LOGO_DOT} fill={PAPER} />
            </svg>
        </div>,
        size,
    )
}
