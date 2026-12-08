import { closedOnly } from "@/lib/candles";
import { roundTripCostPercent } from "@/lib/costs";
import { testedSides } from "@/lib/evidence";
import { rsi } from "@/lib/indicators";
import { sourceOf } from "@/lib/markets";
import { computeInputs, currentStatus, replay, summarize, WARMUP } from "@/lib/strategy";
import type { Candle, Interval, MarketStats, Side, SymbolAnalysis, SymbolConfig, SymbolSummary } from "@/lib/types";

const CHART_CANDLES = 300;
const SPARK_POINTS = 40;
const DAY_MS = 86_400_000;

export const MIN_CANDLES = WARMUP + 20;

function marketStats(candles: Candle[], interval: Interval): MarketStats {
  const last = candles[candles.length - 1];
  let base = candles[Math.max(0, candles.length - 2)];
  if (interval !== "1d") {
    for (let i = candles.length - 1; i >= 0; i--) {
      base = candles[i];
      if (base.t <= last.t - DAY_MS) break;
    }
  }
  return { price: last.c, changePercent24h: (last.c / base.c - 1) * 100 };
}

function evaluate(config: SymbolConfig, interval: Interval, all: Candle[], now: number) {
  const candles = closedOnly(all, interval, config.market, now);
  if (candles.length < MIN_CANDLES) throw new Error(`Only ${candles.length} candles of history`);
  const tested = testedSides(config.market, interval);
  // Without tested sides the rule still runs, so its record can be shown.
  const sides: Side[] = tested.length ? tested : ["long", "short"];
  const market = marketStats(all, interval);
  const inputs = computeInputs(candles);
  const costPercent = roundTripCostPercent(config);
  const run = replay(candles, inputs, sides, costPercent);
  const summary: SymbolSummary = {
    symbol: config.symbol,
    interval,
    market,
    testedSides: tested,
    status: currentStatus(candles, inputs, run, sides, market.price),
    sparkline: all.slice(-SPARK_POINTS).map((c) => c.c),
    updatedAt: now,
  };
  return { candles, inputs, costPercent, run, summary };
}

export function buildSummary(config: SymbolConfig, interval: Interval, all: Candle[], now = Date.now()): SymbolSummary {
  return evaluate(config, interval, all, now).summary;
}

export function buildAnalysis(config: SymbolConfig, interval: Interval, all: Candle[], now = Date.now()): SymbolAnalysis {
  const { candles, inputs, costPercent, run, summary } = evaluate(config, interval, all, now);
  const start = Math.max(0, all.length - CHART_CANDLES);
  return {
    ...summary,
    candles: all.slice(start),
    series: {
      trend: inputs.trend.slice(start),
      channelHigh: inputs.high.slice(start),
      channelLow: inputs.low.slice(start),
      rsi: rsi(all.map((c) => c.c), 14).slice(start),
    },
    costPercent,
    performance: summarize(run.trades),
    trades: run.trades,
    historyFrom: candles[WARMUP].t,
    dataSource: sourceOf(config),
  };
}
