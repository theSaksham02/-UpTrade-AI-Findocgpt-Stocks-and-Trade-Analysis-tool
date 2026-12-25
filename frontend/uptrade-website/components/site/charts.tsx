'use client'

import { useEffect, useRef } from 'react'
import { AreaSeries, ColorType, createChart, CrosshairMode, LineSeries, LineStyle, type IChartApi, type UTCTimestamp } from 'lightweight-charts'
import { PAPER, YELLOW } from '@/lib/theme'

const MUTED = 'rgba(255,255,255,0.55)'
const RULE = 'rgba(255,255,255,0.1)'

type Pt = { time: number; value: number }
const ts = (p: Pt) => ({ time: p.time as UTCTimestamp, value: p.value })

function baseChart(el: HTMLElement, opts: { interactive?: boolean; percent?: boolean } = {}): IChartApi {
    return createChart(el, {
        autoSize: true,
        layout: {
            background: { type: ColorType.Solid, color: 'transparent' },
            textColor: MUTED,
            fontFamily: getComputedStyle(document.body).getPropertyValue('--font-body').trim() || 'sans-serif',
            fontSize: 11,
            attributionLogo: false,
        },
        grid: { vertLines: { visible: false }, horzLines: { color: RULE } },
        rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.08 } },
        timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true },
        crosshair: {
            mode: CrosshairMode.Magnet,
            vertLine: { color: 'rgba(255,255,255,0.3)', style: LineStyle.Dashed, labelBackgroundColor: '#262626' },
            horzLine: { color: 'rgba(255,255,255,0.3)', style: LineStyle.Dashed, labelBackgroundColor: '#262626' },
        },
        handleScroll: !!opts.interactive,
        handleScale: !!opts.interactive,
        localization: opts.percent ? { priceFormatter: (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(0)}%` } : undefined,
    })
}

// Price history + ARIMA forecast with its 95% band
export function ForecastChart({ history, forecast }: { history: Pt[]; forecast: { time: number; value: number; lower: number; upper: number }[] }) {
    const ref = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (!ref.current || history.length < 2) return
        const chart = baseChart(ref.current)
        chart.addSeries(AreaSeries, {
            lineColor: PAPER, lineWidth: 2, topColor: 'rgba(255,255,255,0.10)', bottomColor: 'rgba(255,255,255,0)',
            priceLineVisible: false, lastValueVisible: true,
        }).setData(history.map(ts))
        if (forecast.length) {
            const last = history[history.length - 1]
            const line = (k: 'value' | 'lower' | 'upper') => [ts(last), ...forecast.map((f) => ({ time: f.time as UTCTimestamp, value: f[k] }))]
            const band = { color: 'rgba(255,214,10,0.55)', lineWidth: 1 as const, lineStyle: LineStyle.Dotted, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }
            chart.addSeries(LineSeries, band).setData(line('upper'))
            chart.addSeries(LineSeries, band).setData(line('lower'))
            chart.addSeries(LineSeries, { color: YELLOW, lineWidth: 2, lineStyle: LineStyle.Dashed, priceLineVisible: false }).setData(line('value'))
        }
        chart.timeScale().fitContent()
        return () => chart.remove()
    }, [history, forecast])
    return <div ref={ref} className="h-full w-full" />
}

// Several equity curves (as % return) on one chart
export function EquityChart({ series }: { series: { color: string; width?: 1 | 2 | 3; dashed?: boolean; points: Pt[] }[] }) {
    const ref = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (!ref.current || !series.length) return
        const chart = baseChart(ref.current, { percent: true })
        for (const s of series) {
            chart.addSeries(LineSeries, {
                color: s.color, lineWidth: s.width ?? 2, lineStyle: s.dashed ? LineStyle.Dashed : LineStyle.Solid,
                priceLineVisible: false, lastValueVisible: true,
            }).setData(s.points.map((p) => ({ time: p.time as UTCTimestamp, value: (p.value - 1) * 100 })))
        }
        chart.timeScale().fitContent()
        return () => chart.remove()
    }, [series])
    return <div ref={ref} className="h-full w-full" />
}
