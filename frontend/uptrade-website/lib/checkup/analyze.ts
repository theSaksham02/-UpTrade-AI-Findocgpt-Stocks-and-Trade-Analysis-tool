import type { Currency } from '@/lib/currency'
import { chargePerOrder } from './fees'
import type { Kind, ParseResult } from './parse'
import { buildTrades, type Trade, type TradesResult } from './trades'

export type HabitId = 'after-loss' | 'oversized' | 'overtrading' | 'adding-to-loser'

/**
 * clear: this group did worse than the rest, by more than shuffling the results usually produces
 * maybe: did worse, but luck could explain it
 * none: did no worse than the rest
 * too-few: not enough trades on one side to compare
 */
export type Verdict = 'clear' | 'maybe' | 'none' | 'too-few'

export interface Habit {
    id: HabitId
    count: number
    total: number
    average: number
    othersAverage: number
    /** Share of random shuffles in which a group this size did at least this badly */
    chance: number | null
    verdict: Verdict
}

export interface Limits {
    /** "After a loss" means opened within this many minutes */
    afterLossMinutes: number
    /** "Oversized" means more than this many times the usual size */
    oversizeTimes: number
    /** "Overtrading" means trades after this many in a day */
    tradesPerDay: number
}

export interface Group { key: string; kind: Kind; side: Trade['side']; count: number; usualSize: number }

export interface Report {
    currency: Currency
    /** file: listed by the broker. you: a flat cost per order the trader gave us. zerodha: estimated from its published rates. */
    feesFrom: 'file' | 'you' | 'zerodha'
    trades: number
    days: number
    from: string
    to: string
    gross: number
    fees: number
    net: number
    winRate: number
    averageWin: number
    averageLoss: number
    /** Win rate needed to break even at the current average win and loss */
    winRateNeeded: number | null
    heldWinnersMinutes: number | null
    heldLosersMinutes: number | null
    habits: Habit[]
    limits: Limits
    groups: Group[]
    hasTimes: boolean
    notes: Pick<TradesResult, 'unclosed' | 'fromBefore'> & Pick<ParseResult, 'skipped' | 'guessedDates' | 'exercised'> & { spreadLegs: number; oldTaxRates: boolean }
}

export const MIN_GROUP = 10
const AFTER_LOSS_MINUTES = 30
const OVERSIZE_TIMES = 2
const SIZE_HISTORY = 20
const SHUFFLES = 4000
// Four habits are tested at once, so each needs stronger evidence than the usual 5% (0.05 / 4)
const CLEAR = 0.0125

