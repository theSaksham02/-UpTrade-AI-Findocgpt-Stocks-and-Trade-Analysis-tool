'use client'

import { useEffect } from 'react'
import './globals.css'

// Replaces the root layout when it fails, so it brings its own <html>/<body> and can't rely on
// the layout's fonts.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    useEffect(() => {
        console.error(error)
    }, [error])

    return (
        <html lang="en" className="dark h-full">
            <body className="min-h-screen bg-ink font-sans text-paper antialiased">
                <main className="flex min-h-screen items-center">
                    <div className="mx-auto w-full max-w-[1280px] px-5 py-24 md:px-8">
                        <h1 className="font-display text-[clamp(48px,8vw,112px)] leading-[0.98]">UpTrade hit an error</h1>
                        <p className="mt-6 max-w-lg text-lg leading-8 text-paper/85 md:text-xl">It’s on our side, not yours. Try again in a moment.</p>
                        {error.digest && <p className="mt-3 text-[15px] text-paper/70">Reference {error.digest}</p>}
                        <div className="mt-9 flex flex-wrap gap-3">
                            <button onClick={reset} className="rounded-full bg-yellow px-7 py-3.5 font-semibold text-ink hover:bg-paper">Try again</button>
                            {/* A plain anchor: a full reload is the point when the root layout is broken */}
                            <a href="/" className="rounded-full border border-paper/40 px-7 py-3.5 font-semibold hover:border-paper">Go to the home page</a>
                        </div>
                    </div>
                </main>
            </body>
        </html>
    )
}
