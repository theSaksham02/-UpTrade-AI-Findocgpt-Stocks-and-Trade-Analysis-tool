import Link from 'next/link'
import { Logo } from './logo'

const COLUMNS = [
    {
        title: 'Product',
        links: [
            { href: '/checkup', label: 'Trader check-up' },
            { href: '/app', label: 'Terminal' },
            { href: '/markets', label: 'Markets' },
            { href: '/app/tradex', label: 'Strategy tester' },
            { href: '/app/visualx', label: 'News sentiment' },
            { href: '/pricing', label: 'Pricing' },
        ],
    },
    {
        title: 'Company',
        links: [
            { href: '/about', label: 'About' },
            { href: '/research', label: 'Research' },
            { href: '/docs', label: 'How it works' },
            { href: '/contact?topic=business', label: 'For brokers & researchers' },
            { href: '/contact', label: 'Contact' },
        ],
    },
    {
        title: 'Legal',
        links: [
            { href: '/terms', label: 'Terms' },
            { href: '/privacy', label: 'Privacy' },
            { href: '/cookies', label: 'Cookies' },
            { href: '/disclaimer', label: 'Disclaimer' },
        ],
    },
]

export function SiteFooter() {
    return (
        <footer className="bg-coral text-ink">
            <div className="mx-auto max-w-[1440px] px-4 pb-10 pt-16 md:px-8 md:pt-24">
                <div className="grid gap-12 lg:grid-cols-[1.4fr_2fr]">
                    <div>
                        <Link href="/" aria-label="UpTrade home" className="inline-block"><Logo className="h-[52px] md:h-[72px]" dot="fill-paper" /></Link>
                        <p className="mt-7 max-w-xs text-balance text-xl font-semibold leading-snug tracking-[-0.01em]">See what your trading habits cost you.</p>
                    </div>
                    <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
                        {COLUMNS.map((c) => (
                            <div key={c.title}>
                                <h2 className="font-semibold">{c.title}</h2>
                                <ul className="mt-3">
                                    {c.links.map((l) => <li key={l.href}><Link href={l.href} className="inline-block py-1.5 hover:underline hover:underline-offset-4">{l.label}</Link></li>)}
                                </ul>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="mt-16 max-w-4xl space-y-3 text-sm leading-6">
                    <p>
                        UpTrade is a research and education tool. It is not a broker or an investment adviser, and nothing here is
                        investment advice. Forecasts, scores and backtests are model output. Past performance does not predict future results.
                    </p>
                    <p>Market data comes from Yahoo Finance and may be delayed. Charts by TradingView Lightweight Charts™.</p>
                    <p>© {new Date().getFullYear()} UpTrade</p>
                </div>
            </div>
        </footer>
    )
}
