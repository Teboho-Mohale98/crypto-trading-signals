import assert from "node:assert/strict";
import test from "node:test";

import { aggregate, closedOnly, foldLiveTick } from "@/lib/candles";
import { advance, type JournalTrade } from "@/lib/journal";
import { sizePosition } from "@/lib/sizing";
import { computeInputs, currentStatus, multipleAt, replay, stopFill, trail } from "@/lib/strategy";
import type { Candle, Interval, OpenTrade, Side, Status } from "@/lib/types";
import { verdictOf } from "@/lib/verdict";

const HOUR = 3_600_000;

/** Seeded random walk, so failures reproduce. */
function walk(n: number, seed = 7, drift = 0.0004): Candle[] {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let p = 100;
  return Array.from({ length: n }, (_, i) => {
    const o = p;
    p *= 1 + drift + (rnd() - 0.5) * 0.02;
    return { t: i * HOUR, o, h: Math.max(o, p) * (1 + rnd() * 0.004), l: Math.min(o, p) * (1 - rnd() * 0.004), c: p, v: 1 };
  });
}

const long: OpenTrade = { side: "long", entryTime: 0, entry: 100, initialStop: 90, stop: 90, best: 100 };

test("later candles never change earlier trades", () => {
  const all = walk(1500);
  const full = replay(all, computeInputs(all), ["long", "short"], 0.1).trades;
  assert.ok(full.length > 5);
  for (const cut of [700, 1000, 1300]) {
    const part = all.slice(0, cut);
    const seen = replay(part, computeInputs(part), ["long", "short"], 0.1).trades;
    assert.deepEqual(seen, full.slice(0, seen.length));
  }
});

test("entries fill at the open after the signal", () => {
  const all = walk(1500);
  const byTime = new Map(all.map((c) => [c.t, c]));
  for (const t of replay(all, computeInputs(all), ["long"], 0).trades) assert.equal(t.entry, byTime.get(t.entryTime)!.o);
});

test("a pending signal becomes a position on the next candle", () => {
  const all = walk(1500);
  const x = computeInputs(all);
  const first = replay(all, x, ["long"], 0).trades[0];
  const at = all.findIndex((c) => c.t === first.entryTime);
  const before = all.slice(0, at);
  const bx = computeInputs(before);
  const run = replay(before, bx, ["long"], 0);
  assert.equal(run.pending, "long");
  assert.equal(currentStatus(before, bx, run, ["long"], before[at - 1].c).kind, "enter");
});

test("a stopped position reads as exit, during the candle and after it closes", () => {
  const all = walk(1500);
  const trade = replay(all, computeInputs(all), ["long"], 0).trades[2];
  const at = all.findIndex((c) => c.t === trade.exitTime);
  const statusOf = (part: Candle[], price: number) => {
    const x = computeInputs(part);
    return currentStatus(part, x, replay(part, x, ["long"], 0), ["long"], price);
  };
  const before = all.slice(0, at);
  assert.equal(statusOf(before, before[at - 1].c).kind, "hold");
  assert.equal(statusOf(before, trade.exit * 0.999).kind, "exit");
  assert.equal(statusOf(all.slice(0, at + 1), all[at].c).kind, "exit");
  assert.notEqual(statusOf(all.slice(0, at + 2), all[at + 1].c).kind, "exit");
});

test("verdicts follow the evidence", () => {
  const status = { side: "long", kind: "enter" } as Status;
  const of = (symbol: string, interval: Interval, testedSides: Side[], kind: Status["kind"] = "enter") =>
    verdictOf({ symbol, interval, testedSides, status: { ...status, kind } });
  assert.equal(of("BTCUSDT", "1d", ["long"]), "Strong buy");
  assert.equal(of("BTCUSDT", "4h", ["long"]), "Buy");
  assert.equal(of("^GSPC", "1d", ["long"]), "Buy");
  assert.equal(of("^GSPC", "1d", ["long"], "exit"), "Sell");
  assert.equal(of("EURCAD=X", "15m", []), "No trade");
});

