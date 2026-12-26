'use client'

import { useEffect, useRef, useState } from 'react'
import { ColorType, LineSeries, createChart, type UTCTimestamp } from 'lightweight-charts'
import { price } from '@/lib/currency'
import type { Quote } from '@/lib/market/types'
import type { Analysis, BacktestResult, Strategy } from '@/lib/model/uptrade'
import { C, displaySymbol, fmtPct, tone, useApi } from './hooks'
import { Chip, Roll, Segmented } from './ui'

const Card = ({ title, children, className = '' }: { title?: string; children: React.ReactNode; className?: string }) => (
    <section className={`rounded-[26px] bg-panel p-5 ${className}`}>
        {title && <h3 className="mb-3 text-[19px] font-extrabold leading-6 tracking-[-0.02em]">{title}</h3>}
        {children}
    </section>
)

const Wait = ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <Card><p className="text-[19px] font-extrabold tracking-[-0.02em]">{title}</p>{children && <p className="mt-1.5 text-[15px] leading-6 text-paper/75">{children}</p>}</Card>
)

const Stat = ({ label, value, color }: { label: string; value: string; color?: string }) => (
    <div>
        <div className="text-[13px] font-medium text-paper/65">{label}</div>
        <div className="text-[17px] font-bold tabular-nums" style={{ color }}>{value}</div>
    </div>
)

const minus = (s: string) => s.replace('-', '−')
const points = (v: number, digits = 0) => minus(fmtPct(v, digits))

/** Starts at zero and moves to its value, so bars grow and numbers roll in when a panel opens */
function useArrive<T extends number>(target: T): T {
    const [v, setV] = useState(0)
    useEffect(() => {
        const id = requestAnimationFrame(() => setV(target))
        return () => cancelAnimationFrame(id)
    }, [target])
    return v as T
}

// ------------------------------------------------------------
// The score (model output)
// ------------------------------------------------------------
function ScoreBlock({ a }: { a: Analysis }) {
    const shown = useArrive(a.scores.composite)
    const color = a.stance === 'Bullish' ? C.up : a.stance === 'Bearish' ? C.down : C.text
    const parts: [string, number, string][] = [
        ['Technical', a.scores.technical, 'Price against its averages, MACD and RSI'],
        ['Momentum', a.scores.momentum, 'Returns over one, three and six months'],
        ['Calm', a.scores.risk, 'High when the price swings less'],
        ['Forecast', a.scores.forecast, 'The model’s projected change'],
    ]
    return (
        <section className="rounded-[26px] p-5 text-ink transition-colors duration-500" style={{ background: color }}>
            <div className="flex items-start justify-between gap-3">
                <h3 className="text-[17px] font-bold leading-6">UpTrade score</h3>
                <span className="text-[15px] font-semibold leading-6">out of 100</span>
            </div>
            <div className="mt-1 flex items-end justify-between gap-3">
                <Roll text={String(shown).padStart(2, '0')} className="text-[116px] font-extrabold leading-[0.86] tracking-[-0.07em]" />
                <span className="pb-1 text-[30px] font-extrabold leading-none tracking-[-0.04em]">{a.stance}</span>
            </div>
            <div className="mt-6 grid grid-cols-4 gap-2">
                {parts.map(([label, v, why], i) => (
                    <div key={label} title={why}>
                        <div className="relative h-28 overflow-hidden rounded-[14px] bg-ink/15" role="img" aria-label={`${label} ${v} out of 100. ${why}.`}>
                            <div className="ut-grow absolute inset-x-0 bottom-0 rounded-[14px] bg-ink" style={{ height: `max(34px, ${v}%)`, animationDelay: `${i * 80}ms` }}>
                                <span className="absolute inset-x-0 top-2 text-center text-[17px] font-extrabold leading-none tabular-nums text-paper">{v}</span>
                            </div>
                        </div>
                        <div className="mt-1.5 text-center text-[13px] font-bold tracking-[-0.02em]">{label}</div>
                    </div>
                ))}
            </div>
        </section>
    )
}

