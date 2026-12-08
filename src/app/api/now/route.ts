import { NextResponse } from "next/server";

import { buildSummary } from "@/lib/analysis";
import { testedSides } from "@/lib/evidence";
import { fetchCandles } from "@/lib/markets";
import { INSTRUMENTS, INTERVALS } from "@/lib/symbols";
import type { NowResponse, SymbolSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

// Every instrument on every timeframe where the rule passed its test.
const COMBINATIONS = INTERVALS.flatMap(({ value: interval }) =>
  INSTRUMENTS.filter((c) => testedSides(c.market, interval).length > 0).map((config) => ({ config, interval })),
);

export async function GET() {
  const results: SymbolSummary[] = [];
  const settled = await Promise.allSettled(
    COMBINATIONS.map(async ({ config, interval }) =>
      buildSummary(config, interval, await fetchCandles(config, interval)),
    ),
  );
  for (const outcome of settled) if (outcome.status === "fulfilled") results.push(outcome.value);

  const body: NowResponse = { results, checked: results.length, total: COMBINATIONS.length };
  return NextResponse.json(results.length ? body : { error: "No price feed responded" }, {
    status: results.length ? 200 : 502,
    headers: { "Cache-Control": results.length ? "public, s-maxage=20, stale-while-revalidate=30" : "no-store" },
  });
}
