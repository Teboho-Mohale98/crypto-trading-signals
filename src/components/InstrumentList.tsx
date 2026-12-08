"use client";

import { useState } from "react";

import { Segmented, toneOf } from "@/components/ui";
import { formatPercent, formatPrice } from "@/lib/format";
import { getSymbolConfig, MARKETS } from "@/lib/symbols";
import { verdictOf } from "@/lib/verdict";
import type { Market, SignalsResponse, SymbolSummary } from "@/lib/types";

function Spark({ values }: { values: number[] }) {
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 56},${19 - ((v - min) / span) * 18}`).join(" ");
  return (
    <svg viewBox="0 0 56 20" className="h-5 w-14 shrink-0 text-soft" aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
    </svg>
  );
}

function note(s: SymbolSummary): string {
  if (s.testedSides.length === 0) return getSymbolConfig(s.symbol).description;
  if (s.status.kind === "enter") return verdictOf(s);
  if (s.status.kind === "exit") return `${verdictOf(s)} if you are in`;
  if (s.status.kind === "hold") return `Hold, stop ${formatPrice(s.status.stop!)}`;
  return `Needs ${formatPercent(s.status.triggerDistancePercent!, 1)}`;
}

function Item({ s, active, onSelect }: { s: SymbolSummary; active: boolean; onSelect: (symbol: string) => void }) {
  const enter = s.testedSides.length > 0 && s.status.kind === "enter";
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(s.symbol)}
        aria-current={active || undefined}
        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left ${active ? "bg-raised" : "hover:bg-raised/60"}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{getSymbolConfig(s.symbol).label}</span>
          <span className={`block truncate text-xs ${enter ? "font-medium text-act" : "text-soft"}`}>{note(s)}</span>
        </span>
        <Spark values={s.sparkline} />
        <span className="w-20 shrink-0 text-right tabular-nums">
          <span className="block text-sm">{formatPrice(s.market.price)}</span>
          <span className={`block text-xs ${toneOf(s.market.changePercent24h)}`}>
            {formatPercent(s.market.changePercent24h)}
          </span>
        </span>
      </button>
    </li>
  );
}

export function InstrumentList({
  data,
  error,
  activeSymbol,
  onSelect,
}: {
  data: SignalsResponse | null;
  error: string | null;
  activeSymbol: string;
  onSelect: (symbol: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [market, setMarket] = useState<Market | "all">("all");

  const needle = query.trim().toLowerCase();
  const shown = (data?.results ?? []).filter((s) => {
    const c = getSymbolConfig(s.symbol);
    return (
      (market === "all" || c.market === market) &&
      `${c.symbol} ${c.label} ${c.label.replace("/", "")} ${c.description}`.toLowerCase().includes(needle)
    );
  });
  const tested = shown.filter((s) => s.testedSides.length > 0);
  const untested = shown.filter((s) => s.testedSides.length === 0);
  const distance = (s: SymbolSummary) => Math.abs(s.status.triggerDistancePercent ?? 0);
  const groups = [
    { title: "Setups now", items: tested.filter((s) => s.status.kind === "enter"), empty: "None right now. Most days have none." },
    { title: "Stopped out", items: tested.filter((s) => s.status.kind === "exit") },
    {
      title: "Closest to a breakout",
      items: tested.filter((s) => s.status.kind === "wait").sort((a, b) => distance(a) - distance(b)),
    },
    { title: "Trends already running", items: tested.filter((s) => s.status.kind === "hold") },
  ];
  const items = (list: SymbolSummary[]) => (
    <ul>
      {list.map((s) => (
        <Item key={s.symbol} s={s} active={s.symbol === activeSymbol} onSelect={onSelect} />
      ))}
    </ul>
  );

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search Bitcoin, EURCAD, Nasdaq"
        aria-label="Search instruments"
        className="w-full rounded-lg border border-line bg-panel px-3 py-2 text-base placeholder:text-soft sm:text-sm"
      />
      <Segmented
        label="Market"
        value={market}
        onChange={setMarket}
        options={[{ value: "all" as const, label: "All" }, ...MARKETS]}
      />

      <div className="-mx-1 min-h-0 flex-1 space-y-5 overflow-y-auto px-1 pb-4">
        {!data && !error && <p className="px-3 py-6 text-sm text-soft">Loading prices…</p>}
        {error && (
          <p role="alert" className="rounded-lg bg-raised px-3 py-2 text-sm">
            Prices did not load: {error}. Trying again every minute.
          </p>
        )}
        {data && shown.length === 0 && <p className="px-3 text-sm text-soft">Nothing matches that search.</p>}
        {tested.length > 0 &&
          groups.map(
            (g) =>
              (g.items.length > 0 || (g.empty && !needle)) && (
                <section key={g.title}>
                  <h2 className="px-3 pb-1 text-sm font-semibold">
                    {g.title} <span className="font-normal text-soft">{g.items.length}</span>
                  </h2>
                  {g.items.length > 0 ? items(g.items) : <p className="px-3 text-sm text-soft">{g.empty}</p>}
                </section>
              ),
          )}
        {untested.length > 0 && (
          <details
            key={`${tested.length === 0}-${needle !== ""}`}
            open={tested.length === 0 || needle !== "" || untested.some((s) => s.symbol === activeSymbol)}
          >
            <summary className="px-3 pb-1 text-sm font-semibold">
              Failed the test on this timeframe <span className="font-normal text-soft">{untested.length}</span>
            </summary>
            {items(untested)}
          </details>
        )}
        {data && data.errors.length > 0 && (
          <p className="px-3 text-xs text-soft">
            No data for {data.errors.map((e) => getSymbolConfig(e.symbol).label).join(", ")}.
          </p>
        )}
      </div>
    </div>
  );
}
