'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Plus, X } from 'lucide-react'
import { displayName, useSession } from '@/components/auth/use-session'
import { useWatchlistSync, type SyncState } from '@/components/uptrade-terminal/use-watchlist-sync'
import { price } from '@/lib/currency'
import { displaySymbol, fmtPct, useApi, useLocalStorage } from '@/components/uptrade-terminal/hooks'
import SymbolSearch from '@/components/uptrade-terminal/symbol-search'
import { Sparkline, type OverviewItem, type ScanItem } from './market-widgets'
import { CORAL, GREEN, PAPER } from '@/lib/theme'
import { EquityChart } from './charts'
import { LINK, PageBand, PILL, WIDE, YELLOW } from './page-hero'

// Same key as the terminal, so both pages share one watchlist
const DEFAULT_WATCHLIST = ['AAPL', 'MSFT', 'NVDA', 'TSLA', 'AMZN', 'GOOGL', 'META', 'SPY', 'QQQ', 'BTC-USD', 'ETH-USD']

const SYNC_NOTE: Record<SyncState, string> = {
    off: 'Saved in this browser',
    loading: 'Loading your account…',
    synced: 'Synced to your account',
    saving: 'Saving…',
    error: 'Couldn’t sync — changes kept in this browser',
}

const pctClass = (v: number) => (v >= 0 ? 'text-green' : 'text-coral')

function Stat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: string }) {
    return (
        <div>
            <dt className="text-[15px] text-paper/75">{label}</dt>
            <dd className={`mt-1 font-display text-[36px] leading-none md:text-[44px] ${tone ?? 'text-paper'}`}>{value}</dd>
            {sub && <dd className="mt-2 text-[15px] leading-6 text-paper/75">{sub}</dd>}
        </div>
    )
}

const UNAVAILABLE = 'Market data is temporarily unavailable.'

type NewsResp = { items: { title: string; publisher: string; link: string; time: number; label: string }[] }

function HoldingsNews({ symbols }: { symbols: string[] }) {
    // Headlines for the first two names on the list (each is one feed request)
    const a = useApi<NewsResp>(symbols[0] ? `/api/model/sentiment?symbol=${encodeURIComponent(symbols[0])}` : null, 300000)
    const b = useApi<NewsResp>(symbols[1] ? `/api/model/sentiment?symbol=${encodeURIComponent(symbols[1])}` : null, 300000)
    const items = useMemo(() => {
        const seen = new Set<string>()
        return [...(a.data?.items ?? []).map((n) => ({ ...n, sym: symbols[0] })), ...(b.data?.items ?? []).map((n) => ({ ...n, sym: symbols[1] }))]
            .filter((n) => (seen.has(n.title) ? false : (seen.add(n.title), true)))
            .sort((x, y) => y.time - x.time)
            .slice(0, 8)
    }, [a.data, b.data, symbols])
    const ago = (t: number) => {
        const s = Date.now() / 1000 - t
        return s < 3600 ? `${Math.max(1, Math.round(s / 60))}m` : s < 86400 ? `${Math.round(s / 3600)}h` : `${Math.round(s / 86400)}d`
    }
    return (
        <ul>
            {items.map((n, i) => (
                <li key={i} className="border-t border-paper/15">
                    <a href={n.link} target="_blank" rel="noopener noreferrer" className="group flex gap-3 py-3.5">
                        <span className="w-14 shrink-0 text-[15px] font-semibold leading-6">{displaySymbol(n.sym)}</span>
                        <span className="flex-1 text-[15px] leading-6 text-paper/85 group-hover:text-yellow">{n.title}</span>
                        <span className="w-8 shrink-0 text-right text-sm leading-6 text-paper/70">{ago(n.time)}</span>
                    </a>
                </li>
            ))}
            {!a.data && !a.error && symbols.length > 0 && Array.from({ length: 4 }).map((_, i) => <li key={i} className="my-3 h-5 animate-pulse rounded-lg bg-paper/[0.06]" />)}
            {a.data && !items.length && <li className="py-3 text-sm text-paper/70">No recent headlines.</li>}
            {!a.data && a.error && <li className="py-3 text-sm text-paper/70">{UNAVAILABLE}</li>}
        </ul>
    )
}

