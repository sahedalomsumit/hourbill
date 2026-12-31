import { getDB, type LocalRecord } from "@/lib/offline/db";
import { calculateInvoiceTotals, balanceOf } from "@/lib/invoices/calculate";
import { statusAfterPayment } from "@/lib/invoices/status";
import { formatInvoiceNumber, invoiceYear, sequenceFromNumber } from "@/lib/invoices/numbering";
import { allocateRemoteNumber, sequenceRowId } from "@/lib/appwrite/numbering";
import { defaultProfile, defaultSettings } from "@/lib/constants";
import { nowISO, todayISO } from "@/lib/utils/dates";
import { roundMoney, toNumber } from "@/lib/utils/money";
import type {
  Client,
  Currency,
  EmailLog,
  EmailStatus,
  Invoice,
  InvoiceItem,
  InvoiceSequence,
  InvoiceStatus,
  InvoiceWithItems,
  OutboxEntry,
  Payment,
  Profile,
  SyncEntity,
  UserSettings,
} from "@/types/db";
import type { ClientFormValues, InvoiceFormValues, PaymentFormValues } from "@/schemas";

export const CHANGE_EVENT = "im:data-changed";

export type ChangeSource = "local" | "remote";

export function notifyChange(source: ChangeSource = "local") {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<ChangeSource>(CHANGE_EVENT, { detail: source }));
  }
}

export function onDataChange(handler: (source: ChangeSource) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (event: Event) => {
    const source = event instanceof CustomEvent ? event.detail : "local";
    handler(source === "remote" ? "remote" : "local");
  };
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}

function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function nextVersion(version?: number): number {
  return (version ?? 0) + 1;
}

async function enqueue(
  entity: SyncEntity,
  entityId: string,
  operation: "upsert" | "delete" = "upsert",
): Promise<void> {
  const db = await getDB();
  const tx = db.transaction("outbox", "readwrite");
  const store = tx.objectStore("outbox");
  const entries = await store.index("by-entity").getAll(entity);
  const existing = entries.find(
    (entry) => entry.entity === entity && entry.entity_id === entityId,
  );
  const entry: OutboxEntry = {
    ...(existing ?? {}),
    id: existing?.id ?? uuid(),
    entity,
    entity_id: entityId,
    // The local record is authoritative, so the latest operation wins.
    operation,
    created_at: existing?.created_at ?? nowISO(),
    attempts: existing?.attempts ?? 0,
    last_error: existing?.last_error ?? null,
  };
  if (existing) await store.put(entry);
  else await store.add(entry);
  await tx.done;
}

/* -------------------------------------------------------------------------- */
/* Profile & settings                                                          */
/* -------------------------------------------------------------------------- */

export async function ensureUserDefaults(userId: string): Promise<void> {
  const db = await getDB();
  const profile = await db.get("profiles", userId);
  if (!profile) {
    await db.put("profiles", { ...defaultProfile(userId), _pending: true });
    await enqueue("profiles", userId);
  }
  const settings = await db.get("settings", userId);
  if (!settings) {
    await db.put("settings", { ...defaultSettings(userId), _pending: true });
    await enqueue("user_settings", userId);
  }
}

export async function getProfile(userId: string): Promise<Profile> {
  await ensureUserDefaults(userId);
  const db = await getDB();
  const row = await db.get("profiles", userId);
  return (row ?? defaultProfile(userId)) as Profile;
}

export async function saveProfile(userId: string, patch: Partial<Profile>): Promise<Profile> {
  const db = await getDB();
  const current = (await db.get("profiles", userId)) ?? defaultProfile(userId);
  const record: LocalRecord<Profile> = {
    ...current,
    ...patch,
    id: userId,
    user_id: userId,
    updated_at: nowISO(),
    version: nextVersion(current.version),
    _pending: true,
  };
  await db.put("profiles", record);
  await enqueue("profiles", userId);
  notifyChange();
  return record;
}

export async function getSettings(userId: string): Promise<UserSettings> {
  await ensureUserDefaults(userId);
  const db = await getDB();
  const row = await db.get("settings", userId);
  return (row ?? defaultSettings(userId)) as UserSettings;
}

export async function saveSettings(
  userId: string,
  patch: Partial<UserSettings>,
): Promise<UserSettings> {
  const db = await getDB();
  const current = (await db.get("settings", userId)) ?? defaultSettings(userId);
  const record: LocalRecord<UserSettings> = {
    ...current,
    ...patch,
    id: userId,
    user_id: userId,
    updated_at: nowISO(),
    version: nextVersion(current.version),
    _pending: true,
  };
  await db.put("settings", record);
  await enqueue("user_settings", userId);
  notifyChange();
  return record;
}

