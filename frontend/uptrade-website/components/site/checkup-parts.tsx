import type { Habit, Limits, Report, Verdict } from '@/lib/checkup/analyze'
import { HABIT_TITLE, habitLine, habitRule, inr, verdictOf } from '@/lib/checkup/words'

const TONE: Record<Verdict, string> = {
    clear: 'border-[#e5534b] bg-[#e5534b]/15 text-[#ffb1aa]',
    maybe: 'border-[#e8b04a]/60 text-[#e8b04a]',
    none: 'border-[#ecebe6]/25 text-[#ecebe6]/75',
    'too-few': 'border-dashed border-[#ecebe6]/30 text-[#ecebe6]/65',
}

export function VerdictTag({ habit }: { habit: Habit }) {
    return <span className={`inline-block whitespace-nowrap rounded-sm border px-2 py-0.5 text-[13px] ${TONE[habit.count ? habit.verdict : 'none']}`}>{verdictOf(habit).label}</span>
}

/** Before fees, fees and after fees as bars from a shared zero line */
export function FeeBar({ report: r }: { report: Pick<Report, 'gross' | 'fees' | 'net'> }) {
    const rows = [
        { name: 'Before fees', value: r.gross },
        { name: 'Estimated fees', value: -r.fees },
        { name: 'After fees', value: r.net },
    ]
    const lo = Math.min(0, ...rows.map((x) => x.value)), hi = Math.max(0, ...rows.map((x) => x.value))
    const span = hi - lo || 1
    return (
        <dl className="mt-4 space-y-3">
            {rows.map((x, i) => (
                <div key={x.name} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[130px_1fr_130px]">
                    <dt className={`text-[15px] ${i === 2 ? 'font-semibold' : 'text-[#ecebe6]/75'}`}>{x.name}</dt>
                    <dd className={`text-right font-mono text-[15px] tabular-nums sm:order-3 ${i === 2 ? 'font-semibold' : ''}`}>{inr(x.value)}</dd>
                    <dd aria-hidden className="relative col-span-2 h-5 bg-[#ecebe6]/[0.04] sm:order-2 sm:col-span-1">
                        <span className="absolute inset-y-0" style={{ left: `${((Math.min(0, x.value) - lo) / span) * 100}%`, width: `${(Math.abs(x.value) / span) * 100}%`, background: x.value < 0 ? '#e5534b' : '#3fb97f' }} />
                        <span className="absolute -inset-y-1 w-px bg-[#ecebe6]/50" style={{ left: `${(-lo / span) * 100}%` }} />
                    </dd>
                </div>
            ))}
        </dl>
    )
}

export function HabitRow({ habit: h, limits }: { habit: Habit; limits: Limits }) {
    return (
        <li className="grid gap-x-8 gap-y-3 border-t border-[#ecebe6]/15 py-6 md:grid-cols-[1fr_260px]">
            <div>
                <h3 className="font-display text-2xl leading-tight md:text-[28px]">{HABIT_TITLE[h.id]}</h3>
                <p className="mt-1.5 text-sm leading-6 text-[#ecebe6]/60">{habitRule(h.id, limits)}</p>
                <p className="mt-3 text-[15px] leading-7">{habitLine(h)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 md:flex-col md:items-end md:text-right">
                <span className="font-mono text-2xl tabular-nums">{h.count ? inr(h.total) : '—'}</span>
                <VerdictTag habit={h} />
                {h.count > 0 && <span className="w-full text-[13px] leading-5 text-[#ecebe6]/60">{verdictOf(h).text}</span>}
            </div>
        </li>
    )
}
