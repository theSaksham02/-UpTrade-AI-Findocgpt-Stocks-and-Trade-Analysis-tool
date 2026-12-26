'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'
import { BLACK, PageHero, Title, TITLE, WIDE, YELLOW } from '@/components/site/page-hero'
import { getSupabaseBrowser } from '@/lib/supabase/client'

const INCLUDED = [
    ['Trader check-up', 'Your fees and what your habits cost, worked out in your browser.'],
    ['Terminal', 'Up to 4 charts at once, 5-minute to monthly bars, RSI, MACD, Bollinger Bands and drawing tools.'],
    ['Forecasts', 'A 30-session ARIMA forecast with its error band, a score and unusual-day markers, on any symbol.'],
    ['Strategy tester', 'Four strategies on five years of daily data, with fees.'],
    ['News sentiment', 'Headlines rated for any ticker.'],
    ['Markets', 'Indices, a sector heatmap, gainers and losers.'],
    ['Dashboard', 'Your watchlist, synced to your account.'],
]

const LIMITS = [
    ['Prices can be late', 'They come from Yahoo Finance and can be delayed, by 15 minutes or more on some exchanges.'],
    ['It’s a research tool', 'There is no order execution, broker connection, price alerts or API.'],
    ['It isn’t investment advice', 'Model output can be wrong. The backtests show where it loses.'],
]

export default function PricingPage() {
    const [email, setEmail] = useState('')
    const [state, setState] = useState<'idle' | 'saving' | 'done' | 'error'>('idle')
    const [msg, setMsg] = useState('')

    async function join(e: React.FormEvent) {
        e.preventDefault()
        const supabase = getSupabaseBrowser()
        if (!supabase) {
            setState('error')
            setMsg('The waitlist isn’t enabled on this deployment yet.')
            return
        }
        setState('saving')
        const { error } = await supabase.from('waitlist').insert({ email: email.trim().toLowerCase() })
        // 23505 = already on the list; treat as success
        if (error && error.code !== '23505') {
            setState('error')
            setMsg('Couldn’t add you just now. Please try again.')
            return
        }
        setState('done')
    }

    return (
        <div className="bg-ink text-paper">
            <PageHero video="pricing" title="Free while we’re in beta" center>
                <p className="mx-auto mt-6 max-w-xl text-lg leading-8 text-paper/85 md:text-xl">Everything UpTrade does today is free. No card and no trial clock. You only need an account to sync your watchlist.</p>
                <Link href="/checkup" className={`mt-8 ${YELLOW}`}>Check my trades</Link>
            </PageHero>

            <section className="bg-green py-20 text-ink md:py-28">
                <div className={`${WIDE} grid gap-12 lg:grid-cols-[1fr_1.25fr] lg:gap-20`}>
                    <div>
                        <Title a="$0 a month," b="everything included" />
                        <p className="mt-6 max-w-md text-lg leading-8">There is one plan, and this is all of it.</p>
                        <Link href="/signup?next=/dashboard" className={`mt-8 ${BLACK}`}>Create a free account</Link>
                    </div>
                    <dl className="self-start rounded-[28px] bg-paper px-6 py-3 md:px-9 md:py-4">
                        {INCLUDED.map(([name, text]) => (
                            <div key={name} className="flex gap-4 border-ink/15 py-5 [&:not(:last-child)]:border-b">
                                <Check aria-hidden className="mt-0.5 h-6 w-6 shrink-0" strokeWidth={3} />
                                <div><dt className="text-xl font-semibold tracking-[-0.01em]">{name}</dt><dd className="mt-1 text-[17px] leading-7">{text}</dd></div>
                            </div>
                        ))}
                    </dl>
                </div>
            </section>

            <section className="py-20 md:py-28">
                <div className={WIDE}>
                    <h2 className={TITLE}>Good to know</h2>
                    <dl className="mt-10 md:mt-14">
                        {LIMITS.map(([what, why]) => (
                            <div key={what} className="grid gap-2 border-t border-paper/20 py-7 md:grid-cols-2 md:gap-12">
                                <dt className="text-2xl font-semibold leading-tight tracking-[-0.02em] md:text-[32px]">{what}</dt>
                                <dd className="text-lg leading-8 text-paper/80">{why}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </section>

            <section className="pb-24 md:pb-32">
                <div className={WIDE}>
                    <div className="grid gap-10 rounded-[28px] bg-panel p-7 md:p-12 lg:grid-cols-2 lg:gap-20">
                        <div>
                            <h2 className="font-display text-[36px] leading-[1.04] md:text-5xl">A paid plan comes later</h2>
                            <p className="mt-5 text-lg leading-8 text-paper/80">We’ll add one when there’s something worth paying for: likely price alerts, more history and faster data. Nothing changes for beta users without notice.</p>
                        </div>
                        <div className="self-center">
                            {state === 'done' ? (
                                <p className="text-xl font-semibold leading-8 text-green">You’re on the list. We’ll email {email.trim()} before Pro launches.</p>
                            ) : (
                                <form onSubmit={join}>
                                    <label htmlFor="waitlist" className="block font-semibold">Hear about it first</label>
                                    <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                                        <input
                                            id="waitlist" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"
                                            className="min-w-0 flex-1 rounded-full border border-paper/35 bg-ink px-5 py-3.5 text-base outline-none placeholder:text-paper/55 focus:border-yellow"
                                        />
                                        <button type="submit" disabled={state === 'saving'} className={`${YELLOW} disabled:opacity-60`}>{state === 'saving' ? 'Adding…' : 'Join the waitlist'}</button>
                                    </div>
                                </form>
                            )}
                            {state === 'error' && <p className="mt-3 text-[15px] text-coral" role="alert">{msg}</p>}
                            <p className="mt-4 text-[15px] text-paper/70">One email when Pro is ready. No marketing list.</p>
                        </div>
                    </div>
                </div>
            </section>
        </div>
    )
}
