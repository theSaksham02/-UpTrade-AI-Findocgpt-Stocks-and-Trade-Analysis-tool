'use client'

import { CORAL, GREEN } from '@/lib/theme'
import Link from 'next/link'
import type { Quote } from '@/lib/market/types'
import { price } from '@/lib/currency'
import { fmtPct } from '@/components/uptrade-terminal/hooks'

export const UP = GREEN
export const DOWN = CORAL

export type OverviewItem = { symbol: string; quote: Quote; spark: { time: number; value: number }[] }
export type ScanItem = {
    symbol: string; name: string; price: number; changePercent: number; score: number
    stance: 'Bullish' | 'Neutral' | 'Bearish'; signal: string; projectedChangePct: number; return3M: number; rsi: number | null
}

export function Sparkline({ points, up, className = 'h-10 w-full' }: { points: { value: number }[]; up: boolean; className?: string }) {
    if (points.length < 2) return <div className={className} />
    const vals = points.map((p) => p.value)
    const min = Math.min(...vals), max = Math.max(...vals)
    const W = 100, H = 32
    const xy = vals.map((v, i) => [(i / (vals.length - 1)) * W, H - ((v - min) / (max - min || 1)) * (H - 2) - 1])
    const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join('')
    const color = up ? UP : DOWN
    const id = `g${Math.round(vals[0] * 1000)}${vals.length}${up ? 'u' : 'd'}`
    return (
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={className} aria-hidden>
            <defs>
                <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity="0.25" />
                    <stop offset="100%" stopColor={color} stopOpacity="0" />
                </linearGradient>
            </defs>
            <path d={`${d}L${W},${H}L0,${H}Z`} fill={`url(#${id})`} />
            <path d={d} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </svg>
    )
}

export function QuoteCard({ item }: { item: OverviewItem }) {
    const q = item.quote
    const up = q.changePercent >= 0
    return (
        <Link href={`/app?symbol=${encodeURIComponent(item.symbol)}`} className="block rounded-2xl bg-panel p-4 hover:bg-[#1f1f1f] md:p-5">
            <div className="truncate text-[15px] font-semibold" title={q.name}>{q.name}</div>
            <div className="mt-2 truncate text-xl font-semibold tabular-nums tracking-[-0.02em]">{price(q.price, q)}</div>
            <div className={`text-[15px] tabular-nums ${up ? 'text-green' : 'text-coral'}`}>{fmtPct(q.changePercent, 2, true)}</div>
            <Sparkline points={item.spark} up={item.spark.length > 1 ? item.spark[item.spark.length - 1].value >= item.spark[0].value : up} className="mt-3 h-12 w-full" />
        </Link>
    )
}

export function SkeletonCard() {
    return <div className="h-[178px] animate-pulse rounded-2xl bg-paper/[0.06]" />
}