/* -------------------------------------------------------------------------- */
/* Clients                                                                     */
/* -------------------------------------------------------------------------- */

export async function listClients(userId: string): Promise<Client[]> {
  const db = await getDB();
  const rows = (await db.getAllFromIndex("clients", "by-user", userId)) as LocalRecord<Client>[];
  return rows
    .filter((c) => !c.deleted_at)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getClient(id: string): Promise<Client | null> {
  const db = await getDB();
  const row = await db.get("clients", id);
  if (!row || row.deleted_at) return null;
  return row as Client;
}

export async function saveClient(
  userId: string,
  values: ClientFormValues,
  existing?: Client | null,
): Promise<Client> {
  const db = await getDB();
  const now = nowISO();
  const record: LocalRecord<Client> = {
    id: existing?.id ?? uuid(),
    user_id: userId,
    name: values.name,
    company_name: values.company_name ?? "",
    email: values.email ?? "",
    phone: values.phone ?? "",
    address_line1: values.address_line1 ?? "",
    address_line2: values.address_line2 ?? "",
    city: values.city ?? "",
    postal_code: values.postal_code ?? "",
    country: values.country ?? "",
    vat_number: values.vat_number ?? "",
    website: values.website ?? "",
    notes: values.notes ?? "",
    archived: existing?.archived ?? false,
    created_at: existing?.created_at ?? now,
    updated_at: now,
    version: nextVersion(existing?.version),
    deleted_at: null,
    _pending: true,
  };
  await db.put("clients", record);
  await enqueue("clients", record.id);
  notifyChange();
  return record;
}

/** Deletes a client together with all of its invoices, line items and payments. */
export async function deleteClient(id: string): Promise<{ ok: boolean; reason?: string }> {
  const db = await getDB();
  const current = await db.get("clients", id);
  if (!current) return { ok: false, reason: "Client not found" };
  const invoiceKeys = await db.getAllKeysFromIndex("invoices", "by-client", id);
  for (const key of invoiceKeys) {
    const invoice = await db.get("invoices", key);
    if (invoice && !invoice.deleted_at) await deleteInvoice(String(key));
  }
  const latest = await db.get("clients", id);
  if (!latest) return { ok: false, reason: "Client not found" };
  await db.put("clients", {
    ...latest,
    deleted_at: nowISO(),
    updated_at: nowISO(),
    version: nextVersion(latest.version),
    _pending: true,
  });
  await enqueue("clients", id, "delete");
  notifyChange();
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Invoice numbering                                                           */
/* -------------------------------------------------------------------------- */

async function findSequence(
  userId: string,
  year: number,
  prefix: string,
): Promise<LocalRecord<InvoiceSequence> | undefined> {
  const db = await getDB();
  const rows = (await db.getAllFromIndex("sequences", "by-user", userId)) as LocalRecord<InvoiceSequence>[];
  const matches = rows.filter(
    (row) =>
      !row.deleted_at && row.year === year && row.prefix.toUpperCase() === prefix.toUpperCase(),
  );
  if (matches.length === 0) return undefined;
  // Rows created before the Appwrite migration may carry a random id.
  const canonical = sequenceRowId(year, prefix);
  return matches.find((row) => row.id === canonical) ?? matches[0];
}

/**
 * Reserves the next invoice number for a year. Numbers are never reused:
 * the sequence only moves forward, even if an invoice is deleted or cancelled.
 *
 * Numbers are allocated locally (so they work offline) and reconciled with the
 * server counter whenever the app is online, which reassigns a draft's number
 * if two devices ever produce the same one.
 */
export async function reserveInvoiceNumber(
  userId: string,
  issueDate: string,
): Promise<string> {
  const db = await getDB();
  const settings = await getSettings(userId);
  const year = invoiceYear(issueDate);
  const prefix = (settings.invoice_prefix || "INV").trim().toUpperCase();

  // Establish the local baseline first so an offline backlog can never be
  // duplicated by a server sequence that is behind.
  const invoices = (await db.getAllFromIndex("invoices", "by-user", userId)) as Invoice[];
  let highestUsed = 0;
  for (const invoice of invoices) {
    if (!invoice.invoice_number) continue;
    if (!invoice.invoice_number.toUpperCase().includes(`${prefix}-${year}`)) continue;
    highestUsed = Math.max(highestUsed, sequenceFromNumber(invoice.invoice_number));
  }

  const existing = await findSequence(userId, year, prefix);
  const floor = Math.max(highestUsed, (settings.invoice_start_number || 1) - 1);
  const lastNumber = Math.max(existing?.last_number ?? 0, floor);
  const next = lastNumber + 1;

  // While online with a configured Appwrite project, the server counter is
  // authoritative: it hands out each sequence number exactly once. `min`
  // protects numbers already used on this device while offline.
  if (typeof navigator !== "undefined" && navigator.onLine) {
    try {
      const sdk = (await import("@/lib/appwrite/client")).getAppwrite();
      if (sdk) {
        const allocated = await allocateRemoteNumber(sdk.tables, sdk.databaseId, userId, {
          prefix,
          year,
          format: settings.invoice_number_format,
          min: lastNumber,
        });
        if (allocated) {
          await syncSequenceFromNumber(userId, allocated.number, year, prefix);
          return allocated.number;
        }
      }
    } catch {
      // Offline, signed out or tables missing: fall back to the local counter.
    }
  }

  const record: LocalRecord<InvoiceSequence> = {
    id: existing?.id ?? sequenceRowId(year, prefix),
    user_id: userId,
    year,
    prefix,
    last_number: next,
    created_at: existing?.created_at ?? nowISO(),
    updated_at: nowISO(),
    version: nextVersion(existing?.version),
    deleted_at: null,
    _pending: true,
  };
  await db.put("sequences", record);

  return formatInvoiceNumber(prefix, year, next, settings.invoice_number_format);
}

export async function syncSequenceFromNumber(
  userId: string,
  invoiceNumber: string,
  year: number,
  prefix: string,
): Promise<void> {
  const db = await getDB();
  const used = sequenceFromNumber(invoiceNumber);
  const existing = await findSequence(userId, year, prefix);
  if (used <= (existing?.last_number ?? 0)) return;
  await db.put("sequences", {
    id: existing?.id ?? sequenceRowId(year, prefix),
    user_id: userId,
    year,
    prefix: prefix.toUpperCase(),
    last_number: used,
    created_at: existing?.created_at ?? nowISO(),
    updated_at: nowISO(),
    version: nextVersion(existing?.version),
    deleted_at: null,
    _pending: true,
  });
}

/* -------------------------------------------------------------------------- */
/* Invoices                                                                    */
/* -------------------------------------------------------------------------- */

function buildItems(
  userId: string,
  invoiceId: string,
  values: InvoiceFormValues,
  totals: ReturnType<typeof calculateInvoiceTotals>,
  existingIds: Map<number, string> = new Map(),
): LocalRecord<InvoiceItem>[] {
  const now = nowISO();
  return values.items.map((item, index) => {
    const line = totals.lines[index];
    return {
      id: existingIds.get(index) ?? uuid(),
      user_id: userId,
      invoice_id: invoiceId,
      position: index,
      description: item.description,
      quantity: roundMoney(toNumber(item.quantity)),
      unit: item.unit ?? "",
      unit_price: roundMoney(toNumber(item.unit_price)),
      tax_rate: roundMoney(toNumber(item.tax_rate)),
      line_subtotal: line.line_subtotal,
      line_tax: line.line_tax,
      line_total: line.line_total,
      created_at: now,
      updated_at: now,
      version: 1,
      deleted_at: null,
      _pending: true,
    };
  });
}

export interface CreateInvoiceOptions {
  status?: Extract<InvoiceStatus, "draft" | "sent">;
}

export async function createInvoice(
  userId: string,
  values: InvoiceFormValues,
  options: CreateInvoiceOptions = {},
): Promise<InvoiceWithItems> {
  const db = await getDB();
  const settings = await getSettings(userId);
  const totals = calculateInvoiceTotals(
    values.items,
    values.discount_type,
    values.discount_value,
    values.tax_treatment,
  );
  const now = nowISO();
  const invoiceNumber = await reserveInvoiceNumber(userId, values.issue_date);
  const status = options.status ?? "draft";
  const invoiceId = uuid();

  const invoice: LocalRecord<Invoice> = {
    id: invoiceId,
    user_id: userId,
    invoice_number: invoiceNumber,
    client_id: values.client_id,
    issue_date: values.issue_date,
    due_date: values.due_date,
    currency: values.currency,
    status,
    payment_terms: values.payment_terms || `${settings.default_payment_terms_days} days`,
    reference: values.reference ?? "",
    purchase_order: values.purchase_order ?? "",
    project_type: values.project_type ?? "",
    project_name: values.project_name ?? "",
    payment_account_1: values.payment_account_1 ?? "",
    payment_account_2: values.payment_account_2 ?? "",
    notes: values.notes ?? "",
    terms: values.terms ?? "",
    discount_type: values.discount_type,
    discount_value: roundMoney(toNumber(values.discount_value)),
    tax_treatment: values.tax_treatment,
    subtotal: totals.subtotal,
    discount_amount: totals.discount_amount,
    taxable_amount: totals.taxable_amount,
    tax_amount: totals.tax_amount,
    total: totals.total,
    amount_paid: 0,
    balance_due: totals.total,
    sent_at: status === "sent" ? now : null,
    paid_at: null,
    cancelled_at: null,
    archived: false,
    credit_note_for: null,
    pdf_path: null,
    last_emailed_at: null,
    created_at: now,
    updated_at: now,
    version: 1,
    deleted_at: null,
    _pending: true,
  };

  const items = buildItems(userId, invoiceId, values, totals);

  const tx = db.transaction(["invoices", "invoice_items", "outbox"], "readwrite");
  await tx.objectStore("invoices").put(invoice);
  for (const item of items) await tx.objectStore("invoice_items").put(item);
  const entries: OutboxEntry[] = [
    {
      id: uuid(),
      entity: "invoices",
      entity_id: invoiceId,
      operation: "upsert",
      created_at: now,
      attempts: 0,
      last_error: null,
    },
    ...items.map((item) => ({
      id: uuid(),
      entity: "invoice_items" as SyncEntity,
      entity_id: item.id,
      operation: "upsert" as const,
      created_at: now,
      attempts: 0,
      last_error: null,
    })),
  ];
  for (const entry of entries) await tx.objectStore("outbox").put(entry);
  await tx.done;

  notifyChange();
  return { ...invoice, items };
}

export async function listInvoices(userId: string): Promise<InvoiceWithItems[]> {
  const db = await getDB();
  const [invoiceRows, itemRows] = await Promise.all([
    db.getAllFromIndex("invoices", "by-user", userId),
    db.getAll("invoice_items"),
  ]);
  const byInvoice = new Map<string, InvoiceItem[]>();
  for (const item of itemRows as LocalRecord<InvoiceItem>[]) {
    if (item.deleted_at) continue;
    const key = item.invoice_id;
    if (!byInvoice.has(key)) byInvoice.set(key, []);
    byInvoice.get(key)!.push(item);
  }
  return (invoiceRows as LocalRecord<Invoice>[])
    .filter((inv) => !inv.deleted_at)
    .sort((a, b) => {
      if (a.issue_date === b.issue_date) return b.invoice_number.localeCompare(a.invoice_number);
      return b.issue_date.localeCompare(a.issue_date);
    })
    .map((inv) => ({
      ...inv,
      items: (byInvoice.get(inv.id) ?? []).sort((a, b) => a.position - b.position),
    }));
}

export async function getInvoice(id: string): Promise<InvoiceWithItems | null> {
  const db = await getDB();
  const invoice = await db.get("invoices", id);
  if (!invoice || invoice.deleted_at) return null;
  const items = (await db.getAllFromIndex("invoice_items", "by-invoice", id)) as LocalRecord<InvoiceItem>[];
  return {
    ...(invoice as Invoice),
    items: items.filter((i) => !i.deleted_at).sort((a, b) => a.position - b.position),
  };
}

/**
 * Edits an invoice. Financial fields are only editable while the invoice is a
 * draft — issued invoices must be corrected with a credit note or cancellation.
 */
export async function updateInvoice(
  id: string,
  values: InvoiceFormValues,
  options: { allowFinancialEdit?: boolean } = {},
): Promise<InvoiceWithItems> {
  const db = await getDB();
  const current = await db.get("invoices", id);
  if (!current) throw new Error("Invoice not found");
  if (current.deleted_at) throw new Error("Invoice has been deleted");

  const financialLock = current.status !== "draft" && !options.allowFinancialEdit;
  const totals = calculateInvoiceTotals(
    values.items,
    values.discount_type,
    values.discount_value,
    values.tax_treatment,
  );
  const now = nowISO();
  const amountPaid = current.amount_paid ?? 0;

  const updated: LocalRecord<Invoice> = {
    ...current,
    client_id: financialLock ? current.client_id : values.client_id,
    issue_date: financialLock ? current.issue_date : values.issue_date,
    due_date: financialLock ? current.due_date : values.due_date,
    currency: financialLock ? current.currency : values.currency,
    payment_terms: values.payment_terms,
    reference: values.reference ?? current.reference,
    purchase_order: values.purchase_order ?? current.purchase_order,
    project_type: values.project_type ?? current.project_type ?? "",
    project_name: values.project_name ?? current.project_name ?? "",
    payment_account_1: values.payment_account_1 ?? current.payment_account_1 ?? "",
    payment_account_2: values.payment_account_2 ?? current.payment_account_2 ?? "",
    notes: values.notes ?? current.notes,
    terms: values.terms ?? current.terms,
    discount_type: financialLock ? current.discount_type : values.discount_type,
    discount_value: financialLock ? current.discount_value : roundMoney(toNumber(values.discount_value)),
    tax_treatment: financialLock ? current.tax_treatment : values.tax_treatment,
    subtotal: financialLock ? current.subtotal : totals.subtotal,
    discount_amount: financialLock ? current.discount_amount : totals.discount_amount,
    taxable_amount: financialLock ? current.taxable_amount : totals.taxable_amount,
    tax_amount: financialLock ? current.tax_amount : totals.tax_amount,
    total: financialLock ? current.total : totals.total,
    balance_due: balanceOf(financialLock ? current.total : totals.total, amountPaid),
    status: statusAfterPayment(financialLock ? current.total : totals.total, amountPaid, current.status),
    updated_at: now,
    version: nextVersion(current.version),
    _pending: true,
  };

  // Read existing items before opening the transaction: awaiting a separate
  // IndexedDB request while the transaction is idle lets it auto-commit, which
  // would make the subsequent writes fail with "The transaction has finished".
  const existing = financialLock
    ? []
    : ((await db.getAllFromIndex("invoice_items", "by-invoice", id)) as LocalRecord<InvoiceItem>[]);

  const tx = db.transaction(["invoices", "invoice_items", "outbox"], "readwrite");
  await tx.objectStore("invoices").put(updated);

  if (!financialLock) {
    for (const item of existing) {
      if (item.deleted_at) continue;
      await tx.objectStore("invoice_items").put({
        ...item,
        deleted_at: now,
        updated_at: now,
        version: nextVersion(item.version),
        _pending: true,
      });
      await tx.objectStore("outbox").put({
        id: uuid(),
        entity: "invoice_items",
        entity_id: item.id,
        operation: "delete",
        created_at: now,
        attempts: 0,
        last_error: null,
      } satisfies OutboxEntry);
    }
    const items = buildItems(updated.user_id, id, values, totals);
    for (const item of items) {
      await tx.objectStore("invoice_items").put(item);
      await tx.objectStore("outbox").put({
        id: uuid(),
        entity: "invoice_items",
        entity_id: item.id,
        operation: "upsert",
        created_at: now,
        attempts: 0,
        last_error: null,
      } satisfies OutboxEntry);
    }
  }

  await tx.objectStore("outbox").put({
    id: uuid(),
    entity: "invoices",
    entity_id: id,
    operation: "upsert",
    created_at: now,
    attempts: 0,
    last_error: null,
  } satisfies OutboxEntry);
  await tx.done;

  notifyChange();
  return (await getInvoice(id))!;
}

export async function setInvoiceStatus(
  id: string,
  status: InvoiceStatus,
  extra: Partial<Invoice> = {},
): Promise<void> {
  const db = await getDB();
  const current = await db.get("invoices", id);
  if (!current) throw new Error("Invoice not found");
  const now = nowISO();
  await db.put("invoices", {
    ...current,
    ...extra,
    status,
    updated_at: now,
    version: nextVersion(current.version),
    _pending: true,
  });
  await enqueue("invoices", id);
  notifyChange();
}

export async function issueInvoice(id: string): Promise<void> {
  const current = await getInvoice(id);
  if (!current) throw new Error("Invoice not found");
  if (current.status !== "draft") return;
  await setInvoiceStatus(id, "sent", { sent_at: nowISO() });
}

export async function cancelInvoice(id: string): Promise<void> {
  await setInvoiceStatus(id, "cancelled", { cancelled_at: nowISO() });
}

/** Deletes an invoice together with its line items, payments and email logs. */
export async function deleteInvoice(id: string): Promise<{ ok: boolean; reason?: string }> {
  const db = await getDB();
  const current = await db.get("invoices", id);
  if (!current) return { ok: false, reason: "Invoice not found" };
  const now = nowISO();
  const [items, payments, emails] = await Promise.all([
    db.getAllFromIndex("invoice_items", "by-invoice", id) as Promise<LocalRecord<InvoiceItem>[]>,
    db.getAllFromIndex("payments", "by-invoice", id) as Promise<LocalRecord<Payment>[]>,
    db.getAllFromIndex("email_logs", "by-invoice", id) as Promise<LocalRecord<EmailLog>[]>,
  ]);
  const tx = db.transaction(
    ["invoices", "invoice_items", "payments", "email_logs", "outbox"],
    "readwrite",
  );
  await tx.objectStore("invoices").put({
    ...current,
    deleted_at: now,
    updated_at: now,
    version: nextVersion(current.version),
    _pending: true,
  });
  await tx.objectStore("outbox").put({
    id: uuid(),
    entity: "invoices",
    entity_id: id,
    operation: "delete",
    created_at: now,
    attempts: 0,
    last_error: null,
  } satisfies OutboxEntry);

  for (const item of items) {
    if (item.deleted_at) continue;
    await tx.objectStore("invoice_items").put({
      ...item,
      deleted_at: now,
      updated_at: now,
      version: nextVersion(item.version),
      _pending: true,
    });
    await tx.objectStore("outbox").put({
      id: uuid(),
      entity: "invoice_items",
      entity_id: item.id,
      operation: "delete",
      created_at: now,
      attempts: 0,
      last_error: null,
    } satisfies OutboxEntry);
  }
  for (const payment of payments) {
    if (payment.deleted_at) continue;
    await tx.objectStore("payments").put({
      ...payment,
      deleted_at: now,
      updated_at: now,
      version: nextVersion(payment.version),
      _pending: true,
    });
    await tx.objectStore("outbox").put({
      id: uuid(),
      entity: "payments",
      entity_id: payment.id,
      operation: "delete",
      created_at: now,
      attempts: 0,
      last_error: null,
    } satisfies OutboxEntry);
  }
  for (const email of emails) {
    if (email.deleted_at) continue;
    await tx.objectStore("email_logs").put({
      ...email,
      deleted_at: now,
      updated_at: now,
      version: nextVersion(email.version),
      _pending: true,
    });
    await tx.objectStore("outbox").put({
      id: uuid(),
      entity: "email_logs",
      entity_id: email.id,
      operation: "delete",
      created_at: now,
      attempts: 0,
      last_error: null,
    } satisfies OutboxEntry);
  }
  await tx.done;
  notifyChange();
  return { ok: true };
}

export async function duplicateInvoice(id: string): Promise<InvoiceWithItems> {
  const source = await getInvoice(id);
  if (!source) throw new Error("Invoice not found");
  const values: InvoiceFormValues = {
    client_id: source.client_id,
    issue_date: todayISO(),
    due_date: source.due_date,
    currency: source.currency as Currency,
    payment_terms: source.payment_terms,
    reference: "",
    purchase_order: "",
    project_type: source.project_type ?? "",
    project_name: source.project_name ?? "",
    payment_account_1: source.payment_account_1 ?? "",
    payment_account_2: source.payment_account_2 ?? "",
    notes: source.notes,
    terms: source.terms,
    discount_type: source.discount_type,
    discount_value: source.discount_value,
    tax_treatment: source.tax_treatment,
    items: source.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unit: item.unit,
      unit_price: item.unit_price,
      tax_rate: item.tax_rate,
    })),
  };
  return createInvoice(source.user_id, values, { status: "draft" });
}

