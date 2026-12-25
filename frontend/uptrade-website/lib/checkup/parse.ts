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
    /** Per unit. Where one contract covers many units (US options), that is already multiplied in. */
    price: number
    /** Milliseconds, the file's own clock treated as UTC. Only differences and the date are used. */
    time: number
    /** YYYY-MM-DD */
    day: string
    orderId: string
    /** What the broker charged, when the file says. Negative when the broker paid a rebate. */
    fee?: number
    /** Whether it opened or closed a position, when the file says */
    opens?: boolean
}

export interface ParseResult {
    fills: Fill[]
    /** What the amounts are in, or null when the file doesn't say and we have to ask */
    currency: Currency | null
    /** file: listed by the broker. zerodha: a Zerodha file, so its published rates apply. unknown: we have to ask. */
    fees: 'file' | 'zerodha' | 'unknown'
    /** False when the file has dates but no times, so anything measured in minutes is unavailable */
    hasTimes: boolean
    /** Set when every date could be read two ways, such as 03/04, to the way we read it */
    guessedDates: 'day first' | 'month first' | null
    /** Options that ended by exercise or assignment, so part of their result sits on the shares */
    exercised: number
    skipped: { unreadable: number; notTrades: number; otherMarkets: number; duplicates: number; otherCurrencies: Record<string, number> }
}

export class TradeFileError extends Error {}

// Headers are matched by name, never by position: brokers reorder and rename columns.
// Interactive Brokers' names come from its reporting guide, read on 25 Dec 2026:
// https://www.ibkrguides.com/reportingreference/reportguide/trades_default.htm
const COLUMNS = {
    symbol: ['symbol', 'tradingsymbol', 'trading_symbol', 'scrip', 'instrument', 'ticker'],
    date: ['trade_date', 'tradedate', 'date_time', 'datetime', 'date'],
    time: ['order_execution_time', 'execution_time', 'date_time', 'datetime', 'trade_time', 'tradetime', 'time'],
    side: ['trade_type', 'buy_sell', 'side', 'transaction_type', 'action', 'type'],
    qty: ['quantity', 'qty', 'traded_quantity', 'shares'],
    price: ['price', 't_price', 'trade_price', 'tradeprice', 'average_price'],
    exchange: ['exchange'],
    segment: ['segment'],
    orderId: ['order_id', 'iborderid', 'order_no', 'order_number'],
    tradeId: ['trade_id', 'tradeid', 'trade_no', 'trade_number'],
    currency: ['currency', 'currencyprimary'],
    asset: ['asset_category', 'assetclass', 'asset_class', 'security_type'],
    amount: ['proceeds', 'notional_value', 'trademoney', 'amount'],
    multiplier: ['multiplier'],
    code: ['code', 'notes_codes'],
    openClose: ['open_closeindicator', 'open_close'],
    detail: ['datadiscriminator', 'levelofdetail'],
} as const
type Column = keyof typeof COLUMNS
const REQUIRED = ['symbol', 'date', 'side', 'qty', 'price'] as const
const LABEL: Record<(typeof REQUIRED)[number], string> = { symbol: 'symbol', date: 'trade date', side: 'trade type (buy or sell)', qty: 'quantity', price: 'price' }
// One of these already adds everything up. Otherwise the separate columns are added together.
const FEE_TOTAL = ['comm_fee', 'fees_comm', 'total_fees', 'commissions_fees']
const FEE_PARTS = ['commission', 'ibcommission', 'taxes', 'fees', 'fee', 'charges']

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

interface Table { cols: Partial<Record<Column, number>>; fees: number[]; zerodha: boolean; ibkr: boolean; rows: string[][] }

function columnsOf(header: string[]): Omit<Table, 'rows'> {
    const names = header.map(norm)
    const at = (aliases: readonly string[]) => aliases.map((a) => names.indexOf(a)).filter((i) => i >= 0)
    const cols: Table['cols'] = {}
    for (const key of Object.keys(COLUMNS) as Column[]) {
        const [first] = at(COLUMNS[key])
        if (first !== undefined) cols[key] = first
    }
    const total = at(FEE_TOTAL)
    return { cols, fees: total.length ? total.slice(0, 1) : at(FEE_PARTS), zerodha: names.includes('order_execution_time') && names.includes('segment'), ibkr: names.includes('comm_fee') || names.includes('ibcommission') }
}

const NOT_A_TRADE_FILE = 'This doesn’t look like a trade file. Choose the trade CSV from your broker.'

