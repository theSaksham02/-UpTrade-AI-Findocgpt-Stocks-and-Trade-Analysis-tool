'use client'

import { fmtPct, fmtPrice, tone, useQuotes } from './hooks'

// The wider market in one line: US, India, commodities, coins and the two currencies the site converts to
const WORLD: [string, string][] = [
    ['^GSPC', 'S&P 500'], ['^IXIC', 'Nasdaq'], ['^DJI', 'Dow'], ['^NSEI', 'Nifty 50'], ['^BSESN', 'Sensex'], ['^VIX', 'VIX'],
    ['GC=F', 'Gold'], ['CL=F', 'Oil'], ['BTC-USD', 'Bitcoin'], ['ETH-USD', 'Ether'], ['EURUSD=X', 'Euro in dollars'], ['INR=X', 'Dollar in rupees'],
]
const SYMBOLS = WORLD.map(([s]) => s)

/** A strip that never stops moving. It pauses under the mouse, and each name opens its chart. */
export function Tape({ onPick }: { onPick: (s: string) => void }) {
    const quotes = useQuotes(SYMBOLS, 60000)
    const items = WORLD.filter(([s]) => quotes[s])
    if (!items.length) return <div className="h-11 shrink-0" />
    const run = (copy: boolean) => (
        <div aria-hidden={copy || undefined} className="flex shrink-0">
            {items.map(([s, name]) => (
                <button key={s} type="button" tabIndex={copy ? -1 : 0} onClick={() => onPick(s)} className="flex h-11 items-center gap-2 whitespace-nowrap px-5 text-[15px] font-semibold hover:text-yellow">
                    {name}<span className="tabular-nums text-paper/70">{fmtPrice(quotes[s].price)}</span>
                    <span className="tabular-nums" style={{ color: tone(quotes[s].change) }}>{fmtPct(quotes[s].changePercent, 2, true)}</span>
                </button>
            ))}
        </div>
    )
    return (
        <nav aria-label="World markets" className="ut-tape h-11 shrink-0 overflow-hidden">
            <div className="flex w-max">{run(false)}{run(true)}</div>
        </nav>
    )
}
