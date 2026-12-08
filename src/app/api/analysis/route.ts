import { NextResponse } from "next/server";

import { buildAnalysis } from "@/lib/analysis";
import { fetchCandles } from "@/lib/markets";
import { findInstrument, parseInterval } from "@/lib/symbols";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const interval = parseInterval(searchParams.get("interval"));
  const config = findInstrument(searchParams.get("symbol"));
  if (!config) {
    return NextResponse.json({ error: "Unknown symbol. Try BTCUSDT, EURUSD=X or ^GSPC." }, { status: 400 });
  }
  try {
    return NextResponse.json(buildAnalysis(config, interval, await fetchCandles(config, interval)), {
      headers: { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=30" },
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 502 });
  }
}
