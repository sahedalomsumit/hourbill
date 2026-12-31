import type { SyncEntity } from "@/types/db";

/**
 * Maps a synced entity to its Appwrite table and local IndexedDB store.
 *
 * Appwrite's row IDs are our domain IDs, so a row and a local record always
 * share the same identifier.
 */
export const TABLES: Record<SyncEntity, { table: string; store: string }> = {
  profiles: { table: "profiles", store: "profiles" },
  user_settings: { table: "user_settings", store: "settings" },
  clients: { table: "clients", store: "clients" },
  invoices: { table: "invoices", store: "invoices" },
  invoice_items: { table: "invoice_items", store: "invoice_items" },
  payments: { table: "payments", store: "payments" },
  email_logs: { table: "email_logs", store: "email_logs" },
  invoice_sequences: { table: "invoice_sequences", store: "sequences" },
};

/** Per-row permissions: only the owning user may touch the row. */
export function ownerPermissions(userId: string): string[] {
  return [
    `read("user:${userId}")`,
    `update("user:${userId}")`,
    `delete("user:${userId}")`,
  ];
}

export function filePermissions(userId: string): string[] {
  return [`read("user:${userId}")`, `update("user:${userId}")`, `delete("user:${userId}")`];
}

/**
 * Converts a local record into an Appwrite row payload.
 *
 * Local bookkeeping fields (`_pending`, …) and Appwrite metadata (`$id`, …)
 * never leave the browser, and the primary key travels as the row ID rather
 * than as a column.
 */
export function toRowData(record: Record<string, unknown>): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  const nullableStrings = new Set([
    "avatar_url",
    "logo_url",
    "credit_note_for",
    "pdf_path",
    "provider_id",
    "error",
  ]);
  for (const [key, value] of Object.entries(record)) {
    if (key === "id" || key.startsWith("_") || key.startsWith("$")) continue;
    if (value === undefined) continue;
    if (value === null) {
      // Appwrite optional columns accept omitted values, not JSON null. Empty
      // strings are valid and let nullable string fields be cleared on update.
      if (nullableStrings.has(key)) data[key] = "";
      continue;
    }
    const type = typeof value;
    if (type === "string" || type === "number" || type === "boolean") {
      data[key] = value;
    }
    // Arrays and nested objects (e.g. invoice items) live in their own table.
  }
  return data;
}

/** Converts an Appwrite row into a local record, restoring `id`. */
export function fromRow(row: Record<string, unknown>): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (key.startsWith("$")) continue;
    record[key] = value;
  }
  record.id = String(row.$id ?? "");
  return record;
}

