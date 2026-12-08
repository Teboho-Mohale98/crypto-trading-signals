/*
 * Re-tests the live strategy code on long history and writes src/lib/evidence.json,
 * which decides where the app is allowed to show a trade.
 *
 *   npm run validate              fetch fresh candles into .data/ and test
 *   npm run validate -- <folder>  reuse candles saved earlier
 *
 * Every series is split by time, 60/40. A side passes only if, over every instrument
 * in its market, it made a clear profit after costs in both parts, with enough trades
 * and at least two years of history. No instrument is picked and no setting is tuned.
 */
import fs from "node:fs";
import path from "node:path";

import { aggregate, closedOnly, foldLiveTick, INTERVAL_MS } from "@/lib/candles";
import { roundTripCostPercent } from "@/lib/costs";
import { computeInputs, replay, summarize } from "@/lib/strategy";
import { INSTRUMENTS } from "@/lib/symbols";
import type { Candle, EvidenceCell, Interval, Market, Side, SideEvidence, SymbolConfig, Trade } from "@/lib/types";

const MIN_TRADES = 100;
// Margin over break-even, because a real broker may cost more than assumed.
const MIN_EXPECTANCY = 0.1;
const MIN_HISTORY_MS = 2 * 365 * 86_400_000;
const dir = process.argv[2] ?? ".data";
fs.mkdirSync(dir, { recursive: true });

const fileOf = (symbol: string, interval: Interval) =>
  path.join(dir, `${symbol.replace(/[^A-Za-z0-9]/g, "_")}__${interval}.json`);

const BINANCE_BARS: Partial<Record<Interval, number>> = { "15m": 12000, "1h": 18000, "4h": 10000, "1d": 4000 };
const YAHOO_RANGE: Partial<Record<Interval, string>> = { "15m": "60d", "1h": "730d", "1d": "10y" };

