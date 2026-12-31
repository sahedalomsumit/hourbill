"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Eye, Plus, Send, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { ClientFormDialog } from "@/components/clients/client-form-dialog";
import { InvoicePreviewDialog, type InvoicePreviewBundle } from "@/components/invoices/invoice-preview-dialog";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalQuery } from "@/hooks/use-local-query";
import {
  createInvoice,
  getProfile,
  getSettings,
  issueInvoice,
  listClients,
  updateInvoice,
} from "@/lib/offline/repo";
import { calculateInvoiceTotals } from "@/lib/invoices/calculate";
import { invoiceSchema, CURRENCY_CODES, type InvoiceFormValues } from "@/schemas";
import { UNITS } from "@/lib/constants";
import { addDaysISO, todayISO } from "@/lib/utils/dates";
import { formatCurrency } from "@/lib/utils/money";
import { downloadBlob, generateInvoicePdfBlob } from "@/lib/pdf/client";
import { useSharedProjects, useSharedProjectTypes } from "@/hooks/use-shared-projects";
import { parsePaymentAccounts } from "@/lib/payments/accounts";
import type { Client, Invoice, InvoiceItem, InvoiceWithItems, Profile, UserSettings } from "@/types/db";

export function InvoiceForm({
  invoice,
  presetClientId,
}: {
  invoice?: InvoiceWithItems | null;
  presetClientId?: string;
}) {
  const { user } = useAuth();
  const { projectTypes } = useSharedProjectTypes();
  const { projects } = useSharedProjects();
  const router = useRouter();
  const [clientDialog, setClientDialog] = useState(false);
  const [preview, setPreview] = useState<InvoicePreviewBundle | null>(null);
  const isEdit = Boolean(invoice);

  const { data, loading } = useLocalQuery<{
    clients: Client[];
    settings: UserSettings | null;
    profile: Profile | null;
  }>(
    async () => {
      if (!user) return { clients: [], settings: null, profile: null };
      const [clients, settings, profile] = await Promise.all([
        listClients(user.id, { includeArchived: false }),
        getSettings(user.id),
        getProfile(user.id),
      ]);
      return { clients, settings, profile };
    },
    [user?.id],
    { clients: [], settings: null, profile: null },
  );

  const buildDefaults = (): InvoiceFormValues => {
    const terms = data.settings?.default_payment_terms_days ?? 14;
    const issue = invoice?.issue_date ?? todayISO();
    return {
      client_id: invoice?.client_id ?? presetClientId ?? "",
      issue_date: issue,
      due_date: invoice?.due_date ?? addDaysISO(issue, terms),
      currency: invoice?.currency ?? data.settings?.default_currency ?? "EUR",
      payment_terms: invoice?.payment_terms ?? `${terms} days`,
      reference: invoice?.reference ?? "",
      purchase_order: invoice?.purchase_order ?? "",
      project_type: invoice?.project_type ?? "",
      project_name: invoice?.project_name ?? "",
      payment_account_1: invoice?.payment_account_1 ?? "",
      payment_account_2: invoice?.payment_account_2 ?? "",
      notes: invoice?.notes ?? data.settings?.default_notes ?? "",
      terms: invoice?.terms ?? data.settings?.default_terms ?? "",
      discount_type: invoice?.discount_type ?? "none",
      discount_value: invoice?.discount_value ?? 0,
      tax_treatment: invoice?.tax_treatment ?? "standard",
      items:
        invoice?.items.map((item) => ({
          id: item.id,
          description: item.description,
          quantity: item.quantity,
          unit: item.unit,
          unit_price: item.unit_price,
          tax_rate: item.tax_rate,
        })) ?? [
          {
            description: "",
            quantity: 1,
            unit: "hours",
            unit_price: 0,
            tax_rate: data.settings?.default_tax_rate ?? 0,
          },
        ],
    };
  };

  const form = useForm<InvoiceFormValues>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: buildDefaults(),
  });

  const { fields, append, remove } = useFieldArray({ control: form.control, name: "items" });

  // Apply settings once loaded (new invoices only).
  useEffect(() => {
    if (isEdit || loading || !data.settings) return;
    const terms = data.settings.default_payment_terms_days;
    const issue = todayISO();
    form.setValue("currency", data.settings.default_currency);
    form.setValue("payment_terms", `${terms} days`);
    form.setValue("notes", data.settings.default_notes);
    form.setValue("terms", data.settings.default_terms);
    form.setValue("due_date", addDaysISO(issue, terms));
    form.setValue("items.0.tax_rate", data.settings.default_tax_rate);
    if (!form.getValues("payment_account_1") && !form.getValues("payment_account_2")) {
      const accounts = parsePaymentAccounts(data.settings.payment_accounts);
      form.setValue("payment_account_1", accounts[0]?.id ?? "");
      form.setValue("payment_account_2", accounts[1]?.id ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, data.settings, isEdit]);

  const watched = form.watch();
  // Recalculated on every render: react-hook-form may mutate the watched
  // array in place, so memoising on its identity would show stale totals.
  const totals = calculateInvoiceTotals(
    (watched.items ?? []).map((item) => ({
      quantity: Number(item.quantity) || 0,
      unit_price: Number(item.unit_price) || 0,
      tax_rate: Number(item.tax_rate) || 0,
    })),
    watched.discount_type,
    Number(watched.discount_value) || 0,
    watched.tax_treatment,
  );

  const currency = watched.currency || "EUR";
  const paymentAccounts = parsePaymentAccounts(data.settings?.payment_accounts);
  const selectedClient = data.clients.find((client) => client.id === watched.client_id);
  const errors = form.formState.errors;

  const save = async (values: InvoiceFormValues, status: "draft" | "sent") => {
    if (!user) return;
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    try {
      let saved: InvoiceWithItems;
      if (isEdit && invoice) {
        saved = await updateInvoice(invoice.id, values);
        toast.success("Invoice updated");
      } else {
        saved = await createInvoice(user.id, values, { status });
        toast.success(
          status === "draft"
            ? `Draft ${saved.invoice_number} saved${offline ? " offline" : ""}`
            : `${saved.invoice_number} issued`,
        );
      }
      const client = data.clients.find((item) => item.id === saved.client_id);
      if (data.profile && data.settings && client) {
        try {
          const blob = await generateInvoicePdfBlob({
            invoice: saved,
            client,
            profile: data.profile,
            settings: data.settings,
          });
          downloadBlob(blob, `${saved.invoice_number}.pdf`);
        } catch {
          toast.error("Invoice saved, but the PDF could not be downloaded");
        }
      }
      // Offline navigations need a route whose shell was cached before.
      router.push(offline ? "/invoices" : `/invoice?id=${saved.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the invoice");
    }
  };

  const submit = (status: "draft" | "sent") =>
    form.handleSubmit(
      async (values) => {
        await save(values, status);
      },
      (invalid) => {
        const first = Object.values(invalid)[0] as { message?: string } | undefined;
        toast.error(first?.message ?? "Please check the highlighted fields");
      },
    )();

  const updateDueDate = (issueDate: string) => {
    const terms = Number((watched.payment_terms ?? "").match(/\d+/)?.[0] ?? 14);
    form.setValue("due_date", addDaysISO(issueDate, Number.isFinite(terms) ? terms : 14));
  };

  const openPreview = () => {
    const values = form.getValues();
    const client = data.clients.find((item) => item.id === values.client_id);
    if (!client) {
      toast.error("Choose a client to preview the invoice");
      return;
    }
    if (!data.settings || !data.profile) {
      toast.error("Your business details are still loading");
      return;
    }

    const now = new Date().toISOString();
    const userId = user?.id ?? "";
    const previewTotals = calculateInvoiceTotals(
      values.items.map((item) => ({
        quantity: Number(item.quantity) || 0,
        unit_price: Number(item.unit_price) || 0,
        tax_rate: Number(item.tax_rate) || 0,
      })),
      values.discount_type,
      Number(values.discount_value) || 0,
      values.tax_treatment,
    );
    const issueDate = values.issue_date || todayISO();
    const amountPaid = invoice?.amount_paid ?? 0;
    const previewInvoice: Invoice = {
      id: invoice?.id ?? "preview",
      user_id: userId,
      invoice_number: invoice?.invoice_number ?? "DRAFT PREVIEW",
      client_id: client.id,
      issue_date: issueDate,
      due_date: values.due_date || issueDate,
      currency: values.currency,
      status: invoice?.status ?? "draft",
      payment_terms: values.payment_terms ?? "",
      reference: values.reference ?? "",
      purchase_order: values.purchase_order ?? "",
      project_type: values.project_type ?? "",
      project_name: values.project_name ?? "",
      payment_account_1: values.payment_account_1 ?? "",
      payment_account_2: values.payment_account_2 ?? "",
      notes: values.notes ?? "",
      terms: values.terms ?? "",
      discount_type: values.discount_type,
      discount_value: Number(values.discount_value) || 0,
      tax_treatment: values.tax_treatment,
      subtotal: previewTotals.subtotal,
      discount_amount: previewTotals.discount_amount,
      taxable_amount: previewTotals.taxable_amount,
      tax_amount: previewTotals.tax_amount,
      total: previewTotals.total,
      amount_paid: amountPaid,
      balance_due: Math.max(0, previewTotals.total - amountPaid),
      sent_at: invoice?.sent_at ?? null,
      paid_at: invoice?.paid_at ?? null,
      cancelled_at: invoice?.cancelled_at ?? null,
      archived: invoice?.archived ?? false,
      credit_note_for: invoice?.credit_note_for ?? null,
      pdf_path: invoice?.pdf_path ?? null,
      last_emailed_at: invoice?.last_emailed_at ?? null,
      created_at: invoice?.created_at ?? now,
      updated_at: now,
      version: invoice?.version ?? 1,
      deleted_at: null,
    };
    const previewItems: InvoiceItem[] = values.items.map((item, index) => {
      const line = previewTotals.lines[index];
      return {
        id: item.id ?? `preview-item-${index}`,
        user_id: userId,
        invoice_id: previewInvoice.id,
        position: index,
        description: item.description.trim() || "Untitled item",
        quantity: Number(item.quantity) || 0,
        unit: item.unit ?? "",
        unit_price: Number(item.unit_price) || 0,
        tax_rate: Number(item.tax_rate) || 0,
        line_subtotal: line?.line_subtotal ?? 0,
        line_tax: line?.line_tax ?? 0,
        line_total: line?.line_total ?? 0,
        created_at: now,
        updated_at: now,
        version: 1,
        deleted_at: null,
      };
    });

    setPreview({
      invoice: previewInvoice,
      items: previewItems,
      client,
      profile: data.profile,
      settings: data.settings,
    });
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>Invoice details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Client"
                htmlFor="client_id"
                error={errors.client_id?.message}
                required
                className="sm:col-span-2"
              >
                <div className="flex gap-2">
                  <Select id="client_id" {...form.register("client_id")} value={watched.client_id ?? ""} className="flex-1">
                    <option value="">Choose a client…</option>
                    {data.clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.name}
                      </option>
                    ))}
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Add a new client"
                    onClick={() => setClientDialog(true)}
                  >
                    <UserPlus className="h-4 w-4" />
                  </Button>
                </div>
                {data.clients.length === 0 && !loading ? (
                  <p className="text-xs text-warning">
                    No clients yet. Add one with the button on the right — it works offline too.
                  </p>
                ) : null}
              </Field>

              <Field label="Issue date" htmlFor="issue_date" error={errors.issue_date?.message} required>
                <Input
                  id="issue_date"
                  type="date"
                  {...form.register("issue_date", {
                    onChange: (event) => updateDueDate(event.target.value),
                  })}
                />
              </Field>
              <Field label="Due date" htmlFor="due_date" error={errors.due_date?.message} required>
                <Input id="due_date" type="date" {...form.register("due_date")} />
              </Field>
              <Field label="Currency" htmlFor="currency">
                <Select id="currency" {...form.register("currency")}>
                  {CURRENCY_CODES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Purchase order" htmlFor="purchase_order">
                <Input id="purchase_order" {...form.register("purchase_order")} placeholder="Optional PO number" />
              </Field>
              <Field label="Project type" htmlFor="project_type">
                <Select id="project_type" {...form.register("project_type")}>
                  <option value="">Select project type…</option>
                  {watched.project_type && !projectTypes.includes(watched.project_type) ? (
                    <option value={watched.project_type}>{watched.project_type}</option>
                  ) : null}
                  {projectTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Project name" htmlFor="project_name">
                <Select id="project_name" {...form.register("project_name")}>
                  <option value="">Select project…</option>
                  {watched.project_name && !projects.includes(watched.project_name) ? (
                    <option value={watched.project_name}>{watched.project_name}</option>
                  ) : null}
                  {projects.map((project) => (
                    <option key={project} value={project}>
                      {project}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Payment method 1" htmlFor="payment_account_1">
                <Select id="payment_account_1" {...form.register("payment_account_1")}>
                  <option value="">None</option>
                  {paymentAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.label} ({account.type === "link" ? "Payment link" : "Bank account"})
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Payment method 2" htmlFor="payment_account_2">
                <Select id="payment_account_2" {...form.register("payment_account_2")}>
                  <option value="">None</option>
                  {paymentAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.label} ({account.type === "link" ? "Payment link" : "Bank account"})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Line items</CardTitle>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                append({
                  description: "",
                  quantity: 1,
                  unit: "hours",
                  unit_price: 0,
                  tax_rate: data.settings?.default_tax_rate ?? 0,
                })
              }
            >
              <Plus className="h-4 w-4" /> Add item
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {errors.items?.root?.message || errors.items?.message ? (
              <p className="text-xs font-medium text-destructive">
                {errors.items?.root?.message ?? errors.items?.message}
              </p>
            ) : null}

            <div className="hidden gap-2 px-1 text-2xs font-semibold uppercase tracking-wider text-muted-foreground md:grid md:grid-cols-[minmax(0,1fr)_70px_90px_100px_70px_100px_28px]">
              <span>Description</span>
              <span className="text-right">Qty</span>
              <span>Unit</span>
              <span className="text-right">Unit price</span>
              <span className="text-right">VAT %</span>
              <span className="text-right">Total</span>
              <span />
            </div>

            {fields.map((field, index) => {
              const lineTotal = totals.lines[index]?.line_total ?? 0;
              return (
                <div
                  key={field.id}
                  className="grid gap-2 rounded-lg border border-border/70 bg-muted/20 p-2 md:grid-cols-[minmax(0,1fr)_70px_90px_100px_70px_100px_28px] md:items-start md:border-0 md:bg-transparent md:p-0"
                >
                  <div className="md:pt-1">
                    <MobileLabel>Description</MobileLabel>
                    <Input
                      aria-label={`Description for line ${index + 1}`}
                      placeholder="Enter a description"
                      {...form.register(`items.${index}.description`)}
                    />
                    {errors.items?.[index]?.description?.message ? (
                      <p className="mt-1 text-2xs text-destructive">
                        {errors.items[index]?.description?.message}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <MobileLabel>Qty</MobileLabel>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      aria-label={`Quantity for line ${index + 1}`}
                      className="text-right"
                      {...form.register(`items.${index}.quantity`, { valueAsNumber: true })}
                    />
                  </div>
                  <div>
                    <MobileLabel>Unit</MobileLabel>
                    <Select aria-label={`Unit for line ${index + 1}`} {...form.register(`items.${index}.unit`)}>
                      {UNITS.map((unit) => (
                        <option key={unit} value={unit}>
                          {unit}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <MobileLabel>Unit price</MobileLabel>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      aria-label={`Unit price for line ${index + 1}`}
                      className="text-right"
                      {...form.register(`items.${index}.unit_price`, { valueAsNumber: true })}
                    />
                  </div>
                  <div>
                    <MobileLabel>VAT %</MobileLabel>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      aria-label={`VAT rate for line ${index + 1}`}
                      className="text-right"
                      {...form.register(`items.${index}.tax_rate`, { valueAsNumber: true })}
                    />
                  </div>
                  <div>
                    <MobileLabel>Line total</MobileLabel>
                    <div className="flex h-10 items-center justify-end rounded-md px-2 text-sm font-semibold tabular-nums">
                      {formatCurrency(lineTotal, currency)}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove line ${index + 1}`}
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => {
                      if (fields.length === 1) {
                        toast.error("An invoice needs at least one line item");
                        return;
                      }
                      remove(index);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
            <div className="grid gap-4 border-t border-border/70 pt-4 sm:grid-cols-2">
              <Field label="Discount type" htmlFor="discount_type">
                <Select id="discount_type" {...form.register("discount_type")}>
                  <option value="none">No discount</option>
                  <option value="percentage">Percentage</option>
                  <option value="fixed">Fixed amount</option>
                </Select>
              </Field>
              <Field
                label={watched.discount_type === "percentage" ? "Discount %" : "Discount amount"}
                htmlFor="discount_value"
                error={errors.discount_value?.message}
              >
                <Input
                  id="discount_value"
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={watched.discount_type === "none"}
                  {...form.register("discount_value", { valueAsNumber: true })}
                />
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <Field label="Notes for the client" htmlFor="notes">
              <Textarea id="notes" rows={4} {...form.register("notes")} />
            </Field>
          </CardContent>
        </Card>
      </div>

      {/* Summary sidebar */}
      <div className="space-y-4 xl:sticky xl:top-20 xl:self-start">
        <Card>
          <CardHeader>
            <CardTitle>Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-medium tabular-nums">{formatCurrency(totals.subtotal, currency)}</span>
            </div>
            {totals.discount_amount > 0 ? (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span className="font-medium tabular-nums">
                  − {formatCurrency(totals.discount_amount, currency)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Taxable amount</span>
              <span className="font-medium tabular-nums">
                {formatCurrency(totals.taxable_amount, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {watched.tax_treatment === "standard" ? "VAT" : "VAT (0%)"}
              </span>
              <span className="font-medium tabular-nums">
                {formatCurrency(totals.tax_amount, currency)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between rounded-lg bg-primary/10 px-3 py-2.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Total
              </span>
              <span className="text-lg font-bold tabular-nums">
                {formatCurrency(totals.total, currency)}
              </span>
            </div>

            {selectedClient ? (
              <div className="rounded-lg border border-border/70 bg-muted/30 p-3 text-xs">
                <p className="font-semibold">{selectedClient.name}</p>
                <p className="text-muted-foreground">{selectedClient.email || "No email on file"}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 p-4">
            <Button type="button" variant="outline" className="w-full" onClick={openPreview}>
              <Eye className="h-4 w-4" />
              Preview invoice
            </Button>
            <Button type="button" className="w-full" onClick={() => submit("sent")} loading={form.formState.isSubmitting}>
              <Send className="h-4 w-4" />
              Save & Download
            </Button>
            {!isEdit ? (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => submit("draft")}
                disabled={form.formState.isSubmitting}
              >
                Save as draft
              </Button>
            ) : null}
            <Button type="button" variant="ghost" className="w-full" onClick={() => router.back()}>
              Cancel
            </Button>
            <p className="pt-1 text-center text-2xs text-muted-foreground">
              {isEdit
                ? "Existing invoice numbers never change."
                : "The invoice number is assigned automatically and never reused."}
            </p>
          </CardContent>
        </Card>
      </div>

      <InvoicePreviewDialog
        open={Boolean(preview)}
        onOpenChange={(open) => { if (!open) setPreview(null); }}
        bundle={preview}
      />

      <ClientFormDialog
        open={clientDialog}
        onOpenChange={setClientDialog}
        onSaved={(client) => {
          form.setValue("client_id", client.id, { shouldValidate: true });
        }}
      />
    </div>
  );
}

function MobileLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="mb-1 block text-2xs font-semibold uppercase tracking-wide text-muted-foreground md:hidden">
      {children}
    </span>
  );
}

/** Issues a freshly created draft, used by the save & send flow elsewhere. */
export async function issueDraft(id: string) {
  await issueInvoice(id);
}
