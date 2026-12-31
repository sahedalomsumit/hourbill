"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { ImagePlus, Landmark, Link2, Plus, Save, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { ThemeSegmentedControl } from "@/components/layout/theme-toggle";
import { useAuth } from "@/components/providers/auth-provider";
import { saveProfile, saveSettings } from "@/lib/offline/repo";
import { profileSchema, settingsSchema, type ProfileFormValues, type SettingsFormValues } from "@/schemas";
import { fileToDataUrl } from "@/lib/utils/image";
import { SERVICE_SUGGESTIONS } from "@/lib/constants";
import {
  createPaymentAccount,
  getInitialPaymentAccounts,
  serializePaymentAccounts,
  type PaymentAccount,
} from "@/lib/payments/accounts";
import type { Profile, UserSettings } from "@/types/db";

function useSaveProfile(defaults: Profile) {
  const { user } = useAuth();
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { ...defaults },
  });

  const submit = form.handleSubmit(async (values) => {
    if (!user) return;
    try {
      await saveProfile(user.id, values);
      toast.success("Profile saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the profile");
    }
  });

  return { form, submit };
}

export function ProfileSettingsForm({ profile }: { profile: Profile }) {
  const { form, submit } = useSaveProfile(profile);
  const [uploading, setUploading] = useState<"logo" | "avatar" | null>(null);
  const logo = form.watch("logo_url");
  const avatar = form.watch("avatar_url");

  const upload = async (kind: "logo" | "avatar", file: File) => {
    setUploading(kind);
    try {
      const dataUrl = await fileToDataUrl(file, kind === "logo" ? 480 : 240);
      form.setValue(kind === "logo" ? "logo_url" : "avatar_url", dataUrl, { shouldDirty: true });
      toast.success("Image ready — remember to save");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read the image");
    } finally {
      setUploading(null);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Personal information</CardTitle>
          <CardDescription>Used on invoices, emails and PDFs.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-border bg-muted">
              {avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatar} alt="Profile" className="h-full w-full object-cover" />
              ) : (
                <span className="text-lg font-bold text-muted-foreground">
                  {profile.full_name.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-input px-3 py-2 text-sm font-medium hover:bg-accent">
                <ImagePlus className="h-4 w-4" />
                {uploading === "avatar" ? "Uploading…" : "Upload photo"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void upload("avatar", file);
                  }}
                />
              </label>
              {avatar ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => form.setValue("avatar_url", null, { shouldDirty: true })}
                >
                  <X className="h-4 w-4" /> Remove
                </Button>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="full_name" error={form.formState.errors.full_name?.message} required>
              <Input id="full_name" {...form.register("full_name")} />
            </Field>
            <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
              <Input id="email" type="email" {...form.register("email")} />
            </Field>
            <Field label="Phone" htmlFor="phone">
              <Input id="phone" {...form.register("phone")} />
            </Field>
            <Field label="Location" htmlFor="location">
              <Input id="location" {...form.register("location")} />
            </Field>
            <Field label="Website" htmlFor="website">
              <Input id="website" {...form.register("website")} />
            </Field>
            <Field label="LinkedIn" htmlFor="linkedin">
              <Input id="linkedin" {...form.register("linkedin")} />
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Business information</CardTitle>
          <CardDescription>
            Appears in the invoice header. Business ID, VAT number and bank details stay empty until
            you add them — nothing is invented for you.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-14 w-24 items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-2">
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logo} alt="Business logo" className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="text-2xs text-slate-500">No logo</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-input px-3 py-2 text-sm font-medium hover:bg-accent">
                <ImagePlus className="h-4 w-4" />
                {uploading === "logo" ? "Uploading…" : "Upload logo"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void upload("logo", file);
                  }}
                />
              </label>
              {logo ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => form.setValue("logo_url", null, { shouldDirty: true })}
                >
                  <X className="h-4 w-4" /> Remove
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              PNG or JPG, square or wide. Embedded in PDF invoices.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name" htmlFor="business_name">
              <Input id="business_name" {...form.register("business_name")} />
            </Field>
            <Field label="Business type" htmlFor="business_type">
              <Input id="business_type" {...form.register("business_type")} list="services" />
              <datalist id="services">
                {SERVICE_SUGGESTIONS.map((service) => (
                  <option key={service} value={service} />
                ))}
              </datalist>
            </Field>
            <Field label="Street address" htmlFor="business_address">
              <Input id="business_address" {...form.register("business_address")} />
            </Field>
            <Field label="City" htmlFor="business_city">
              <Input id="business_city" {...form.register("business_city")} />
            </Field>
            <Field label="Postal code" htmlFor="business_postal_code">
              <Input id="business_postal_code" {...form.register("business_postal_code")} />
            </Field>
            <Field label="Country" htmlFor="business_country">
              <Input id="business_country" {...form.register("business_country")} />
            </Field>
            <Field label="Business ID" htmlFor="business_id" hint="Leave empty if not registered.">
              <Input id="business_id" {...form.register("business_id")} />
            </Field>
            <Field label="VAT number" htmlFor="vat_number" hint="Leave empty if not VAT registered.">
              <Input id="vat_number" {...form.register("vat_number")} />
            </Field>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" loading={form.formState.isSubmitting}>
          <Save className="h-4 w-4" /> Save profile
        </Button>
      </div>
    </form>
  );
}

