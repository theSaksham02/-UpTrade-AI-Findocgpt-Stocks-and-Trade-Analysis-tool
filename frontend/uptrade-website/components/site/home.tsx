'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ChevronDown } from 'lucide-react'
import { analyze, randomPicks, type Habit, type HabitId } from '@/lib/checkup/analyze'
import { parseTrades } from '@/lib/checkup/parse'
import { sampleCsv } from '@/lib/checkup/sample'
import { buildTrades } from '@/lib/checkup/trades'
import { habitLine, headline, HABIT_TITLE, plural } from '@/lib/checkup/words'
import { money } from '@/lib/currency'
import type { BacktestResult } from '@/lib/model/uptrade'
import { fmtPct, useApi } from '@/components/uptrade-terminal/hooks'
import { FeeBar, VerdictTag } from './checkup-parts'
import { useConverted } from './currency'
import { HeroVideo } from './hero-video'

const PILL = 'inline-block rounded-full px-7 py-3.5 text-base font-semibold'
const YELLOW = `${PILL} bg-yellow text-ink hover:bg-paper`
const BLACK = `${PILL} bg-ink text-paper hover:bg-paper hover:text-ink`
const WIDE = 'mx-auto max-w-[1280px] px-5 md:px-8'
const TITLE = 'font-display text-[40px] leading-[1.04] md:text-[56px]'

/** Two-line title: the first line in the section's colour */
function Title({ a, b, tone = '' }: { a: string; b: string; tone?: string }) {
    return <h2 className={TITLE}><span className={`block ${tone}`}>{a}</span> <span className="block">{b}</span></h2>
}

function useExample() {
    // The same code the check-up page runs, so the example can't drift from the product
    const example = useMemo(() => {
        const parsed = parseTrades([sampleCsv()])
        const report = analyze(parsed), results = buildTrades(parsed.fills, true).trades.map((t) => t.net)
        const { count } = report.habits.find((h) => h.id === 'after-loss')!
        return { report, picks: randomPicks(results, count).map((total) => total / count) }
    }, [])
    const { report, rate, note } = useConverted(example.report)
    return { report, note, habit: report.habits.find((h) => h.id === 'after-loss')!, picks: example.picks.map((p) => p * rate) }
}
type Example = ReturnType<typeof useExample>

function Hero() {
    return (
        <section className="relative flex h-[calc(100svh-116px)] min-h-[600px] flex-col items-center overflow-hidden px-5 pt-[7vh] text-center landscape:min-h-[max(600px,56vw)]">
            <HeroVideo name="home" first />
            <h1 className="relative max-w-[19ch] text-balance font-display text-[clamp(46px,7.4vw,112px)] leading-[0.98]">Find the habit that’s costing you money</h1>
            <p className="relative mt-5 max-w-md text-lg leading-7 text-paper/85 md:mt-6 md:max-w-xl md:text-xl md:leading-8">Add your broker’s trade file. See what each habit cost you, and whether it was just bad luck.</p>
            <Link href="/checkup" className={`relative mt-7 ${YELLOW}`}>Check my trades</Link>
        </section>
    )
}

function Monitor({ children }: { children: React.ReactNode }) {
    return (
        <div>
            <div className="rounded-[20px] border-[10px] border-[#262626] bg-panel md:rounded-[28px] md:border-[14px]">{children}</div>
            <div aria-hidden className="mx-auto h-10 w-28 bg-gradient-to-b from-[#1c1c1c] to-[#262626] max-md:hidden" />
            <div aria-hidden className="mx-auto h-2.5 w-56 rounded-t-lg bg-[#333] max-md:hidden" />
        </div>
    )
}

function ReportScene({ report: r, habit, note }: Example) {
    return (
        <section className="py-24 md:py-36">
            <div className={`${WIDE} grid items-center gap-14 lg:grid-cols-[1.35fr_1fr] lg:gap-20`}>
                <Monitor>
                    <figure className="p-5 md:p-9">
                        <figcaption className="text-sm text-paper/70">Example report from made-up trades</figcaption>
                        <p className="mt-3 text-2xl font-semibold leading-tight tracking-[-0.02em] md:text-[32px]">{headline(r)}</p>
                        <div className="mt-6"><FeeBar report={r} /></div>
                        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                            <span className="text-lg font-semibold md:text-xl">{HABIT_TITLE[habit.id]}</span>
                            <VerdictTag habit={habit} />
                        </div>
                        <p className="mt-2 leading-7 text-paper/80">{habitLine(habit, r.currency)}</p>
                        {note && <p className="mt-4 text-sm leading-6 text-paper/70">{note}</p>}
                    </figure>
                </Monitor>
                <div>
                    <Title a="Your trades," b="read back to you" tone="text-coral" />
                    <p className="mt-6 text-lg leading-8 text-paper/80">Charts show what the market did. This shows what you did: what you made, what fees took, and the habit that cost you the most.</p>
                    <Link href="/checkup?demo=1" className={`mt-8 ${YELLOW}`}>See the full example</Link>
                </div>
            </div>
        </section>
    )
}

