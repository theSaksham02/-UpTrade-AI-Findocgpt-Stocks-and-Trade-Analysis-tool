import type { Habit, Limits, Report, Verdict } from '@/lib/checkup/analyze'
import { money, type Currency } from '@/lib/currency'
import { feesName, HABIT_TITLE, habitLine, habitRule, verdictOf } from '@/lib/checkup/words'
import { CORAL, GREEN } from '@/lib/theme'

const TONE: Record<Verdict, string> = {
    clear: 'border-coral bg-coral text-ink font-medium',
    maybe: 'border-paper/60 text-paper',
    none: 'border-paper/25 text-paper/75',
    'too-few': 'border-dashed border-paper/30 text-paper/65',
}

export function VerdictTag({ habit }: { habit: Habit }) {
    return <span className={`inline-block whitespace-nowrap rounded-full border px-3 py-0.5 text-[13px] ${TONE[habit.count ? habit.verdict : 'none']}`}>{verdictOf(habit).label}</span>
}

/** Before fees, fees and after fees as bars from a shared zero line */
export function FeeBar({ report: r }: { report: Pick<Report, 'gross' | 'fees' | 'net' | 'currency' | 'feesFrom'> }) {
    const rows = [
        { name: 'Before fees', value: r.gross },
        { name: feesName(r), value: -r.fees },
        { name: 'After fees', value: r.net },
    ]
    const lo = Math.min(0, ...rows.map((x) => x.value)), hi = Math.max(0, ...rows.map((x) => x.value))
    const span = hi - lo || 1
    return (
        <dl className="mt-4 space-y-3">
            {rows.map((x, i) => (
                <div key={x.name} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[130px_1fr_130px]">
                    <dt className={`text-[15px] ${i === 2 ? 'font-semibold' : 'text-paper/75'}`}>{x.name}</dt>
                    <dd className={`text-right font-mono text-[15px] tabular-nums sm:order-3 ${i === 2 ? 'font-semibold' : ''}`}>{money(x.value, r.currency)}</dd>
                    <dd aria-hidden className="relative col-span-2 h-7 sm:order-2 sm:col-span-1">
                        <span className="absolute inset-y-0 rounded-md" style={{ left: `${((Math.min(0, x.value) - lo) / span) * 100}%`, width: `${(Math.abs(x.value) / span) * 100}%`, background: x.value < 0 ? CORAL : GREEN }} />
                        <span className="absolute -inset-y-1 w-px bg-paper/50" style={{ left: `${(-lo / span) * 100}%` }} />
                    </dd>
                </div>
            ))}
        </dl>
    )
}

export function HabitRow({ habit: h, limits, currency }: { habit: Habit; limits: Limits; currency: Currency }) {
    return (
        <li className="grid gap-x-8 gap-y-3 border-t border-paper/20 py-7 md:grid-cols-[1fr_260px]">
            <div>
                <h3 className="font-display text-2xl leading-tight md:text-[32px]">{HABIT_TITLE[h.id]}</h3>
                <p className="mt-1.5 text-sm leading-6 text-paper/60">{habitRule(h.id, limits)}</p>
                <p className="mt-3 text-[17px] leading-7">{habitLine(h, currency)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 md:flex-col md:items-end md:text-right">
                <span className="font-display text-[32px] tabular-nums leading-none">{h.count ? money(h.total, currency) : '—'}</span>
                <VerdictTag habit={h} />
                {h.count > 0 && <span className="w-full text-[13px] leading-5 text-paper/60">{verdictOf(h).text}</span>}
            </div>
        </li>
    )
}
