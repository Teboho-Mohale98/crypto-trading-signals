import { atr, channel, ema, type Series } from "@/lib/indicators";
import type { Candle, OpenTrade, Performance, Side, Status, Trade } from "@/lib/types";

/*
 * One rule, textbook settings, deliberately not tuned:
 *   entry  close beyond the previous 20-candle high (low for shorts), with price
 *          on the same side of the 200-period average; filled at the next open
 *   exit   stop three ATRs away, trailed behind the best close since entry
 */
export const CHANNEL_PERIOD = 20;
export const TREND_PERIOD = 200;
export const ATR_PERIOD = 14;
export const STOP_ATR = 3;

/** First index with every indicator available. */
export const WARMUP = TREND_PERIOD + 10;

export interface StrategyInputs {
  trend: Series;
  atr: Series;
  high: Series;
  low: Series;
}

export function computeInputs(candles: Candle[]): StrategyInputs {
  const { high, low } = channel(candles, CHANNEL_PERIOD);
  return {
    trend: ema(candles.map((c) => c.c), TREND_PERIOD),
    atr: atr(candles, ATR_PERIOD),
    high,
    low,
  };
}

const dirOf = (side: Side) => (side === "long" ? 1 : -1);

export function signalAt(candles: Candle[], x: StrategyInputs, i: number, sides: Side[]): Side | null {
  const close = candles[i].c;
  const trend = x.trend[i];
  const hi = x.high[i];
  const lo = x.low[i];
  if (trend === null || hi === null || lo === null || !x.atr[i]) return null;
  if (sides.includes("long") && close > hi && close > trend) return "long";
  if (sides.includes("short") && close < lo && close < trend) return "short";
  return null;
}

/** Price at which a candle stops the trade out, or null. Gaps fill at the open. */
export function stopFill(trade: OpenTrade, candle: Candle): number | null {
  if (trade.side === "long") return candle.l <= trade.stop ? Math.min(trade.stop, candle.o) : null;
  return candle.h >= trade.stop ? Math.max(trade.stop, candle.o) : null;
}

/** Tighten the trailing stop after a candle closes. It never loosens. */
export function trail(trade: OpenTrade, close: number, atrValue: number): OpenTrade {
  const dir = dirOf(trade.side);
  const best = dir > 0 ? Math.max(trade.best, close) : Math.min(trade.best, close);
  const next = best - dir * STOP_ATR * atrValue;
  return { ...trade, best, stop: dir > 0 ? Math.max(trade.stop, next) : Math.min(trade.stop, next) };
}

/** Profit as a multiple of the amount risked, after round-trip costs. */
export function multipleAt(
  trade: Pick<OpenTrade, "side" | "entry" | "initialStop">,
  price: number,
  costPercent: number,
): number {
  const risk = Math.abs(trade.entry - trade.initialStop);
  return (dirOf(trade.side) * (price - trade.entry) - (costPercent / 100) * trade.entry) / risk;
}

export interface Replay {
  trades: Trade[];
  open: OpenTrade | null;
  /** Set when the final candle fired a signal that has not been filled yet. */
  pending: Side | null;
}

/** Walk closed candles in order, one position at a time, with no look-ahead. */
export function replay(
  candles: Candle[],
  x: StrategyInputs,
  sides: Side[],
  costPercent: number,
  from = WARMUP,
  to = candles.length,
): Replay {
  const trades: Trade[] = [];
  let open: OpenTrade | null = null;
  let pending: { side: Side; atr: number } | null = null;

  for (let i = Math.max(from, WARMUP); i < to; i++) {
    const candle = candles[i];
    if (pending) {
      const stop = candle.o - dirOf(pending.side) * STOP_ATR * pending.atr;
      open = { side: pending.side, entryTime: candle.t, entry: candle.o, initialStop: stop, stop, best: candle.o };
      pending = null;
    }
    if (open) {
      const exit = stopFill(open, candle);
      if (exit !== null) {
        trades.push({
          side: open.side,
          entryTime: open.entryTime,
          entry: open.entry,
          initialStop: open.initialStop,
          exitTime: candle.t,
          exit,
          multiple: multipleAt(open, exit, costPercent),
        });
        open = null;
        // A stop can be hit mid-candle, so this candle's close may not re-enter.
        continue;
      }
      open = trail(open, candle.c, x.atr[i] ?? 0);
      continue;
    }
    const side = signalAt(candles, x, i, sides);
    if (side) pending = { side, atr: x.atr[i] as number };
  }
  return { trades, open, pending: pending?.side ?? null };
}

/** Today's instruction, from closed candles plus the latest traded price. */
export function currentStatus(
  candles: Candle[],
  x: StrategyInputs,
  run: Replay,
  sides: Side[],
  price: number,
): Status {
  const i = candles.length - 1;
  const atrValue = x.atr[i] ?? 0;
  const trend = x.trend[i] ?? price;
  const base = { atr: atrValue, trendAverage: trend, signalTime: candles[i].t };
  const onSide = (side: Side) => (side === "long" ? price > trend : price < trend);

  if (run.pending) {
    return {
      ...base,
      kind: "enter",
      side: run.pending,
      trigger: null,
      triggerDistancePercent: null,
      stop: price - dirOf(run.pending) * STOP_ATR * atrValue,
      position: null,
      trendOk: onSide(run.pending),
    };
  }
  if (run.open) {
    const through = dirOf(run.open.side) * (price - run.open.stop) <= 0;
    return {
      ...base,
      kind: through ? "exit" : "hold",
      side: run.open.side,
      trigger: null,
      triggerDistancePercent: null,
      stop: run.open.stop,
      position: run.open,
      trendOk: onSide(run.open.side),
    };
  }

  const last = run.trades[run.trades.length - 1];
  if (last && last.exitTime === candles[i].t) {
    return {
      ...base,
      kind: "exit",
      side: last.side,
      trigger: null,
      triggerDistancePercent: null,
      stop: last.exit,
      position: null,
      trendOk: onSide(last.side),
    };
  }

  const side: Side = sides.length === 1 ? sides[0] : price >= trend ? "long" : "short";
  // The next close is compared with the 20 candles ending now, and the average.
  const recent = candles.slice(-CHANNEL_PERIOD);
  const trigger =
    side === "long"
      ? Math.max(trend, ...recent.map((c) => c.h))
      : Math.min(trend, ...recent.map((c) => c.l));
  return {
    ...base,
    kind: "wait",
    side,
    trigger,
    triggerDistancePercent: ((trigger - price) / price) * 100,
    stop: null,
    position: null,
    trendOk: onSide(side),
  };
}

export function summarize(trades: Pick<Trade, "multiple">[]): Performance {
  const wins = trades.filter((t) => t.multiple > 0);
  const losses = trades.filter((t) => t.multiple <= 0);
  const sum = (list: Pick<Trade, "multiple">[]) => list.reduce((a, t) => a + t.multiple, 0);
  let equity = 0;
  let peak = 0;
  let maxDrawdown = 0;
  for (const t of trades) {
    equity += t.multiple;
    peak = Math.max(peak, equity);
    maxDrawdown = Math.max(maxDrawdown, peak - equity);
  }
  const lost = Math.abs(sum(losses));
  return {
    trades: trades.length,
    winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
    expectancy: trades.length ? sum(trades) / trades.length : 0,
    profitFactor: lost > 0 ? sum(wins) / lost : null,
    maxDrawdown,
    avgWin: wins.length ? sum(wins) / wins.length : 0,
    avgLoss: losses.length ? sum(losses) / losses.length : 0,
  };
}
