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
    await expect(page.getByText('Example report from made-up trades')).toBeVisible()
    await expect(page.getByText('You made $')).toBeVisible()
    await expect(page.getByRole('listitem').filter({ hasText: 'We show where our model loses' })).toContainText('Just holding it returned')
    await expect(page.getByRole('main')).not.toContainText('₹')
    await page.getByRole('main').getByRole('link', { name: 'Check my trades' }).first().click()
    await expect(page).toHaveURL(/\/checkup$/)
    expect(errors).toEqual([])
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
