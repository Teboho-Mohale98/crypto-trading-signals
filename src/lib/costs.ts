import type { SymbolConfig } from "@/lib/types";

const WIDE_SPREAD = new Set(["CNH", "SGD", "HKD", "SEK", "NOK", "MXN"]);

/**
 * Assumed round-trip cost (fees, spread, slippage) in percent of price. These are
 * ordinary retail conditions; a dearer broker makes every result worse.
 */
export function roundTripCostPercent(config: Pick<SymbolConfig, "market" | "quote">): number {
  if (config.market === "crypto") return 0.2;
  if (config.market === "index") return 0.03;
  return WIDE_SPREAD.has(config.quote) ? 0.04 : 0.015;
}
