import { differenceInCalendarDays, format, isValid, parseISO } from "date-fns";

export const ISO_DATE = "yyyy-MM-dd";

export function todayISO(): string {
  return format(new Date(), ISO_DATE);
}

export function toISODate(value: Date | string | null | undefined): string {
  if (!value) return "";
  if (typeof value === "string") {
    const parsed = parseISO(value);
    return isValid(parsed) ? format(parsed, ISO_DATE) : value.slice(0, 10);
  }
  return isValid(value) ? format(value, ISO_DATE) : "";
}

export function addDaysISO(iso: string, days: number): string {
  const base = iso ? parseISO(iso) : new Date();
  if (!isValid(base)) return todayISO();
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return format(next, ISO_DATE);
}

export function formatDate(iso: string | null | undefined, pattern = "d MMM yyyy"): string {
  if (!iso) return "—";
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, pattern) : "—";
}

export function formatDateTime(iso: string | null | undefined): string {
  return formatDate(iso, "d MMM yyyy, HH:mm");
}

export function daysUntil(iso: string): number {
  const parsed = parseISO(iso);
  if (!isValid(parsed)) return 0;
  return differenceInCalendarDays(parsed, new Date());
}

export function isPastDate(iso: string): boolean {
  return daysUntil(iso) < 0;
}

export function monthKey(iso: string): string {
  return (iso || "").slice(0, 7);
}

export function monthLabel(key: string): string {
  const parsed = parseISO(`${key}-01`);
  return isValid(parsed) ? format(parsed, "MMM yyyy") : key;
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = parseISO(iso);
  if (!isValid(date)) return "—";
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.round(diffMs / 60000);
  if (Math.abs(minutes) < 1) return "just now";
  if (Math.abs(minutes) < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return `${days}d ago`;
  return formatDate(iso);
}

export function nowISO(): string {
  return new Date().toISOString();
}
