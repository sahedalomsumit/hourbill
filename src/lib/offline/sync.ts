"use client";

import { Query, type TablesDB } from "appwrite";
import { getDB, getMeta, setMeta, toLocal, type LocalRecord } from "./db";
import { notifyChange, syncSequenceFromNumber } from "./repo";
import { invoiceYear } from "@/lib/invoices/numbering";
import { nowISO } from "@/lib/utils/dates";
import { toNumber } from "@/lib/utils/money";
import { TABLES, fromRow, ownerPermissions, toRowData } from "@/lib/appwrite/rows";
import { allocateRemoteNumber } from "@/lib/appwrite/numbering";
import type {
  OutboxEntry,
  SyncConflict,
  SyncEntity,
  SyncState,
} from "@/types/db";

export const SYNC_EVENT = "im:sync-status";

const PUSH_ORDER: SyncEntity[] = [
  "profiles",
  "user_settings",
  "clients",
  "invoices",
  "invoice_items",
  "payments",
  "email_logs",
];

const PULL_ORDER: SyncEntity[] = [
  "profiles",
  "user_settings",
  "clients",
  "invoices",
  "invoice_items",
  "payments",
  "email_logs",
  "invoice_sequences",
];

const PAGE_SIZE = 100;
// Re-read a small overlap so equal timestamps and clock precision differences
// cannot cause a row at the cursor boundary to be skipped.
const PULL_OVERLAP_MS = 2 * 60 * 1000;

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const NUMERIC_FIELDS: Record<string, string[]> = {
  invoices: [
    "discount_value",
    "subtotal",
    "discount_amount",
    "taxable_amount",
    "tax_amount",
    "total",
    "amount_paid",
    "balance_due",
    "version",
  ],
  invoice_items: [
    "quantity",
    "unit_price",
    "tax_rate",
    "line_subtotal",
    "line_tax",
    "line_total",
    "position",
    "version",
  ],
  payments: ["amount", "version"],
  user_settings: [
    "default_tax_rate",
    "invoice_start_number",
    "default_payment_terms_days",
    "version",
  ],
  invoice_sequences: ["year", "last_number", "version"],
};

/* ------------------------------ sync state -------------------------------- */

const initialState: SyncState = {
  status: "idle",
  lastSyncedAt: null,
  lastError: null,
  pendingCount: 0,
};

let state: SyncState = initialState;
const listeners = new Set<() => void>();

export function getSyncState(): SyncState {
  return state;
}

export function subscribeSyncState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: state }));
  }
}

export async function refreshPendingCount(): Promise<number> {
  const db = await getDB();
  const count = await db.count("outbox");
  setState({ pendingCount: count });
  return count;
}

export async function initSyncState(): Promise<void> {
  try {
    const lastSyncedAt = (await getMeta<string>("last_synced_at")) ?? null;
    setState({ lastSyncedAt });
    await refreshPendingCount();
  } catch (error) {
    console.warn("[sync] unable to read local state", error);
  }
}

/* ------------------------------ helpers ---------------------------------- */

function normalise(entity: SyncEntity, row: Record<string, unknown>): Record<string, unknown> {
  const out = { ...row };
  for (const field of NUMERIC_FIELDS[entity] ?? []) {
    if (field in out) out[field] = toNumber(out[field]);
  }
  return out;
}

async function markSynced(entity: SyncEntity, id: string) {
  const db = await getDB();
  const store = TABLES[entity].store;
  const row = (await db.get(store as never, id)) as Record<string, unknown> | undefined;
  if (!row) return;
  await db.put(store as never, {
    ...row,
    _pending: false,
    _conflict: false,
    _synced_at: nowISO(),
    _synced_version: Number(row.version ?? 1),
  } as never);
}

async function clearOutboxEntry(entry: OutboxEntry) {
  const db = await getDB();
  await db.delete("outbox", entry.id);
}

