import Link from 'next/link'
import { LINK, PageHero, WIDE, YELLOW } from '@/components/site/page-hero'

export const metadata = { title: 'How it works', description: 'What the UpTrade terminal shows and exactly how each number is calculated: the forecast, the score, odd days and backtests.' }

const SECTIONS = [
    { id: 'terminal', title: 'Using the terminal' },
    { id: 'shortcuts', title: 'Keyboard shortcuts' },
    { id: 'model', title: 'How the model works' },
    { id: 'score', title: 'The UpTrade score' },
    { id: 'anomalies', title: 'Odd days' },
    { id: 'backtests', title: 'Backtests' },
    { id: 'data', title: 'Data sources' },
    { id: 'account', title: 'Accounts & watchlist' },
]

const SHORTCUTS: [string, string][] = [
    ['⌘K / Ctrl+K', 'Symbol search'],
    ['Start typing a letter', 'Opens search with that letter'],
    ['↑ and ↓', 'Next or previous stock in your watchlist'],
    ['Alt+T', 'Trend line'],
    ['Alt+H', 'Price level'],
    ['Esc', 'Cancel the current tool'],
]

function H2({ id, children }: { id: string; children: React.ReactNode }) {
    return <h2 id={id} className="scroll-mt-28 font-display text-[34px] leading-[1.06] md:text-[44px]">{children}</h2>
}
const P = ({ children }: { children: React.ReactNode }) => <p className="mt-5 text-[17px] leading-8 text-paper/80">{children}</p>
const Code = ({ children }: { children: React.ReactNode }) => <code className="rounded-md bg-paper/15 px-1.5 font-sans py-0.5 text-[0.94em] text-paper">{children}</code>

