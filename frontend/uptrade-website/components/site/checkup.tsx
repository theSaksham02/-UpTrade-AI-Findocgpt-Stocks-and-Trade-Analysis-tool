'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Copy, FileUp, Lock } from 'lucide-react'
import { analyze, checkNext, type Report } from '@/lib/checkup/analyze'
import { RATES_CHECKED, RATES_URL } from '@/lib/checkup/fees'
import { parseTrades, TradeFileError } from '@/lib/checkup/parse'
import { sampleCsv } from '@/lib/checkup/sample'
import { day, duration, HABIT_TITLE, habitLine, headline, inr, pct, plural, reportText } from '@/lib/checkup/words'
import { FeeBar, HabitRow } from './checkup-parts'

const MAX_BYTES = 25 * 1024 * 1024
const label = 'font-mono text-[11px] uppercase tracking-[0.14em] text-[#ecebe6]/60'
const field = 'mt-1.5 w-full rounded-md border border-[#ecebe6]/20 bg-[#0a0b0d] px-3 py-2.5 text-[15px] text-[#ecebe6] outline-none focus:border-[#e8b04a]'

type State =
    | { step: 'start'; error?: string }
    | { step: 'reading' }
    | { step: 'done'; report: Report; demo: boolean; names: string[] }

export function Checkup() {
    const [state, setState] = useState<State>({ step: 'start' })
    const top = useRef<HTMLDivElement>(null)

    const run = useCallback(async (read: () => Promise<string[]>, demo: boolean, names: string[] = []) => {
        setState({ step: 'reading' })
        try {
            const texts = await read()
            // Let "Reading…" paint before the calculation holds the page
            await new Promise((r) => setTimeout(r, 30))
            const report = analyze(parseTrades(texts))
            setState({ step: 'done', report, demo, names })
        } catch (e) {
            // Never pass file contents on: only our own messages are shown, and nothing is logged
            setState({ step: 'start', error: e instanceof TradeFileError ? e.message : 'We couldn’t read that file. Try downloading it again as CSV.' })
        }
    }, [])

    const openFiles = useCallback((files: File[]) => {
        if (!files.length) return
        if (files.reduce((s, f) => s + f.size, 0) > MAX_BYTES) return setState({ step: 'start', error: 'Those files are over 25 MB. Choose a shorter date range.' })
        run(() => Promise.all(files.map((f) => f.text())), false, files.map((f) => f.name))
    }, [run])

    const openDemo = useCallback(() => run(async () => [sampleCsv()], true), [run])

    // "See an example" links arrive with ?demo=1
    useEffect(() => {
        if (new URLSearchParams(window.location.search).get('demo') === '1') openDemo()
    }, [openDemo])

    const done = state.step === 'done'
    // Move focus to the report but show it from the top, so the "made-up trades" label is never scrolled past
    useEffect(() => {
        if (!done) return
        top.current?.focus({ preventScroll: true })
        window.scrollTo(0, 0)
    }, [done])

    return (
        <div className="min-h-screen bg-[#0a0b0d] text-[#ecebe6]">
            <div className="mx-auto max-w-[1080px] px-5 pb-24 pt-12 md:px-8 md:pt-16">
                {state.step === 'done' ? (
                    <div ref={top} tabIndex={-1} className="outline-none">
                        <ReportView report={state.report} demo={state.demo} names={state.names} onReset={() => setState({ step: 'start' })} />
                    </div>
                ) : (
                    <Start error={state.step === 'start' ? state.error : undefined} busy={state.step === 'reading'} onFiles={openFiles} onDemo={openDemo} />
                )}
            </div>
        </div>
    )
}

