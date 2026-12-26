'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
    AreaSeries, BarSeries, CandlestickSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries, LineStyle, LastPriceAnimationMode, PriceScaleMode, TrackingModeExitMode,
    createChart, createSeriesMarkers,
    type IChartApi, type IPriceLine, type ISeriesApi, type SeriesType, type Time, type UTCTimestamp,
} from 'lightweight-charts'
import type { BarsResponse, Candle, Interval } from '@/lib/market/types'
import { bollinger, ema, macd, rsi, sma, type Analysis, type Series } from '@/lib/model/uptrade'
import { C, displaySymbol, fmtPct, fmtPrice, tone, useApi } from './hooks'
import type { ScrubRef } from './price-slab'

export type ChartType = 'candles' | 'hollow' | 'heikin' | 'bars' | 'line' | 'area'
export type IndicatorKey = 'vol' | 'sma20' | 'sma50' | 'sma200' | 'ema20' | 'bb' | 'rsi' | 'macd'
export type Tool = 'cursor' | 'trend' | 'hline'

const PALE = '#ffee9c'
const GREY = '#8c8c8c'

export const INDICATOR_META: Record<IndicatorKey, { label: string; color: string; pane?: boolean }> = {
    vol: { label: 'Volume', color: GREY },
    sma20: { label: 'SMA 20', color: PALE },
    sma50: { label: 'SMA 50', color: C.accent },
    sma200: { label: 'SMA 200', color: '#d0d0d0' },
    ema20: { label: 'EMA 20', color: PALE },
    bb: { label: 'Bollinger Bands', color: GREY },
    rsi: { label: 'RSI 14', color: C.accent, pane: true },
    macd: { label: 'MACD', color: C.accent, pane: true },
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

interface Props {
    symbol: string
    interval: Interval
    chartType: ChartType
    indicators: IndicatorKey[]
    showForecast: boolean
    showAnomalies: boolean
    logScale: boolean
    tool: Tool
    clearToken: number
    active: boolean
    compact?: boolean
    /** With several charts on screen, each says which stock it is */
    titled?: boolean
    className?: string
    onActivate: () => void
    onToolDone: () => void
    onQuote?: (q: BarsResponse['quote']) => void
    /** Only the active chart has one: it tells the big price which bar is under the finger or mouse */
    scrubRef?: ScrubRef
}

type Drawing = { kind: 'hline'; price: number } | { kind: 'trend'; a: { t: number; p: number }; b: { t: number; p: number } }

const ts = (t: number) => t as UTCTimestamp
const line = (vals: Series, candles: Candle[]) =>
    vals.flatMap((v, i) => (v == null ? [] : [{ time: ts(candles[i].time), value: v }]))

function heikinAshi(c: Candle[]): Candle[] {
    const out: Candle[] = []
    c.forEach((b, i) => {
        const close = (b.open + b.high + b.low + b.close) / 4
        const open = i === 0 ? (b.open + b.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2
        out.push({ ...b, open, close, high: Math.max(b.high, open, close), low: Math.min(b.low, open, close) })
    })
    return out
}

export default function ChartPanel(props: Props) {
    const { symbol, interval, chartType, indicators, showForecast, showAnomalies, logScale, tool, clearToken, active, compact } = props
    const containerRef = useRef<HTMLDivElement>(null)
    const chartRef = useRef<IChartApi | null>(null)
    const mainRef = useRef<ISeriesApi<SeriesType> | null>(null)
    const extraRef = useRef<ISeriesApi<SeriesType>[]>([])
    const drawingsRef = useRef<Drawing[]>([])
    const drawnRef = useRef<{ lines: IPriceLine[]; series: ISeriesApi<SeriesType>[] }>({ lines: [], series: [] })
    const pendingRef = useRef<{ t: number; p: number } | null>(null)
    const viewKeyRef = useRef('')
    const toolRef = useRef(tool)
    toolRef.current = tool
    const cbRef = useRef(props)
    cbRef.current = props

    const [pending, setPending] = useState(false)

    const refresh = interval === '5m' || interval === '15m' ? 30000 : interval === '1h' ? 60000 : 120000
    const bars = useApi<BarsResponse>(`/api/market/bars?symbol=${encodeURIComponent(symbol)}&interval=${interval}`, refresh)
    const wantsModel = interval === '1D' && (showForecast || showAnomalies)
    const model = useApi<{ analysis: Analysis }>(wantsModel ? `/api/model/analyze?symbol=${encodeURIComponent(symbol)}` : null)

    const candles = bars.data?.candles
    const quote = bars.data?.quote
    useEffect(() => {
        if (quote) cbRef.current.onQuote?.(quote)
    }, [quote])

    // Every bar with the one before it, by time, for the crosshair
    const barsRef = useRef<Map<number, { bar: Candle; prev?: Candle }>>(new Map())
    useEffect(() => { barsRef.current = new Map(candles?.map((bar, i) => [bar.time, { bar, prev: candles[i - 1] }])) }, [candles])

    const shown = useMemo(() => (candles && chartType === 'heikin' ? heikinAshi(candles) : candles), [candles, chartType])

    // ---- create chart once ----
    useEffect(() => {
        const el = containerRef.current
        if (!el) return
        const intraday = !['1D', '1W', '1M'].includes(interval)
        const chart = createChart(el, {
            autoSize: true,
            layout: {
                background: { type: ColorType.Solid, color: C.panel },
                textColor: C.muted,
                fontSize: 12,
                fontFamily: getComputedStyle(document.body).getPropertyValue('--font-body').trim() || 'ui-monospace, monospace',
                panes: { separatorColor: C.line, separatorHoverColor: 'rgba(255,214,10,0.3)', enableResize: true },
            },
            grid: { vertLines: { visible: false }, horzLines: { color: 'rgba(255,255,255,0.06)' } },
            crosshair: {
                mode: CrosshairMode.Normal,
                vertLine: { color: C.text, width: 1, style: LineStyle.Solid, labelBackgroundColor: C.text },
                horzLine: { color: C.text, width: 1, style: LineStyle.Solid, labelBackgroundColor: C.text },
            },
            // Hold a finger on the chart and slide to read it; lift and the live price comes back
            trackingMode: { exitMode: TrackingModeExitMode.OnTouchEnd },
            rightPriceScale: { borderVisible: false },
            timeScale: { borderVisible: false, timeVisible: intraday, secondsVisible: false, rightOffset: 8 },
            localization: {
                timeFormatter: (t: Time) => {
                    const d = new Date((t as number) * 1000)
                    return intraday
                        ? d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                        : d.toLocaleDateString('en-US', { weekday: 'short', year: '2-digit', month: 'short', day: 'numeric', timeZone: 'UTC' })
                },
            },
        })
        chartRef.current = chart

        chart.subscribeCrosshairMove((param) => {
            const main = mainRef.current, tell = cbRef.current.scrubRef?.current
            if (!tell) return
            const bar = main && param.time ? barsRef.current.get(param.time as number) : undefined
            tell(bar ?? null)
        })

        return () => {
            chart.remove()
            chartRef.current = null
            mainRef.current = null
            extraRef.current = []
            drawnRef.current = { lines: [], series: [] }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [interval])

    useEffect(() => {
        if (tool === 'cursor' && pendingRef.current) {
            pendingRef.current = null
            setPending(false)
        }
    }, [tool])

    // Drawing is handled on the DOM, and by pointer rather than click: the chart swallows the click a finger makes
    const downRef = useRef({ x: 0, y: 0 })
    function handleDraw(e: React.PointerEvent<HTMLDivElement>) {
        if (Math.hypot(e.clientX - downRef.current.x, e.clientY - downRef.current.y) > 8) return
        const chart = chartRef.current, main = mainRef.current, el = containerRef.current
        const t = toolRef.current
        if (!chart || !main || !el || t === 'cursor') return
        const rect = el.getBoundingClientRect()
        const x = e.clientX - rect.left, y = e.clientY - rect.top
        if (x > chart.timeScale().width() || y > chart.paneSize(0).height) return
        const price = main.coordinateToPrice(y)
        const time = chart.timeScale().coordinateToTime(x) as number | null
        if (price == null) return
        if (t === 'hline') {
            drawingsRef.current.push({ kind: 'hline', price })
            renderDrawings()
            cbRef.current.onToolDone()
        } else if (t === 'trend' && time != null) {
            const a = pendingRef.current
            if (!a) {
                pendingRef.current = { t: time, p: price }
                setPending(true)
                return
            }
            pendingRef.current = null
            setPending(false)
            if (a.t !== time) {
                drawingsRef.current.push({ kind: 'trend', a, b: { t: time, p: price } })
                renderDrawings()
            }
            cbRef.current.onToolDone()
        }
    }

    function renderDrawings() {
        const chart = chartRef.current, main = mainRef.current
        if (!chart || !main) return
        drawnRef.current.lines.forEach((l) => { try { main.removePriceLine(l) } catch { } })
        drawnRef.current.series.forEach((s) => { try { chart.removeSeries(s) } catch { } })
        drawnRef.current = { lines: [], series: [] }
        for (const d of drawingsRef.current) {
            if (d.kind === 'hline') {
                drawnRef.current.lines.push(main.createPriceLine({ price: d.price, color: C.accent, lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: true, title: '' }))
            } else {
                const [p, q] = d.a.t < d.b.t ? [d.a, d.b] : [d.b, d.a]
                const s = chart.addSeries(LineSeries, { color: C.accent, lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false })
                s.setData([{ time: ts(p.t), value: p.p }, { time: ts(q.t), value: q.p }])
                drawnRef.current.series.push(s)
            }
        }
    }

    useEffect(() => {
        drawingsRef.current = []
        pendingRef.current = null
        setPending(false)
        renderDrawings()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clearToken, symbol, interval])

    // ---- (re)build series ----
    const forecast = showForecast && interval === '1D' ? model.data?.analysis.forecast : undefined
    const anomalies = showAnomalies && interval === '1D' ? model.data?.analysis.anomalies : undefined
    const indicatorKey = indicators.join(',')

    useEffect(() => {
        const chart = chartRef.current
        if (!chart || !shown?.length || !candles) return

        const viewKey = `${symbol}|${interval}`
        const keepRange = viewKeyRef.current === viewKey ? chart.timeScale().getVisibleLogicalRange() : null

        // tear down
        drawnRef.current.series.forEach((s) => { try { chart.removeSeries(s) } catch { } })
        drawnRef.current = { lines: [], series: [] }
        extraRef.current.forEach((s) => { try { chart.removeSeries(s) } catch { } })
        extraRef.current = []
        if (mainRef.current) { try { chart.removeSeries(mainRef.current) } catch { } }
        while (chart.panes().length > 1) chart.removePane(chart.panes().length - 1)

        const last = candles[candles.length - 1].close
        const width = containerRef.current?.clientWidth ?? 800
        const narrow = width < 520
        const precision = last < 1 ? 4 : 2
        const priceFormat = { type: 'price' as const, precision, minMove: 1 / 10 ** precision }
        const data = shown.map((c) => ({ time: ts(c.time), open: c.open, high: c.high, low: c.low, close: c.close }))

        let main: ISeriesApi<SeriesType>
        // Lines take the day's colour, the same as the big price
        const day = tone(quote?.change ?? 0)
        const lastPriceAnimation = calm() ? LastPriceAnimationMode.Disabled : LastPriceAnimationMode.Continuous
        if (chartType === 'line') {
            main = chart.addSeries(LineSeries, { color: day, lineWidth: 3, lastPriceAnimation, priceFormat })
            main.setData(data.map((d) => ({ time: d.time, value: d.close })))
        } else if (chartType === 'area') {
            main = chart.addSeries(AreaSeries, { lineColor: day, topColor: `${day}59`, bottomColor: `${day}00`, lineWidth: 3, lastPriceAnimation, priceFormat })
            main.setData(data.map((d) => ({ time: d.time, value: d.close })))
        } else if (chartType === 'bars') {
            main = chart.addSeries(BarSeries, { upColor: C.up, downColor: C.down, priceFormat })
            main.setData(data)
        } else {
            const hollow = chartType === 'hollow'
            main = chart.addSeries(CandlestickSeries, {
                upColor: hollow ? 'rgba(0,0,0,0)' : C.up, downColor: C.down,
                borderUpColor: C.up, borderDownColor: C.down, wickUpColor: C.up, wickDownColor: C.down, priceFormat,
            })
            main.setData(data)
        }
        // The library writes white on our green and coral, which is hard to read; a hair lighter and it picks black
        main.applyOptions({ priceLineColor: day === C.up ? '#22ce75' : '#ff8d7b' })
        mainRef.current = main
        const add = <T extends SeriesType>(s: ISeriesApi<T>) => (extraRef.current.push(s as any), s)
        const closes = candles.map((c) => c.close)

        const has = (k: IndicatorKey) => indicators.includes(k)
        if (has('vol') && candles.some((c) => c.volume > 0)) {
            const v = add(chart.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false }))
            v.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })
            v.setData(candles.map((c) => ({ time: ts(c.time), value: c.volume, color: `${tone(c.close - c.open)}55` })))
        }
        const overlay = (vals: Series, color: string, width: 1 | 2 = 1, style = LineStyle.Solid) =>
            add(chart.addSeries(LineSeries, { color, lineWidth: width, lineStyle: style, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false })).setData(line(vals, candles))
        if (has('sma20')) overlay(sma(closes, 20), INDICATOR_META.sma20.color)
        if (has('sma50')) overlay(sma(closes, 50), INDICATOR_META.sma50.color, 2)
        if (has('sma200')) overlay(sma(closes, 200), INDICATOR_META.sma200.color)
        if (has('ema20')) overlay(ema(closes, 20), INDICATOR_META.ema20.color, 1, LineStyle.Dashed)
        if (has('bb')) {
            const b = bollinger(closes)
            overlay(b.upper, INDICATOR_META.bb.color)
            overlay(b.mid, INDICATOR_META.bb.color, 1, LineStyle.Dotted)
            overlay(b.lower, INDICATOR_META.bb.color)
        }

        let pane = 1
        if (has('rsi')) {
            const s = add(chart.addSeries(LineSeries, { color: INDICATOR_META.rsi.color, lineWidth: 1, priceLineVisible: false }, pane))
            s.setData(line(rsi(closes), candles))
            s.createPriceLine({ price: 70, color: C.muted, lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: '' })
            s.createPriceLine({ price: 30, color: C.muted, lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: '' })
            pane++
        }
        if (has('macd')) {
            const m = macd(closes)
            add(chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, pane)).setData(
                m.hist.flatMap((v, i) => (v == null ? [] : [{ time: ts(candles[i].time), value: v, color: `${tone(v)}aa` }])),
            )
            add(chart.addSeries(LineSeries, { color: C.accent, lineWidth: 1, priceLineVisible: false, lastValueVisible: false }, pane)).setData(line(m.line, candles))
            add(chart.addSeries(LineSeries, { color: C.text, lineWidth: 1, priceLineVisible: false, lastValueVisible: false }, pane)).setData(line(m.signal, candles))
            pane++
        }
        const panes = chart.panes()
        if (panes.length > 1) panes.forEach((p, i) => p.setStretchFactor(i === 0 ? (compact ? 2.5 : 4) : 1))

        if (forecast?.length) {
            const anchor = { time: ts(candles[candles.length - 1].time), value: last }
            const fl = (key: 'value' | 'lower' | 'upper') => [anchor, ...forecast.map((f) => ({ time: ts(f.time), value: f[key] }))]
            add(chart.addSeries(LineSeries, { color: C.text, lineWidth: 2, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: !narrow, title: narrow ? '' : 'Forecast', priceFormat })).setData(fl('value'))
            add(chart.addSeries(LineSeries, { color: 'rgba(255,255,255,0.6)', lineWidth: 1, lineStyle: LineStyle.Dotted, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false })).setData(fl('upper'))
            add(chart.addSeries(LineSeries, { color: 'rgba(255,255,255,0.6)', lineWidth: 1, lineStyle: LineStyle.Dotted, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false })).setData(fl('lower'))
        }

        if (anomalies?.length) {
            const times = new Set(candles.map((c) => c.time))
            createSeriesMarkers(main, anomalies.filter((a) => times.has(a.time)).map((a) => (
                a.kind === 'volume'
                    ? { time: ts(a.time), position: 'belowBar' as const, shape: 'circle' as const, color: C.muted, size: 0.6 }
                    : { time: ts(a.time), position: a.value > 0 ? 'belowBar' as const : 'aboveBar' as const, shape: a.value > 0 ? 'arrowUp' as const : 'arrowDown' as const, color: a.value > 0 ? C.up : C.down }
            )))
        }

        chart.priceScale('right').applyOptions({ mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal })
        renderDrawings()

        if (keepRange) chart.timeScale().setVisibleLogicalRange(keepRange)
        else {
            // About five pixels a bar, so a phone shows weeks you can read rather than a year you can't.
            // The forecast arrives after the prices, so leave its room now.
            const n = candles.length, bars = Math.min(180, Math.round(width / 5))
            chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - bars), to: n + (showForecast && interval === '1D' ? Math.min(34, bars / 5) : 5) })
        }
        if (viewKeyRef.current !== viewKey && !calm()) {
            // A new chart draws itself from left to right
            containerRef.current?.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 800, easing: 'cubic-bezier(.65,0,.2,1)' })
        }
        if (viewKeyRef.current !== viewKey) chart.clearCrosshairPosition()
        viewKeyRef.current = viewKey
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shown, chartType, indicatorKey, forecast, anomalies, logScale, compact])

    const lines = compact ? [] : indicators.filter((k) => !INDICATOR_META[k].pane && k !== 'vol')
    const notes = compact ? [] : [
        indicators.includes('vol') && candles?.length && !candles.some((c) => c.volume > 0) && 'No volume data for this one',
        (showForecast || showAnomalies) && interval !== '1D' && 'The forecast and odd days show on 1D',
    ].filter(Boolean)

    return (
        <div
            className={`relative h-full min-h-0 w-full overflow-hidden rounded-[26px] bg-panel ${tool !== 'cursor' ? 'cursor-crosshair' : ''} ${props.className ?? ''}`}
            onMouseDown={props.onActivate}
            onPointerDown={(e) => { downRef.current = { x: e.clientX, y: e.clientY } }}
            onPointerUp={handleDraw}
        >
            <div ref={containerRef} className={`absolute inset-x-1 bottom-1 transition-opacity duration-300 ${props.titled ? 'top-12' : 'top-9'} ${candles ? '' : 'opacity-20'}`} />
            {active && <div aria-hidden className="pointer-events-none absolute inset-0 z-10 rounded-[26px]" style={{ boxShadow: `inset 0 0 0 3px ${C.accent}` }} />}

            <div className="pointer-events-none absolute inset-x-4 top-3 z-10 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[13px] font-semibold leading-5 lg:inset-x-5">
                {props.titled && (
                    <span className="mr-1 flex items-baseline gap-2 text-[17px] font-extrabold tracking-[-0.02em]">
                        {displaySymbol(symbol)}
                        {quote && <span className="text-[15px] font-bold tabular-nums" style={{ color: tone(quote.change) }}>{fmtPrice(quote.price)} {fmtPct(quote.changePercent, 2, true)}</span>}
                    </span>
                )}
                {lines.map((k) => <Key key={k} color={INDICATOR_META[k].color}>{INDICATOR_META[k].label}</Key>)}
                {!compact && forecast?.length ? <Key color={C.text} dashed>Forecast, next {forecast.length} days</Key> : null}
                {notes.map((n) => <span key={String(n)} className="text-paper/65">{n}</span>)}
            </div>

            {pending && <div className="ut-pop pointer-events-none absolute left-1/2 top-12 z-10 -translate-x-1/2 rounded-full bg-yellow px-4 py-2 text-[15px] font-bold text-ink">Now pick the second point</div>}

            {bars.loading && !candles && <div className="absolute inset-0 z-10 flex items-center justify-center text-[17px] font-bold">Loading {displaySymbol(symbol)}</div>}
            {bars.error && !candles && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 px-6 text-center">
                    <span className="text-[19px] font-bold">{displaySymbol(symbol)} didn’t load</span>
                    <span className="text-[15px] text-paper/75">{bars.error}</span>
                </div>
            )}
        </div>
    )
}

const Key = ({ color, dashed, children }: { color: string; dashed?: boolean; children: React.ReactNode }) => (
    <span className="flex items-center gap-1.5 text-paper/80">
        <span aria-hidden className="w-4" style={{ borderTop: `3px ${dashed ? 'dashed' : 'solid'} ${color}` }} />{children}
    </span>
)
