import Image from 'next/image'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { BLACK, GHOST, PageHero, TITLE, Title, WIDE, YELLOW } from '@/components/site/page-hero'

export const metadata = { title: 'About', description: 'Who builds UpTrade, how it started in summer 2025, and what it is made of.' }

// Only claims we can stand behind; add metrics once they're measured.
const TIMELINE = [
    ['Summer 2025', 'Started UpTrade', 'Began building a research tool that puts charts, a forecasting model and news sentiment in one place.'],
    ['2026', 'Public beta', 'Opened the terminal, the forecasting model and the strategy tester to everyone, free.'],
    ['December 2026', 'Trader check-up', 'Added a report that reads your own trades and shows what your habits cost you.'],
]

const BUILT = [
    ['The check-up', 'Runs entirely in your browser. Your trade file is never uploaded.'],
    ['The model', 'Written in TypeScript: an ARIMA(5,1,0) forecast 30 days ahead with its error band, a factor score, anomaly detection and a backtester with four strategies. Headline sentiment can use FinBERT through Hugging Face.'],
    ['The data', 'Prices, five years of daily history, symbol search and headlines come from Yahoo Finance.'],
    ['The app', 'Next.js on Vercel, with TradingView’s open-source Lightweight Charts. Accounts use Supabase, where each account can only read its own watchlist.'],
]

export default function AboutPage() {
    return (
        <div className="bg-ink text-paper">
            <PageHero video="about" title={<><span className="block">First the market.</span> <span className="block">Then the trader.</span></>} center>
                <p className="mx-auto mt-6 max-w-xl text-lg leading-8 text-paper/85 md:text-xl">UpTrade began as charts and a forecasting model. Now it reads your own trades too, and shows what your habits cost you.</p>
            </PageHero>

            <section className="py-20 md:py-28">
                <div className={WIDE}>
                    <figure>
                        <Image src="/images/founder/pitch_3.png" alt="Saksham Mishra on stage in front of an audience, with a slide titled Problem behind them" width={1024} height={682} sizes="(min-width: 1280px) 1216px, 100vw" className="h-auto w-full rounded-[20px] md:rounded-[28px]" />
                        <figcaption className="mt-4 text-[15px] text-paper/75">On the pitch stage at an investor demo day</figcaption>
                    </figure>
                    <div className="mt-12 grid gap-10 md:mt-16 md:grid-cols-[1.35fr_1fr] md:items-center md:gap-20">
                        <div>
                            <h2 className={TITLE}><span className="block text-coral">Saksham Mishra</span> <span className="block">Founder and CEO</span></h2>
                            <p className="mt-6 max-w-xl text-lg leading-8 text-paper/80">Saksham started UpTrade in summer 2025 and has pitched it at the GEAC Investor Summit. The team’s research has been peer-reviewed for finance and regulatory-technology venues.</p>
                            <Link href="/research" className={`mt-8 ${YELLOW}`}>Read about the research</Link>
                        </div>
                        <Image src="/images/founder/pitch_2.png" alt="Saksham Mishra presenting UpTrade’s phone screens on a large slide" width={640} height={960} sizes="(min-width: 768px) 40vw, 100vw" className="aspect-[4/5] h-auto w-full rounded-[20px] object-cover object-bottom md:rounded-[28px]" />
                    </div>
                </div>
            </section>

            <section className="pb-20 md:pb-28">
                <div className={WIDE}>
                    <h2 className={TITLE}>How we got here</h2>
                    <ol className="mt-10 md:mt-14">
                        {TIMELINE.map(([when, what, text]) => (
                            <li key={when} className="grid gap-x-12 gap-y-2 border-t border-paper/20 py-7 md:grid-cols-[1fr_1.2fr_1.6fr]">
                                <span className="text-lg text-paper/75 md:text-2xl">{when}</span>
                                <h3 className="text-2xl font-semibold tracking-[-0.02em]">{what}</h3>
                                <p className="text-lg leading-8 text-paper/80">{text}</p>
                            </li>
                        ))}
                    </ol>
                </div>
            </section>

            <section className="bg-green py-20 text-ink md:py-28">
                <div className={`${WIDE} grid gap-12 lg:grid-cols-[1fr_1.25fr] lg:gap-20`}>
                    <div>
                        <Title a="What it’s" b="made of" />
                        <p className="mt-6 max-w-md text-lg leading-8">Nothing hidden. Every calculation the terminal shows is written down in the docs.</p>
                        <Link href="/docs" className={`mt-8 ${BLACK}`}>Read the docs</Link>
                    </div>
                    <div className="self-start rounded-[28px] bg-paper px-6 py-3 md:px-9 md:py-4">
                        {BUILT.map(([name, text], i) => (
                            <details key={name} open={i === 0} className="group border-ink/15 [&:not(:last-child)]:border-b">
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-xl font-semibold leading-snug tracking-[-0.01em] md:py-6 md:text-2xl [&::-webkit-details-marker]:hidden">
                                    {name}<ChevronDown aria-hidden className="h-6 w-6 shrink-0 transition-transform group-open:rotate-180" />
                                </summary>
                                <p className="pb-6 pr-6 text-[17px] leading-7">{text}</p>
                            </details>
                        ))}
                    </div>
                </div>
            </section>

            <section className="py-24 text-center md:py-32">
                <div className={WIDE}>
                    <h2 className={`${TITLE} mx-auto max-w-[16ch]`}>Tell us what you’d want it to do</h2>
                    <div className="mt-9 flex flex-wrap justify-center gap-3">
                        <Link href="/contact" className={YELLOW}>Write to us</Link>
                        <Link href="/contact?topic=business" className={GHOST}>For brokers and researchers</Link>
                    </div>
                </div>
            </section>
        </div>
    )
}
