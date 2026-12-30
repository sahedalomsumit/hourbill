"use client";

import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { paymentSchema, type PaymentFormValues } from "@/schemas";
import { recordPayment, updatePayment } from "@/lib/offline/repo";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalQuery } from "@/hooks/use-local-query";
import { listClients, listInvoices } from "@/lib/offline/repo";
import { effectiveStatus, INVOICE_STATUS_LABELS } from "@/lib/invoices/status";
import { formatCurrency } from "@/lib/utils/money";
import { todayISO } from "@/lib/utils/dates";
import type { Client, InvoiceWithItems, Payment } from "@/types/db";

export function PaymentFormDialog({
  open,
  onOpenChange,
  payment,
  presetInvoiceId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment?: Payment | null;
  presetInvoiceId?: string;
}) {
  const { user } = useAuth();
  const { data } = useLocalQuery<{ invoices: InvoiceWithItems[]; clients: Client[] }>(
    async () => {
      if (!user) return { invoices: [], clients: [] };
      const [invoices, clients] = await Promise.all([
        listInvoices(user.id, { includeArchived: true }),
        listClients(user.id, { includeArchived: true }),
      ]);
      return { invoices, clients };
    },
    [user?.id],
    { invoices: [], clients: [] },
  );

  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      invoice_id: "",
      payment_date: todayISO(),
      amount: 0,
      method: "bank_transfer",
      reference: "",
      notes: "",
    },
  });

  const selectedInvoiceId = form.watch("invoice_id");
  const selectedInvoice = useMemo(
    () => data.invoices.find((invoice) => invoice.id === selectedInvoiceId),
    [data.invoices, selectedInvoiceId],
  );

  const payableInvoices = useMemo(
    () =>
      data.invoices.filter(
        (invoice) =>
          invoice.status !== "cancelled" &&
          invoice.status !== "draft" &&
          (invoice.balance_due > 0 || invoice.id === selectedInvoiceId),
      ),
    [data.invoices, selectedInvoiceId],
  );

  useEffect(() => {
    if (!open) return;
    if (payment) {
      form.reset({
        invoice_id: payment.invoice_id,
        payment_date: payment.payment_date,
        amount: payment.amount,
        method: payment.method,
        reference: payment.reference,
        notes: payment.notes,
      });
      return;
    }
    const invoice = presetInvoiceId
      ? data.invoices.find((item) => item.id === presetInvoiceId)
      : undefined;
    form.reset({
      invoice_id: invoice?.id ?? "",
      payment_date: todayISO(),
      amount: invoice?.balance_due ?? 0,
      method: "bank_transfer",
      reference: "",
      notes: "",
    });
  }, [open, payment, presetInvoiceId, data.invoices, form]);

  useEffect(() => {
    if (!open || payment) return;
    if (selectedInvoice) {
      form.setValue("amount", selectedInvoice.balance_due);
    }
  }, [selectedInvoice, open, payment, form]);

  const onSubmit = async (values: PaymentFormValues) => {
    if (!user) return;
    try {
      if (payment) {
        await updatePayment(payment.id, values);
        toast.success("Payment updated");
      } else {
        await recordPayment(user.id, values);
        toast.success("Payment recorded");
      }
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the payment");
    }
  };

  const clientName = (clientId: string) => {
    const client = data.clients.find((item) => item.id === clientId);
    return client?.company_name || client?.name || "Client";
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{payment ? "Edit payment" : "Record payment"}</DialogTitle>
          <DialogDescription>
            {payment
              ? "Update this payment. The invoice balance recalculates automatically."
              : "Log a full or partial payment against an invoice."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Field
            label="Invoice"
            htmlFor="invoice_id"
            error={form.formState.errors.invoice_id?.message}
            required
          >
            <Select id="invoice_id" {...form.register("invoice_id")} disabled={Boolean(payment)}>
              <option value="">Choose an invoice…</option>
              {payableInvoices.map((invoice) => (
                <option key={invoice.id} value={invoice.id}>
                  {invoice.invoice_number} — {clientName(invoice.client_id)} —{" "}
                  {formatCurrency(invoice.balance_due, invoice.currency)} due
                </option>
              ))}
            </Select>
          </Field>

          {selectedInvoice ? (
            <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total</span>
                <span className="font-medium tabular-nums">
                  {formatCurrency(selectedInvoice.total, selectedInvoice.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Paid so far</span>
                <span className="font-medium tabular-nums">
                  {formatCurrency(selectedInvoice.amount_paid, selectedInvoice.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Balance due</span>
                <span className="font-semibold tabular-nums">
                  {formatCurrency(selectedInvoice.balance_due, selectedInvoice.currency)}
                </span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-muted-foreground">Status</span>
                <span>
                  {INVOICE_STATUS_LABELS[effectiveStatus(selectedInvoice)]}
                </span>
              </div>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
              Only issued invoices with an open balance are listed. Issue a draft first.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Payment date"
              htmlFor="payment_date"
              error={form.formState.errors.payment_date?.message}
              required
            >
              <Input id="payment_date" type="date" {...form.register("payment_date")} />
            </Field>
            <Field
              label="Amount"
              htmlFor="amount"
              error={form.formState.errors.amount?.message}
              required
            >
              <Input
                id="amount"
                type="number"
                step="0.01"
                min="0.01"
                {...form.register("amount")}
              />
            </Field>
            <Field label="Method" htmlFor="method">
              <Select id="method" {...form.register("method")}>
                <option value="bank_transfer">Bank transfer</option>
                <option value="cash">Cash</option>
                <option value="paypal">PayPal</option>
                <option value="wise">Wise</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            <Field label="Transaction reference" htmlFor="reference">
              <Input id="reference" {...form.register("reference")} placeholder="Optional" />
            </Field>
          </div>

          <Field label="Notes" htmlFor="notes">
            <Textarea id="notes" rows={2} {...form.register("notes")} placeholder="Optional note" />
          </Field>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={form.formState.isSubmitting}>
              {payment ? "Save changes" : "Record payment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
