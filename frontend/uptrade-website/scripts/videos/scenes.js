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

// Page videos. Wide: the title is on the left (or on top, for pricing and about), so the drawing leaves that part empty.
// Upright screens show a separate, squarer drawing under the title.
const PAGE = [900, 820]
function write(c, text, x, y, px, { ink = PAPER, align = 'left', alpha = 1 } = {}) {
    if (alpha <= 0) return
    c.save()
    c.globalAlpha = alpha
    c.font = `600 ${px}px Figtree, sans-serif`
    c.fillStyle = ink; c.textAlign = align; c.textBaseline = 'middle'
    c.fillText(text, x, y)
    c.restore()
}
function dots(c, w, h, s, t, alpha = 0.17) {
    const gap = 64 * s, shift = t * gap * 6
    c.fillStyle = rgba(PAPER, alpha)
    for (let gx = -1; gx < w / gap + 2; gx++) for (let gy = 0; gy < h / gap + 1; gy++) {
        c.beginPath(); c.arc(gx * gap - mod(shift, gap), gy * gap + gap * 0.4, 1.7 * s, 0, 7); c.fill()
    }
}
/** 0 before a, 1 between b and c, back to 0 at d */
const window4 = (t, a, b, cc, d) => ease((t - a) / (b - a)) * (1 - ease((t - cc) / (d - cc)))

// ---------------------------------------------------------------- checkup
// Trades from a file. The ones that belong to a habit fly down into it, and its cost grows.
const LANES = [['Trading right after a loss', 6], ['Trades far bigger than usual', 4], ['Too many trades in a day', 3], ['Adding to a losing trade', 2]]
const ROWS = (() => {
    const r = rng(11), cells = Array.from({ length: 24 }, (_, i) => ({ i, p: r() }))
    const mixed = [...cells].sort((a, b) => a.p - b.p), take = LANES.flatMap(([, n], lane) => Array.from({ length: n }, (_, slot) => ({ lane, slot })))
    mixed.forEach((d, k) => Object.assign(d, take[k] ?? { lane: -1 }, { order: k }))
    for (const d of cells) d.amount = d.lane < 0 ? Math.round(18 + r() * 90) * (r() < 0.7 ? 1 : -1) : -Math.round(60 + r() * 190)
    return cells
})()

function checkup(c, w, h, t) {
    const tall = w < h * 1.5, s = tall ? w / 900 : w / 1600
    c.fillStyle = INK; c.fillRect(0, 0, w, h)
    const left = tall ? 48 * s : 840 * s, width = tall ? 804 * s : 690 * s, bar = 30 * s, name = (tall ? 36 : 29) * s
    const cols = 4, gap = 12 * s, cw = (width - gap * (cols - 1)) / cols, ch = 50 * s
    const top = tall ? 14 * s : h * 0.12, laneTop = top + 6 * (ch + gap) + 34 * s, laneGap = (tall ? 101 : 94) * s
    const back = ease((t - 0.88) / 0.12)                      // everything returns to the file
    const seg = (tall ? 104 : 88) * s
    LANES.forEach(([label], lane) => {
        const y = laneTop + lane * laneGap
        const mine = ROWS.filter((d) => d.lane === lane)
        const total = mine.reduce((sum, d) => sum + d.amount * ease((t - 0.08 - d.order * 0.034) / 0.1) * (1 - back), 0)
        write(c, label, left, y, name)
        write(c, total > -0.5 ? '$0' : `−$${Math.round(-total).toLocaleString('en-US')}`, left + width, y, name, { align: 'right', ink: total > -0.5 ? '#9a9a9a' : CORAL })
        c.fillStyle = rgba(PAPER, 0.13)
        c.beginPath(); c.roundRect(left, y + 23 * s, width, bar, 8 * s); c.fill()
    })
    // Whatever is moving goes on top
    const flight = (d) => (d.lane < 0 ? 0 : ease((t - 0.08 - d.order * 0.034) / 0.1) * (1 - back))
    const moving = (d) => +(flight(d) > 0 && flight(d) < 1)
    for (const d of [...ROWS].sort((a, b) => moving(a) - moving(b))) {
        const x0 = left + (d.i % cols) * (cw + gap), y0 = top + Math.floor(d.i / cols) * (ch + gap)
        const go = flight(d)
        const x1 = left + d.slot * seg, y1 = laneTop + d.lane * laneGap + 23 * s
        const lift = Math.sin(go * Math.PI) * -26 * s
        const x = go ? x0 + (x1 - x0) * go : x0, y = go ? y0 + (y1 - y0) * go + lift : y0
        const bw = go ? cw + (seg - 3 * s - cw) * go : cw, bh = go ? ch + (bar - ch) * go : ch
        // Trades that fit no habit step back once the sorting is under way
        const quiet = d.lane < 0 ? 0.62 * window4(t, 0.1, 0.5, 0.86, 1) : 0
        const picked = d.lane < 0 ? 0 : ease((t - 0.05 - d.order * 0.034) / 0.05) * (1 - back)
        c.globalAlpha = 1 - quiet
        c.fillStyle = '#1f1f1f'
        c.beginPath(); c.roundRect(x, y, bw, bh, 8 * s); c.fill()
        if (picked) { c.globalAlpha = picked; c.fillStyle = CORAL; c.beginPath(); c.roundRect(x, y, bw, bh, 8 * s); c.fill() }
        c.globalAlpha = 1
        write(c, `${d.amount < 0 ? '−' : '+'}$${Math.abs(d.amount)}`, x + bw / 2, y + bh / 2 + s, (tall ? 30 : 24) * s, { align: 'center', alpha: (1 - quiet) * (1 - clamp(go * 2.4)), ink: picked > 0.5 ? INK : d.amount < 0 ? CORAL : GREEN })
    }
}

