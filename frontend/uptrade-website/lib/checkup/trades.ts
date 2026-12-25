import { estimateFees } from './fees'
import type { Fill, Kind } from './parse'

/** One position, from the first order that opened it until nothing was left */
export interface Trade {
    symbol: string
    kind: Kind
    side: 'long' | 'short'
    openTime: number
    closeTime: number
    /** Day the position was opened */
    day: string
    /** Largest amount tied up at once: quantity × average entry price */
    size: number
    gross: number
    fees: number
    net: number
    /** Added to the position, in a later order, at a worse price than the average so far */
    addedToLoser: boolean
}

export interface TradesResult {
    trades: Trade[]
    /** Positions with no closing trade: still open, or options that expired */
    unclosed: { count: number; optionCount: number; optionPremiumPaid: number }
    /** Trades that closed something opened before the file starts */
    fromBefore: number
}

interface Open { fills: Fill[]; qty: number; avg: number; size: number; addedToLoser: boolean }

/** `charged`: every fill carries its fee, so use those instead of an estimate */
export function buildTrades(fills: Fill[], charged = false): TradesResult {
    const open = new Map<string, Open>()
    const trades: Trade[] = []
    let fromBefore = 0

    for (const fill of fills) {
        let rest = fill.qty
        const dir = fill.side === 'buy' ? 1 : -1
        let pos = open.get(fill.symbol)

        // Unless the file says a sale opened a short, one left overnight means those shares were bought before this file.
        // In India that is certain: shares can't be held short overnight.
        if (pos && fill.kind === 'equity' && pos.qty < 0 && !pos.fills[0].opens && pos.fills[0].day !== fill.day) {
            fromBefore++
            open.delete(fill.symbol)
            pos = undefined
        }

        // Close first; anything left over opens a new position the other way
        if (pos && Math.sign(pos.qty) !== dir) {
            const used = Math.min(rest, Math.abs(pos.qty))
            pos.fills.push(part(fill, used))
            pos.qty += dir * used
            rest -= used
            if (Math.abs(pos.qty) < 1e-9) {
                trades.push(close(pos, charged))
                open.delete(fill.symbol)
                pos = undefined
            }
        }
        if (rest <= 1e-9) continue
        // The file says this closed something, but nothing here is open
        if (fill.opens === false) { fromBefore++; continue }

        if (!pos) {
            open.set(fill.symbol, { fills: [part(fill, rest)], qty: dir * rest, avg: fill.price, size: rest * fill.price, addedToLoser: false })
            continue
        }
        const held = Math.abs(pos.qty)
        const worse = dir > 0 ? fill.price < pos.avg : fill.price > pos.avg
        const later = fill.orderId !== pos.fills[0].orderId && fill.time - pos.fills[0].time >= 60_000
        if (worse && later) pos.addedToLoser = true
        pos.avg = (pos.avg * held + fill.price * rest) / (held + rest)
        pos.qty += dir * rest
        pos.fills.push(part(fill, rest))
        pos.size = Math.max(pos.size, Math.abs(pos.qty) * pos.avg)
    }

    const unclosed = { count: 0, optionCount: 0, optionPremiumPaid: 0 }
    open.forEach((p) => {
        if (p.fills[0].kind === 'equity' && p.qty < 0 && !p.fills[0].opens) { fromBefore++; return }
        unclosed.count++
        if (p.fills[0].kind !== 'option') return
        unclosed.optionCount++
        if (p.qty > 0) unclosed.optionPremiumPaid += p.qty * p.avg
    })
    trades.sort((a, b) => a.openTime - b.openTime || a.closeTime - b.closeTime)
    return { trades, unclosed, fromBefore }
}

/** Some of a fill, with its share of the fee */
const part = (f: Fill, qty: number): Fill => ({ ...f, qty, ...(f.fee === undefined ? {} : { fee: (f.fee * qty) / f.qty }) })

function close(p: Open, charged: boolean): Trade {
    const first = p.fills[0], last = p.fills[p.fills.length - 1]
    const gross = p.fills.reduce((s, f) => s + (f.side === 'sell' ? 1 : -1) * f.qty * f.price, 0)
    const product = first.kind !== 'equity' ? first.kind : first.day === last.day ? 'intraday' : 'delivery'
    const fees = charged ? p.fills.reduce((s, f) => s + (f.fee ?? 0), 0) : estimateFees(p.fills, product)
    return {
        symbol: first.symbol, kind: first.kind, side: first.side === 'buy' ? 'long' : 'short',
        openTime: first.time, closeTime: last.time, day: first.day,
        size: p.size, gross, fees, net: gross - fees, addedToLoser: p.addedToLoser,
    }
}