/** 4,000 random picks from the example trades, with the habit's real average marked */
function LuckChart({ report, habit, picks }: Example) {
    const W = 640, H = 330, BINS = 41
    const lo = Math.min(habit.average, ...picks) * 1.12, hi = Math.max(...picks), step = (hi - lo) / BINS
    const bins = Array<number>(BINS).fill(0)
    for (const p of picks) bins[Math.min(BINS - 1, Math.floor((p - lo) / step))]++
    const top = Math.max(...bins), x = (v: number) => ((v - lo) / (hi - lo)) * W
    return (
        <figure>
            <svg viewBox={`0 0 ${W} ${H + 6}`} className="w-full" role="img" aria-label={`Bars showing the average result of 4,000 random picks of ${habit.count} trades. The trades made after a loss sit far to the left of nearly all of them.`}>
                {bins.map((n, i) => n > 0 && <rect key={i} x={(i * W) / BINS + 1.5} y={H - (n / top) * (H - 60)} width={W / BINS - 3} height={(n / top) * (H - 60)} rx="3" />)}
                <rect width={W} y={H} height="3" />
                <circle cx={x(habit.average)} cy={H - 26} r="15" fill="#fff" stroke="#000" strokeWidth="5" />
            </svg>
            <figcaption className="mt-5 grid gap-3 text-[15px] leading-6 sm:grid-cols-2">
                <span className="flex gap-3"><span aria-hidden className="mt-0.5 h-5 w-5 shrink-0 rounded-full border-4 border-ink bg-paper" /><span>{habit.count} example trades made after a loss: <strong className="font-semibold">{money(habit.average, report.currency)} each</strong></span></span>
                <span className="flex gap-3"><span aria-hidden className="mt-0.5 h-5 w-5 shrink-0 rounded bg-ink" /><span>Any {habit.count} trades from the same file, picked at random 4,000 times</span></span>
            </figcaption>
        </figure>
    )
}

function LuckScene(example: Example) {
    return (
        <section className="bg-green py-20 text-ink md:py-32">
            <div className={`${WIDE} grid items-center gap-14 lg:grid-cols-[1fr_1.25fr] lg:gap-20`}>
                <div>
                    <Title a="Is it a habit," b="or just luck?" />
                    <p className="mt-6 text-lg leading-8">Ten bad trades can be bad luck. So we compare each habit with thousands of random picks from your own trades. If luck could explain it, we say so.</p>
                    <Link href="/checkup" className={`mt-8 ${BLACK}`}>Test my trades</Link>
                </div>
                <LuckChart {...example} />
            </div>
        </section>
    )
}

function TerminalScene() {
    return (
        <section className="overflow-hidden py-24 md:py-36">
            <div className={`${WIDE} grid items-center gap-14 lg:grid-cols-[1fr_1.7fr] lg:gap-16`}>
                <div>
                    <Title a="The market," b="when you want it" tone="text-coral" />
                    <p className="mt-6 text-lg leading-8 text-paper/80">Charts for stocks and crypto, with a 30-day forecast that shows how wrong it could be. Test a strategy on five years of prices, fees included.</p>
                    <Link href="/app" className={`mt-8 ${YELLOW}`}>Open the terminal</Link>
                </div>
                <div className="relative pb-10 pr-[14%] lg:pr-[20%] min-[1440px]:-mr-24">
                    <Monitor><Image src="/screens/terminal.webp" alt="The UpTrade terminal: a daily price chart with a forecast range, and a score panel beside it" width={1600} height={960} className="h-auto w-full rounded-[10px] md:rounded-[14px]" /></Monitor>
                    <div className="absolute bottom-0 right-0 w-[29%] overflow-hidden rounded-[16px] border-[5px] border-[#333] bg-ink md:rounded-[30px] md:border-[8px] lg:right-[6%] lg:w-[25%]">
                        <Image src="/screens/terminal-phone.webp" alt="The same chart on a phone" width={780} height={1560} className="h-auto w-full" />
                    </div>
                </div>
            </div>
        </section>
    )
}

const DRAW = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

/** Our model against simply holding the S&P 500 ETF, from the live backtest */
function ModelResult() {
    const a = useApi<{ result: BacktestResult }>('/api/model/backtest?symbol=SPY&strategy=arima').data?.result
    if (!a) return null
    return <> Since {new Date(a.start * 1000).getFullYear()} it returned <strong className="font-semibold text-paper">{fmtPct(a.totalReturn, 0)}</strong> on the S&amp;P 500 fund SPY after fees. Just holding it returned <strong className="font-semibold text-paper">{fmtPct(a.buyHoldReturn, 0)}</strong>.</>
}

