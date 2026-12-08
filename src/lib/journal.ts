import { INTERVAL_MS } from "@/lib/candles";
import { atr } from "@/lib/indicators";
import { ATR_PERIOD, multipleAt, stopFill, trail } from "@/lib/strategy";
import type { Candle, Interval, OpenTrade } from "@/lib/types";

/** A practice trade kept in the visitor's own browser. */
export interface JournalTrade extends OpenTrade {
  id: string;
  symbol: string;
  interval: Interval;
  costPercent: number;
  /** Loss from price alone at the first stop, in `currency`. Costs come on top. */
  risk: number;
  currency: string;
  /** Latest price seen, used for the running result. */
  lastPrice: number;
  /** Open time of the last closed candle already applied to the stop. */
  checkedThrough: number;
  closed: { time: number; price: number; how: "stop" | "manual" } | null;
}

type Plan = Pick<JournalTrade, "symbol" | "interval" | "side" | "entry" | "stop" | "costPercent" | "risk" | "currency">;

export function newTrade(plan: Plan): JournalTrade {
  return {
    ...plan,
    id: crypto.randomUUID(),
    entryTime: Date.now(),
    initialStop: plan.stop,
    best: plan.entry,
    lastPrice: plan.entry,
    checkedThrough: 0,
    closed: null,
  };
}

/**
 * Bring a practice trade up to date with closed candles: move the stop as the
 * strategy would and close it if the stop was hit. Safe to run repeatedly.
 * The candle the entry fell in counts too: its range may include earlier prices, but
 * wrongly recording a loss is better than missing a real one.
 */
export function advance(trade: JournalTrade, candles: Candle[], price: number): JournalTrade {
  if (trade.closed) return trade;
  const atrs = atr(candles, ATR_PERIOD);
  let next = trade;
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (c.t + INTERVAL_MS[trade.interval] <= trade.entryTime || c.t <= next.checkedThrough) continue;
    const exit = stopFill(next, c);
    if (exit !== null) {
      return { ...next, lastPrice: exit, checkedThrough: c.t, closed: { time: c.t, price: exit, how: "stop" } };
    }
    const value = atrs[i];
    next = { ...next, ...(value ? trail(next, c.c, value) : {}), checkedThrough: c.t };
  }
  const through = next.side === "long" ? price <= next.stop : price >= next.stop;
  if (through) {
    return { ...next, lastPrice: price, closed: { time: Date.now(), price, how: "stop" } };
  }
  return { ...next, lastPrice: price };
}

export function resultMultiple(trade: JournalTrade): number {
  return multipleAt(trade, trade.closed?.price ?? trade.lastPrice, trade.costPercent);
}
