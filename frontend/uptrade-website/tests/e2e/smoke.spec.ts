import { expect, test, type Page } from '@playwright/test'
import { mockApi } from './mock-api'

// Errors we expect outside Vercel: analytics/speed-insights scripts only exist on Vercel
const IGNORED = [/\/_vercel\//, /Failed to load resource: the server responded with a status of 404/]

function trackErrors(page: Page) {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
    page.on('console', (m) => {
        if (m.type() === 'error' && !IGNORED.some((re) => re.test(m.text()) || re.test(m.location().url))) errors.push(m.text())
    })
    return errors
}

test.beforeEach(async ({ page }) => {
    await mockApi(page)
})

test('home leads with the check-up and has no errors', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('costing you money')
    await expect(page.getByText('Example with made-up trades', { exact: true })).toBeVisible()
    await expect(page.getByRole('listitem').filter({ hasText: 'We show where our model loses' })).toContainText('Just holding it returned')
    await expect(page.getByRole('main')).not.toContainText('₹')
    await page.getByRole('main').getByRole('link', { name: 'Check my trades' }).first().click()
    await expect(page).toHaveURL(/\/checkup$/)
    expect(errors).toEqual([])
})

test('home: the trades story moves on as you scroll, and the header stays on screen', async ({ page }) => {
    await page.goto('/')
    const story = page.getByRole('region', { name: 'What one habit cost' })
    const example = story.getByRole('link', { name: 'See the full example' })
    await expect(story.getByRole('listitem').nth(1)).toContainText(/rushed.*−.*\$[\d,]+\.$/)
    await expect(example).toBeHidden()
    await story.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().bottom + window.scrollY - window.innerHeight))
    await expect(example).toBeVisible()
    await expect(page.getByRole('banner')).toBeInViewport()
    await example.click()
    await expect(page).toHaveURL(/\/checkup/)
    await expect(page.getByRole('main')).toContainText('$4,277')
})

const HEAD = 'symbol,isin,trade_date,exchange,segment,series,trade_type,auction,quantity,price,trade_id,order_id,order_execution_time'

test('check-up reads a trade file without sending it anywhere', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/checkup')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('cost you')
    await page.waitForLoadState('networkidle')
    const sent: string[] = []
    page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''}`))

    await page.getByLabel('Choose your trade file').setInputFiles({
        name: 'tradebook.csv', mimeType: 'text/csv',
        buffer: Buffer.from([HEAD, 'ZZSECRET,,2026-05-04,NSE,EQ,EQ,buy,false,100,1000,1,1,2026-05-04T10:00:00', 'ZZSECRET,,2026-05-04,NSE,EQ,EQ,sell,false,100,1010,2,2,2026-05-04T11:00:00'].join('\n')),
    })
    await expect(page.getByRole('heading', { level: 1 })).toContainText('You made ₹1,000')
    await expect(page.getByText('None found').first()).toBeVisible()
    await page.waitForTimeout(500)
    expect(sent.filter((r) => r.includes('ZZSECRET') || r.includes('tradebook'))).toEqual([])
    expect(errors).toEqual([])
})

const IBKR = [
    'Statement,Header,Field Name,Field Value', 'Statement,Data,Title,Activity Statement',
    'Trades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,C. Price,Proceeds,Comm/Fee,Basis,Realized P/L,MTM P/L,Code',
    'Trades,Data,Order,Stocks,USD,ZZSECRET,"2026-10-01, 10:00:00","1,000",50,50,-50000,-5,50005,0,0,O',
    'Trades,Data,Order,Stocks,USD,ZZSECRET,"2026-10-01, 11:00:00","-1,000",51,51,51000,-5,-50005,990,0,C',
].join('\n')
const upload = (page: Page, name: string, text: string) => page.getByLabel('Choose your trade file').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) })

test('check-up shows an Interactive Brokers file in the currency you pick, and remembers it', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/checkup')
    await page.waitForLoadState('networkidle')
    const sent: string[] = []
    page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''}`))
    await upload(page, 'statement.csv', IBKR)
    const title = page.getByRole('heading', { level: 1 }), picker = page.getByRole('banner').getByLabel('Currency')
    await expect(title).toHaveText('You made $1,000 on your trades and kept $990 after fees.')
    await expect(page.getByText('Fees are the ones listed in the file.')).toBeVisible()

    await picker.selectOption('AED')
    await expect(title).toHaveText('You made AED\u00a03,673 on your trades and kept AED\u00a03,636 after fees.')
    await expect(page.getByText('Converted from USD at 1 USD = 3.67 AED')).toBeVisible()
    expect(sent.length).toBeGreaterThan(0)
    expect(sent.filter((r) => /ZZSECRET|statement/.test(r))).toEqual([])

    await page.goto('/')
    await expect(picker).toHaveValue('AED')
    await expect(page.getByRole('region', { name: 'What one habit cost' }).getByRole('listitem').first()).toContainText('you kept AED')
    expect(errors).toEqual([])
})