/** An Interactive Brokers statement holds many tables. Each line starts with its table's name, then Header or Data. */
function statementTables(rows: string[][]): Table[] {
    const tables: Table[] = []
    for (const r of rows) {
        if (norm(r[0]) !== 'trades') continue
        if (norm(r[1] ?? '') === 'header') tables.push({ ...columnsOf(r.slice(2)), rows: [] })
        else if (norm(r[1] ?? '') === 'data') tables[tables.length - 1]?.rows.push(r.slice(2))
    }
    if (!tables.some((t) => t.rows.length)) throw new TradeFileError('This statement has no trades in it. Choose an activity statement, in English, for dates when you traded.')
    return tables
}

function plainTable(rows: string[][]): Table {
    let best: (Table & { found: number }) | null = null
    for (let r = 0; r < Math.min(rows.length, 40); r++) {
        const columns = columnsOf(rows[r])
        const found = REQUIRED.filter((k) => columns.cols[k] !== undefined).length
        if (!best || found > best.found) best = { ...columns, found, rows: rows.slice(r + 1) }
    }
    if (!best || best.found < 2) throw new TradeFileError(NOT_A_TRADE_FILE)
    return best
}

const pad = (n: number) => String(n).padStart(2, '0')
const SLASHED = /(\d{1,2})[-/](\d{1,2})[-/](\d{4}|\d{2})(?!\d)/

function parseDay(s: string, monthFirst: boolean): string | null {
    const ymd = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/) ?? s.match(/^(\d{4})(\d{2})(\d{2})(?!\d)/)
    const other = ymd ? null : s.match(SLASHED)
    let [y, m, d] = [0, 0, 0]
    if (ymd) [y, m, d] = [+ymd[1], +ymd[2], +ymd[3]]
    else if (other) [y, m, d] = [+other[3] + (other[3].length === 2 ? 2000 : 0), +other[monthFirst ? 1 : 2], +other[monthFirst ? 2 : 1]]
    const t = new Date(Date.UTC(y, m - 1, d))
    // Rejects impossible dates such as 31 February instead of rolling them over
    if (!y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null
    return `${y}-${pad(m)}-${pad(d)}`
}

/** Looks through the whole file for a date only one order allows, such as 25/12. Null when none settles it. */
function dateOrder(dates: string[]): { monthFirst: boolean | null; slashed: boolean } {
    const found = dates.filter((d) => !/\d{4}[-/]\d/.test(d)).map((d) => d.match(SLASHED)).filter((m) => !!m)
    const day = found.some((m) => +m![1] > 12), month = found.some((m) => +m![2] > 12)
    return { monthFirst: day === month ? null : month, slashed: found.length > 0 }
}

function parseClock(s: string): number | null {
    const m = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i) ?? s.match(/(?:^|[;,\sT])(\d{2})(\d{2})(\d{2})$/)
    if (!m) return null
    let h = +m[1]
    if (m[4]) h = (h % 12) + (m[4].toLowerCase() === 'pm' ? 12 : 0)
    if (h > 23 || +m[2] > 59) return null
    return ((h * 60 + +m[2]) * 60 + +(m[3] ?? 0)) * 1000
}

const parseNumber = (s: string) => {
    const t = s.replace(/[₹$,\s]/g, '').replace(/^\((.+)\)$/, '-$1')
    return t && /^[-+]?\d*\.?\d+$/.test(t) ? Number(t) : NaN
}

function parseSide(s: string): { side: Side | null; opens?: boolean } {
    const t = s.trim().toLowerCase()
    const side = /^(b|buy|bought|bot)\b/.test(t) ? 'buy' : /^(s|sell|sold|sld)\b/.test(t) ? 'sell' : null
    return { side, opens: /to open|sell short/.test(t) ? true : /to close|to cover/.test(t) ? false : undefined }
}

const INDIAN = /^(NSE|BSE|NFO|BFO|CDS|BCD|MCX|NCDEX|NCO)$/

function kindOf(symbol: string, asset: string, indian: boolean): Kind | 'other' {
    if (asset) {
        if (/^(stk|stocks?|equity|equities|etfs?)$/.test(asset)) return 'equity'
        if (/^(opt|options?|equity_and_index_options|fop|options_on_futures|futures_options)$/.test(asset)) return 'option'
        return /^(fut|futures?)$/.test(asset) ? 'future' : 'other'
    }
    if (indian) return /\d.*(CE|PE)$/.test(symbol) ? 'option' : /\d.*FUT$/.test(symbol) ? 'future' : 'equity'
    // SPY 250117C00500000, SPY 17JAN25 500 C and SPY 01/17/2025 500.00 C
    return /\d{6}[CP]\d+$|\d{1,2}[A-Z]{3}\d{2} [\d.]+ [CP]$|\d{1,2}\/\d{1,2}\/\d{2,4} [\d.]+ ?[CP]$/.test(symbol) ? 'option' : 'equity'
}

