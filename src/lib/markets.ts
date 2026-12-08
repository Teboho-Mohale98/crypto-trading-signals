import { fetchKlines } from "@/lib/binance";
import type { Candle, Interval, SymbolConfig } from "@/lib/types";
import { fetchYahooCandles } from "@/lib/yahoo";

/** Oldest first. The final candle is usually still forming. */
export function fetchCandles(config: SymbolConfig, interval: Interval): Promise<Candle[]> {
  return config.market === "crypto"
    ? fetchKlines(config.symbol, interval)
    : fetchYahooCandles(config.symbol, interval);
}

export const sourceOf = (config: SymbolConfig) => (config.market === "crypto" ? "Binance" : "Yahoo Finance");
