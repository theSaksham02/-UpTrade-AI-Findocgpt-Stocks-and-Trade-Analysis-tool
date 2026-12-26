'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import type { Quote } from '@/lib/market/types'
import { price } from '@/lib/currency'
import { displaySymbol, fmtPct, useApi, useQuotes } from '@/components/uptrade-terminal/hooks'
import { QuoteCard, SkeletonCard, type OverviewItem, type ScanItem } from './market-widgets'
import { LINK, PageHero, TITLE, WIDE, YELLOW } from './page-hero'

const INDICES = ['^GSPC', '^NDX', '^DJI', '^RUT', '^VIX', 'BTC-USD']

// Equal-weight sectors (no market-cap feed) — tiles are sized by sector, coloured by today's move
const SECTORS: { name: string; symbols: string[] }[] = [
    { name: 'Technology', symbols: ['AAPL', 'MSFT', 'NVDA', 'AVGO', 'ORCL', 'AMD', 'CRM', 'ADBE'] },
    { name: 'Communication', symbols: ['GOOGL', 'META', 'NFLX', 'DIS'] },
    { name: 'Consumer', symbols: ['AMZN', 'TSLA', 'HD', 'MCD', 'COST', 'WMT', 'NKE'] },
    { name: 'Financials', symbols: ['JPM', 'V', 'MA', 'BAC', 'GS'] },
    { name: 'Health care', symbols: ['LLY', 'UNH', 'JNJ', 'MRK', 'ABBV'] },
    { name: 'Industrials', symbols: ['CAT', 'GE', 'BA'] },
    { name: 'Energy', symbols: ['XOM', 'CVX'] },
]
const UNIVERSE = SECTORS.flatMap((s) => s.symbols)
const CRYPTO = ['BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD', 'BNB-USD', 'DOGE-USD', 'ADA-USD', 'AVAX-USD']
const SCAN = ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'AVGO', 'JPM', 'LLY', 'XOM', 'COST', 'NFLX', 'AMD', 'BTC-USD', 'ETH-USD']

const FLAT = '#2a2a2a'
const strength = (pct: number) => 0.25 + 0.75 * Math.min(1, Math.abs(pct) / 3)

// Diverging scale in the site's coral and green, strongest at ±3%
function heatColor(pct: number) {
    if (Math.abs(pct) < 0.12) return FLAT
    return `rgba(${pct > 0 ? '31,203,114' : '255,111,89'},${strength(pct).toFixed(2)})`
}
// White reads on the dark tiles, black on the bright ones
const heatText = (pct: number) => (strength(pct) > (pct > 0 ? 0.66 : 0.74) ? 'text-ink' : 'text-paper')

function Heatmap({ quotes }: { quotes: Record<string, Quote> }) {
    return (
        <div className="grid grid-cols-2 gap-x-3 gap-y-2 md:grid-cols-4 lg:grid-cols-6">
            {SECTORS.map((sec) => (
                <div key={sec.name} className={`flex flex-col gap-1 ${sec.symbols.length >= 4 ? 'col-span-2' : ''}`}>
                    <div className="px-1 pt-3 text-[15px] font-semibold">{sec.name}</div>
                    <div className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-1">
                        {sec.symbols.map((s) => {
                            const q = quotes[s]
                            return (
                                <Link
                                    key={s}
                                    href={`/app?symbol=${s}`}
                                    title={q ? `${q.name}: ${price(q.price, q)} (${fmtPct(q.changePercent, 2, true)})` : s}
                                    className={`flex min-h-[72px] flex-col items-center justify-center rounded-lg px-1 text-center transition-[filter] hover:brightness-125 ${q ? heatText(q.changePercent) : 'text-paper'}`}
                                    style={{ background: q ? heatColor(q.changePercent) : 'rgba(255,255,255,0.04)' }}
                                >
                                    <span className="font-semibold">{s}</span>
                                    <span className="text-[13px] tabular-nums">{q ? fmtPct(q.changePercent, 2, true) : '…'}</span>
                                </Link>
                            )
                        })}
                    </div>
                </div>
            ))}
        </div>
    )
}

function MoverList({ title, rows }: { title: string; rows: Quote[] }) {
    return (
        <div>
            <h3 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h3>
            <ul className="mt-4">
                {rows.map((q) => (
                    <li key={q.symbol} className="border-t border-paper/15">
                        <Link href={`/app?symbol=${encodeURIComponent(q.symbol)}`} className="flex items-center justify-between gap-3 py-3.5 hover:text-yellow">
                            <span className="min-w-0">
                                <span className="block font-semibold">{displaySymbol(q.symbol)}</span>
                                <span className="block truncate text-sm text-paper/70">{q.name}</span>
                            </span>
                            <span className="shrink-0 text-right tabular-nums">
                                <span className={`block font-semibold ${q.changePercent >= 0 ? 'text-green' : 'text-coral'}`}>{fmtPct(q.changePercent, 2, true)}</span>
                                <span className="block text-sm text-paper/70">{price(q.price, q)}</span>
                            </span>
                        </Link>
                    </li>
                ))}
                {!rows.length && Array.from({ length: 6 }).map((_, i) => <li key={i} className="border-t border-paper/15 py-3.5"><div className="h-11 animate-pulse rounded-lg bg-paper/[0.06]" /></li>)}
            </ul>
        </div>
    )
}

const STANCE = { Bullish: ['text-green', 'bg-green'], Bearish: ['text-coral', 'bg-coral'], Neutral: ['text-paper', 'bg-paper'] } as const

