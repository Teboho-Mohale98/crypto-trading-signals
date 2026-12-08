"use client";

import { useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";

import { formatDate, formatPrice, priceDecimals } from "@/lib/format";
import type { Candle, SymbolAnalysis } from "@/lib/types";

const UP = "#3fb68b";
const DOWN = "#e5695b";
const ACT = "#e8c060";
const TREND = "#8fb4d9";
const CHANNEL = "#6f7b80";

// The chart library draws in UTC, so shift to the visitor's clock.
const toTime = (ms: number) => Math.floor(ms / 1000 - new Date(ms).getTimezoneOffset() * 60) as UTCTimestamp;

const line = (values: (number | null)[], candles: Candle[]) =>
  values.flatMap((v, i) => (v === null || !candles[i] ? [] : [{ time: toTime(candles[i].t), value: v }]));

interface Parts {
  chart: IChartApi;
  candles: ISeriesApi<"Candlestick">;
  trend: ISeriesApi<"Line">;
  channel: ISeriesApi<"Line">;
  volume: ISeriesApi<"Histogram"> | null;
  rsi: ISeriesApi<"Line"> | null;
  markers: ISeriesMarkersPluginApi<Time>;
  lines: IPriceLine[];
}

export function PriceChart({ analysis }: { analysis: SymbolAnalysis }) {
  const box = useRef<HTMLDivElement>(null);
  const parts = useRef<Parts | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [showVolume, setShowVolume] = useState(false);
  const [showRsi, setShowRsi] = useState(false);

  const { candles, series, status, trades, testedSides, interval } = analysis;
  const hasVolume = candles.some((c) => c.v > 0);
  const volumeOn = showVolume && hasVolume;
  const decimals = priceDecimals(candles[candles.length - 1].c);

  useEffect(() => {
    if (!box.current) return;
    const chart = createChart(box.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#a7b0ac",
        fontFamily: getComputedStyle(document.body).fontFamily,
        fontSize: 11,
        panes: { separatorColor: "#293034" },
      },
      grid: { vertLines: { visible: false }, horzLines: { color: "#1e2427" } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: interval !== "1d", rightOffset: 4 },
      // Let a vertical swipe scroll the page on phones.
      handleScroll: { vertTouchDrag: false },
    });
    const quiet = { priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false } as const;
    const priceFormat = { type: "price", precision: decimals, minMove: 10 ** -decimals } as const;
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: UP,
      downColor: DOWN,
      wickUpColor: UP,
      wickDownColor: DOWN,
      borderVisible: false,
      priceLineVisible: false,
      priceFormat,
    });
    const trend = chart.addSeries(LineSeries, { ...quiet, color: TREND, lineWidth: 2, priceFormat });
    const channel = chart.addSeries(LineSeries, { ...quiet, color: CHANNEL, lineWidth: 1, priceFormat });
    let pane = 0;
    const volume = volumeOn
      ? chart.addSeries(HistogramSeries, { ...quiet, color: CHANNEL, priceFormat: { type: "volume" } }, ++pane)
      : null;
    const rsi = showRsi ? chart.addSeries(LineSeries, { ...quiet, color: TREND, lineWidth: 2 }, ++pane) : null;
    for (const price of [30, 70]) {
      rsi?.createPriceLine({ price, color: CHANNEL, lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: true, title: "" });
    }
    chart.panes().forEach((p, i) => p.setStretchFactor(i === 0 ? 4 : 1));
    chart.subscribeCrosshairMove((e) => setHover(e.logical === undefined || !e.point ? null : Math.round(e.logical)));
    parts.current = {
      chart, candles: candleSeries, trend, channel, volume, rsi, markers: createSeriesMarkers(candleSeries), lines: [],
    };
    return () => {
      parts.current = null;
      chart.remove();
    };
  }, [analysis.symbol, interval, decimals, volumeOn, showRsi]);

  useEffect(() => {
    const p = parts.current;
    if (!p) return;
    const first = p.candles.data().length === 0;
    p.candles.setData(candles.map((c) => ({ time: toTime(c.t), open: c.o, high: c.h, low: c.l, close: c.c })));
    p.trend.setData(line(series.trend, candles));
    p.channel.setData(line(status.side === "long" ? series.channelHigh : series.channelLow, candles));
    p.volume?.setData(candles.map((c) => ({ time: toTime(c.t), value: c.v })));
    p.rsi?.setData(line(series.rsi, candles));

    const from = candles[0].t;
    const entries = [...trades, ...(status.position ? [status.position] : [])];
    const marks: SeriesMarker<Time>[] = [
      ...entries
        .filter((t) => t.entryTime >= from)
        .map((t) => ({
          time: toTime(t.entryTime),
          position: t.side === "long" ? ("belowBar" as const) : ("aboveBar" as const),
          shape: t.side === "long" ? ("arrowUp" as const) : ("arrowDown" as const),
          color: ACT,
        })),
      ...trades
        .filter((t) => t.exitTime >= from)
        .map((t) => ({
          time: toTime(t.exitTime),
          position: t.side === "long" ? ("aboveBar" as const) : ("belowBar" as const),
          shape: "circle" as const,
          color: t.multiple > 0 ? UP : DOWN,
          size: 0.6,
        })),
    ];
    p.markers.setMarkers(marks.sort((a, b) => Number(a.time) - Number(b.time)));

    p.lines.forEach((l) => p.candles.removePriceLine(l));
    p.lines = [];
    if (testedSides.length > 0) {
      const add = (price: number | null, color: string, title: string) => {
        if (price !== null) p.lines.push(p.candles.createPriceLine({ price, color, title, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true }));
      };
      add(status.trigger, ACT, status.side === "long" ? "Buy above" : "Sell below");
      add(status.stop, DOWN, "Stop");
    }
    // Only frame the chart once, so a refresh never undoes the reader's zoom.
    if (first) p.chart.timeScale().setVisibleLogicalRange({ from: candles.length - 130, to: candles.length + 4 });
  }, [candles, series, status, trades, testedSides, interval, decimals, volumeOn, showRsi]);

  const shown = candles[hover ?? -1] ?? candles[candles.length - 1];
  const toggle = (on: boolean, set: (v: boolean) => void, label: string) => (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => set(!on)}
      className={`rounded-md px-2 py-1 ${on ? "bg-raised text-ink" : "text-soft hover:text-ink"}`}
    >
      {label}
    </button>
  );

  return (
    <figure>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-soft">
        <p className="flex flex-wrap gap-x-3 tabular-nums">
          <span>{formatDate(shown.t, interval)}</span>
          {(["o", "h", "l", "c"] as const).map((k, i) => (
            <span key={k}>
              {["Open", "High", "Low", "Close"][i]} <span className="text-ink">{formatPrice(shown[k])}</span>
            </span>
          ))}
        </p>
        <div className="flex gap-1">
          {hasVolume && toggle(showVolume, setShowVolume, "Volume")}
          {toggle(showRsi, setShowRsi, "RSI")}
        </div>
      </div>
      <div ref={box} className="h-[320px] sm:h-[420px]" role="img" aria-label={`Price chart, ${candles.length} candles`} />
      <figcaption className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-soft">
        <span className="inline-flex items-center gap-1.5"><i className="h-0.5 w-4" style={{ background: TREND }} />200 average</span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-px w-4" style={{ background: CHANNEL }} />
          20-candle {status.side === "long" ? "high" : "low"}
        </span>
        <span className="inline-flex items-center gap-1.5"><span style={{ color: ACT }}>{status.side === "long" ? "↑" : "↓"}</span>Rule entered</span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2 rounded-full" style={{ background: UP }} />Exit with profit
          <i className="ml-2 size-2 rounded-full" style={{ background: DOWN }} />Exit with loss
        </span>
      </figcaption>
    </figure>
  );
}