function Start({ error, busy, onFiles, onDemo }: { error?: string; busy: boolean; onFiles: (f: File[]) => void; onDemo: () => void }) {
    const [over, setOver] = useState(false)
    const id = useId()
    return (
        <>
            <h1 className="max-w-3xl font-display text-5xl leading-[1.02] md:text-7xl">See what your trading habits <em className="text-[#e8b04a]">cost you.</em></h1>
            <p className="mt-5 max-w-xl text-[17px] leading-8 text-[#ecebe6]/70">
                Add the trade file from your broker. You get your fees, your habits and their cost in rupees, and a plain answer on
                whether each one is a real pattern or could just be luck.
            </p>

            <div
                onDragOver={(e) => { e.preventDefault(); setOver(true) }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]) }}
                className={`mt-10 border border-dashed p-8 transition-colors md:p-12 ${over ? 'border-[#e8b04a] bg-[#e8b04a]/[0.06]' : 'border-[#ecebe6]/25 bg-[#0e0f12]'}`}
            >
                <div className="flex flex-wrap items-center gap-4">
                    <input id={id} type="file" multiple accept=".csv,text/csv" disabled={busy} className="peer sr-only" onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
                    <label htmlFor={id} className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#e8b04a] px-5 py-3 text-sm font-semibold text-[#0a0b0d] hover:brightness-110 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[#ecebe6]">
                        <FileUp className="h-4 w-4" aria-hidden />{busy ? 'Reading your trades…' : 'Choose your trade file'}
                    </label>
                    <button type="button" onClick={onDemo} disabled={busy} className="rounded-md border border-[#ecebe6]/25 px-5 py-3 text-sm hover:bg-[#ecebe6]/[0.06]">Try it with made-up trades</button>
                    <span className="hidden text-sm text-[#ecebe6]/60 md:inline">or drop the CSV here</span>
                </div>
                {error && <p role="alert" className="mt-5 text-[15px] text-[#ff8a80]">{error}</p>}
                <p className="mt-6 flex max-w-xl gap-2.5 text-sm leading-6 text-[#ecebe6]/70">
                    <Lock className="mt-1 h-4 w-4 shrink-0 text-[#e8b04a]" aria-hidden />
                    Your file is read by this page, on your device. It is never uploaded, and closing the page clears it. No account needed.
                </p>
            </div>

            <div className="mt-14 grid gap-12 md:grid-cols-2">
                <section>
                    <h2 className="font-display text-3xl">Getting the file from Zerodha</h2>
                    <ol className="mt-5 list-decimal space-y-2 pl-5 text-[15px] leading-7 text-[#ecebe6]/75 marker:text-[#ecebe6]/45">
                        <li>Log in to Console and open Reports, then Tradebook.</li>
                        <li>Pick the segment: Equity, or Futures &amp; Options.</li>
                        <li>Pick your dates, up to 365 days at a time.</li>
                        <li>Download it as CSV. You can add several files here at once.</li>
                    </ol>
                    <p className="mt-4 text-sm leading-6 text-[#ecebe6]/60">Another broker’s CSV works if it lists symbol, trade date, buy or sell, quantity and price for each trade.</p>
                </section>
                <section>
                    <h2 className="font-display text-3xl">What it won’t do</h2>
                    <ul className="mt-5 list-disc space-y-2 pl-5 text-[15px] leading-7 text-[#ecebe6]/75 marker:text-[#ecebe6]/45">
                        <li>It won’t tell you what to buy or sell. It only describes trades you already made.</li>
                        <li>It won’t call something a bad habit on a handful of trades.</li>
                        <li>It can’t see options that expired, because the file has no closing trade for them.</li>
                    </ul>
                </section>
            </div>
        </>
    )
}

