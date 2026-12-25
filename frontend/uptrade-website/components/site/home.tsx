'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight } from 'lucide-react'
import { analyze } from '@/lib/checkup/analyze'
import { parseTrades } from '@/lib/checkup/parse'
import { sampleCsv } from '@/lib/checkup/sample'
import { HABIT_TITLE, habitLine, headline } from '@/lib/checkup/words'
import type { BacktestResult } from '@/lib/model/uptrade'
import { fmtPct, useApi } from '@/components/uptrade-terminal/hooks'
import { FeeBar, VerdictTag } from './checkup-parts'
import { AMBER, EquityChart, PAPER } from './charts'
import { Reveal, RevealItem, Stagger, WordReveal } from './motion'
import { VENUES } from './research'

// ------------------------------------------------------------
// Shared bits
// ------------------------------------------------------------

const Wrap = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
    <div className={`mx-auto max-w-[1280px] px-5 md:px-8 ${className}`}>{children}</div>
)

function SectionHead({ kicker, title, children, href, cta }: { kicker: string; title: React.ReactNode; children?: React.ReactNode; href?: string; cta?: string }) {
    return (
        <Reveal className="mb-8 grid gap-4 border-t border-[#ecebe6]/15 pt-6 md:grid-cols-[220px_1fr_auto] md:items-baseline">
            <div className="font-mono text-xs uppercase tracking-[0.14em] text-[#ecebe6]/45">{kicker}</div>
            <div>
                <h2 className="font-display text-4xl leading-[1.05] text-[#ecebe6] md:text-5xl">{title}</h2>
                {children && <p className="mt-3 max-w-2xl text-[15px] leading-7 text-[#ecebe6]/60">{children}</p>}
            </div>
            {href && (
                <Link href={href} className="group inline-flex items-center gap-1 text-sm text-[#ecebe6]/70 underline-offset-4 hover:text-[#ecebe6] hover:underline">
                    {cta} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
            )}
        </Reveal>
    )
}

const pctClass = (v: number) => (v >= 0 ? 'text-[#3fb97f]' : 'text-[#e5534b]')

// Shown instead of skeletons when a request failed, so a provider outage doesn't look like endless loading
const UNAVAILABLE = 'Market data is temporarily unavailable.'
const Unavailable = ({ className = '' }: { className?: string }) => (
    <p className={`text-sm text-[#ecebe6]/50 ${className}`}>{UNAVAILABLE}</p>
)

// ------------------------------------------------------------
// Hero: the check-up, with a real report run on made-up trades
// ------------------------------------------------------------

function useExample() {
    // Same code the check-up page runs, so the example can't drift from the product
    return useMemo(() => analyze(parseTrades([sampleCsv()])), [])
}

function Hero() {
    const r = useExample()
    const top = r.habits[0]
    return (
        <section>
            <Wrap className="grid gap-12 pb-16 pt-14 md:pt-20 lg:grid-cols-[1.1fr_1fr] lg:items-center">
                <div>
                    <h1 className="font-display text-[52px] leading-[1] text-[#ecebe6] md:text-[80px]">
                        <WordReveal text="Find the habit that’s" />{' '}
                        <WordReveal text="costing you money." className="italic text-[#e8b04a]" delay={0.25} />
                    </h1>
                    <p className="mt-6 max-w-lg text-[17px] leading-8 text-[#ecebe6]/70">
                        Add the trade file from your broker. UpTrade shows what your fees and habits cost you in rupees, and says
                        when a pattern could just be luck.
                    </p>
                    <div className="mt-8 flex flex-wrap items-center gap-4">
                        <Link href="/checkup" className="inline-flex items-center gap-1.5 rounded-md bg-[#e8b04a] px-5 py-3 text-sm font-semibold text-[#0a0b0d] hover:brightness-110">
                            Check my trades <ArrowRight className="h-4 w-4" aria-hidden />
                        </Link>
                        <Link href="/checkup?demo=1" className="rounded-md border border-[#ecebe6]/25 px-5 py-3 text-sm text-[#ecebe6] hover:bg-[#ecebe6]/[0.06]">See a full example</Link>
                    </div>
                    <p className="mt-6 text-sm text-[#ecebe6]/60">Your file never leaves your browser. Free, no account.</p>
                </div>

                <figure className="border border-[#ecebe6]/15 bg-[#0e0f12] p-6 md:p-8">
                    <figcaption className="text-sm font-semibold text-[#e8b04a]">Example report from made-up trades</figcaption>
                    <p className="mt-4 font-display text-3xl leading-[1.15]">{headline(r)}</p>
                    <FeeBar report={r} />
                    <div className="mt-7 border-t border-[#ecebe6]/15 pt-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className="font-display text-2xl">{HABIT_TITLE[top.id]}</span>
                            <VerdictTag habit={top} />
                        </div>
                        <p className="mt-2 text-[15px] leading-7 text-[#ecebe6]/75">{habitLine(top)}</p>
                    </div>
                </figure>
            </Wrap>
        </section>
    )
}

