// Made-up trades for the demo, in a plain broker-style CSV so the demo runs the real code.
// The after-a-loss habit is planted on purpose. The symbols are not real companies.

function rng(seed: number) {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        return seed / 4294967296
    }
}

const pad = (n: number) => String(n).padStart(2, '0')
const OPEN = 9 * 60 + 30, LAST_ENTRY = 15 * 60 + 15

export function sampleCsv(): string {
    const r = rng(20260705)
    const rows = ['symbol,trade_date,trade_type,quantity,price,currency,commission,trade_id,order_id,order_execution_time']
    let id = 1000
    const day = new Date(Date.UTC(2026, 6, 1))

    for (let d = 0; d < 60; d++, day.setUTCDate(day.getUTCDate() + 1)) {
        if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue
        const date = day.toISOString().slice(0, 10)
        let clock = OPEN + 5 + Math.floor(r() * 40)
        const planned = 2 + Math.floor(r() * 3)
        let lost = false, extra = 0

        for (let k = 0; k < planned + extra && clock < LAST_ENTRY; k++) {
            const revenge: boolean = lost && r() < 0.6
            clock += revenge ? 3 + Math.floor(r() * 12) : 45 + Math.floor(r() * 50)
            if (clock > LAST_ENTRY) break
            const entry = 60 + r() * 50
            const wins: boolean = r() < (revenge ? 0.27 : 0.58)
            const move = wins ? 0.007 + r() * 0.016 : -(0.006 + r() * 0.013)
            const exit = entry * (1 + move)
            const qty = 100 * (revenge && r() < 0.55 ? 3 : 1)
            const mins = wins ? 6 + Math.floor(r() * 18) : 14 + Math.floor(r() * 34)
            const symbol = `DEMO${'ABCDEF'[Math.floor(r() * 6)]}`
            const at = (m: number) => `${date}T${pad(Math.floor(m / 60))}:${pad(m % 60)}:${pad(Math.floor(r() * 60))}`
            const row = (side: string, price: number, m: number) => {
                id++
                rows.push(`${symbol},${date},${side},${qty},${price.toFixed(2)},USD,${(qty * 0.01).toFixed(2)},T${id},O${id},${at(m)}`)
            }
            row('buy', entry, clock)
            clock += mins
            row('sell', exit, clock)
            lost = !wins
            if (lost && extra < 3) extra++
        }
    }
    return rows.join('\n')
}
