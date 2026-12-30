import "server-only";
import { Query, type TablesDB } from "node-appwrite";
import type { Client, Invoice, InvoiceItem, Profile, UserSettings } from "@/types/db";
import type { InvoicePdfInput } from "@/lib/pdf/invoice-pdf";
import { defaultSettings } from "@/lib/constants";
import { fromRow } from "./rows";
import { DATABASE_ID } from "./server";

function numeric<T extends Record<string, unknown>>(row: T, fields: string[]): T {
  const out = { ...row };
  for (const field of fields) {
    if (field in out) (out as Record<string, unknown>)[field] = Number(out[field] ?? 0);
  }
  return out;
}

const INVOICE_NUMBERS = [
  "discount_value",
  "subtotal",
  "discount_amount",
  "taxable_amount",
  "tax_amount",
  "total",
  "amount_paid",
  "balance_due",
];

const ITEM_NUMBERS = [
  "quantity",
  "unit_price",
  "tax_rate",
  "line_subtotal",
  "line_tax",
  "line_total",
];

async function getRow(
  tables: TablesDB,
  tableId: string,
  rowId: string,
): Promise<Record<string, unknown> | null> {
  try {
    const row = await tables.getRow({ databaseId: DATABASE_ID, tableId, rowId });
    return fromRow(row as unknown as Record<string, unknown>);
  } catch (error) {
    if ((error as { code?: number }).code === 404) return null;
    throw error;
  }
}

/**
 * Loads everything needed to render an invoice.
 *
 * Reads run with the caller's JWT, so Appwrite's per-row permissions decide
 * what is visible — the same rules the browser obeys.
 */
export async function loadInvoiceBundle(
  tables: TablesDB,
  invoiceId: string,
): Promise<InvoicePdfInput | null> {
  const invoiceRow = await getRow(tables, "invoices", invoiceId);
  if (!invoiceRow) return null;
  const invoice = numeric(invoiceRow, INVOICE_NUMBERS) as unknown as Invoice;

  const [itemsList, clientRow, profileRow, settingsRow] = await Promise.all([
    tables.listRows({
      databaseId: DATABASE_ID,
      tableId: "invoice_items",
      queries: [
        Query.equal("invoice_id", invoiceId),
        Query.isNull("deleted_at"),
        Query.orderAsc("position"),
        Query.limit(500),
      ],
    }),
    getRow(tables, "clients", invoice.client_id),
    getRow(tables, "profiles", invoice.user_id),
    getRow(tables, "user_settings", invoice.user_id),
  ]);

  if (!clientRow || !profileRow) return null;

  const items = (itemsList.rows ?? []).map((row) =>
    numeric(fromRow(row as unknown as Record<string, unknown>), ITEM_NUMBERS),
  ) as unknown as InvoiceItem[];

  return {
    invoice: { ...invoice, items },
    client: clientRow as unknown as Client,
    profile: profileRow as unknown as Profile,
    settings: (settingsRow as unknown as UserSettings | null) ?? defaultSettings(invoice.user_id),
  };
}