/* -------------------------------------------------------------------------- */
/* Payments                                                                    */
/* -------------------------------------------------------------------------- */

export async function listPayments(userId: string): Promise<Payment[]> {
  const db = await getDB();
  const rows = (await db.getAllFromIndex("payments", "by-user", userId)) as LocalRecord<Payment>[];
  return rows
    .filter((p) => !p.deleted_at)
    .sort((a, b) => (b.payment_date || "").localeCompare(a.payment_date || ""));
}

export async function listInvoicePayments(invoiceId: string): Promise<Payment[]> {
  const db = await getDB();
  const rows = (await db.getAllFromIndex("payments", "by-invoice", invoiceId)) as LocalRecord<Payment>[];
  return rows
    .filter((p) => !p.deleted_at)
    .sort((a, b) => (a.payment_date || "").localeCompare(b.payment_date || ""));
}

async function recalcInvoicePaid(invoiceId: string): Promise<void> {
  const db = await getDB();
  const invoice = await db.get("invoices", invoiceId);
  if (!invoice) return;
  const payments = await listInvoicePayments(invoiceId);
  const paid = payments.reduce((acc, p) => acc + Math.round(toNumber(p.amount) * 100), 0) / 100;
  const now = nowISO();
  const balance = balanceOf(invoice.total, paid);
  await db.put("invoices", {
    ...invoice,
    amount_paid: roundMoney(paid),
    balance_due: balance,
    status: statusAfterPayment(invoice.total, paid, invoice.status),
    paid_at: balance <= 0 && invoice.total > 0 ? invoice.paid_at ?? now : null,
    updated_at: now,
    version: nextVersion(invoice.version),
    _pending: true,
  });
  await enqueue("invoices", invoiceId);
}

