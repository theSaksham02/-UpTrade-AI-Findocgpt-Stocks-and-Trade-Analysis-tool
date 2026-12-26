'use client'

import type { CSSProperties } from 'react'
import type { Habit, HabitId } from '@/lib/checkup/analyze'
import { HABIT_TITLE, plural } from '@/lib/checkup/words'
import { money } from '@/lib/currency'
import type { Example } from './home'
import { BIG } from './page-hero'
import { useSeen } from './use-seen'

// In every drawing a dot is a trade, and a bigger dot is a bigger bet
const Dot = ({ x, y, r, at = 0, move = 'hm-drop', fill = 'fill-ink' }: { x: number; y: number; r: number; at?: number; move?: string; fill?: string }) => (
    <circle cx={x} cy={y} r={r} className={`${move} ${fill}`} style={{ animationDelay: `${at}s` } as CSSProperties} />
)

const ART: Record<HabitId, React.ReactNode> = {
    // One loss, then a burst
    'after-loss': (
        <>
            <Dot x={46} y={234} r={26} fill="fill-paper" />
            {[108, 146, 184, 222, 260].map((x, i) => <Dot key={x} x={x} y={243} r={17} at={1.1 + i * 0.13} />)}
            {[127, 165, 203, 241].map((x, i) => <Dot key={x} x={x} y={210} r={17} at={1.8 + i * 0.13} />)}
            {[146, 184, 222].map((x, i) => <Dot key={x} x={x} y={177} r={17} at={2.35 + i * 0.13} />)}
        </>
    ),
    // Four normal bets, then a huge one that makes them jump
    oversized: (
        <>
            {[24, 58, 242, 276].map((x, i) => <g key={x} className="hm-jolt"><Dot x={x} y={246} r={14} at={i * 0.12} /></g>)}
            <Dot x={150} y={184} r={76} at={1} fill="fill-coral" />
        </>
    ),
    // A normal day in white, then it keeps going
    overtrading: (
        <>
            {Array.from({ length: 48 }, (_, i) => <Dot key={i} x={24 + (i % 8) * 36} y={246 - Math.floor(i / 8) * 36} r={13} at={i < 6 ? i * 0.2 : 1.4 + i * 0.045} move="hm-pop" fill={i < 6 ? 'fill-paper' : 'fill-ink'} />)}
        </>
    ),
    // Each step down is a bigger buy
    'adding-to-loser': (
        <>
            {[[30, 38, 13], [82, 82, 21], [150, 138, 33], [240, 204, 54]].map(([x, y, r], i) => <Dot key={x} x={x} y={y} r={r} at={i * 0.55} fill="fill-coral" />)}
        </>
    ),
}

const CARDS: { id: HabitId; look: string; text: string }[] = [
    { id: 'after-loss', look: 'bg-coral text-ink', text: 'You lose, and minutes later you’re back in to win it back. We look at every trade opened within 30 minutes of a loss.' },
    { id: 'oversized', look: 'bg-paper text-ink', text: 'One trade far bigger than you normally make. We look at trades more than twice your usual size at the time.' },
    { id: 'overtrading', look: 'bg-green text-ink', text: 'A few good trades, then a string of extra ones. We look at the trades past your own normal day.' },
    { id: 'adding-to-loser', look: 'bg-[#1b1b1b] text-paper', text: 'The price falls, so you buy more. We look at trades where you added at a worse price than you started with.' },
]

export function Habits({ report }: Example) {
    const [row, playing] = useSeen<HTMLUListElement>(0.25, true)
    const found = (h?: Habit) => (h?.count ? `In the example: ${plural(h.count, 'trade')}, ${money(h.total, report.currency)}` : 'In the example: none found')
    return (
        <section className="py-20 md:py-32">
            <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5 px-5 md:px-8">
                <h2 className={`${BIG} max-w-[12ch]`}>Four habits we look for</h2>
                <p className="max-w-sm text-lg leading-7 text-paper/80">You may know these cost you money. The check-up tells you how much. One trade can count under more than one habit.</p>
            </div>
            <ul ref={row} data-playing={playing} className="hm-habits mt-10 flex snap-x snap-mandatory scroll-px-5 gap-2 overflow-x-auto px-5 md:mt-16 md:scroll-px-2 md:px-2 lg:grid lg:grid-cols-4 lg:overflow-visible">
                {CARDS.map((c) => (
                    <li key={c.id} className={`flex w-[82vw] max-w-[380px] shrink-0 snap-start flex-col overflow-hidden rounded-[28px] p-6 lg:w-auto lg:max-w-none lg:p-7 ${c.look}`}>
                        <svg viewBox="0 0 300 260" className="w-full overflow-visible" aria-hidden>{ART[c.id]}</svg>
                        <h3 className="mt-7 text-balance text-[27px] font-extrabold leading-[1.02] tracking-[-0.035em] xl:text-[32px]">{HABIT_TITLE[c.id]}</h3>
                        <p className="mt-3 text-[16px] leading-6">{c.text}</p>
                        <p className="mt-auto pt-5 text-[16px] font-bold leading-6">{found(report.habits.find((x) => x.id === c.id))}</p>
                    </li>
                ))}
            </ul>
        </section>
    )
}