export default function DocsPage() {
    return (
        <div className="bg-ink text-paper">
            <PageHero video="docs" size="half" title="How UpTrade works">
                <p className="mt-6 max-w-lg text-lg leading-8 text-paper/85 md:text-xl">Everything the terminal shows, and exactly how each number is calculated. If something here doesn’t match what you see, <Link href="/contact" className={LINK}>tell us</Link>.</p>
                <Link href="/app" className={`mt-8 ${YELLOW}`}>Open the terminal</Link>
            </PageHero>

            <div className={`${WIDE} grid gap-14 pb-28 pt-16 md:grid-cols-[230px_1fr] md:pt-24 lg:gap-24`}>
                <nav className="md:sticky md:top-28 md:h-fit" aria-label="On this page">
                    <ul className="space-y-1 text-[17px]">
                        {SECTIONS.map((s) => <li key={s.id}><a href={`#${s.id}`} className="block py-1.5 text-paper/75 hover:text-yellow">{s.title}</a></li>)}
                    </ul>
                </nav>

                <article className="max-w-[720px] space-y-20">
                    <section>
                        <H2 id="terminal">Using the terminal</H2>
                        <P>Open <Link href="/app" className={LINK}>the terminal</Link> and search for any stock, ETF, index or crypto pair. The big block at the top is the live price: green when it’s up today, coral when it’s down. Move along the chart and the block shows the price on that day instead. On a phone, hold your finger on the chart and slide.</P>
                        <P>Under the chart you choose the time per bar (5m to 1M), the chart type (candles, hollow, Heikin Ashi, bars, line, area) and the indicators: volume, SMA 20/50/200, EMA 20, Bollinger Bands, and RSI and MACD in their own panes. <strong className="font-semibold text-paper">Draw</strong> adds trend lines and price levels.</P>
                        <P>Beside the chart are your watchlist and three tabs: <strong className="font-semibold text-paper">Score</strong> (score, forecast, signals, odd days), <strong className="font-semibold text-paper">News</strong> (headline sentiment) and <strong className="font-semibold text-paper">Backtest</strong>. The 1, 2 and 4 buttons set how many charts you see; click a chart to make it active. <strong className="font-semibold text-paper">Focus</strong> hides everything but the chart.</P>
                        <P>On a phone the same views are along the bottom, and <strong className="font-semibold text-paper">Tools</strong> holds the chart settings. Swipe the price block left or right to move through your watchlist.</P>
                        <P>The forecast and the odd-day markers are calculated on daily bars, so they appear on the 1D interval. Your layout, indicators and watchlist are saved in your browser.</P>
                    </section>

                    <section>
                        <H2 id="shortcuts">Keyboard shortcuts</H2>
                        <table className="mt-6 w-full text-[17px]">
                            <tbody>
                                {SHORTCUTS.map(([k, v]) => (
                                    <tr key={k} className="border-t border-paper/20"><td className="py-3.5 pr-6 font-semibold">{k}</td><td className="py-3.5 text-paper/80">{v}</td></tr>
                                ))}
                            </tbody>
                        </table>
                    </section>

                    <section>
                        <H2 id="model">How the model works</H2>
                        <P>The forecast is an <Code>ARIMA(5,1,0)</Code> model: it looks at the last five daily price changes to predict the next one, and repeats that 30 times. It’s fitted on up to the last 756 daily closes (about three years) for each symbol, every time you open it.</P>
                        <P>The dashed line is the forecast. The dotted lines are a 95% band: the range the model expects the price to stay within, given how noisy its own past errors were. On most liquid stocks and indices the forecast is close to flat and the band is wide. That’s an honest result, because short-horizon price changes are hard to predict. Treat the band as the main information, not the line.</P>
                        <P>The 30-day signal uses fixed thresholds on the forecast’s projected change: above +5% is <strong className="font-semibold text-paper">Strong Buy</strong>, above +1.5% <strong className="font-semibold text-paper">Buy</strong>, below −5% <strong className="font-semibold text-paper">Strong Sell</strong>, below −1.5% <strong className="font-semibold text-paper">Sell</strong>, otherwise <strong className="font-semibold text-paper">Hold</strong>.</P>
                    </section>

                    <section>
                        <H2 id="score">The UpTrade score</H2>
                        <P>A 0–100 composite of four factors, each also shown on its own:</P>
                        <ul className="mt-5 space-y-3 text-[17px] leading-8 text-paper/80">
                            <li><strong className="font-semibold text-paper">Technical (35%)</strong>: five checks worth 20 points each: price above the 50-day average, above the 200-day average, 50-day above 200-day, MACD histogram positive, RSI between 40 and 70 (half credit outside that range).</li>
                            <li><strong className="font-semibold text-paper">Momentum (30%)</strong>: a blend of 1-, 3- and 6-month returns, weighted 20/30/50.</li>
                            <li><strong className="font-semibold text-paper">Risk (15%)</strong>: lower one-year volatility scores higher.</li>
                            <li><strong className="font-semibold text-paper">Forecast (20%)</strong>: the ARIMA projected change, scaled.</li>
                        </ul>
                        <P>A score of 65 or more is labelled <strong className="font-semibold text-paper">Bullish</strong>, 35 or less <strong className="font-semibold text-paper">Bearish</strong>, and anything between <strong className="font-semibold text-paper">Neutral</strong>.</P>
                    </section>

                    <section>
                        <H2 id="anomalies">Odd days</H2>
                        <P>On daily charts, an arrow marks a day whose price move was more than three standard deviations away from the previous 30 days. A dot marks a day whose volume was more than 2.5 standard deviations above its 30-day average. They point you at days worth reading about; they aren’t signals.</P>
                    </section>

                    <section>
                        <H2 id="backtests">Backtests</H2>
                        <P>The strategy tester runs on up to five years of daily data. Each strategy is either fully invested or in cash. A decision made at a day’s close is filled at the next day’s price, so no strategy sees the future, and every trade pays a fee (10 basis points by default).</P>
                        <ul className="mt-5 space-y-3 text-[17px] leading-8 text-paper/80">
                            <li><strong className="font-semibold text-paper">UpTrade ARIMA</strong>: refits the model every 21 days on the previous 500 days; invested when its 5-day forecast is up.</li>
                            <li><strong className="font-semibold text-paper">SMA 50/200</strong>: invested while the 50-day average is above the 200-day.</li>
                            <li><strong className="font-semibold text-paper">MACD crossover</strong>: invested while MACD is above its signal line.</li>
                            <li><strong className="font-semibold text-paper">RSI 30/70</strong>: buys when RSI drops below 30, sells when it rises above 70.</li>
                        </ul>
                        <P>Results are compared with simply buying and holding. Past results don’t predict future ones.</P>
                    </section>

                    <section>
                        <H2 id="data">Data sources</H2>
                        <P>Prices, history, symbol search and headlines come from Yahoo Finance. Quotes can be delayed, by 15 minutes or more on some exchanges, and occasionally a symbol has missing bars or no volume. Headline sentiment uses a finance-specific word list (or the FinBERT model when it’s enabled).</P>
                    </section>

                    <section>
                        <H2 id="account">Accounts & watchlist</H2>
                        <P>You don’t need an account to use anything. If you <Link href="/signup?next=/dashboard" className={LINK}>create one</Link>, we store your email and your watchlist symbols so the list follows you between devices; your <Link href="/dashboard" className={LINK}>dashboard</Link> and the terminal share it. To delete your account and data, use the <Link href="/contact" className={LINK}>contact form</Link>.</P>
                        <p className="mt-8 text-[15px] text-paper/70">UpTrade is a research tool. Nothing on this site is investment advice.</p>
                    </section>
                </article>
            </div>
        </div>
    )
}