function ReportView({ report: r, demo, names, onReset }: { report: Report; demo: boolean; names: string[]; onReset: () => void }) {
    const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
    const worst = r.habits.find((h) => h.verdict === 'clear')

    async function copy() {
        try { await navigator.clipboard.writeText(reportText(r)); setCopied('yes') } catch { setCopied('failed') }
    }

    if (!r.trades) {
        return (
            <>
                <h1 className="font-display text-5xl leading-[1.05]">No finished trades in this file.</h1>
                <p className="mt-5 max-w-xl text-[17px] leading-8 text-[#ecebe6]/70">Every position is still open, or was opened before the file starts. Try a longer date range.</p>
                <button onClick={onReset} className="mt-8 rounded-md bg-[#e8b04a] px-5 py-3 text-sm font-semibold text-[#0a0b0d]">Choose another file</button>
            </>
        )
    }

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#ecebe6]/15 pb-4">
                <p className="text-sm text-[#ecebe6]/70">
                    {demo ? <strong className="font-semibold text-[#e8b04a]">Made-up trades, for demonstration</strong> : names.join(', ')}
                    {' · '}{plural(r.trades, 'finished trade')}, {day(r.from)} to {day(r.to)}
                </p>
                <div className="flex gap-2">
                    <button onClick={copy} className="inline-flex items-center gap-2 rounded-md border border-[#ecebe6]/20 px-3.5 py-2 text-sm hover:bg-[#ecebe6]/[0.06]"><Copy className="h-3.5 w-3.5" aria-hidden /><span aria-live="polite">{copied === 'yes' ? 'Copied' : copied === 'failed' ? 'Couldn’t copy' : 'Copy as text'}</span></button>
                    <button onClick={onReset} className={`rounded-md px-3.5 py-2 text-sm ${demo ? 'bg-[#e8b04a] font-semibold text-[#0a0b0d]' : 'border border-[#ecebe6]/20 hover:bg-[#ecebe6]/[0.06]'}`}>{demo ? 'Use my own trades' : 'Start again'}</button>
                </div>
            </div>

            <h1 className="mt-10 max-w-4xl font-display text-4xl leading-[1.08] md:text-6xl">{headline(r)}</h1>
            <p className="mt-4 max-w-2xl text-[17px] leading-8 text-[#ecebe6]/70">
                {worst
                    ? <>The habit that stands out most is <strong className="font-semibold text-[#ecebe6]">{HABIT_TITLE[worst.id].toLowerCase()}</strong>.</>
                    : 'No habit here stands out clearly from luck. That is a real result, not a missing one.'}
            </p>

            <section className="mt-12" aria-labelledby="money">
                <h2 id="money" className={label}>Where the money went</h2>
                <FeeBar report={r} />
                <dl className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2">
                    {r.winRateNeeded !== null && (
                        <div className="border-t border-[#ecebe6]/15 pt-4">
                            <dt className="text-sm text-[#ecebe6]/60">Trades you win</dt>
                            <dd className="mt-1 text-[17px] leading-7">{pct(r.winRate)}. You need {pct(r.winRateNeeded)} to break even, because your average win is {inr(r.averageWin)} and your average loss is {inr(r.averageLoss)}.</dd>
                        </div>
                    )}
                    {r.heldWinnersMinutes !== null && r.heldLosersMinutes !== null && (
                        <div className="border-t border-[#ecebe6]/15 pt-4">
                            <dt className="text-sm text-[#ecebe6]/60">How long you hold</dt>
                            <dd className="mt-1 text-[17px] leading-7">Typically {duration(r.heldWinnersMinutes)} for winners and {duration(r.heldLosersMinutes)} for losers.</dd>
                        </div>
                    )}
                </dl>
            </section>

            <section className="mt-16" aria-labelledby="habits">
                <h2 id="habits" className="font-display text-4xl">Your habits</h2>
                <p className="mt-2 max-w-2xl text-[15px] leading-7 text-[#ecebe6]/65">Each one compares those trades with all your others, after fees. A trade can count under more than one habit, so don’t add the totals together.</p>
                <ul className="mt-6">{r.habits.map((h) => <HabitRow key={h.id} habit={h} limits={r.limits} />)}</ul>
            </section>

            <NextTrade report={r} />
            <Notes report={r} />

            {!demo && (
                <p className="mt-12 border-t border-[#ecebe6]/15 pt-6 text-[15px] text-[#ecebe6]/70">
                    Does something here look wrong?{' '}
                    <Link href="/contact?topic=bug" className="inline-flex items-center gap-1 text-[#ecebe6] underline underline-offset-4">Tell us what it got wrong <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>
                </p>
            )}
        </>
    )
}

const GROUP_LABEL: Record<string, string> = {
    'equity-long': 'Shares', 'equity-short': 'Shares, sold first', 'future-long': 'Futures, bought', 'future-short': 'Futures, sold',
    'option-long': 'Options, bought', 'option-short': 'Options, sold',
}