export async function recordPayment(
  userId: string,
  values: PaymentFormValues,
): Promise<Payment> {
  const db = await getDB();
  const invoice = await getInvoice(values.invoice_id);
  if (!invoice) throw new Error("Invoice not found");
  if (invoice.status === "cancelled") throw new Error("Cannot record a payment on a cancelled invoice");

  const now = nowISO();
  const payment: LocalRecord<Payment> = {
    id: uuid(),
    user_id: userId,
    invoice_id: invoice.id,
    client_id: invoice.client_id,
    payment_date: values.payment_date,
    amount: roundMoney(toNumber(values.amount)),
    currency: invoice.currency,
    method: values.method,
    reference: values.reference ?? "",
    notes: values.notes ?? "",
    created_at: now,
    updated_at: now,
    version: 1,
    deleted_at: null,
    _pending: true,
  };
  const tx = db.transaction(["payments", "outbox"], "readwrite");
  await tx.objectStore("payments").put(payment);
  await tx.objectStore("outbox").put({
    id: uuid(),
    entity: "payments",
    entity_id: payment.id,
    operation: "upsert",
    created_at: now,
    attempts: 0,
    last_error: null,
  } satisfies OutboxEntry);
  await tx.done;

  await recalcInvoicePaid(invoice.id);
  notifyChange();
  return payment;
}

