import { NextResponse } from "next/server";

import { ACCOUNT_CURRENCIES, INSTRUMENTS } from "@/lib/symbols";
import { fetchRate } from "@/lib/yahoo";

export const dynamic = "force-dynamic";

const QUOTES = new Set(INSTRUMENTS.map((s) => s.quote));

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  if (!QUOTES.has(from) || !(ACCOUNT_CURRENCIES as readonly string[]).includes(to)) {
    return NextResponse.json({ error: "Unsupported currency" }, { status: 400 });
  }
  try {
    // Tether is treated as one US dollar.
    const rate = await fetchRate(from === "USDT" ? "USD" : from, to);
    return NextResponse.json({ rate }, { headers: { "Cache-Control": "public, s-maxage=300" } });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 502 });
  }
}
