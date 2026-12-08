export type Market = "crypto" | "forex" | "index";

export type Interval = "15m" | "30m" | "1h" | "4h" | "1d";

export type Side = "long" | "short";

export interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface SymbolConfig {
  symbol: string;
  base: string;
  quote: string;
  label: string;
  accent: string;
  description: string;
  market: Market;
  featured?: boolean;
}

export interface MarketStats {
  price: number;
  changePercent24h: number;
}

/** A finished trade. `multiple` is profit divided by the amount risked, after costs. */
export interface Trade {
  side: Side;
  entryTime: number;
  entry: number;
  initialStop: number;
  exitTime: number;
  exit: number;
  multiple: number;
}

export interface OpenTrade {
  side: Side;
  entryTime: number;
  entry: number;
  initialStop: number;
  stop: number;
  /** Best close since entry; the trailing stop hangs off this. */
  best: number;
}

/**
 * enter: the last closed candle broke out; the tested entry is now.
 * hold:  the breakout happened earlier and the trailing stop has not been hit.
 * exit:  the trailing stop was hit on the last closed candle, or price is through it now.
 * wait:  nothing to do until `trigger` is broken on a candle close.
 */
export type StatusKind = "enter" | "hold" | "exit" | "wait";

export interface Status {
  kind: StatusKind;
  side: Side;
  /** Close beyond this level to trigger an entry (wait only). */
  trigger: number | null;
  triggerDistancePercent: number | null;
  /** Stop for a trade taken now (enter), the trailing stop (hold), or the stop that was hit (exit). */
  stop: number | null;
  position: OpenTrade | null;
  atr: number;
  trendAverage: number;
  /** Price is on the correct side of the 200 average. */
  trendOk: boolean;
  signalTime: number;
}

export interface Performance {
  trades: number;
  winRate: number;
  /** Average profit per trade, as a multiple of the amount risked, after costs. */
  expectancy: number;
  profitFactor: number | null;
  maxDrawdown: number;
  avgWin: number;
  avgLoss: number;
}

export interface PeriodStats {
  trades: number;
  winRate: number;
  expectancy: number;
}

export interface SideEvidence {
  earlier: PeriodStats;
  later: PeriodStats;
  passed: boolean;
  /** Later period, risking 1% of equity per trade with at most 5 open. */
  portfolio: { trades: number; returnPercent: number; drawdownPercent: number };
}

export interface EvidenceCell {
  from: number;
  split: number;
  to: number;
  /** Average price change of the market's instruments over the later period. */
  holdPercent: number;
  long: SideEvidence;
  short: SideEvidence;
}

export interface SymbolSummary {
  symbol: string;
  interval: Interval;
  market: MarketStats;
  /** Sides with positive results in both test periods. Empty means: do not trade. */
  testedSides: Side[];
  status: Status;
  sparkline: number[];
  updatedAt: number;
}

export interface SymbolAnalysis extends SymbolSummary {
  candles: Candle[];
  series: {
    trend: (number | null)[];
    channelHigh: (number | null)[];
    channelLow: (number | null)[];
    rsi: (number | null)[];
  };
  costPercent: number;
  performance: Performance;
  trades: Trade[];
  historyFrom: number;
  dataSource: string;
}

export interface NowResponse {
  results: SymbolSummary[];
  checked: number;
  total: number;
}

export interface SignalsResponse {
  interval: Interval;
  results: SymbolSummary[];
  errors: { symbol: string; message: string }[];
}