/** Bumps a local record after a server-side correction (e.g. renumbering). */
async function raiseVersion(entity: SyncEntity, id: string, patch: Record<string, unknown>) {
  const db = await getDB();
  const store = TABLES[entity].store;
  const row = (await db.get(store as never, id)) as Record<string, unknown> | undefined;
  if (!row) return;
  await db.put(store as never, {
    ...row,
    ...patch,
    version: Number(row.version ?? 1) + 1,
    updated_at: nowISO(),
    _pending: true,
  } as never);
}

/* ------------------------------- push ------------------------------------ */

interface PushContext {
  tables: TablesDB;
  databaseId: string;
  userId: string;
}

async function renumberInvoice(
  ctx: PushContext,
  invoice: Record<string, unknown>,
): Promise<string | null> {
  const db = await getDB();
  const settings = (await db.get("settings", String(invoice.user_id))) as
    | Record<string, unknown>
    | undefined;
  const prefix = String(settings?.invoice_prefix ?? "INV").toUpperCase();
  const format = String(settings?.invoice_number_format ?? "{prefix}-{year}-{seq:3}");
  const year = invoiceYear(String(invoice.issue_date ?? ""));

  try {
    const allocated = await allocateRemoteNumber(ctx.tables, ctx.databaseId, ctx.userId, {
      prefix,
      year,
      format,
    });
    return allocated?.number ?? null;
  } catch (error) {
    console.warn("[sync] invoice number allocation failed", error);
    return null;
  }
}

/** Sequence rows only ever move forward, whichever device says otherwise. */
async function pushSequence(
  ctx: PushContext,
  entry: OutboxEntry,
  record: Record<string, unknown>,
): Promise<{ ok: boolean; error?: string }> {
  const local = Number(record.last_number ?? 0);
  try {
    const remote = await ctx.tables.getRow({
      databaseId: ctx.databaseId,
      tableId: "invoice_sequences",
      rowId: entry.entity_id,
    });
    const remoteLast = Number((remote as unknown as { last_number?: number }).last_number ?? 0);
    if (remoteLast > local) {
      await raiseVersion("invoice_sequences", entry.entity_id, { last_number: remoteLast });
      await markSynced("invoice_sequences", entry.entity_id);
      await clearOutboxEntry(entry);
      return { ok: true };
    }
  } catch (error) {
    const code = (error as { code?: number }).code;
    if (code !== 404) return { ok: false, error: (error as Error).message };
  }
  return { ok: false, error: "sequence-sync" };
}

async function upsertIgnoringUnknownAttributes(
  ctx: PushContext,
  tableId: string,
  rowId: string,
  initialData: Record<string, unknown>,
): Promise<void> {
  let data = { ...initialData };
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      await ctx.tables.upsertRow({
        databaseId: ctx.databaseId,
        tableId,
        rowId,
        data,
        permissions: ownerPermissions(ctx.userId),
      });
      return;
    } catch (error) {
      const message = (error as Error).message ?? "";
      const match =
        message.match(/Unknown attribute:\s*"([^"]+)"/i) ??
        message.match(/Unknown attribute:\s*'([^']+)'/i) ??
        message.match(/Unknown attribute:\s*([A-Za-z0-9_]+)/i);
      const attribute = match?.[1];
      if (!attribute || !(attribute in data)) throw error;
      data = { ...data };
      delete data[attribute];
    }
  }
  throw new Error("Sync failed: too many unknown attributes");
}