function useSaveSettings(defaults: UserSettings) {
  const { user } = useAuth();
  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: { ...defaults, payment_accounts: defaults.payment_accounts ?? "[]" },
  });
  const submit = form.handleSubmit(async (values) => {
    if (!user) return;
    try {
      const payload: Partial<UserSettings> = {
        ...values,
        payment_accounts: values.payment_accounts ?? defaults.payment_accounts ?? "[]",
      };
      const projectTypes = values.project_types ?? defaults.project_types;
      const projectNames = values.project_names ?? defaults.project_names;
      const projectClients = values.project_clients ?? defaults.project_clients;
      if (projectTypes !== undefined) payload.project_types = projectTypes;
      else delete payload.project_types;
      if (projectNames !== undefined) payload.project_names = projectNames;
      else delete payload.project_names;
      if (projectClients !== undefined) payload.project_clients = projectClients;
      else delete payload.project_clients;
      await saveSettings(user.id, payload);
      toast.success("Settings saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save settings");
    }
  });
  return { form, submit };
}

export function InvoiceSettingsForm({ settings }: { settings: UserSettings }) {
  const { form, submit } = useSaveSettings(settings);
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Invoice defaults</CardTitle>
          <CardDescription>
            Numbers are sequential per year and never reused, even after cancellation.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Invoice prefix" htmlFor="invoice_prefix" error={form.formState.errors.invoice_prefix?.message} required>
            <Input id="invoice_prefix" {...form.register("invoice_prefix")} placeholder="INV" />
          </Field>
          <Field
            label="Number format"
            htmlFor="invoice_number_format"
            hint="Tokens: {prefix} {year} {seq:3}"
            error={form.formState.errors.invoice_number_format?.message}
          >
            <Input id="invoice_number_format" {...form.register("invoice_number_format")} />
          </Field>
          <Field label="Starting number" htmlFor="invoice_start_number" error={form.formState.errors.invoice_start_number?.message}>
            <Input id="invoice_start_number" type="number" min="1" {...form.register("invoice_start_number")} />
          </Field>
          <Field label="Default currency" htmlFor="default_currency">
            <select id="default_currency" className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-base sm:text-sm" {...form.register("default_currency")}>
              {["EUR", "USD", "GBP", "SEK", "NOK", "DKK", "CHF", "CAD", "AUD", "BDT"].map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Default VAT rate (%)"
            htmlFor="default_tax_rate"
            hint="Set 0 unless you are VAT registered."
            error={form.formState.errors.default_tax_rate?.message}
          >
            <Input id="default_tax_rate" type="number" step="0.01" min="0" max="100" {...form.register("default_tax_rate")} />
          </Field>
          <Field label="Payment terms (days)" htmlFor="default_payment_terms_days">
            <Input id="default_payment_terms_days" type="number" min="0" max="365" {...form.register("default_payment_terms_days")} />
          </Field>
          <Field label="Default notes" htmlFor="default_notes" className="sm:col-span-2">
            <Textarea id="default_notes" rows={2} {...form.register("default_notes")} />
          </Field>
          <Field label="Default terms & conditions" htmlFor="default_terms" className="sm:col-span-2">
            <Textarea id="default_terms" rows={4} {...form.register("default_terms")} />
          </Field>
          <Field label="Invoice footer" htmlFor="invoice_footer" className="sm:col-span-2">
            <Input id="invoice_footer" {...form.register("invoice_footer")} />
          </Field>
        </CardContent>
      </Card>
      <div className="flex justify-end">
        <Button type="submit" loading={form.formState.isSubmitting}>
          <Save className="h-4 w-4" /> Save invoicing settings
        </Button>
      </div>
    </form>
  );
}

