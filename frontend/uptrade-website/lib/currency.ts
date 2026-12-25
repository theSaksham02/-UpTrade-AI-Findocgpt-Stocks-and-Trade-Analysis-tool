export type Currency = 'USD' | 'AED' | 'INR'

export const isCurrency = (s: string): s is Currency => s === 'USD' || s === 'AED' || s === 'INR'

// \u00a0 keeps "AED" on the same line as its amount
const SIGN: Record<Currency, string> = { USD: '$', AED: 'AED\u00a0', INR: '₹' }

/** A whole amount, such as $1,234, AED 1,234 or ₹1,23,456 */
export function money(v: number, currency: Currency): string {
    const n = Math.round(v)
    // \u2060 stops a line break between the minus and the amount, which would make a loss read as a gain
    return `${n < 0 ? '−\u2060' : ''}${SIGN[currency]}${Math.abs(n).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US')}`
}
