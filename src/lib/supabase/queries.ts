import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Client, Invoice, InvoiceItem, Profile, UserSettings } from "@/types/db";
import type { InvoicePdfInput } from "@/lib/pdf/invoice-pdf";
import { toNumber } from "@/lib/utils/money";
import { defaultSettings } from "@/lib/constants";

function numeric<T extends Record<string, unknown>>(row: T, fields: string[]): T {
  const out = { ...row };
  for (const field of fields) {
    if (field in out) (out as Record<string, unknown>)[field] = toNumber(out[field]);
  }
  return out;
}

/** Loads everything needed to render an invoice, protected by RLS. */
export async function loadInvoiceBundle(
  supabase: SupabaseClient,
  invoiceId: string,
): Promise<InvoicePdfInput | null> {
  const { data: invoiceRow, error } = await supabase
    .from("invoices")
    .select("*")
    .eq("id", invoiceId)
    .maybeSingle();

  if (error || !invoiceRow) return null;
  const invoice = numeric(invoiceRow as unknown as Record<string, unknown>, [
    "discount_value",
    "subtotal",
    "discount_amount",
    "taxable_amount",
    "tax_amount",
    "total",
    "amount_paid",
    "balance_due",
  ]) as unknown as Invoice;

  const [itemsResult, clientResult, profileResult, settingsResult] = await Promise.all([
    supabase
      .from("invoice_items")
      .select("*")
      .eq("invoice_id", invoiceId)
      .is("deleted_at", null)
      .order("position", { ascending: true }),
    supabase.from("clients").select("*").eq("id", invoice.client_id).maybeSingle(),
    supabase.from("profiles").select("*").eq("id", invoice.user_id).maybeSingle(),
    supabase.from("user_settings").select("*").eq("user_id", invoice.user_id).maybeSingle(),
  ]);

  if (!clientResult.data || !profileResult.data) return null;

  const items = (itemsResult.data ?? []).map((row) =>
    numeric(row as unknown as Record<string, unknown>, [
      "quantity",
      "unit_price",
      "tax_rate",
      "line_subtotal",
      "line_tax",
      "line_total",
    ]),
  ) as unknown as InvoiceItem[];

  return {
    invoice: { ...invoice, items },
    client: clientResult.data as Client,
    profile: profileResult.data as Profile,
    settings: (settingsResult.data as UserSettings | null) ?? defaultSettings(invoice.user_id),
  };
}

export async function getAuthenticatedUser(supabase: SupabaseClient) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
