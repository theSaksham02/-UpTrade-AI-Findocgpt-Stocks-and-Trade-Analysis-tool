'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { analyze, flagTrades, randomPicks } from '@/lib/checkup/analyze'
import { parseTrades } from '@/lib/checkup/parse'
import { sampleCsv } from '@/lib/checkup/sample'
import { buildTrades } from '@/lib/checkup/trades'
import type { BacktestResult } from '@/lib/model/uptrade'
import { fmtPct, useApi } from '@/components/uptrade-terminal/hooks'
import { Roll } from '@/components/uptrade-terminal/ui'
import { useConverted } from './currency'
import { HeroVideo } from './hero-video'
import { Habits } from './home-habits'
import { Luck } from './home-luck'
import { TradesStory } from './home-trades'
import { BIG, YELLOW } from './page-hero'
import { useSeen, wantsLessMotion } from './use-seen'

function useExample() {
    // The same code the check-up page runs, so the example can't drift from the product
    const example = useMemo(() => {
        const parsed = parseTrades([sampleCsv()])
        const report = analyze(parsed), { trades } = buildTrades(parsed.fills, true)
        const rushed = flagTrades(trades).flags['after-loss'], { count } = report.habits.find((h) => h.id === 'after-loss')!
        return { report, trades: trades.map((t, i) => ({ net: t.net, rushed: rushed[i] })), picks: randomPicks(trades.map((t) => t.net), count).map((total) => total / count) }
    }, [])
    const { report, rate, note } = useConverted(example.report)
    return useMemo(() => ({
        report, note,
        habit: report.habits.find((h) => h.id === 'after-loss')!,
        trades: example.trades.map((t) => ({ ...t, net: t.net * rate })),
        picks: example.picks.map((p) => p * rate),
    }), [example, report, rate, note])
}
export type Example = ReturnType<typeof useExample>

/** Words that rise into place one after another */
const Rise = ({ text }: { text: string }) => text.split(' ').map((w, i) => <span key={i}><span className="hm-word"><span style={{ animationDelay: `${i * 60}ms` }}>{w}</span></span> </span>)

function Hero() {
    return (
        <section className="relative flex h-[calc(100svh-116px)] min-h-[600px] flex-col items-center overflow-hidden px-5 pt-[3svh] text-center md:pt-[6svh] landscape:min-h-[max(600px,56vw)]">
            <HeroVideo name="home" first />
            <h1 className="relative max-w-[17ch] text-balance text-[min(15vw,68px)] font-extrabold leading-[0.92] tracking-[-0.05em] md:text-[clamp(72px,8.8vw,148px)]"><Rise text="Find the habit that’s costing you money" /></h1>
            <p className="relative mt-4 max-w-md text-balance text-lg leading-7 text-paper/85 md:mt-7 md:max-w-xl md:text-xl md:leading-8">Add your broker’s trade file. See what each habit cost you, and whether it was just bad luck.</p>
            <Link href="/checkup" className={`relative mt-5 md:mt-6 ${YELLOW} transition active:scale-95 md:text-lg`}>Check my trades</Link>
        </section>
    )
}

function Terminal() {
    return (
        <section className="overflow-hidden px-2 py-16 md:py-32">
            <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5 px-3 md:px-6">
                <h2 className={`${BIG} max-w-[9ch]`}>Look up any stock</h2>
                <div className="max-w-md">
                    <p className="text-lg leading-7 text-paper/80">Price, score, news and a 30-day forecast that shows how wrong it could be. Test a strategy on five years of prices, fees included.</p>
                    <Link href="/app" className={`mt-6 ${YELLOW}`}>Open the terminal</Link>
                </div>
            </div>
            <div className="hm-grow relative mx-auto mt-10 md:mt-16 portrait:aspect-[390/780] portrait:w-[min(84vw,420px)] landscape:aspect-[1600/960] landscape:w-full landscape:max-w-[1600px] [&>div]:rounded-[28px] [&>div]:ring-1 [&>div]:ring-paper/15 md:[&>div]:rounded-[32px]">
                <HeroVideo name="terminal" button="-bottom-14 right-0 md:right-4" />
            </div>
            <p className="mx-auto mt-4 min-h-10 max-w-[1600px] px-3 pr-16 text-[15px] leading-6 text-paper/70 md:px-6">Recorded in the terminal. Prices are from that day.</p>
        </section>
    )
}

/** A giant figure that rolls to its value when it comes on screen. Before that, and without scripts, the true value is in the page. */
function Figure({ value, className = '' }: { value: string; className?: string }) {
    const [ref, seen] = useSeen<HTMLSpanElement>(0.3)
    const [spun, setSpun] = useState(false)
    useEffect(() => setSpun(!wantsLessMotion()), [])
    return (
        <span ref={ref} className={`font-extrabold leading-[0.8] tracking-[-0.06em] ${className}`}>
            <span className="sr-only">{value}</span>
            <span aria-hidden><Roll text={spun && !seen ? value.replace(/\d/g, (d) => String((Number(d) + 7) % 10)) : value} /></span>
        </span>
    )
}