test("the wait trigger is exactly the level that fires an entry", () => {
  const all = walk(1500);
  let checked = 0;
  for (let n = 400; n < 1400; n += 7) {
    const part = all.slice(0, n);
    const x = computeInputs(part);
    const run = replay(part, x, ["long"], 0);
    const price = part[n - 1].c;
    const status = currentStatus(part, x, run, ["long"], price);
    if (status.kind !== "wait") continue;
    const close = status.trigger! * 1.001;
    const next = [...part, { t: n * HOUR, o: price, h: Math.max(price, close), l: Math.min(price, close), c: close, v: 1 }];
    assert.equal(replay(next, computeInputs(next), ["long"], 0).pending, "long");
    checked++;
  }
  assert.ok(checked > 10);
});

test("a gap through the stop fills at the open, not the stop", () => {
  assert.equal(stopFill(long, { t: 0, o: 85, h: 88, l: 84, c: 86, v: 0 }), 85);
  assert.equal(stopFill(long, { t: 0, o: 95, h: 96, l: 89, c: 91, v: 0 }), 90);
  assert.equal(stopFill(long, { t: 0, o: 95, h: 96, l: 91, c: 92, v: 0 }), null);
});

test("the trailing stop only tightens", () => {
  const up = trail(long, 120, 2);
  assert.equal(up.stop, 114);
  assert.equal(trail(up, 115, 10).stop, 114);
});

test("costs are charged against the result", () => {
  assert.equal(multipleAt(long, 110, 0), 1);
  assert.equal(multipleAt(long, 110, 1), 0.9);
  assert.equal(multipleAt({ side: "short", entry: 100, initialStop: 110 }, 90, 0), 1);
});

test("forming candles are dropped", () => {
  const c = walk(5);
  assert.equal(closedOnly(c, "1h", "crypto", 4 * HOUR + 1).length, 4);
  assert.equal(closedOnly(c, "1h", "crypto", 5 * HOUR).length, 5);
});

test("an index day counts as closed after its session", () => {
  const day = [{ t: 0, o: 1, h: 1, l: 1, c: 1, v: 0 }];
  assert.equal(closedOnly(day, "1d", "index", 9 * HOUR).length, 0);
  assert.equal(closedOnly(day, "1d", "index", 10 * HOUR).length, 1);
  assert.equal(closedOnly(day, "1d", "forex", 10 * HOUR).length, 0);
});

test("aggregation and live tick folding keep the extremes", () => {
  const c = walk(8);
  const [a] = aggregate(c, 4 * HOUR);
  assert.equal(a.h, Math.max(...c.slice(0, 4).map((z) => z.h)));
  assert.equal(a.c, c[3].c);
  const folded = foldLiveTick([...c, { t: 7 * HOUR + 60_000, o: 1, h: 999, l: 1, c: 5, v: 0 }], HOUR);
  assert.equal(folded.length, 8);
  assert.equal(folded[7].h, 999);
  assert.equal(folded[7].o, c[7].o);
});

test("position size loses exactly the chosen risk at the stop", () => {
  const s = sizePosition({ balance: 10000, riskPercent: 1, entry: 100, stop: 90, costPercent: 1, quoteToAccount: 18 })!;
  assert.equal(s.risk, 100);
  assert.ok(Math.abs(s.units * (10 + 1) * 18 - 100) < 1e-9);
  assert.ok(Math.abs(s.priceRisk * multipleAt(long, 90, 1) + 100) < 1e-9);
  assert.equal(sizePosition({ balance: 0, riskPercent: 1, entry: 1, stop: 0.5, costPercent: 0, quoteToAccount: 1 }), null);
});

test("practice trades ignore candles before the entry, then stop out once", () => {
  const c = walk(60, 3, 0);
  const trade: JournalTrade = {
    side: "long", entry: 100, initialStop: 50, stop: 50, best: 100, entryTime: 40 * HOUR + 5,
    id: "a", symbol: "X", interval: "1h", costPercent: 0, risk: 1, currency: "ZAR", lastPrice: 100, checkedThrough: 0, closed: null,
  };
  const earlier = c.map((z, i) => (i === 39 ? { ...z, l: 1 } : z));
  assert.equal(advance(trade, earlier.slice(0, 41), 100).closed, null);
  const crash = c.map((z, i) => (i === 45 ? { ...z, l: 1 } : z));
  const done = advance(trade, crash, 100);
  assert.equal(done.closed?.how, "stop");
  assert.equal(done.closed?.time, 45 * HOUR);
  assert.deepEqual(advance(done, crash, 100), done);
  assert.deepEqual(advance(advance(trade, c.slice(0, 50), 100), c, 100), advance(trade, c, 100));
});
