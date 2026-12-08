import type { Candle, Interval, Market } from "@/lib/types";

export const INTERVAL_MS: Record<Interval, number> = {
  "15m": 900_000,
  "30m": 1_800_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000,
};

// Cash sessions last at most 9 hours, so an index's day is final long before 24h.
const INDEX_SESSION_MS = 9.5 * 3_600_000;

/** Drop the candle that is still forming, so a signal can never repaint. */
export function closedOnly(candles: Candle[], interval: Interval, market: Market, now: number): Candle[] {
  const span = market === "index" && interval === "1d" ? INDEX_SESSION_MS : INTERVAL_MS[interval];
  let end = candles.length;
  while (end > 0 && candles[end - 1].t + span > now) end--;
  return candles.slice(0, end);
}

/** Merge candles into larger fixed UTC buckets. */
export function aggregate(candles: Candle[], bucketMs: number): Candle[] {
  const out: Candle[] = [];
  for (const c of candles) {
    const t = Math.floor(c.t / bucketMs) * bucketMs;
    const last = out[out.length - 1];
    if (last && last.t === t) {
      last.h = Math.max(last.h, c.h);
      last.l = Math.min(last.l, c.l);
      last.c = c.c;
      last.v += c.v;
    } else {
      out.push({ ...c, t });
    }
  }
  return out;
}

/** Yahoo appends the live tick as an extra row; fold it into the forming candle. */
export function foldLiveTick(candles: Candle[], intervalMs: number): Candle[] {
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  if (!prev || last.t - prev.t >= intervalMs) return candles;
  return [
    ...candles.slice(0, -2),
    { t: prev.t, o: prev.o, h: Math.max(prev.h, last.h), l: Math.min(prev.l, last.l), c: last.c, v: prev.v + last.v },
  ];
}