// ---------------------------------------------------------------- markets
// A heatmap over one invented day: every tile drifts between down and up at its own pace.
const TILES = (() => {
    const r = rng(77), out = []
    const split = (x, y, w, h, n) => {
        if (n <= 1) return out.push({ x, y, w, h, a: r() * 6.28, b: r() * 6.28, k: 1 + Math.floor(r() * 2), lean: (r() - 0.42) * 1.5 })
        const f = 0.36 + r() * 0.28, n1 = Math.max(1, Math.round(n * f))
        if (w * 1.15 > h) { split(x, y, w * f, h, n1); split(x + w * f, y, w * (1 - f), h, n - n1) } else { split(x, y, w, h * f, n1); split(x, y + h * f, w, h * (1 - f), n - n1) }
    }
    split(0, 0, 1, 1, 26)
    return out
})()

function markets(c, w, h, t) {
    const tall = w < h * 1.5, s = tall ? w / 900 : w / 1600
    c.fillStyle = INK; c.fillRect(0, 0, w, h)
    const x0 = tall ? 0 : w * 0.4, y0 = 0, gw = w - x0, gh = h - y0, gap = 7 * s
    for (const d of TILES) {
        const x = x0 + d.x * gw + gap / 2, y = y0 + d.y * gh + gap / 2, tw = d.w * gw - gap, th = d.h * gh - gap
        const v = d.lean + 1.5 * Math.sin(t * 2 * Math.PI * d.k + d.a) + 0.6 * Math.sin(t * 4 * Math.PI + d.b)
        const strong = 0.24 + 0.76 * clamp(Math.abs(v) / 2.6)
        c.fillStyle = '#1c1c1c'
        c.beginPath(); c.roundRect(x, y, tw, th, 12 * s); c.fill()
        c.fillStyle = rgba(v > 0 ? GREEN : CORAL, Math.abs(v) < 0.08 ? 0 : strong)
        c.beginPath(); c.roundRect(x, y, tw, th, 12 * s); c.fill()
        const px = clamp(Math.min(tw / 4.2, th / 2.6), (tall ? 24 : 15) * s, (tall ? 52 : 44) * s)
        if (tw > 74 * s && th > 34 * s) write(c, Math.abs(v) < 0.05 ? '0.0%' : `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}%`, x + tw / 2, y + th / 2 + s, px, { align: 'center', ink: strong > 0.62 ? INK : PAPER })
    }
    // Fade into black where the title sits
    const g = tall ? c.createLinearGradient(0, 0, 0, gh * 0.14) : c.createLinearGradient(x0 - 1, 0, x0 + gw * 0.42, 0)
    g.addColorStop(0, INK); g.addColorStop(1, rgba(INK, 0))
    c.fillStyle = g; c.fillRect(x0 - 2, y0 - 2, gw + 4, gh + 4)
}

