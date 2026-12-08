import { toneOf } from "@/components/ui";
import { evidenceFor } from "@/lib/evidence";
import { formatDate, formatMultiple, formatPercent } from "@/lib/format";
import { INTERVALS, MARKETS } from "@/lib/symbols";
import type { Interval, Market, PeriodStats, Side } from "@/lib/types";

const CELLS = MARKETS.flatMap((market) =>
  INTERVALS.flatMap((interval) =>
    (["long", "short"] as Side[]).map((side) => {
      const cell = evidenceFor(market.value, interval.value);
      return { key: `${market.value}${interval.value}${side}`, market, interval, side, cell, result: cell[side] };
    }),
  ),
);
const PASSED = CELLS.filter((c) => c.result.passed);

function Period({ p }: { p: PeriodStats }) {
  return (
    <td className="py-2 pr-4 text-right whitespace-nowrap">
      <span className={toneOf(p.expectancy)}>{formatMultiple(p.expectancy)}</span>{" "}
      <span className="text-soft">of {p.trades.toLocaleString("en-US")}</span>
    </td>
  );
}

export function EvidenceView({ onOpen }: { onOpen: (market: Market, interval: Interval) => void }) {
  return (
    <div className="mx-auto max-w-4xl space-y-8 py-4">
      <div className="max-w-2xl space-y-3">
        <h1 className="text-2xl font-semibold">Where this rule has worked, and where it hasn&apos;t</h1>
        <p className="text-soft">
          One rule runs everywhere: buy when a candle closes above the highest price of the previous 20, if price is also
          above its 200 average. Exit on a trailing stop. Shorts are the mirror image. It was replayed over every instrument
          in each market with trading costs taken off.
        </p>
        <p className="text-soft">
          History is split in two. A combination passes only if trades averaged at least 0.10× the amount risked in both
          parts, with 100 or more trades in each and two years of data. The app shows setups only where it passed.
        </p>
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{PASSED.length} of {CELLS.length} passed</h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {PASSED.map((c) => (
            <li key={c.key} className="flex flex-col rounded-xl bg-panel p-4">
              <h3 className="font-semibold">{c.market.label}, {c.interval.label}, {c.side === "long" ? "buying" : "selling"}</h3>
              <dl className="mt-3 flex-1 space-y-1.5 text-sm tabular-nums [&_dt]:text-soft [&>div]:flex [&>div]:justify-between">
                <div><dt>Total return</dt><dd>{formatPercent(c.result.portfolio.returnPercent, 0)}</dd></div>
                <div><dt>Worst drop</dt><dd>{formatPercent(-c.result.portfolio.drawdownPercent, 0)}</dd></div>
                <div><dt>Just holding</dt><dd>{formatPercent(c.cell.holdPercent, 0)}</dd></div>
                <div><dt>Trades won</dt><dd>{c.result.later.winRate.toFixed(0)}%</dd></div>
              </dl>
              <p className="mt-3 text-xs text-soft">Since {formatDate(c.cell.split)}, risking 1% per trade, up to 5 open.</p>
              <button
                type="button"
                onClick={() => onOpen(c.market.value, c.interval.value)}
                className="mt-3 rounded-lg bg-raised px-3 py-2 text-sm font-medium hover:bg-line"
              >
                See these charts
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="max-w-2xl">
        <h2 className="mb-2 text-lg font-semibold">Read this before using real money</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-soft">
          <li>Most trades lose. The average depends on a few large winners, so skipping trades can remove the profit.</li>
          <li>Crypto results are flattering: the coins tested are ones that survived and are still popular today.</li>
          <li>Coins move together. Five open crypto trades behave much like one big one.</li>
          <li>Worst drop counts finished trades only. The drop while trades are open can be deeper.</li>
          <li>Overnight financing on leveraged accounts is not included and can erase a small edge.</li>
          <li>Markets change. Expect live results to be worse than these, and possibly negative.</li>
        </ul>
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Every result</h2>
        <p className="mb-3 text-sm text-soft">Average result per trade as a multiple of the amount risked, and number of trades.</p>
        <div className="overflow-x-auto rounded-xl bg-panel px-4 py-2">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-soft">
              <tr>
                <th className="py-2 pr-4 font-normal">Market</th>
                <th className="pr-4 font-normal">Chart</th>
                <th className="pr-4 font-normal">Side</th>
                <th className="pr-4 text-right font-normal">Earlier part</th>
                <th className="pr-4 text-right font-normal">Later part</th>
                <th className="font-normal">Verdict</th>
              </tr>
            </thead>
            <tbody>
              {CELLS.map((c) => (
                <tr key={c.key} className="border-t border-line">
                  <td className="py-2 pr-4">{c.market.label}</td>
                  <td className="pr-4 whitespace-nowrap">{c.interval.label}</td>
                  <td className="pr-4">{c.side === "long" ? "Buy" : "Sell"}</td>
                  <Period p={c.result.earlier} />
                  <Period p={c.result.later} />
                  <td className={c.result.passed ? "font-semibold" : "text-soft"}>{c.result.passed ? "Passed" : "Failed"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
