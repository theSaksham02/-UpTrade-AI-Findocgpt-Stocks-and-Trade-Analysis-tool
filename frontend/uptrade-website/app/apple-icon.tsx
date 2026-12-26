import { ImageResponse } from 'next/og'
import { CORAL, INK } from '@/lib/theme'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

// Same drawing as icon.svg, for phone home screens
export default function AppleIcon() {
    return new ImageResponse(
        <div style={{ width: '100%', height: '100%', display: 'flex', background: CORAL }}>
            <svg width="180" height="180" viewBox="0 0 32 32"><path d="M5 23h9v-7h5.5V9H27" fill="none" stroke={INK} strokeWidth="4.2" /></svg>
        </div>,
        size,
    )
}
