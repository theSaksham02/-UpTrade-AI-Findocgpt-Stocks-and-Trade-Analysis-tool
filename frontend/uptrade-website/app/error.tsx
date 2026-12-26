'use client'

import { useEffect } from 'react'
import Link from 'next/link'

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    useEffect(() => {
        console.error(error)
    }, [error])

    return (
        <main className="flex min-h-screen flex-1 items-center bg-ink text-paper">
            <div className="mx-auto w-full max-w-[1280px] px-5 py-24 md:px-8">
                <h1 className="font-display text-[clamp(48px,8vw,112px)] leading-[0.98]">Something broke on this page</h1>
                <p className="mt-6 max-w-lg text-lg leading-8 text-paper/85 md:text-xl">It’s on our side, not yours. If market data is the problem, it usually comes back within a minute.</p>
                {error.digest && <p className="mt-3 text-[15px] text-paper/70">Reference {error.digest}</p>}
                <div className="mt-9 flex flex-wrap gap-3">
                    <button onClick={reset} className="rounded-full bg-yellow px-7 py-3.5 font-semibold text-ink hover:bg-paper">Try again</button>
                    <Link href="/" className="rounded-full border border-paper/40 px-7 py-3.5 font-semibold hover:border-paper">Go to the home page</Link>
                </div>
            </div>
        </main>
    )
}