export function ClientDashboard() {
    const session = useSession()
    const [watchlist, setWatchlist] = useLocalStorage<string[]>('uptrade.watchlist', DEFAULT_WATCHLIST)
    const syncState = useWatchlistSync(session.user, watchlist, setWatchlist)
    const [searchOpen, setSearchOpen] = useState(false)

    // The overview and scan endpoints cap at 12 / 16 symbols
    const top = watchlist.slice(0, 12)
    const key = top.join(',')
    const overview = useApi<{ items: OverviewItem[] }>(key ? `/api/market/overview?symbols=${encodeURIComponent(key)}` : null, 60000)
    const scan = useApi<{ items: ScanItem[] }>(key ? `/api/model/scan?symbols=${encodeURIComponent(key)}` : null)

    const rows = useMemo(() => {
        const ov = new Map((overview.data?.items ?? []).map((i) => [i.symbol, i]))
        const sc = new Map((scan.data?.items ?? []).map((i) => [i.symbol, i]))
        return top.map((s) => ({ symbol: s, ov: ov.get(s.toUpperCase()), sc: sc.get(s.toUpperCase()) }))
    }, [overview.data, scan.data, key]) // eslint-disable-line react-hooks/exhaustive-deps

    const quoted = rows.filter((r) => r.ov)
    const advancing = quoted.filter((r) => r.ov!.quote.changePercent > 0).length
    const avgDay = quoted.length ? quoted.reduce((a, r) => a + r.ov!.quote.changePercent, 0) / quoted.length : null
    const sortedDay = [...quoted].sort((a, b) => b.ov!.quote.changePercent - a.ov!.quote.changePercent)
    const best = sortedDay[0], worst = sortedDay[sortedDay.length - 1]
    const bullish = (scan.data?.items ?? []).filter((i) => i.stance === 'Bullish').length

    // Equal-weight index of the watchlist over the sparkline window (~3 months)
    const basket = useMemo(() => {
        const series = (overview.data?.items ?? []).filter((i) => i.spark.length > 20 && i.quote.type !== 'INDEX')
        if (!series.length) return []
        const byTime = new Map<number, number[]>()
        for (const s of series) {
            const base = s.spark[0].value
            for (const p of s.spark) {
                const day = Math.floor(p.time / 86400) * 86400
                const arr = byTime.get(day) ?? []
                arr.push(p.value / base)
                byTime.set(day, arr)
            }
        }
        return [...byTime.entries()]
            .filter(([, v]) => v.length >= Math.ceil(series.length * 0.6))
            .sort((a, b) => a[0] - b[0])
            .map(([time, v]) => ({ time, value: v.reduce((x, y) => x + y, 0) / v.length }))
    }, [overview.data])
    const basketReturn = basket.length > 1 ? basket[basket.length - 1].value / basket[0].value - 1 : null

    const name = session.user ? displayName(session.user).split('@')[0] : null

    return (
        <div className="min-h-screen bg-ink text-paper">
            <PageBand
                title={name ? <>Welcome back, {name}</> : 'Your watchlist, at a glance'}
                aside={
                    <div className="flex flex-wrap items-center gap-3">
                        <Link href="/app" className={YELLOW}>Open terminal</Link>
                        <button onClick={() => setSearchOpen(true)} className={`${PILL} border border-paper/40 bg-ink hover:border-paper`}><Plus className="-mt-0.5 mr-1.5 inline h-5 w-5" aria-hidden />Add symbol</button>
                    </div>
                }
            >
                <p className="mt-4 text-[17px] leading-7 text-paper/80">
                    {SYNC_NOTE[syncState]}
                    {!session.user && session.configured && !session.loading && (
                        <>. <Link href="/login?next=/dashboard" className={LINK}>Sign in</Link> to keep it across devices.</>
                    )}
                </p>
            </PageBand>

            <div className={`${WIDE} pb-24 pt-8`}>
                <dl className="grid grid-cols-2 gap-x-8 gap-y-9 lg:grid-cols-4">
                    <Stat label="Up today" value={quoted.length ? `${advancing}/${quoted.length}` : '—'} sub={avgDay != null ? <>Average move <span className={pctClass(avgDay)}>{fmtPct(avgDay, 2, true)}</span></> : overview.error ? UNAVAILABLE : 'Loading quotes…'} />
                    <Stat label="Best today" value={best ? displaySymbol(best.symbol) : '—'} sub={best ? <span className={pctClass(best.ov!.quote.changePercent)}>{fmtPct(best.ov!.quote.changePercent, 2, true)}</span> : undefined} />
                    <Stat label="Worst today" value={worst && worst !== best ? displaySymbol(worst.symbol) : '—'} sub={worst && worst !== best ? <span className={pctClass(worst.ov!.quote.changePercent)}>{fmtPct(worst.ov!.quote.changePercent, 2, true)}</span> : undefined} />
                    <Stat label="Our model likes" value={scan.data ? `${bullish}/${scan.data.items.length}` : '—'} sub={scan.data ? 'Rated bullish by the UpTrade score' : scan.error ? UNAVAILABLE : 'Running the model…'} />
                </dl>

                <div className="mt-16 grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-16 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
                    {/* Watchlist table. On a phone it drops the chart, bar and signal so it fits without scrolling. */}
                    <section>
                        <h2 className="mb-5 font-display text-[32px] leading-tight">Watchlist</h2>
                        <div className="overflow-x-auto">
                            <table className="w-full text-[15px] sm:min-w-[620px]">
                                <thead>
                                    <tr className="text-left text-sm text-paper/70">
                                        <th className="py-2 font-normal">Symbol</th>
                                        <th className="py-2 text-right font-normal">Price</th>
                                        <th className="py-2 pl-4 text-right font-normal">Today</th>
                                        <th className="hidden py-2 pl-5 font-normal sm:table-cell">3 months</th>
                                        <th className="py-2 pl-4 text-right font-normal sm:pl-6 sm:text-left">Score</th>
                                        <th className="hidden py-2 pl-6 font-normal sm:table-cell">30-day</th>
                                        <th className="w-6" />
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map(({ symbol, ov, sc }) => (
                                        <tr key={symbol} className="group border-t border-paper/15">
                                            <td className="py-4">
                                                <Link href={`/app?symbol=${encodeURIComponent(symbol)}`} className="hover:text-yellow">
                                                    <span className="font-semibold">{displaySymbol(symbol)}</span>
                                                    {ov && <span className="ml-2 hidden max-w-[130px] truncate align-bottom text-paper/70 xl:inline-block">{ov.quote.name}</span>}
                                                </Link>
                                            </td>
                                            <td className="py-4 text-right tabular-nums">{ov ? price(ov.quote.price, ov.quote) : '…'}</td>
                                            <td className={`py-4 pl-4 text-right tabular-nums ${ov ? pctClass(ov.quote.changePercent) : ''}`}>{ov ? fmtPct(ov.quote.changePercent, 2, true) : ''}</td>
                                            <td className="hidden py-4 pl-5 sm:table-cell">{ov && <Sparkline points={ov.spark} up={ov.spark[ov.spark.length - 1].value >= ov.spark[0].value} className="h-7 w-20" />}</td>
                                            <td className="py-4 pl-4 text-right sm:pl-6 sm:text-left">
                                                {sc ? (
                                                    <span className="flex items-center justify-end gap-2 sm:justify-start">
                                                        <span className="w-6 tabular-nums">{sc.score}</span>
                                                        <span className="hidden h-2 w-14 overflow-hidden rounded-full bg-paper/15 sm:block"><span className="block h-full rounded-full" style={{ width: `${sc.score}%`, background: sc.stance === 'Bullish' ? GREEN : sc.stance === 'Bearish' ? CORAL : PAPER }} /></span>
                                                    </span>
                                                ) : <span className="text-paper/70">{scan.error ? '—' : '…'}</span>}
                                            </td>
                                            <td className="hidden whitespace-nowrap py-4 pl-6 text-paper/70 sm:table-cell">{sc ? <>{sc.signal} <span className="text-paper/70">{fmtPct(sc.projectedChangePct, 1, true)}</span></> : ''}</td>
                                            <td className="py-4 text-right">
                                                <button onClick={() => setWatchlist(watchlist.filter((s) => s !== symbol))} aria-label={`Remove ${symbol}`} className="rounded-full p-1.5 text-paper/70 hover:bg-paper/10 hover:text-paper [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus:opacity-100">
                                                    <X className="h-4 w-4" />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                    {!watchlist.length && (
                                        <tr><td colSpan={7} className="py-8 text-center text-paper/70">Your watchlist is empty. <button onClick={() => setSearchOpen(true)} className="text-paper underline underline-offset-4">Add a symbol</button>.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        {watchlist.length > 12 && <p className="mt-3 text-xs text-paper/70">Showing the first 12 of {watchlist.length}. The full list is in the terminal.</p>}
                        <p className="mt-5 text-sm text-paper/70">Scores and signals are model output for research only. Not financial advice.</p>
                    </section>

                    {/* Right column */}
                    <aside className="space-y-14">
                        <section>
                            <div className="flex items-baseline justify-between">
                                <h2 className="font-display text-[28px] leading-tight">Equal-weight basket</h2>
                                {basketReturn != null && <span className={`text-sm ${pctClass(basketReturn)}`}>{fmtPct(basketReturn, 1)}</span>}
                            </div>
                            <p className="mt-2 text-[15px] leading-6 text-paper/75">Your watchlist as if you held each name equally, last ~3 months.</p>
                            <div className="mt-5 h-52 overflow-hidden rounded-2xl bg-panel p-2">
                                {basket.length > 1 ? <EquityChart series={[{ color: PAPER, width: 2, points: basket }]} /> : overview.error && !overview.data ? <p className="flex h-full items-center justify-center text-sm text-paper/70">{UNAVAILABLE}</p> : <div className="h-full animate-pulse bg-paper/[0.03]" />}
                            </div>
                        </section>

                        <section>
                            <h2 className="font-display text-[28px] leading-tight">News on your list</h2>
                            <div className="mt-3">
                                <HoldingsNews symbols={watchlist.filter((s) => !s.startsWith('^')).slice(0, 2)} />
                            </div>
                        </section>

                        <section>
                            <h2 className="font-display text-[28px] leading-tight">Account</h2>
                            {session.user ? (
                                <div className="mt-3 flex items-center justify-between gap-4 text-sm">
                                    <div>
                                        <div className="text-paper">{session.user.email}</div>
                                        <div className="text-paper/70">Free plan · watchlist sync on</div>
                                    </div>
                                    <button onClick={session.signOut} className="rounded-full border border-paper/40 px-5 py-2.5 font-semibold hover:border-paper">Sign out</button>
                                </div>
                            ) : (
                                <div className="mt-3 text-[15px] leading-7 text-paper/75">
                                    {session.configured ? (
                                        <>You’re not signed in. <Link href="/signup?next=/dashboard" className="text-paper underline underline-offset-4">Create a free account</Link> to sync this watchlist across devices.</>
                                    ) : 'Accounts aren’t enabled on this deployment yet; your watchlist is saved in this browser.'}
                                </div>
                            )}
                            <Link href="/app" className="mt-4 inline-flex items-center gap-1.5 text-[15px] font-semibold text-yellow underline-offset-4 hover:underline">
                                Charts, forecasts and backtests in the terminal <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                        </section>
                    </aside>
                </div>
            </div>

            <SymbolSearch
                open={searchOpen}
                title="Add to watchlist"
                onClose={() => setSearchOpen(false)}
                onPick={(s) => {
                    const sym = s.toUpperCase()
                    if (!watchlist.includes(sym)) setWatchlist([sym, ...watchlist])
                }}
            />
        </div>
    )
}
