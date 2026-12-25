'use client'

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { CURRENCIES, isCurrency, RATE_SYMBOLS, rateBetween, type Currency } from '@/lib/currency'
import { convertReport, type Report } from '@/lib/checkup/analyze'
import { day } from '@/lib/checkup/words'
import type { Quote } from '@/lib/market/types'
import { useApi } from '@/components/uptrade-terminal/hooks'

const KEY = 'uptrade.currency'
const RATES_URL = `/api/market/quotes?symbols=${encodeURIComponent(RATE_SYMBOLS.join(','))}`

// Dollars, unless a file in another currency is open or the visitor has picked one. A pick always wins.
let picked: Currency | null | undefined
let fromFile: Currency | null = null
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((l) => l())

function saved(): Currency | null {
    try {
        const v = localStorage.getItem(KEY) ?? ''
        return isCurrency(v) ? v : null
    } catch { return null }
}
function subscribe(listener: () => void) {
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) { picked = saved(); changed() } }
    listeners.add(listener)
    window.addEventListener('storage', onStorage)
    return () => { listeners.delete(listener); window.removeEventListener('storage', onStorage) }
}
function current(): Currency {
    if (picked === undefined) picked = saved()
    return picked ?? fromFile ?? 'USD'
}
function pick(c: Currency) {
    picked = c
    try { localStorage.setItem(KEY, c) } catch { }
    changed()
}

export const useCurrency = () => useSyncExternalStore<Currency>(subscribe, current, () => 'USD')

/** While a report is open, the site shows the file's own currency unless the visitor picked another */
export function useFileCurrency(currency: Currency | null) {
    useEffect(() => {
        fromFile = currency
        changed()
        return () => { fromFile = null; changed() }
    }, [currency])
}

/** The report in the chosen currency, with a line saying which rate was used. Without a rate it stays as it was. */
export function useConverted(report: Report): { report: Report; rate: number; note: string | null } {
    const from = report.currency, to = useCurrency()
    const { data, error } = useApi<{ quotes: Record<string, Quote> }>(from === to ? null : RATES_URL)
    return useMemo(() => {
        if (from === to) return { report, rate: 1, note: null }
        if (!data && !error) return { report, rate: 1, note: `Getting the exchange rate. Amounts are in ${from} until then.` }
        const found = rateBetween(from, to, data?.quotes ?? {})
        if (!found) return { report, rate: 1, note: `We couldn’t get an exchange rate, so amounts are still in ${from}.` }
        const { rate } = found
        const sum = rate >= 1 ? `1 ${from} = ${rate.toFixed(2)} ${to}` : `1 ${to} = ${(1 / rate).toFixed(2)} ${from}`
        return { report: convertReport(report, to, rate), rate, note: `Converted from ${from} at ${sum}, the rate on ${day(found.day)}. Every trade uses that one rate.` }
    }, [report, from, to, data, error])
}

// Pages with amounts of our own to convert. Market prices stay in the currency they trade in.
const CONVERTS = ['/', '/checkup']
const NAME: Record<Currency, string> = { USD: 'US dollars', AED: 'UAE dirhams', INR: 'Indian rupees' }

export function CurrencySwitch({ className = '' }: { className?: string }) {
    const currency = useCurrency()
    if (!CONVERTS.includes(usePathname() || '/')) return null
    return (
        <select
            aria-label="Currency" title="Show amounts in" value={currency} onChange={(e) => pick(e.target.value as Currency)}
            className={`h-11 shrink-0 cursor-pointer rounded-full border-0 bg-transparent px-2 text-[15px] font-semibold text-paper hover:bg-paper/10 ${className}`}
        >
            {CURRENCIES.map((c) => <option key={c} value={c} className="bg-ink text-paper">{c}</option>)}
        </select>
    )
}

/** The same choice, spelled out for the full-screen menu */
export function CurrencyPicker() {
    const currency = useCurrency()
    return (
        <fieldset className="mt-8">
            <legend className="text-base text-paper/70">Show amounts in</legend>
            <div className="mt-3 flex gap-2">
                {CURRENCIES.map((c) => (
                    <label key={c} className="cursor-pointer rounded-full border border-paper/40 px-5 py-2.5 text-base font-semibold hover:border-paper has-[:checked]:border-yellow has-[:checked]:bg-yellow has-[:checked]:text-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-paper">
                        <input type="radio" name="currency" value={c} checked={currency === c} onChange={() => pick(c)} className="sr-only" aria-label={NAME[c]} />{c}
                    </label>
                ))}
            </div>
            <p className="mt-3 max-w-xs text-sm leading-6 text-paper/70">For the check-up and its example. Stock prices stay in the currency they trade in.</p>
        </fieldset>
    )
}
