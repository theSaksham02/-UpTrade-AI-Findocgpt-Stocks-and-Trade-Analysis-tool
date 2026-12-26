import Link from 'next/link'
import { BLACK, PageHero, TITLE, Title, WIDE, YELLOW } from './page-hero'

// Venues exactly as recorded by the team. Add paper titles, abstracts and links here when they're public.
export const VENUES = [
    {
        venue: 'Higher Education Finance Research Conference',
        place: 'Federal Reserve Bank of Philadelphia, US',
        format: '',
        status: 'Peer-reviewed research presented',
        kind: 'presented',
    },
    {
        venue: 'P2P Financial Systems International Workshop (P2PFISY 2026)',
        place: 'Astana, Kazakhstan',
        format: 'Virtual presentation',
        status: 'Peer-reviewed research presented virtually',
        kind: 'presented',
    },
    {
        venue: 'IRMC 2026',
        place: 'Conference',
        format: '',
        status: 'Peer-reviewed research',
        kind: 'peer-reviewed',
    },
    {
        venue: '2026 RegTech Forum',
        place: 'Beijing, China',
        format: '',
        status: 'Research accepted by the programme committee following peer review',
        kind: 'accepted',
    },
] as const

const KIND_LABEL: Record<(typeof VENUES)[number]['kind'], string> = {
    presented: 'Presented',
    'peer-reviewed': 'Peer-reviewed',
    accepted: 'Accepted',
}

export function Research() {
    return (
        <div className="bg-ink text-paper">
            <PageHero video="research" title={<><span className="whitespace-nowrap">Peer-reviewed</span> first. Then shipped.</>}>
                <p className="mt-6 text-lg leading-8 text-paper/85 md:text-xl">The UpTrade team’s work has been peer-reviewed for finance and regulatory-technology venues: presented in the United States and virtually in Kazakhstan, and accepted in China.</p>
                <Link href="#venues" className={`mt-8 ${YELLOW}`}>See the venues</Link>
            </PageHero>

            <section id="venues" className="scroll-mt-[72px] py-20 md:py-28">
                <div className={WIDE}>
                    <h2 className={TITLE}>Four venues, <span className="text-coral">three countries</span></h2>
                    <ol className="mt-10 md:mt-14">
                        {VENUES.map((v) => (
                            <li key={v.venue} className="grid gap-x-12 gap-y-4 border-t border-paper/20 py-8 md:grid-cols-[1.5fr_1fr] md:py-10">
                                <h3 className="text-balance text-[28px] font-semibold leading-[1.1] tracking-[-0.025em] md:text-[40px]">{v.venue}</h3>
                                <div className="text-lg leading-7">
                                    <span className={`inline-block rounded-full px-3.5 py-1 text-[15px] font-semibold ${v.kind === 'accepted' ? 'bg-paper text-ink' : 'bg-green text-ink'}`}>{KIND_LABEL[v.kind]}</span>
                                    <p className="mt-3">{v.status}</p>
                                    <p className="text-paper/75">{v.place}{v.format ? `. ${v.format}.` : ''}</p>
                                </div>
                            </li>
                        ))}
                    </ol>
                </div>
            </section>

            <section className="bg-green py-20 text-ink md:py-28">
                <div className={`${WIDE} grid items-center gap-12 lg:grid-cols-2 lg:gap-20`}>
                    <div>
                        <Title a="How the model" b="really works" />
                        <p className="mt-6 max-w-lg text-lg leading-8">The forecast, the score, the unusual-day rules and the backtest assumptions, with every number written down.</p>
                        <Link href="/docs#model" className={`mt-8 ${BLACK}`}>Read the docs</Link>
                    </div>
                    <div className="rounded-[28px] bg-paper p-7 md:p-10">
                        <h2 className="font-display text-[30px] leading-[1.06] md:text-[40px]">Work with us on research</h2>
                        <p className="mt-4 text-lg leading-8">Questions about the work are welcome, and so are ideas for joint research from researchers and institutions.</p>
                        <Link href="/contact?topic=business" className="mt-7 inline-block rounded-full bg-ink px-7 py-3.5 font-semibold text-paper hover:bg-ink/80">Talk to the team</Link>
                    </div>
                </div>
            </section>
        </div>
    )
}
