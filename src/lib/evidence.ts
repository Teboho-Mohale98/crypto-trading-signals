import data from "@/lib/evidence.json";
import type { EvidenceCell, Interval, Market, Side } from "@/lib/types";

// Written by `npm run validate`.
const EVIDENCE = data as Record<string, EvidenceCell>;

export function evidenceFor(market: Market, interval: Interval): EvidenceCell {
  return EVIDENCE[`${market}|${interval}`];
}

export function testedSides(market: Market, interval: Interval): Side[] {
  const cell = evidenceFor(market, interval);
  return (["long", "short"] as Side[]).filter((side) => cell[side].passed);
}
