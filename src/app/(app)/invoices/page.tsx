"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Copy,
  Download,
  Eye,
  FileText,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { InvoiceStatusBadge } from "@/components/invoices/invoice-status-badge";
import { PaymentFormDialog } from "@/components/payments/payment-form-dialog";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalQuery } from "@/hooks/use-local-query";
import {
  cancelInvoice,
  deleteInvoice,
  duplicateInvoice,
  getProfile,
  getSettings,
  listClients,
  listInvoices,
  listPayments,
} from "@/lib/offline/repo";
import { effectiveStatus } from "@/lib/invoices/status";
import { formatCurrency } from "@/lib/utils/money";
import { formatDate } from "@/lib/utils/dates";
import { downloadBlob, generateInvoicePdfBlob } from "@/lib/pdf/client";
import type { Client, InvoiceWithItems, Payment, Profile, UserSettings } from "@/types/db";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  invoices: InvoiceWithItems[];
  clients: Client[];
  payments: Payment[];
  profile: Profile | null;
  settings: UserSettings | null;
}

const FILTERS = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "partially_paid", label: "Partially paid" },
  { value: "paid", label: "Paid" },
  { value: "overdue", label: "Overdue" },
  { value: "cancelled", label: "Cancelled" },
];

export default function InvoicesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"newest" | "due" | "amount">("newest");
  const [payFor, setPayFor] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{
    type: "delete" | "cancel";
    invoice: InvoiceWithItems;
  } | null>(null);

  const { data, loading } = useLocalQuery<Data>(
    async () => {
      if (!user) return { invoices: [], clients: [], payments: [], profile: null, settings: null };
      const [invoices, clients, payments, profile, settings] = await Promise.all([
        listInvoices(user.id),
        listClients(user.id),
        listPayments(user.id),
        getProfile(user.id),
        getSettings(user.id),
      ]);
      return { invoices, clients, payments, profile, settings };
    },
    [user?.id],
    { invoices: [], clients: [], payments: [], profile: null, settings: null },
  );

  const clientsById = useMemo(
    () => new Map(data.clients.map((client) => [client.id, client])),
    [data.clients],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const rows = data.invoices.filter((invoice) => {
      if (status !== "all") {
        const effective = effectiveStatus(invoice);
        if (status === "sent" && !["sent", "overdue"].includes(effective)) return false;
        if (status !== "sent" && effective !== status) return false;
      }
      if (!query) return true;
      const client = clientsById.get(invoice.client_id);
      return [
        invoice.invoice_number,
        invoice.reference,
        invoice.purchase_order,
        client?.name,
        client?.company_name,
        client?.email,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
    return rows.sort((a, b) => {
      if (sort === "due") return a.due_date.localeCompare(b.due_date);
      if (sort === "amount") return b.total - a.total;
      return b.issue_date.localeCompare(a.issue_date);
    });
  }, [data.invoices, status, search, sort, clientsById]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0, sent: 0 };
    for (const invoice of data.invoices) {
      const key = effectiveStatus(invoice);
      counts[key] = (counts[key] ?? 0) + 1;
      counts.all += 1;
      // An overdue invoice is still an issued invoice waiting for payment.
      if (key === "overdue") counts.sent += 1;
    }
    return counts;
  }, [data.invoices]);

  const handleDownload = async (invoice: InvoiceWithItems) => {
    const client = clientsById.get(invoice.client_id);
    if (!client || !data.profile || !data.settings) {
      toast.error("Client or business profile is missing");
      return;
    }
    try {
      const blob = await generateInvoicePdfBlob({
        invoice,
        client,
        profile: data.profile,
        settings: data.settings,
      });
      downloadBlob(blob, `${invoice.invoice_number}.pdf`);
      toast.success("PDF downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate the PDF");
    }
  };

  const handleDuplicate = async (invoice: InvoiceWithItems) => {
    try {
      const copy = await duplicateInvoice(invoice.id);
      toast.success(`Draft ${copy.invoice_number} created`);
      router.push(`/invoice/edit?id=${copy.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not duplicate the invoice");
    }
  };

  const runConfirm = async () => {
    if (!confirm) return;
    const { type, invoice } = confirm;
    if (type === "delete") {
      const result = await deleteInvoice(invoice.id);
      if (result.ok) {
        toast.success("Invoice deleted");
      } else {
        toast.error(result.reason);
      }
    } else {
      await cancelInvoice(invoice.id);
      toast.success("Invoice cancelled");
    }
    setConfirm(null);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Billing"
        title="Invoices"
        description="Create, send and track every invoice. Drafts never count as issued revenue."
        actions={
          <Button asChild>
            <Link href="/invoices/new">
              <Plus className="h-4 w-4" /> New invoice
            </Link>
          </Button>
        }
      />

      <div className="mb-3 flex flex-wrap gap-1.5">
        {FILTERS.map((filter) => {
          const active = status === filter.value;
          const count = statusCounts[filter.value] ?? 0;
          return (
            <button
              key={filter.value}
              type="button"
              onClick={() => setStatus(filter.value)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "border-primary bg-primary/15 text-foreground"
                  : "border-border text-muted-foreground hover:bg-accent/50"
              }`}
            >
              {filter.label}
              {count > 0 ? <span className="ml-1.5 text-2xs opacity-70">{count}</span> : null}
            </button>
          );
        })}
      </div>

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search invoice number, client or reference…"
                aria-label="Search invoices"
                className="pl-8"
              />
            </div>
            <Select
              value={sort}
              onChange={(event) => setSort(event.target.value as typeof sort)}
              aria-label="Sort invoices"
              className="sm:w-[180px]"
            >
              <option value="newest">Newest first</option>
              <option value="due">Due date</option>
              <option value="amount">Highest amount</option>
            </Select>
          </div>

          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={FileText}
              title={data.invoices.length === 0 ? "No invoices yet" : "No matching invoices"}
              description={
                data.invoices.length === 0
                  ? "Create your first invoice — it works offline and syncs automatically."
                  : "Try a different status filter or search term."
              }
              action={
                data.invoices.length === 0 ? (
                  <Button asChild>
                    <Link href="/invoices/new">
                      <Plus className="h-4 w-4" /> Create invoice
                    </Link>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="space-y-2 sm:hidden">
                {filtered.map((invoice) => {
                  const client = clientsById.get(invoice.client_id);
                  const isDraft = invoice.status === "draft";
                  return (
                    <div
                      key={invoice.id}
                      className="rounded-lg border border-border/70 bg-muted/20 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/invoice?id=${invoice.id}`}
                            className="font-semibold hover:text-primary"
                          >
                            {invoice.invoice_number}
                          </Link>
                          {invoice.reference ? (
                            <p className="truncate text-xs text-muted-foreground">{invoice.reference}</p>
                          ) : null}
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            {client ? (
                              <Link href={`/client?id=${client.id}`} className="hover:text-primary">
                                {client.name || "—"}
                              </Link>
                            ) : (
                              "—"
                            )}
                            <span> · {formatDate(invoice.issue_date)}</span>
                            <span> · Due {formatDate(invoice.due_date)}</span>
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          {invoice.balance_due > 0 && !isDraft && invoice.status !== "cancelled" ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Record payment"
                              onClick={() => setPayFor(invoice.id)}
                            >
                              <Wallet className="h-4 w-4" />
                            </Button>
                          ) : null}
                          <InvoiceMenu
                            invoice={invoice}
                            isDraft={isDraft}
                            buttonClassName="h-10 w-10"
                            onDownload={(item) => void handleDownload(item)}
                            onDuplicate={(item) => void handleDuplicate(item)}
                            onCancel={(item) => setConfirm({ type: "cancel", invoice: item })}
                            onDelete={(item) => setConfirm({ type: "delete", invoice: item })}
                          />
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                        <InvoiceStatusBadge invoice={invoice} />
                        <div className="text-right">
                          <p className="text-sm font-semibold tabular-nums">
                            {formatCurrency(invoice.total, invoice.currency)}
                          </p>
                          {invoice.balance_due > 0 && invoice.balance_due !== invoice.total ? (
                            <p className="text-xs text-muted-foreground tabular-nums">
                              Balance {formatCurrency(invoice.balance_due, invoice.currency)}
                            </p>
                          ) : null}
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
                  <TableHead>Invoice</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead className="hidden lg:table-cell">Issued</TableHead>
                  <TableHead className="hidden md:table-cell">Due</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="hidden xl:table-cell text-right">Balance</TableHead>
                  <TableHead className="w-[90px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((invoice) => {
                  const client = clientsById.get(invoice.client_id);
                  const isDraft = invoice.status === "draft";
                  return (
                    <TableRow key={invoice.id}>
                      <TableCell>
                        <Link
                          href={`/invoice?id=${invoice.id}`}
                          className="font-semibold hover:text-primary"
                        >
                          {invoice.invoice_number}
                        </Link>
                        {invoice.reference ? (
                          <p className="text-xs text-muted-foreground">{invoice.reference}</p>
                        ) : null}
                      </TableCell>
                      <TableCell className="max-w-[180px]">
                        <Link
                          href={client ? `/client?id=${client.id}` : "#"}
                          className="block truncate text-sm hover:text-primary"
                        >
                          {client?.name || "—"}
                        </Link>
                      </TableCell>
                      <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">
                        {formatDate(invoice.issue_date)}
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                        {formatDate(invoice.due_date)}
                      </TableCell>
                      <TableCell>
                        <InvoiceStatusBadge invoice={invoice} />
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatCurrency(invoice.total, invoice.currency)}
                      </TableCell>
                      <TableCell className="hidden xl:table-cell text-right tabular-nums text-muted-foreground">
                        {formatCurrency(invoice.balance_due, invoice.currency)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-0.5">
                          {invoice.balance_due > 0 && !isDraft && invoice.status !== "cancelled" ? (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Record payment"
                              onClick={() => setPayFor(invoice.id)}
                            >
                              <Wallet className="h-4 w-4" />
                            </Button>
                          ) : null}
                          <InvoiceMenu
                            invoice={invoice}
                            isDraft={isDraft}
                            onDownload={(item) => void handleDownload(item)}
                            onDuplicate={(item) => void handleDuplicate(item)}
                            onCancel={(item) => setConfirm({ type: "cancel", invoice: item })}
                            onDelete={(item) => setConfirm({ type: "delete", invoice: item })}
                          />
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
          {!loading && filtered.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              {filtered.length} invoice{filtered.length === 1 ? "" : "s"} shown
            </p>
          ) : null}
        </CardContent>
      </Card>

      <PaymentFormDialog
        open={Boolean(payFor)}
        onOpenChange={(open) => !open && setPayFor(null)}
        presetInvoiceId={payFor ?? undefined}
      />

      <AlertDialog open={Boolean(confirm)} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.type === "delete" ? "Delete this invoice?" : "Cancel this invoice?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.type === "delete"
                ? "This invoice, its line items and any recorded payments will be removed. This cannot be undone, and the invoice number will not be reused."
                : "The invoice keeps its number and financial record but stops counting as collectable. A cancellation record is stored for your audit trail."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction destructive onClick={() => void runConfirm()}>
              {confirm?.type === "delete" ? "Delete invoice" : "Cancel invoice"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function InvoiceMenu({
  invoice,
  isDraft,
  onDownload,
  onDuplicate,
  onCancel,
  onDelete,
  buttonClassName,
}: {
  invoice: InvoiceWithItems;
  isDraft: boolean;
  onDownload: (invoice: InvoiceWithItems) => void;
  onDuplicate: (invoice: InvoiceWithItems) => void;
  onCancel: (invoice: InvoiceWithItems) => void;
  onDelete: (invoice: InvoiceWithItems) => void;
  buttonClassName?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Invoice actions" className={buttonClassName}>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="normal-case tracking-normal">
          {invoice.invoice_number}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/invoice?id=${invoice.id}`}>
            <Eye /> View invoice
          </Link>
        </DropdownMenuItem>
        {isDraft ? (
          <DropdownMenuItem asChild>
            <Link href={`/invoice/edit?id=${invoice.id}`}>
              <Pencil /> Edit draft
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={() => onDownload(invoice)}>
          <Download /> Download PDF
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onDuplicate(invoice)}>
          <Copy /> Duplicate
        </DropdownMenuItem>
        {!isDraft && invoice.status !== "cancelled" ? (
          <DropdownMenuItem onSelect={() => onCancel(invoice)}>
            <XCircle /> Cancel invoice
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={() => onDelete(invoice)}>
          <Trash2 /> Delete invoice
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
