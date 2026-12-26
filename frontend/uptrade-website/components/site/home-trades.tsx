'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { money } from '@/lib/currency'
import { Roll } from '@/components/uptrade-terminal/ui'
import type { Example } from './home'
import { YELLOW } from './page-hero'
import { useSeen } from './use-seen'

// Where each step starts and how long it lasts, in screen heights
const STEPS = [{ from: 0, length: 80 }, { from: 80, length: 60 }, { from: 140, length: 80 }]

/** Every example trade as a bar. Scrolling picks out the ones made after a loss, then drops them. */
export function TradesStory({ report, trades, habit, note }: Example) {
    const section = useRef<HTMLElement>(null)
    const [step, setStep] = useState(0)
    const [chart, grown] = useSeen<HTMLDivElement>(0.3)

    useEffect(() => {
        const watch = new IntersectionObserver((all) => all.forEach((e) => e.isIntersecting && setStep(Number((e.target as HTMLElement).dataset.step))), { rootMargin: '-50% 0px -50% 0px' })
        section.current!.querySelectorAll('[data-step]').forEach((e) => watch.observe(e))
        return () => watch.disconnect()
    }, [])

    const others = trades.length - habit.count
    const steps = [
        { words: `${trades.length} trades later, you kept`, amount: report.net, tone: 'text-paper' },
        { words: `But ${habit.count} were rushed, minutes after a loss. They cost`, amount: habit.total, tone: 'text-coral' },
        { words: `The other ${others} made`, amount: report.net - habit.total, tone: 'text-green' },
    ]
    const caution = 'This only takes those trades out of the total. It can’t say what you would have done instead.'
    const amounts = steps.map((s) => money(s.amount, report.currency))
    // One size for all three, so the page holds still as the amount changes. \u2060 is invisible.
    const longest = Math.max(...amounts.map((a) => a.replace('\u2060', '').length))

    // Bars share one scale above and below the line
    const best = Math.max(...trades.map((t) => t.net)), worst = -Math.min(...trades.map((t) => t.net)), unit = 94 / (best + worst)
    let kept = 0, dropped = 0

    return (
        <section ref={section} aria-labelledby="trades-title" className="relative h-[220svh]">
            {STEPS.map((s, i) => <div key={i} data-step={i} aria-hidden className="absolute inset-x-0" style={{ top: `${s.from}svh`, height: `${s.length}svh` }} />)}
            <div className="sr-only">
                <h2 id="trades-title">What one habit cost, in an example with made-up trades</h2>
                <ol>{steps.map((s, i) => <li key={s.words}>{s.words} {amounts[i]}.</li>)}</ol>
                <p>{caution}</p>
            </div>

            <div className="sticky top-[72px] flex h-[calc(100svh-72px)] flex-col overflow-hidden pt-[4svh] md:pt-[6svh]">
                <div className="px-5 md:px-8">
                    <p className="text-[15px] text-paper/70">Example with made-up trades{note && <span className="block max-w-2xl">{note}</span>}</p>
                    <div aria-hidden className="mt-4 grid md:mt-6">
                        {steps.map((s, i) => (
                            <p key={i} data-at={i === step ? 'now' : i < step ? 'past' : 'next'} className="hm-line max-w-[21ch] self-end text-balance text-[clamp(27px,3.6vw,54px)] font-bold leading-[1.06] tracking-[-0.03em] [grid-area:1/1]">{s.words}</p>
                        ))}
                    </div>
                    <p aria-hidden style={{ '--n': longest } as CSSProperties} className={`mt-2 whitespace-nowrap text-[length:min(25vw,140vw/var(--n),26svh,280px)] font-extrabold leading-none tracking-[-0.05em] transition-colors duration-500 md:mt-3 ${steps[step].tone}`}>
                        <Roll text={amounts[step]} />
                    </p>
                </div>

                <div ref={chart} aria-hidden className="hm-bars relative mt-[3svh] min-h-0 flex-1" data-grown={grown} data-scene={step} style={{ '--count': step === 2 ? others : trades.length } as CSSProperties}>
                    {trades.map((t, i) => {
                        const gone = t.rushed && step === 2
                        const at = step === 2 ? (t.rushed ? i * (others / trades.length) : kept++) : i
                        const wait = !grown || step === 0 ? i * 4 : step === 1 ? 0 : t.rushed ? dropped++ * 24 : 450 + i * 2
                        return (
                            <span
                                key={i} data-rushed={t.rushed} data-gone={gone}
                                className={t.net < 0 ? 'origin-top bg-coral' : 'origin-bottom bg-green'}
                                style={{ '--at': at, '--h': `${Math.max(1, Math.abs(t.net) * unit)}cqh`, '--y': `${(t.net < 0 ? best : best - t.net) * unit}cqh`, '--turn': `${(i % 2 ? 1 : -1) * (20 + (i % 5) * 14)}deg`, transitionDelay: `${wait}ms` } as CSSProperties}
                            />
                        )
                    })}
                </div>

                <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink from-60% px-5 pb-6 pt-16 transition duration-500 motion-reduce:transition-none md:px-8 md:pb-9 ${step === 2 ? 'delay-1000' : 'invisible translate-y-6 opacity-0'}`}>
                    <div className="flex flex-col items-start gap-4 md:flex-row md:items-center md:gap-8">
                        <Link href="/checkup?demo=1" className={YELLOW}>See the full example</Link>
                        <p aria-hidden className="max-w-md text-[15px] leading-6 text-paper/80">{caution}</p>
                    </div>
                </div>
            </div>
        </section>
    )
}