// ------------------------------------------------------------
// Why this is different from a chart
// ------------------------------------------------------------

const REASONS = [
    { title: 'It looks at you, not the market', text: 'Charts show what a price did. The check-up shows what you did: trading straight after a loss, betting too big, trading too often, adding to losers.' },
    { title: 'It tells you when it isn’t sure', text: 'Ten bad trades can be bad luck. Every habit is compared with thousands of random picks from your own trades before we call it a pattern.' },
    { title: 'Your trades stay yours', text: 'The page reads your file on your device. Nothing is uploaded, and there is no account to make.' },
]

function Reasons() {
    return (
        <section className="border-y border-[#ecebe6]/10 bg-[#0d0e11] py-16">
            <Wrap>
                <h2 className="max-w-3xl font-display text-4xl leading-[1.08] md:text-5xl">You already have a chart. <em>This is the other half.</em></h2>
                <div className="mt-10 grid gap-10 md:grid-cols-3">
                    {REASONS.map((x) => (
                        <div key={x.title}>
                            <h3 className="text-[17px] font-semibold">{x.title}</h3>
                            <p className="mt-2 text-[15px] leading-7 text-[#ecebe6]/70">{x.text}</p>
                        </div>
                    ))}
                </div>
            </Wrap>
        </section>
    )
}

// ------------------------------------------------------------
// Research credibility strip
// ------------------------------------------------------------

function ResearchStrip() {
    return (
        <section className="border-y border-[#ecebe6]/10 bg-[#0d0e11]">
            <Wrap className="flex flex-col gap-4 py-6 md:flex-row md:items-center md:gap-8">
                <div className="shrink-0 font-mono text-[11px] uppercase tracking-[0.14em] text-[#ecebe6]/45">Peer-reviewed at</div>
                <Stagger className="flex flex-1 flex-wrap gap-x-8 gap-y-3" gap={0.07}>
                    {VENUES.map((v) => (
                        <RevealItem key={v.venue}>
                            <Link href="/research" className="group block">
                                <span className="font-display text-lg text-[#ecebe6]/80 transition-colors group-hover:text-[#ecebe6]">{v.venue.replace(' International Workshop', '')}</span>
                                <span className="block text-xs text-[#ecebe6]/40 transition-colors group-hover:text-[#e8b04a]">{v.place}</span>
                            </Link>
                        </RevealItem>
                    ))}
                </Stagger>
                <Link href="/research" className="group inline-flex shrink-0 items-center gap-1 text-sm text-[#ecebe6]/70 hover:text-[#ecebe6]">
                    Our research <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
            </Wrap>
        </section>
    )
}

// ------------------------------------------------------------
// Two audiences: investors today (B2C), teams and institutions (B2B)
// ------------------------------------------------------------

