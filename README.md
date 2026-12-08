# SignalDesk

Breakout setups for 12 crypto pairs, 20 forex pairs and 19 stock indices, shown only
where the rule made money after costs in two separate test periods. No login, no API
keys, no environment variables. Next.js 16, React 19, TypeScript, Tailwind v4.

**Not financial advice.** Past results do not predict future ones, and you can lose money.

## The rule

One rule with textbook settings, in [`src/lib/strategy.ts`](src/lib/strategy.ts):

- **Enter** when a candle closes above the high of the previous 20, with price above its
  200-period average. Fill at the next open. Shorts are the mirror image.
- **Exit** on a stop three ATRs away that trails the best close. No profit target.

Signals use closed candles only, so they never repaint.

## What passed

`npm run validate` replays that same code over long history, takes off costs, splits each
series 60/40 by time and writes `src/lib/evidence.json`. A combination passes with an
average of at least 0.10× the amount risked in **both** parts, 100+ trades in each and two
years of data. As of 8 December 2026, 3 of 30 passed:

| Combination | Later part, 1% risk per trade | Worst drop | Just holding |
| --- | --- | --- | --- |
| Crypto, 4h, long | +22% since Feb 2025 | −41% | −58% |
| Crypto, daily, long | +26% since Jun 2024 | −12% | −1% |
| Indices, daily, long | +34% since Dec 2022 | −6% | +63% |

Forex failed on every timeframe. Everything else is marked "No trade" in the app. The
limits of these tests (surviving coins, correlated trades, no overnight financing,
drawdown on closed trades only) are listed on the Tests page.

"Strong buy" marks a breakout where both parts averaged at least 0.30×; today that is crypto
daily. It grades the market and timeframe, not the single chart: four chart-level strength
measures were tried and none held up in both parts. "Sell" means close a held position.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Strategy, sizing and journal tests (Node 22.18+) |
| `npm run validate` | Re-test the rule and rewrite the evidence file. Delete `.data/` first for fresh candles |
| `npm run lint` | ESLint |

## API

- `GET /api/now`: status of every chart where the rule passed, across timeframes
- `GET /api/signals?interval=1d`: status of every instrument
- `GET /api/analysis?symbol=BTCUSDT&interval=1d`: candles, status and trade history for one
- `GET /api/rate?from=USD&to=ZAR`: exchange rate for position sizing

Intervals: `15m`, `30m`, `1h`, `4h`, `1d`. Data comes from Binance (crypto) and Yahoo
Finance (forex, indices). Account settings and the practice journal stay in the browser.

## License

[MIT](./LICENSE)
