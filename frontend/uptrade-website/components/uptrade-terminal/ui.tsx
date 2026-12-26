'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const DIGITS = '0123456789'.split('')

/** A number whose digits roll to their new value. Screen readers get the plain text. */
export function Roll({ text, className = '' }: { text: string; className?: string }) {
    const chars = text.split('')
    return (
        <span className={`tabular-nums ${className}`}>
            <span className="sr-only">{text}</span>
            <span aria-hidden className="ut-roll">
                {/* keyed from the right, so the cents stay the cents when a price gains a digit */}
                {chars.map((c, i) => {
                    const key = chars.length - i
                    return /\d/.test(c)
                        ? <span key={key} className="ut-reel"><span style={{ transform: `translateY(${-10 * Number(c)}%)` }}>{DIGITS.map((d) => <span key={d}>{d}</span>)}</span></span>
                        : <span key={key}>{c}</span>
                })}
            </span>
        </span>
    )
}

/** Text that lights up for a moment when its value goes up or down */
export function Flash({ value, children }: { value: number; children: React.ReactNode }) {
    const prev = useRef(value)
    const move = value > prev.current ? 'ut-flash-up' : value < prev.current ? 'ut-flash-down' : ''
    useEffect(() => { prev.current = value }, [value])
    return <span key={value} className={move}>{children}</span>
}

export type Option<T> = { id: T; label: string; title?: string; className?: string }

/** A row of choices with a yellow pill that slides to the one you pick */
export function Segmented<T extends string | number>({ options, value, onChange, label, tabs, className = '', itemClass = 'h-10 px-3' }: {
    options: Option<T>[]
    value: T
    onChange: (v: T) => void
    label: string
    tabs?: boolean
    className?: string
    itemClass?: string
}) {
    const ref = useRef<HTMLDivElement>(null)
    const [pill, setPill] = useState<{ left: number; width: number } | null>(null)
    useEffect(() => {
        const box = ref.current
        if (!box) return
        const measure = () => {
            const on = box.querySelector<HTMLElement>('[data-on="true"]')
            setPill(on?.offsetWidth ? { left: on.offsetLeft, width: on.offsetWidth } : null)
        }
        measure()
        const watch = new ResizeObserver(measure)
        watch.observe(box)
        return () => watch.disconnect()
    }, [value, options.length])
    return (
        <div ref={ref} role={tabs ? 'tablist' : 'group'} aria-label={label} className={`relative flex items-center rounded-full bg-[#242424] p-1 ${className}`}>
            {pill && <span aria-hidden className="absolute inset-y-1 left-0 rounded-full bg-yellow transition-[transform,width] duration-300 ease-[cubic-bezier(.3,1.35,.5,1)]" style={{ width: pill.width, transform: `translateX(${pill.left}px)` }} />}
            {options.map((o) => {
                const on = o.id === value
                return (
                    <button
                        key={o.id}
                        type="button"
                        data-on={on}
                        title={o.title}
                        onClick={() => onChange(o.id)}
                        {...(tabs ? { role: 'tab', 'aria-selected': on } : { 'aria-pressed': on })}
                        className={`relative z-10 shrink-0 whitespace-nowrap rounded-full text-[15px] font-semibold transition-colors ${on ? `text-ink ${pill ? '' : 'bg-yellow'}` : 'text-paper hover:text-yellow'} ${itemClass} ${o.className ?? ''}`}
                    >
                        {o.label}
                    </button>
                )
            })}
        </div>
    )
}

/** A button you can switch on: white when on */
export function Chip({ on, onClick, children, title, swatch, className = '' }: { on?: boolean; onClick: () => void; children: React.ReactNode; title?: string; swatch?: string; className?: string }) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={title}
            aria-pressed={on}
            className={`flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[15px] font-semibold transition active:scale-95 lg:h-10 ${on ? 'bg-paper text-ink' : 'bg-[#242424] text-paper hover:bg-[#333]'} ${className}`}
        >
            {swatch && <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: swatch, boxShadow: on ? '0 0 0 1.5px #000' : undefined }} />}
            {children}
        </button>
    )
}

export function Dropdown({ label, children, width = 320, name }: { label: React.ReactNode; name: string; children: (close: () => void) => React.ReactNode; width?: number }) {
    const [pos, setPos] = useState<React.CSSProperties | null>(null)
    const btnRef = useRef<HTMLButtonElement>(null)
    const menuRef = useRef<HTMLDivElement>(null)
    const close = useCallback(() => setPos(null), [])
    useEffect(() => {
        if (!pos) return
        // capture phase: the chart canvas swallows bubbling pointer events
        const h = (e: Event) => {
            const t = e.target as Node
            if (!menuRef.current?.contains(t) && !btnRef.current?.contains(t)) close()
        }
        const k = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return
            close()
            btnRef.current?.focus()
        }
        document.addEventListener('pointerdown', h, true)
        document.addEventListener('keydown', k)
        window.addEventListener('resize', close)
        return () => {
            document.removeEventListener('pointerdown', h, true)
            document.removeEventListener('keydown', k)
            window.removeEventListener('resize', close)
        }
    }, [pos, close])
    return (
        <>
            <button
                ref={btnRef}
                type="button"
                onClick={() => {
                    if (pos) return close()
                    const r = btnRef.current!.getBoundingClientRect()
                    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8))
                    // Buttons low on the screen open upwards
                    setPos(r.top > window.innerHeight / 2 ? { left, bottom: window.innerHeight - r.top + 10 } : { left, top: r.bottom + 10 })
                }}
                aria-expanded={!!pos}
                className={`flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[15px] font-semibold transition active:scale-95 ${pos ? 'bg-paper text-ink' : 'bg-[#242424] text-paper hover:bg-[#333]'}`}
            >
                {label}
            </button>
            {pos && (
                <div ref={menuRef} role="group" aria-label={name} className="ut-pop fixed z-[90] max-h-[70vh] overflow-y-auto rounded-[22px] bg-[#1b1b1b] p-3 shadow-[0_10px_28px_#0009]" style={{ ...pos, width }}>
                    {children(close)}
                </div>
            )}
        </>
    )
}
