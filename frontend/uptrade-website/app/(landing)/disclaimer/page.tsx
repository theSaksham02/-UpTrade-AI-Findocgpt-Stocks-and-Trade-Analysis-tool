import type { Metadata } from 'next';
import { CONTACT, ENTITY, LegalSection, LegalPage } from '@/components/legal/legal-section';

export const metadata: Metadata = {
    title: 'Financial Disclaimer',
    description: 'UpTrade output is for research and education only. It is not investment advice.',
};

export default function DisclaimerPage() {
    return (
        <LegalPage title="Financial Disclaimer" updated="December 25, 2026">
            <div className="rounded-[24px] bg-coral p-6 text-ink md:p-8">
                <p className="text-xl font-semibold">Risk warning</p>
                <p className="mt-2">
                    Trading and investing in stocks, ETFs, options and cryptocurrencies involves substantial risk, and you
                    can lose more than you expect, including all of the money you put in. Crypto assets are especially
                    volatile and largely unregulated.
                </p>
            </div>

            <LegalSection title="Research and education only">
                <p>
                    Everything UpTrade shows &mdash; charts, indicators, ARIMA forecasts and their error bands, anomaly
                    markers and backtests &mdash; is for research and education. It is not investment, financial, tax or
                    legal advice, and not a recommendation to buy, sell or hold any security or crypto asset. {ENTITY} is
                    not a broker-dealer or a registered investment adviser, and nothing here takes your personal
                    circumstances into account. Consider speaking to a licensed professional before making decisions.
                </p>
            </LegalSection>

            <LegalSection title="How to read the forecast">
                <p>
                    The forecast is a statistical ARIMA model fitted to past prices. The error band shows the
                    model&rsquo;s own uncertainty under its assumptions; prices regularly move outside it. The model
                    knows nothing about news, earnings or events, and a forecast that looked right before can stop working
                    as markets change.
                </p>
            </LegalSection>

            <LegalSection title="The trader check-up">
                <p>
                    The check-up describes trades you already made. It does not recommend any security or tell you whether
                    to place a trade. Fees are estimates, some positions cannot be read from a trade file, and a pattern in
                    past trades does not prove what caused it or predict what comes next. Check your broker&rsquo;s contract
                    notes for exact figures, and do not use the report for tax filing.
                </p>
            </LegalSection>

            <LegalSection title="Backtests are hypothetical">
                <p>
                    Backtests apply a rule to roughly five years of historical prices. They are simulations: they ignore
                    or simplify fees, slippage, taxes and liquidity, and they are chosen with hindsight. Past performance,
                    real or simulated, does not predict future results.
                </p>
            </LegalSection>

            <LegalSection title="Data accuracy">
                <p>
                    Market data comes from third parties, including Yahoo Finance, and may be delayed, incomplete or
                    wrong. Don&rsquo;t rely on it for time-sensitive decisions; check prices with your broker or the
                    exchange.
                </p>
            </LegalSection>

            <LegalSection title="Your responsibility">
                <p>
                    You are solely responsible for your investment decisions and their outcomes. {ENTITY} accepts no
                    liability for losses arising from use of UpTrade. Questions: {CONTACT}.
                </p>
            </LegalSection>
        </LegalPage>
    );
}
