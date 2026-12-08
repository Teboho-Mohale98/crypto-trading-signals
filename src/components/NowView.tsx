"use client";

import type { ReactNode } from "react";

import { formatMoney, formatPercent, formatPrice } from "@/lib/format";
import { accountStore } from "@/lib/store";
import { STOP_ATR } from "@/lib/strategy";
import { getSymbolConfig, INTERVALS } from "@/lib/symbols";
import type { NowResponse, SymbolSummary } from "@/lib/types";
import { entryVerdict, verdictOf } from "@/lib/verdict";

const NEXT_SHOWN = 6;

type Open = (s: SymbolSummary) => void;

const chartOf = (s: SymbolSummary) => (s.interval === "1d" ? "daily" : INTERVALS.find((i) => i.value === s.interval)!.label);
const isStrongEntry = (s: SymbolSummary) => entryVerdict(s).startsWith("Strong");
/** How far the trigger is, in average candle ranges, so calm and wild markets compare fairly. */
const reach = (s: SymbolSummary) => Math.abs(s.status.trigger! - s.market.price) / s.status.atr;

function TradeCard({ s, onOpen }: { s: SymbolSummary; onOpen: Open }) {
  const account = accountStore.use();
  const config = getSymbolConfig(s.symbol);
  return (
    <li className="flex flex-col rounded-xl bg-act p-5 text-ground">
      <p className="text-2xl font-semibold">{verdictOf(s)}</p>
      <p className="mt-1 font-medium">{config.label}, {chartOf(s)} chart</p>
      <dl className="my-4 grid grid-cols-3 gap-3 tabular-nums [&_dd]:font-semibold [&_dt]:text-sm">
        <div><dt>Near</dt><dd>{formatPrice(s.market.price)}</dd></div>
        <div><dt>Stop</dt><dd>{formatPrice(s.status.stop!)}</dd></div>
        <div><dt>Risk</dt><dd>{formatMoney((account.balance * account.riskPercent) / 100, account.currency)}</dd></div>
      </dl>
      <button type="button" onClick={() => onOpen(s)} className="mt-auto rounded-lg bg-ground px-4 py-2.5 font-semibold text-ink hover:bg-raised">
        See size and chart
      </button>
    </li>
  );
}

function Line({ s, onOpen, title, children }: { s: SymbolSummary; onOpen: Open; title: string; children: ReactNode }) {
  return (
    <li className="border-t border-line first:border-0">
      <button type="button" onClick={() => onOpen(s)} className="flex w-full flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-raised/60">
        <span className="min-w-40 flex-1">
          <span className="font-medium">{getSymbolConfig(s.symbol).label}</span>{" "}
          <span className="text-sm text-soft">{chartOf(s)}</span>
        </span>
        <span className="text-sm text-soft tabular-nums">{children}</span>
        <span className="w-40 text-sm font-medium sm:text-right">{title}</span>
      </button>
    </li>
  );
}

function Group({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mb-3 max-w-2xl text-sm text-soft">{note}</p>
      <ul className="overflow-hidden rounded-xl bg-panel">{children}</ul>
    </section>
  );
}

export function NowView({
  data,
  error,
  onOpen,
  onEvidence,
}: {
  data: NowResponse | null;
  error: string | null;
  onOpen: Open;
  onEvidence: () => void;
}) {
  const of = (kind: SymbolSummary["status"]["kind"]) => (data?.results ?? []).filter((s) => s.status.kind === kind);
  const trades = of("enter").sort((a, b) => Number(isStrongEntry(b)) - Number(isStrongEntry(a)));
  const strong = trades.filter(isStrongEntry).length;
  const exits = of("exit");
  const holds = of("hold");
  const next = of("wait").sort((a, b) => reach(a) - reach(b)).slice(0, NEXT_SHOWN);

  return (
    <div className="mx-auto max-w-4xl space-y-8 py-4">
      <div className="max-w-2xl space-y-2">
        <h1 className="text-2xl font-semibold">
          {!data
            ? error ? "Prices did not load" : "Checking the markets…"
            : trades.length === 0
              ? "Nothing to buy right now"
              : `${trades.length} ${trades.length === 1 ? "trade" : "trades"} right now${strong ? `, ${strong} strong` : ""}`}
        </h1>
        {data && (
          <p className="text-soft">
            {trades.length === 0
              ? "No chart has a fresh breakout. Staying out is the rule's answer until one does. The closest ones are below."
              : "Strong ones first. The tests never held more than 5 at once, and similar markets tend to win and lose together."}
            {data.checked < data.total && ` ${data.total - data.checked} of ${data.total} charts had no data.`}
          </p>
        )}
        {error && <p role="alert" className="text-soft">{data ? "Could not refresh, so this may be old" : "Trying again every minute"}: {error}.</p>}
      </div>

      {trades.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {trades.map((s) => <TradeCard key={s.symbol + s.interval} s={s} onOpen={onOpen} />)}
        </ul>
      )}

      {exits.length > 0 && (
        <Group title="Sell if you hold these" note="The trailing stop was hit. This means get out, not bet on a fall.">
          {exits.map((s) => (
            <Line key={s.symbol + s.interval} s={s} onOpen={onOpen} title={verdictOf(s)}>Stop {formatPrice(s.status.stop!)}</Line>
          ))}
        </Group>
      )}

      {next.length > 0 && (
        <Group title="What could trigger next" note={`Closest first, allowing for how much each one usually moves. Do nothing until the candle closes past the level. The stop would sit ${STOP_ATR} average ranges away.`}>
          {next.map((s) => (
            <Line key={s.symbol + s.interval} s={s} onOpen={onOpen} title={`Wait, then ${entryVerdict(s).toLowerCase()}`}>
              {s.status.side === "long" ? "Above" : "Below"} <span className="text-ink">{formatPrice(s.status.trigger!)}</span>, {formatPercent(s.status.triggerDistancePercent!, 1)} away
            </Line>
          ))}
        </Group>
      )}

      {holds.length > 0 && (
        <Group title="Hold if you are already in" note="These broke out earlier. It is too late to join, but the trend has not ended.">
          {holds.map((s) => (
            <Line key={s.symbol + s.interval} s={s} onOpen={onOpen} title="Hold">Stop <span className="text-ink">{formatPrice(s.status.stop!)}</span></Line>
          ))}
        </Group>
      )}

      <section className="max-w-2xl space-y-2 text-sm text-soft">
        <h2 className="text-lg font-semibold text-ink">What the labels mean</h2>
        <p><b className="font-medium text-ink">Strong buy:</b> a breakout where tests averaged at least 0.30× the amount risked per trade in both periods. Most of these trades still lose.</p>
        <p><b className="font-medium text-ink">Buy:</b> a breakout where tests averaged at least 0.10× in both periods.</p>
        <p><b className="font-medium text-ink">Sell:</b> close a position you hold. Betting on falls failed the tests in every market, so it is never suggested.</p>
        <button type="button" onClick={onEvidence} className="text-ink underline underline-offset-2">See the test results</button>
      </section>
    </div>
  );
}
