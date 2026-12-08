import { isStrong } from "@/lib/evidence";
import { getSymbolConfig } from "@/lib/symbols";
import type { SymbolSummary } from "@/lib/types";

export type Verdict = "Strong buy" | "Buy" | "Strong short" | "Short" | "Sell" | "Buy back" | "Hold" | "Wait" | "No trade";

type Input = Pick<SymbolSummary, "symbol" | "interval" | "testedSides" | "status">;

/** What an entry on this chart is called, now or once it triggers. */
export function entryVerdict({ symbol, interval, status }: Input): Verdict {
  const strong = isStrong(getSymbolConfig(symbol).market, interval, status.side);
  if (status.side === "long") return strong ? "Strong buy" : "Buy";
  return strong ? "Strong short" : "Short";
}

export function verdictOf(s: Input): Verdict {
  if (s.testedSides.length === 0) return "No trade";
  switch (s.status.kind) {
    case "enter":
      return entryVerdict(s);
    case "exit":
      return s.status.side === "long" ? "Sell" : "Buy back";
    case "hold":
      return "Hold";
    case "wait":
      return "Wait";
  }
}
