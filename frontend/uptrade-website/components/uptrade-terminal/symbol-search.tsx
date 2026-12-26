'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { SearchResult } from '@/lib/market/types'

const POPULAR: SearchResult[] = [
    { symbol: 'AAPL', name: 'Apple Inc.', exchange: 'NASDAQ', type: 'EQUITY' },
    { symbol: 'NVDA', name: 'NVIDIA Corporation', exchange: 'NASDAQ', type: 'EQUITY' },
    { symbol: 'TSLA', name: 'Tesla, Inc.', exchange: 'NASDAQ', type: 'EQUITY' },
    { symbol: 'MSFT', name: 'Microsoft Corporation', exchange: 'NASDAQ', type: 'EQUITY' },
    { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust', exchange: 'NYSEArca', type: 'ETF' },
    { symbol: 'QQQ', name: 'Invesco QQQ Trust', exchange: 'NASDAQ', type: 'ETF' },
    { symbol: 'BTC-USD', name: 'Bitcoin USD', exchange: 'CCC', type: 'CRYPTOCURRENCY' },
    { symbol: 'ETH-USD', name: 'Ethereum USD', exchange: 'CCC', type: 'CRYPTOCURRENCY' },
    { symbol: '^GSPC', name: 'S&P 500', exchange: 'SNP', type: 'INDEX' },
]

const TYPE_LABEL: Record<string, string> = { EQUITY: 'stock', ETF: 'fund', CRYPTOCURRENCY: 'crypto', INDEX: 'index', MUTUALFUND: 'fund', CURRENCY: 'forex', FUTURE: 'futures' }

export default function SymbolSearch({ open, onClose, onPick, seed = '', title = 'Symbol Search' }: {
    open: boolean
    seed?: string
    onClose: () => void
    onPick: (symbol: string) => void
    title?: string
}) {
    const [q, setQ] = useState('')
    const [results, setResults] = useState<SearchResult[]>(POPULAR)
    // The query `results` belong to; while a newer query is loading we filter locally
    const [resultsFor, setResultsFor] = useState('')
    const [idx, setIdx] = useState(0)
    const inputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        if (open) {
            setQ(seed)
            setResults(POPULAR)
            setResultsFor('')
            setIdx(0)
            setTimeout(() => inputRef.current?.focus(), 0)
        }
    }, [open, seed])

    useEffect(() => {
        const query = q.trim()
        if (!query) return
        const ctrl = new AbortController()
        const id = setTimeout(async () => {
            try {
                const res = await fetch(`/api/market/search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal })
                const body = await res.json()
                setResults(body.quotes || [])
                setResultsFor(query)
                setIdx(0)
            } catch { }
        }, 200)
        return () => { clearTimeout(id); ctrl.abort() }
    }, [q])

    // What the list shows (and what Enter picks): popular when empty, server results for the
    // current query, or — until those arrive — known symbols that match what's typed so far.
    const shown = useMemo(() => {
        const query = q.trim()
        if (!query) return POPULAR
        if (resultsFor === query) return results
        const needle = query.toLowerCase()
        const seen = new Set<string>()
        return [...results, ...POPULAR].filter((r) => {
            if (seen.has(r.symbol)) return false
            seen.add(r.symbol)
            return r.symbol.toLowerCase().startsWith(needle) || r.name.toLowerCase().includes(needle)
        })
    }, [q, results, resultsFor])

    useEffect(() => setIdx(0), [shown])

    if (!open) return null

    const pick = (s: string) => { onPick(s); onClose() }

    return (
        <div className="ut-term ut-fade fixed inset-0 z-[100] flex items-start justify-center bg-ink/75 sm:px-4 sm:pt-[9vh]" onMouseDown={onClose}>
            <div role="dialog" aria-modal aria-label={title} className="ut-pop flex w-full max-w-[640px] flex-col overflow-hidden bg-[#161616] text-paper max-sm:h-full sm:max-h-[76vh] sm:rounded-[30px]" onMouseDown={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-3 px-5 pb-3 pt-5">
                    <input
                        ref={inputRef}
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Escape') onClose()
                            else if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(shown.length - 1, i + 1)) }
                            else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)) }
                            else if (e.key === 'Enter') {
                                const r = shown[idx]
                                if (r) pick(r.symbol)
                                else if (q.trim()) pick(q.trim().toUpperCase())
                            }
                        }}
                        aria-label="Search stocks, funds, coins and indices"
                        placeholder={title === 'Add to watchlist' ? 'Add what?' : 'Search'}
                        className="min-w-0 flex-1 bg-transparent text-[34px] font-extrabold tracking-[-0.04em] text-paper caret-yellow outline-none placeholder:text-paper/50"
                    />
                    <button type="button" onClick={onClose} className="h-10 shrink-0 rounded-full bg-[#2b2b2b] px-4 text-[15px] font-semibold hover:bg-[#3a3a3a]">Close</button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
                    {!q.trim() && <p className="px-3 pb-1 text-[15px] font-semibold text-paper/65">Popular</p>}
                    {shown.map((r, i) => (
                        <button
                            key={r.symbol}
                            type="button"
                            onMouseEnter={() => setIdx(i)}
                            onClick={() => pick(r.symbol)}
                            className={`flex w-full items-center gap-4 rounded-[18px] px-3 py-3 text-left ${i === idx ? 'bg-yellow text-ink' : 'text-paper'}`}
                        >
                            <span className="w-[92px] shrink-0 truncate text-[17px] font-extrabold tracking-[-0.02em]">{r.symbol}</span>
                            <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{r.name}</span>
                            <span className="hidden shrink-0 text-[13px] font-medium opacity-75 sm:block">{TYPE_LABEL[r.type] || r.type.toLowerCase()}, {r.exchange}</span>
                        </button>
                    ))}
                    {q.trim() && !shown.length && <p className="px-3 py-6 text-[17px] font-semibold">Nothing matches “{q}”</p>}
                </div>
            </div>
        </div>
    )
}
