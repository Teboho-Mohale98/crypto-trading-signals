"use client";

import { PlanPanel } from "@/components/PlanPanel";
import { PriceChart } from "@/components/PriceChart";
import { RecordPanel } from "@/components/RecordPanel";
import { Panel, Row, Segmented, toneOf } from "@/components/ui";
import { evidenceFor, isStrong } from "@/lib/evidence";
import { formatDate, formatMultiple, formatPercent, formatPrice } from "@/lib/format";
import { getSymbolConfig, INTERVALS, MARKETS } from "@/lib/symbols";
import type { Interval, SymbolAnalysis } from "@/lib/types";
import { usePolled } from "@/lib/use-polled";
import { verdictOf } from "@/lib/verdict";

function instruction(a: SymbolAnalysis): { title: string; detail: string } {
  const { status: s } = a;
  const chart = a.interval === "1d" ? "daily" : INTERVALS.find((i) => i.value === a.interval)!.label;
  const market = MARKETS.find((m) => m.value === getSymbolConfig(a.symbol).market)!.label.toLowerCase();
  const long = s.side === "long";
  if (a.testedSides.length === 0) {
    return {
      title: "No trade: this rule failed here",
      detail: `It did not make a reliable profit on ${market} using ${chart} candles once costs were taken off, so no setups are shown.`,
    };
  }
  if (s.kind === "enter") {
    return {
      title: verdictOf(a),
      detail: `${isStrong(getSymbolConfig(a.symbol).market, a.interval, s.side) ? "This market and timeframe had the best test results. " : ""}The last ${chart} candle closed ${long ? "above" : "below"} its previous 20. The tested entry is the open of the candle forming now, so the later you act, the less the test applies.`,
    };
  }
  if (s.kind === "exit") {
    return {
      title: `${verdictOf(a)} if you are in`,
      detail: `Price hit the trailing stop at ${formatPrice(s.stop!)}, so the rule is out. This is not a signal to bet the other way.`,
    };
  }
  if (s.kind === "hold") {
    return {
      title: "Hold if you are in, too late to enter",
      detail: `The rule entered on ${formatDate(s.position!.entryTime, a.interval)} at ${formatPrice(s.position!.entry)}. Its stop is now ${formatPrice(s.stop!)}.`,
    };
  }
  if (!s.trendOk) {
    return {
      title: "Wait",
      detail: `Price is ${long ? "below" : "above"} its 200 average, so the rule stays out. It needs a ${chart} close ${long ? "above" : "below"} ${formatPrice(s.trigger!)}, ${formatPercent(s.triggerDistancePercent!, 1)} from here. That level moves with each candle.`,
    };
  }
  return {
    title: "Wait",
    detail: `Nothing to do unless a ${chart} candle closes ${long ? "above" : "below"} ${formatPrice(s.trigger!)}, ${formatPercent(s.triggerDistancePercent!, 1)} from here.`,
  };
}

export function InstrumentView({
  symbol,
  interval,
  onInterval,
  onBack,
  onEditAccount,
  onEvidence,
}: {
  symbol: string;
  interval: Interval;
  onInterval: (i: Interval) => void;
  onBack: () => void;
  onEditAccount: () => void;
  onEvidence: () => void;
}) {
  const config = getSymbolConfig(symbol);
  const { data, error, refresh } = usePolled<SymbolAnalysis>(
    `/api/analysis?symbol=${encodeURIComponent(symbol)}&interval=${interval}`,
    60_000,
  );
  const text = data && instruction(data);
  const cell = evidenceFor(config.market, interval);
  const enter = data?.status.kind === "enter" && data.testedSides.length > 0;

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="py-1 text-sm text-soft hover:text-ink lg:hidden">← All markets</button>

      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-2xl font-semibold">{config.label}</h1>
          <p className="text-sm text-soft">{config.description}</p>
        </div>
        {data && (
          <p className="tabular-nums sm:mr-auto">
            <span className="text-2xl font-semibold">{formatPrice(data.market.price)}</span>{" "}
            <span className={`text-sm ${toneOf(data.market.changePercent24h)}`}>{formatPercent(data.market.changePercent24h)} in a day</span>
          </p>
        )}
        <div className="w-full sm:w-auto">
          <Segmented label="Candle length" value={interval} options={INTERVALS} onChange={onInterval} />
        </div>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-panel p-4 text-sm">
          <p>{data ? "Could not refresh, so these figures may be old" : "This chart did not load"}: {error}.</p>
          <button type="button" onClick={refresh} className="rounded-lg bg-raised px-3 py-1.5 font-medium hover:bg-line">Try again</button>
        </div>
      )}
      {!data && !error && <div role="status" aria-label="Loading chart" className="h-[640px] animate-pulse rounded-xl bg-panel" />}

      {data && text && (
        <>
          <div className={`rounded-xl p-4 sm:p-5 ${enter ? "bg-act text-ground" : "bg-panel"}`}>
            <p className="text-xl font-semibold">{text.title}</p>
            <p className={`mt-1 max-w-[70ch] ${enter ? "" : "text-soft"}`}>{text.detail}</p>
          </div>

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="min-w-0 rounded-xl bg-panel p-3 sm:p-4">
              <PriceChart analysis={data} />
            </div>
            {data.testedSides.length > 0 ? (
              <PlanPanel key={`${symbol}${interval}`} analysis={data} onEditAccount={onEditAccount} />
            ) : (
              <Panel title="Test results">
                <dl className="divide-y divide-line">
                  <Row label="Buying, earlier part">{formatMultiple(cell.long.earlier.expectancy)}</Row>
                  <Row label="Buying, later part">{formatMultiple(cell.long.later.expectancy)}</Row>
                  <Row label="Selling, earlier part">{formatMultiple(cell.short.earlier.expectancy)}</Row>
                  <Row label="Selling, later part">{formatMultiple(cell.short.later.expectancy)}</Row>
                </dl>
                <p className="mt-3 text-sm text-soft">
                  Average result per trade, as a multiple of the amount risked. A pass needs +0.10× or better in both parts, and
                  two years of history.
                </p>
                <button type="button" onClick={onEvidence} className="mt-4 w-full rounded-lg bg-raised px-4 py-2 text-sm font-medium hover:bg-line">
                  See what passed
                </button>
              </Panel>
            )}
          </div>

          <RecordPanel analysis={data} />
          <p className="text-xs text-soft">
            Prices from {data.dataSource}; free feeds can lag. Costs assumed: {data.costPercent}% of position value per round trip.
          </p>
        </>
      )}
    </div>
  );
}
