import type { Fill } from './parse'

// Zerodha's published charges, read on 25 Dec 2026 from https://zerodha.com/charges and
// https://support.zerodha.com/.../how-is-the-securities-transaction-tax-stt-calculated
// All rates are percentages of traded value (premium for options).
export const RATES_CHECKED = '25 December 2026'
export const RATES_URL = 'https://zerodha.com/charges'

type Product = 'delivery' | 'intraday' | 'future' | 'option'

const EXCHANGE = {
    NSE: { delivery: 0.00307, intraday: 0.00307, future: 0.00183, option: 0.03553 },
    BSE: { delivery: 0.00375, intraday: 0.00375, future: 0, option: 0.0325 },
}
const STAMP = { delivery: 0.015, intraday: 0.003, future: 0.002, option: 0.003 } // buy side
const SEBI = 0.0001 // ₹10 per crore
const GST = 0.18
const STT_CHANGE = '2026-04-01' // futures 0.02 → 0.05, options sold 0.1 → 0.15

function stt(p: Product, f: Fill): number {
    if (p === 'delivery') return 0.1
    if (f.side === 'buy') return 0
    if (p === 'intraday') return 0.025
    const now = f.day >= STT_CHANGE
    return p === 'future' ? (now ? 0.05 : 0.02) : now ? 0.15 : 0.1
}

/** Estimated Zerodha charges for the fills of one trade, in rupees */
export function estimateFees(fills: Fill[], product: Product): number {
    let taxes = 0, gstable = 0
    const orders = new Map<string, number>()
    for (const f of fills) {
        const value = f.qty * f.price
        taxes += (value * (stt(product, f) + (f.side === 'buy' ? STAMP[product] : 0))) / 100
        gstable += (value * (EXCHANGE[f.exchange][product] + SEBI)) / 100
        orders.set(f.orderId, (orders.get(f.orderId) ?? 0) + value)
    }
    if (product === 'option') gstable += 20 * orders.size
    else if (product !== 'delivery') orders.forEach((v) => { gstable += Math.min(20, v * 0.0003) })
    return taxes + gstable * (1 + GST)
}

/** Puts a flat cost on every order, shared between the fills that make it up */
export function chargePerOrder(fills: Fill[], cost: number): Fill[] {
    const key = (f: Fill) => `${f.symbol}|${f.orderId}`
    const size = new Map<string, number>()
    fills.forEach((f) => size.set(key(f), (size.get(key(f)) ?? 0) + f.qty))
    return fills.map((f) => ({ ...f, fee: (cost * f.qty) / size.get(key(f))! }))
}
