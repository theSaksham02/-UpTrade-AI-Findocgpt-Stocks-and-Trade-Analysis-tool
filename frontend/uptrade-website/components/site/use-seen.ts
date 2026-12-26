'use client'

import { useEffect, useRef, useState } from 'react'

/** True once `amount` of the element has been on screen. With `again`, it turns false when the element leaves. */
export function useSeen<T extends Element>(amount = 0.4, again = false) {
    const ref = useRef<T>(null)
    const [seen, setSeen] = useState(false)
    useEffect(() => {
        const watch = new IntersectionObserver(([e]) => {
            if (e.isIntersecting) { setSeen(true); if (!again) watch.disconnect() } else if (again) setSeen(false)
        }, { threshold: amount })
        watch.observe(ref.current!)
        return () => watch.disconnect()
    }, [amount, again])
    return [ref, seen] as const
}

export const wantsLessMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
