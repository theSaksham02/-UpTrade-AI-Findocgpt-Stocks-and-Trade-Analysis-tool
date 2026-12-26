'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { displayName, useSession } from '@/components/auth/use-session'
import { useWatchlistSync, type SyncState } from './use-watchlist-sync'
import { INTERVALS, type Interval, type Quote } from '@/lib/market/types'
import ChartPanel, { INDICATOR_META, type ChartType, type IndicatorKey, type Tool } from './chart-panel'
import { Logo } from '@/components/site/logo'
import SymbolSearch from './symbol-search'
import { useSparks, Watchlist } from './watchlist'
import { BacktestPanel, NewsPanel, ScorePanel } from './insights'
import { PriceSlab, type Scrub } from './price-slab'
import { Tape } from './tape'
import { Chip, Dropdown, Segmented, type Option } from './ui'
import { displaySymbol, useLocalStorage, useQuotes } from './hooks'

type Layout = 1 | 2 | 4
/** On a phone each of these fills the screen under the price. On a computer the chart is always there and the rest sit beside it. */
type View = 'chart' | 'list' | 'score' | 'news' | 'backtest'

const DEFAULT_WATCHLIST = ['AAPL', 'MSFT', 'NVDA', 'TSLA', 'AMZN', 'GOOGL', 'META', 'SPY', 'QQQ', 'BTC-USD', 'ETH-USD']
const DEFAULT_CHARTS = ['AAPL', 'BTC-USD', 'NVDA', 'SPY']

// Computers show two columns from 1024px and give the watchlist its own from here
const WIDE = '(min-width: 1360px)'
const PHONE = '(max-width: 1023px)'
// Too short for the full price block: small phones, and any phone on its side
const SHORT = '(max-width: 1023px) and (max-height: 620px)'

const CHART_TYPES: Option<ChartType>[] = [
    { id: 'candles', label: 'Candles' }, { id: 'hollow', label: 'Hollow' }, { id: 'heikin', label: 'Heikin Ashi' },
    { id: 'bars', label: 'Bars' }, { id: 'line', label: 'Line' }, { id: 'area', label: 'Area' },
]
const TABS: Option<View>[] = [
    { id: 'list', label: 'List', className: 'min-[1360px]:hidden' }, { id: 'score', label: 'Score' }, { id: 'news', label: 'News' }, { id: 'backtest', label: 'Backtest' },
]
const PHONE_TABS: Option<View>[] = [{ id: 'chart', label: 'Chart' }, ...TABS]

const SYNC_LABEL: Record<SyncState, string> = {
    off: 'Watchlist saved in this browser',
    loading: 'Loading your watchlist…',
    synced: 'Watchlist synced to your account',
    saving: 'Saving watchlist…',
    error: 'Watchlist sync failed; changes are kept in this browser',
}

function AccountMenu({ session, syncState }: { session: ReturnType<typeof useSession>; syncState: SyncState }) {
    const { user, loading, configured, signOut } = session
    if (!configured || loading) return null
    if (!user) {
        const next = typeof window === 'undefined' ? '/app' : window.location.pathname + window.location.search
        return (
            <Link href={`/login?next=${encodeURIComponent(next)}`} className="flex h-10 shrink-0 items-center rounded-full bg-yellow px-4 text-[15px] font-bold text-ink transition active:scale-95" title="Sign in to sync your watchlist">Sign in</Link>
        )
    }
    const name = displayName(user)
    return (
        <Dropdown name="Account" width={280} label={<span className="max-w-[84px] truncate lg:max-w-[140px]">{name}</span>}>
            {(close) => (
                <div className="p-2">
                    <p className="truncate text-[17px] font-bold">{name}</p>
                    {user.email && user.email !== name && <p className="truncate text-[14px] text-paper/75">{user.email}</p>}
                    <p className="mb-4 mt-2 text-[14px] text-paper/75">{SYNC_LABEL[syncState]}</p>
                    <Chip onClick={async () => { close(); await signOut() }}>Sign out</Chip>
                </div>
            )}
        </Dropdown>
    )
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div>
        <p className="mb-2.5 text-[17px] font-bold">{title}</p>
        <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
)

