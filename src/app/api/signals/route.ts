import { NextResponse } from "next/server";

import { buildSummary } from "@/lib/analysis";
import { fetchCandles } from "@/lib/markets";
import { INSTRUMENTS, parseInterval } from "@/lib/symbols";
import type { SignalsResponse, SymbolSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const interval = parseInterval(new URL(request.url).searchParams.get("interval"));
  const results: SymbolSummary[] = [];
  const errors: SignalsResponse["errors"] = [];

  const settled = await Promise.allSettled(
    INSTRUMENTS.map(async (config) => buildSummary(config, interval, await fetchCandles(config, interval))),
  );
  settled.forEach((outcome, i) => {
    if (outcome.status === "fulfilled") results.push(outcome.value);
    else errors.push({ symbol: INSTRUMENTS[i].symbol, message: String(outcome.reason?.message ?? outcome.reason) });
  });

  const body: SignalsResponse = { interval, results, errors };
  return NextResponse.json(body, {
    status: results.length ? 200 : 502,
    headers: { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=30" },
  });
}
