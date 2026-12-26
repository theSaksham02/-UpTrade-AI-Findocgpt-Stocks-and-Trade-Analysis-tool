'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronDown, Copy, FileUp, Lock } from 'lucide-react'
import { CURRENCIES, money, type Currency } from '@/lib/currency'
import { analyze, checkNext, type Report } from '@/lib/checkup/analyze'
import { RATES_CHECKED, RATES_URL } from '@/lib/checkup/fees'
import { parseTrades, TradeFileError, type ParseResult } from '@/lib/checkup/parse'
import { sampleCsv } from '@/lib/checkup/sample'
import { day, duration, HABIT_TITLE, habitLine, headline, pct, plural, reportText } from '@/lib/checkup/words'
import { FeeBar, HabitRow } from './checkup-parts'
import { useConverted, useFileCurrency } from './currency'
import { BLACK, LINK, PageHero, PILL, Title, TITLE, WIDE, YELLOW } from './page-hero'

const MAX_BYTES = 25 * 1024 * 1024
const field = 'mt-1.5 h-[52px] w-full rounded-xl border border-paper/35 bg-ink px-4 text-base text-paper outline-none focus:border-yellow'

type State =
    | { step: 'start'; error?: string }
    | { step: 'reading' }
    | { step: 'ask'; texts: string[]; parsed: ParseResult; names: string[] }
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
            const parsed = parseTrades(texts)
            if (!parsed.currency || parsed.fees === 'unknown') return setState({ step: 'ask', texts, parsed, names })
            setState({ step: 'done', report: analyze(parsed), demo, names })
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

    useFileCurrency(state.step === 'done' ? state.report.currency : null)

    const moved = state.step === 'done' || state.step === 'ask' ? state.step : null
    // Move focus to the new view but show it from the top, so the "made-up trades" label is never scrolled past
    useEffect(() => {
        if (!moved) return
        top.current?.focus({ preventScroll: true })
        window.scrollTo(0, 0)
    }, [moved])

    return (
        <div className="min-h-screen bg-ink text-paper">
            {!moved ? (
                <Start error={state.step === 'start' ? state.error : undefined} busy={state.step === 'reading'} onFiles={openFiles} onDemo={openDemo} />
            ) : (
                <div ref={top} tabIndex={-1} className="mx-auto max-w-[1080px] px-5 pb-24 pt-10 outline-none md:px-8 md:pt-14">
                    {state.step === 'done' && <ReportView report={state.report} demo={state.demo} names={state.names} onReset={() => setState({ step: 'start' })} />}
                    {state.step === 'ask' && <Ask {...state} onReset={() => setState({ step: 'start' })} onDone={(report) => setState({ step: 'done', report, demo: false, names: state.names })} />}
                </div>
            )}
        </div>
    )
}

/** Some files don't say what currency they are in, or what the trades cost. Asking beats guessing. */
function Ask({ texts, parsed, names, onDone, onReset }: { texts: string[]; parsed: ParseResult; names: string[]; onDone: (r: Report) => void; onReset: () => void }) {
    const [picked, setPicked] = useState<Currency | null>(null)
    const [cost, setCost] = useState('')
    const currency = parsed.currency ?? picked
    const ready = currency && cost !== '' && Number.isFinite(Number(cost))
    // Read again with the answer: it also settles whether 3/4 is in March or April
    const finish = (perOrder?: number) => currency && onDone(analyze(parsed.currency ? parsed : parseTrades(texts, currency), perOrder))

    return (
        <form onSubmit={(e) => { e.preventDefault(); if (ready) finish(Number(cost)) }} className="max-w-xl">
            <p className="text-sm text-paper/70">{names.join(', ')} · {plural(parsed.fills.length, 'order line')} read</p>
            <h1 className="mt-4 font-display text-[44px] leading-none md:text-[64px]">{parsed.currency ? 'One thing the file doesn’t say' : 'Two things the file doesn’t say'}</h1>

            {!parsed.currency && (
                <fieldset className="mt-10">
                    <legend className="text-[17px] font-semibold">Which currency are the prices in?</legend>
                    <div className="mt-3 flex gap-2">
                        {CURRENCIES.map((c) => (
                            <label key={c} className="cursor-pointer rounded-full border border-paper/40 px-5 py-2.5 font-semibold hover:border-paper has-[:checked]:border-yellow has-[:checked]:bg-yellow has-[:checked]:text-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-paper">
                                <input type="radio" name="file-currency" value={c} checked={picked === c} onChange={() => setPicked(c)} className="sr-only" />{c}
                            </label>
                        ))}
                    </div>
                </fieldset>
            )}

            <label className="mt-10 block text-[17px] font-semibold">What do you pay per order{currency ? `, in ${currency}` : ''}?
                <span className="mt-1 block text-[15px] font-normal leading-7 text-paper/70">Commission and fees together, for one buy or one sell. Write 0 if you pay nothing.</span>
                <input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^\d.]/g, ''))} className={`${field} max-w-[220px] font-normal`} />
            </label>

            <div className="mt-8 flex flex-wrap gap-3">
                <button type="submit" disabled={!ready} className="rounded-full bg-yellow px-7 py-3.5 font-semibold text-ink hover:bg-paper disabled:cursor-not-allowed disabled:bg-paper/25 disabled:text-paper">See my report</button>
                {currency === 'INR' && <button type="button" onClick={() => finish()} className="rounded-full border border-paper/40 px-7 py-3.5 font-semibold hover:border-paper">Estimate with Zerodha’s rates</button>}
                <button type="button" onClick={onReset} className="py-3 text-paper/70 underline underline-offset-4 hover:text-paper sm:px-3">Choose another file</button>
            </div>
        </form>
    )
}