export async function updatePayment(
  id: string,
  patch: Partial<PaymentFormValues>,
): Promise<void> {
  const db = await getDB();
  const current = await db.get("payments", id);
  if (!current) throw new Error("Payment not found");
  const next: LocalRecord<Payment> = {
    ...current,
    ...patch,
    amount: patch.amount !== undefined ? roundMoney(toNumber(patch.amount)) : current.amount,
    updated_at: nowISO(),
    version: nextVersion(current.version),
    _pending: true,
  };
  await db.put("payments", next);
  await enqueue("payments", id);
  await recalcInvoicePaid(current.invoice_id);
  notifyChange();
}

export async function deletePayment(id: string): Promise<void> {
  const db = await getDB();
  const current = await db.get("payments", id);
  if (!current) return;
  await db.put("payments", {
    ...current,
    deleted_at: nowISO(),
    updated_at: nowISO(),
    version: nextVersion(current.version),
    _pending: true,
  });
  await enqueue("payments", id, "delete");
  await recalcInvoicePaid(current.invoice_id);
  notifyChange();
}

/* -------------------------------------------------------------------------- */
/* Email logs                                                                  */
/* -------------------------------------------------------------------------- */

/** Records where the private copy of the PDF lives in Appwrite Storage. */
export async function saveInvoicePdfPath(invoiceId: string, path: string): Promise<void> {
  const db = await getDB();
  const invoice = await db.get("invoices", invoiceId);
  if (!invoice) return;
  await db.put("invoices", {
    ...invoice,
    pdf_path: path,
    updated_at: nowISO(),
    version: nextVersion(invoice.version),
    _pending: true,
  });
  await enqueue("invoices", invoiceId);
  notifyChange();
}

