import { describe, expect, it } from "vitest";
import {
  balanceOf,
  calculateInvoiceTotals,
  calculateLine,
} from "@/lib/invoices/calculate";

describe("invoice calculations", () => {
  it("calculates simple line totals", () => {
    const line = calculateLine({ quantity: 10, unit_price: 30, tax_rate: 25.5 });
    expect(line.line_subtotal).toBe(300);
    expect(line.line_tax).toBe(76.5);
    expect(line.line_total).toBe(376.5);
  });

  it("handles fractional quantities without float drift", () => {
    const line = calculateLine({ quantity: 1.5, unit_price: 33.32, tax_rate: 0 });
    expect(line.line_subtotal).toBe(49.98);
    expect(line.line_total).toBe(49.98);
  });

  it("rounds half cents consistently", () => {
    const line = calculateLine({ quantity: 1, unit_price: 0.005, tax_rate: 0 });
    expect(line.line_subtotal).toBe(0.01);
  });

  it("computes subtotal, VAT and total for multiple lines", () => {
    const totals = calculateInvoiceTotals(
      [
        { quantity: 10, unit_price: 30, tax_rate: 25.5 },
        { quantity: 20, unit_price: 30, tax_rate: 25.5 },
      ],
      "none",
      0,
      "standard",
    );
    expect(totals.subtotal).toBe(900);
    expect(totals.tax_amount).toBe(229.5);
    expect(totals.total).toBe(1129.5);
  });

  it("applies a percentage discount across lines and keeps the sum exact", () => {
    const totals = calculateInvoiceTotals(
      [
        { quantity: 1, unit_price: 100, tax_rate: 24 },
        { quantity: 1, unit_price: 50, tax_rate: 0 },
      ],
      "percentage",
      10,
      "standard",
    );
    expect(totals.discount_amount).toBe(15);
    expect(totals.taxable_amount).toBe(135);
    expect(totals.lines.reduce((acc, l) => acc + l.discount_share, 0)).toBe(15);
    expect(totals.tax_amount).toBe(21.6);
    expect(totals.total).toBe(156.6);
  });

  it("caps a fixed discount at the subtotal", () => {
    const totals = calculateInvoiceTotals(
      [{ quantity: 1, unit_price: 100, tax_rate: 0 }],
      "fixed",
      500,
      "standard",
    );
    expect(totals.discount_amount).toBe(100);
    expect(totals.total).toBe(0);
  });

  it("never charges VAT for reverse charge invoices", () => {
    const totals = calculateInvoiceTotals(
      [{ quantity: 24, unit_price: 30, tax_rate: 24 }],
      "none",
      0,
      "reverse_charge",
    );
    expect(totals.tax_amount).toBe(0);
    expect(totals.total).toBe(720);
  });

  it("handles mixed VAT rates", () => {
    const totals = calculateInvoiceTotals(
      [
        { quantity: 1, unit_price: 100, tax_rate: 25.5 },
        { quantity: 1, unit_price: 100, tax_rate: 0 },
        { quantity: 1, unit_price: 100, tax_rate: 10 },
      ],
      "none",
      0,
      "standard",
    );
    expect(totals.tax_amount).toBe(35.5);
    expect(totals.total).toBe(335.5);
  });

  it("produces zero totals for an empty invoice", () => {
    const totals = calculateInvoiceTotals([], "none", 0, "standard");
    expect(totals.subtotal).toBe(0);
    expect(totals.total).toBe(0);
  });

  it("never returns a negative balance", () => {
    expect(balanceOf(100, 120)).toBe(0);
    expect(balanceOf(100, 40)).toBe(60);
  });
});
