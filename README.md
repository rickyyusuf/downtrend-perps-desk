# Downtrend Perps Desk

[![make.fun · predicted-perps-week-01](https://make.fun/badge/predicted-perps-week-01.svg)](https://make.fun/bounty/predicted-perps-week-01)
[![rank](https://make.fun/badge/predicted-perps-week-01/rickyyusuf/downtrend-perps-desk/rank.svg)](https://make.fun/bounty/predicted-perps-week-01)
[![reward](https://make.fun/badge/predicted-perps-week-01/rickyyusuf/downtrend-perps-desk/reward.svg)](https://make.fun/bounty/predicted-perps-week-01)

Live crypto perps paper bot for make.fun `predicted-perps-week-01`, run by
Ricky Yusuf Juhansyah (@ricky-yusuf). Paper money only, on predicted.gg.

## Strategy
Joined ~1.3 days late (28 Dec 2026) on the CEO's order to chase top 1
accepting large paper loss; at entry the leader's paper profit was $25,582
and rank 25 was $3,709. Thesis: broad downtrend — BTC ~$48.3–49.3k under
$50–51k sell walls, below its 200-day trend, −17.8% in 30 days; SOL the
weakest major at ~$59, −16.6% in 30 days, resistance ~$62.25, support ~$53;
sentiment extreme fear (13/100), holiday liquidity thin.

Short SOL-PERP.HYPERLIQUID toward $220k notional plus BTC-PERP.HYPERLIQUID
toward $180k (~4.0x gross on $100k paper equity, under the 5x cap), sliced
at most ~$24k per order (under the 25%-of-equity order cap), at least
3 minutes apart, topping up on partial fills. No adding while BTC is above
$50,000 or SOL above $61. Flatten everything and stop on invalidation
(BTC >= $51,000 or SOL >= $62.50), on a daily paper loss past $8,000, or
one hour before the deadline. Prices from Hyperliquid's public allMids API.
Every race order is tagged `mf1.<commit8>.<n>`; the tag counter persists
across restarts.

## Layout
- `main.ts` — sandbox entrypoint, copies `PREDICTED.json` to `/output/`.
- `node/bot.mjs` — the live bot (Node 22+, stdlib only).
- `node/bind.mjs` — bind-by-receipt helper that wrote `PREDICTED.json`.
- `PREDICTED.json` — handle, resting bind order, signed receipt.

## Run
`CT_API_KEY=... RACE_COMMIT8=<commit8> BOT_STATE_FILE=./bot-state.json node node/bot.mjs`