function Promises() {
    const rows = [
        {
            title: 'Your file stays with you', text: <>It’s read on your own device. Nothing is uploaded, and you don’t need an account.</>,
            art: <><path d="M16 34h88v52H16zM4 98h112" /><path d="M48 46h18l8 8v22H48zM66 46v8h8M55 61h12M55 68h12" /></>,
        },
        {
            title: 'We never place a trade', text: <>UpTrade doesn’t ask for your broker login, hold your money or send orders. It only reads.</>,
            art: <><path d="M10 60s18-28 50-28 50 28 50 28-18 28-50 28S10 60 10 60z" /><circle cx="60" cy="60" r="14" /></>,
        },
        {
            title: 'We show where our model loses', text: <>Most sites publish their best backtest. We publish ours either way.<ModelResult /></>,
            art: <><path d="M12 14v90h96" /><path d="M12 84l24-14 22 8 22-34 26-22" /><path d="M12 84l24-4 22 12 22-14 26 4" strokeDasharray="1 7" /></>,
        },
    ]
    return (
        <section className="py-24 md:py-36">
            <div className={WIDE}>
                <h2 className={`${TITLE} text-center`}>Three promises</h2>
                <ul className="mx-auto mt-14 max-w-[880px] space-y-14 md:mt-20 md:space-y-20">
                    {rows.map((r) => (
                        <li key={r.title} className="grid gap-5 md:grid-cols-[180px_1fr] md:items-center md:gap-14">
                            <svg viewBox="0 0 120 120" className="w-24 text-coral md:w-full" {...DRAW} aria-hidden>{r.art}</svg>
                            <div>
                                <h3 className="font-display text-[28px] leading-tight md:text-4xl">{r.title}</h3>
                                <p className="mt-3 text-lg leading-8 text-paper/80">{r.text}</p>
                            </div>
                        </li>
                    ))}
                </ul>
                <p className="mx-auto mt-16 max-w-[880px] text-lg text-paper/80 md:mt-20 md:pl-[236px]"><Link href="/research" className="font-semibold text-yellow hover:underline hover:underline-offset-4">Read our peer-reviewed research</Link></p>
            </div>
        </section>
    )
}

const HABITS: { id: HabitId; text: string }[] = [
    { id: 'after-loss', text: 'You lose, and minutes later you’re back in to win it back. We look at every trade opened within 30 minutes of a loss.' },
    { id: 'oversized', text: 'One trade far bigger than you normally make. We look at trades more than twice your usual size at the time.' },
    { id: 'overtrading', text: 'A few good trades, then a string of extra ones. We look at the trades past your own normal day.' },
    { id: 'adding-to-loser', text: 'The price falls, so you buy more. We look at trades where you added at a worse price than you started with.' },
]

function Habits({ report }: Example) {
    const found = (h?: Habit) => (h?.count ? `In the example: ${plural(h.count, 'trade')}, ${money(h.total, report.currency)} in total.` : 'In the example: none found.')
    return (
        <section className="bg-coral py-20 text-ink md:py-32">
            <div className={`${WIDE} grid gap-12 lg:grid-cols-[1fr_1.25fr] lg:gap-20`}>
                <div>
                    <Title a="Four habits" b="we look for" />
                    <p className="mt-6 text-lg leading-8">Most traders know these cost money. Few know how much. The check-up puts a number on each one.</p>
                    <Link href="/checkup" className={`mt-8 ${BLACK}`}>Find mine</Link>
                </div>
                <div className="self-start rounded-[28px] bg-paper px-6 py-3 md:px-9 md:py-4">
                    {HABITS.map((h, i) => (
                        <details key={h.id} open={i === 0} className="group border-ink/15 [&:not(:last-child)]:border-b">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-xl font-semibold leading-snug tracking-[-0.01em] md:py-6 md:text-2xl [&::-webkit-details-marker]:hidden">
                                {HABIT_TITLE[h.id]}
                                <ChevronDown aria-hidden className="h-6 w-6 shrink-0 transition-transform group-open:rotate-180" />
                            </summary>
                            <p className="pb-6 pr-6 text-[17px] leading-7">{h.text} <span className="mt-2 block text-ink/70">{found(report.habits.find((x) => x.id === h.id))}</span></p>
                        </details>
                    ))}
                </div>
            </div>
        </section>
    )
}

function Closing() {
    return (
        <section className="relative flex min-h-[560px] flex-col items-center justify-center overflow-hidden px-5 pb-[16vh] text-center h-[100svh] max-h-[960px]">
            <HeroVideo name="closing" />
            <h2 className="relative max-w-[14ch] font-display text-[clamp(42px,6vw,84px)] leading-none">Your last 100 trades know something</h2>
            <Link href="/checkup" className={`relative mt-9 ${YELLOW}`}>Check my trades</Link>
            <p className="relative mt-5 text-[15px] text-paper/80">Describes past trades only. Not investment advice.</p>
        </section>
    )
}

export function Home() {
    const example = useExample()
    return (
        <div className="bg-ink text-paper">
            <p className="bg-coral px-4 py-2.5 text-center text-sm font-semibold leading-6 text-ink sm:text-[15px]">Free in beta. Your file stays in your browser.</p>
            <Hero />
            <ReportScene {...example} />
            <LuckScene {...example} />
            <TerminalScene />
            <Promises />
            <Habits {...example} />
            <Closing />
        </div>
    )
}
