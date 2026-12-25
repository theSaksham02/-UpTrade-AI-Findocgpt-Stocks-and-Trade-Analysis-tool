import { describe, expect, it } from 'vitest'
import { analyze, chanceOfWorse, checkNext } from '@/lib/checkup/analyze'
import { estimateFees } from '@/lib/checkup/fees'
import { parseTrades, TradeFileError, type Fill } from '@/lib/checkup/parse'
import { sampleCsv } from '@/lib/checkup/sample'
import { buildTrades } from '@/lib/checkup/trades'
import { headline } from '@/lib/checkup/words'
import { money } from '@/lib/currency'

const HEAD = 'symbol,isin,trade_date,exchange,segment,series,trade_type,auction,quantity,price,trade_id,order_id,order_execution_time'
let n = 0
const row = (symbol: string, side: string, qty: number, price: number, date: string, time: string, o: { ex?: string; seg?: string; order?: string } = {}) =>
    `${symbol},,${date},${o.ex ?? 'NSE'},${o.seg ?? (/(CE|PE|FUT)$/.test(symbol) ? 'FO' : 'EQ')},EQ,${side},false,${qty},${price},T${++n},${o.order ?? `O${n}`},${date}T${time}`
const file = (...rows: string[]) => [HEAD, ...rows].join('\n')
const tradesOf = (...rows: string[]) => buildTrades(parseTrades([file(...rows)]).fills)

describe('reading the file', () => {
    it('finds columns by name, in any order, below a title row', () => {
        const { fills, hasTimes } = parseTrades(['Tradebook for AB1234\n\nPrice,Quantity,Trade Type,Symbol,Trade Date\n"1,250.50",10,BUY,infy,09-01-2026\n1260,10,sell,INFY,09/01/2026'])
        expect(fills.map((f) => [f.symbol, f.side, f.qty, f.price, f.day])).toEqual([['INFY', 'buy', 10, 1250.5, '2026-01-09'], ['INFY', 'sell', 10, 1260, '2026-01-09']])
        expect(hasTimes).toBe(false)
    })

    it('tells stocks, futures and options apart', () => {
        const kinds = ['INFY', 'RELIANCE', 'NIFTY26JANFUT', 'NIFTY2610623500CE', 'BANKNIFTY26JAN51000PE'].map((s) => parseTrades([file(row(s, 'buy', 1, 1, '2026-01-05', '10:00:00'))]).fills[0].kind)
        expect(kinds).toEqual(['equity', 'equity', 'future', 'option', 'option'])
    })

    it('counts what it could not use instead of dropping it silently', () => {
        const good = row('INFY', 'buy', 10, 100, '2026-01-05', '10:00:00')
        const { fills, skipped } = parseTrades([file(good, good, 'INFY,,not-a-date,NSE,EQ,EQ,buy,false,1,1,T9,O9,', row('USDINR26JANFUT', 'buy', 1, 88, '2026-01-05', '10:00:00', { ex: 'CDS', seg: 'CDS' }))])
        expect(fills).toHaveLength(1)
        expect(skipped).toEqual({ unreadable: 1, otherMarkets: 1, duplicates: 1 })
    })

    it('explains files it cannot use', () => {
        expect(() => parseTrades(['PK\u0003\u0004'])).toThrow(/choose CSV/)
        expect(() => parseTrades(['name,email\na,b'])).toThrow(TradeFileError)
        expect(() => parseTrades(['symbol,trade_date,quantity\nINFY,2026-01-05,1'])).toThrow(/trade type.*price/)
        expect(() => parseTrades([HEAD])).toThrow(/No trades/)
        expect(() => parseTrades([file(row('INFY', 'buy', 1, 1, '2026-02-31', '10:00:00'))])).toThrow(/No trades/)
    })
})

