import { describe, expect, it } from "vitest";
import { addDaysISO } from "@/lib/utils/dates";
import { summarise, monthlySeries, statusDistribution, clientMetrics } from "@/lib/reports/stats";
import { toCsv } from "@/lib/utils/csv";
import type { Client, InvoiceWithItems, Payment } from "@/types/db";

const client: Client = {
  id: "c1",
  user_id: "u1",
  name: "Acme",
  company_name: "Acme Oy",
  email: "a@b.c",
  phone: "",
  address_line1: "",
  address_line2: "",
  city: "",
  postal_code: "",
  country: "",
  vat_number: "",
  website: "",
  notes: "",
  archived: false,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  version: 1,
  deleted_at: null,
};

function makeInvoice(overrides: Partial<InvoiceWithItems> = {}): InvoiceWithItems {
  return {
    id: "i1",
    user_id: "u1",
    invoice_number: "INV-2026-001",
    client_id: "c1",
    issue_date: "2026-01-10",
    due_date: "2026-01-24",
    currency: "EUR",
    status: "sent",
    payment_terms: "14 days",
    reference: "",
    purchase_order: "",
    notes: "",
    terms: "",
    discount_type: "none",
    discount_value: 0,
    tax_treatment: "standard",
    subtotal: 100,
    discount_amount: 0,
    taxable_amount: 100,
    tax_amount: 0,
    total: 100,
    amount_paid: 0,
    balance_due: 100,
    sent_at: null,
    paid_at: null,
    cancelled_at: null,
    archived: false,
    credit_note_for: null,
    pdf_path: null,
    last_emailed_at: null,
    created_at: "2026-01-10T00:00:00Z",
    updated_at: "2026-01-10T00:00:00Z",
    version: 1,
    deleted_at: null,
    items: [],
    ...overrides,
  };
}

const invoice = makeInvoice();
const payment: Payment = {
  id: "p1",
  user_id: "u1",
  invoice_id: "i1",
  client_id: "c1",
  payment_date: "2026-01-20",
  amount: 40,
  currency: "EUR",
  method: "bank_transfer",
  reference: "",
  notes: "",
  created_at: "2026-01-20T00:00:00Z",
  updated_at: "2026-01-20T00:00:00Z",
  version: 1,
  deleted_at: null,
};

describe("report statistics", () => {
  it("separates invoiced value from payments received", () => {
    const summary = summarise([invoice], [client], [payment], new Date(2026, 0, 25));
    expect(summary.invoiced).toBe(100);
    expect(summary.paid).toBe(40);
    expect(summary.outstanding).toBe(100);
    expect(summary.invoiceCount).toBe(1);
    expect(summary.clientCount).toBe(1);
  });

  it("excludes drafts and cancelled invoices from issued revenue", () => {
    const draft = makeInvoice({ id: "i2", status: "draft", total: 500 });
    const cancelled = makeInvoice({ id: "i3", status: "cancelled", total: 500 });
    const summary = summarise([draft, cancelled], [client], [], new Date(2026, 0, 25));
    expect(summary.invoiced).toBe(0);
    // Drafts are still invoices; only issued revenue is excluded.
    expect(summary.invoiceCount).toBe(1);
  });

  it("builds a 12 month series", () => {
    const series = monthlySeries([invoice], [payment], 12, new Date(2026, 0, 25));
    expect(series).toHaveLength(12);
    expect(series[series.length - 1].invoiced).toBe(100);
    expect(series[series.length - 1].paid).toBe(40);
  });

  it("groups by live status", () => {
    const overdue = makeInvoice({
      id: "i4",
      status: "sent",
      due_date: "2020-01-01",
    });
    const future = makeInvoice({ id: "i5", due_date: addDaysISO(new Date().toISOString().slice(0, 10), 10) });
    const distribution = statusDistribution([future, overdue]);
    expect(distribution.find((row) => row.status === "overdue")?.count).toBe(1);
  });

  it("computes client metrics", () => {
    const metrics = clientMetrics("c1", [invoice], [payment]);
    expect(metrics.invoiceCount).toBe(1);
    expect(metrics.totalInvoiced).toBe(100);
    expect(metrics.outstanding).toBe(100);
    expect(metrics.lastInvoiceDate).toBe("2026-01-10");
  });

  it("escapes CSV cells", () => {
    const csv = toCsv([
      ["Name", "Note"],
      ["Acme, Oy", 'Says "hi"'],
    ]);
    expect(csv).toContain('"Acme, Oy"');
    expect(csv).toContain('"Says ""hi"""');
  });
});