export function ScorePanel({ symbol }: { symbol: string }) {
    const { data, error } = useApi<{ quote: Quote; analysis: Analysis; disclaimer: string }>(`/api/model/analyze?symbol=${encodeURIComponent(symbol)}`)
    if (error) return <Wait title="No score for this one">{error}</Wait>
    if (!data) return <Wait title={`Scoring ${displaySymbol(symbol)}`}>Reading its daily prices.</Wait>
    const a = data.analysis, q = data.quote, rec = a.recommendation
    const end = a.forecast[a.forecast.length - 1]
    const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - end.lower) / (end.upper - end.lower || 1)) * 100))}%`
    const returns: [string, number][] = [['1 month', a.stats.return1M], ['3 months', a.stats.return3M], ['6 months', a.stats.return6M], ['1 year', a.stats.return1Y]]
    const most = Math.max(...returns.map(([, v]) => Math.abs(v)), 0.01)
    const swing = rec.signal === 'Hold' ? undefined : tone(rec.projectedChangePct)

    return (
        <div key={symbol} className="ut-rise flex flex-col gap-2">
            <ScoreBlock a={a} />

            <Card title={`Next ${a.horizon} trading days`}>
                <div className="flex items-baseline justify-between gap-3 text-[34px] font-extrabold leading-none tracking-[-0.04em]" style={{ color: swing }}>
                    <span>{rec.signal}</span><span className="tabular-nums">{minus(fmtPct(rec.projectedChangePct, 1, true))}</span>
                </div>
                <div className="relative mt-6 h-4 rounded-full bg-[#333]" role="img" aria-label={`The model expects between ${price(end.lower, q)} and ${price(end.upper, q)}. Now ${price(a.lastPrice, q)}.`}>
                    <span className="absolute -inset-y-1.5 w-1.5 -translate-x-1/2 rounded-full bg-paper" style={{ left: pos(a.lastPrice) }} />
                </div>
                <div className="mt-2.5 flex justify-between text-[15px] font-bold tabular-nums"><span>{price(end.lower, q)}</span><span>{price(end.upper, q)}</span></div>
                <p className="mt-3 text-[15px] leading-6 text-paper/80">The model is 95% sure the price ends between these two. The white mark is today, {price(a.lastPrice, q)}. Its middle guess is {price(end.value, q)}.</p>
                <p className="mt-2 text-[15px] leading-6 text-paper/80">{rec.reason}</p>
            </Card>

            <Card title="How it has done">
                <div className="space-y-2.5">
                    {returns.map(([label, v]) => (
                        <div key={label} className="flex items-center gap-3 text-[15px] font-semibold">
                            <span className="w-[68px] shrink-0 text-paper/75">{label}</span>
                            <span className="relative h-5 flex-1">
                                <span className="ut-stretch absolute inset-y-0 rounded-[6px]" style={{ background: tone(v), width: `max(4px, ${(Math.abs(v) / most) * 50}%)`, ...(v >= 0 ? { left: '50%', transformOrigin: 'left' } : { right: '50%', transformOrigin: 'right' }) }} />
                            </span>
                            <span className="w-[62px] shrink-0 text-right font-bold tabular-nums" style={{ color: tone(v) }}>{points(v, 1)}</span>
                        </div>
                    ))}
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3">
                    <Stat label="Biggest fall, 1 year" value={points(a.stats.maxDrawdown1Y, 1)} color={C.down} />
                    <Stat label="Yearly swing" value={points(a.stats.volatility, 1).replace('+', '')} />
                </div>
            </Card>

            <Card title="Signals">
                <ul className="space-y-2 text-[15px] font-semibold">
                    {a.signals.map((s) => (
                        <li key={s.label} className="flex justify-between gap-3">
                            <span className="text-paper/75">{s.label}</span>
                            <span className="text-right" style={{ color: s.bullish == null ? undefined : s.bullish ? C.up : C.down }}>{s.bullish == null ? '' : s.bullish ? '▲ ' : '▼ '}{s.value}</span>
                        </li>
                    ))}
                </ul>
            </Card>

            <Card title={a.anomalies.length ? `${a.anomalies.length} odd days` : 'No odd days lately'}>
                <ul className="space-y-2.5 text-[15px] leading-5">
                    {[...a.anomalies].reverse().slice(0, 8).map((x, i) => (
                        <li key={i} className="flex gap-3">
                            <span className="w-[86px] shrink-0 font-semibold tabular-nums text-paper/65">{new Date(x.time * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit', timeZone: 'UTC' })}</span>
                            <span className="font-semibold" style={{ color: x.kind === 'volume' ? undefined : tone(x.value) }}>{x.detail}</span>
                        </li>
                    ))}
                </ul>
            </Card>

            <p className="px-5 pb-3 pt-2 text-[13px] leading-5 text-paper/65">ARIMA({a.model.order.join(',')}) fitted on the last {a.model.trainingBars} daily closes. {data.disclaimer}</p>
        </div>
    )
}

// ------------------------------------------------------------
// News & sentiment
// ------------------------------------------------------------
type NewsResp = { model: string; overall: number; items: { title: string; publisher: string; link: string; time: number; score: number; label: string }[] }

function ago(t: number) {
    const s = Date.now() / 1000 - t
    if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`
    if (s < 86400) return `${Math.round(s / 3600)}h ago`
    return `${Math.round(s / 86400)}d ago`
}