describe('currency and fees in the file', () => {
    const HEADER = 'symbol,trade_date,trade_type,quantity,price,currency,commission,trade_id,order_execution_time'
    const usd = (side: string, qty: number, price: number, fee: string, time: string, currency = 'USD') => `ACME,2026-05-04,${side},${qty},${price},${currency},${fee},T${++n},2026-05-04T${time}`

    it('uses the broker’s own fees and currency instead of estimating', () => {
        const r = analyze(parseTrades([[HEADER, usd('buy', 100, 50, '-1.25', '10:00:00'), usd('sell', 100, 52, '1.25', '11:00:00')].join('\n')]))
        expect(r).toMatchObject({ currency: 'USD', feesFromFile: true, gross: 200, fees: 2.5, net: 197.5 })
        expect(headline(r)).toBe('You made $200 on your trades and kept $198 after fees.')
    })

    it('shares one fill’s fee between the two trades it belongs to', () => {
        const r = analyze(parseTrades([[HEADER, usd('buy', 100, 50, '1', '10:00:00'), usd('sell', 200, 52, '4', '11:00:00'), usd('buy', 100, 51, '1', '12:00:00')].join('\n')]))
        expect(r.trades).toBe(2)
        expect(r.fees).toBeCloseTo(6, 6)
    })

    it('still reads a file with no currency column as rupees, with estimated fees', () => {
        const r = analyze(parseTrades([file(row('INFY', 'buy', 10, 100, '2026-01-05', '10:00:00'), row('INFY', 'sell', 10, 110, '2026-01-05', '11:00:00'))]))
        expect(r).toMatchObject({ currency: 'INR', feesFromFile: false })
        expect(r.fees).toBeGreaterThan(0)
    })

    it('refuses to add different currencies together', () => {
        expect(() => parseTrades([[HEADER, usd('buy', 1, 50, '1', '10:00:00'), usd('sell', 1, 50, '1', '10:05:00', 'AED')].join('\n')])).toThrow(/mixes currencies/)
        expect(() => parseTrades([[HEADER, usd('buy', 1, 50, '1', '10:00:00', 'EUR')].join('\n')])).toThrow(/EUR/)
    })

    it('writes amounts the way each currency is written', () => {
        expect([money(1234567, 'USD'), money(1234567, 'INR'), money(1234567, 'AED')]).toEqual(['$1,234,567', '₹12,34,567', 'AED\u00a01,234,567'])
        expect(money(-42.4, 'USD')).toBe('−\u2060$42')
        expect(money(-0.2, 'USD')).toBe('$0')
    })
})

describe('matching buys and sells', () => {
    it('joins part fills and part exits into one trade', () => {
        const { trades } = tradesOf(
            row('INFY', 'buy', 60, 100, '2026-01-05', '10:00:00', { order: 'A' }), row('INFY', 'buy', 40, 100, '2026-01-05', '10:00:00', { order: 'A' }),
            row('INFY', 'sell', 50, 110, '2026-01-05', '11:00:00'), row('INFY', 'sell', 50, 90, '2026-01-05', '12:00:00'))
        expect(trades).toHaveLength(1)
        expect(trades[0]).toMatchObject({ side: 'long', size: 10000, gross: 0, addedToLoser: false })
        expect((trades[0].closeTime - trades[0].openTime) / 60000).toBe(120)
    })

    it('splits an order that reverses the position', () => {
        const { trades, unclosed } = tradesOf(row('NIFTY26JANFUT', 'buy', 65, 100, '2026-01-05', '10:00:00'), row('NIFTY26JANFUT', 'sell', 130, 110, '2026-01-05', '10:30:00'), row('NIFTY26JANFUT', 'buy', 65, 105, '2026-01-05', '11:00:00'))
        expect(trades.map((t) => [t.side, t.gross])).toEqual([['long', 650], ['short', 325]])
        expect(unclosed.count).toBe(0)
    })

    it('spots adding to a losing position, but not one order filled at several prices', () => {
        const added = tradesOf(row('INFY', 'buy', 10, 100, '2026-01-05', '10:00:00'), row('INFY', 'buy', 10, 95, '2026-01-05', '10:20:00'), row('INFY', 'sell', 20, 96, '2026-01-05', '11:00:00'))
        expect(added.trades[0].addedToLoser).toBe(true)
        const oneOrder = tradesOf(row('INFY', 'buy', 10, 100, '2026-01-05', '10:00:00', { order: 'A' }), row('INFY', 'buy', 10, 99, '2026-01-05', '10:05:00', { order: 'A' }), row('INFY', 'sell', 20, 96, '2026-01-05', '11:00:00'))
        expect(oneOrder.trades[0].addedToLoser).toBe(false)
        const winner = tradesOf(row('INFY', 'buy', 10, 100, '2026-01-05', '10:00:00'), row('INFY', 'buy', 10, 105, '2026-01-05', '10:20:00'), row('INFY', 'sell', 20, 110, '2026-01-05', '11:00:00'))
        expect(winner.trades[0].addedToLoser).toBe(false)
    })

    it('does not treat old shares being sold as a short trade', () => {
        const r = tradesOf(row('TCS', 'sell', 10, 3000, '2026-01-05', '10:00:00'), row('TCS', 'buy', 10, 2900, '2026-01-20', '10:00:00'), row('TCS', 'sell', 10, 2950, '2026-01-22', '10:00:00'))
        expect(r.soldFromBefore).toBe(1)
        expect(r.trades.map((t) => t.gross)).toEqual([500])
    })

    it('reports options with no closing trade, since the file cannot show how they expired', () => {
        const r = tradesOf(row('NIFTY26JAN24000CE', 'buy', 65, 100, '2026-01-05', '10:00:00'))
        expect(r.trades).toHaveLength(0)
        expect(r.unclosed).toEqual({ count: 1, optionCount: 1, optionPremiumPaid: 6500 })
    })
})

