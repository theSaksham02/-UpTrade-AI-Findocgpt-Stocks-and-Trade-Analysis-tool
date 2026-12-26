import type React from 'react'
import { LINK, PageBand, WIDE } from '@/components/site/page-hero'

export const LEGAL_UPDATED = 'October 16, 2026'

/** Frame for every legal page: the title band, then one readable column */
export function LegalPage({ title, updated = LEGAL_UPDATED, children }: { title: string; updated?: string; children: React.ReactNode }) {
    return (
        <div className="bg-ink text-paper">
            <PageBand title={title}>
                <p className="mt-5 text-[17px] text-paper/80">Last updated {updated}. Draft for the free beta.</p>
            </PageBand>
            <div className={`${WIDE} pb-28 pt-8 md:pt-12`}>
                <div className="max-w-[720px] space-y-6 text-[17px] leading-8 text-paper/80">{children}</div>
            </div>
        </div>
    )
}

export function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section className="space-y-4 pt-8">
            <h2 className="font-display text-[28px] leading-tight text-paper">{title}</h2>
            {children}
        </section>
    )
}

export function LegalList({ children }: { children: React.ReactNode }) {
    return <ul className="list-disc space-y-3 pl-5 marker:text-paper/60">{children}</ul>
}

// UpTrade has no registered company yet; it's run by the UpTrade team. Requests go through the contact form.
export const ENTITY = <>the UpTrade team</>
export const CONTACT = <a href="/contact" className={LINK}>our contact form</a>