const HUGE = 'text-[length:min(62vw,40svh)] md:text-[length:min(38vw,64svh)]'

function Promises() {
    // Our model against simply holding the S&P 500 ETF, from the live backtest
    const a = useApi<{ result: BacktestResult }>('/api/model/backtest?symbol=SPY&strategy=arima').data?.result
    const card = 'sticky mb-2 flex flex-col gap-6 overflow-hidden rounded-[28px] p-6 text-ink md:min-h-[min(76svh,800px)] md:rounded-[44px] md:p-10'
    const text = 'max-w-md text-lg leading-7 md:text-xl md:leading-8'
    return (
        <section className="px-2 pb-2">
            <h2 className={`${BIG} px-3 pb-10 md:px-6 md:pb-14`}>Three promises</h2>
            <ul>
                {[
                    { look: 'bg-paper', title: 'files uploaded', text: 'Your trade file is read on your own device and never leaves it. You don’t need an account.' },
                    { look: 'bg-green', title: 'trades placed', text: 'UpTrade doesn’t ask for your broker login, hold your money or send orders. It only reads.' },
                ].map((c, i) => (
                    <li key={c.title} style={{ top: 80 + i * 12 }} className={`${card} min-h-[54svh] justify-between md:flex-row md:items-end md:justify-start md:gap-14 ${c.look}`}>
                        <Figure value="0" className={`pt-2 md:pt-0 ${HUGE}`} />
                        <div>
                            <h3 className="text-[13.2vw] font-extrabold leading-[0.94] tracking-[-0.045em] md:text-[clamp(56px,8.6vw,140px)]">{c.title}</h3>
                            <p className={`mt-3 md:mt-5 ${text}`}>{c.text}</p>
                        </div>
                    </li>
                ))}
                <li style={{ top: 104 }} className={`${card} justify-between bg-coral`}>
                    <div className="grid gap-x-12 gap-y-3 md:grid-cols-[1.4fr_1fr]">
                        <h3 className="max-w-[11ch] text-[clamp(38px,5.4vw,84px)] font-extrabold leading-[0.94] tracking-[-0.045em]">We show where our model loses</h3>
                        <p className={`md:pt-2 ${text}`}>A good-looking backtest is easy to pick. We publish ours either way.{a && <> Since {new Date(a.start * 1000).getFullYear()} it returned {fmtPct(a.totalReturn, 0)} on the S&amp;P 500 fund SPY after fees. Just holding it returned {fmtPct(a.buyHoldReturn, 0)}.</>} <Link href="/research" className="font-bold underline underline-offset-4 hover:no-underline">Read our peer-reviewed research</Link></p>
                    </div>
                    {a && (
                        <div className="mt-4 grid gap-7 md:grid-cols-2 md:gap-10">
                            {[{ label: 'Our model', v: a.totalReturn }, { label: 'Just holding', v: a.buyHoldReturn }].map(({ label, v }) => (
                                <p key={label} className="grid gap-4 md:gap-7"><span className="text-lg font-bold md:text-2xl">{label}</span><Figure value={fmtPct(v, 0)} className="text-[length:min(31vw,20svh)] md:text-[length:min(16vw,40svh)]" /></p>
                            ))}
                        </div>
                    )}
                </li>
            </ul>
        </section>
    )
}

function Closing() {
    return (
        <section className="relative flex h-[82svh] max-h-[960px] min-h-[540px] md:h-[100svh] flex-col items-center justify-center overflow-hidden px-5 pb-[16vh] text-center">
            <HeroVideo name="closing" />
            <h2 className={`relative ${BIG} max-w-[13ch] text-balance`}>Your last 100 trades know something</h2>
            <Link href="/checkup" className={`relative mt-8 ${YELLOW} transition active:scale-95 md:text-lg`}>Check my trades</Link>
            <p className="relative mt-5 text-[15px] text-paper/80">Describes past trades only. Not investment advice.</p>
        </section>
    )
}

export function Home() {
    const example = useExample()
    return (
        <div className="bg-ink text-paper">
            <noscript><style>{'.hm-bars > span { scale: 1 !important } .hm-habits circle { animation: none !important }'}</style></noscript>
            <p className="bg-coral px-4 py-2.5 text-center text-sm font-semibold leading-6 text-ink sm:text-[15px]">Free in beta. Your file stays in your browser.</p>
            <Hero />
            <TradesStory {...example} />
            <Habits {...example} />
            <Luck {...example} />
            <Terminal />
            <Promises />
            <Closing />
        </div>
    )
}
