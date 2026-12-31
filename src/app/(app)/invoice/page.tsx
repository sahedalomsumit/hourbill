"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  CloudUpload,
  Copy,
  Download,
  Eye,
  Mail,
  MoreHorizontal,
  Pencil,
  Printer,
  Send,
  Trash2,
  Wallet,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmailDialog } from "@/components/invoices/email-dialog";
import { InvoiceDocument } from "@/components/invoices/invoice-document";
import { InvoicePreviewDialog } from "@/components/invoices/invoice-preview-dialog";
import { InvoiceStatusBadge } from "@/components/invoices/invoice-status-badge";
import { PaymentFormDialog } from "@/components/payments/payment-form-dialog";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalQuery } from "@/hooks/use-local-query";
import {
  archiveInvoice,
  cancelInvoice,
  deleteDraftInvoice,
  duplicateInvoice,
  getClient,
  getInvoice,
  getProfile,
  getSettings,
  issueInvoice,
  listInvoiceEmailLogs,
  listInvoicePayments,
  saveInvoicePdfPath,
} from "@/lib/offline/repo";
import { PAYMENT_METHOD_LABELS } from "@/lib/invoices/status";
import { formatCurrency } from "@/lib/utils/money";
import { formatDate, formatDateTime } from "@/lib/utils/dates";
import { downloadBlob, generateInvoicePdfBlob, printBlob } from "@/lib/pdf/client";
import { storeInvoicePdf } from "@/lib/appwrite/storage";
import type {
  Client,
  EmailLog,
  InvoiceWithItems,
  Payment,
  Profile,
  UserSettings,
} from "@/types/db";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
  invoice: InvoiceWithItems | null;
  client: Client | null;
  profile: Profile | null;
  settings: UserSettings | null;
  payments: Payment[];
  emails: EmailLog[];
}

const EMPTY: Data = { invoice: null, client: null, profile: null, settings: null, payments: [], emails: [] };

