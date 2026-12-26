export type Currency = 'USD' | 'AED' | 'INR'

export const CURRENCIES: Currency[] = ['USD', 'AED', 'INR']
export const isCurrency = (s: string): s is Currency => s === 'USD' || s === 'AED' || s === 'INR'

// \u00a0 keeps "AED" on the same line as its amount
const SIGN: Record<Currency, string> = { USD: '$', AED: 'AED\u00a0', INR: '₹' }

/** A whole amount, such as $1,234, AED 1,234 or ₹1,23,456 */
export function money(v: number, currency: Currency): string {
    const n = Math.round(v)
    // \u2060 stops a line break between the minus and the amount, which would make a loss read as a gain
    return `${n < 0 ? '−\u2060' : ''}${SIGN[currency]}${Math.abs(n).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US')}`
}

/**
 * A market price in the currency it trades in. Never converted: nobody can trade at a converted price.
 * For a change in price, pass the price itself as `beside` so both show the same number of decimals.
 */
export function price(v: number | null | undefined, q: { symbol: string; currency: string }, beside?: number): string {
    if (v == null || !Number.isFinite(v)) return '—'
    const digits = Math.abs(beside ?? v) >= 1 || v === 0 ? 2 : 4
    const options = { minimumFractionDigits: digits, maximumFractionDigits: digits }
    const locale = q.currency === 'INR' ? 'en-IN' : 'en-US'
    if (q.symbol.startsWith('^')) return v.toLocaleString(locale, options) // an index is in points
    // Codes such as GBp mean pence. The formatter would read that as pounds, so write it out instead.
    if (!/^[A-Z]{3}$/.test(q.currency)) return `${v.toLocaleString(locale, options)}\u00a0${q.currency}`
    return v.toLocaleString(locale, { ...options, style: 'currency', currency: q.currency })
}

export const RATE_SYMBOLS = ['INR=X', 'AED=X']
type Rates = Record<string, { price: number; currency: string; time: number } | undefined>

/** How much of `to` one `from` buys, and the day of that price. Null when a price is missing or odd. */
export function rateBetween(from: Currency, to: Currency, quotes: Rates): { rate: number; day: string } | null {
    let oldest = Infinity
    const perDollar = (c: Currency) => {
        if (c === 'USD') return 1
        const q = quotes[`${c}=X`]
        if (!q || q.currency !== c || !(q.price > 0) || !Number.isFinite(q.time)) return NaN
        oldest = Math.min(oldest, q.time)
        return q.price
    }
    const rate = perDollar(to) / perDollar(from)
    return Number.isFinite(rate) && Number.isFinite(oldest) ? { rate, day: new Date(oldest * 1000).toISOString().slice(0, 10) } : null
}