export function NewsPanel({ symbol }: { symbol: string }) {
    const { data, error } = useApi<NewsResp>(`/api/model/sentiment?symbol=${encodeURIComponent(symbol)}`, 300000)
    if (error) return <Wait title="Headlines didn’t load">{error}</Wait>
    if (!data) return <Wait title="Getting the headlines" />
    if (!data.items.length) return <Wait title={`No recent headlines for ${displaySymbol(symbol)}`} />
    const count = (label: string) => data.items.filter((n) => n.label === label).length
    const good = count('positive'), bad = count('negative'), flat = data.items.length - good - bad
    const mood = data.overall > 0.05 ? 'Leaning good' : data.overall < -0.05 ? 'Leaning bad' : 'Mixed'
    return (
        <div key={symbol} className="ut-rise flex flex-col gap-2">
            <Card>
                <p className="text-[34px] font-extrabold leading-none tracking-[-0.04em]" style={{ color: mood === 'Mixed' ? undefined : tone(data.overall) }}>{mood}</p>
                <div className="mt-5 flex h-4 gap-1" role="img" aria-label={`${good} good, ${flat} neutral and ${bad} bad headlines`}>
                    {([[good, C.up], [flat, '#5c5c5c'], [bad, C.down]] as const).map(([n, c]) => n > 0 && <span key={c} className="ut-stretch origin-left rounded-full" style={{ flex: n, background: c }} />)}
                </div>
                <p className="mt-3 text-[15px] leading-6 text-paper/80">{good} good, {flat} neutral, {bad} bad. Scored from the headline alone ({data.model}).</p>
            </Card>
            <ul className="overflow-hidden rounded-[26px] bg-panel py-2">
                {data.items.map((n) => (
                    <li key={n.link}>
                        <a href={n.link} target="_blank" rel="noopener noreferrer" className="block px-5 py-3 hover:bg-paper/10">
                            <span className="block text-[16px] font-semibold leading-[1.35]">{n.title}</span>
                            <span className="mt-1 block text-[13px] font-medium text-paper/65">
                                <span className="font-bold" style={{ color: n.label === 'positive' ? C.up : n.label === 'negative' ? C.down : undefined }}>{n.label === 'positive' ? '▲ Good' : n.label === 'negative' ? '▼ Bad' : 'Neutral'}</span> · {n.publisher} · {ago(n.time)}
                            </span>
                        </a>
                    </li>
                ))}
            </ul>
        </div>
    )
}

// ------------------------------------------------------------
// Backtest
// ------------------------------------------------------------
const STRATEGY_OPTIONS: { id: Strategy; label: string }[] = [
    { id: 'arima', label: 'UpTrade model' },
    { id: 'sma_cross', label: 'SMA 50/200' },
    { id: 'macd', label: 'MACD' },
    { id: 'rsi_reversion', label: 'RSI 30/70' },
]

function EquityChart({ result }: { result: BacktestResult }) {
    const ref = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (!ref.current) return
        const chart = createChart(ref.current, {
            autoSize: true,
            layout: { background: { type: ColorType.Solid, color: C.panel }, textColor: C.muted, fontSize: 12, fontFamily: getComputedStyle(document.body).fontFamily, attributionLogo: false },
            grid: { vertLines: { visible: false }, horzLines: { color: 'rgba(255,255,255,0.06)' } },
            rightPriceScale: { borderVisible: false },
            timeScale: { borderVisible: false },
            handleScroll: false,
            handleScale: false,
        })
        const toPts = (s: { time: number; value: number }[]) => s.map((p) => ({ time: p.time as UTCTimestamp, value: (p.value - 1) * 100 }))
        const fmt = { type: 'custom' as const, formatter: (v: number) => `${v.toFixed(0)}%` }
        chart.addSeries(LineSeries, { color: '#8c8c8c', lineWidth: 2, priceLineVisible: false, lastValueVisible: false, priceFormat: fmt }).setData(toPts(result.buyHold))
        chart.addSeries(LineSeries, { color: C.text, lineWidth: 3, priceLineVisible: false, priceFormat: fmt }).setData(toPts(result.equity))
        chart.timeScale().fitContent()
        return () => chart.remove()
    }, [result])
    return <div ref={ref} className="h-44 w-full" />
}

