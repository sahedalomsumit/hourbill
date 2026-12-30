import type { Invoice, InvoiceStatus } from "@/types/db";
import { balanceOf } from "@/lib/invoices/calculate";
import { isPastDate } from "@/lib/utils/dates";

export const INVOICE_STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  sent: "Sent",
  partially_paid: "Partially paid",
  paid: "Paid",
  overdue: "Overdue",
  cancelled: "Cancelled",
};

/** "overdue" is derived, never stored, so it can flip automatically. */
export function effectiveStatus(
  invoice: Pick<Invoice, "status" | "due_date" | "balance_due" | "total" | "amount_paid">,
): InvoiceStatus | "overdue" {
  if (invoice.status === "cancelled" || invoice.status === "draft") return invoice.status;
  const balance = balanceOf(invoice.total, invoice.amount_paid);
  if (invoice.status === "paid" || (balance <= 0 && invoice.total > 0)) return "paid";
  if (isPastDate(invoice.due_date) && balance > 0) return "overdue";
  if (invoice.status === "partially_paid" || invoice.amount_paid > 0) return "partially_paid";
  return invoice.status;
}

export function isIssued(invoice: Pick<Invoice, "status">): boolean {
  return invoice.status !== "draft" && invoice.status !== "cancelled";
}

/** Drafts and cancelled invoices never count as revenue. */
export function countsAsRevenue(invoice: Pick<Invoice, "status">): boolean {
  return isIssued(invoice);
}

export function statusAfterPayment(
  total: number,
  paid: number,
  current: InvoiceStatus,
): InvoiceStatus {
  if (current === "cancelled" || current === "draft") return current;
  const balance = balanceOf(total, paid);
  if (balance <= 0) return "paid";
  if (paid > 0) return "partially_paid";
  return current === "partially_paid" || current === "paid" ? "sent" : current;
}

export function statusTone(
  status: InvoiceStatus | "overdue",
): "neutral" | "info" | "success" | "warning" | "danger" {
  switch (status) {
    case "draft":
      return "neutral";
    case "sent":
      return "info";
    case "partially_paid":
      return "warning";
    case "paid":
      return "success";
    case "overdue":
      return "danger";
    case "cancelled":
      return "neutral";
    default:
      return "neutral";
  }
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  bank_transfer: "Bank transfer",
  cash: "Cash",
  paypal: "PayPal",
  wise: "Wise",
  other: "Other",
};