export function PaymentSettingsForm({ settings }: { settings: UserSettings }) {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<PaymentAccount[]>(() => getInitialPaymentAccounts(settings));
  const [instructions, setInstructions] = useState(settings.payment_instructions ?? "");
  const [saving, setSaving] = useState(false);

  const updateAccount = (id: string, patch: Partial<PaymentAccount>) => {
    setAccounts((current) => current.map((account) => (account.id === id ? { ...account, ...patch } : account)));
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await saveSettings(user.id, {
        payment_accounts: serializePaymentAccounts(accounts),
        payment_instructions: instructions,
      });
      toast.success("Payment settings saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save payment settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Payment accounts</CardTitle>
          <CardDescription>
            Add multiple payment accounts. Each invoice can show up to two selected payment methods.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {accounts.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
              No payment accounts yet. Add a payment link or bank account below.
            </p>
          ) : null}

          {accounts.map((account, index) => (
            <div key={account.id} className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {account.type === "link" ? <Link2 className="h-4 w-4" /> : <Landmark className="h-4 w-4" />}
                  {account.type === "link" ? "Payment link" : "Bank account"} {index + 1}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAccounts((current) => current.filter((item) => item.id !== account.id))}
                >
                  <Trash2 className="h-4 w-4" /> Remove
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Account label" htmlFor={`account-label-${account.id}`} className="sm:col-span-2">
                  <Input
                    id={`account-label-${account.id}`}
                    value={account.label}
                    onChange={(event) => updateAccount(account.id, { label: event.target.value })}
                    placeholder={account.type === "link" ? "Stripe / Revolut" : "Business bank account"}
                  />
                </Field>
                {account.type === "link" ? (
                  <Field label="Payment link" htmlFor={`account-url-${account.id}`} className="sm:col-span-2">
                    <Input
                      id={`account-url-${account.id}`}
                      type="url"
                      value={account.url}
                      onChange={(event) => updateAccount(account.id, { url: event.target.value })}
                      placeholder="https://buy.stripe.com/…"
                    />
                  </Field>
                ) : (
                  <>
                    <Field label="Bank name" htmlFor={`account-bank-${account.id}`}>
                      <Input
                        id={`account-bank-${account.id}`}
                        value={account.bank_name}
                        onChange={(event) => updateAccount(account.id, { bank_name: event.target.value })}
                      />
                    </Field>
                    <Field label="Account holder" htmlFor={`account-holder-${account.id}`}>
                      <Input
                        id={`account-holder-${account.id}`}
                        value={account.account_holder}
                        onChange={(event) => updateAccount(account.id, { account_holder: event.target.value })}
                      />
                    </Field>
                    <Field label="IBAN" htmlFor={`account-iban-${account.id}`}>
                      <Input
                        id={`account-iban-${account.id}`}
                        value={account.iban}
                        onChange={(event) => updateAccount(account.id, { iban: event.target.value })}
                        placeholder="FI…"
                      />
                    </Field>
                    <Field label="BIC / SWIFT / ACH" htmlFor={`account-bic-${account.id}`}>
                      <Input
                        id={`account-bic-${account.id}`}
                        value={account.bic}
                        onChange={(event) => updateAccount(account.id, { bic: event.target.value })}
                      />
                    </Field>
                  </>
                )}
                <Field label="Account note (optional)" htmlFor={`account-note-${account.id}`} className="sm:col-span-2">
                  <Input
                    id={`account-note-${account.id}`}
                    value={account.instructions}
                    onChange={(event) => updateAccount(account.id, { instructions: event.target.value })}
                    placeholder="Include the invoice number as the payment reference."
                  />
                </Field>
              </div>
            </div>
          ))}

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setAccounts((current) => [...current, createPaymentAccount("link")])}>
              <Plus className="h-4 w-4" /> Add payment link
            </Button>
            <Button type="button" variant="outline" onClick={() => setAccounts((current) => [...current, createPaymentAccount("bank")])}>
              <Plus className="h-4 w-4" /> Add bank account
            </Button>
          </div>

          <Field label="General payment instructions" htmlFor="payment_instructions">
            <Textarea
              id="payment_instructions"
              rows={2}
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
              placeholder="Include the invoice number as the payment reference."
            />
          </Field>
        </CardContent>
      </Card>
      <div className="flex justify-end">
        <Button type="submit" loading={saving}>
          <Save className="h-4 w-4" /> Save payment settings
        </Button>
      </div>
    </form>
  );
}