function InvoiceDetailPageContent() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const { user, localMode, configured } = useAuth();
  const [emailOpen, setEmailOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirm, setConfirm] = useState<"cancel" | "delete" | "archive" | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, loading } = useLocalQuery<Data>(
    async () => {
      if (!user) return EMPTY;
      const invoice = await getInvoice(id);
      if (!invoice) return EMPTY;
      const [client, profile, settings, payments, emails] = await Promise.all([
        getClient(invoice.client_id),
        getProfile(user.id),
        getSettings(user.id),
        listInvoicePayments(id),
        listInvoiceEmailLogs(id),
      ]);
      return { invoice, client, profile, settings, payments, emails };
    },
    [user?.id, id],
    EMPTY,
  );

  const { invoice, client, profile, settings } = data;

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-[600px] w-full" />
      </div>
    );
  }

  if (!invoice || !client || !profile || !settings) {
    return (
      <Card>
        <CardContent className="space-y-3 py-16 text-center">
          <p className="font-semibold">Invoice not found</p>
          <p className="text-sm text-muted-foreground">
            It may have been deleted on another device.
          </p>
          <Button asChild>
            <Link href="/invoices">Back to invoices</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const bundle = { invoice, items: invoice.items, client, profile, settings };
  const isDraft = invoice.status === "draft";

  const withBusy = async (action: () => Promise<void>, success?: string) => {
    setBusy(true);
    try {
      await action();
      if (success) toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = () =>
    withBusy(async () => {
      const blob = await generateInvoicePdfBlob(bundle);
      downloadBlob(blob, `${invoice.invoice_number}.pdf`);
      toast.success("PDF downloaded");
    });

  const handlePrint = () =>
    withBusy(async () => {
      const blob = await generateInvoicePdfBlob(bundle);
      printBlob(blob);
    });

  const handleDuplicate = () =>
    withBusy(async () => {
      const copy = await duplicateInvoice(invoice.id);
      toast.success(`Draft ${copy.invoice_number} created`);
      router.push(`/invoice/edit?id=${copy.id}`);
    });

  const handleConfirm = async () => {
    if (!confirm) return;
    if (confirm === "cancel") {
      await cancelInvoice(invoice.id);
      toast.success("Invoice cancelled");
    } else if (confirm === "delete") {
      const result = await deleteDraftInvoice(invoice.id);
      if (!result.ok) {
        toast.error(result.reason);
      } else {
        toast.success("Draft deleted");
        router.push("/invoices");
        return;
      }
    } else {
      await archiveInvoice(invoice.id, true);
      toast.success("Invoice archived");
      router.push("/invoices");
      return;
    }
    setConfirm(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => router.push("/invoices")}>
          <ArrowLeft className="h-4 w-4" /> Invoices
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="text-sm font-medium">{invoice.invoice_number}</span>
        {invoice.archived ? <Badge variant="neutral">Archived</Badge> : null}
        <InvoiceStatusBadge invoice={invoice} />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            {invoice.invoice_number}
            <span className="ml-2 text-base font-normal text-muted-foreground">
              {client.name}
            </span>
          </h1>
          <p className="text-sm text-muted-foreground">
            Issued {formatDate(invoice.issue_date)} · Due {formatDate(invoice.due_date)} ·{" "}
            {formatCurrency(invoice.total, invoice.currency)}
          </p>
        </div>

        <div className="no-print flex flex-wrap gap-2">
          {isDraft ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => withBusy(async () => issueInvoice(invoice.id), "Invoice marked as sent")}
            >
              <CheckCircle2 className="h-4 w-4" /> Mark as sent
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={busy || invoice.status === "cancelled" || invoice.balance_due <= 0}
              onClick={() => setPaymentOpen(true)}
            >
              <Wallet className="h-4 w-4" /> Record payment
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEmailOpen(true)}
            disabled={invoice.status === "cancelled"}
          >
            <Send className="h-4 w-4" /> Email invoice
          </Button>
          <Button variant="outline" size="sm" onClick={() => setPreviewOpen(true)}>
            <Eye className="h-4 w-4" /> Preview
          </Button>
          <Button variant="outline" size="sm" onClick={handleDownload} loading={busy}>
            <Download className="h-4 w-4" /> PDF
          </Button>
          <Button variant="outline" size="sm" onClick={handlePrint} disabled={busy}>
            <Printer className="h-4 w-4" /> Print
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="More actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {isDraft ? (
                <DropdownMenuItem asChild>
                  <Link href={`/invoice/edit?id=${invoice.id}`}>
                    <Pencil /> Edit draft
                  </Link>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onSelect={handleDuplicate}>
                <Copy /> Duplicate invoice
              </DropdownMenuItem>
              {!localMode && configured ? (
                <DropdownMenuItem
                  onSelect={() =>
                    withBusy(async () => {
                      if (!user || !client || !profile || !settings) {
                        throw new Error("Open the invoice again and retry");
                      }
                      const blob = await generateInvoicePdfBlob({
                        invoice,
                        client,
                        profile,
                        settings,
                      });
                      const stored = await storeInvoicePdf(
                        user.id,
                        invoice.invoice_number,
                        new Uint8Array(await blob.arrayBuffer()),
                      );
                      if (!stored) throw new Error("Appwrite is not configured");
                      await saveInvoicePdfPath(invoice.id, stored.path);
                      toast.success("PDF copy saved to your private storage");
                    })
                  }
                >
                  <CloudUpload /> Save PDF to cloud
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onSelect={() => setConfirm("archive")}>
                <Archive /> Archive invoice
              </DropdownMenuItem>
              {invoice.status !== "cancelled" ? (
                <DropdownMenuItem onSelect={() => setConfirm("cancel")}>
                  <XCircle /> Cancel invoice
                </DropdownMenuItem>
              ) : null}
              {isDraft ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive onSelect={() => setConfirm("delete")}>
                    <Trash2 /> Delete draft
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="print-area">
          <InvoiceDocument
            invoice={invoice}
            items={invoice.items}
            client={client}
            profile={profile}
            settings={settings}
          />
        </div>

        <div className="no-print space-y-4 xl:sticky xl:top-20 xl:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Amounts</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Row label="Total" value={formatCurrency(invoice.total, invoice.currency)} strong />
              <Row label="Paid" value={formatCurrency(invoice.amount_paid, invoice.currency)} />
              <Row
                label="Balance due"
                value={formatCurrency(invoice.balance_due, invoice.currency)}
                tone={invoice.balance_due > 0 ? "text-warning" : "text-success"}
                strong
              />
              <div className="border-t border-border/70 pt-2">
                <Row label="Currency" value={invoice.currency} />
                <Row label="VAT treatment" value={invoice.tax_treatment.replace(/_/g, " ")} />
                <Row label="Last emailed" value={invoice.last_emailed_at ? formatDateTime(invoice.last_emailed_at) : "Never"} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Payments</CardTitle>
              <Badge variant="neutral">{data.payments.length}</Badge>
            </CardHeader>
            <CardContent>
              {data.payments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
              ) : (
                <ul className="space-y-2.5">
                  {data.payments.map((payment) => (
                    <li key={payment.id} className="flex items-start justify-between gap-3 text-sm">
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
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Email history</CardTitle>
              <Badge variant="neutral">{data.emails.length}</Badge>
            </CardHeader>
            <CardContent>
              {data.emails.length === 0 ? (
                <p className="text-sm text-muted-foreground">No emails sent for this invoice.</p>
              ) : (
                <ul className="space-y-3">
                  {data.emails.map((email) => (
                    <li key={email.id} className="space-y-1 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{email.to_email}</span>
                        <Badge
                          variant={
                            email.status === "failed"
                              ? "danger"
                              : email.status === "bounced"
                                ? "warning"
                                : email.status === "delivered"
                                  ? "success"
                                  : "info"
                          }
                        >
                          {email.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{email.subject}</p>
                      <p className="text-2xs text-muted-foreground">
                        {formatDateTime(email.created_at)}
                        {email.error ? ` · ${email.error}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Record</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-xs text-muted-foreground">
              <p>Created {formatDateTime(invoice.created_at)}</p>
              <p>Last updated {formatDateTime(invoice.updated_at)}</p>
              <p>Revision {invoice.version}</p>
              <p className="break-all font-mono text-2xs">Invoice ID: {invoice.id}</p>
              {invoice.cancelled_at ? <p>Cancelled {formatDateTime(invoice.cancelled_at)}</p> : null}
              {invoice.sent_at ? <p>Sent {formatDateTime(invoice.sent_at)}</p> : null}
              {invoice.paid_at ? <p>Paid {formatDateTime(invoice.paid_at)}</p> : null}
              <p className="flex items-center gap-1.5 pt-1">
                <Mail className="h-3 w-3" />
                {invoice.status === "draft"
                  ? "This draft is not counted as issued revenue."
                  : "Issued invoices keep their number permanently."}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <InvoicePreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        bundle={bundle}
      />
      <EmailDialog
        open={emailOpen}
        onOpenChange={setEmailOpen}
        invoice={invoice}
        client={client}
        profile={profile}
        settings={settings}
      />
      <PaymentFormDialog open={paymentOpen} onOpenChange={setPaymentOpen} presetInvoiceId={invoice.id} />

      <AlertDialog open={Boolean(confirm)} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "cancel"
                ? "Cancel this invoice?"
                : confirm === "delete"
                  ? "Delete this draft?"
                  : "Archive this invoice?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "cancel"
                ? "The invoice keeps its number and history, stops counting as collectable and is marked as a cancellation record."
                : confirm === "delete"
                  ? "Only drafts can be deleted. This cannot be undone, and the invoice number will not be reused."
                  : "The invoice moves out of the active list. You can still find it when archives are included."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction destructive={confirm !== "archive"} onClick={() => void handleConfirm()}>
              {confirm === "cancel" ? "Cancel invoice" : confirm === "delete" ? "Delete draft" : "Archive"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Row({
  label,
  value,
  strong,
  tone,
}: {
  label: string;
  value: string;
  strong?: boolean;
  tone?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={`${strong ? "font-semibold" : "font-medium"} ${tone ?? ""} truncate text-right capitalize`}
      >
        {value}
      </span>
    </div>
  );
}
/**
 * Detail pages live on query strings (?id=…) because the app is exported as
 * static HTML — there is no server to render a dynamic route segment.
 */
export default function InvoiceDetailPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading…</div>}>
      <InvoiceDetailPageContent />
    </Suspense>
  );
}