const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0)
export function median(a: number[]): number {
    if (!a.length) return 0
    const s = [...a].sort((x, y) => x - y), m = s.length >> 1
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

// Fixed seed: the same file always gives the same report
function random(seed: number) {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

// Normal CDF (Abramowitz & Stegun 26.2.17)
function normalCdf(z: number): number {
    const t = 1 / (1 + 0.2316419 * Math.abs(z))
    const p = Math.exp((-z * z) / 2) * 0.3989422804 * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
    return z < 0 ? p : 1 - p
}

/** Totals of `k` trades picked at random, over and over: what this trader's results look like with no habit in play */
export function randomPicks(all: number[], k: number): number[] {
    const n = all.length, rnd = random(n * 7919 + k), pool = [...all]
    return Array.from({ length: SHUFFLES }, () => {
        let total = 0
        for (let i = 0; i < k; i++) {
            const j = i + Math.floor(rnd() * (n - i))
            const x = pool[j]; pool[j] = pool[i]; pool[i] = x
            total += x
        }
        return total
    })
}

/** How often would `k` trades picked at random total `observed` or worse? */
export function chanceOfWorse(all: number[], k: number, observed: number): number {
    const n = all.length
    if (n > 2000) {
        const m = mean(all), v = all.reduce((s, x) => s + (x - m) ** 2, 0) / n
        const sd = Math.sqrt((k * v * (n - k)) / (n - 1))
        return sd ? normalCdf((observed - k * m) / sd) : 1
    }
    // Rounding differences must not decide a tie
    const limit = observed + Math.abs(observed) * 1e-9 + 1e-9
    return (randomPicks(all, k).filter((total) => total <= limit).length + 1) / (SHUFFLES + 1)
}

function habit(id: HabitId, trades: Trade[], flagged: boolean[]): Habit {
    const all = trades.map((t) => t.net)
    const mine = all.filter((_, i) => flagged[i]), others = all.filter((_, i) => !flagged[i])
    const total = mine.reduce((s, x) => s + x, 0)
    const base = { id, count: mine.length, total, average: mean(mine), othersAverage: mean(others) }
    if (mine.length < MIN_GROUP || others.length < MIN_GROUP) return { ...base, chance: null, verdict: 'too-few' }
    const chance = chanceOfWorse(all, mine.length, total)
    return { ...base, chance, verdict: chance < CLEAR ? 'clear' : base.average < base.othersAverage ? 'maybe' : 'none' }
}

// Sizes are only comparable within a type: an option's premium is not a future's contract value
const groupKey = (t: { kind: Kind; side: Trade['side'] }) => `${t.kind}-${t.side}`
const underlying = (s: string) => s.match(/^(.+?)\d{2}/)?.[1] ?? s

/** Option trades that overlap an opposite-side option on the same underlying, opened within two minutes */
function countSpreadLegs(trades: Trade[]): number {
    const opts = trades.filter((t) => t.kind === 'option')
    const legs = new Set<Trade>()
    for (let i = 0; i < opts.length; i++) {
        for (let j = i + 1; j < opts.length && opts[j].openTime - opts[i].openTime <= 120_000; j++) {
            if (opts[i].side !== opts[j].side && opts[i].symbol !== opts[j].symbol && opts[j].openTime < opts[i].closeTime && underlying(opts[i].symbol) === underlying(opts[j].symbol)) {
                legs.add(opts[i]); legs.add(opts[j])
            }
        }
    }
    return legs.size
}

/** Which habits each trade falls under. A trade can have more than one. */
export function flagTrades(trades: Trade[]): { flags: Record<HabitId, boolean[]>; limits: Limits; days: number } {
    // Trades per day, and each trade's place in its day
    const perDay = new Map<string, number>()
    const place = trades.map((t) => {
        const n = (perDay.get(t.day) ?? 0) + 1
        perDay.set(t.day, n)
        return n
    })
    const limits: Limits = {
        afterLossMinutes: AFTER_LOSS_MINUTES,
        oversizeTimes: OVERSIZE_TIMES,
        tradesPerDay: Math.max(3, Math.ceil(median([...perDay.values()]) * 1.5)),
    }

    const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)
    const losses = trades.filter((t) => t.net < 0).map((t) => t.closeTime).sort((a, b) => a - b)
    let li = 0
    const afterLoss = trades.map((t) => {
        while (li < losses.length && losses[li] <= t.openTime) li++
        const last = losses[li - 1]
        return last !== undefined && dayOf(last) === t.day && t.openTime - last <= AFTER_LOSS_MINUTES * 60_000
    })

    // Compared only with trades that came before it, as you would have known at the time
    const history = new Map<string, number[]>()
    const oversized = trades.map((t) => {
        const past = history.get(groupKey(t)) ?? []
        const big = past.length >= 5 && t.size > OVERSIZE_TIMES * median(past.slice(-SIZE_HISTORY))
        history.set(groupKey(t), [...past.slice(-(SIZE_HISTORY - 1)), t.size])
        return big
    })

    return {
        limits, days: perDay.size,
        flags: { 'after-loss': afterLoss, oversized, overtrading: place.map((n) => n > limits.tradesPerDay), 'adding-to-loser': trades.map((t) => t.addedToLoser) },
    }
}

/** `perOrder` is what the trader says each order costs, for files that don't list fees */
export function analyze(parsed: ParseResult, perOrder?: number): Report {
    const { hasTimes, skipped, currency } = parsed
    if (!currency) throw new Error('Ask for the currency before analyzing')
    const feesFrom = parsed.fees === 'file' ? 'file' : perOrder === undefined && currency === 'INR' ? 'zerodha' : 'you'
    const { trades, unclosed, fromBefore } = buildTrades(feesFrom === 'you' ? chargePerOrder(parsed.fills, perOrder ?? 0) : parsed.fills, feesFrom !== 'zerodha')

    const { flags, limits, days } = flagTrades(trades)
    // Without times of day, only size can be judged
    const ids: HabitId[] = hasTimes ? ['after-loss', 'oversized', 'overtrading', 'adding-to-loser'] : ['oversized']
    const habits = ids.map((id) => habit(id, trades, flags[id]))
    const rank: Record<Verdict, number> = { clear: 0, maybe: 1, none: 2, 'too-few': 3 }
    habits.sort((a, b) => rank[a.verdict] - rank[b.verdict] || a.total - b.total)

    const wins = trades.filter((t) => t.net > 0), lost = trades.filter((t) => t.net < 0)
    const averageWin = mean(wins.map((t) => t.net)), averageLoss = Math.abs(mean(lost.map((t) => t.net)))
    const held = (a: Trade[]) => (hasTimes && a.length ? median(a.map((t) => (t.closeTime - t.openTime) / 60_000)) : null)

    const groups = new Map<string, Trade[]>()
    trades.forEach((t) => groups.set(groupKey(t), [...(groups.get(groupKey(t)) ?? []), t]))

    const gross = trades.reduce((s, t) => s + t.gross, 0), fees = trades.reduce((s, t) => s + t.fees, 0)
    return {
        currency, feesFrom,
        trades: trades.length,
        days,
        from: parsed.fills[0].day,
        to: parsed.fills[parsed.fills.length - 1].day,
        gross, fees, net: gross - fees,
        winRate: trades.length ? wins.length / trades.length : 0,
        averageWin, averageLoss,
        winRateNeeded: wins.length && lost.length ? averageLoss / (averageWin + averageLoss) : null,
        heldWinnersMinutes: held(wins), heldLosersMinutes: held(lost),
        habits, limits, hasTimes,
        groups: [...groups.entries()]
            .map(([key, ts]) => ({ key, kind: ts[0].kind, side: ts[0].side, count: ts.length, usualSize: median(ts.slice(-SIZE_HISTORY).map((t) => t.size)) }))
            .sort((a, b) => b.count - a.count),
        notes: {
            unclosed, fromBefore, skipped, guessedDates: parsed.guessedDates, exercised: parsed.exercised,
            spreadLegs: countSpreadLegs(trades), oldTaxRates: feesFrom === 'zerodha' && parsed.fills[0].day < '2024-10-01',
        },
    }
}

/** The same report with every amount in another currency. Verdicts don't change, because every trade is scaled alike. */
export function convertReport(r: Report, currency: Currency, rate: number): Report {
    const { unclosed } = r.notes
    return {
        ...r, currency,
        gross: r.gross * rate, fees: r.fees * rate, net: r.net * rate, averageWin: r.averageWin * rate, averageLoss: r.averageLoss * rate,
        habits: r.habits.map((h) => ({ ...h, total: h.total * rate, average: h.average * rate, othersAverage: h.othersAverage * rate })),
        groups: r.groups.map((g) => ({ ...g, usualSize: g.usualSize * rate })),
        notes: { ...r.notes, unclosed: { ...unclosed, optionPremiumPaid: unclosed.optionPremiumPaid * rate } },
    }
}

export interface NextTrade { group: string; size: number; tradesToday: number; minutesSinceLoss: number | null }

/** Which of the trader's own habits a planned trade would repeat. Never says whether to take it. */
export function checkNext(report: Report, next: NextTrade): Habit[] {
    const g = report.groups.find((x) => x.key === next.group)
    const matches: Partial<Record<HabitId, boolean>> = {
        'after-loss': next.minutesSinceLoss !== null && next.minutesSinceLoss <= report.limits.afterLossMinutes,
        oversized: !!g && g.count >= 5 && next.size > report.limits.oversizeTimes * g.usualSize,
        overtrading: next.tradesToday + 1 > report.limits.tradesPerDay,
    }
    return report.habits.filter((h) => matches[h.id] && h.count > 0)
}
