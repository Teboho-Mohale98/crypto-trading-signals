export interface SizingInput {
  balance: number;
  riskPercent: number;
  entry: number;
  stop: number;
  costPercent: number;
  /** Value of one unit of the instrument's quote currency in account currency. */
  quoteToAccount: number;
}

export interface Sizing {
  /** Amount lost if the stop fills at its price, costs included. */
  risk: number;
  /** The part of `risk` that is price movement; trade multiples are measured against it. */
  priceRisk: number;
  units: number;
  value: number;
  /** Position value divided by balance. Above 1 needs borrowed money. */
  leverage: number;
}

export function sizePosition(p: SizingInput): Sizing | null {
  const perUnit = (Math.abs(p.entry - p.stop) + (p.costPercent / 100) * p.entry) * p.quoteToAccount;
  if (!(p.balance > 0) || !(p.riskPercent > 0) || !(perUnit > 0) || !Number.isFinite(perUnit)) return null;
  const risk = (p.balance * p.riskPercent) / 100;
  const units = risk / perUnit;
  const value = units * p.entry * p.quoteToAccount;
  const priceRisk = units * Math.abs(p.entry - p.stop) * p.quoteToAccount;
  return { risk, priceRisk, units, value, leverage: value / p.balance };
}
