// Reads a broker trade file (CSV) into individual fills. Everything here runs in the visitor's browser.

import { isCurrency, type Currency } from '@/lib/currency'

export type Kind = 'equity' | 'future' | 'option'
export type Side = 'buy' | 'sell'

export interface Fill {
    symbol: string
    kind: Kind
    exchange: 'NSE' | 'BSE'
    side: Side
    qty: number
    price: number
    /** Milliseconds, exchange wall-clock time treated as UTC. Only differences and the date are used. */
    time: number
    /** YYYY-MM-DD */
    day: string
    orderId: string
    /** What the broker charged, when the file says. Always positive. */
    fee?: number
}

export interface ParseResult {
    fills: Fill[]
    /** What the amounts are in. Files that don't say are taken to be Indian. */
    currency: Currency
    /** True when the file lists what the broker charged, so nothing has to be estimated */
    hasFees: boolean
    /** False when the file has dates but no times, so anything measured in minutes is unavailable */
    hasTimes: boolean
    skipped: { unreadable: number; otherMarkets: number; duplicates: number }
}

export class TradeFileError extends Error {}

// Headers are matched by name, never by position: brokers reorder and rename columns
const COLUMNS = {
    symbol: ['symbol', 'tradingsymbol', 'trading_symbol', 'scrip', 'instrument'],
    date: ['trade_date', 'date'],
    time: ['order_execution_time', 'execution_time', 'trade_time', 'time'],
    side: ['trade_type', 'type', 'side', 'transaction_type', 'buy_sell'],
    qty: ['quantity', 'qty', 'traded_quantity'],
    price: ['price', 'trade_price', 'average_price'],
    exchange: ['exchange'],
    segment: ['segment'],
    orderId: ['order_id', 'order_no', 'order_number'],
    tradeId: ['trade_id', 'trade_no', 'trade_number'],
    currency: ['currency'],
    fee: ['commission', 'fees', 'fee', 'charges'],
} as const
type Column = keyof typeof COLUMNS
const REQUIRED: Column[] = ['symbol', 'date', 'side', 'qty', 'price']
const LABEL: Record<Column, string> = {
    symbol: 'symbol', date: 'trade date', time: 'time', side: 'trade type (buy or sell)', qty: 'quantity',
    price: 'price', exchange: 'exchange', segment: 'segment', orderId: 'order ID', tradeId: 'trade ID',
    currency: 'currency', fee: 'fees',
}

export function splitCsv(text: string): string[][] {
    const rows: string[][] = []
    let row: string[] = [], cell = '', quoted = false
    for (let i = 0; i < text.length; i++) {
        const c = text[i]
        if (quoted) {
            if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ }
            else if (c === '"') quoted = false
            else cell += c
        } else if (c === '"') quoted = true
        else if (c === ',') { row.push(cell); cell = '' }
        else if (c === '\n' || c === '\r') {
            if (c === '\r' && text[i + 1] === '\n') i++
            row.push(cell); cell = ''
            if (row.some((x) => x.trim())) rows.push(row)
            row = []
        } else cell += c
    }
    row.push(cell)
    if (row.some((x) => x.trim())) rows.push(row)
    return rows
}

const norm = (h: string) => h.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

function findHeader(rows: string[][]) {
    let best: { at: number; cols: Partial<Record<Column, number>>; found: number } | null = null
    for (let r = 0; r < Math.min(rows.length, 40); r++) {
        const names = rows[r].map(norm)
        const cols: Partial<Record<Column, number>> = {}
        for (const key of Object.keys(COLUMNS) as Column[]) {
            for (const alias of COLUMNS[key]) {
                const at = names.indexOf(alias)
                if (at >= 0) { cols[key] = at; break }
            }
        }
        const found = REQUIRED.filter((k) => cols[k] !== undefined).length
        if (!best || found > best.found) best = { at: r, cols, found }
    }
    return best
}

const pad = (n: number) => String(n).padStart(2, '0')

function parseDay(s: string): string | null {
    const iso = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/)
    const dmy = s.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/)
    const [y, m, d] = iso ? [+iso[1], +iso[2], +iso[3]] : dmy ? [+dmy[3], +dmy[2], +dmy[1]] : [0, 0, 0]
    const t = new Date(Date.UTC(y, m - 1, d))
    // Rejects impossible dates such as 31 February instead of rolling them over
    if (!y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null
    return `${y}-${pad(m)}-${pad(d)}`
}