// ---------------------------------------------------------------- pricing
// What each part costs: bars that run down to nothing.
const PARTS = ['Trader check-up', 'Terminal', '30-day forecasts', 'Strategy tester']
function pricing(c, w, h, t) {
    const tall = w < h * 1.5, s = tall ? w / 900 : w / 1600
    c.fillStyle = INK; c.fillRect(0, 0, w, h)
    dots(c, w, h, s, t, 0.12)
    const left = tall ? 48 * s : 180 * s, width = tall ? 804 * s : 1240 * s
    const top = tall ? 70 * s : h * 0.57, step = (tall ? 186 : 90) * s, bh = (tall ? 80 : 60) * s
    PARTS.forEach((name, i) => {
        const y = top + i * step
        const full = 1 - window4(t, 0.06 + i * 0.05, 0.4 + i * 0.05, 0.9, 1)
        const from = left + (tall ? 0 : 290 * s), room = width - (from - left), by = tall ? y + 30 * s : y - bh / 2
        write(c, name, left, y + (tall ? -2 * s : s), (tall ? 42 : 30) * s)
        c.fillStyle = rgba(PAPER, 0.1)
        c.beginPath(); c.roundRect(from, by, room, bh, bh / 2); c.fill()
        const bw = Math.max(bh, room * [1, 0.86, 0.7, 0.92][i] * full)
        const free = clamp((0.09 - full) / 0.08)
        c.fillStyle = CORAL; c.globalAlpha = 1 - free
        c.beginPath(); c.roundRect(from, by, bw, bh, bh / 2); c.fill()
        c.globalAlpha = 1
        if (free) tag(c, '$0', from + (tall ? 70 : 54) * s, by + bh / 2, s * (tall ? 1.9 : 1.42), { fill: GREEN, alpha: free })
    })
}

// ---------------------------------------------------------------- research
// The luck test: 4,000 random picks settle into a curve, and the real result lands far outside it.
const PICKS = (() => {
    const r = rng(5), out = []
    for (let i = 0; i < 4000; i++) {
        const z = Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r())
        out.push({ z: clamp(z, -3.4, 3.4), u: r(), v: r(), p: r() })
    }
    return out
})()

function research(c, w, h, t) {
    const tall = w < h * 1.5, s = tall ? w / 900 : w / 1600
    c.fillStyle = INK; c.fillRect(0, 0, w, h)
    const pitch = (tall ? 7 : 6) * s, r = pitch * 0.4, sigma = (tall ? 128 : 108) * s
    const mid = w * (tall ? 0.53 : 0.745), floor = h * (tall ? 0.93 : 0.86), from = tall ? 0 : w * 0.52
    const calm = 1 - ease((t - 0.86) / 0.14)
    const stack = new Map()
    for (const d of PICKS) {
        const col = Math.round((d.z * sigma) / pitch), n = stack.get(col) ?? 0
        stack.set(col, n + 1)
        const k = ease((t - 0.03 - d.p * 0.36) / 0.2) * calm
        const x0 = from + d.u * (w - from), y0 = h * 0.12 + d.v * h * 0.76   // still until its turn: 4,000 drifting dots make a huge file
        const x1 = mid + col * pitch, y1 = floor - (n + 0.5) * pitch
        c.fillStyle = rgba(PAPER, 0.2 + 0.72 * k)
        c.beginPath(); c.arc(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, r, 0, 7); c.fill()
    }
    const shown = window4(t, 0.02, 0.16, 0.9, 1)
    c.fillStyle = rgba(PAPER, 0.5 * shown); c.fillRect(from + w * 0.02, floor + 3 * s, w - from - w * 0.05, 2.5 * s)
    // The real result drops in once the curve has formed
    const land = window4(t, 0.56, 0.66, 0.88, 0.95)
    if (land > 0) {
        const x = mid - sigma * 2.9, y = floor - 18 * s - (1 - land) * 150 * s
        c.globalAlpha = clamp(land * 2)
        c.fillStyle = CORAL; c.beginPath(); c.arc(x, y, 16 * s, 0, 7); c.fill()
        c.strokeStyle = PAPER; c.lineWidth = 5 * s; c.stroke()
        c.globalAlpha = 1
        tag(c, 'Your trades', x + (tall ? 20 : 0) * s, y - 60 * s, s * (tall ? 1.65 : 1.2), { fill: CORAL, alpha: land })
        tag(c, '4,000 random picks', mid + sigma * (tall ? 1.55 : 2), floor - (tall ? 330 : 270) * s, s * (tall ? 1.65 : 1.2), { alpha: land })
    }
}

