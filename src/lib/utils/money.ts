import type { Currency } from "@/types/db";

export const CURRENCIES: { code: Currency; label: string }[] = [
  { code: "EUR", label: "Euro (€)" },
  { code: "USD", label: "US Dollar ($)" },
  { code: "GBP", label: "British Pound (£)" },
  { code: "SEK", label: "Swedish Krona (kr)" },
  { code: "NOK", label: "Norwegian Krone (kr)" },
  { code: "DKK", label: "Danish Krone (kr)" },
  { code: "CHF", label: "Swiss Franc (CHF)" },
  { code: "CAD", label: "Canadian Dollar (C$)" },
  { code: "AUD", label: "Australian Dollar (A$)" },
  { code: "BDT", label: "Bangladeshi Taka (৳)" },
];

/** Convert a decimal amount to integer cents, avoiding float drift. */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

/** Convert integer cents back to a decimal amount. */
export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

/** Round a decimal amount to 2 places using half-up semantics on cents. */
export function roundMoney(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100) / 100;
}

/** Multiply two decimals and round to cents. */
export function multiplyMoney(a: number, b: number): number {
  return fromCents(Math.round((toCents(a) * b) / 100));
}

/** Normalise any numeric input (including Postgres numeric strings). */
export function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function formatCurrency(
  amount: number,
  currency: Currency | string = "EUR",
  opts: { compact?: boolean; locale?: string } = {},
): string {
  const value = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(opts.locale ?? "en-IE", {
      style: "currency",
      currency: currency || "EUR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
      notation: opts.compact ? "compact" : "standard",
    }).format(value);
  } catch {
    return `${currency} ${roundMoney(value).toFixed(2)}`;
  }
}

/** Simple currency symbol for tight spaces. */
export function currencySymbol(currency: string = "EUR"): string {
  try {
    const parts = new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency,
    }).formatToParts(0);
    return parts.find((p) => p.type === "currency")?.value ?? currency;
  } catch {
    return currency;
  }
}

/** Sum a list of decimal amounts safely. */
export function sumMoney(values: number[]): number {
  return fromCents(values.reduce((acc, v) => acc + toCents(v), 0));
}

export function formatPercent(value: number): string {
  return `${roundMoney(value)}%`;
}
