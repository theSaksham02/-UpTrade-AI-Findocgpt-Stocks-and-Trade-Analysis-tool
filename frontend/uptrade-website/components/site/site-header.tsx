'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Menu, Search, X } from 'lucide-react'
import SymbolSearch from '@/components/uptrade-terminal/symbol-search'
import { useSession } from '@/components/auth/use-session'
import { price } from '@/lib/currency'
import { displaySymbol, fmtPct, useQuotes } from '@/components/uptrade-terminal/hooks'
import { CurrencyPicker, CurrencySwitch } from './currency'
import { Logo } from './logo'

const MAIN = [
    { href: '/checkup', label: 'Trader check-up' },
    { href: '/app', label: 'Terminal' },
    { href: '/markets', label: 'Markets' },
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/research', label: 'Research' },
    { href: '/pricing', label: 'Pricing' },
]

const MORE = [
    { href: '/app/tradex', label: 'Strategy tester' },
    { href: '/app/visualx', label: 'News sentiment' },
    { href: '/docs', label: 'How it works' },
    { href: '/about', label: 'About' },
    { href: '/contact?topic=business', label: 'For brokers & researchers' },
    { href: '/contact', label: 'Contact' },
]

const TAPE = ['^GSPC', '^NDX', '^DJI', '^VIX', 'BTC-USD', 'ETH-USD', 'AAPL', 'NVDA', 'MSFT', 'TSLA', 'GLD', 'TLT']
// Live prices belong on the market pages; elsewhere they make the site look like one more charting tool
const TAPE_PAGES = ['/markets', '/dashboard']
const TAPE_NAMES: Record<string, string> = { '^GSPC': 'S&P 500', '^NDX': 'Nasdaq 100', '^DJI': 'Dow', '^VIX': 'VIX', 'BTC-USD': 'Bitcoin', 'ETH-USD': 'Ether' }

function TickerStrip() {
    const quotes = useQuotes(TAPE, 30000)
    const items = TAPE.flatMap((s) => (quotes[s] ? [{ s, q: quotes[s] }] : []))
    return (
        <div className="group h-9 overflow-hidden bg-panel">
            <div className="flex h-full w-max animate-[ut-tape_70s_linear_infinite] items-center group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused] motion-reduce:animate-none">
                {[...items, ...items].map(({ s, q }, i) => (
                    <Link key={i} href={`/app?symbol=${encodeURIComponent(s)}`} aria-hidden={i >= items.length} tabIndex={i >= items.length ? -1 : undefined} className="flex items-center gap-2 px-4 text-[13px] tabular-nums hover:bg-paper/10">
                        <span className="text-paper/70">{TAPE_NAMES[s] ?? displaySymbol(s)}</span>
                        <span>{price(q.price, q)}</span>
                        <span className={q.changePercent >= 0 ? 'text-green' : 'text-coral'}>{q.changePercent >= 0 ? '▲' : '▼'} {fmtPct(Math.abs(q.changePercent), 2, true).replace('+', '')}</span>
                    </Link>
                ))}
            </div>
        </div>
    )
}

const BAR = 'mx-auto flex h-[72px] max-w-[1440px] items-center gap-2 px-4 md:gap-3 md:px-8'
const ROUND = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-paper/10'

export function SiteHeader() {
    const router = useRouter()
    const pathname = usePathname() || '/'
    const { user } = useSession()
    const [searchOpen, setSearchOpen] = useState(false)
    const menu = useRef<HTMLDialogElement>(null)
    const account = user ? { href: '/dashboard', label: 'Dashboard' } : { href: '/login', label: 'Log in' }

    const search = () => { menu.current?.close(); setSearchOpen(true) }

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search() }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])
    useEffect(() => menu.current?.close(), [pathname])

    return (
        <>
            <header className="sticky top-0 z-50 bg-ink text-paper">
                {/* The homepage runs edge to edge, so its header does too */}
                <div className={`${BAR} ${pathname === '/' ? 'min-[1440px]:max-w-none' : ''}`}>
                    <Link href="/" aria-label="UpTrade home" className="mr-auto shrink-0"><Logo className="h-[26px] max-[359px]:h-5 md:h-[30px]" /></Link>
                    <button type="button" onClick={search} aria-label="Search markets" title="Search markets (⌘K)" className={`${ROUND} max-sm:hidden`}><Search className="h-5 w-5" /></button>
                    <CurrencySwitch className="max-sm:hidden" />
                    <Link href={account.href} className="whitespace-nowrap rounded-full border border-paper/70 px-5 py-2.5 text-[15px] font-semibold hover:bg-paper hover:text-ink max-sm:hidden">{account.label}</Link>
                    <Link href="/checkup" className="whitespace-nowrap rounded-full bg-yellow px-4 py-2.5 text-[15px] max-[359px]:px-3 font-semibold text-ink hover:bg-paper sm:px-5">Check my trades</Link>
                    <button type="button" onClick={() => menu.current?.showModal()} aria-label="Menu" aria-haspopup="dialog" className={`${ROUND} -mr-2`}><Menu className="h-6 w-6" /></button>
                </div>
            </header>
            {TAPE_PAGES.some((p) => pathname.startsWith(p)) && <TickerStrip />}

            {/* A real dialog: the browser keeps the keyboard inside it and closes it on Escape */}
            <dialog
                ref={menu} aria-label="Menu" onClick={(e) => (e.target as Element).closest('a') && menu.current?.close()}
                className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto overscroll-contain bg-ink text-paper"
            >
                <div className={BAR}>
                    <Link href="/" aria-label="UpTrade home" className="mr-auto shrink-0"><Logo className="h-[26px] max-[359px]:h-5 md:h-[30px]" /></Link>
                    <button type="button" onClick={() => menu.current?.close()} aria-label="Close menu" className={`${ROUND} -mr-2`}><X className="h-6 w-6" /></button>
                </div>
                <nav aria-label="Main" className="mx-auto grid max-w-[1440px] gap-x-12 gap-y-10 px-4 pb-16 pt-6 md:grid-cols-[1.6fr_1fr] md:px-8 md:pt-12">
                    <ul>
                        {MAIN.map((l) => (
                            <li key={l.href}>
                                <Link href={l.href} aria-current={pathname === l.href ? 'page' : undefined} className="block py-1.5 text-[38px] font-semibold leading-[1.15] tracking-[-0.03em] hover:text-yellow focus-visible:text-yellow aria-[current=page]:text-yellow md:text-[60px] md:leading-[1.1]">{l.label}</Link>
                            </li>
                        ))}
                    </ul>
                    <div className="md:pt-3"><ul>
                        {MORE.map((l) => <li key={l.href}><Link href={l.href} className="block py-2 text-lg text-paper/80 hover:text-yellow">{l.label}</Link></li>)}
                        <li><button type="button" onClick={search} className="block py-2 text-lg text-paper/80 hover:text-yellow">Search markets</button></li>
                        <li><Link href={account.href} className="mt-4 inline-block rounded-full border border-paper/70 px-6 py-3 text-base font-semibold hover:bg-paper hover:text-ink">{account.label}</Link></li>
                    </ul><CurrencyPicker /></div>
                </nav>
            </dialog>

            <SymbolSearch open={searchOpen} onClose={() => setSearchOpen(false)} onPick={(s) => router.push(`/app?symbol=${encodeURIComponent(s)}`)} />
        </>
    )
}