function parseClock(s: string): number | null {
    const m = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i)
    if (!m) return null
    let h = +m[1]
    if (m[4]) h = (h % 12) + (m[4].toLowerCase() === 'pm' ? 12 : 0)
    if (h > 23 || +m[2] > 59) return null
    return ((h * 60 + +m[2]) * 60 + +(m[3] ?? 0)) * 1000
}

const parseNumber = (s: string) => {
    const t = s.replace(/[₹$,\s]/g, '')
    return t && /^-?\d*\.?\d+$/.test(t) ? Number(t) : NaN
}

function kindOf(symbol: string): Kind {
    if (/\d.*(CE|PE)$/.test(symbol)) return 'option'
    if (/\d.*FUT$/.test(symbol)) return 'future'
    return 'equity'
}

export function parseTrades(texts: string[]): ParseResult {
    const fills: Fill[] = []
    const skipped = { unreadable: 0, otherMarkets: 0, duplicates: 0 }
    const seen = new Set<string>()
    let timed = 0, charged = 0
    const currencies = new Set<Currency>()

    for (const text of texts) {
        if (text.startsWith('PK')) throw new TradeFileError('That is an Excel file. Download the tradebook again and choose CSV.')
        const rows = splitCsv(text)
        const header = findHeader(rows)
        if (!header || header.found < 2) throw new TradeFileError('This doesn’t look like a trade file. Choose the tradebook CSV from your broker.')
        const missing = REQUIRED.filter((k) => header.cols[k] === undefined)
        if (missing.length) throw new TradeFileError(`The file is missing these columns: ${missing.map((k) => LABEL[k]).join(', ')}.`)

        for (const row of rows.slice(header.at + 1)) {
            const get = (k: Column) => (header.cols[k] === undefined ? '' : (row[header.cols[k]!] ?? '').trim())
            const symbol = get('symbol').toUpperCase()
            const day = parseDay(get('date'))
            const s = get('side').toLowerCase()
            const side: Side | null = s === 'buy' || s === 'b' ? 'buy' : s === 'sell' || s === 's' ? 'sell' : null
            const qty = Math.abs(parseNumber(get('qty')))
            const price = parseNumber(get('price'))
            if (!symbol || !day || !side || !(qty > 0) || !(price >= 0)) { skipped.unreadable++; continue }

            const ex = get('exchange').toUpperCase(), seg = get('segment').toUpperCase()
            // Currency and commodity contracts have multipliers the file doesn't give, so their results would be wrong
            if (/^(CDS|BCD|MCX|NCDEX|NCO)$/.test(ex) || /^(CDS|COM|CUR|MCX|CD|CO)$/.test(seg)) { skipped.otherMarkets++; continue }

            const money = get('currency').toUpperCase() || 'INR'
            if (!isCurrency(money)) throw new TradeFileError(`This file has trades in ${money.slice(0, 12)}. The check-up reads dollars, dirhams and rupees for now.`)
            currencies.add(money)
            if (currencies.size > 1) throw new TradeFileError('This file mixes currencies. Add one file per currency, one at a time.')

            const tradeId = get('tradeId')
            if (tradeId) {
                const key = [symbol, day, tradeId, side, qty, price].join('|')
                if (seen.has(key)) { skipped.duplicates++; continue }
                seen.add(key)
            }

            const clock = parseClock(get('time'))
            if (clock !== null) timed++
            const fee = parseNumber(get('fee'))
            if (!Number.isNaN(fee)) charged++
            const time = Date.parse(`${day}T00:00:00Z`) + (clock ?? 0)
            fills.push({
                symbol, day, side, qty, price, time,
                kind: kindOf(symbol),
                exchange: ex.startsWith('B') ? 'BSE' : 'NSE',
                orderId: get('orderId') || `${time}|${side}`,
                ...(Number.isNaN(fee) ? {} : { fee: Math.abs(fee) }),
            })
        }
    }
    if (!fills.length) {
        throw new TradeFileError(skipped.otherMarkets
            ? 'This file only has currency or commodity trades. The check-up covers stocks, futures and options on NSE and BSE.'
            : 'No trades could be read from this file.')
    }
    // Stable sort keeps the broker's order for fills with the same timestamp
    fills.sort((a, b) => a.time - b.time)
    return { fills, currency: [...currencies][0], hasFees: charged === fills.length, hasTimes: timed === fills.length, skipped }
}
