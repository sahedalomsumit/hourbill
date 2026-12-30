import { describe, expect, it } from "vitest";
import { effectiveStatus, statusAfterPayment, isIssued } from "@/lib/invoices/status";
import { addDaysISO } from "@/lib/utils/dates";
import type { Invoice } from "@/types/db";

function invoice(overrides: Partial<Invoice> = {}): Pick<
  Invoice,
  "status" | "due_date" | "balance_due" | "total" | "amount_paid"
> {
  return {
    status: "sent",
    due_date: addDaysISO(new Date().toISOString().slice(0, 10), 7),
    total: 100,
    amount_paid: 0,
    balance_due: 100,
    ...overrides,
  };
}

describe("invoice status", () => {
  it("keeps drafts as drafts", () => {
    expect(effectiveStatus(invoice({ status: "draft" }))).toBe("draft");
  });

  it("marks past-due unpaid invoices as overdue", () => {
    expect(
      effectiveStatus(
        invoice({ due_date: addDaysISO(new Date().toISOString().slice(0, 10), -1) }),
      ),
    ).toBe("overdue");
  });

  it("does not mark paid invoices overdue", () => {
    expect(
      effectiveStatus(
        invoice({
          status: "paid",
          amount_paid: 100,
          balance_due: 0,
          due_date: addDaysISO(new Date().toISOString().slice(0, 10), -10),
        }),
      ),
    ).toBe("paid");
  });

  it("treats a zero balance as paid even if the stored status lags", () => {
    expect(effectiveStatus(invoice({ amount_paid: 100, balance_due: 0 }))).toBe("paid");
  });

  it("reports partial payments", () => {
    expect(effectiveStatus(invoice({ amount_paid: 40, balance_due: 60, status: "partially_paid" }))).toBe(
      "partially_paid",
    );
  });

  it("moves status forward after payments", () => {
    expect(statusAfterPayment(100, 100, "sent")).toBe("paid");
    expect(statusAfterPayment(100, 40, "sent")).toBe("partially_paid");
    expect(statusAfterPayment(100, 0, "draft")).toBe("draft");
  });

  it("never counts drafts as issued revenue", () => {
    expect(isIssued({ status: "draft" })).toBe(false);
    expect(isIssued({ status: "cancelled" })).toBe(false);
    expect(isIssued({ status: "sent" })).toBe(true);
  });
});
