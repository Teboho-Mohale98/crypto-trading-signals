"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

import { AccountDialog } from "@/components/AccountDialog";
import { EvidenceView } from "@/components/EvidenceView";
import { InstrumentList } from "@/components/InstrumentList";
import { InstrumentView } from "@/components/InstrumentView";
import { JournalView, useJournalUpdates } from "@/components/JournalView";
import { NowView } from "@/components/NowView";
import { formatMoney } from "@/lib/format";
import { accountStore, alertStore, journalStore } from "@/lib/store";
import { findInstrument, getSymbolConfig, INSTRUMENTS, parseInterval } from "@/lib/symbols";
import type { Interval, NowResponse, SignalsResponse } from "@/lib/types";
import { usePolled } from "@/lib/use-polled";
import { verdictOf } from "@/lib/verdict";

type View = "now" | "markets" | "journal" | "evidence";

const VIEWS: { value: View; label: string }[] = [
  { value: "now", label: "Trade now" },
  { value: "markets", label: "Markets" },
  { value: "journal", label: "Journal" },
  { value: "evidence", label: "Tests" },
];

function navigate(next: { view: View; symbol?: string; interval: Interval }) {
  const params = new URLSearchParams();
  // A symbol alone means its chart, so older shared links keep working.
  if (!next.symbol && next.view !== "now") params.set("view", next.view);
  if (next.symbol) params.set("symbol", next.symbol);
  params.set("interval", next.interval);
  window.history.pushState(null, "", `?${params}`);
}

/** Announce each new setup once, while the page is open. */
function useSetupAlerts(data: NowResponse | null) {
  const seen = alertStore.use();
  useEffect(() => {
    if (!data || !seen || !("Notification" in window) || Notification.permission !== "granted") return;
    const fresh = data.results
      .filter((r) => r.status.kind === "enter")
      .map((r) => ({ r, key: `${r.symbol}|${r.interval}|${r.status.signalTime}` }))
      .filter(({ key }) => !seen.includes(key));
    if (fresh.length === 0) return;
    alertStore.set([...seen, ...fresh.map((f) => f.key)].slice(-200));
    for (const { r, key } of fresh) {
      new Notification(`${verdictOf(r)}: ${getSymbolConfig(r.symbol).label}`, {
        body: "Open SignalDesk for the stop and size.",
        tag: key,
      });
    }
  }, [data, seen]);
}

function AlertButton() {
  const on = alertStore.use() !== null;
  const [blocked, setBlocked] = useState(false);
  const toggle = async () => {
    if (on) return alertStore.set(null);
    const granted = "Notification" in window && (await Notification.requestPermission()) === "granted";
    setBlocked(!granted);
    if (granted) alertStore.set([]);
  };
  return (
    // Phones only allow page alerts through a service worker, so this is desktop only.
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      title="Notifies you of new setups while this page is open in a tab"
      className={`hidden rounded-lg px-3 py-1.5 text-sm lg:block ${on ? "bg-raised text-ink" : "text-soft hover:text-ink"}`}
    >
      {blocked ? "Alerts blocked by browser" : on ? "Alerts on" : "Alerts off"}
    </button>
  );
}

export function Dashboard() {
  const params = useSearchParams();
  const view = VIEWS.find((v) => v.value === params.get("view"))?.value ?? (params.has("symbol") ? "markets" : "now");
  const interval = parseInterval(params.get("interval"));
  const chosen = findInstrument(params.get("symbol"))?.symbol;

  const account = accountStore.use();
  const alertsOn = alertStore.use() !== null;
  const openTrades = journalStore.use().filter((t) => !t.closed).length;
  const [editing, setEditing] = useState(false);
  const now = usePolled<NowResponse>("/api/now", 60_000, alertsOn);
  const { data, error } = usePolled<SignalsResponse>(`/api/signals?interval=${interval}`, 60_000);

  useJournalUpdates();
  useSetupAlerts(now.data);

  const symbol = chosen ?? INSTRUMENTS[0].symbol;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <p className="text-lg font-semibold">SignalDesk</p>
          <nav aria-label="Main" className="order-last flex w-full gap-1 sm:order-none sm:w-auto">
            {VIEWS.map((v) => (
              <button
                key={v.value}
                type="button"
                aria-current={view === v.value ? "page" : undefined}
                onClick={() => navigate({ view: v.value, interval })}
                className={`flex-1 rounded-lg px-2 py-1.5 text-sm whitespace-nowrap sm:px-3 ${view === v.value ? "bg-raised font-medium" : "text-soft hover:text-ink"}`}
              >
                {v.label}
                {v.value === "journal" && openTrades > 0 && <span className="ml-1.5 text-act">{openTrades}</span>}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <AlertButton />
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded-lg px-3 py-1.5 text-sm text-soft tabular-nums hover:text-ink"
            >
              {formatMoney(account.balance, account.currency)}, {account.riskPercent}% risk
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-4">
        {view === "now" && (
          <NowView
            data={now.data}
            error={now.error}
            onOpen={(s) => {
              navigate({ view: "markets", symbol: s.symbol, interval: s.interval });
              window.scrollTo({ top: 0 });
            }}
            onEvidence={() => navigate({ view: "evidence", interval })}
          />
        )}
        {view === "markets" && (
          <div className="grid gap-6 lg:grid-cols-[21rem_minmax(0,1fr)]">
            <aside className={`lg:sticky lg:top-4 lg:flex lg:h-[calc(100dvh-2rem)] lg:flex-col ${chosen ? "hidden" : ""}`}>
              <InstrumentList
                data={data}
                error={error}
                activeSymbol={symbol}
                onSelect={(s) => {
                  navigate({ view: "markets", symbol: s, interval });
                  window.scrollTo({ top: 0 });
                }}
              />
            </aside>
            <div className={`min-w-0 lg:block ${chosen ? "" : "hidden"}`}>
              <InstrumentView
                symbol={symbol}
                interval={interval}
                onInterval={(i) => navigate({ view: "markets", symbol, interval: i })}
                onBack={() => navigate({ view: "markets", interval })}
                onEditAccount={() => setEditing(true)}
                onEvidence={() => navigate({ view: "evidence", interval })}
              />
            </div>
          </div>
        )}
        {view === "journal" && (
          <JournalView
            onOpen={(t) => navigate({ view: "markets", symbol: t.symbol, interval: t.interval })}
            onBrowse={() => navigate({ view: "now", interval: "1d" })}
          />
        )}
        {view === "evidence" && (
          <EvidenceView
            onOpen={(market, i) => navigate({ view: "markets", symbol: INSTRUMENTS.find((s) => s.market === market)!.symbol, interval: i })}
          />
        )}
      </main>

      <footer className="border-t border-line px-4 py-4 text-center text-xs text-soft">
        Research tool, not financial advice. Past results do not predict future ones, and you can lose money.
      </footer>
      {editing && <AccountDialog onClose={() => setEditing(false)} />}
    </div>
  );
}