describe('fees', () => {
    const fill = (o: Partial<Fill>): Fill => ({ symbol: 'X', kind: 'option', exchange: 'NSE', side: 'buy', qty: 100, price: 100, time: 0, day: '2026-05-04', orderId: 'a', ...o })

    it('matches a hand-worked option trade', () => {
        // ₹10,000 bought, ₹12,000 sold. STT 0.15% × 12,000 = 18. Stamp 0.003% × 10,000 = 0.30.
        // Exchange 0.03553% × 22,000 = 7.8166. SEBI 0.0001% × 22,000 = 0.022. Brokerage 40. GST 18% × 47.8386 = 8.6109
        expect(estimateFees([fill({}), fill({ side: 'sell', price: 120, orderId: 'b' })], 'option')).toBeCloseTo(18 + 0.3 + 47.8386 * 1.18, 3)
    })

    it('charges brokerage per order, not per part fill', () => {
        const one = estimateFees([fill({ qty: 100 })], 'option'), split = estimateFees([fill({ qty: 50 }), fill({ qty: 50 })], 'option')
        expect(split).toBeCloseTo(one, 6)
    })

    it('uses the lower tax rate before 1 April 2026', () => {
        const sell = (day: string) => estimateFees([fill({ side: 'sell', day })], 'option')
        expect(sell('2026-04-01') - sell('2026-03-31')).toBeCloseTo(10000 * 0.0005, 6)
    })

    it('charges no brokerage on shares held overnight', () => {
        // 0.1% STT + 0.015% stamp on ₹1,00,000, plus exchange and SEBI charges with GST
        expect(estimateFees([fill({ kind: 'equity', qty: 1000 })], 'delivery')).toBeCloseTo(100 + 15 + (3.07 + 0.1) * 1.18, 3)
    })
})