// ---------------------------------------------------------------- docs
// A price up to today, then many possible next months. The range matters more than the line in the middle.
const PRICE = (() => { const r = rng(29), out = [0]; for (let i = 1; i < 70; i++) out.push(out[i - 1] + (r() - 0.47) * 1.0); return out })()
const FUTURES = (() => {
    const r = rng(8)
    return Array.from({ length: 46 }, () => { let v = 0; return Array.from({ length: 31 }, (_, i) => (i ? (v += (r() + r() + r() - 1.5) * 1.05) : 0)) })
})()

function docs(c, w, h, t) {
    const tall = w < h * 1.5, s = tall ? w / 900 : w / 1600
    c.fillStyle = INK; c.fillRect(0, 0, w, h)
    dots(c, w, h, s, t, 0.14)
    const start = tall ? -10 * s : 760 * s, today = tall ? 380 * s : 1110 * s, end = tall ? 860 * s : 1530 * s
    const base = h * (tall ? 0.52 : 0.61), unit = (tall ? 52 : 39) * s, now = PRICE[PRICE.length - 1]
    const open = ease((t - 0.08) / 0.5), alpha = 1 - ease((t - 0.88) / 0.12)
    const X = (i) => today + ((end - today) * i) / 30, band = (i) => 1.96 * 0.52 * Math.sqrt(i) * unit * 1.02
    const upto = 30 * open
    if (open > 0 && alpha > 0) {
        c.save()
        c.beginPath(); c.rect(today, 0, X(upto) - today, h); c.clip()
        c.globalAlpha = alpha
        for (const f of FUTURES) {
            c.beginPath()
            f.forEach((v, i) => (i ? c.lineTo(X(i), base - v * unit) : c.moveTo(today, base)))
            c.strokeStyle = rgba(f[30] >= 0 ? GREEN : CORAL, 0.62); c.lineWidth = 2.6 * s; c.lineJoin = 'round'; c.stroke()
        }
        for (const side of [-1, 1]) {
            c.beginPath()
            for (let i = 0; i <= 30; i += 0.5) c.lineTo(X(i), base + side * band(i))
            c.strokeStyle = PAPER; c.lineWidth = 3 * s; c.setLineDash([4 * s, 10 * s]); c.lineCap = 'round'; c.stroke()
        }
        c.setLineDash([])
        c.restore()
    }
    c.beginPath()
    PRICE.forEach((v, i) => c.lineTo(start + ((today - start) * i) / (PRICE.length - 1), base - (v - now) * unit * 0.6))
    const g = c.createLinearGradient(start, 0, today, 0)
    g.addColorStop(0, rgba(PAPER, 0)); g.addColorStop(tall ? 0.12 : 0.35, PAPER)
    c.strokeStyle = g; c.lineWidth = 6 * s; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke()
    c.fillStyle = rgba(PAPER, 0.25); c.beginPath(); c.arc(today, base, 24 * s, 0, 7); c.fill()
    c.fillStyle = PAPER; c.beginPath(); c.arc(today, base, 11 * s, 0, 7); c.fill()
    const big = s * (tall ? 1.65 : 1.2)
    tag(c, 'Today', today - 10 * s, base + (tall ? 84 : 66) * s, big)
    tag(c, 'Likely range', X(tall ? 23 : 24), base - band(30) - (tall ? 60 : 44) * s, big, { alpha: ease((t - 0.52) / 0.1) * alpha })
}

