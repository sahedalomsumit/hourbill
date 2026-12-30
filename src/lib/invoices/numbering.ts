/**
 * Invoice numbering.
 *
 * Format tokens:
 *   {prefix}   → configuration prefix (default "INV")
 *   {year}     → four digit year
 *   {seq}      → sequence, unpadded
 *   {seq:N}    → sequence, zero padded to N digits
 */

export const DEFAULT_NUMBER_FORMAT = "{prefix}-{year}-{seq:3}";

export function formatInvoiceNumber(
  prefix: string,
  year: number,
  sequence: number,
  format = DEFAULT_NUMBER_FORMAT,
): string {
  const safePrefix = (prefix || "INV").trim().toUpperCase();
  const pattern = format && format.includes("{seq") ? format : DEFAULT_NUMBER_FORMAT;
  return pattern
    .replace(/\{prefix\}/g, safePrefix)
    .replace(/\{year\}/g, String(year))
    .replace(/\{seq:(\d+)\}/g, (_m, width: string) =>
      String(sequence).padStart(Number(width) || 1, "0"),
    )
    .replace(/\{seq\}/g, String(sequence));
}

export function invoiceYear(dateISO: string): number {
  const year = Number((dateISO || "").slice(0, 4));
  return Number.isFinite(year) && year > 1900 ? year : new Date().getFullYear();
}

/** Extract the numeric tail of an invoice number, used when seeding sequences. */
export function sequenceFromNumber(invoiceNumber: string): number {
  const match = invoiceNumber.match(/(\d+)\s*$/);
  return match ? Number(match[1]) : 0;
}

export function isValidInvoiceNumberFormat(format: string): boolean {
  return typeof format === "string" && format.includes("{seq");
}

export function previewInvoiceNumber(
  prefix: string,
  year: number,
  sequence: number,
  format?: string,
): string {
  return formatInvoiceNumber(prefix, year, sequence, format);
}
