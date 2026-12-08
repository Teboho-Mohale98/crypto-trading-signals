"use client";

import { useEffect } from "react";

import { Stat, toneOf } from "@/components/ui";
import { closedOnly } from "@/lib/candles";
import { formatDate, formatMoney, formatMultiple, formatPrice } from "@/lib/format";
import { advance, resultMultiple, type JournalTrade } from "@/lib/journal";
import { journalStore } from "@/lib/store";
import { summarize } from "@/lib/strategy";
import { getSymbolConfig, INTERVALS } from "@/lib/symbols";
import type { SymbolAnalysis } from "@/lib/types";

/** Keep open practice trades moving on every screen, not only in the journal. */
export function useJournalUpdates() {
  const openKeys = journalStore.use().filter((t) => !t.closed).map((t) => `${t.symbol}|${t.interval}`);
  const key = [...new Set(openKeys)].sort().join(",");

  useEffect(() => {
    if (!key) return;
    const updatePair = async (pair: string) => {
      const [symbol, interval] = pair.split("|");
      try {
        const res = await fetch(`/api/analysis?symbol=${encodeURIComponent(symbol)}&interval=${interval}`);
        if (!res.ok) return;
        const a = (await res.json()) as SymbolAnalysis;
        const candles = closedOnly(a.candles, a.interval, getSymbolConfig(symbol).market, a.updatedAt);
        journalStore.set(
          journalStore.get().map((t) =>
            // A cached reply from before the entry would carry an outdated price.
            t.symbol === symbol && t.interval === interval && a.updatedAt > t.entryTime
              ? advance(t, candles, a.market.price)
              : t,
          ),
        );
      } catch {
        // Offline: the next pass catches up from past candles.
      }
    };
    const update = () => key.split(",").forEach((pair) => void updatePair(pair));
    update();
    const id = setInterval(update, 60_000);
    return () => clearInterval(id);
  }, [key]);
}

function Entry({ trade, onOpen }: { trade: JournalTrade; onOpen: (t: JournalTrade) => void }) {
  const multiple = resultMultiple(trade);
  const replace = (next: JournalTrade | null) =>
    journalStore.set(journalStore.get().flatMap((t) => (t.id !== trade.id ? [t] : next ? [next] : [])));
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line py-3 first:border-0">
      <div className="min-w-44 flex-1">
        <button type="button" onClick={() => onOpen(trade)} className="font-medium hover:underline">
          {trade.side === "long" ? "Buy" : "Sell"} {getSymbolConfig(trade.symbol).label}
        </button>
        <p className="text-sm text-soft">
          {INTERVALS.find((i) => i.value === trade.interval)!.label} chart, {formatDate(trade.entryTime, "1h")}
        </p>
      </div>
      <p className="text-sm text-soft tabular-nums">
        {formatPrice(trade.entry)} → <span className="text-ink">{formatPrice(trade.closed?.price ?? trade.lastPrice)}</span>
        <br />
        {trade.closed ? (trade.closed.how === "stop" ? "Closed at the stop" : "Closed by you") : `Stop ${formatPrice(trade.stop)}`}
      </p>
      <p className={`w-28 text-right tabular-nums ${toneOf(multiple)}`}>
        <span className="block font-semibold">{formatMoney(multiple * trade.risk, trade.currency, true)}</span>
        <span className="text-sm">{formatMultiple(multiple)}</span>
      </p>
      {trade.closed ? (
        <button
          type="button"
          onClick={() => window.confirm("Delete this practice trade? This cannot be undone.") && replace(null)}
          className="w-20 rounded-lg px-3 py-1.5 text-sm text-soft hover:bg-raised hover:text-ink"
        >
          Delete
        </button>
      ) : (
        <button
          type="button"
          onClick={() => replace({ ...trade, closed: { time: Date.now(), price: trade.lastPrice, how: "manual" } })}
          className="w-20 rounded-lg bg-raised px-3 py-1.5 text-sm font-medium hover:bg-line"
        >
          Close
        </button>
      )}
    </li>
  );
}

export function JournalView({ onOpen, onBrowse }: { onOpen: (t: JournalTrade) => void; onBrowse: () => void }) {
  const trades = journalStore.use();
  const open = trades.filter((t) => !t.closed);
  const done = trades.filter((t) => t.closed).sort((a, b) => b.closed!.time - a.closed!.time);
  const stats = summarize([...done].reverse().map((t) => ({ multiple: resultMultiple(t) })));
  const currencies = [...new Set(trades.map((t) => t.currency))];

  const list = (title: string, items: JournalTrade[]) =>
    items.length > 0 && (
      <section>
        <h2 className="mb-2 text-lg font-semibold">{title}</h2>
        <ul className="rounded-xl bg-panel px-4">{items.map((t) => <Entry key={t.id} trade={t} onOpen={onOpen} />)}</ul>
      </section>
    );

  return (
    <div className="mx-auto max-w-4xl space-y-8 py-4">
      <div className="max-w-2xl space-y-2">
        <h1 className="text-2xl font-semibold">Practice journal</h1>
        <p className="text-soft">
          Follow setups with pretend money. Stops move and close by themselves, using the same rule as the test. Saved in this
          browser only.
        </p>
      </div>
      {trades.length === 0 ? (
        <div className="rounded-xl bg-panel p-6">
          <p>No trades yet. When a setup appears, open it and choose &ldquo;Practise this trade&rdquo;.</p>
          <button type="button" onClick={onBrowse} className="mt-4 rounded-lg bg-act px-4 py-2 font-semibold text-ground hover:brightness-110">
            See what to trade now
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {currencies.map((c) => {
              const total = done.filter((t) => t.currency === c).reduce((a, t) => a + resultMultiple(t) * t.risk, 0);
              return <Stat key={c} label="Closed result" value={formatMoney(total, c, true)} />;
            })}
            <Stat label="Average per trade" value={done.length ? formatMultiple(stats.expectancy) : "None closed"} />
            <Stat label="Trades won" value={done.length ? `${stats.winRate.toFixed(0)}%` : "None closed"} />
            <Stat label="Finished trades" value={String(done.length)} note="Aim for 30 or more before judging" />
          </div>
          {list("Open", open)}
          {list("Closed", done)}
        </>
      )}
    </div>
  );
}