// ---------------------------------------------------------------- about
// Summer 2025 to now, as the stepped line from the logo.
const STEPS = [
    { x: 0.1, y: 0, text: 'Summer 2025', sub: 'First version' },
    { x: 0.42, y: 0.42, text: '2026', sub: 'Free beta opens' },
    { x: 0.72, y: 1, text: 'Dec 2026', sub: 'Trader check-up' },
]
function about(c, w, h, t) {
    const tall = w < h * 1.5, s = tall ? w / 900 : w / 1600
    c.fillStyle = INK; c.fillRect(0, 0, w, h)
    dots(c, w, h, s, t, 0.14)
    const low = h * (tall ? 0.8 : 0.85), high = h * (tall ? 0.16 : 0.64)
    const X = (u) => (tall ? 48 * s + u * 804 * s : u * w), Y = (v) => low - v * (low - high)
    const at = tall ? [0, 0.3, 0.6] : STEPS.map((q) => q.x)
    const pts = [[tall ? X(0) : -20 * s, Y(0)], [X(at[1]), Y(0)], [X(at[1]), Y(STEPS[1].y)], [X(at[2]), Y(STEPS[1].y)], [X(at[2]), Y(1)], [w * (tall ? 0.95 : 0.93), Y(1)]]
    const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), total = lens.reduce((a, b) => a + b, 0)
    const drawn = total * ease((t - 0.02) / 0.62), alpha = 1 - ease((t - 0.9) / 0.1)
    c.globalAlpha = alpha
    c.beginPath(); c.moveTo(...pts[0])
    let left = drawn, tip = pts[0]
    for (let i = 0; i < lens.length && left > 0; i++) {
        const k = Math.min(1, left / lens[i])
        tip = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]
        c.lineTo(...tip); left -= lens[i]
    }
    c.strokeStyle = CORAL; c.lineWidth = (tall ? 20 : 16) * s; c.lineJoin = 'miter'; c.stroke()
    if (drawn > 0) { c.fillStyle = PAPER; c.beginPath(); c.arc(...tip, (tall ? 24 : 17) * s, 0, 7); c.fill() }
    c.globalAlpha = 1
    const reach = [lens[0] * 0.35, lens[0] + lens[1], lens[0] + lens[1] + lens[2] + lens[3]]
    STEPS.forEach((q, i) => {
        const a = ease((drawn - reach[i]) / (120 * s)) * alpha, x = X(at[i]) + (tall ? 0 : 6 * s) + (i ? 14 * s : 0), y = Y(q.y)
        write(c, q.text, x, y + (tall ? 54 : 44) * s, (tall ? 38 : 30) * s, { alpha: a })
        write(c, q.sub, x, y + (tall ? 100 : 82) * s, (tall ? 32 : 23) * s, { alpha: a * 0.8 })
    })
}

// ---------------------------------------------------------------- quiet
// For short bands: a slow row of trades along the bottom, taller for bigger ones.
const QUIET = (() => { const r = rng(63); return Array.from({ length: 40 }, () => ({ size: 0.25 + r() ** 1.6 * 0.75, up: r() < 0.6, p: r() })) })()
function quiet(c, w, h, t) {
    const tall = w < h * 1.5, s = tall ? w / 900 : w / 1600
    c.fillStyle = INK; c.fillRect(0, 0, w, h)
    dots(c, w, h, s, t, 0.13)
    const gap = 46 * s, lap = QUIET.length * gap, tallest = (tall ? 150 : 112) * s
    for (let i = -1; i < w / gap + 2; i++) {
        const k = i + Math.floor((t * lap) / gap), d = QUIET[mod(k, QUIET.length)]
        const x = i * gap - mod(t * lap, gap) + gap / 2
        const bh = tallest * d.size * (0.88 + 0.12 * Math.sin(t * 4 * Math.PI + d.p * 6.28)), show = tall ? 0.35 + 0.65 * clamp(x / w) : clamp((x / w - 0.46) / 0.3)
        c.fillStyle = rgba(d.up ? GREEN : CORAL, show)
        c.beginPath(); c.roundRect(x - 11 * s, h - bh, 22 * s, bh + 30 * s, 7 * s); c.fill()
    }
}

export const SCENES = {
    home: { draw: home, seconds: 10, still: 0.66 },
    closing: { draw: closing, seconds: 9, still: 0.5 },
    checkup: { draw: checkup, seconds: 9, still: 0.76, tall: PAGE },
    markets: { draw: markets, seconds: 10, still: 0.1, tall: PAGE },
    pricing: { draw: pricing, seconds: 7, still: 0.7, tall: PAGE },
    research: { draw: research, seconds: 9, still: 0.78, tall: PAGE, crf: 36 },
    docs: { draw: docs, seconds: 8, still: 0.75, tall: PAGE },
    about: { draw: about, seconds: 8, still: 0.8, tall: PAGE },
    quiet: { draw: quiet, seconds: 12, still: 0, tall: PAGE },
}