/** One line per symbol, best score first */
function ScanList({ items, failed }: { items?: ScanItem[]; failed: boolean }) {
    if (!items && failed) return <p className="mt-8 border-t border-paper/15 py-6 text-lg text-paper/80">The scores didn’t load. Refresh the page to try again.</p>
    if (!items) return <div className="mt-8 grid gap-x-16 md:grid-cols-2">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="border-t border-paper/15 py-4"><div className="h-12 animate-pulse rounded-lg bg-paper/[0.06]" /></div>)}</div>
    return (
        <ol className="mt-8 grid gap-x-16 md:grid-cols-2">
            {items.map((r) => (
                <li key={r.symbol} className="border-t border-paper/15">
                    <Link href={`/app?symbol=${encodeURIComponent(r.symbol)}`} className="group grid grid-cols-[56px_1fr_auto] items-center gap-4 py-4">
                        <span className="font-display text-[34px] leading-none tabular-nums">{r.score}</span>
                        <span className="min-w-0">
                            <span className="flex items-baseline gap-2"><span className="font-semibold group-hover:text-yellow">{displaySymbol(r.symbol)}</span><span className={`text-sm ${STANCE[r.stance][0]}`}>{r.stance}</span></span>
                            <span aria-hidden className="mt-2 block h-2 overflow-hidden rounded-full bg-paper/15"><span className={`block h-full rounded-full ${STANCE[r.stance][1]}`} style={{ width: `${r.score}%` }} /></span>
                        </span>
                        <span className="w-[92px] text-right text-sm"><span className="block font-semibold">{r.signal}</span><span className="block tabular-nums text-paper/70">{fmtPct(r.projectedChangePct, 1, true)}</span></span>
                    </Link>
                </li>
            ))}
        </ol>
    )
}

export function Markets() {
    const indices = useApi<{ items: OverviewItem[] }>(`/api/market/overview?symbols=${encodeURIComponent(INDICES.join(','))}`, 60000)
    const quotes = useQuotes(UNIVERSE, 30000)
    const crypto = useQuotes(CRYPTO, 30000)
    const scan = useApi<{ items: ScanItem[]; disclaimer: string }>(`/api/model/scan?symbols=${encodeURIComponent(SCAN.join(','))}`)

    const sorted = useMemo(() => Object.values(quotes).sort((a, b) => b.changePercent - a.changePercent), [quotes])
    const breadth = sorted.length ? sorted.filter((q) => q.changePercent > 0).length / sorted.length : null

    return (
        <div className="bg-ink text-paper">
            <PageHero video="markets" size="half" title="Markets">
                <p className="mt-6 max-w-md text-lg leading-8 text-paper/85 md:text-xl">Today’s moves across indices, large companies and crypto. Click any symbol to open its chart.</p>
                <Link href="/app" className={`mt-8 ${YELLOW}`}>Open the terminal</Link>
            </PageHero>

            <div className={`${WIDE} pb-24 pt-12 md:pt-16`}>
                <h2 className="sr-only">Indices</h2>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
                    {indices.data?.items?.length ? indices.data.items.map((it) => <QuoteCard key={it.symbol} item={it} />) : INDICES.map((s) => <SkeletonCard key={s} />)}
                </div>

                <section className="mt-20 md:mt-28">
                    <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
                        <h2 className={TITLE}>Large-cap heatmap</h2>
                        {breadth != null && (
                            <div className="pb-2">
                                <div className="text-lg"><strong className="font-semibold">{Math.round(breadth * 100)}%</strong> of these are up today</div>
                                <div aria-hidden className="mt-2 flex h-2.5 w-64 overflow-hidden rounded-full bg-coral"><div className="h-full bg-green" style={{ width: `${breadth * 100}%` }} /></div>
                            </div>
                        )}
                    </div>
                    <div className="mt-6"><Heatmap quotes={quotes} /></div>
                    <div className="mt-4 flex items-center justify-end gap-2.5 text-sm tabular-nums text-paper/70">
                        <span>−3%</span>
                        <div aria-hidden className="h-2.5 w-40 rounded-full" style={{ background: `linear-gradient(90deg, ${heatColor(-3)}, ${heatColor(-1)}, ${FLAT}, ${heatColor(1)}, ${heatColor(3)})` }} />
                        <span>+3%</span>
                    </div>
                </section>

                <section className="mt-20 grid gap-x-14 gap-y-14 md:mt-28 lg:grid-cols-3">
                    <MoverList title="Top gainers" rows={sorted.slice(0, 6)} />
                    <MoverList title="Top losers" rows={sorted.slice(-6).reverse()} />
                    <MoverList title="Crypto" rows={CRYPTO.slice(0, 6).flatMap((s) => (crypto[s] ? [crypto[s]] : []))} />
                </section>

                <section id="scan" className="mt-20 scroll-mt-24 md:mt-28">
                    <h2 className={TITLE}>What our model says</h2>
                    <p className="mt-5 max-w-2xl text-lg leading-8 text-paper/80">Each symbol gets a score out of 100, highest first. On the right is the model’s 30-day signal and the change it projects. It can be wrong, and <Link href="/docs#model" className={LINK}>the docs explain how it works</Link>.</p>
                    <ScanList items={scan.data?.items} failed={!!scan.error} />
                    <p className="mt-6 text-[15px] text-paper/70">Model output for research only. Not financial advice.</p>
                </section>
            </div>
        </div>
    )
}