async function pushEntry(
  ctx: PushContext,
  entry: OutboxEntry,
): Promise<{ ok: boolean; error?: string; retryable?: boolean }> {
  const mapping = TABLES[entry.entity];
  if (!mapping) return { ok: true };
  const db = await getDB();
  const row = (await db.get(mapping.store as never, entry.entity_id)) as
    | Record<string, unknown>
    | undefined;
  if (!row) return { ok: true };

  if (entry.entity === "invoice_sequences") {
    const sequence = await pushSequence(ctx, entry, row);
    if (sequence.ok) return { ok: true };
    if (sequence.error !== "sequence-sync") return sequence;
    // Fall through and upsert the row normally.
  }

  const data = toRowData(row);
  if (entry.operation === "delete") {
    data.deleted_at = row.deleted_at ?? nowISO();
  }

  try {
    await upsertIgnoringUnknownAttributes(ctx, mapping.table, entry.entity_id, data);
  } catch (error) {
    const code = (error as { code?: number }).code;
    const message = (error as Error).message ?? "Sync failed";

    // Duplicate invoice number across devices. Drafts are safe to renumber;
    // issued invoices keep their number and surface a conflict for review.
    if (code === 409 && entry.entity === "invoices") {
      if (row.status !== "draft") {
        return {
          ok: false,
          error: `Invoice number ${String(row.invoice_number)} is already used on another device. Duplicate the invoice and issue it with a new number.`,
          retryable: false,
        };
      }

      const allocated = await renumberInvoice(ctx, row);
      if (!allocated) {
        return { ok: false, error: "Could not reserve a new invoice number.", retryable: true };
      }

      await raiseVersion("invoices", entry.entity_id, { invoice_number: allocated });
      const retryRow = (await db.get("invoices", entry.entity_id)) as unknown as Record<
        string,
        unknown
      >;

      try {
        await upsertIgnoringUnknownAttributes(ctx, mapping.table, entry.entity_id, toRowData(retryRow));
      } catch (retryError) {
        return { ok: false, error: (retryError as Error).message, retryable: true };
      }

      await markSynced("invoices", entry.entity_id);
      await clearOutboxEntry(entry);

      const settings = (await db.get("settings", String(retryRow.user_id))) as
        | Record<string, unknown>
        | undefined;
      await syncSequenceFromNumber(
        String(retryRow.user_id),
        allocated,
        invoiceYear(String(retryRow.issue_date ?? "")),
        String(settings?.invoice_prefix ?? "INV"),
      );
      return { ok: true };
    }

    return { ok: false, error: message, retryable: true };
  }

  await markSynced(entry.entity, entry.entity_id);
  await clearOutboxEntry(entry);
  return { ok: true };
}

