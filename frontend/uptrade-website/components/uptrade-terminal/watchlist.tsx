'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Quote } from '@/lib/market/types'
import { price } from '@/lib/currency'
import { C, displaySymbol, fmtPct, tone } from './hooks'
import { Flash, Segmented } from './ui'

const ROW = 64

type Spark = { time: number; value: number }[]

/** Three months of daily closes for each symbol, refreshed every ten minutes */
export function useSparks(symbols: string[]) {
    const [sparks, setSparks] = useState<Record<string, Spark>>({})
    const key = symbols.join(',')
    useEffect(() => {
        let gone = false
        const load = () => {
            const all = key.split(',').filter(Boolean)
            // The route takes 12 at a time
            for (let i = 0; i < all.length; i += 12) {
                fetch(`/api/market/overview?symbols=${encodeURIComponent(all.slice(i, i + 12).join(','))}`)
                    .then((r) => (r.ok ? r.json() : null))
                    .then((d: { items: { symbol: string; spark: Spark }[] } | null) => {
                        if (!gone && d) setSparks((s) => ({ ...s, ...Object.fromEntries(d.items.map((x) => [x.symbol, x.spark])) }))
                    })
                    .catch(() => { })
            }
        }
        load()
        const id = setInterval(() => document.visibilityState === 'visible' && load(), 600_000)
        return () => { gone = true; clearInterval(id) }
    }, [key])
    return sparks
}

/** Coloured by its own three months, so a stock that is up today can still show a falling line */
function Line({ data, ink }: { data?: Spark; ink: boolean }) {
    if (!data || data.length < 2) return <span className="w-14 shrink-0" />
    const v = data.map((d) => d.value), lo = Math.min(...v), hi = Math.max(...v)
    const pts = v.map((x, i) => `${((i / (v.length - 1)) * 56).toFixed(1)},${(26 - ((x - lo) / (hi - lo || 1)) * 24).toFixed(1)}`).join(' ')
    const color = ink ? C.bg : tone(v[v.length - 1] - v[0])
    return <svg viewBox="0 0 56 28" className="h-7 w-14 shrink-0" aria-hidden><polyline className="ut-draw" pathLength={1} points={pts} fill="none" stroke={color} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" /></svg>
}

export function Watchlist({ symbols, quotes, sparks, selected, onSelect, onRemove, onAdd }: {
    symbols: string[]
    quotes: Record<string, Quote>
    sparks: Record<string, Spark>
    selected: string
    onSelect: (s: string) => void
    onRemove: (s: string) => void
    onAdd: () => void
}) {
    const [sort, setSort] = useState<'mine' | 'moves'>('mine')
    const [editing, setEditing] = useState(false)
    const order = useMemo(() => {
        const size = (s: string) => Math.abs(quotes[s.toUpperCase()]?.changePercent ?? 0)
        return sort === 'mine' ? symbols : [...symbols].sort((a, b) => size(b) - size(a))
    }, [symbols, quotes, sort])
    const at = order.indexOf(selected)
    // Keep the chosen stock in sight when it changes or the list is sorted again
    const box = useRef<HTMLDivElement>(null)
    useEffect(() => {
        const el = box.current
        if (!el || at < 0) return
        const top = at * ROW
        if (top < el.scrollTop) el.scrollTo({ top })
        else if (top + ROW > el.scrollTop + el.clientHeight) el.scrollTo({ top: top + ROW * 1.5 - el.clientHeight })
    }, [at])
    const small = 'h-9 rounded-full bg-[#242424] px-3.5 text-[14px] font-semibold transition hover:bg-[#333] active:scale-95'
    return (
        <div className="flex min-h-0 flex-1 flex-col rounded-[26px] bg-panel">
            <div className="flex items-center justify-between px-5 pb-3 pt-4">
                <h2 className="text-[22px] font-extrabold tracking-[-0.03em]">Watchlist</h2>
                <div className="flex gap-1.5">
                    <button type="button" onClick={() => setEditing((e) => !e)} aria-pressed={editing} className={`${small} ${editing ? '!bg-paper text-ink' : ''}`}>{editing ? 'Done' : 'Edit'}</button>
                    <button type="button" onClick={onAdd} className={small}>Add</button>
                </div>
            </div>
            <div className="px-3 pb-2">
                <Segmented label="Order" value={sort} onChange={setSort} itemClass="h-9 flex-1 px-3" options={[{ id: 'mine', label: 'My order' }, { id: 'moves', label: 'Biggest moves' }]} />
            </div>
            <div ref={box} className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
                {!symbols.length && <p className="px-3 py-6 text-[15px] leading-6 text-paper/75">Nothing here yet. Add a stock, fund or coin to follow it.</p>}
                <ul className="relative" style={{ height: order.length * ROW }}>
                    {at >= 0 && <li aria-hidden className="absolute inset-x-0 top-0 rounded-[18px] bg-paper transition-transform duration-300 ease-[cubic-bezier(.3,1.2,.5,1)]" style={{ height: ROW, transform: `translateY(${at * ROW}px)` }} />}
                    {/* Rendered in the saved order and moved into place, so a new sort glides */}
                    {symbols.map((s) => {
                        const q = quotes[s.toUpperCase()]
                        const on = s === selected, up = (q?.change ?? 0) >= 0
                        return (
                            <li key={s} className="absolute inset-x-0 top-0 flex items-center transition-transform duration-500 ease-[cubic-bezier(.3,1.1,.4,1)]" style={{ height: ROW, transform: `translateY(${order.indexOf(s) * ROW}px)` }}>
                                <button type="button" onClick={() => onSelect(s)} aria-current={on || undefined} className={`flex h-full min-w-0 flex-1 items-center gap-3 rounded-[18px] text-left transition-colors ${editing ? 'pl-3 pr-[108px]' : 'px-3'} ${on ? 'text-ink' : 'text-paper hover:bg-paper/10'}`}>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[16px] font-bold leading-5">{displaySymbol(s)}</span>
                                        <span className={`block truncate text-[13px] leading-5 ${on ? 'text-ink/70' : 'text-paper/65'}`}>{q?.name ?? '\u00a0'}</span>
                                    </span>
                                    {!editing && <Line data={sparks[s.toUpperCase()]} ink={on} />}
                                    {!editing && (
                                        <span className="flex w-[78px] shrink-0 flex-col items-end gap-1 tabular-nums">
                                            <span className="text-[15px] font-semibold leading-5">{q ? <Flash value={q.price}>{price(q.price, q)}</Flash> : ''}</span>
                                            {q && <span className="rounded-full px-2 py-0.5 text-[13px] font-bold leading-4 text-ink" style={{ background: up ? C.up : C.down }}>{fmtPct(q.changePercent, 2, true)}</span>}
                                        </span>
                                    )}
                                </button>
                                {editing && <button type="button" onClick={() => onRemove(s)} aria-label={`Remove ${displaySymbol(s)}`} className="absolute right-2 h-10 rounded-full bg-coral px-4 text-[14px] font-bold text-ink active:scale-95">Remove</button>}
                            </li>
                        )
                    })}
                </ul>
            </div>
        </div>
    )
}
