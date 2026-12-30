import { describe, expect, it } from "vitest";
import {
  formatInvoiceNumber,
  invoiceYear,
  isValidInvoiceNumberFormat,
  sequenceFromNumber,
} from "@/lib/invoices/numbering";

describe("invoice numbering", () => {
  it("formats the default INV-YYYY-NNN pattern", () => {
    expect(formatInvoiceNumber("INV", 2026, 1)).toBe("INV-2026-001");
    expect(formatInvoiceNumber("INV", 2026, 12)).toBe("INV-2026-012");
    expect(formatInvoiceNumber("INV", 2026, 1234)).toBe("INV-2026-1234");
  });

  it("supports custom formats and padding widths", () => {
    expect(formatInvoiceNumber("ACME", 2026, 7, "{prefix}/{year}/{seq:5}")).toBe("ACME/2026/00007");
    expect(formatInvoiceNumber("NO", 2026, 7, "{seq}")).toBe("7");
  });

  it("uppercases prefixes and falls back to INV", () => {
    expect(formatInvoiceNumber("acme", 2026, 3)).toBe("ACME-2026-003");
    expect(formatInvoiceNumber("", 2026, 3)).toBe("INV-2026-003");
  });

  it("extracts the sequence from an existing number", () => {
    expect(sequenceFromNumber("INV-2026-042")).toBe(42);
    expect(sequenceFromNumber("INV/2026/00042")).toBe(42);
    expect(sequenceFromNumber("NO-NUMBER")).toBe(0);
  });

  it("derives the year from the issue date", () => {
    expect(invoiceYear("2027-01-15")).toBe(2027);
    expect(invoiceYear("")).toBe(new Date().getFullYear());
  });

  it("validates number formats", () => {
    expect(isValidInvoiceNumberFormat("{prefix}-{year}-{seq:3}")).toBe(true);
    expect(isValidInvoiceNumberFormat("static")).toBe(false);
  });
});