function Winner({ r }: { r: BacktestResult }) {
    const gap = r.totalReturn - r.buyHoldReturn, won = gap > 0
    // Bars show what the same money ended up as, so two losses can still be told apart
    const most = Math.max(1 + r.totalReturn, 1 + r.buyHoldReturn, 0.01)
    return (
        <section className="rounded-[26px] p-5 text-ink" style={{ background: tone(gap) }}>
            <h3 className="text-[38px] font-extrabold leading-[0.95] tracking-[-0.045em]">{won ? 'The strategy won' : 'Just holding won'}</h3>
            <p className="mt-2 text-[15px] font-semibold">by {Math.abs(gap * 100).toFixed(0)} percentage points, after fees</p>
            <div className="mt-5 space-y-3">
                {([['Strategy', r.totalReturn], ['Just holding', r.buyHoldReturn]] as const).map(([label, v]) => (
                    <div key={label}>
                        <div className="flex justify-between text-[15px] font-bold"><span>{label}</span><span className="tabular-nums">{points(v)}</span></div>
                        <div className="mt-1 h-5 overflow-hidden rounded-full bg-ink/15"><div className="ut-stretch h-full origin-left rounded-full bg-ink" style={{ width: `max(10px, ${(Math.max(0, 1 + v) / most) * 100}%)` }} /></div>
                    </div>
                ))}
            </div>
            <p className="mt-3 text-[13px] font-semibold">Bars show what the same money ended up as.</p>
        </section>
    )
}

export function BacktestPanel({ symbol }: { symbol: string }) {
    const [strategy, setStrategy] = useState<Strategy>('arima')
    const [feeBps, setFeeBps] = useState(10)
    const { data, error } = useApi<{ result: BacktestResult }>(`/api/model/backtest?symbol=${encodeURIComponent(symbol)}&strategy=${strategy}&feeBps=${feeBps}`)
    const r = data?.result
    const month = (t: number) => new Date(t * 1000).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    return (
        <div className="ut-rise flex flex-col gap-2">
            <Card title="Would it have worked?">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Strategy">
                    {STRATEGY_OPTIONS.map((s) => <Chip key={s.id} on={s.id === strategy} onClick={() => setStrategy(s.id)}>{s.label}</Chip>)}
                </div>
                <p className="mb-2 mt-5 text-[15px] font-semibold text-paper/80">Fee on every trade</p>
                <Segmented label="Fee on every trade" value={feeBps} onChange={setFeeBps} itemClass="h-9 flex-1" options={[0, 5, 10, 25, 50].map((v) => ({ id: v, label: v ? `${v / 100}%` : 'None' }))} />
            </Card>
            {error && <Wait title="The test didn’t run">{error}</Wait>}
            {!r && !error && <Wait title={`Testing on ${displaySymbol(symbol)}`}>Up to five years of daily prices.</Wait>}
            {r && (
                <div key={`${symbol}${strategy}`} className="ut-rise flex flex-col gap-2">
                    <Winner r={r} />
                    <Card>
                        <div className="mb-3 flex gap-4 text-[15px] font-semibold">
                            <span className="flex items-center gap-2"><span aria-hidden className="h-1.5 w-5 rounded-full bg-paper" />Strategy</span>
                            <span className="flex items-center gap-2 text-paper/75"><span aria-hidden className="h-1.5 w-5 rounded-full bg-[#8c8c8c]" />Just holding</span>
                        </div>
                        <EquityChart result={r} />
                    </Card>
                    <Card>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                            <Stat label="Return a year (CAGR)" value={points(r.cagr, 1)} />
                            <Stat label="Biggest fall" value={points(r.maxDrawdown, 1)} color={C.down} />
                            <Stat label="Trades" value={String(r.trades)} />
                            <Stat label="Trades that won" value={r.trades ? `${(r.winRate * 100).toFixed(0)}%` : '—'} />
                            <Stat label="Sharpe ratio" value={minus(r.sharpe.toFixed(2))} />
                            <Stat label="Profit factor" value={Number.isFinite(r.profitFactor) ? r.profitFactor.toFixed(2) : '∞'} />
                            <Stat label="Time invested" value={`${(r.exposure * 100).toFixed(0)}%`} />
                        </div>
                        <p className="mt-5 text-[13px] leading-5 text-paper/65">{month(r.start)} to {month(r.end)}. In or out of the stock, never short. Each decision is made at the close and filled the next day. Past performance does not predict future results.</p>
                    </Card>
                </div>
            )}
        </div>
    )
}
