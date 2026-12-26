'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { money } from '@/lib/currency'
import type { Example } from './home'
import { BIG, BLACK } from './page-hero'
import { useSeen, wantsLessMotion } from './use-seen'

const BINS = 45, SECONDS = 2.6

/** Which bar each random pick lands in, on a scale that also fits the habit's own average */
function useBins({ habit, picks }: Example) {
    return useMemo(() => {
        const low = Math.min(habit.average, ...picks), high = Math.max(...picks), pad = (high - low) * 0.05
        const lo = low - pad, step = (high + pad - lo) / BINS
        const at = picks.map((p) => Math.floor((p - lo) / step))
        const full = Array<number>(BINS).fill(0)
        for (const b of at) full[b]++
        return { at, top: Math.max(...full), dot: ((habit.average - lo) / (step * BINS)) * 100, worse: picks.filter((p) => p <= habit.average).length }
    }, [habit, picks])
}

export function Luck(example: Example) {
    const { report, habit, picks } = example
    const { at, top, dot, worse } = useBins(example)
    const [chart, seen] = useSeen<HTMLElement>(0.45)
    // How many of the picks have landed. The page arrives with all of them, so it reads right without scripts.
    const [landed, setLanded] = useState(picks.length)

    useEffect(() => { if (!wantsLessMotion()) setLanded(0) }, [])
    useEffect(() => {
        if (!seen || wantsLessMotion()) return
        let id = 0
        const began = performance.now()
        const tick = (now: number) => {
            const k = Math.min(1, (now - began) / 1000 / SECONDS)
            setLanded(Math.round(picks.length * k * k * (3 - 2 * k)))
            if (k < 1) id = requestAnimationFrame(tick)
        }
        id = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(id)
    }, [seen, picks.length])

    const bins = Array<number>(BINS).fill(0)
    for (let i = 0; i < landed; i++) bins[at[i]]++
    const done = landed === picks.length, n = (v: number) => v.toLocaleString('en-US')

    return (
        <section className="px-2">
            <div className="flex min-h-[calc(100svh-88px)] flex-col overflow-hidden rounded-[28px] bg-green pt-10 text-ink md:rounded-[44px] md:pt-16">
                <div className="grid gap-x-12 gap-y-6 px-5 md:px-10 lg:grid-cols-[1.5fr_1fr]">
                    <h2 className={`${BIG} max-w-[9ch]`}>Bad habit, or bad luck?</h2>
                    <div className="lg:pt-3">
                        <p className="max-w-md text-lg leading-7">Ten bad trades can be bad luck. So we compare each habit with thousands of random picks from your own trades. If luck could explain it, we say so.</p>
                        <Link href="/checkup" className={`mt-6 ${BLACK}`}>Test my trades</Link>
                    </div>
                </div>
                <figure ref={chart} className="mt-auto pt-10">
                    <figcaption className="px-5 md:px-10">
                        <span className="sr-only">{n(picks.length)} random picks of {habit.count} trades from the example. {worse ? `${n(worse)} came out` : 'None came out'} as bad as the {habit.count} trades made after a loss, which averaged {money(habit.average, report.currency)} each.</span>
                        <span aria-hidden className="block text-[clamp(22px,2.4vw,34px)] font-extrabold leading-[1.1] tracking-[-0.03em]">
                            <span className="tabular-nums">{n(landed)}</span> random picks
                            <span className={`block transition-opacity duration-500 ${done ? 'delay-700' : 'opacity-0'}`}>{worse ? `Only ${n(worse)} came out this bad` : 'Not one came out this bad'}</span>
                        </span>
                    </figcaption>
                    <div aria-hidden className="relative mx-3 mt-2 h-[38svh] min-h-[220px] md:mx-8 md:h-[42svh]">
                        <div className="flex h-full items-end gap-[2px] md:gap-1">
                            {bins.map((v, i) => <span key={i} className="flex-1 rounded-t-[3px] bg-ink md:rounded-t-md" style={{ height: `${(v / top) * 100}%` }} />)}
                        </div>
                        <div className="absolute bottom-3" style={{ left: `${dot}%` }}>
                            <span data-landed={done} className="hm-land absolute bottom-0 h-9 w-9 -translate-x-1/2 rounded-full bg-paper md:h-14 md:w-14" />
                            <span className={`absolute bottom-12 left-[-18px] whitespace-nowrap text-[15px] font-bold leading-5 transition-opacity duration-500 md:bottom-[72px] md:left-[-28px] md:text-lg md:leading-6 ${done ? 'delay-700' : 'opacity-0'}`}>{habit.count} rushed trades<br />{money(habit.average, report.currency)} each</span>
                        </div>
                    </div>
                </figure>
            </div>
        </section>
    )
}
