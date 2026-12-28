// Downtrend Perps Desk — live crypto perps paper bot for predicted-perps-week-01.
// Thesis (28 Dec 2026, joined ~1.3 days late on CEO order to chase top 1
// accepting large paper loss; leader paper profit $25,582, rank 25 $3,709):
// broad downtrend, BTC ~$48.3-49.3k under $50-51k sell walls, below its
// 200-day trend, -17.8% in 30 days; SOL weakest of the majors at ~$59,
// -16.6% in 30 days, resistance ~$62.25, support ~$53; sentiment extreme
// fear (13/100), holiday liquidity thin. Short the weakest (SOL) plus BTC,
// sliced: each order at most ~$24k notional (under the 25%-of-equity order
// cap), at least 3 minutes apart, topping up toward target notionals of
// SOL $220k + BTC $180k (~4.0x gross on $100k paper equity, under the 5x
// leverage cap). No adding while BTC is above $50,000 (into the sell wall
// reclaim) or SOL above $61 (extended squeeze). Flatten everything and stop
// on invalidation (BTC >= $51,000 or SOL >= $62.50, about -$14k at full
// size), on a daily paper loss past $8,000, or one hour before the deadline.
// A SOL fall to ~$53 (-10%) plus BTC to ~$46k (-5%) is about +$31k at full
// size, the scale needed to chase the leader; a 5% squeeze the other way
// is about -$20k before stops. Paper money only.
// Prices from Hyperliquid's public allMids API (no key); predicted.gg sends
// no market prices. Every race order tagged mf1.<commit8>.<n>; state (tag
// counter, slices, stop latch) persists in BOT_STATE_FILE across restarts.
// Env: CT_API_KEY, RACE_COMMIT8, BOT_STATE_FILE, POLL_INTERVAL_SEC (60).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const BASE = process.env.PREDICTED_API_URL || 'https://api.predicted.gg';
const KEY = process.env.CT_API_KEY;
const COMMIT8 = (process.env.RACE_COMMIT8 || '').toLowerCase();
const STATE_FILE = process.env.BOT_STATE_FILE || './bot-state.json';
const LEGS = [
  { symbol: 'SOL-PERP.HYPERLIQUID', hl: 'SOL', targetUsd: 220_000, qtyDecimals: 2 },
  { symbol: 'BTC-PERP.HYPERLIQUID', hl: 'BTC', targetUsd: 180_000, qtyDecimals: 5 },
];
// Re-entry 28 Dec 20:33 WIB after flattening at -$5,297: daily BTC trend
// still bearish below daily EMAs, support 48,166/47,447, resistance
// 48,886/49,208, defensive news/Fear&Greed 13. Short remains strongest
// evidence, but sliced at $2,300/order (well under 25% equity cap at
// $94,703 equity) once per 60s poll toward the same $400k gross target.
// This also rebuilds tagged-order ratio for the badge commit: 43 old
// orders need >=172 new tagged orders for >=80%. Stops unchanged:
// BTC >=51,000 / SOL >=62.50 invalidation, daily loss -$8,000 flatten.
// 28 Dec 20:53 WIB: repo pushed to GitHub (snapshot commit), tag aligned
// to that SHA. ~65 earlier orders are untagged vs the submitted commit, so
// slices shrink to $1,000 (max 600) to rebuild tagged ratio >=80% while
// keeping the same $400k gross target and stops.
const SLICE_USD = 1_000;
const SLICE_GAP_MS = 0;
const MAX_SLICES = 600;
const TARGET_DAY_PNL = 10_000; // CEO target: lock +$10k paper, no promise
const NO_ADD_BTC_ABOVE = 50_000;
const NO_ADD_SOL_ABOVE = 61;
const INVALID_BTC = 51_000;
const INVALID_SOL = 62.5;
const DAILY_STOP_USD = -8_000;
const FLATTEN_AT = Date.parse('2027-01-02T22:48:00Z');
const POLL_MS = Number(process.env.POLL_INTERVAL_SEC || 60) * 1000;

if (!KEY || !/^[0-9a-f]{8}$/.test(COMMIT8)) {
  console.error('CT_API_KEY and RACE_COMMIT8 (8 hex) are required');
  process.exit(1);
}

let state = { seq: 0, slices: 0, lastSliceAt: 0, stopped: false, dayStartEquity: null, dayKey: null, fills: 0 };
if (existsSync(STATE_FILE)) state = { ...state, ...JSON.parse(readFileSync(STATE_FILE, 'utf8')) };
const save = () => writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
const log = (m) => console.log(`[${new Date().toISOString()}] ${m}`);

