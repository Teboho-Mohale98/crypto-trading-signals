"use client";

import { useState, type PointerEvent } from "react";

import { Panel, Stat, toneOf } from "@/components/ui";
import { formatDate, formatMultiple, formatPrice } from "@/lib/format";
import type { Interval, SymbolAnalysis, Trade } from "@/lib/types";

const W = 640;
const H = 180;
const PAD = { top: 10, right: 8, bottom: 10, left: 52 };

function EquityCurve({ trades, interval }: { trades: Trade[]; interval: Interval }) {
  const [at, setAt] = useState<number | null>(null);
  const totals = [0];
  for (const t of trades) totals.push(totals[totals.length - 1] + t.multiple);
  const min = Math.min(...totals);
  const max = Math.max(...totals);
  const span = max - min || 1;
  const x = (i: number) => PAD.left + (i / (totals.length - 1)) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + ((max - v) / span) * (H - PAD.top - PAD.bottom);
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100].find((s) => span / s <= 4) ?? 200;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) ticks.push(v);

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * (totals.length - 1));
    setAt(Math.min(totals.length - 1, Math.max(1, i)));
  };
  const i = at !== null && at < totals.length ? at : totals.length - 1;

  return (
    <figure className="max-w-4xl">
      <figcaption className="mb-2 text-sm text-soft">
        Running total after {i} {i === 1 ? "trade" : "trades"}, {formatDate(trades[i - 1].exitTime, interval)}:{" "}
        <span className="font-medium text-ink tabular-nums">{formatMultiple(totals[i])}</span> the amount risked per trade
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-pan-y"
        role="img"
        aria-label={`Running total of ${trades.length} trades, ending at ${formatMultiple(totals[totals.length - 1])} the amount risked per trade`}
        onPointerMove={move}
        onPointerLeave={() => setAt(null)}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke={v === 0 ? "#6f7b80" : "#293034"} />
            <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" className="text-[20px] sm:text-[12px]" fill="#a7b0ac">{v}×</text>
          </g>
        ))}
        <polyline
          points={totals.map((v, k) => `${x(k)},${y(v)}`).join(" ")}
          fill="none"
          stroke="#8fb4d9"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {at !== null && <line x1={x(i)} x2={x(i)} y1={PAD.top} y2={H - PAD.bottom} stroke="#6f7b80" />}
        <circle cx={x(i)} cy={y(totals[i])} r="4.5" fill="#8fb4d9" stroke="#15191b" strokeWidth="2" />
      </svg>
    </figure>
  );
}

export function RecordPanel({ analysis }: { analysis: SymbolAnalysis }) {
  const { performance: p, trades, interval } = analysis;
  return (
    <Panel title="How the rule did on this chart" aside={`Since ${formatDate(analysis.historyFrom)}, after costs`}>
      {trades.length === 0 ? (
        <p className="text-sm text-soft">No finished trades in the loaded history.</p>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Average per trade" value={formatMultiple(p.expectancy)} note="of the amount risked" />
            <Stat label="Trades won" value={`${p.winRate.toFixed(0)}%`} note={`of ${p.trades}`} />
            <Stat label="Typical win / loss" value={`${p.avgWin.toFixed(1)}× / ${Math.abs(p.avgLoss).toFixed(1)}×`} />
            <Stat label="Deepest drop" value={formatMultiple(-p.maxDrawdown, 1)} note="from a previous high" />
          </div>
          <EquityCurve trades={trades} interval={interval} />
          {p.trades < 30 && (
            <p className="mt-3 text-sm text-soft">
              {p.trades} {p.trades === 1 ? "trade is" : "trades are"} too few to judge one instrument. Rely on the market-wide
              test instead.
            </p>
          )}
          <details className="mt-4">
            <summary className="text-sm font-medium">All {trades.length} trades</summary>
            <div className="mt-2 max-h-80 overflow-auto">
              <table className="w-full text-sm tabular-nums">
                <thead className="sticky top-0 bg-panel text-left text-soft">
                  <tr>
                    {["Entered", "Side", "Entry", "Exit", "Result"].map((h, k) => (
                      <th key={h} className={`py-2 pr-4 font-normal ${k > 1 ? "text-right" : ""}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...trades].reverse().map((t) => (
                    <tr key={t.entryTime} className="border-t border-line">
                      <td className="py-1.5 pr-4 whitespace-nowrap">{formatDate(t.entryTime, interval)}</td>
                      <td className="pr-4">{t.side === "long" ? "Buy" : "Sell"}</td>
                      <td className="pr-4 text-right">{formatPrice(t.entry)}</td>
                      <td className="pr-4 text-right">{formatPrice(t.exit)}</td>
                      <td className={`pr-4 text-right ${toneOf(t.multiple)}`}>{formatMultiple(t.multiple)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </Panel>
  );
}
