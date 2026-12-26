import { LOGO, LOGO_DOT, LOGO_TRADE, LOGO_UP } from '@/lib/logo'

/** "up" stands higher than "trade". `low` sets it down level, which the terminal does while its stock is down. */
export function Logo({ className = 'h-[26px]', dot = 'fill-coral', low = false }: { className?: string; dot?: string; low?: boolean }) {
    return (
        <svg viewBox={`0 0 ${LOGO.width} ${LOGO.height}`} fill="currentColor" aria-hidden className={`ut-logo w-auto overflow-visible ${className}`}>
            <g className="ut-logo-up" data-low={low || undefined}>
                <path d={LOGO_UP} />
                <circle {...LOGO_DOT} className={`ut-logo-dot ${dot}`} />
            </g>
            <path d={LOGO_TRADE} />
        </svg>
    )
}