/** How many units one contract covers. Null when the file gives no safe way to know. */
function unitsPer(kind: Kind, asset: string, indian: boolean, qty: number, price: number, amount: number, listed: number): number | null {
    if (kind === 'equity' || !price) return 1
    if (listed > 0) return listed
    const ratio = Math.abs(amount) / (qty * price)
    // US stock options cover 100 shares. The amount can include the fee, which is large next to a cheap option, so don't read 116 from it.
    if (kind === 'option' && !indian && !/fop|futures/.test(asset) && !(ratio < 15)) return 100
    if (ratio > 0) return Number(ratio.toPrecision(3))
    return indian ? 1 : null // Indian files already count units, not lots
}

/** `answer` is the currency the visitor picked, for files that don't say */
export function parseTrades(texts: string[], answer?: Currency): ParseResult {
    const found: (Fill & { money: string })[] = []
    const skipped: ParseResult['skipped'] = { unreadable: 0, notTrades: 0, otherMarkets: 0, duplicates: 0, otherCurrencies: {} }
    const seen = new Set<string>(), earlier = new Map<string, number>()
    let timed = 0, exercised = 0, zerodha = true, n = 0, guessedDates: ParseResult['guessedDates'] = null

    for (const text of texts) {
        if (text.startsWith('PK')) throw new TradeFileError('That is an Excel file. Download the trades again and choose CSV.')
        const all = splitCsv(text)
        const statement = all.slice(0, 5).some((r) => norm(r[0]) === 'statement' && norm(r[1] ?? '') === 'header') || all.some((r) => norm(r[0]) === 'trades' && norm(r[1] ?? '') === 'header')
        const tables = statement ? statementTables(all) : [plainTable(all)]
        const mine = new Map<string, number>()

        for (const { cols, fees: feeCols, zerodha: fromZerodha, ibkr, rows } of tables) {
            zerodha &&= fromZerodha
            const cell = (row: string[], k: Column) => (cols[k] === undefined ? '' : (row[cols[k]!] ?? '').trim())
            // Interactive Brokers has no buy or sell column: a minus quantity is a sale
            const bySign = cols.side === undefined && (statement || rows.some((r) => parseNumber(cell(r, 'qty')) < 0))
            const missing = REQUIRED.filter((k) => cols[k] === undefined && !(k === 'side' && bySign))
            if (missing.length) throw new TradeFileError(`The file is missing these columns: ${missing.map((k) => LABEL[k]).join(', ')}.`)

            // Some files list each order and then its parts again. Keep one of them.
            const details = new Set(rows.map((r) => norm(cell(r, 'detail'))))
            const detail = ['execution', 'order', 'trade'].find((d) => details.has(d))

            const written = rows.map((r) => cell(r, 'price') + feeCols.map((i) => r[i] ?? '').join('')).join('')
            const fallback = rows.some((r) => INDIAN.test(cell(r, 'exchange').toUpperCase())) || written.includes('₹') ? 'INR' : written.includes('$') ? 'USD' : answer ?? ''
            const indian = fallback === 'INR'
            const order = dateOrder(rows.map((r) => cell(r, 'date')))
            const monthFirst = order.monthFirst ?? (rows.map((r) => cell(r, 'currency').toUpperCase()).find(Boolean) ?? fallback) === 'USD'
            if (order.slashed && order.monthFirst === null) guessedDates = monthFirst ? 'month first' : 'day first'

            // Interactive Brokers writes a charge as a minus and a rebate as a plus. Elsewhere the sign varies, so any fee is a charge.
            const feeOf = (r: string[]) => feeCols.map((i) => parseNumber(r[i] ?? '')).filter((v) => !Number.isNaN(v)).map((v) => (ibkr ? -v : Math.abs(v)))
            const charged = rows.some((r) => feeOf(r).length)

            for (const row of rows) {
                const get = (k: Column) => cell(row, k)
                if (detail && norm(get('detail')) !== detail) continue
                const symbol = get('symbol').toUpperCase()
                const day = parseDay(get('date'), monthFirst)
                const rawQty = parseNumber(get('qty')), qty = Math.abs(rawQty), price = parseNumber(get('price'))
                const said = bySign ? { side: rawQty < 0 ? 'sell' as const : 'buy' as const } : parseSide(get('side'))
                if (!said.side && get('side') && day) { skipped.notTrades++; continue } // dividends, transfers and the like
                if (!symbol || !day || !said.side || !(qty > 0) || !(price >= 0)) { skipped.unreadable++; continue }
                const side = said.side

                const ex = get('exchange').toUpperCase(), seg = get('segment').toUpperCase(), asset = norm(get('asset'))
                const kind = kindOf(symbol, asset, indian)
                const units = kind === 'other' ? null : unitsPer(kind, asset, indian, qty, price, parseNumber(get('amount')), parseNumber(get('multiplier')))
                // Indian currency and commodity contracts have multipliers the file doesn't give, so their results would be wrong
                if (kind === 'other' || units === null || /^(CDS|BCD|MCX|NCDEX|NCO)$/.test(ex) || /^(CDS|COM|CUR|MCX|CD|CO)$/.test(seg)) { skipped.otherMarkets++; continue }

                const tradeId = get('tradeId')
                const key = [symbol, get('date'), get('time'), tradeId, side, qty, price].join('|')
                if (tradeId) {
                    if (seen.has(key)) { skipped.duplicates++; continue }
                    seen.add(key)
                } else {
                    // Without trade IDs, equal rows in one file can be real. The same rows in a second file are an overlap.
                    const nth = (mine.get(key) ?? 0) + 1
                    mine.set(key, nth)
                    if (nth <= (earlier.get(key) ?? 0)) { skipped.duplicates++; continue }
                }

                const codes = `${get('code')};${get('openClose')}`.split(/[;,\s]+/)
                const o = codes.includes('O'), c = codes.includes('C')
                if (kind === 'option' && codes.some((x) => x === 'A' || x === 'Ex')) exercised++
                const clock = parseClock(get('time') || get('date'))
                if (clock !== null) timed++
                const time = Date.parse(`${day}T00:00:00Z`) + (clock ?? 0)
                const opens = o !== c ? o : 'opens' in said ? said.opens : undefined
                found.push({
                    symbol, day, side, qty, time, kind,
                    price: price * units,
                    exchange: ex.startsWith('B') ? 'BSE' : 'NSE',
                    // Without an order number or a time, take each row as its own order
                    orderId: get('orderId') || (clock === null ? `row ${++n}` : `${time}|${side}`),
                    // A blank next to other charges means nothing was charged
                    ...(charged ? { fee: feeOf(row).reduce((a, v) => a + v, 0) } : {}),
                    ...(opens === undefined ? {} : { opens }),
                    money: get('currency').toUpperCase().slice(0, 12) || fallback,
                })
            }
        }
        mine.forEach((count, key) => earlier.set(key, Math.max(count, earlier.get(key) ?? 0)))
    }

    if (!found.length) {
        throw new TradeFileError(skipped.otherMarkets
            ? 'This file only has trades the check-up can’t read yet, such as currency, commodity or bond trades. It covers stocks, futures and options.'
            : 'No trades could be read from this file.')
    }
    // Amounts in different currencies can't be added up, so keep the one with the most trades and say what was left out
    const counts = new Map<string, number>()
    found.forEach((f) => counts.set(f.money, (counts.get(f.money) ?? 0) + 1))
    const [main] = [...counts].filter(([m]) => !m || isCurrency(m)).sort((a, b) => b[1] - a[1])[0] ?? []
    if (main === undefined) throw new TradeFileError(`This file has trades in ${[...counts.keys()].join(', ')}. The check-up reads US dollars, UAE dirhams and Indian rupees for now.`)
    counts.forEach((count, m) => { if (m !== main) skipped.otherCurrencies[m || 'an unnamed currency'] = count })

    // Stable sort keeps the broker's order for fills with the same timestamp
    const fills = found.filter((f) => f.money === main).map(({ money: _, ...f }) => f).sort((a, b) => a.time - b.time)
    const currency = isCurrency(main) ? main : null
    return {
        fills, currency, guessedDates, exercised, skipped,
        fees: fills.every((f) => f.fee !== undefined) ? 'file' : zerodha && currency === 'INR' ? 'zerodha' : 'unknown',
        hasTimes: timed === found.length,
    }
}
