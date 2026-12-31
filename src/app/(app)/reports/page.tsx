"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { BarChart3, Download, Printer, Receipt, Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceStatusBadge } from "@/components/invoices/invoice-status-badge";
import { ClientRevenueChart, RevenueChart, StatusChart } from "@/components/dashboard/charts";
import { StatCard } from "@/components/dashboard/stat-card";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalQuery } from "@/hooks/use-local-query";
import { getSettings, listClients, listInvoices, listPayments } from "@/lib/offline/repo";
import {
  filterInvoices,
  monthlySeries,
  revenueByClient,
  revenueByService,
  statusDistribution,
  sum,
  summarise,
  yearlySeries,
} from "@/lib/reports/stats";
import { formatCurrency } from "@/lib/utils/money";
import { formatDate } from "@/lib/utils/dates";
import { downloadCsv } from "@/lib/utils/csv";
import { effectiveStatus, PAYMENT_METHOD_LABELS } from "@/lib/invoices/status";
import type { Client, InvoiceWithItems, Payment, UserSettings } from "@/types/db";

interface Data {
  invoices: InvoiceWithItems[];
  clients: Client[];
  payments: Payment[];
  settings: UserSettings | null;
}

export default function ReportsPage() {
  const { user } = useAuth();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [clientId, setClientId] = useState("");
  const [status, setStatus] = useState("");
  const [currency, setCurrency] = useState("");

  const { data, loading } = useLocalQuery<Data>(
    async () => {
      if (!user) return { invoices: [], clients: [], payments: [], settings: null };
      const [invoices, clients, payments, settings] = await Promise.all([
        listInvoices(user.id),
        listClients(user.id),
        listPayments(user.id),
        getSettings(user.id),
      ]);
      return { invoices, clients, payments, settings };
    },
    [user?.id],
    { invoices: [], clients: [], payments: [], settings: null },
  );

  const defaultCurrency = data.settings?.default_currency ?? "EUR";

  const filteredInvoices = useMemo(
    () => filterInvoices(data.invoices, { from, to, clientId, status, currency }),
    [data.invoices, from, to, clientId, status, currency],
  );

  // A status filter applies to invoices, so payments are limited to those
  // invoices as well; otherwise "Collected" would include unrelated payments.
  const statusInvoiceIds = useMemo(() => {
    if (!status) return null;
    return new Set(
      data.invoices.filter((invoice) => effectiveStatus(invoice) === status).map((invoice) => invoice.id),
    );
  }, [data.invoices, status]);

  const filteredPayments = useMemo(() => {
    return data.payments.filter((payment) => {
      if (from && payment.payment_date < from) return false;
      if (to && payment.payment_date > to) return false;
      if (clientId && payment.client_id !== clientId) return false;
      if (currency && payment.currency !== currency) return false;
      if (statusInvoiceIds && !statusInvoiceIds.has(payment.invoice_id)) return false;
      return true;
    });
  }, [data.payments, from, to, clientId, currency, statusInvoiceIds]);

  const summary = useMemo(
    () => summarise(filteredInvoices, data.clients, filteredPayments),
    [filteredInvoices, data.clients, filteredPayments],
  );

  const monthly = useMemo(
    () => monthlySeries(filteredInvoices, filteredPayments, 12),
    [filteredInvoices, filteredPayments],
  );
  const yearly = useMemo(
    () => yearlySeries(filteredInvoices, filteredPayments, 5),
    [filteredInvoices, filteredPayments],
  );
  const byClient = useMemo(
    () => revenueByClient(filteredInvoices, data.clients),
    [filteredInvoices, data.clients],
  );
  const byService = useMemo(() => revenueByService(filteredInvoices), [filteredInvoices]);
  const statuses = useMemo(() => statusDistribution(filteredInvoices), [filteredInvoices]);

  const clientsById = useMemo(
    () => new Map(data.clients.map((client) => [client.id, client])),
    [data.clients],
  );

  const exportInvoices = () => {
    const rows: (string | number)[][] = [
      [
        "Invoice number",
        "Client",
        "Issue date",
        "Due date",
        "Status",
        "Currency",
        "Subtotal",
        "Discount",
        "Taxable",
        "VAT",
        "Total",
        "Paid",
        "Balance",
      ],
      ...filteredInvoices.map((invoice) => {
        const client = clientsById.get(invoice.client_id);
        return [
          invoice.invoice_number,
          client?.name || "",
          invoice.issue_date,
          invoice.due_date,
          invoice.status,
          invoice.currency,
          invoice.subtotal,
          invoice.discount_amount,
          invoice.taxable_amount,
          invoice.tax_amount,
          invoice.total,
          invoice.amount_paid,
          invoice.balance_due,
        ];
      }),
    ];
    downloadCsv(`invoices-${new Date().toISOString().slice(0, 10)}.csv`, rows);
    toast.success("Invoice CSV downloaded");
  };

  const exportPayments = () => {
    const rows: (string | number)[][] = [
      ["Payment date", "Invoice", "Client", "Method", "Reference", "Currency", "Amount", "Notes"],
      ...filteredPayments.map((payment) => {
        const client = clientsById.get(payment.client_id);
        const invoice = data.invoices.find((item) => item.id === payment.invoice_id);
        return [
          payment.payment_date,
          invoice?.invoice_number ?? "",
          client?.name || "",
          PAYMENT_METHOD_LABELS[payment.method] ?? payment.method,
          payment.reference,
          payment.currency,
          payment.amount,
          payment.notes,
        ];
      }),
    ];
    downloadCsv(`payments-${new Date().toISOString().slice(0, 10)}.csv`, rows);
    toast.success("Payment CSV downloaded");
  };

  return (
    <div>
      <div className="no-print">
        <PageHeader
          eyebrow="Insights"
          title="Reports"
          description="Invoiced value and money actually received, clearly separated."
          actions={
            <>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print
              </Button>
              <Button variant="outline" size="sm" onClick={exportInvoices}>
                <Download className="h-4 w-4" /> Invoices CSV
              </Button>
              <Button size="sm" onClick={exportPayments}>
                <Download className="h-4 w-4" /> Payments CSV
              </Button>
            </>
          }
        />
      </div>

      <Card className="no-print mb-4">
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="From" htmlFor="from">
            <Input id="from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field label="To" htmlFor="to">
            <Input id="to" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </Field>
          <Field label="Client" htmlFor="client">
            <Select id="client" value={clientId} onChange={(event) => setClientId(event.target.value)}>
              <option value="">All clients</option>
              {data.clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status" htmlFor="status">
            <Select id="status" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="sent">Sent</option>
              <option value="partially_paid">Partially paid</option>
              <option value="paid">Paid</option>
              <option value="overdue">Overdue</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </Field>
          <Field label="Currency" htmlFor="currency">
            <Select id="currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
              <option value="">All currencies</option>
              {[...new Set(data.invoices.map((invoice) => invoice.currency))].map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </Select>
          </Field>
        </CardContent>
      </Card>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard loading={loading} label="Invoiced" value={formatCurrency(summary.invoiced, defaultCurrency)} icon={Receipt} />
        <StatCard loading={loading} label="Collected" value={formatCurrency(sum(filteredPayments.map((p) => p.amount)), defaultCurrency)} icon={Wallet} tone="success" />
        <StatCard loading={loading} label="Outstanding" value={formatCurrency(summary.outstanding, defaultCurrency)} icon={BarChart3} tone="warning" />
        <StatCard loading={loading} label="Invoices" value={String(filteredInvoices.length)} icon={Receipt} tone="brand" />
      </div>

      {loading ? (
        <Skeleton className="h-80 w-full" />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-3">
            <RevenueChart monthly={monthly} yearly={yearly} currency={defaultCurrency} />
            <StatusChart data={statuses} currency={defaultCurrency} />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <ClientRevenueChart data={byClient} currency={defaultCurrency} />
            <Card>
              <CardHeader>
                <CardTitle>Revenue by service</CardTitle>
              </CardHeader>
              <CardContent>
                {byService.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No services invoiced in this range.</p>
                ) : (
                  <ul className="space-y-2">
                    {byService.slice(0, 8).map((row) => (
                      <li key={row.service} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="truncate">{row.service}</span>
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(row.total, defaultCurrency)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{
                              width: `${Math.max(
                                (row.total / (byService[0]?.total || 1)) * 100,
                                4,
                              )}%`,
                            }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Payment history</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {filteredPayments.length === 0 ? (
                <p className="px-6 pb-6 text-sm text-muted-foreground">No payments in this range.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Invoice</TableHead>
                      <TableHead className="hidden sm:table-cell">Client</TableHead>
                      <TableHead className="hidden md:table-cell">Method</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPayments.map((payment) => {
                      const client = clientsById.get(payment.client_id);
                      const invoice = data.invoices.find((item) => item.id === payment.invoice_id);
                      return (
                        <TableRow key={payment.id}>
                          <TableCell className="text-sm">{formatDate(payment.payment_date)}</TableCell>
                          <TableCell className="font-medium">{invoice?.invoice_number ?? "—"}</TableCell>
                          <TableCell className="hidden text-sm sm:table-cell">
                            {client?.name || "—"}
                          </TableCell>
                          <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                            {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatCurrency(payment.amount, payment.currency)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Invoice register</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {filteredInvoices.length === 0 ? (
                <p className="px-6 pb-6 text-sm text-muted-foreground">No invoices in this range.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Invoice</TableHead>
                      <TableHead className="hidden sm:table-cell">Client</TableHead>
                      <TableHead className="hidden md:table-cell">Issued</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="hidden text-right sm:table-cell">Balance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredInvoices.map((invoice) => (
                      <TableRow key={invoice.id}>
                        <TableCell>
                          <a href={`/invoice?id=${invoice.id}`} className="font-medium hover:text-primary">
                            {invoice.invoice_number}
                          </a>
                        </TableCell>
                        <TableCell className="hidden max-w-[180px] truncate text-sm sm:table-cell">
                          {clientsById.get(invoice.client_id)?.name || "—"}
                        </TableCell>
                        <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                          {formatDate(invoice.issue_date)}
                        </TableCell>
                        <TableCell>
                          <InvoiceStatusBadge invoice={invoice} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrency(invoice.total, invoice.currency)}
                        </TableCell>
                        <TableCell className="hidden text-right tabular-nums sm:table-cell">
                          {formatCurrency(invoice.balance_due, invoice.currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
