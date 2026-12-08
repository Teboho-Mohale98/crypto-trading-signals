import data from "@/lib/evidence.json";
import type { EvidenceCell, Interval, Market, Side } from "@/lib/types";

// Written by `npm run validate`.
const EVIDENCE = data as Record<string, EvidenceCell>;

export function evidenceFor(market: Market, interval: Interval): EvidenceCell {
  return EVIDENCE[`${market}|${interval}`];
}

/**
 * "Strong" describes the market and timeframe, not the single chart. Grading charts by
 * longer highs, average slope, average order or market breadth was tried on 2026-12-08
 * and did not hold up across both test periods.
 */
export const STRONG_EXPECTANCY = 0.3;

export function isStrong(market: Market, interval: Interval, side: Side): boolean {
  const e = evidenceFor(market, interval)[side];
  return e.passed && Math.min(e.earlier.expectancy, e.later.expectancy) >= STRONG_EXPECTANCY;
}

export function testedSides(market: Market, interval: Interval): Side[] {
  const cell = evidenceFor(market, interval);
  return (["long", "short"] as Side[]).filter((side) => cell[side].passed);
}