function NextTrade({ report }: { report: Report }) {
    const [group, setGroup] = useState(report.groups[0].key)
    const [size, setSize] = useState('')
    const [today, setToday] = useState('')
    const [since, setSince] = useState('')
    const usual = report.groups.find((g) => g.key === group)!.usualSize
    const filled = !!(size || today || since)
    const hits = useMemo(() => checkNext(report, { group, size: Number(size) || 0, tradesToday: Number(today) || 0, minutesSinceLoss: since === '' ? null : Number(since) }), [report, group, size, today, since])

    return (
        <section className="mt-16 border border-[#ecebe6]/15 bg-[#0e0f12] p-6 md:p-8" aria-labelledby="next">
            <h2 id="next" className="font-display text-4xl">Before your next trade</h2>
            <p className="mt-2 max-w-2xl text-[15px] leading-7 text-[#ecebe6]/65">Describe the trade you are about to make. We’ll show how trades like it have gone for you before.</p>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-sm text-[#ecebe6]/75">Type
                    <select value={group} onChange={(e) => setGroup(e.target.value)} className={field}>{report.groups.map((g) => <option key={g.key} value={g.key}>{GROUP_LABEL[g.key]}</option>)}</select>
                </label>
                <label className="text-sm text-[#ecebe6]/75">Size in ₹ (usually {inr(usual)})
                    <input inputMode="numeric" value={size} onChange={(e) => setSize(e.target.value.replace(/[^\d.]/g, ''))} className={field} />
                </label>
                {report.hasTimes && <>
                    <label className="text-sm text-[#ecebe6]/75">Trades already made today
                        <input inputMode="numeric" value={today} onChange={(e) => setToday(e.target.value.replace(/\D/g, ''))} className={field} />
                    </label>
                    <label className="text-sm text-[#ecebe6]/75">Minutes since a loss today
                        <input inputMode="numeric" value={since} onChange={(e) => setSince(e.target.value.replace(/\D/g, ''))} placeholder="Blank if none" className={`${field} placeholder:text-[#ecebe6]/45`} />
                    </label>
                </>}
            </div>
            <div className="mt-6 min-h-[56px] text-[15px] leading-7" aria-live="polite">
                {!filled ? <p className="text-[#ecebe6]/60">Fill in any box to check it.</p>
                    : !hits.length ? <p>This doesn’t match any of the habits we checked. That doesn’t make it a good trade.</p>
                        : <ul className="space-y-3">{hits.map((h) => (
                            <li key={h.id} className="border-l-2 border-[#e8b04a] pl-4"><strong className="font-semibold">{HABIT_TITLE[h.id]}.</strong> <span className="text-[#ecebe6]/75">{habitLine(h)}{h.verdict !== 'clear' && ' This one could be luck, or too few trades to tell.'}</span></li>
                        ))}</ul>}
            </div>
        </section>
    )
}

function Notes({ report: r }: { report: Report }) {
    const { unclosed, soldFromBefore, skipped, spreadLegs, oldTaxRates } = r.notes
    const notes = [
        unclosed.count > 0 && `${plural(unclosed.count, 'position has', 'positions have')} no closing trade, so ${unclosed.count === 1 ? 'it isn’t' : 'they aren’t'} counted.${unclosed.optionCount ? ` ${unclosed.optionCount} of these ${unclosed.optionCount === 1 ? 'is an option' : 'are options'} that may have expired${unclosed.optionPremiumPaid ? `; you paid ${inr(unclosed.optionPremiumPaid)} for the ones you bought, so your real loss could be larger` : ''}.` : ''}`,
        spreadLegs > 0 && `${plural(spreadLegs, 'option trade looks', 'option trades look')} like part of a spread. We judge each leg on its own, which can make a planned hedge look like a loss.`,
        soldFromBefore > 0 && `${plural(soldFromBefore, 'sale')} of shares bought before this file starts ${soldFromBefore === 1 ? 'was' : 'were'} left out.`,
        skipped.otherMarkets > 0 && `${plural(skipped.otherMarkets, 'currency or commodity row was', 'currency or commodity rows were')} left out. We cover NSE and BSE stocks, futures and options.`,
        skipped.duplicates > 0 && `${plural(skipped.duplicates, 'duplicate row was', 'duplicate rows were')} ignored.`,
        skipped.unreadable > 0 && `${plural(skipped.unreadable, 'row', 'rows')} couldn’t be read.`,
        !r.hasTimes && 'The file has no trade times, so we couldn’t check trading after a loss, trades per day or adding to losers.',
        oldTaxRates && 'Some trades are from before October 2024, when tax rates were lower. Fees for those may be overstated.',
    ].filter((n): n is string => !!n)

    return (
        <section className="mt-16 grid gap-10 md:grid-cols-2" aria-label="Details">
            <div>
                <h2 className="font-display text-3xl">What we couldn’t see</h2>
                <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] leading-7 text-[#ecebe6]/70 marker:text-[#ecebe6]/40">
                    {notes.map((n) => <li key={n}>{n}</li>)}
                    <li>Futures or options already open when the file starts may be paired wrongly at first.</li>
                </ul>
            </div>
            <div>
                <h2 className="font-display text-3xl">How we work it out</h2>
                <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] leading-7 text-[#ecebe6]/70 marker:text-[#ecebe6]/40">
                    <li>One trade runs from opening a position until nothing is left.</li>
                    <li>Fees are estimates from <a href={RATES_URL} target="_blank" rel="noopener noreferrer" className="text-[#ecebe6] underline underline-offset-4">Zerodha’s published rates</a>, checked {RATES_CHECKED}. Your contract notes have the exact figures.</li>
                    <li>To test for luck, we pick the same number of your trades at random, 4,000 times. We say “unlikely to be luck” only if fewer than 1.25% of those picks did as badly.</li>
                    <li>A pattern is not proof of a cause, and past trades don’t predict future ones. This is not investment advice.</li>
                </ul>
            </div>
        </section>
    )
}
