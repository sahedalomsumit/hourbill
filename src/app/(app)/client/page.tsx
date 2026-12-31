"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  FilePlus2,
  FileText,
  Globe,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Receipt,
  Trash2,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AvatarInitial } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ClientFormDialog } from "@/components/clients/client-form-dialog";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalQuery } from "@/hooks/use-local-query";
import { deleteClient, listClients, listInvoices, listPayments } from "@/lib/offline/repo";
import { clientMetrics } from "@/lib/reports/stats";
import { effectiveStatus, INVOICE_STATUS_LABELS, PAYMENT_METHOD_LABELS, statusTone } from "@/lib/invoices/status";
import { formatCurrency } from "@/lib/utils/money";
import { formatDate } from "@/lib/utils/dates";
import type { Client, InvoiceWithItems, Payment } from "@/types/db";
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
  client: Client | null;
  invoices: InvoiceWithItems[];
  payments: Payment[];
}

function ClientDetailPageContent() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const { user } = useAuth();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { data, loading } = useLocalQuery<Data>(
    async () => {
      if (!user) return { client: null, invoices: [], payments: [] };
      const [clients, invoices, payments] = await Promise.all([
        listClients(user.id),
        listInvoices(user.id),
        listPayments(user.id),
      ]);
      return {
        client: clients.find((c) => c.id === id) ?? null,
        invoices: invoices.filter((i) => i.client_id === id),
        payments: payments.filter((p) => p.client_id === id),
      };
    },
    [user?.id, id],
    { client: null, invoices: [], payments: [] },
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!data.client) {
    return (
      <Card>
        <CardContent className="space-y-4 py-14 text-center">
          <p className="font-semibold">Client not found</p>
          <p className="text-sm text-muted-foreground">
            It may have been deleted on another device.
          </p>
          <Button asChild>
            <Link href="/clients">Back to clients</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const client = data.client;
  const metrics = clientMetrics(client.id, data.invoices, data.payments);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const result = await deleteClient(client.id);
      if (!result.ok) {
        toast.error(result.reason ?? "Could not delete client");
      } else {
        toast.success("Client deleted");
        router.push("/clients");
      }
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => router.push("/clients")}>
          <ArrowLeft className="h-4 w-4" /> Clients
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="text-sm font-medium">{client.name || client.company_name}</span>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:p-6">
          <AvatarInitial label={client.name || client.company_name} size="lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight">
                {client.name || client.company_name}
              </h1>
            </div>
            {client.company_name ? (
              <p className="text-sm text-muted-foreground">{client.company_name}</p>
            ) : null}
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
              {client.email ? (
                <a href={`mailto:${client.email}`} className="flex items-center gap-1.5 hover:text-foreground">
                  <Mail className="h-3.5 w-3.5" /> {client.email}
                </a>
              ) : null}
              {client.phone ? (
                <a href={`tel:${client.phone}`} className="flex items-center gap-1.5 hover:text-foreground">
                  <Phone className="h-3.5 w-3.5" /> {client.phone}
                </a>
              ) : null}
              {client.website ? (
                <a
                  href={client.website.startsWith("http") ? client.website : `https://${client.website}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 hover:text-foreground"
                >
                  <Globe className="h-3.5 w-3.5" /> {client.website.replace(/^https?:\/\//, "")}
                </a>
              ) : null}
              {client.city || client.country ? (
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" /> {[client.city, client.country].filter(Boolean).join(", ")}
                </span>
              ) : null}
              {client.vat_number ? (
                <span className="flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5" /> VAT {client.vat_number}
                </span>
              ) : null}
            </div>
            {client.address_line1 ? (
              <p className="text-sm text-muted-foreground">
                {[client.address_line1, client.address_line2, client.postal_code]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            ) : null}
            <p className="font-mono text-2xs text-muted-foreground">Client ID: {client.id}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href={`/invoices/new?client=${client.id}`}>
                <FilePlus2 className="h-4 w-4" /> New invoice
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="h-4 w-4" /> Edit
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Invoices" value={String(metrics.invoiceCount)} icon={FileText} />
        <MetricCard
          label="Total invoiced"
          value={formatCurrency(metrics.totalInvoiced, "EUR")}
          icon={Receipt}
        />
        <MetricCard
          label="Total paid"
          value={formatCurrency(metrics.totalPaid, "EUR")}
          icon={Wallet}
          tone="success"
        />
        <MetricCard
          label="Outstanding"
          value={formatCurrency(metrics.outstanding, "EUR")}
          icon={CalendarClock}
          tone={metrics.outstanding > 0 ? "warning" : "default"}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Invoice history</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {data.invoices.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">No invoices for this client yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Issued</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.invoices.map((invoice) => {
                  const status = effectiveStatus(invoice);
                  return (
                    <TableRow key={invoice.id}>
                      <TableCell>
                        <Link
                          href={`/invoice?id=${invoice.id}`}
                          className="font-medium hover:text-primary"
                        >
                          {invoice.invoice_number}
                        </Link>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(invoice.issue_date)}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(invoice.due_date)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusTone(status)}>{INVOICE_STATUS_LABELS[status]}</Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(invoice.total, invoice.currency)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(invoice.balance_due, invoice.currency)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Payment history</CardTitle>
          </CardHeader>
          <CardContent>
            {data.payments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
            ) : (
              <ul className="divide-y divide-border/70">
                {data.payments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-medium">{formatDate(payment.payment_date)}</p>
                      <p className="text-xs text-muted-foreground">
                        {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
                        {payment.reference ? ` · ${payment.reference}` : ""}
                      </p>
                    </div>
                    <span className="font-semibold text-success tabular-nums">
                      +{formatCurrency(payment.amount, payment.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent>
            {client.notes ? (
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">{client.notes}</p>
            ) : (
              <p className="text-sm text-muted-foreground">
                No notes yet. Add context like billing preferences or project details.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <ClientFormDialog open={editOpen} onOpenChange={setEditOpen} client={client} />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this client?</AlertDialogTitle>
            <AlertDialogDescription>
              {client.name || client.company_name} and all of their invoices, payments and history
              will be removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction destructive disabled={deleting} onClick={() => void handleDelete()}>
              Delete client
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "default" | "success" | "warning";
}) {
  const toneClass =
    tone === "success"
      ? "bg-success/12 text-success"
      : tone === "warning"
        ? "bg-warning/12 text-warning"
        : "bg-primary/12 text-primary";
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
        <span className={`rounded-md p-1.5 ${toneClass}`}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <p className="mt-2 text-lg font-bold tabular-nums">{value}</p>
    </Card>
  );
}
/**
 * Detail pages live on query strings (?id=…) because the app is exported as
 * static HTML — there is no server to render a dynamic route segment.
 */
export default function ClientDetailPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading…</div>}>
      <ClientDetailPageContent />
    </Suspense>
  );
}