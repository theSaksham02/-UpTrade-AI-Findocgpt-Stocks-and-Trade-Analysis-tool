// The site's hero videos, drawn frame by frame. Each scene is a function of t (0 to 1) and must
// look the same at t=1 as at t=0, so the video loops without a jump.
// Every trade and amount here is invented. Same colours as lib/theme.ts.

const INK = '#000000', PAPER = '#ffffff', CORAL = '#ff6f59', GREEN = '#1fcb72'
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2 }
const easeOut = (x) => 1 - (1 - clamp(x)) ** 3
const mod = (a, n) => ((a % n) + n) % n
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`
function rng(seed) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 } }

function tag(c, text, x, y, s, { fill = PAPER, ink = INK, alpha = 1 } = {}) {
    if (alpha <= 0) return
    c.save()
    c.globalAlpha = alpha
    c.font = `600 ${22 * s}px Figtree, sans-serif`
    const w = c.measureText(text).width + 28 * s, h = 40 * s
    c.fillStyle = fill
    c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2); c.fill()
    c.fillStyle = ink
    c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText(text, x, y + 1 * s)
    c.restore()
}

// ---------------------------------------------------------------- home
// A balance climbs one trade at a time. After one loss, a burst of quick, bigger trades drags it back down.
const CALM = [[0.03, 1], [0.1, 1], [0.165, -0.6], [0.235, 1.1], [0.305, 1], [0.375, 1.05]]
const BURST = [[0.5, -1.25], [0.518, -1], [0.535, 0.5], [0.552, -1.2], [0.568, -0.95], [0.585, -1.1], [0.602, 0.45], [0.62, -1.15]]
const TRADES = [
    ...CALM.map(([x, d]) => ({ x, d, size: 1 })),
    { x: 0.455, d: -0.9, size: 1.05, loss: true },
    ...BURST.map(([x, d], i) => ({ x, d, size: [2.2, 1.8, 1.2, 2.6, 2.1, 2.9, 1.4, 3.1][i], burst: true })),
    ...[[0.74, 1], [0.815, 1.05], [0.885, 0.9], [0.955, 0]].map(([x, d]) => ({ x, d, size: 1 })),
]
// The last calm trade makes up the difference, so the loop ends where it began
TRADES[TRADES.length - 1].d = -TRADES.reduce((s, k) => s + k.d, 0)
let run = 0
for (const k of TRADES) { k.before = run; run += k.d; k.after = run }
const TOP = Math.max(...TRADES.map((k) => k.after)), LOW = Math.min(...TRADES.map((k) => k.after))

function home(c, w, h, t) {
    const tall = h > w
    const s = tall ? w / 900 : w / 1600
    const span = (tall ? 1900 : 2700) * s          // length of one loop of trades
    const tipX = w * (tall ? 0.8 : 0.76)
    const yTop = h * (tall ? 0.63 : 0.66), yLow = h * (tall ? 0.82 : 0.81)
    const yOf = (v) => yLow - ((v - LOW) / (TOP - LOW)) * (yLow - yTop)
    c.fillStyle = INK; c.fillRect(0, 0, w, h)

    // A slow field of dots gives the movement something to pass
    const gap = 64 * s, shift = t * gap * 6
    for (let gx = -1; gx < w / gap + 2; gx++) for (let gy = 0; gy < h / gap + 1; gy++) {
        c.fillStyle = rgba(PAPER, 0.17)
        c.beginPath(); c.arc(gx * gap - mod(shift, gap), gy * gap + gap * 0.4, 1.7 * s, 0, 7); c.fill()
    }

    const now = t * span                            // where the newest moment sits along the loop
    const seen = []
    for (let lap = -2; lap <= 0; lap++) for (const k of TRADES) {
        const at = (k.x + lap) * span
        if (at <= now) seen.push({ ...k, sx: tipX - (now - at), age: (now - at) / s })
    }
    const last = seen[seen.length - 1]
    const landed = easeOut(last.age / 34)
    const tipY = yOf(last.before + (last.after - last.before) * landed)

    // How worked up things are right now: rises through the burst, then settles
    const heat = clamp(Math.max(0, ...seen.filter((k) => k.burst).map((k) => 1 - k.age / 620)))
    if (heat > 0) {
        const g = c.createRadialGradient(tipX - 120 * s, yLow, 0, tipX - 120 * s, yLow, 760 * s)
        g.addColorStop(0, rgba(CORAL, 0.34 * heat)); g.addColorStop(1, rgba(CORAL, 0))
        c.fillStyle = g; c.fillRect(0, 0, w, h)
    }

    // One bar per trade: taller means a bigger bet
    for (const k of seen) {
        if (k.sx < -60 * s) continue
        const bh = k.size * 50 * s * easeOut(k.age / 60), bw = 17 * s
        c.fillStyle = rgba(k.d < 0 ? CORAL : GREEN, k.d < 0 ? 1 : 0.9)
        c.beginPath(); c.roundRect(k.sx - bw / 2, h - bh, bw, bh + 20, 5 * s); c.fill()
    }

    // The balance, as steps: flat between trades, up or down when one closes
    const path = (from, to) => {
        c.beginPath()
        let y = yOf(seen[from].before)
        c.moveTo(from ? seen[from].sx : -80 * s, y)
        for (let i = from; i <= to; i++) {
            c.lineTo(seen[i].sx, y)
            y = i === seen.length - 1 ? tipY : yOf(seen[i].after)
            c.lineTo(seen[i].sx, y)
        }
        return y
    }
    const end = path(0, seen.length - 1)
    c.lineTo(tipX, end)
    c.lineJoin = 'round'; c.lineCap = 'round'
    c.strokeStyle = PAPER; c.lineWidth = 6 * s; c.stroke()

    // The burst, drawn over in coral
    for (let i = 0; i < seen.length; i++) {
        if (!seen[i].burst || (i && seen[i - 1].burst)) continue
        let j = i
        while (j + 1 < seen.length && seen[j + 1].burst) j++
        path(i, j)
        c.strokeStyle = CORAL; c.lineWidth = 9 * s; c.stroke()
    }

    // Labels ride along with the trades they describe
    for (let i = 0; i < seen.length; i++) {
        const k = seen[i]
        if (k.loss) tag(c, 'One loss', k.sx, yOf(k.before) - 44 * s, s, { alpha: easeOut((k.age - 20) / 90) * clamp((k.sx - 40 * s) / (120 * s)) })
        if (k.burst && !seen[i - 1]?.burst) {
            const n = seen.slice(i).filter((q, z, a) => q.burst && a.slice(0, z).every((p) => p.burst)).length
            tag(c, `${n} rushed ${n === 1 ? 'trade' : 'trades'}`, Math.min(k.sx + 215 * s, w - (tall ? 230 : 118) * s), yOf(k.before) - (tall ? 44 : -6) * s, s, { fill: CORAL, alpha: easeOut((k.age - 60) / 90) * clamp((k.sx + 40 * s) / (120 * s)) })
        }
    }

    // The present moment
    const hot = last.burst || last.loss
    const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 10)
    c.fillStyle = rgba(hot ? CORAL : GREEN, 0.22 + 0.12 * pulse)
    c.beginPath(); c.arc(tipX, end, (26 + 8 * pulse) * s, 0, 7); c.fill()
    c.fillStyle = hot ? CORAL : GREEN
    c.beginPath(); c.arc(tipX, end, 12 * s, 0, 7); c.fill()
}

// ---------------------------------------------------------------- closing
// A hundred scattered trades. The ones that share a habit find each other and line up, then drift apart again.
const HUNDRED = (() => {
    const r = rng(42), out = []
    for (let i = 0; i < 100; i++) {
        const col = i % 14, row = Math.floor(i / 14)
        out.push({ u: (col + 0.5 + (r() - 0.5) * 0.85) / 14, v: (row + 0.5 + (r() - 0.5) * 0.85) / 8, size: 0.55 + r() ** 2 * 1.5, p: r(), habit: false })
    }
    const order = out.map((d, i) => [d.p, i]).sort((a, b) => a[0] - b[0]).slice(0, 24).map((x) => x[1])
    order.forEach((i) => { out[i].habit = true; out[i].size += 0.35 })
    const mine = out.filter((d) => d.habit).sort((a, b) => b.size - a.size)
    mine.forEach((d, i) => { d.slot = i })
    out.mine = mine
    return out
})()

function closing(c, w, h, t) {
    const tall = h > w
    const s = tall ? w / 900 : w / 1600
    c.fillStyle = INK; c.fillRect(0, 0, w, h)
    const phase = 0.5 - 0.5 * Math.cos(t * Math.PI * 2)       // 0 scattered, 1 lined up
    const n = HUNDRED.filter((d) => d.habit).length
    const cols = tall ? 12 : n, gap = (tall ? 14 : 13) * s
    const place = HUNDRED.mine.map((d) => {
        const row = Math.floor(d.slot / cols), line = HUNDRED.mine.slice(row * cols, (row + 1) * cols)
        const widths = line.map((q) => 30 * s * q.size), full = widths.reduce((a, b) => a + b, 0) + gap * (line.length - 1)
        const i = d.slot % cols
        return { x: w / 2 - full / 2 + widths.slice(0, i).reduce((a, b) => a + b + gap, 0) + widths[i] / 2, row }
    })
    // Keep the dots faint behind the title in the middle
    const clear = (d) => clamp(Math.hypot((d.u - 0.5) / (tall ? 0.6 : 0.34), (d.v - 0.42) / 0.26) * 1.4 - 0.9, 0.12, 1)
    for (const d of HUNDRED) {
        const a = t * Math.PI * 2 + d.p * 6.28
        const x0 = d.u * w + Math.cos(a) * 14 * s, y0 = d.v * h + Math.sin(a) * 14 * s
        const r0 = 15 * s * d.size
        if (!d.habit) {
            c.fillStyle = rgba(PAPER, (0.3 - 0.2 * ease(phase * 1.2)) * clear(d))
            c.beginPath(); c.arc(x0, y0, r0, 0, 7); c.fill()
            continue
        }
        const k = ease(clamp((phase - 0.06 - d.p * 0.6) / 0.5))
        const rows = Math.ceil(n / cols), { x: x1, row } = place[d.slot]
        const y1 = h * 0.87 + (row - (rows - 1) / 2) * 76 * s
        c.fillStyle = k > 0.02 ? CORAL : rgba(PAPER, 0.3)
        c.globalAlpha = (0.45 + 0.55 * k) * (clear(d) + (1 - clear(d)) * k)
        c.beginPath(); c.arc(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, r0, 0, 7); c.fill()
        c.globalAlpha = 1
    }
}

export const SCENES = { home: { draw: home, seconds: 10, still: 0.66 }, closing: { draw: closing, seconds: 9, still: 0.5 } }