async function pushOutbox(ctx: PushContext): Promise<{ pushed: number; errors: string[] }> {
  const db = await getDB();
  const all = await db.getAll("outbox");
  const ordered = all.sort((a, b) => {
    const orderA = PUSH_ORDER.indexOf(a.entity);
    const orderB = PUSH_ORDER.indexOf(b.entity);
    if (orderA !== orderB) return orderA - orderB;
    return a.created_at.localeCompare(b.created_at);
  });

  let pushed = 0;
  const errors: string[] = [];

  for (const entry of ordered) {
    // A dependent record might be waiting for its parent; still attempt it.
    try {
      const result = await pushEntry(ctx, entry);
      if (result.ok) {
        pushed += 1;
      } else if (result.error) {
        errors.push(result.error);
        await db.put("outbox", {
          ...entry,
          attempts: entry.attempts + 1,
          last_error: result.error,
        });
        // Stop hammering a server that will keep refusing us.
        const fatal = /unauthorized|not authorized|missing scopes|forbidden|session/i.test(
          result.error,
        );
        if (fatal) break;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(message);
      await db.put("outbox", {
        ...entry,
        attempts: entry.attempts + 1,
        last_error: message,
      });
    }
    await refreshPendingCount();
  }
  return { pushed, errors };
}

/* -------------------------------- pull ----------------------------------- */

// Fields stored locally even when an older Appwrite table does not have them yet.
const LOCAL_ONLY_FIELDS: Partial<Record<SyncEntity, string[]>> = {
  user_settings: ["payment_accounts", "project_types", "project_names", "project_clients"],
  invoices: ["project_type", "project_name", "payment_account_1", "payment_account_2"],
};

const CONFLICT_LABEL: Partial<Record<SyncEntity, string>> = {
  invoices: "invoice_number",
  clients: "name",
  payments: "reference",
  invoice_items: "description",
  email_logs: "subject",
};

async function recordConflict(
  entity: SyncEntity,
  local: Record<string, unknown>,
  remote: Record<string, unknown>,
) {
  const db = await getDB();
  const existing = await db.getAll("conflicts");
  const duplicate = existing.find(
    (c) => c.entity === entity && c.entity_id === String(remote.id) && !c.resolved,
  );
  if (duplicate) return;

  const labelField = CONFLICT_LABEL[entity];
  const label = labelField ? String(local[labelField] ?? remote[labelField] ?? "") : "";
  const conflict = {
    id: newId(),
    entity,
    entity_id: String(remote.id),
    local_updated_at: String(local.updated_at ?? ""),
    remote_updated_at: String(remote.updated_at ?? ""),
    local_version: Number(local.version ?? 1),
    remote_version: Number(remote.version ?? 1),
    detected_at: nowISO(),
    resolved: false,
    label: label || String(remote.id),
    local_snapshot: local,
    remote_snapshot: remote,
  };
  await db.put("conflicts", conflict);
}

async function mergeRemote(entity: SyncEntity, rawRows: Record<string, unknown>[]) {
  const db = await getDB();
  const store = TABLES[entity].store;
  const now = nowISO();

  for (const raw of rawRows) {
    const remote = normalise(entity, raw);
    if (!remote.id) continue;
    const local = (await db.get(store as never, String(remote.id))) as
      | Record<string, unknown>
      | undefined;

    if (!local) {
      await db.put(store as never, toLocal(remote as never, now) as never);
      continue;
    }

    const remoteVersion = Number(remote.version ?? 1);
    const localVersion = Number(local.version ?? 1);
    const baseVersion = Number(local._synced_version ?? 0);

    if (local._pending) {
      if (remoteVersion > baseVersion && remoteVersion !== localVersion) {
        await db.put(store as never, { ...local, _conflict: true } as never);
        await recordConflict(entity, local, remote);
      }
      continue;
    }

    if (remoteVersion >= localVersion) {
      const merged = { ...remote };
      for (const field of LOCAL_ONLY_FIELDS[entity] ?? []) {
        if (!(field in merged) && field in local) merged[field] = local[field];
      }
      await db.put(store as never, toLocal(merged as never, now) as never);
    }
  }
}

async function pullAll(ctx: PushContext): Promise<number> {
  let pulled = 0;
  for (const entity of PULL_ORDER) {
    const mapping = TABLES[entity];
    const cursorKey = `pull_cursor:${entity}`;
    const cursor = await getMeta<string>(cursorKey);
    const scanStartedAt = nowISO();
    const since = cursor ? new Date(new Date(cursor).getTime() - PULL_OVERLAP_MS).toISOString() : null;
    let offset = 0;
    let latest = cursor && cursor > scanStartedAt ? cursor : scanStartedAt;
    for (;;) {
      let rows;
      try {
        const result = await ctx.tables.listRows({
          databaseId: ctx.databaseId,
          tableId: mapping.table,
          queries: [
            ...(since ? [Query.greaterThan("updated_at", since)] : []),
            Query.limit(PAGE_SIZE),
            Query.offset(offset),
            Query.orderAsc("updated_at"),
          ],
        });
        rows = result.rows as unknown as Record<string, unknown>[];
      } catch (error) {
        const code = (error as { code?: number }).code;
        if (code === 404) {
          throw new Error(
            "Appwrite tables are missing. Run `npm run appwrite:setup` to provision them.",
          );
        }
        if (code === 401) throw new Error("Your session has expired. Sign in again to sync.");
        throw new Error(`${mapping.table}: ${(error as Error).message}`);
      }

      pulled += rows.length;
      const records = rows.map(fromRow);
      await mergeRemote(entity, records);
      for (const row of records) {
        const updatedAt = String(row.updated_at ?? "");
        if (updatedAt && (!latest || updatedAt > latest)) latest = updatedAt;
      }
      if (rows.length < PAGE_SIZE) break;
      offset += PAGE_SIZE;
    }
    if (latest) await setMeta(cursorKey, latest);
  }
  return pulled;
}

/* -------------------------------- run ------------------------------------ */

let running: Promise<SyncReport> | null = null;

export interface SyncReport {
  ok: boolean;
  pushed: number;
  pulled: number;
  pending: number;
  error?: string;
}

export async function runSync(
  tables: TablesDB,
  databaseId: string,
  userId: string,
): Promise<SyncReport> {
  if (running) return running;

  const ctx: PushContext = { tables, databaseId, userId };

  running = (async (): Promise<SyncReport> => {
    setState({ status: "syncing", lastError: null });
    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setState({ status: "offline" });
        return { ok: false, pushed: 0, pulled: 0, pending: state.pendingCount, error: "Offline" };
      }

      const push = await pushOutbox(ctx);
      const pulled = await pullAll(ctx);
      const pending = await refreshPendingCount();
      const ts = nowISO();
      await setMeta("last_synced_at", ts);
      setState({
        status: push.errors.length > 0 ? "error" : "idle",
        lastSyncedAt: ts,
        lastError: push.errors[0] ?? null,
        pendingCount: pending,
      });
      notifyChange("remote");
      return {
        ok: push.errors.length === 0,
        pushed: push.pushed,
        pulled,
        pending,
        error: push.errors[0],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const pending = await refreshPendingCount().catch(() => state.pendingCount);
      setState({ status: "error", lastError: message, pendingCount: pending });
      return { ok: false, pushed: 0, pulled: 0, pending, error: message };
    } finally {
      running = null;
    }
  })();

  return running;
}