export function EmailSettingsForm({ settings }: { settings: UserSettings }) {
  const { form, submit } = useSaveSettings(settings);
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Email defaults</CardTitle>
          <CardDescription>
            Available placeholders: {"{{client_name}}"}, {"{{invoice_number}}"},{" "}
            {"{{issue_date}}"}, {"{{due_date}}"}, {"{{total}}"}, {"{{business_name}}"},{" "}
            {"{{sender_name}}"}, {"{{website}}"}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Sender name" htmlFor="email_sender_name">
              <Input id="email_sender_name" {...form.register("email_sender_name")} />
            </Field>
            <Field label="Reply-to email" htmlFor="email_sender_email" error={form.formState.errors.email_sender_email?.message}>
              <Input id="email_sender_email" type="email" {...form.register("email_sender_email")} />
            </Field>
          </div>
          <Field label="Default subject" htmlFor="email_default_subject">
            <Input id="email_default_subject" {...form.register("email_default_subject")} />
          </Field>
          <Field label="Default message" htmlFor="email_default_body">
            <Textarea id="email_default_body" rows={14} className="font-mono text-xs" {...form.register("email_default_body")} />
          </Field>
          <p className="text-xs text-muted-foreground">
            The sending address itself (<code>RESEND_FROM_EMAIL</code>) is configured on the server
            for security and must be a domain verified in Resend.
          </p>
        </CardContent>
      </Card>
      <div className="flex justify-end">
        <Button type="submit" loading={form.formState.isSubmitting}>
          <Save className="h-4 w-4" /> Save email settings
        </Button>
      </div>
    </form>
  );
}

export function AppearanceSettingsForm({ settings }: { settings: UserSettings }) {
  const { theme, setTheme } = useTheme();
  const { user } = useAuth();
  const [saving, setSaving] = useState(false);
  const current = (theme === "light" ? "light" : "dark") as "dark" | "light";

  const change = async (value: "dark" | "light") => {
    setTheme(value);
    if (!user) return;
    setSaving(true);
    try {
      await saveSettings(user.id, { theme: value });
      toast.success("Theme preference saved");
    } catch {
      toast.error("Theme applied, but the preference could not be saved");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>
          Dark mode is the default for first-time visitors. Your choice is remembered on this device.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ThemeSegmentedControl value={current} onChange={change} />
        <p className="text-xs text-muted-foreground">
          {saving ? "Saving…" : ""}
        </p>
        <div className="rounded-lg border border-border bg-muted/30 p-3">
          <p className="text-sm font-medium">Brand palette</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[
              { name: "Turquoise Blue", hex: "#71C9CE" },
              { name: "Light Turquoise", hex: "#A6E3E9" },
              { name: "Pale Aqua", hex: "#CBF1F5" },
              { name: "Ice Blue", hex: "#E3FDFD" },
            ].map((color) => (
              <div key={color.hex} className="flex items-center gap-2 rounded-md border border-border bg-card px-2 py-1">
                <span className="h-4 w-4 rounded-sm border border-black/10" style={{ backgroundColor: color.hex }} />
                <span className="text-xs">
                  {color.name} <span className="text-muted-foreground">{color.hex}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
