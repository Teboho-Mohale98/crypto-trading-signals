import { cached } from "@/lib/cache";
import type { Candle, Interval } from "@/lib/types";

const HOSTS = [
  "https://data-api.binance.vision",
  "https://api.binance.com",
  "https://api1.binance.com",
  "https://api2.binance.com",
];

const TTL_MS = 20_000;
const TIMEOUT_MS = 6_000;

type RawKline = [number, string, string, string, string, string, ...unknown[]];

export function fetchKlines(symbol: string, interval: Interval): Promise<Candle[]> {
  const path = `/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=1000`;
  return cached(`binance:${path}`, TTL_MS, async () => {
    let lastError: unknown;
    for (const host of HOSTS) {
      try {
        const res = await fetch(`${host}${path}`, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const rows = (await res.json()) as RawKline[];
        return rows.map((k) => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] }));
      } catch (err) {
        lastError = err;
      }
    }
    throw new Error(`Binance did not respond (${lastError instanceof Error ? lastError.message : lastError})`);
  });
}