/* ----------------------------- conflicts --------------------------------- */

export async function listConflicts(): Promise<SyncConflict[]> {
  const db = await getDB();
  const rows = await db.getAll("conflicts");
  return rows
    .filter((c) => !c.resolved)
    .sort((a, b) => b.detected_at.localeCompare(a.detected_at));
}

export async function resolveConflict(
  conflictId: string,
  strategy: "local" | "remote",
): Promise<void> {
  const db = await getDB();
  const conflict = await db.get("conflicts", conflictId);
  if (!conflict) return;
  const mapping = TABLES[conflict.entity];
  const store = mapping.store;
  const now = nowISO();

  if (strategy === "remote") {
    const snapshot = conflict.remote_snapshot as Record<string, unknown>;
    const local = toLocal(snapshot as never, now) as unknown as Record<string, unknown>;
    await db.put(store as never, { ...local, _conflict: false } as never);
    const entries = await db.getAll("outbox");
    for (const entry of entries) {
      if (entry.entity === conflict.entity && entry.entity_id === conflict.entity_id) {
        await db.delete("outbox", entry.id);
      }
    }
  } else {
    const snapshot = conflict.local_snapshot as Record<string, unknown>;
    const nextVersion = Math.max(conflict.local_version, conflict.remote_version) + 1;
    await db.put(store as never, {
      ...snapshot,
      version: nextVersion,
      updated_at: now,
      _pending: true,
      _conflict: false,
    } as never);
    await db.put("outbox", {
      id: newId(),
      entity: conflict.entity,
      entity_id: conflict.entity_id,
      operation: "upsert",
      created_at: now,
      attempts: 0,
      last_error: null,
    } satisfies OutboxEntry);
  }

  await db.put("conflicts", { ...conflict, resolved: true });
  await refreshPendingCount();
  notifyChange("remote");
}

export async function countPending(): Promise<number> {
  const db = await getDB();
  return db.count("outbox");
}

export type { LocalRecord, SyncConflict };