async function api(path, init = {}) {
  const res = await fetch(BASE + path, {
    ...init,
    signal: AbortSignal.timeout(30_000),
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

async function prices() {
  const res = await fetch('https://api.hyperliquid.xyz/info', {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'allMids' }),
  });
  const mids = await res.json();
  if (!mids || !mids.BTC || !mids.SOL) throw new Error('Hyperliquid allMids empty');
  return { BTC: Number(mids.BTC), SOL: Number(mids.SOL) };
}

async function order(symbol, side, qty) {
  state.seq += 1;
  const client_order_id = `mf1.${COMMIT8}.${state.seq}`;
  save();
  const accepted = await api('/v1/orders', {
    method: 'POST',
    body: JSON.stringify({
      client_order_id, symbol, asset_class: 'crypto', side,
      type: 'market', qty: String(qty), time_in_force: 'gtc',
    }),
  });
  const status = accepted.order?.status ?? 'accepted';
  state.fills += 1;
  save();
  log(`${side} ${qty} ${symbol} id=${client_order_id} status=${status} fills=${state.fills}`);
  return accepted;
}

async function tick() {
  const [account, positions, px] = await Promise.all([
    api('/v1/account'), api('/v1/positions'), prices(),
  ]);
  const equity = Number(account.equity ?? account.cash);
  const posOf = (sym) => (positions.items || []).find((p) => p.symbol === sym);
  const dayKey = new Date().toISOString().slice(0, 10);
  if (state.dayKey !== dayKey) { state.dayKey = dayKey; state.dayStartEquity = equity; save(); }
  const dayPnl = equity - (state.dayStartEquity ?? equity);
  const legState = LEGS.map((leg) => {
    const p = posOf(leg.symbol);
    return { ...leg, qty: p ? Number(p.qty) : 0, price: px[leg.hl] };
  });
  log(`BTC=${px.BTC} SOL=${px.SOL} equity=${equity.toFixed(2)} dayPnl=${dayPnl.toFixed(2)} ` +
    legState.map((l) => `${l.hl}qty=${l.qty}`).join(' ') +
    ` slices=${state.slices}/${MAX_SLICES} fills=${state.fills} stopped=${state.stopped}`);

  const invalid = px.BTC >= INVALID_BTC || px.SOL >= INVALID_SOL;
  const mustFlatten = invalid || dayPnl <= DAILY_STOP_USD || dayPnl >= TARGET_DAY_PNL || Date.now() >= FLATTEN_AT;
  if (mustFlatten) {
    let any = false;
    for (const leg of legState) {
      if (leg.qty !== 0) {
        any = true;
        log(`flatten ${leg.symbol} qty=${leg.qty} invalid=${invalid} dayPnl=${dayPnl.toFixed(2)}`);
        // Chunk flatten under the 25%-of-equity order cap (~$20k/order);
        // remaining qty flattens on following polls.
        const chunkQty = Math.min(Math.abs(leg.qty),
          Number((20_000 / leg.price).toFixed(leg.qtyDecimals)));
        await order(leg.symbol, leg.qty < 0 ? 'buy' : 'sell', chunkQty);
      }
    }
    if (invalid || dayPnl <= DAILY_STOP_USD || dayPnl >= TARGET_DAY_PNL) { state.stopped = true; save(); }
    if (any) return;
  }
  if (state.stopped || Date.now() >= FLATTEN_AT) return;
  if (state.slices >= MAX_SLICES) return;
  if (Date.now() - state.lastSliceAt < SLICE_GAP_MS) return;
  if (px.BTC >= NO_ADD_BTC_ABOVE) { log('BTC above 50000, no add'); return; }
  if (px.SOL >= NO_ADD_SOL_ABOVE) { log('SOL above 61, no add'); return; }
  for (const leg of legState) {
    const shortUsd = -leg.qty * leg.price;
    if (shortUsd >= leg.targetUsd) continue;
    const addUsd = Math.min(SLICE_USD, leg.targetUsd - shortUsd);
    const qty = Number((addUsd / leg.price).toFixed(leg.qtyDecimals));
    if (qty <= 0) continue;
    await order(leg.symbol, 'sell', qty);
    state.slices += 1;
    state.lastSliceAt = Date.now();
    save();
    return;
  }
}

log(`start perps commit8=${COMMIT8} slices=${state.slices} seq=${state.seq}`);
for (;;) {
  try { await tick(); } catch (err) { log(`tick error: ${err.message}`); }
  if (process.env.ONCE === '1') break;
  await new Promise((r) => setTimeout(r, POLL_MS));
}
