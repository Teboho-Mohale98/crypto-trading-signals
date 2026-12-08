import type { Interval } from "@/lib/types";

export function priceDecimals(value: number): number {
  const v = Math.abs(value);
  if (v >= 1000) return 2;
  if (v >= 20) return 3;
  if (v >= 0.1) return 5;
  return 6;
}

export function formatPrice(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: priceDecimals(value) });
}

const sign = (value: number) => (value > 0 ? "+" : value < 0 ? "−" : "");

export function formatPercent(value: number, decimals = 2): string {
  return `${sign(value)}${Math.abs(value).toFixed(decimals)}%`;
}

/** A result as a multiple of the amount risked, e.g. "+1.40×". */
export function formatMultiple(value: number, decimals = 2): string {
  return `${sign(value)}${Math.abs(value).toFixed(decimals)}×`;
}

export function formatMoney(value: number, currency: string, signed = false): string {
  const text = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: Math.abs(value) >= 1000 ? 0 : 2,
  }).format(Math.abs(value));
  return `${signed ? sign(value) : value < 0 ? "−" : ""}${text}`;
}

export function formatUnits(value: number): string {
  return value.toLocaleString("en-US", { maximumSignificantDigits: value >= 1000 ? 6 : 4 });
}

export function formatDate(timestamp: number, interval: Interval = "1d"): string {
  return new Date(timestamp).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    ...(interval === "1d" ? { year: "numeric" } : { hour: "2-digit", minute: "2-digit" }),
  });
}