async function download(cfg: SymbolConfig, interval: Interval): Promise<Candle[]> {
  if (cfg.market === "crypto") {
    let all: Candle[] = [];
    let end = "";
    while (all.length < BINANCE_BARS[interval]!) {
      const res = await fetch(
        `https://data-api.binance.vision/api/v3/klines?symbol=${cfg.symbol}&interval=${interval}&limit=1000${end}`,
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = (await res.json()) as (string | number)[][];
      if (rows.length === 0) break;
      all = rows
        .map((k) => ({ t: Number(k[0]), o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] }))
        .concat(all);
      end = `&endTime=${Number(rows[0][0]) - 1}`;
      if (rows.length < 1000) break;
    }
    return all;
  }
  const res = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cfg.symbol)}?interval=${interval}&range=${YAHOO_RANGE[interval]}`,
    { headers: { "User-Agent": "Mozilla/5.0" } },
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const result = (await res.json()).chart.result[0];
  const q = result.indicators.quote[0];
  return (result.timestamp as number[])
    .map((t, i) => ({ t: t * 1000, o: q.open[i], h: q.high[i], l: q.low[i], c: q.close[i], v: q.volume[i] ?? 0 }))
    .filter((c) => c.o !== null && c.h !== null && c.l !== null && c.c !== null);
}

async function raw(cfg: SymbolConfig, interval: Interval): Promise<Candle[]> {
  const file = fileOf(cfg.symbol, interval);
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, JSON.stringify({ s: cfg.symbol, i: interval, d: await download(cfg, interval) }));
  }
  return JSON.parse(fs.readFileSync(file, "utf8")).d;
}

async function load(cfg: SymbolConfig, interval: Interval): Promise<Candle[]> {
  const source: Interval =
    interval === "30m" ? "15m" : interval === "4h" && cfg.market !== "crypto" ? "1h" : interval;
  let candles = foldLiveTick(await raw(cfg, source), INTERVAL_MS[source]);
  if (source !== interval) candles = aggregate(candles, INTERVAL_MS[interval]);
  return closedOnly(candles, interval, cfg.market, Math.min(Date.now(), candles[candles.length - 1].t + 1));
}

const round = (n: number, d = 3) => Number(n.toFixed(d));
const brief = (trades: Trade[]) => {
  const s = summarize(trades);
  return { trades: s.trades, winRate: round(s.winRate, 1), expectancy: round(s.expectancy) };
};

/** Risk 1% of equity per trade, at most 5 open at once, over a list of trades. */
function portfolio(trades: Trade[]) {
  const queue = [...trades].sort((a, b) => a.entryTime - b.entryTime);
  let equity = 1;
  let peak = 1;
  let drawdown = 0;
  let taken = 0;
  let open: { exitTime: number; pnl: number }[] = [];
  const settle = (until: number) => {
    for (const o of open.filter((x) => x.exitTime <= until).sort((a, b) => a.exitTime - b.exitTime)) {
      equity += o.pnl;
      peak = Math.max(peak, equity);
      drawdown = Math.max(drawdown, 1 - equity / peak);
    }
    open = open.filter((x) => x.exitTime > until);
  };
  for (const t of queue) {
    settle(t.entryTime);
    if (open.length >= 5) continue;
    taken++;
    open.push({ exitTime: t.exitTime, pnl: equity * 0.01 * t.multiple });
  }
  settle(Infinity);
  return { trades: taken, returnPercent: round((equity - 1) * 100, 1), drawdownPercent: round(drawdown * 100, 1) };
}

const evidence: Record<string, EvidenceCell> = {};

for (const market of ["crypto", "index", "forex"] as Market[]) {
  for (const interval of ["15m", "30m", "1h", "4h", "1d"] as Interval[]) {
    const found: Record<Side, { earlier: Trade[]; later: Trade[] }> = {
      long: { earlier: [], later: [] },
      short: { earlier: [], later: [] },
    };
    let from = Infinity;
    let split = 0;
    let to = 0;
    const holds: number[] = [];
    for (const cfg of INSTRUMENTS.filter((s) => s.market === market)) {
      let candles: Candle[];
      try {
        candles = await load(cfg, interval);
      } catch (err) {
        console.warn(`skipped ${cfg.symbol} ${interval}: ${err}`);
        continue;
      }
      if (candles.length < 400) continue;
      const x = computeInputs(candles);
      const cut = Math.floor(candles.length * 0.6);
      from = Math.min(from, candles[0].t);
      split = Math.max(split, candles[cut].t);
      to = Math.max(to, candles[candles.length - 1].t);
      holds.push((candles[candles.length - 1].c / candles[cut].o - 1) * 100);
      for (const side of ["long", "short"] as Side[]) {
        const cost = roundTripCostPercent(cfg);
        found[side].earlier.push(...replay(candles, x, [side], cost, 0, cut).trades);
        found[side].later.push(...replay(candles, x, [side], cost, cut).trades);
      }
    }
    const grade = (side: Side): SideEvidence => {
      const earlier = brief(found[side].earlier);
      const later = brief(found[side].later);
      const ok = (p: typeof earlier) => p.trades >= MIN_TRADES && p.expectancy >= MIN_EXPECTANCY;
      return {
        earlier,
        later,
        passed: ok(earlier) && ok(later) && to - from >= MIN_HISTORY_MS,
        portfolio: portfolio(found[side].later),
      };
    };
    const holdPercent = round(holds.reduce((a, b) => a + b, 0) / holds.length, 1);
    const cell = { from, split, to, holdPercent, long: grade("long"), short: grade("short") };
    evidence[`${market}|${interval}`] = cell;
    for (const side of ["long", "short"] as Side[]) {
      const e = cell[side];
      console.log(
        `${market.padEnd(6)} ${interval.padEnd(3)} ${side.padEnd(5)}`,
        `earlier ${e.earlier.expectancy.toFixed(3)} (${e.earlier.trades})`.padEnd(24),
        `later ${e.later.expectancy.toFixed(3)} (${e.later.trades}, ${e.later.winRate}% won)`.padEnd(34),
        e.passed
          ? `PASS  since ${new Date(split).toISOString().slice(0, 10)} at 1% risk: ${e.portfolio.returnPercent}%, worst drop ${e.portfolio.drawdownPercent}%, buy and hold ${holdPercent}%`
          : "fail",
      );
    }
  }
}

fs.writeFileSync(new URL("../src/lib/evidence.json", import.meta.url), `${JSON.stringify(evidence, null, 2)}\n`);
