'use client'

import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import type { Candle, Interval, Quote } from '@/lib/market/types'
import { price } from '@/lib/currency'
import { C, displaySymbol, fmtCompact, fmtPct } from './hooks'
import { Roll } from './ui'

/** The bar under someone's finger or mouse on the chart, and the one before it */
export type Scrub = { bar: Candle; prev?: Candle } | null
export type ScrubRef = MutableRefObject<((s: Scrub) => void) | null>

const when = (t: number, interval: Interval) => new Date(t * 1000).toLocaleString('en-US', /[mh]$/.test(interval)
    ? { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

function Range({ label, lo, hi, at, quote }: { label: string; lo: number | null; hi: number | null; at: number; quote: Quote }) {
    if (lo == null || hi == null || hi <= lo) return null
    const pct = Math.min(100, Math.max(0, ((at - lo) / (hi - lo)) * 100))
    // Past ten thousand the cents only take up room
    const end = (v: number) => (hi >= 10000 ? price(Math.round(v), quote).replace(/\.00$/, '') : price(v, quote))
    return (
        <div>
            <div className="flex justify-between gap-3 whitespace-nowrap text-[13px] font-semibold leading-4 tabular-nums"><span>{label}</span><span>{end(lo)} to {end(hi)}</span></div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-ink/20"><div className="h-full rounded-full bg-ink transition-[width] duration-700 ease-out" style={{ width: `max(10px, ${pct}%)` }} /></div>
        </div>
    )
}

/**
 * The big price, sized by its length so a coin in rupees fits as well as a share in dollars. Its colour is the day: green when the stock is up, coral when it is down.
 * Swipe it to move through the watchlist; move along the chart and it shows the price at that point.
 */
export function PriceSlab({ symbol, quote, interval, list, onStep, scrubRef, small }: {
    symbol: string
    quote?: Quote
    interval: Interval
    list: string[]
    onStep: (by: 1 | -1) => void
    scrubRef: ScrubRef
    small?: boolean
}) {
    const [scrub, setScrub] = useState<Scrub>(null)
    useEffect(() => {
        scrubRef.current = setScrub
        return () => { scrubRef.current = null }
    }, [scrubRef])
    useEffect(() => setScrub(null), [symbol, interval])

    const color = !quote ? C.raised : quote.change >= 0 ? C.up : C.down
    // The colour being swept away stays underneath until the new one has covered it
    const under = useRef(color)
    useEffect(() => {
        const id = setTimeout(() => { under.current = color }, 700)
        return () => clearTimeout(id)
    }, [color, symbol])

    const body = useRef<HTMLDivElement>(null)
    const start = useRef<{ x: number; y: number } | null>(null)
    const slide = (x: number, ease = false) => {
        if (!body.current) return
        body.current.style.transition = ease ? 'transform .35s cubic-bezier(.3,1.35,.5,1)' : 'none'
        body.current.style.transform = x ? `translateX(${x}px)` : ''
    }

    const at = scrub ? scrub.bar.close : quote?.price
    const change = scrub ? (scrub.prev ? scrub.bar.close - scrub.prev.close : 0) : quote?.change ?? 0
    const pct = scrub ? (scrub.prev ? (change / scrub.prev.close) * 100 : 0) : quote?.changePercent ?? 0
    const shown = quote && at != null ? price(at, quote) : null
    const here = list.indexOf(symbol)
    const ink = quote ? 'text-ink' : 'text-paper'

    return (
        <section
            aria-label={`${displaySymbol(symbol)} price`}
            className={`relative shrink-0 touch-pan-y overflow-hidden rounded-[26px] ${ink}`}
            style={{ background: under.current }}
            onTouchStart={(e) => { start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }}
            onTouchMove={(e) => {
                if (!start.current) return
                const dx = e.touches[0].clientX - start.current.x, dy = e.touches[0].clientY - start.current.y
                if (Math.abs(dx) > Math.abs(dy)) slide(dx * 0.45)
            }}
            onTouchEnd={(e) => {
                const s = start.current
                start.current = null
                slide(0, true)
                if (!s) return
                const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y
                if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) onStep(dx < 0 ? 1 : -1)
            }}
            onTouchCancel={() => { start.current = null; slide(0, true) }}
        >
            <span key={`a${symbol}${color}`} aria-hidden className="ut-wipe bg-ink" />
            <span key={`b${symbol}${color}`} aria-hidden className="ut-wipe" style={{ background: color, animationDelay: '110ms' }} />

            {list.length > 1 && (
                <div aria-hidden className={`relative flex gap-1 px-5 pt-3 lg:hidden ${small ? 'hidden' : ''}`}>
                    {list.map((s, i) => <span key={s} className={`h-1 flex-1 rounded-full bg-current transition-opacity ${i === here ? '' : 'opacity-25'}`} />)}
                </div>
            )}

            <div ref={body} className={`relative flex flex-wrap items-end justify-between gap-x-8 gap-y-3 px-5 lg:flex-nowrap lg:px-7 lg:py-5 ${small ? 'py-3' : 'pb-4 pt-3'}`}>
                <div className={`min-w-0 max-lg:w-full ${small ? 'max-lg:flex max-lg:items-baseline max-lg:gap-3' : ''}`}>
                    <h1 className="truncate text-[17px] font-bold leading-6 lg:text-[19px]">
                        {small && <span className="sm:hidden">{displaySymbol(symbol)}</span>}
                        <span className={small ? 'max-sm:hidden' : ''}>{quote ? <>{quote.name} <span className="font-semibold opacity-75">{displaySymbol(symbol)}</span></> : displaySymbol(symbol)}</span>
                    </h1>
                    {small && quote && <span className="ml-auto shrink-0 text-[15px] font-bold tabular-nums lg:hidden">{fmtPct(pct, 2, true)}</span>}
                    <div style={{ '--n': Math.max(7, shown?.length ?? 0) } as React.CSSProperties} className={`font-extrabold leading-none tracking-[-0.055em] lg:mt-1.5 lg:text-[length:min(6.4vw,52vw/var(--n),96px)] ${small ? 'max-lg:text-[30px]' : 'mt-1.5 max-lg:text-[length:min(17.5vw,165vw/var(--n),96px)]'}`}>
                        {shown ? <Roll text={shown} /> : <span className="opacity-30"><span className="sr-only">Loading</span><span aria-hidden>•••.••</span></span>}
                    </div>
                </div>

                {quote && (
                    <div className={`flex w-full flex-col gap-3 lg:w-[min(340px,38%)] lg:shrink-0 ${small ? 'max-lg:hidden' : ''}`}>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 lg:justify-end">
                            <span className="rounded-full bg-ink px-4 py-2 text-[17px] font-bold leading-none tabular-nums text-paper">
                                {change >= 0 ? '▲' : '▼'} {price(Math.abs(change), quote, at)} <span className="ml-1">{fmtPct(pct, 2, true)}</span>
                            </span>
                            <span className="text-[13px] font-semibold lg:hidden">{scrub ? when(scrub.bar.time, interval) : 'today'}</span>
                        </div>
                        {scrub ? (
                            <div className="hidden text-right text-[15px] font-semibold leading-6 tabular-nums lg:block lg:h-[72px]">
                                <div>{when(scrub.bar.time, interval)}</div>
                                <div>Open {price(scrub.bar.open, quote)}, close {price(scrub.bar.close, quote)}</div>
                                <div>High {price(scrub.bar.high, quote)}, low {price(scrub.bar.low, quote)}</div>
                            </div>
                        ) : (
                            <div className="hidden flex-col gap-2 lg:flex lg:h-[72px]" title={`Volume ${fmtCompact(quote.volume)} · ${quote.exchange}`}>
                                <Range label="Today" lo={quote.dayLow} hi={quote.dayHigh} at={quote.price} quote={quote} />
                                <Range label="52 weeks" lo={quote.fiftyTwoWeekLow} hi={quote.fiftyTwoWeekHigh} at={quote.price} quote={quote} />
                            </div>
                        )}
                    </div>
                )}
            </div>
        </section>
    )
}
