"use client";

import { useState } from "react";

import { Panel, Row } from "@/components/ui";
import { formatMoney, formatPercent, formatPrice, formatUnits } from "@/lib/format";
import { newTrade } from "@/lib/journal";
import { sizePosition } from "@/lib/sizing";
import { accountStore, journalStore } from "@/lib/store";
import { STOP_ATR } from "@/lib/strategy";
import { getSymbolConfig } from "@/lib/symbols";
import type { SymbolAnalysis } from "@/lib/types";
import { usePolled } from "@/lib/use-polled";

export function PlanPanel({ analysis, onEditAccount }: { analysis: SymbolAnalysis; onEditAccount: () => void }) {
  const account = accountStore.use();
  const journal = journalStore.use();
  const [justAdded, setJustAdded] = useState(false);
  const { status, market, costPercent, symbol, interval } = analysis;
  const config = getSymbolConfig(symbol);
  const { data: fx, error: fxError } = usePolled<{ rate: number }>(
    `/api/rate?from=${config.quote}&to=${account.currency}`,
    300_000,
  );

  const dir = status.side === "long" ? 1 : -1;
  const verb = status.side === "long" ? "Buy" : "Sell";

  if (status.kind === "exit") {
    return (
      <Panel title="If you are already in">
        <dl className="divide-y divide-line">
          <Row label="Stop that was hit" strong>{formatPrice(status.stop!)}</Row>
          <Row label="Price now">{formatPrice(market.price)}</Row>
        </dl>
        <p className="mt-3 text-sm text-soft">
          A stop order at your broker should already have closed this. If you had none, the rule&apos;s answer is to close it
          now. Not in? Wait for the next breakout.
        </p>
      </Panel>
    );
  }

  if (status.kind === "hold") {
    return (
      <Panel title="If you are already in">
        <dl className="divide-y divide-line">
          <Row label="Rule entered at">{formatPrice(status.position!.entry)}</Row>
          <Row label="Price now">{formatPrice(market.price)}</Row>
          <Row label="Keep the stop at" strong>{formatPrice(status.stop!)}</Row>
        </dl>
        <p className="mt-3 text-sm text-soft">
          The stop follows {STOP_ATR} average ranges behind the best close and never moves back. Not in? Wait for the next
          breakout: late entries were not part of the test.
        </p>
      </Panel>
    );
  }

  const ready = status.kind === "enter";
  const entry = ready ? market.price : status.trigger!;
  const stop = ready ? status.stop! : entry - dir * STOP_ATR * status.atr;
  const size = fx ? sizePosition({ ...account, entry, stop, costPercent, quoteToAccount: fx.rate }) : null;
  const open = journal.some((t) => t.symbol === symbol && t.interval === interval && !t.closed);

  const practise = () => {
    if (!size) return;
    const trade = newTrade({ symbol, interval, side: status.side, entry, stop, costPercent, risk: size.priceRisk, currency: account.currency });
    journalStore.set([trade, ...journal]);
    setJustAdded(true);
  };

  return (
    <Panel title={ready ? "Trade plan" : "Plan if it triggers"}>
      <dl className="divide-y divide-line">
        <Row label={ready ? `${verb} near` : `${verb} after a close ${dir > 0 ? "above" : "below"}`} strong>{formatPrice(entry)}</Row>
        <Row label="Stop" strong>{formatPrice(stop)}</Row>
        <Row label="Distance to stop">{formatPercent((stop / entry - 1) * 100)}</Row>
        <Row label="Take profit">None. Trail the stop</Row>
        {size && (
          <>
            <Row label="Size">{formatUnits(size.units)} {config.market === "index" ? "× index" : config.base}</Row>
            <Row label="Position value">{formatMoney(size.value, account.currency)}</Row>
            <Row label="Planned loss at the stop">{formatMoney(size.risk, account.currency)}</Row>
          </>
        )}
      </dl>

      {fxError && <p className="mt-2 text-sm text-soft">Size needs the {config.quote} exchange rate, which did not load.</p>}
      {size && size.leverage > 1 && (
        <p className="mt-2 rounded-lg bg-raised p-3 text-sm">
          This position is {size.leverage.toFixed(1)}× your balance, so it needs borrowed money. A price gap could lose more
          than planned.
        </p>
      )}

      <p className="mt-3 text-sm text-soft">
        Sized for {formatMoney(account.balance, account.currency)} at {account.riskPercent}% risk, costs included.{" "}
        <button type="button" onClick={onEditAccount} className="text-ink underline underline-offset-2">Change</button>
      </p>

      {ready && (
        <>
          <button
            type="button"
            onClick={practise}
            disabled={!size || open}
            className="mt-4 w-full rounded-lg bg-act px-4 py-2.5 font-semibold text-ground hover:brightness-110 disabled:bg-raised disabled:text-soft"
          >
            {open ? (justAdded ? "Added to your journal" : "Already in your journal") : "Practise this trade"}
          </button>
          <p className="mt-2 text-xs text-soft">Practice only. This app never places orders.</p>
        </>
      )}
    </Panel>
  );
}