test('check-up keeps the file’s currency when the exchange rate won’t load', async ({ page }) => {
    await page.route('**/api/market/quotes*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"quotes":{}}' }))
    await page.goto('/checkup')
    await upload(page, 'statement.csv', IBKR)
    await page.getByRole('banner').getByLabel('Currency').selectOption('INR')
    await expect(page.getByRole('status')).toContainText('amounts are still in USD')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('You made $1,000')
})

test('check-up asks when the file has no currency or fees', async ({ page }) => {
    await page.goto('/checkup')
    await upload(page, 'plain.csv', 'date,side,symbol,quantity,price\n03/04/2026,buy,ACME,100,50\n03/05/2026,sell,ACME,100,51')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Two things the file doesn’t say')
    const done = page.getByRole('button', { name: 'See my report' })
    await expect(done).toBeDisabled()
    await page.getByRole('main').getByText('AED', { exact: true }).click()
    await page.getByLabel('What do you pay per order, in AED?').fill('2.5')
    await done.click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You made AED\u00a0100 on your trades and kept AED\u00a095 after fees.')
    await expect(page.getByText('We read them day first')).toBeVisible()
})

test('check-up demo reports the planted habit and checks a next trade', async ({ page }) => {
    await page.goto('/checkup?demo=1')
    await expect(page.getByText('Made-up trades, for demonstration')).toBeInViewport()
    await expect(page.locator('li', { hasText: 'Trading again right after a loss' }).first()).toContainText('Unlikely to be luck')
    await page.getByLabel('Minutes since a loss today').fill('5')
    await expect(page.getByRole('region', { name: 'Before your next trade' })).toContainText('Trading again right after a loss.')
})

test('check-up explains a file it cannot read', async ({ page }) => {
    await page.goto('/checkup')
    await page.getByLabel('Choose your trade file').setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('name,email\na,b') })
    await expect(page.getByRole('main').getByRole('alert')).toContainText('doesn’t look like a trade file')
})

test('markets shows the heatmap and movers', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/markets')
    await expect(page.getByRole('heading', { name: 'Large-cap heatmap' })).toBeVisible()
    await expect(page.getByText('Top gainers')).toBeVisible()
    await expect(page.getByRole('link', { name: /NVDA/ }).first()).toBeVisible()
    expect(errors).toEqual([])
})

test('terminal draws a chart and opens symbol search', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/app')
    await expect(page.locator('canvas').first()).toBeVisible()
    await expect(page.getByText('UPTRADE SCORE', { exact: false })).toBeVisible()
    await page.keyboard.press('ControlOrMeta+k')
    const dialog = page.getByRole('dialog', { name: 'Symbol Search' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('textbox').fill('tesla')
    await expect(dialog.getByText('Tesla, Inc.')).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page).toHaveTitle(/TSLA/)
    expect(errors).toEqual([])
})

test('terminal: the big price follows the chart, the arrow keys and the panels', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/app')
    const slab = page.getByRole('region', { name: 'AAPL price' })
    await expect(slab).toContainText('today', { ignoreCase: true })
    const live = await slab.locator('.sr-only').first().innerText()
    // The logo's "up" only sits down while the stock is down
    const falling = (await slab.innerText()).includes('▼')
    await expect(page.locator('.ut-logo-up[data-low]')).toHaveCount(falling ? 1 : 0)

    const chart = (await page.locator('main canvas').first().boundingBox())!
    await expect(async () => {
        await page.mouse.move(chart.x + 160 + Math.random() * 40, chart.y + 160)
        expect(await slab.locator('.sr-only').first().innerText()).not.toBe(live)
    }).toPass()
    await page.mouse.move(5, 5)
    await expect(slab.locator('.sr-only').first()).toHaveText(live)

    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('region', { name: 'MSFT price' })).toBeVisible()
    await page.getByRole('tab', { name: 'News' }).click()
    await expect(page.getByText('MSFT faces probe')).toBeVisible()
    await page.getByRole('tab', { name: 'Backtest' }).click()
    await expect(page.getByText('Would it have worked?')).toBeVisible()

    await page.getByRole('button', { name: 'Edit' }).click()
    await page.getByRole('button', { name: 'Remove TSLA' }).click()
    await expect(page.getByRole('button', { name: 'Remove TSLA' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Focus' }).click()
    await expect(page.getByRole('tab', { name: 'News' }).filter({ visible: true })).toHaveCount(0)
    expect(errors).toEqual([])
})

test.describe('on a phone', () => {
    test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

    test('terminal: swipe for the next stock, draw with a finger, and move between the tabs', async ({ page }) => {
        const errors = trackErrors(page)
        await page.goto('/app')
        const slab = (await page.getByRole('region', { name: 'AAPL price' }).boundingBox())!
        const cdp = await page.context().newCDPSession(page)
        const y = slab.y + slab.height / 2
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y }] })
        for (const x of [260, 200, 140, 90]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await expect(page.getByRole('region', { name: 'MSFT price' })).toBeVisible()

        await page.getByRole('button', { name: 'Tools' }).click()
        await page.getByRole('dialog', { name: 'Chart tools' }).getByRole('button', { name: 'Trend line' }).click()
        const chart = (await page.locator('main canvas').first().boundingBox())!
        await page.touchscreen.tap(chart.x + 60, chart.y + 120)
        await expect(page.getByText('Now pick the second point')).toBeVisible()
        await page.touchscreen.tap(chart.x + 180, chart.y + 90)
        await expect(page.getByText('Now pick the second point')).toHaveCount(0)

        await page.getByRole('tab', { name: 'Score' }).tap()
        await expect(page.getByText('UpTrade score')).toBeVisible()
        await page.getByRole('tab', { name: 'List' }).tap()
        await page.getByRole('button', { name: /^TSLA/ }).tap()
        await expect(page.getByRole('region', { name: 'TSLA price' })).toBeVisible()
        await expect(page.getByRole('tab', { name: 'Chart' })).toHaveAttribute('aria-selected', 'true')
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
        expect(errors).toEqual([])
    })
})

