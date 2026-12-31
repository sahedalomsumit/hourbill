import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type {
  Client,
  EmailLog,
  Invoice,
  InvoiceItem,
  InvoiceSequence,
  LocalMeta,
  OutboxEntry,
  Payment,
  Profile,
  SyncConflict,
  UserSettings,
} from "@/types/db";

// Kept as "invoices-master" so existing local data is not lost after the rename.
export const DB_NAME = "invoices-master";
export const DB_VERSION = 1;

export type LocalRecord<T> = T & LocalMeta;

export interface StoredConflict extends SyncConflict {
  local_snapshot: unknown;
  remote_snapshot: unknown;
}

export interface MetaRow {
  key: string;
  value: unknown;
}

export interface HourBillDB extends DBSchema {
  profiles: { key: string; value: LocalRecord<Profile> };
  settings: { key: string; value: LocalRecord<UserSettings> };
  clients: {
    key: string;
    value: LocalRecord<Client>;
    indexes: { "by-user": string };
  };
  invoices: {
    key: string;
    value: LocalRecord<Invoice>;
    indexes: { "by-user": string; "by-client": string; "by-number": string };
  };
  invoice_items: {
    key: string;
    value: LocalRecord<InvoiceItem>;
    indexes: { "by-invoice": string };
  };
  payments: {
    key: string;
    value: LocalRecord<Payment>;
    indexes: { "by-invoice": string; "by-user": string };
  };
  email_logs: {
    key: string;
    value: LocalRecord<EmailLog>;
    indexes: { "by-invoice": string; "by-user": string };
  };
  sequences: {
    key: string;
    value: LocalRecord<InvoiceSequence>;
    indexes: { "by-user": string };
  };
  outbox: {
    key: string;
    value: OutboxEntry;
    indexes: { "by-created": string; "by-entity": string };
  };
  conflicts: {
    key: string;
    value: StoredConflict;
    indexes: { "by-entity": string };
  };
  meta: { key: string; value: MetaRow };
}

let dbPromise: Promise<IDBPDatabase<HourBillDB>> | null = null;

export function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

export function getDB(): Promise<IDBPDatabase<HourBillDB>> {
  if (!isBrowser()) {
    return Promise.reject(new Error("IndexedDB is only available in the browser"));
  }
  if (!dbPromise) {
    dbPromise = openDB<HourBillDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("profiles")) {
          db.createObjectStore("profiles", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("settings")) {
          db.createObjectStore("settings", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("clients")) {
          const store = db.createObjectStore("clients", { keyPath: "id" });
          store.createIndex("by-user", "user_id");
        }
        if (!db.objectStoreNames.contains("invoices")) {
          const store = db.createObjectStore("invoices", { keyPath: "id" });
          store.createIndex("by-user", "user_id");
          store.createIndex("by-client", "client_id");
          store.createIndex("by-number", "invoice_number");
        }
        if (!db.objectStoreNames.contains("invoice_items")) {
          const store = db.createObjectStore("invoice_items", { keyPath: "id" });
          store.createIndex("by-invoice", "invoice_id");
        }
        if (!db.objectStoreNames.contains("payments")) {
          const store = db.createObjectStore("payments", { keyPath: "id" });
          store.createIndex("by-invoice", "invoice_id");
          store.createIndex("by-user", "user_id");
        }
        if (!db.objectStoreNames.contains("email_logs")) {
          const store = db.createObjectStore("email_logs", { keyPath: "id" });
          store.createIndex("by-invoice", "invoice_id");
          store.createIndex("by-user", "user_id");
        }
        if (!db.objectStoreNames.contains("sequences")) {
          const store = db.createObjectStore("sequences", { keyPath: "id" });
          store.createIndex("by-user", "user_id");
        }
        if (!db.objectStoreNames.contains("outbox")) {
          const store = db.createObjectStore("outbox", { keyPath: "id" });
          store.createIndex("by-created", "created_at");
          store.createIndex("by-entity", "entity");
        }
        if (!db.objectStoreNames.contains("conflicts")) {
          const store = db.createObjectStore("conflicts", { keyPath: "id" });
          store.createIndex("by-entity", "entity");
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "key" });
        }
      },
      blocked() {
        console.warn("[hour-bill] IndexedDB upgrade blocked by another tab");
      },
    });
  }
  return dbPromise;
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await getDB();
  const row = await db.get("meta", key);
  return row?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  const db = await getDB();
  await db.put("meta", { key, value });
}

/** Wipes the local database. Used by Settings → Data (danger zone). */
export async function clearDatabase(): Promise<void> {
  if (!isBrowser()) return;
  const db = await getDB();
  const stores = [
    "profiles",
    "settings",
    "clients",
    "invoices",
    "invoice_items",
    "payments",
    "email_logs",
    "sequences",
    "outbox",
    "conflicts",
    "meta",
  ] as const;
  const tx = db.transaction(stores, "readwrite");
  await Promise.all(stores.map((store) => tx.objectStore(store).clear()));
  await tx.done;
}

/** Converts a remote row to a local row, stripping non-synced columns. */
export function toLocal<T extends { id: string; user_id: string }>(
  row: T,
  syncedAt: string | null,
): LocalRecord<T> {
  const { ...rest } = row;
  return {
    ...rest,
    _pending: false,
    _synced_at: syncedAt,
    _synced_version: (row as unknown as { version: number }).version ?? 1,
  } as LocalRecord<T>;
}

/** Strips local-only `_` fields before uploading. */
export function toRemote<T extends Record<string, unknown>>(record: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (key.startsWith("_")) continue;
    out[key] = value === undefined ? null : value;
  }
  return out;
}
