import type {
  Client,
  ClientMetrics,
  EffectiveInvoiceStatus,
  Invoice,
  InvoiceItem,
  InvoiceWithItems,
  Payment,
  Summary,
} from "@/types/db";
import { effectiveStatus, isIssued } from "@/lib/invoices/status";
import { balanceOf } from "@/lib/invoices/calculate";
import { monthKey } from "@/lib/utils/dates";

export interface ReportFilters {
  from?: string;
  to?: string;
  clientId?: string;
  status?: string;
  currency?: string;
}

function inRange(date: string, from?: string, to?: string): boolean {
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

export function filterInvoices(
  invoices: InvoiceWithItems[],
  filters: ReportFilters,
): InvoiceWithItems[] {
  return invoices.filter((invoice) => {
    if (!inRange(invoice.issue_date, filters.from, filters.to)) return false;
    if (filters.clientId && invoice.client_id !== filters.clientId) return false;
    if (filters.status && effectiveStatus(invoice) !== filters.status) return false;
    if (filters.currency && invoice.currency !== filters.currency) return false;
    return true;
  });
}

export function summarise(
  invoices: Invoice[],
  clients: Client[],
  payments: Payment[],
  now = new Date(),
): Summary {
  const issued = invoices.filter(isIssued);
  const invoiced = sum(issued.map((i) => i.total));
  const paid = sum(payments.map((p) => p.amount));
  const outstanding = sum(issued.map((i) => balanceOf(i.total, i.amount_paid)));
  const overdue = issued.filter((i) => effectiveStatus(i) === "overdue");

  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const thisYear = String(now.getFullYear());

  return {
    invoiceCount: invoices.filter((i) => i.status !== "cancelled").length,
    invoiced,
    paid,
    outstanding,
    overdueCount: overdue.length,
    overdueAmount: sum(overdue.map((i) => balanceOf(i.total, i.amount_paid))),
    clientCount: clients.filter((c) => !c.archived).length,
    revenueThisMonth: sum(
      payments.filter((p) => monthKey(p.payment_date) === thisMonth).map((p) => p.amount),
    ),
    revenueThisYear: sum(
      payments.filter((p) => (p.payment_date || "").slice(0, 4) === thisYear).map((p) => p.amount),
    ),
  };
}

export function sum(values: number[]): number {
  return Math.round(values.reduce((acc, v) => acc + Math.round((Number(v) || 0) * 100), 0)) / 100;
}

export interface MonthPoint {
  key: string;
  label: string;
  invoiced: number;
  paid: number;
  count: number;
}

export function monthlySeries(
  invoices: Invoice[],
  payments: Payment[],
  months = 12,
  now = new Date(),
): MonthPoint[] {
  const points: MonthPoint[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    points.push({
      key,
      label: date.toLocaleString("en-GB", { month: "short" }),
      invoiced: 0,
      paid: 0,
      count: 0,
    });
  }
  const index = new Map(points.map((p) => [p.key, p]));
  for (const invoice of invoices.filter(isIssued)) {
    const point = index.get(monthKey(invoice.issue_date));
    if (point) {
      point.invoiced += invoice.total;
      point.count += 1;
    }
  }
  for (const payment of payments) {
    const point = index.get(monthKey(payment.payment_date));
    if (point) point.paid += payment.amount;
  }
  return points.map((p) => ({
    ...p,
    invoiced: Math.round(p.invoiced * 100) / 100,
    paid: Math.round(p.paid * 100) / 100,
  }));
}

export function yearlySeries(
  invoices: Invoice[],
  payments: Payment[],
  years = 5,
  now = new Date(),
): { year: string; invoiced: number; paid: number }[] {
  const result: { year: string; invoiced: number; paid: number }[] = [];
  for (let i = years - 1; i >= 0; i -= 1) {
    const year = String(now.getFullYear() - i);
    result.push({
      year,
      invoiced: sum(
        invoices.filter((inv) => isIssued(inv) && inv.issue_date.slice(0, 4) === year).map((i) => i.total),
      ),
      paid: sum(
        payments.filter((p) => (p.payment_date || "").slice(0, 4) === year).map((p) => p.amount),
      ),
    });
  }
  return result;
}

export function statusDistribution(
  invoices: Invoice[],
): { status: string; label: string; count: number; amount: number }[] {
  const buckets = new Map<string, { count: number; amount: number }>();
  for (const invoice of invoices) {
    const status = effectiveStatus(invoice);
    const bucket = buckets.get(status) ?? { count: 0, amount: 0 };
    bucket.count += 1;
    bucket.amount += invoice.total;
    buckets.set(status, bucket);
  }
  const order = ["draft", "sent", "partially_paid", "paid", "overdue", "cancelled"];
  const labels: Record<string, string> = {
    draft: "Draft",
    sent: "Sent",
    partially_paid: "Partially paid",
    paid: "Paid",
    overdue: "Overdue",
    cancelled: "Cancelled",
  };
  return order
    .filter((status) => buckets.has(status))
    .map((status) => ({
      status,
      label: labels[status],
      count: buckets.get(status)!.count,
      amount: Math.round(buckets.get(status)!.amount * 100) / 100,
    }));
}

export function revenueByClient(
  invoices: Invoice[],
  clients: Client[],
): { clientId: string; name: string; invoiced: number; paid: number; outstanding: number }[] {
  return clients
    .map((client) => {
      const mine = invoices.filter((i) => i.client_id === client.id && isIssued(i));
      const invoiced = sum(mine.map((i) => i.total));
      const paid = sum(mine.map((i) => i.amount_paid));
      return {
        clientId: client.id,
        name: client.company_name || client.name,
        invoiced,
        paid,
        outstanding: sum(mine.map((i) => balanceOf(i.total, i.amount_paid))),
      };
    })
    .filter((row) => row.invoiced > 0)
    .sort((a, b) => b.invoiced - a.invoiced);
}

export function revenueByService(
  invoices: InvoiceWithItems[],
): { service: string; total: number; quantity: number; count: number }[] {
  const map = new Map<string, { total: number; quantity: number; count: number }>();
  for (const invoice of invoices.filter(isIssued)) {
    for (const item of invoice.items) {
      const key = (item.description || "Other").trim();
      const bucket = map.get(key) ?? { total: 0, quantity: 0, count: 0 };
      bucket.total += item.line_total;
      bucket.quantity += item.quantity;
      bucket.count += 1;
      map.set(key, bucket);
    }
  }
  return [...map.entries()]
    .map(([service, v]) => ({
      service,
      total: Math.round(v.total * 100) / 100,
      quantity: v.quantity,
      count: v.count,
    }))
    .sort((a, b) => b.total - a.total);
}

export function clientMetrics(
  clientId: string,
  invoices: InvoiceWithItems[],
  payments: Payment[],
): ClientMetrics {
  const mine = invoices.filter((i) => i.client_id === clientId && i.status !== "cancelled");
  return {
    invoiceCount: mine.length,
    totalInvoiced: sum(mine.filter(isIssued).map((i) => i.total)),
    totalPaid: sum(payments.filter((p) => p.client_id === clientId).map((p) => p.amount)),
    outstanding: sum(mine.filter(isIssued).map((i) => balanceOf(i.total, i.amount_paid))),
    lastInvoiceDate:
      mine.length > 0
        ? mine.map((i) => i.issue_date).sort((a, b) => b.localeCompare(a))[0]
        : null,
  };
}

export function itemSubtotal(item: Pick<InvoiceItem, "quantity" | "unit_price">): number {
  return Math.round(item.quantity * item.unit_price * 100) / 100;
}

export type { EffectiveInvoiceStatus };