describe('the report', () => {
    // One stock trade a day, plus an optional second trade shortly after it
    const days = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 4, 1 + i)).toISOString().slice(0, 10))
    const trade = (day: string, from: string, to: string, points: number, qty = 100) => [row('INFY', 'buy', qty, 1000, day, from), row('INFY', 'sell', qty, 1000 + points, day, to)]

    it('finds a planted habit and prices it', () => {
        const rows = days.flatMap((d, i) => [...trade(d, '10:00:00', '10:30:00', i % 2 ? 12 : -8), ...trade(d, '10:40:00', '11:00:00', i % 2 ? 12 : -15)])
        const r = analyze(parseTrades([file(...rows)]))
        const h = r.habits.find((x) => x.id === 'after-loss')!
        expect(r.trades).toBe(80)
        expect(h).toMatchObject({ count: 20, verdict: 'clear' })
        expect(h.total).toBeLessThan(-30000)
        expect(r.habits[0].id).toBe('after-loss')
        expect(r.gross - r.fees).toBeCloseTo(r.net, 6)
    })

    it('does not count a loss from another day, or one more than 30 minutes ago', () => {
        const r = analyze(parseTrades([file(...trade(days[0], '15:20:00', '15:29:00', -5), ...trade(days[1], '09:16:00', '10:00:00', -5), ...trade(days[1], '10:31:00', '11:00:00', 5))]))
        expect(r.habits.find((x) => x.id === 'after-loss')!.count).toBe(0)
    })

    it('says so when there are too few trades', () => {
        const r = analyze(parseTrades([file(...trade(days[0], '10:00:00', '10:30:00', -5), ...trade(days[0], '10:35:00', '10:40:00', -50))]))
        expect(r.habits.every((h) => h.verdict === 'too-few' && h.chance === null)).toBe(true)
    })

    it('flags size against earlier trades only', () => {
        const rows = days.slice(0, 12).flatMap((d, i) => trade(d, '10:00:00', '10:30:00', 5, i === 0 ? 900 : i === 10 ? 250 : 100))
        expect(analyze(parseTrades([file(...rows)])).habits.find((h) => h.id === 'oversized')!.count).toBe(1)
    })

    it('leaves out anything timed when the file has no times', () => {
        const r = analyze(parseTrades(['symbol,trade_date,trade_type,quantity,price\nINFY,2026-05-04,buy,1,100\nINFY,2026-05-04,sell,1,90']))
        expect(r.habits.map((h) => h.id)).toEqual(['oversized'])
        expect(r.heldLosersMinutes).toBeNull()
    })

    it('rarely cries wolf when results are pure luck', () => {
        // 200 random traders with no habit at all. Each test should call "clear" about 1.25% of the time.
        let seed = 7, clear = 0
        const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
        for (let k = 0; k < 200; k++) {
            const all = Array.from({ length: 120 }, () => (rnd() < 0.5 ? 900 : -1000) * (0.5 + rnd()))
            const total = all.slice(0, 25).reduce((s, x) => s + x, 0)
            if (chanceOfWorse(all, 25, total) < 0.0125) clear++
        }
        expect(clear).toBeLessThanOrEqual(8)
    })

    it('agrees with the shortcut used for very large files', () => {
        const all = Array.from({ length: 2000 }, (_, i) => Math.sin(i * 12.9898) * 1000)
        const total = [...all].sort((a, b) => a - b).slice(900, 1000).reduce((s, x) => s + x, 0) - 9000
        const slow = chanceOfWorse(all, 100, total), fast = chanceOfWorse([...all, 0], 100, total)
        expect(Math.abs(slow - fast)).toBeLessThan(0.03)
    })

    it('checks a planned trade against past habits', () => {
        const r = analyze(parseTrades([sampleCsv()]))
        const g = r.groups[0]
        expect(checkNext(r, { group: g.key, size: g.usualSize, tradesToday: 0, minutesSinceLoss: null })).toEqual([])
        expect(checkNext(r, { group: g.key, size: g.usualSize * 3, tradesToday: 0, minutesSinceLoss: 5 }).map((h) => h.id).sort()).toEqual(['after-loss', 'oversized'])
    })

    it('gives the demo the same answer every time', () => {
        const a = analyze(parseTrades([sampleCsv()]))
        expect(analyze(parseTrades([sampleCsv()]))).toEqual(a)
        expect(a.habits.find((h) => h.id === 'after-loss')!.verdict).toBe('clear')
        expect(a.notes.skipped).toEqual({ unreadable: 0, otherMarkets: 0, duplicates: 0 })
    })
})
