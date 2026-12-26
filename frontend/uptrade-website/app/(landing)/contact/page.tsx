'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { LINK, PageBand, WIDE, YELLOW } from '@/components/site/page-hero'

const TOPICS = [
    { id: 'general', label: 'General question' },
    { id: 'business', label: 'Business, partnerships or research' },
    { id: 'bug', label: 'Something is broken' },
    { id: 'data', label: 'Wrong or missing market data' },
    { id: 'account', label: 'My account or data deletion' },
] as const

const field = 'mt-2 block min-h-[54px] w-full rounded-2xl border border-paper/35 bg-ink px-4 py-3.5 text-base text-paper outline-none placeholder:text-paper/55 focus:border-yellow'

export default function ContactPage() {
    const [form, setForm] = useState({ email: '', topic: 'general', message: '', website: '' })
    const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
    const [error, setError] = useState('')

    // "Talk to us" links arrive with ?topic=business
    useEffect(() => {
        const t = new URLSearchParams(window.location.search).get('topic')
        if (t && TOPICS.some((x) => x.id === t)) setForm((f) => ({ ...f, topic: t }))
    }, [])

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        setState('sending')
        setError('')
        try {
            const res = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
            const body = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(body.error || 'Couldn’t send your message.')
            setState('sent')
        } catch (err) {
            setError((err as Error).message)
            setState('error')
        }
    }

    return (
        <div className="bg-ink text-paper">
            <PageBand title="Tell us what’s not working">
                <p className="mt-5 max-w-lg text-lg leading-8 text-paper/85">UpTrade is in free beta and built by a small team. Bug reports, wrong prices and feature requests all come here, and we read every one.</p>
            </PageBand>
            <div className={`${WIDE} grid gap-14 pb-28 pt-10 md:grid-cols-[1.5fr_1fr] md:gap-20 md:pt-14`}>
                <div>
                    {state === 'sent' ? (
                        <div className="rounded-[28px] bg-panel p-8 md:p-12">
                            <h2 className="font-display text-[36px] leading-[1.04] md:text-5xl">Thanks, we have it</h2>
                            <p className="mt-4 text-lg leading-8 text-paper/80">We’ll reply to {form.email}, usually within two working days.</p>
                            <button onClick={() => { setForm({ email: form.email, topic: 'general', message: '', website: '' }); setState('idle') }} className={`mt-6 ${LINK}`}>
                                Send another
                            </button>
                        </div>
                    ) : (
                        <form onSubmit={submit} className="space-y-6">
                            <label className="block">
                                <span className="font-semibold">Your email</span>
                                <input type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={field} placeholder="you@example.com" />
                            </label>
                            <label className="block">
                                <span className="font-semibold">Topic</span>
                                <select value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} className={field}>
                                    {TOPICS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                                </select>
                            </label>
                            <label className="block">
                                <span className="font-semibold">Message</span>
                                <textarea required minLength={5} maxLength={5000} rows={7} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className={field} placeholder="What happened, and on which symbol or page?" />
                            </label>
                            {/* Honeypot: hidden from people, filled by bots */}
                            <input type="text" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} className="hidden" aria-hidden />
                            {state === 'error' && <p className="rounded-2xl bg-coral px-5 py-4 font-semibold text-ink" role="alert">{error}</p>}
                            <button type="submit" disabled={state === 'sending'} className={`${YELLOW} disabled:opacity-60`}>
                                {state === 'sending' ? 'Sending…' : 'Send message'}
                            </button>
                        </form>
                    )}
                </div>
                <div className="space-y-9 md:pt-1">
                    <section>
                        <h2 className="text-2xl font-semibold tracking-[-0.02em]">Delete your data</h2>
                        <p className="mt-2 text-[17px] leading-7 text-paper/80">Choose “My account or data deletion” and send it from the email you signed up with.</p>
                    </section>
                    <section>
                        <h2 className="text-2xl font-semibold tracking-[-0.02em]">How it works</h2>
                        <p className="mt-2 text-[17px] leading-7 text-paper/80">The model and the data are explained in the <Link href="/docs" className={LINK}>docs</Link>.</p>
                    </section>
                    <section>
                        <h2 className="text-2xl font-semibold tracking-[-0.02em]">Something wrong in your report?</h2>
                        <p className="mt-2 text-[17px] leading-7 text-paper/80">Tell us your broker and what looked off. Please don’t paste your trades.</p>
                    </section>
                </div>
            </div>
        </div>
    )
}