export default function UpTradeTerminal({ defaultPanel }: { defaultPanel?: 'news' | 'backtest' }) {
    const [watchlist, setWatchlist] = useLocalStorage<string[]>('uptrade.watchlist', DEFAULT_WATCHLIST)
    const [charts, setCharts] = useLocalStorage<string[]>('uptrade.charts', DEFAULT_CHARTS)
    const [layout, setLayout] = useLocalStorage<Layout>('uptrade.layout', 1)
    const [interval, setIntervalTf] = useLocalStorage<Interval>('uptrade.interval', '1D')
    const [chartType, setChartType] = useLocalStorage<ChartType>('uptrade.chartType', 'candles')
    const [indicators, setIndicators] = useLocalStorage<IndicatorKey[]>('uptrade.indicators', ['vol', 'sma50', 'sma200'])
    const [showForecast, setShowForecast] = useLocalStorage('uptrade.forecast', true)
    const [showAnomalies, setShowAnomalies] = useLocalStorage('uptrade.anomalies', true)
    const [logScale, setLogScale] = useLocalStorage('uptrade.log', false)
    const [view, setView] = useState<View>(defaultPanel ?? 'chart')
    // Which of the two places the panels live in; CSS hides the wrong one until this is known
    const [phone, setPhone] = useState<boolean | null>(null)
    const [short, setShort] = useState(false)
    const [focus, setFocus] = useState(false)
    const [sheet, setSheet] = useState(false)
    const [active, setActive] = useState(0)
    const [tool, setTool] = useState<Tool>('cursor')
    const [clearToken, setClearToken] = useState(0)
    const [search, setSearch] = useState<null | 'chart' | 'watchlist'>(null)
    const [searchSeed, setSearchSeed] = useState('')
    const session = useSession()
    const syncState = useWatchlistSync(session.user, watchlist, setWatchlist)
    const scrubRef = useRef<((s: Scrub) => void) | null>(null)

    const activeSymbol = charts[Math.min(active, charts.length - 1)] || 'AAPL'
    const quoteSymbols = useMemo(() => Array.from(new Set([...watchlist, ...charts.slice(0, layout)])), [watchlist, charts, layout])
    const quotes = useQuotes(quoteSymbols)
    const sparks = useSparks(watchlist)
    const [chartQuotes, setChartQuotes] = useState<Record<string, Quote>>({})
    const activeQuote = quotes[activeSymbol.toUpperCase()] || chartQuotes[activeSymbol]

    // Deep link: /app?symbol=TSLA
    useEffect(() => {
        const s = new URLSearchParams(window.location.search).get('symbol')
        if (s && /^[\^A-Za-z0-9.=\-]{1,20}$/.test(s)) setCharts((c) => [s.toUpperCase(), ...c.filter((x) => x !== s.toUpperCase())])
        // On a phone, start with a line: candles that small can't be read
        if (window.matchMedia(PHONE).matches && !localStorage.getItem('uptrade.chartType')) setChartType('area')
        const wide = window.matchMedia(WIDE), narrow = window.matchMedia(PHONE), low = window.matchMedia(SHORT)
        const resize = () => {
            setPhone(narrow.matches)
            setShort(low.matches)
            if (wide.matches) setView((v) => (v === 'list' ? 'score' : v))
        }
        resize()
        const all = [wide, narrow, low]
        all.forEach((m) => m.addEventListener('change', resize))
        return () => all.forEach((m) => m.removeEventListener('change', resize))
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        document.title = activeQuote ? `${displaySymbol(activeSymbol)} ${activeQuote.price.toLocaleString('en-US', { maximumFractionDigits: 2 })} · UpTrade` : 'UpTrade Terminal'
    }, [activeSymbol, activeQuote])

    const setChartSymbol = useCallback((s: string) => {
        setCharts((c) => {
            const next = [...c]
            while (next.length < 4) next.push(DEFAULT_CHARTS[next.length])
            next[Math.min(active, 3)] = s.toUpperCase()
            return next
        })
    }, [active, setCharts])

    /** The next or previous stock in the watchlist, round and round */
    const step = useCallback((by: 1 | -1) => {
        if (!watchlist.length) return
        const at = watchlist.indexOf(activeSymbol)
        setChartSymbol(watchlist[at < 0 ? 0 : (at + by + watchlist.length) % watchlist.length])
    }, [watchlist, activeSymbol, setChartSymbol])

    // Keyboard: type to search, up and down for the next stock, Alt+T/H to draw, Esc to stop
    useEffect(() => {
        const h = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement
            if (/^(INPUT|SELECT|TEXTAREA)$/.test(el?.tagName) || search) return
            if (e.key === 'Escape') { setTool('cursor'); setSheet(false) }
            else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch('chart') }
            else if (e.altKey && e.code === 'KeyT') setTool('trend')
            else if (e.altKey && e.code === 'KeyH') setTool('hline')
            else if (el === document.body && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); step(e.key === 'ArrowDown' ? 1 : -1) }
            else if (!e.metaKey && !e.ctrlKey && !e.altKey && /^[a-zA-Z]$/.test(e.key)) {
                e.preventDefault()
                setSearchSeed(e.key)
                setSearch('chart')
            }
        }
        window.addEventListener('keydown', h)
        return () => window.removeEventListener('keydown', h)
    }, [search, step])

    const toggleIndicator = (k: IndicatorKey) => setIndicators((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]))
    const pick = (s: string) => {
        setChartSymbol(s)
        if (phone) setView('chart')
    }
    const draw = (t: Tool) => { setTool((cur) => (cur === t ? 'cursor' : t)); setSheet(false) }

    const visible = charts.slice(0, layout)
    const grid = layout === 1 ? '' : layout === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-2 lg:grid-rows-2'
    const side = view === 'chart' ? 'score' : view

    const types = CHART_TYPES.map((t) => <Chip key={t.id} on={t.id === chartType} onClick={() => setChartType(t.id)}>{t.label}</Chip>)
    const extras = (Object.keys(INDICATOR_META) as IndicatorKey[]).map((k) => <Chip key={k} on={indicators.includes(k)} swatch={INDICATOR_META[k].color} onClick={() => toggleIndicator(k)}>{INDICATOR_META[k].label}</Chip>)
    const oddDays = <Chip on={showAnomalies} onClick={() => setShowAnomalies((v) => !v)} title="Marks days with an unusual move or volume">Odd days</Chip>
    const forecast = <Chip on={showForecast} onClick={() => setShowForecast((v) => !v)} title="The UpTrade model’s next 30 trading days">Forecast</Chip>
    const drawing = (
        <>
            <Chip on={tool === 'trend'} onClick={() => draw('trend')} title="Alt+T">Trend line</Chip>
            <Chip on={tool === 'hline'} onClick={() => draw('hline')} title="Alt+H">Price level</Chip>
            <Chip onClick={() => setClearToken((t) => t + 1)}>Clear all</Chip>
        </>
    )
    const log = <Chip on={logScale} onClick={() => setLogScale((v) => !v)}>Log scale</Chip>
    const list = <Watchlist symbols={watchlist} quotes={quotes} sparks={sparks} selected={activeSymbol} onSelect={pick} onRemove={(s) => setWatchlist((w) => w.filter((x) => x !== s))} onAdd={() => setSearch('watchlist')} />

    return (
        <div className="ut-term fixed inset-0 z-40 flex flex-col overflow-hidden bg-ink text-[15px] text-paper">
            <header className="flat:hidden flex h-[60px] shrink-0 items-center gap-2 px-3 lg:h-[68px] lg:gap-3 lg:px-4">
                <Link href="/" className="flex h-11 shrink-0 items-center rounded-full pr-2" aria-label="UpTrade home"><Logo className="h-[24px] lg:h-[28px]" low={!!activeQuote && activeQuote.changePercent < 0} dot={!activeQuote ? 'fill-paper' : activeQuote.changePercent < 0 ? 'fill-coral' : 'fill-green'} /></Link>
                <button type="button" onClick={() => setSearch('chart')} className="flex h-11 min-w-0 flex-1 items-center justify-between gap-3 rounded-full bg-[#1b1b1b] px-5 text-left font-semibold text-paper/80 transition hover:bg-[#2a2a2a] active:scale-[.99] lg:mx-auto lg:max-w-[460px]">
                    <span className="truncate">Search<span className="hidden sm:inline"> any stock, fund or coin</span></span>
                    <span className="hidden shrink-0 text-[14px] text-paper/60 lg:inline">or just type</span>
                </button>
                <div className="hidden items-center gap-2 lg:flex">
                    <Segmented label="Charts on screen" value={layout} onChange={(l) => { setLayout(l); if (active >= l) setActive(0) }} itemClass="h-8 w-10"
                        options={([1, 2, 4] as Layout[]).map((l) => ({ id: l, label: String(l), title: `${l} chart${l > 1 ? 's' : ''}` }))} />
                    <Chip on={focus} onClick={() => setFocus((f) => !f)} title="Hide everything but the chart">Focus</Chip>
                </div>
                <AccountMenu session={session} syncState={syncState} />
            </header>

            {!focus && <div className="hidden lg:block"><Tape onPick={setChartSymbol} /></div>}

            <div className="flat:pt-2 flex min-h-0 flex-1 gap-2 px-2">
                {!focus && <div className="ut-rise hidden w-[288px] shrink-0 flex-col min-[1360px]:flex">{list}</div>}

                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <PriceSlab symbol={activeSymbol} quote={activeQuote} interval={interval} list={watchlist} onStep={step} scrubRef={scrubRef} small={short || view !== 'chart'} />

                    <div className="relative flex min-h-0 flex-1 flex-col gap-2">
                        <main className={`grid min-h-0 min-w-0 flex-1 grid-cols-1 grid-rows-1 gap-2 ${grid}`}>
                            {visible.map((s, i) => (
                                <ChartPanel
                                    key={`${i}-${layout}`}
                                    symbol={s}
                                    interval={interval}
                                    chartType={chartType}
                                    indicators={layout === 4 ? indicators.filter((k) => !INDICATOR_META[k].pane) : indicators}
                                    showForecast={showForecast}
                                    showAnomalies={showAnomalies}
                                    logScale={logScale}
                                    tool={i === active ? tool : 'cursor'}
                                    clearToken={clearToken}
                                    active={layout > 1 && i === active}
                                    titled={layout > 1}
                                    compact={layout === 4}
                                    className={i === active ? '' : 'max-lg:hidden'}
                                    scrubRef={i === active ? scrubRef : undefined}
                                    onActivate={() => setActive(i)}
                                    onToolDone={() => setTool('cursor')}
                                    onQuote={(q) => setChartQuotes((m) => (m[s]?.time === q.time && m[s]?.price === q.price ? m : { ...m, [s]: q }))}
                                />
                            ))}
                        </main>

                        <div className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto lg:justify-start" role="toolbar" aria-label="Chart tools">
                            <Segmented label="Time per bar" value={interval} onChange={setIntervalTf} className="max-lg:flex-1 max-lg:justify-between" itemClass="h-9 px-[clamp(8px,2.6vw,14px)]" options={INTERVALS.map((id) => ({ id, label: id }))} />
                            <button type="button" onClick={() => setSheet(true)} className="h-11 shrink-0 rounded-full bg-[#242424] px-4 font-semibold active:scale-95 lg:hidden">Tools</button>
                            <div className="hidden items-center gap-2 lg:flex">
                                <Dropdown name="Chart type" width={300} label={CHART_TYPES.find((t) => t.id === chartType)?.label ?? 'Candles'}>{() => <div className="flex flex-wrap gap-1.5">{types}{log}</div>}</Dropdown>
                                <Dropdown name="Indicators" width={360} label="Indicators">{() => <div className="flex flex-wrap gap-1.5">{extras}{oddDays}</div>}</Dropdown>
                                <Dropdown name="Draw" width={240} label={tool === 'cursor' ? 'Draw' : 'Drawing'}>{(close) => <div className="flex flex-wrap gap-1.5" onClick={close}>{drawing}</div>}</Dropdown>
                                {forecast}
                            </div>
                        </div>

                        {/* Phone: the other tabs slide up over the chart, which stays put underneath */}
                        {phone !== false && view !== 'chart' && (
                            <div key={view} role="tabpanel" aria-label={view} className="ut-up absolute inset-0 z-20 flex flex-col overflow-y-auto overscroll-contain bg-ink lg:hidden">
                                {view === 'list' ? list : view === 'score' ? <ScorePanel symbol={activeSymbol} /> : view === 'news' ? <NewsPanel symbol={activeSymbol} /> : <BacktestPanel symbol={activeSymbol} />}
                            </div>
                        )}
                    </div>
                </div>

                {!focus && (
                    <aside className="ut-rise hidden w-[320px] shrink-0 flex-col gap-2 lg:flex min-[1200px]:w-[348px]" style={{ animationDelay: '80ms' }}>
                        <Segmented tabs label="Panel" value={side} onChange={setView} options={TABS} itemClass="h-9 flex-1 px-2" />
                        <div role="tabpanel" aria-label={side} className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-[26px]">
                            {phone ? null : side === 'list' ? list : side === 'news' ? <NewsPanel symbol={activeSymbol} /> : side === 'backtest' ? <BacktestPanel symbol={activeSymbol} /> : <ScorePanel symbol={activeSymbol} />}
                        </div>
                    </aside>
                )}
            </div>

            <footer className="flat:py-1 shrink-0 px-4 py-2 text-center text-[12px] leading-4 text-paper/65 lg:text-left">
                Yahoo Finance prices may be delayed. Not financial advice.
            </footer>

            <div className="shrink-0 px-2 pb-[max(8px,env(safe-area-inset-bottom))] lg:hidden">
                <Segmented tabs label="Views" value={view} onChange={(v) => { setView(v); setSheet(false) }} options={PHONE_TABS} itemClass="flat:h-9 h-12 flex-auto px-2" />
            </div>

            {sheet && (
                <div className="ut-fade fixed inset-0 z-[80] flex items-end bg-ink/70 lg:hidden" onClick={() => setSheet(false)}>
                    <div role="dialog" aria-modal aria-label="Chart tools" className="ut-up flex max-h-[82vh] w-full flex-col gap-6 overflow-y-auto rounded-t-[30px] bg-[#161616] p-5 pb-8" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between"><p className="text-[28px] font-extrabold tracking-[-0.04em]">Tools</p><Chip on onClick={() => setSheet(false)}>Done</Chip></div>
                        <Group title="From UpTrade">{forecast}{oddDays}</Group>
                        <Group title="Chart">{types}{log}</Group>
                        <Group title="Indicators">{extras}</Group>
                        <Group title="Draw">{drawing}</Group>
                    </div>
                </div>
            )}

            <SymbolSearch
                open={search !== null}
                seed={searchSeed}
                title={search === 'watchlist' ? 'Add to watchlist' : 'Symbol Search'}
                onClose={() => { setSearch(null); setSearchSeed('') }}
                onPick={(s) => {
                    const sym = s.toUpperCase()
                    if (search === 'watchlist') setWatchlist((w) => (w.includes(sym) ? w : [...w, sym]))
                    else pick(sym)
                }}
            />
        </div>
    )
}