const BROKERS = [
    { name: 'Interactive Brokers', steps: ['Log in to Client Portal and open Performance & Reports, then Statements.', 'Pick Activity Statement, then a custom date range of up to 365 days.', 'Download it as CSV, in English.'] },
    { name: 'Zerodha', steps: ['Log in to Console and open Reports, then Tradebook.', 'Pick the segment: Equity, or Futures & Options.', 'Pick your dates, up to 365 days at a time.', 'Download it as CSV.'] },
    { name: 'Another broker', text: 'Its CSV works if it lists symbol, trade date, buy or sell, quantity and price for each trade, in dollars, dirhams or rupees. You can add several files at once.' },
]

const WONT = [
    ['Tell you what to buy or sell', 'It only describes trades you already made.'],
    ['Call it a bad habit too early', 'A handful of trades isn’t enough to tell, and it says so.'],
    ['See options your file leaves out', 'It can’t see options that expired unless the file lists them. Interactive Brokers does. Zerodha doesn’t.'],
]

function Start({ error, busy, onFiles, onDemo }: { error?: string; busy: boolean; onFiles: (f: File[]) => void; onDemo: () => void }) {
    const [over, setOver] = useState(false)
    const id = useId()
    return (
        <>
            <div
                onDragOver={(e) => { e.preventDefault(); setOver(true) }}
                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }}
                onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]) }}
                className="relative"
            >
                <PageHero video="checkup" title="See what your trading habits cost you">
                    <p className="mt-6 text-lg leading-8 text-paper/85 md:text-xl">Add the trade file from your broker. You see your fees, what each habit cost, and whether it could just be bad luck.</p>
                    <div className="mt-8 flex flex-wrap items-center gap-3">
                        <input id={id} type="file" multiple accept=".csv,text/csv" disabled={busy} className="peer sr-only" onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
                        <label htmlFor={id} className={`${YELLOW} cursor-pointer peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-paper`}>
                            <FileUp className="-mt-1 mr-2 inline h-5 w-5" aria-hidden />{busy ? 'Reading your trades…' : 'Choose your trade file'}
                        </label>
                        <button type="button" onClick={onDemo} disabled={busy} className={`${PILL} border border-paper/40 bg-ink hover:border-paper`}>Try made-up trades</button>
                    </div>
                    {error && <p role="alert" className="mt-5 rounded-2xl bg-coral px-5 py-4 text-base font-semibold text-ink">{error}</p>}
                    <p className="mt-7 flex max-w-lg gap-3 text-[15px] leading-6 text-paper/80">
                        <Lock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
                        <span className="text-pretty">Your file is read on your device. It is never uploaded, and closing the page clears it. No account needed.<span className="hidden landscape:md:inline"> You can also drop the file anywhere here.</span></span>
                    </p>
                </PageHero>
                {over && <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-[28px] border-4 border-dashed border-yellow bg-ink/85 text-3xl font-semibold">Drop your trade file</div>}
            </div>

            <section className="bg-coral py-20 text-ink md:py-28">
                <div className={`${WIDE} grid gap-12 lg:grid-cols-[1fr_1.25fr] lg:gap-20`}>
                    <div>
                        <Title a="Getting the file" b="from your broker" />
                        <p className="mt-6 max-w-md text-lg leading-8">Your broker already keeps a list of every order. Download it as a CSV, then choose it here.</p>
                        <button type="button" onClick={onDemo} disabled={busy} className={`mt-8 ${BLACK}`}>See an example first</button>
                    </div>
                    <div className="self-start rounded-[28px] bg-paper px-6 py-3 md:px-9 md:py-4">
                        {BROKERS.map((b, i) => (
                            <details key={b.name} open={i === 0} className="group border-ink/15 [&:not(:last-child)]:border-b">
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-xl font-semibold leading-snug tracking-[-0.01em] md:py-6 md:text-2xl [&::-webkit-details-marker]:hidden">
                                    {b.name}<ChevronDown aria-hidden className="h-6 w-6 shrink-0 transition-transform group-open:rotate-180" />
                                </summary>
                                {b.steps
                                    ? <ol className="list-decimal space-y-2 pb-6 pl-6 pr-4 text-[17px] leading-7 marker:font-semibold">{b.steps.map((x) => <li key={x} className="pl-1">{x}</li>)}</ol>
                                    : <p className="pb-6 pr-6 text-[17px] leading-7">{b.text}</p>}
                            </details>
                        ))}
                    </div>
                </div>
            </section>

            <section className="py-20 md:py-28">
                <div className={WIDE}>
                    <h2 className={TITLE}>What it won’t do</h2>
                    <dl className="mt-10 md:mt-14">
                        {WONT.map(([what, why]) => (
                            <div key={what} className="grid gap-2 border-t border-paper/20 py-7 md:grid-cols-2 md:gap-12">
                                <dt className="text-2xl font-semibold leading-tight tracking-[-0.02em] md:text-[32px]">{what}</dt>
                                <dd className="text-lg leading-8 text-paper/80">{why}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </section>
        </>
    )
}

function ReportView({ report, demo, names, onReset }: { report: Report; demo: boolean; names: string[]; onReset: () => void }) {
    const { report: r, note } = useConverted(report)
    const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
    const worst = r.habits.find((h) => h.verdict === 'clear')

    async function copy() {
        try { await navigator.clipboard.writeText(reportText(r, note)); setCopied('yes') } catch { setCopied('failed') }
    }

    if (!r.trades) {
        return (
            <>
                <h1 className="font-display text-[44px] leading-none md:text-[72px]">No finished trades in this file</h1>
                <p className="mt-5 max-w-xl text-[17px] leading-8 text-paper/70">Every position is still open, or was opened before the file starts. Try a longer date range.</p>
                <button onClick={onReset} className={`mt-8 ${YELLOW}`}>Choose another file</button>
            </>
        )
    }

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-sm text-paper/70">
                    {demo ? <strong className="font-semibold text-paper">Made-up trades, for demonstration</strong> : names.join(', ')}
                    {' · '}{plural(r.trades, 'finished trade')}, {day(r.from)} to {day(r.to)}
                </p>
                <div className="flex gap-2">
                    <button onClick={copy} className="inline-flex items-center gap-2 rounded-full border border-paper/40 px-5 py-2.5 text-[15px] font-semibold hover:border-paper"><Copy className="h-3.5 w-3.5" aria-hidden /><span aria-live="polite">{copied === 'yes' ? 'Copied' : copied === 'failed' ? 'Couldn’t copy' : 'Copy as text'}</span></button>
                    <button onClick={onReset} className={`rounded-full px-5 py-2.5 text-[15px] font-semibold ${demo ? 'bg-yellow text-ink hover:bg-paper' : 'border border-paper/40 hover:border-paper'}`}>{demo ? 'Use my own trades' : 'Start again'}</button>
                </div>
            </div>

            <h1 className="mt-10 max-w-5xl text-balance font-display text-[40px] leading-[1.04] md:text-[68px]">{headline(r)}</h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-paper/80">
                {worst
                    ? <>The habit that stands out most is <strong className="font-semibold text-paper">{HABIT_TITLE[worst.id].toLowerCase()}</strong>.</>
                    : 'No habit here stands out clearly from luck. That is a real result, not a missing one.'}
            </p>

            {note && <p role="status" className="mt-4 max-w-2xl text-[15px] leading-7 text-paper/70">{note}</p>}

            <section className="mt-12 rounded-[28px] bg-panel p-6 md:p-10" aria-labelledby="money">
                <h2 id="money" className="font-display text-[28px] leading-tight md:text-4xl">Where the money went</h2>
                <div className="mt-6">
                <FeeBar report={r} /></div>
                <dl className="mt-10 grid gap-x-10 gap-y-6 sm:grid-cols-2">
                    {r.winRateNeeded !== null && (
                        <div>
                            <dt className="font-semibold">Trades you win</dt>
                            <dd className="mt-1 text-[17px] leading-7 text-paper/80">{pct(r.winRate)}. You need {pct(r.winRateNeeded)} to break even, because your average win is {money(r.averageWin, r.currency)} and your average loss is {money(r.averageLoss, r.currency)}.</dd>
                        </div>
                    )}
                    {r.heldWinnersMinutes !== null && r.heldLosersMinutes !== null && (
                        <div>
                            <dt className="font-semibold">How long you hold</dt>
                            <dd className="mt-1 text-[17px] leading-7 text-paper/80">Typically {duration(r.heldWinnersMinutes)} for winners and {duration(r.heldLosersMinutes)} for losers.</dd>
                        </div>
                    )}
                </dl>
            </section>

            <section className="mt-16" aria-labelledby="habits">
                <h2 id="habits" className={TITLE}>Your habits</h2>
                <p className="mt-4 max-w-2xl text-[17px] leading-7 text-paper/75">Each one compares those trades with all your others, after fees. A trade can count under more than one habit, so don’t add the totals together.</p>
                <ul className="mt-6">{r.habits.map((h) => <HabitRow key={h.id} habit={h} limits={r.limits} currency={r.currency} />)}</ul>
            </section>

            <NextTrade key={r.currency} report={r} />
            <Notes report={r} />

            {!demo && (
                <p className="mt-12 text-[15px] text-paper/70">
                    Does something here look wrong?{' '}
                    <Link href="/contact?topic=bug" className={`inline-flex items-center gap-1 ${LINK}`}>Tell us what it got wrong <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>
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
        <section className="mt-16 rounded-[28px] bg-panel p-6 md:p-10" aria-labelledby="next">
            <h2 id="next" className="font-display text-[32px] leading-tight md:text-5xl">Before your next trade</h2>
            <p className="mt-3 max-w-2xl text-[17px] leading-7 text-paper/75">Describe the trade you are about to make. We’ll show how trades like it have gone for you before.</p>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-sm text-paper/75">Type
                    <select value={group} onChange={(e) => setGroup(e.target.value)} className={field}>{report.groups.map((g) => <option key={g.key} value={g.key}>{GROUP_LABEL[g.key]}</option>)}</select>
                </label>
                <label className="text-sm text-paper/75">Size in {report.currency} (usually {money(usual, report.currency)})
                    <input inputMode="numeric" value={size} onChange={(e) => setSize(e.target.value.replace(/[^\d.]/g, ''))} className={field} />
                </label>
                {report.hasTimes && <>
                    <label className="text-sm text-paper/75">Trades already made today
                        <input inputMode="numeric" value={today} onChange={(e) => setToday(e.target.value.replace(/\D/g, ''))} className={field} />
                    </label>
                    <label className="text-sm text-paper/75">Minutes since a loss today
                        <input inputMode="numeric" value={since} onChange={(e) => setSince(e.target.value.replace(/\D/g, ''))} placeholder="Blank if none" className={`${field} placeholder:text-paper/45`} />
                    </label>
                </>}
            </div>
            <div className="mt-6 min-h-[56px] text-[15px] leading-7" aria-live="polite">
                {!filled ? <p className="text-paper/60">Fill in any box to check it.</p>
                    : !hits.length ? <p>This doesn’t match any of the habits we checked. That doesn’t make it a good trade.</p>
                        : <ul className="space-y-3">{hits.map((h) => (
                            <li key={h.id} className="rounded-2xl bg-ink px-5 py-4"><strong className="font-semibold">{HABIT_TITLE[h.id]}.</strong> <span className="text-paper/75">{habitLine(h, report.currency)}{h.verdict !== 'clear' && ' This one could be luck, or too few trades to tell.'}</span></li>
                        ))}</ul>}
            </div>
        </section>
    )
}

function Notes({ report: r }: { report: Report }) {
    const { unclosed, fromBefore, skipped, spreadLegs, oldTaxRates, guessedDates, exercised } = r.notes
    const others = Object.entries(skipped.otherCurrencies)
    const notes = [
        guessedDates && `Dates like 3/4 could be March or April. We read them ${guessedDates}. If that is wrong for this file, so is the report.`,
        others.length > 0 && `A report covers one currency at a time, so these were left out: ${others.map(([c, n]) => `${plural(n, 'order line')} in ${c}`).join(', ')}.`,
        exercised > 0 && `${plural(exercised, 'option order')} ended in exercise or assignment. Part of that result sits on the shares, not the option.`,
        unclosed.count > 0 && `${plural(unclosed.count, 'position has', 'positions have')} no closing trade, so ${unclosed.count === 1 ? 'it isn’t' : 'they aren’t'} counted.${unclosed.optionCount ? ` ${unclosed.optionCount} of these ${unclosed.optionCount === 1 ? 'is an option' : 'are options'} that may have expired${unclosed.optionPremiumPaid ? `; you paid ${money(unclosed.optionPremiumPaid, r.currency)} for the ones you bought, so your real loss could be larger` : ''}.` : ''}`,
        spreadLegs > 0 && `${plural(spreadLegs, 'option trade looks', 'option trades look')} like part of a spread. We judge each leg on its own, which can make a planned hedge look like a loss.`,
        fromBefore > 0 && `${plural(fromBefore, 'order')} closed something you opened before this file starts, so ${fromBefore === 1 ? 'it was' : 'they were'} left out.`,
        skipped.otherMarkets > 0 && `${plural(skipped.otherMarkets, 'order line was', 'order lines were')} left out. We cover stocks, futures and options, not currencies, commodities, bonds or futures with no contract size in the file.`,
        skipped.notTrades > 0 && `${plural(skipped.notTrades, 'line')} such as dividends or transfers ${skipped.notTrades === 1 ? 'was' : 'were'} left out.`,
        skipped.duplicates > 0 && `${plural(skipped.duplicates, 'duplicate row was', 'duplicate rows were')} ignored.`,
        skipped.unreadable > 0 && `${plural(skipped.unreadable, 'row', 'rows')} couldn’t be read.`,
        !r.hasTimes && 'The file has no trade times, so we couldn’t check trading after a loss, trades per day or adding to losers.',
        oldTaxRates && 'Some trades are from before October 2024, when tax rates were lower. Fees for those may be overstated.',
    ].filter((n): n is string => !!n)

    return (
        <section className="mt-16 grid gap-10 md:grid-cols-2" aria-label="Details">
            <div>
                <h2 className="font-display text-[28px] leading-tight">What we couldn’t see</h2>
                <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] leading-7 text-paper/70 marker:text-paper/40">
                    {notes.map((n) => <li key={n}>{n}</li>)}
                    <li>Futures or options already open when the file starts may be paired wrongly at first.</li>
                </ul>
            </div>
            <div>
                <h2 className="font-display text-[28px] leading-tight">How we work it out</h2>
                <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] leading-7 text-paper/70 marker:text-paper/40">
                    <li>One trade runs from opening a position until nothing is left.</li>
                    {r.feesFrom === 'file' ? <li>Fees are the ones listed in the file.</li> : r.feesFrom === 'you' ? <li>Fees use the amount per order you gave us.</li> : <li>Fees are estimates from <a href={RATES_URL} target="_blank" rel="noopener noreferrer" className="text-paper underline underline-offset-4">Zerodha’s published rates</a>, checked {RATES_CHECKED}. Your contract notes have the exact figures.</li>}
                    <li>To test for luck, we pick the same number of your trades at random, 4,000 times. We say “unlikely to be luck” only if fewer than 1.25% of those picks did as badly.</li>
                    <li>A pattern is not proof of a cause, and past trades don’t predict future ones. This is not investment advice.</li>
                </ul>
            </div>
        </section>
    )
}
