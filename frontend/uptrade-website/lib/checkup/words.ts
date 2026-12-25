import { money, type Currency } from '@/lib/currency'
import type { Habit, HabitId, Limits, Report, Verdict } from './analyze'

// All the wording for the report, shared by the page, the homepage example and "Copy as text"

export const pct = (v: number) => `${Math.round(v * 100)}%`
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

export function duration(minutes: number): string {
    if (minutes < 1) return 'under a minute'
    if (minutes < 90) return plural(Math.round(minutes), 'minute')
    if (minutes < 60 * 36) return `${(minutes / 60).toFixed(1)} hours`
    return `${(minutes / 1440).toFixed(1)} days`
}

export const day = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number)
    return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`
}

export const HABIT_TITLE: Record<HabitId, string> = {
    'after-loss': 'Trading again right after a loss',
    oversized: 'Betting much bigger than usual',
    overtrading: 'Trading too many times in a day',
    'adding-to-loser': 'Adding to a losing trade',
}

export function habitRule(id: HabitId, l: Limits): string {
    switch (id) {
        case 'after-loss': return `Opened within ${l.afterLossMinutes} minutes of closing a losing trade.`
        case 'oversized': return `More than ${l.oversizeTimes}× your usual size for that type of trade at the time.`
        case 'overtrading': return `Every trade after your first ${l.tradesPerDay} of the day. That limit is about 1.5× your typical day, and never below 3.`
        case 'adding-to-loser': return 'You added to the position, in a later order, at a worse price than your average.'
    }
}

export const VERDICT: Record<Verdict, { label: string; text: string }> = {
    clear: { label: 'Unlikely to be luck', text: 'Worse than your other trades by more than chance usually explains.' },
    maybe: { label: 'Could be luck', text: 'Worse than your other trades, but chance could explain the gap.' },
    none: { label: 'No sign of a problem', text: 'These did no worse than your other trades.' },
    'too-few': { label: 'Too few trades to tell', text: 'We need at least 10 trades with this habit, and 10 without it.' },
}

export const verdictOf = (h: Pick<Habit, 'count' | 'verdict'>) => (h.count ? VERDICT[h.verdict] : { label: 'None found', text: 'You have no trades like this.' })

export const feesName = (r: Pick<Report, 'feesFrom'>) => (r.feesFrom === 'file' ? 'Fees' : 'Estimated fees')

export function headline(r: Report): string {
    if (r.gross > 0 && r.net < 0) return `You made ${money(r.gross, r.currency)} on your trades, then fees turned it into a loss.`
    if (r.gross <= 0) return `Your trades lost ${money(Math.abs(r.gross), r.currency)} before fees. Fees added ${money(r.fees, r.currency)}.`
    return `You made ${money(r.gross, r.currency)} on your trades and kept ${money(r.net, r.currency)} after fees.`
}

export function habitLine(h: Habit, currency: Currency): string {
    if (!h.count) return 'You have no trades like this.'
    return `${plural(h.count, 'trade')}, ${money(h.total, currency)} in total. Average ${money(h.average, currency)} each, against ${money(h.othersAverage, currency)} for the rest.`
}

/** `note` says how the amounts were converted, when they were */
export function reportText(r: Report, note?: string | null): string {
    return [
        `UpTrade trader check-up · ${day(r.from)} to ${day(r.to)}`,
        `${plural(r.trades, 'closed trade')} over ${plural(r.days, 'day')}`,
        '',
        headline(r),
        `Before fees ${money(r.gross, r.currency)} · ${feesName(r).toLowerCase()} ${money(r.fees, r.currency)} · after fees ${money(r.net, r.currency)}`,
        ...(r.winRateNeeded === null ? [] : [`You win ${pct(r.winRate)} of trades. At your average win and loss, you need ${pct(r.winRateNeeded)} to break even.`]),
        ...(note ? [note] : []),
        '',
        ...r.habits.flatMap((h) => [`${HABIT_TITLE[h.id]}: ${verdictOf(h).label}`, `  ${habitRule(h.id, r.limits)}`, `  ${habitLine(h, r.currency)}`]),
        '',
        'A trade can count under more than one habit, so don’t add the totals together.',
        'Describes past trades only. Not investment advice.',
    ].join('\n')
}
