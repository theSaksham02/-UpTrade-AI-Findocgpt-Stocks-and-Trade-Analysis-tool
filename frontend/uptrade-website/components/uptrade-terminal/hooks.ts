'use client'

import { CORAL, GREEN, INK, PANEL, PAPER, YELLOW } from '@/lib/theme'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Quote } from '@/lib/market/types'

async function getJson(url: string, signal?: AbortSignal) {
    const res = await fetch(url, { signal })
    const body = await res.json()
    if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`)
    return body
}

// Model answers are slow to work out and limited to 20 a minute, and the chart and the score panel
// ask for the same one. Each answer is shared for just under five minutes.
const SHARE_MS = 290_000
const shared = new Map<string, { at: number; body: Promise<unknown> }>()
const isModel = (url: string) => url.startsWith('/api/model/')
const sharedCopy = (url: string) => {
    const hit = shared.get(url)
    return hit && Date.now() - hit.at < SHARE_MS ? hit.body : null
}

function request(url: string, signal: AbortSignal): Promise<unknown> {
    if (!isModel(url)) return getJson(url, signal)
    const hit = sharedCopy(url)
    if (hit) return hit
    const body = getJson(url)
    shared.set(url, { at: Date.now(), body })
    body.catch(() => shared.delete(url))
    return body
}

export function useApi<T>(url: string | null, refreshMs?: number) {
    const [data, setData] = useState<T | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [loading, setLoading] = useState(false)

    useEffect(() => {
        setData(null)
        setError(null)
        if (!url) return setLoading(false)
        let cancelled = false
        const ctrl = new AbortController()
        const load = async () => {
            try {
                const body = await request(url, ctrl.signal)
                if (cancelled) return
                setData(body as T)
                setError(null)
            } catch (e) {
                if (!cancelled && (e as Error).name !== 'AbortError') setError((e as Error).message)
            } finally {
                if (!cancelled) setLoading(false)
            }
        }
        setLoading(true)
        // Someone flicking through stocks shouldn't ask the model about each one they pass
        const start = setTimeout(load, isModel(url) && !sharedCopy(url) ? 300 : 0)
        const id = refreshMs ? setInterval(() => document.visibilityState === 'visible' && load(), refreshMs) : null
        return () => {
            cancelled = true
            ctrl.abort()
            clearTimeout(start)
            if (id) clearInterval(id)
        }
    }, [url, refreshMs])

    return { data, error, loading }
}

export function useQuotes(symbols: string[], refreshMs = 15000) {
    const key = symbols.join(',')
    const { data } = useApi<{ quotes: Record<string, Quote> }>(key ? `/api/market/quotes?symbols=${encodeURIComponent(key)}` : null, refreshMs)
    // Keep the last good snapshot while a refresh is in flight
    const last = useRef<Record<string, Quote>>({})
    if (data?.quotes) last.current = data.quotes
    return last.current
}

export function useLocalStorage<T>(key: string, initial: T) {
    const [value, setValue] = useState<T>(initial)
    useEffect(() => {
        try {
            const raw = localStorage.getItem(key)
            if (raw) setValue(JSON.parse(raw))
        } catch { }
    }, [key])
    // Persist only on explicit updates, so the initial default never overwrites a saved value
    const set = useCallback((v: T | ((prev: T) => T)) => {
        setValue((prev) => {
            const next = typeof v === 'function' ? (v as (p: T) => T)(prev) : v
            try { localStorage.setItem(key, JSON.stringify(next)) } catch { }
            return next
        })
    }, [key])
    return [value, set] as const
}

// ------------------------------------------------------------
// Formatting
// ------------------------------------------------------------

export function fmtPrice(v: number | null | undefined) {
    if (v == null || !Number.isFinite(v)) return '—'
    const abs = Math.abs(v)
    const digits = abs >= 1000 ? 2 : abs >= 1 ? 2 : 4
    return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export function fmtPct(v: number | null | undefined, digits = 2, alreadyPct = false) {
    if (v == null || !Number.isFinite(v)) return '—'
    const p = alreadyPct ? v : v * 100
    // Something that rounds to nothing is 0, not +0 or -0
    const s = p.toFixed(digits)
    return Number(s) === 0 ? `${(0).toFixed(digits)}%` : `${p > 0 ? '+' : ''}${s}%`
}

export function fmtCompact(v: number | null | undefined) {
    if (v == null || !Number.isFinite(v)) return '—'
    return Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(v)
}

export function displaySymbol(s: string) {
    return s.replace(/-USD$/, 'USD').replace(/^\^/, '')
}

/** Up is green and down is coral; the sign or arrow beside it always says the same thing in words */
export const tone = (v: number) => (v >= 0 ? C.up : C.down)

// The terminal's palette, built on the site's colours in lib/theme.ts
export const C = {
    bg: INK,
    panel: PANEL,
    raised: '#242424',
    line: '#333333',
    text: PAPER,
    muted: '#a6a6a6',
    up: GREEN,
    down: CORAL,
    accent: YELLOW,
}