export async function saveEmailLog(
  log: Omit<EmailLog, "created_at" | "updated_at" | "version" | "deleted_at" | "id"> & {
    id?: string;
  },
): Promise<EmailLog> {
  const db = await getDB();
  const now = nowISO();
  const existing = log.id ? await db.get("email_logs", log.id) : undefined;
  const record: LocalRecord<EmailLog> = {
    ...log,
    id: log.id ?? uuid(),
    status: log.status as EmailStatus,
    created_at: existing?.created_at ?? now,
    updated_at: now,
    version: nextVersion(existing?.version),
    deleted_at: null,
    _pending: true,
  };
  await db.put("email_logs", record);
  await enqueue("email_logs", record.id);
  if (record.invoice_id && record.status === "sent") {
    const invoice = await db.get("invoices", record.invoice_id);
    if (invoice) {
      await db.put("invoices", {
        ...invoice,
        last_emailed_at: now,
        sent_at: invoice.sent_at ?? now,
        status: invoice.status === "draft" ? "sent" : invoice.status,
        updated_at: now,
        version: nextVersion(invoice.version),
        _pending: true,
      });
      await enqueue("invoices", invoice.id);
    }
  }
  notifyChange();
  return record;
}

export async function listEmailLogs(userId: string): Promise<EmailLog[]> {
  const db = await getDB();
  const rows = (await db.getAllFromIndex("email_logs", "by-user", userId)) as LocalRecord<EmailLog>[];
  return rows
    .filter((l) => !l.deleted_at)
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
}

