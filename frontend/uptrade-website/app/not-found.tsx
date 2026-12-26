import Link from 'next/link'

export const metadata = { title: 'Page not found' }

export default function NotFound() {
    return (
        <main className="flex min-h-screen flex-1 items-center bg-ink text-paper">
            <div className="mx-auto w-full max-w-[1280px] px-5 py-24 md:px-8">
                <h1 className="font-display text-[clamp(48px,8vw,112px)] leading-[0.98]"><span className="block text-coral">404.</span> <span className="block">There’s no page here</span></h1>
                <p className="mt-6 max-w-lg text-lg leading-8 text-paper/85 md:text-xl">The link may be old, or the address mistyped.</p>
                <div className="mt-9 flex flex-wrap gap-3">
                    <Link href="/" className="rounded-full bg-yellow px-7 py-3.5 font-semibold text-ink hover:bg-paper">Go to the home page</Link>
                    <Link href="/app" className="rounded-full border border-paper/40 px-7 py-3.5 font-semibold hover:border-paper">Open the terminal</Link>
                </div>
            </div>
        </main>
    )
}
