"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CreditCard, Pencil, Plus, Search, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { PaymentFormDialog } from "@/components/payments/payment-form-dialog";
import { StatCard } from "@/components/dashboard/stat-card";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalQuery } from "@/hooks/use-local-query";
import { deletePayment, listClients, listInvoices, listPayments } from "@/lib/offline/repo";
import { PAYMENT_METHOD_LABELS } from "@/lib/invoices/status";
import { sum } from "@/lib/reports/stats";
import { formatCurrency } from "@/lib/utils/money";
import { formatDate, monthKey } from "@/lib/utils/dates";
import type { Client, Invoice, Payment } from "@/types/db";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Data {
  payments: Payment[];
  invoices: Invoice[];
  clients: Client[];
}

export default function PaymentsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(params.get("new") === "1");
  const [editing, setEditing] = useState<Payment | null>(null);
  const [deleting, setDeleting] = useState<Payment | null>(null);

  const { data, loading } = useLocalQuery<Data>(
    async () => {
      if (!user) return { payments: [], invoices: [], clients: [] };
      const [payments, invoices, clients] = await Promise.all([
        listPayments(user.id),
        listInvoices(user.id),
        listClients(user.id),
      ]);
      return { payments, invoices, clients };
    },
    [user?.id],
    { payments: [], invoices: [], clients: [] },
  );

  const invoiceById = useMemo(
    () => new Map(data.invoices.map((invoice) => [invoice.id, invoice])),
    [data.invoices],
  );
  const clientById = useMemo(
    () => new Map(data.clients.map((client) => [client.id, client])),
    [data.clients],
  );

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return data.payments.filter((payment) => {
      if (method !== "all" && payment.method !== method) return false;
      if (!query) return true;
      const invoice = invoiceById.get(payment.invoice_id);
      const client = clientById.get(payment.client_id);
      return [
        invoice?.invoice_number,
        client?.name,
        client?.company_name,
        payment.reference,
        payment.notes,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [data.payments, search, method, invoiceById, clientById]);

  const total = sum(data.payments.map((p) => p.amount));
  const thisMonth = monthKey(new Date().toISOString().slice(0, 10));
  const monthTotal = sum(
    data.payments.filter((p) => monthKey(p.payment_date) === thisMonth).map((p) => p.amount),
  );
  const yearTotal = sum(
    data.payments
      .filter((p) => (p.payment_date || "").slice(0, 4) === String(new Date().getFullYear()))
      .map((p) => p.amount),
  );

  const closeDialog = (open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      setEditing(null);
      if (params.get("new")) router.replace("/payments");
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Cash flow"
        title="Payments"
        description="Every payment received, linked to the invoice it settles."
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> Record payment
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard label="Total received" value={formatCurrency(total, "EUR")} icon={Wallet} tone="success" loading={loading} />
        <StatCard label="This month" value={formatCurrency(monthTotal, "EUR")} icon={CreditCard} loading={loading} />
        <StatCard label="This year" value={formatCurrency(yearTotal, "EUR")} icon={CreditCard} tone="brand" loading={loading} />
      </div>

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search invoice, client or reference…"
                aria-label="Search payments"
                className="pl-8"
              />
            </div>
            <Select
              value={method}
              onChange={(event) => setMethod(event.target.value)}
              aria-label="Filter by payment method"
              className="sm:w-[180px]"
            >
              <option value="all">All methods</option>
              {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>

          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title={search || method !== "all" ? "No matching payments" : "No payments yet"}
              description={
                search || method !== "all"
                  ? "Try clearing the filters."
                  : "Record your first payment to start tracking cash flow."
              }
              action={
                !search && method === "all" ? (
                  <Button
                    onClick={() => {
                      setEditing(null);
                      setDialogOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" /> Record payment
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="space-y-2 sm:hidden">
                {rows.map((payment) => {
                  const invoice = invoiceById.get(payment.invoice_id);
                  const client = clientById.get(payment.client_id);
                  return (
                    <div
                      key={payment.id}
                      className="rounded-lg border border-border/70 bg-muted/20 p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          {invoice ? (
                            <Link
                              href={`/invoice?id=${invoice.id}`}
                              className="font-medium hover:text-primary"
                            >
                              {invoice.invoice_number}
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">Payment</span>
                          )}
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {client ? client.name || "—" : "—"} · {formatDate(payment.payment_date)}
                          </p>
                          {payment.reference ? (
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {payment.reference}
                            </p>
                          ) : null}
                        </div>
                        <p className="shrink-0 text-sm font-semibold text-success tabular-nums">
                          +{formatCurrency(payment.amount, payment.currency)}
                        </p>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                        <Badge variant="neutral">
                          {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
                        </Badge>
                        <div className="flex items-center gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Edit payment"
                            onClick={() => {
                              setEditing(payment);
                              setDialogOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Delete payment"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleting(payment)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Invoice</TableHead>
                  <TableHead className="hidden md:table-cell">Client</TableHead>
                  <TableHead className="hidden lg:table-cell">Method</TableHead>
                  <TableHead className="hidden xl:table-cell">Reference</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="w-[90px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((payment) => {
                  const invoice = invoiceById.get(payment.invoice_id);
                  const client = clientById.get(payment.client_id);
                  return (
                    <TableRow key={payment.id}>
                      <TableCell className="whitespace-nowrap text-sm">
                        {formatDate(payment.payment_date)}
                      </TableCell>
                      <TableCell>
                        {invoice ? (
                          <Link href={`/invoice?id=${invoice.id}`} className="font-medium hover:text-primary">
                            {invoice.invoice_number}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-sm">
                        {client ? (
                          <Link href={`/client?id=${client.id}`} className="hover:text-primary">
                            {client.name}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        <Badge variant="neutral">
                          {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden xl:table-cell max-w-[180px] truncate text-sm text-muted-foreground">
                        {payment.reference || "—"}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-success tabular-nums">
                        +{formatCurrency(payment.amount, payment.currency)}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Edit payment"
                            onClick={() => {
                              setEditing(payment);
                              setDialogOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Delete payment"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleting(payment)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <PaymentFormDialog open={dialogOpen} onOpenChange={closeDialog} payment={editing} />

      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this payment?</AlertDialogTitle>
            <AlertDialogDescription>
              The payment record will be removed and the invoice balance restored. The invoice number
              and its history stay unchanged.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              destructive
              onClick={async () => {
                if (!deleting) return;
                await deletePayment(deleting.id);
                toast.success("Payment deleted");
                setDeleting(null);
              }}
            >
              Delete payment
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