export async function listInvoiceEmailLogs(invoiceId: string): Promise<EmailLog[]> {
  const db = await getDB();
  const rows = (await db.getAllFromIndex("email_logs", "by-invoice", invoiceId)) as LocalRecord<EmailLog>[];
  return rows
    .filter((l) => !l.deleted_at)
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
}

/* -------------------------------------------------------------------------- */
/* Data adoption & maintenance                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Reassigns records created in local mode to a real Appwrite user so that
 * nothing is lost when cloud sync is enabled for the first time.
 */
export async function adoptLocalRecords(fromUserId: string, toUserId: string): Promise<number> {
  if (fromUserId === toUserId) return 0;
  const db = await getDB();
  const now = nowISO();
  let moved = 0;

  const clients = (await db.getAll("clients")) as LocalRecord<Client>[];
  for (const row of clients) {
    if (row.user_id !== fromUserId) continue;
    await db.put("clients", { ...row, user_id: toUserId, updated_at: now, version: nextVersion(row.version), _pending: true });
    await enqueue("clients", row.id);
    moved += 1;
  }

  const invoices = (await db.getAll("invoices")) as LocalRecord<Invoice>[];
  for (const row of invoices) {
    if (row.user_id !== fromUserId) continue;
    await db.put("invoices", { ...row, user_id: toUserId, updated_at: now, version: nextVersion(row.version), _pending: true });
    await enqueue("invoices", row.id);
    moved += 1;
  }

  const items = (await db.getAll("invoice_items")) as LocalRecord<InvoiceItem>[];
  for (const row of items) {
    if (row.user_id !== fromUserId) continue;
    await db.put("invoice_items", { ...row, user_id: toUserId, updated_at: now, version: nextVersion(row.version), _pending: true });
    await enqueue("invoice_items", row.id);
    moved += 1;
  }

  const payments = (await db.getAll("payments")) as LocalRecord<Payment>[];
  for (const row of payments) {
    if (row.user_id !== fromUserId) continue;
    await db.put("payments", { ...row, user_id: toUserId, updated_at: now, version: nextVersion(row.version), _pending: true });
    await enqueue("payments", row.id);
    moved += 1;
  }

  const emails = (await db.getAll("email_logs")) as LocalRecord<EmailLog>[];
  for (const row of emails) {
    if (row.user_id !== fromUserId) continue;
    await db.put("email_logs", { ...row, user_id: toUserId, updated_at: now, version: nextVersion(row.version), _pending: true });
    await enqueue("email_logs", row.id);
    moved += 1;
  }

  const profile = await db.get("profiles", fromUserId);
  if (profile) {
    await db.delete("profiles", fromUserId);
    await db.put("profiles", { ...profile, id: toUserId, user_id: toUserId, _pending: true });
    await enqueue("profiles", toUserId);
  }
  const settings = await db.get("settings", fromUserId);
  if (settings) {
    await db.delete("settings", fromUserId);
    await db.put("settings", { ...settings, id: toUserId, user_id: toUserId, _pending: true });
    await enqueue("user_settings", toUserId);
  }
  notifyChange();
  return moved;
}

export async function getDataCounts(userId: string) {
  const [clients, invoices, payments] = await Promise.all([
    listClients(userId),
    listInvoices(userId),
    listPayments(userId),
  ]);
  return { clients: clients.length, invoices: invoices.length, payments: payments.length };
}
