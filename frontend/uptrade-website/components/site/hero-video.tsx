'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'

type Shape = 'wide' | 'tall'

/**
 * A silent looping video behind a section. The still is the video's first frame and is there from the first paint; the video
 * loads once the section is near the screen and stops when it leaves. People who ask for reduced
 * motion or data saving keep the still, and can press play. Videos come from scripts/videos.
 */
export function HeroVideo({ name, first = false, button = 'bottom-4 right-4 md:bottom-6 md:right-6' }: { name: string; first?: boolean; button?: string }) {
    const video = useRef<HTMLVideoElement>(null)
    const [shape, setShape] = useState<Shape | null>(null)
    const [wanted, setWanted] = useState(false)
    const [near, setNear] = useState(false)
    const [playing, setPlaying] = useState(false)

    useEffect(() => {
        const portrait = window.matchMedia('(max-aspect-ratio: 1/1)')
        const pick = () => setShape(portrait.matches ? 'tall' : 'wide')
        pick()
        portrait.addEventListener('change', pick)
        const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
        setWanted(!saving && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        const seen = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '200px' })
        seen.observe(video.current!)
        return () => { portrait.removeEventListener('change', pick); seen.disconnect() }
    }, [])

    useEffect(() => {
        const v = video.current
        if (!v || !shape) return
        if (!wanted || !near) return v.pause()
        const src = `/video/${name}-${shape}.mp4`
        if (!v.src.endsWith(src)) v.src = src
        v.play().catch(() => setPlaying(false)) // a browser may refuse; the still stays
    }, [name, shape, wanted, near])

    return (
        <>
            <div aria-hidden className="absolute inset-0 overflow-hidden">
                <picture>
                    <source media="(max-aspect-ratio: 1/1)" srcSet={`/video/${name}-tall.webp`} />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/video/${name}-wide.webp`} alt="" loading={first ? 'eager' : 'lazy'} className="h-full w-full object-cover object-bottom" />
                </picture>
                <video
                    ref={video} muted loop playsInline preload="none" tabIndex={-1}
                    onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)}
                    className="absolute inset-0 h-full w-full object-cover object-bottom"
                />
            </div>
            <button
                type="button" onClick={() => setWanted(!playing)} aria-label={playing ? 'Pause video' : 'Play video'}
                className={`absolute z-10 flex h-11 w-11 items-center justify-center rounded-full bg-ink/60 text-paper hover:bg-ink ${button}`}
            >
                {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
            </button>
        </>
    )
}
