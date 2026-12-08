import { cached } from "@/lib/cache";
import { aggregate, foldLiveTick, INTERVAL_MS } from "@/lib/candles";
import type { Candle, Interval } from "@/lib/types";

const HOSTS = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"];

const TTL_MS = 20_000;
const TIMEOUT_MS = 8_000;

// Long enough to warm up the 200-period average and leave a useful history.
const SOURCE: Record<Interval, { interval: Interval; range: string }> = {
  "15m": { interval: "15m", range: "1mo" },
  "30m": { interval: "30m", range: "60d" },
  "1h": { interval: "1h", range: "1y" },
  "4h": { interval: "1h", range: "2y" },
  "1d": { interval: "1d", range: "10y" },
};

interface Payload {
  chart: {
    result?: {
      timestamp?: number[];
      indicators: { quote: Record<"open" | "high" | "low" | "close" | "volume", (number | null)[]>[] };
    }[];
  };
}

async function fetchChart(symbol: string, interval: string, range: string): Promise<Candle[]> {
  let lastError: unknown;
  for (const host of HOSTS) {
    try {
      const res = await fetch(
        `${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}&includePrePost=false`,
        { cache: "no-store", headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(TIMEOUT_MS) },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const result = ((await res.json()) as Payload).chart.result?.[0];
      const quote = result?.indicators.quote[0];
      if (!result?.timestamp || !quote) throw new Error("empty reply");
      const candles: Candle[] = [];
      result.timestamp.forEach((t, i) => {
        const [o, h, l, c] = [quote.open[i], quote.high[i], quote.low[i], quote.close[i]];
        if (o == null || h == null || l == null || c == null) return;
        candles.push({ t: t * 1000, o, h, l, c, v: quote.volume?.[i] ?? 0 });
      });
      if (candles.length === 0) throw new Error("no candles");
      return candles;
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(`Yahoo Finance did not respond (${lastError instanceof Error ? lastError.message : lastError})`);
}

export function fetchYahooCandles(symbol: string, interval: Interval): Promise<Candle[]> {
  return cached(`yahoo:${symbol}:${interval}`, TTL_MS, async () => {
    const source = SOURCE[interval];
    const candles = foldLiveTick(
      await fetchChart(symbol, source.interval, source.range),
      INTERVAL_MS[source.interval],
    );
    return source.interval === interval ? candles : aggregate(candles, INTERVAL_MS[interval]);
  });
}

/** Units of `to` per one `from`, for position sizing. */
export function fetchRate(from: string, to: string): Promise<number> {
  if (from === to) return Promise.resolve(1);
  return cached(`rate:${from}${to}`, 300_000, async () => {
    const candles = await fetchChart(`${from}${to}=X`, "1d", "5d");
    return candles[candles.length - 1].c;
  });
}
