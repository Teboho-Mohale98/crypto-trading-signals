import type { Candle } from "@/lib/types";

export type Series = (number | null)[];

export function ema(values: number[], period: number): Series {
  const out: Series = Array(values.length).fill(null);
  const k = 2 / (period + 1);
  let acc = 0;
  for (let i = 0; i < values.length; i++) {
    if (i < period) {
      acc += values[i] / period;
      if (i === period - 1) out[i] = acc;
    } else {
      acc = values[i] * k + acc * (1 - k);
      out[i] = acc;
    }
  }
  return out;
}

/** Wilder's average true range. */
export function atr(candles: Candle[], period: number): Series {
  const out: Series = Array(candles.length).fill(null);
  let acc = 0;
  for (let i = 1; i < candles.length; i++) {
    const { h, l } = candles[i];
    const prev = candles[i - 1].c;
    const range = Math.max(h - l, Math.abs(h - prev), Math.abs(l - prev));
    acc = i <= period ? acc + range / period : (acc * (period - 1) + range) / period;
    if (i >= period) out[i] = acc;
  }
  return out;
}

/** Wilder's relative strength index, 0 to 100. */
export function rsi(values: number[], period: number): Series {
  const out: Series = Array(values.length).fill(null);
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    const up = Math.max(d, 0);
    const down = Math.max(-d, 0);
    if (i <= period) {
      gain += up / period;
      loss += down / period;
    } else {
      gain = (gain * (period - 1) + up) / period;
      loss = (loss * (period - 1) + down) / period;
    }
    if (i >= period) out[i] = loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

/**
 * Highest high and lowest low of the `period` candles *before* each index. The
 * candle itself is excluded, so a close can break the channel.
 */
export function channel(candles: Candle[], period: number): { high: Series; low: Series } {
  const high: Series = Array(candles.length).fill(null);
  const low: Series = Array(candles.length).fill(null);
  for (let i = period; i < candles.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let k = i - period; k < i; k++) {
      hi = Math.max(hi, candles[k].h);
      lo = Math.min(lo, candles[k].l);
    }
    high[i] = hi;
    low[i] = lo;
  }
  return { high, low };
}