const AUDIENCES = [
    {
        id: 'investors',
        kicker: 'For traders',
        title: <>All of it is <em className="text-[#e8b04a]">free during beta.</em></>,
        points: ['The trader check-up, with no account', 'Charts, forecasts and backtests in the terminal', 'A watchlist that syncs if you sign up'],
        cta: { href: '/checkup', label: 'Check my trades' },
        alt: { href: '/signup?next=/dashboard', label: 'or create a free account' },
    },
    {
        id: 'teams',
        kicker: 'For brokers & researchers',
        title: <>Want this for <em className="text-[#e8b04a]">your customers?</em></>,
        points: ['Brokers: talk to us about a check-up for your clients', 'Researchers: talk to us about working together'],
        cta: { href: '/contact?topic=business', label: 'Talk to us' },
        alt: { href: '/research', label: 'see our research' },
    },
]

function Audiences() {
    return (
        <section className="py-16">
            <Wrap>
                <SectionHead kicker="Who it’s for" title="Free for traders. Open to partners." />
                <div className="grid gap-4 md:grid-cols-2">
                    {AUDIENCES.map((a, k) => (
                        <Reveal key={a.id} delay={k * 0.1}>
                            <div id={a.id} className="group relative h-full scroll-mt-32 overflow-hidden border border-[#ecebe6]/12 bg-[#0e0f12] p-8 transition-all duration-500 hover:-translate-y-1 hover:border-[#e8b04a]/45 hover:shadow-[0_30px_60px_-30px_rgba(232,176,74,0.25)]">
                                <span aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full border border-[#e8b04a]/0 transition-all duration-700 group-hover:-right-16 group-hover:-top-16 group-hover:border-[#e8b04a]/25" />
                                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#e8b04a]">{a.kicker}</div>
                                <h3 className="mt-4 font-display text-4xl leading-tight">{a.title}</h3>
                                <ul className="mt-6 space-y-2.5">
                                    {a.points.map((p) => (
                                        <li key={p} className="flex gap-3 text-[15px] text-[#ecebe6]/70">
                                            <span className="mt-2.5 h-px w-4 shrink-0 bg-[#e8b04a] transition-all duration-300 group-hover:w-6" />{p}
                                        </li>
                                    ))}
                                </ul>
                                <div className="mt-8 flex flex-wrap items-center gap-4">
                                    <Link href={a.cta.href} className="group/btn relative inline-flex items-center gap-1.5 overflow-hidden rounded-md bg-[#ecebe6] px-4 py-2.5 text-sm font-semibold text-[#0a0b0d]">
                                        <span className="absolute inset-0 -translate-x-full bg-[#e8b04a] transition-transform duration-300 group-hover/btn:translate-x-0" />
                                        <span className="relative">{a.cta.label}</span>
                                        <ArrowRight className="relative h-4 w-4" />
                                    </Link>
                                    <Link href={a.alt.href} className="text-sm text-[#ecebe6]/55 underline-offset-4 hover:text-[#ecebe6] hover:underline">{a.alt.label}</Link>
                                </div>
                            </div>
                        </Reveal>
                    ))}
                </div>
            </Wrap>
        </section>
    )
}

// ------------------------------------------------------------
// The terminal, as a real screenshot
// ------------------------------------------------------------

const CALLOUTS = [
    { n: '1', title: 'Forecast with its error band', text: 'The dashed line is the model’s 30-session path. The dotted fan is how wrong it could be.' },
    { n: '2', title: 'Unusual days, marked', text: 'Arrows flag 3σ price moves; dots flag volume spikes. Click through to see what happened.' },
    { n: '3', title: 'A score you can take apart', text: 'Technical, momentum, risk and forecast — each factor shown, none hidden behind one number.' },
]

function TerminalShowcase() {
    return (
        <section className="py-16">
            <Wrap>
                <SectionHead kicker="Also in UpTrade" title={<>A terminal, <em>with the model on top.</em></>} href="/app" cta="Open it" >
                    RSI and MACD panes, Heikin Ashi, trend lines, four-chart layouts, a live watchlist — and the forecast,
                    anomalies and score for whatever you’re looking at.
                </SectionHead>
                <Reveal className="group overflow-hidden border border-[#ecebe6]/12 bg-[#131722] transition-colors duration-500 hover:border-[#e8b04a]/40">
                    <Image src="/screens/terminal.webp" alt="UpTrade terminal showing NVIDIA daily candles with moving averages, the ARIMA forecast band, anomaly markers and the UpTrade score panel" width={1600} height={960} className="h-auto w-full transition-transform duration-700 group-hover:scale-[1.01]" />
                </Reveal>
                <ol className="mt-6 grid gap-6 md:grid-cols-3">
                    {CALLOUTS.map((c) => (
                        <li key={c.n} className="flex gap-3">
                            <span className="font-mono text-sm text-[#e8b04a]">{c.n}</span>
                            <div>
                                <div className="text-[15px] font-medium text-[#ecebe6]">{c.title}</div>
                                <p className="mt-1 text-sm leading-6 text-[#ecebe6]/55">{c.text}</p>
                            </div>
                        </li>
                    ))}
                </ol>
            </Wrap>
        </section>
    )
}

// ------------------------------------------------------------
// Receipts: our own backtest, including where we lose
// ------------------------------------------------------------

function Receipts() {
    const arima = useApi<{ result: BacktestResult }>('/api/model/backtest?symbol=SPY&strategy=arima')
    const sma = useApi<{ result: BacktestResult }>('/api/model/backtest?symbol=SPY&strategy=sma_cross')
    const a = arima.data?.result
    // Rebase the SMA run onto the ARIMA window (ARIMA needs a longer warm-up) so all three lines share a start
    const s = useMemo(() => {
        const r = sma.data?.result
        if (!r || !a) return null
        const pts = r.equity.filter((p) => p.time >= a.start)
        if (pts.length < 2) return null
        const base = pts[0].value
        const eq = pts.map((p) => ({ time: p.time, value: p.value / base }))
        const rets = eq.slice(1).map((p, i) => p.value / eq[i].value - 1)
        const m = rets.reduce((x, y) => x + y, 0) / rets.length
        const sd = Math.sqrt(rets.reduce((x, y) => x + (y - m) ** 2, 0) / (rets.length - 1))
        let peak = 0, dd = 0
        for (const p of eq) { peak = Math.max(peak, p.value); dd = Math.min(dd, p.value / peak - 1) }
        return { equity: eq, totalReturn: eq[eq.length - 1].value - 1, maxDrawdown: dd, sharpe: sd ? (m / sd) * Math.sqrt(252) : 0 }
    }, [sma.data, a])
    const series = useMemo(() => (a && s ? [
        { color: 'rgba(236,235,230,0.45)', width: 2 as const, points: a.buyHold },
        { color: '#6ea8ff', width: 2 as const, points: s.equity },
        { color: AMBER, width: 3 as const, points: a.equity },
    ] : []), [a, s])

    const rows = a && s ? [
        { name: 'Buy & hold SPY', color: 'rgba(236,235,230,0.45)', total: a.buyHoldReturn, dd: null as number | null, sharpe: null as number | null },
        { name: 'SMA 50/200 trend', color: '#6ea8ff', total: s.totalReturn, dd: s.maxDrawdown, sharpe: s.sharpe },
        { name: 'UpTrade ARIMA', color: AMBER, total: a.totalReturn, dd: a.maxDrawdown, sharpe: a.sharpe },
    ] : []
    const lost = a ? a.totalReturn < a.buyHoldReturn : false
    const failed = !series.length && !!(arima.error || sma.error)

    return (
        <section className="py-16">
            <Wrap>
                <SectionHead
                    kicker="Receipts"
                    title={lost ? <>Our model lost to buy-and-hold. <em>We show it anyway.</em></> : <>Our model’s own backtest, <em>published.</em></>}
                >
                    Most trading sites show their best backtest. This is ours on the S&amp;P 500 ETF since {a ? new Date(a.start * 1000).getFullYear() : '…'}: long or flat,
                    signals at the close, filled on the next bar, 10 bps per trade. Run the same test on any symbol in the terminal.
                </SectionHead>
                <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
                    <div className="h-[320px] border border-[#ecebe6]/12 bg-[#0e0f12] p-2 md:h-[380px]">
                        {series.length ? <EquityChart series={series} /> : failed ? <Unavailable className="flex h-full items-center justify-center" /> : <div className="h-full animate-pulse bg-[#ecebe6]/[0.03]" />}
                    </div>
                    <div>
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-[#ecebe6]/15 text-left font-mono text-[11px] uppercase tracking-wider text-[#ecebe6]/45">
                                    <th className="py-2 font-normal">Strategy</th>
                                    <th className="py-2 text-right font-normal">Return</th>
                                    <th className="py-2 text-right font-normal">Max DD</th>
                                    <th className="py-2 text-right font-normal">Sharpe</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr key={r.name} className="border-b border-[#ecebe6]/8">
                                        <td className="py-3 text-[#ecebe6]"><span className="mr-2 inline-block h-2 w-2" style={{ background: r.color }} />{r.name}</td>
                                        <td className={`py-3 text-right font-mono tabular-nums ${pctClass(r.total)}`}>{fmtPct(r.total, 1)}</td>
                                        <td className="py-3 text-right font-mono tabular-nums text-[#ecebe6]/70">{r.dd == null ? '—' : fmtPct(r.dd, 1)}</td>
                                        <td className="py-3 text-right font-mono tabular-nums text-[#ecebe6]/70">{r.sharpe == null ? '—' : r.sharpe.toFixed(2)}</td>
                                    </tr>
                                ))}
                                {!rows.length && !failed && Array.from({ length: 3 }).map((_, i) => <tr key={i}><td colSpan={4} className="py-3"><div className="h-4 animate-pulse bg-[#ecebe6]/[0.05]" /></td></tr>)}
                            </tbody>
                        </table>
                        <p className="mt-5 text-sm leading-6 text-[#ecebe6]/55">
                            A short-horizon ARIMA has little edge on a trending index — the backtest says so, and the forecast band in
                            the terminal is wide for the same reason. We’d rather you know that before you trust a signal.
                        </p>
                        <Link href="/app/tradex" className="mt-5 inline-flex items-center gap-1 text-sm text-[#ecebe6]/75 underline-offset-4 hover:text-[#ecebe6] hover:underline">
                            Run a backtest <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                </div>
            </Wrap>
        </section>
    )
}

function Closing() {
    return (
        <section className="py-20">
            <Wrap>
                <div className="border-t border-[#ecebe6]/15 pt-10 md:flex md:items-end md:justify-between">
                    <h2 className="font-display text-5xl leading-[1.02] text-[#ecebe6] md:text-6xl">
                        Your last 100 trades <em className="text-[#e8b04a]">know something.</em>
                    </h2>
                    <div className="mt-8 md:mt-0">
                        <Link href="/checkup" className="inline-block rounded-md bg-[#e8b04a] px-5 py-3 text-sm font-semibold text-[#0a0b0d] hover:brightness-110">Check my trades</Link>
                        <p className="mt-3 text-sm text-[#ecebe6]/60">Describes past trades only. Not investment advice.</p>
                    </div>
                </div>
            </Wrap>
        </section>
    )
}

export function Home() {
    return (
        <div className="bg-[#0a0b0d] text-[#ecebe6]" style={{ color: PAPER }}>
            <Hero />
            <Reasons />
            <TerminalShowcase />
            <Receipts />
            <ResearchStrip />
            <Audiences />
            <Closing />
        </div>
    )
}