test('dashboard lists the watchlist with scores', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: 'Watchlist', exact: true })).toBeVisible()
    await expect(page.locator('table', { hasText: '30-day' }).locator('tbody tr').first()).toContainText('AAPL')
    await expect(page.getByText('Equal-weight basket')).toBeVisible()
    expect(errors).toEqual([])
})

test('research lists the peer-reviewed venues', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/research')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Peer-reviewed first.')
    for (const v of ['Higher Education Finance Research Conference', 'P2P Financial Systems International Workshop (P2PFISY 2026)', 'IRMC 2026', '2026 RegTech Forum']) {
        await expect(page.getByRole('heading', { name: v })).toBeVisible()
    }
    expect(errors).toEqual([])
})

test('hero video plays silently, pauses, and stays still for reduced motion', async ({ page }) => {
    await page.goto('/')
    const video = page.locator('video').first()
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.2)
    expect(await video.evaluate((v: HTMLVideoElement) => v.muted && v.loop)).toBe(true)
    await page.getByRole('button', { name: 'Pause video' }).first().click()
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    await expect(page.getByRole('button', { name: 'Play video' }).first()).toBeVisible()
    await page.waitForTimeout(500)
    expect(await video.evaluate((v: HTMLVideoElement) => v.paused && !v.src)).toBe(true)
    await page.getByRole('button', { name: 'Play video' }).first().click()
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0)
})

test('the full-screen menu opens, closes and reaches the business contact form', async ({ page }) => {
    await page.goto('/')
    const menu = page.getByRole('dialog', { name: 'Menu' })
    await page.getByRole('button', { name: 'Menu' }).click()
    await expect(menu).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await page.getByRole('button', { name: 'Menu' }).click()
    await menu.getByRole('link', { name: 'For brokers & researchers' }).click()
    await expect(page).toHaveURL(/\/contact\?topic=business/)
    await expect(menu).toBeHidden()
    await expect(page.getByLabel('Topic')).toHaveValue('business')
})

test('every page has its own video, and the terminal has none', async ({ page }) => {
    for (const [path, name] of [['/checkup', 'checkup'], ['/markets', 'markets'], ['/pricing', 'pricing'], ['/research', 'research'], ['/docs', 'docs'], ['/about', 'about'], ['/dashboard', 'quiet'], ['/contact', 'quiet'], ['/login', 'quiet'], ['/privacy', 'quiet']]) {
        const still = page.waitForResponse((r) => r.url().endsWith(`/video/${name}-wide.webp`))
        await page.goto(path)
        expect((await still).ok()).toBe(true)
        await expect.poll(() => page.locator('video').first().evaluate((v: HTMLVideoElement) => v.src)).toContain(`/video/${name}-wide.mp4`)
    }
    await page.goto('/app')
    await expect(page.locator('canvas').first()).toBeVisible()
    await expect(page.locator('video')).toHaveCount(0)
})

test('sign-up page renders the form', async ({ page }) => {
    await page.goto('/signup')
    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
    await expect(page.getByLabel('Email')).toBeVisible()
})

test('removed pages redirect to real ones', async ({ page }) => {
    for (const [from, to] of [['/features', '/'], ['/careers', '/about'], ['/tradex', '/app/tradex'], ['/support', '/contact'], ['/legal', '/terms']]) {
        await page.goto(from)
        expect(new URL(page.url()).pathname).toBe(to)
    }
})

test('unknown pages get the styled 404', async ({ page }) => {
    const res = await page.goto('/this-page-does-not-exist')
    expect(res?.status()).toBe(404)
    await expect(page.getByRole('link', { name: /terminal/i }).first()).toBeVisible()
})
