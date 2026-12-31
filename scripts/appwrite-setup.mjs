#!/usr/bin/env node
/**
 * Provisions the Appwrite project for Hour Bill.
 *
 *   node scripts/appwrite-setup.mjs
 *
 * Safe to re-run: existing tables, columns, indexes and buckets are skipped
 * instead of failing.
 *
 * Reads credentials from .env.local:
 *   NEXT_PUBLIC_APPWRITE_ENDPOINT, NEXT_PUBLIC_APPWRITE_PROJECT_ID, APPWRITE_API_KEY
 */
import { readFileSync } from "node:fs";
import { Client, Query, TablesDB, Storage } from "node-appwrite";

/* ------------------------------- env ------------------------------------- */

function loadEnv(file) {
  const out = {};
  let text = "";
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return out;
  }
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    out[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const env = { ...loadEnv(".env.local"), ...process.env };
const ENDPOINT = env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
const PROJECT = env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const KEY = env.APPWRITE_API_KEY ?? env.APPWRITE_SETUP_KEY;
const DB_ID = env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || "invoicesmaster";
const BUCKET_ID = env.NEXT_PUBLIC_APPWRITE_BUCKET_ID || "invoice-pdfs";

if (!ENDPOINT || !PROJECT || !KEY) {
  console.error(
    "Missing Appwrite credentials. Set NEXT_PUBLIC_APPWRITE_ENDPOINT, " +
      "NEXT_PUBLIC_APPWRITE_PROJECT_ID and APPWRITE_API_KEY in .env.local.",
  );
  process.exit(1);
}

const client = new Client().setEndpoint(ENDPOINT).setProject(PROJECT).setKey(KEY);
const tables = new TablesDB(client);
const storage = new Storage(client);

/* ------------------------------ helpers ---------------------------------- */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function withRetry(fn, { attempts = 6, label = "" } = {}) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await fn();
    } catch (error) {
      const code = error?.code;
      if (code !== 429 && code !== 503 && code !== 500) throw error;
      if (i === attempts - 1) {
        console.warn(`  ${label}: giving up after ${attempts} attempts`);
        throw error;
      }
      await sleep(700 * (i + 1));
    }
  }
  return undefined;
}

const isConflict = (error) => error?.code === 409;

/* ------------------------------- schema ---------------------------------- */

const S = (key, size = 256) => ({ key, type: "string", size });
const T = (key) => ({ key, type: "text" });
const F = (key) => ({ key, type: "float" });
const I = (key) => ({ key, type: "integer" });
const B = (key) => ({ key, type: "boolean" });
const D = (key) => ({ key, type: "datetime" });

const stamp = [D("created_at"), D("updated_at"), I("version"), D("deleted_at")];
const PROFILE_IMAGE_COLUMN_SIZE = 1_000_000;

const TABLES = [
  {
    id: "profiles",
    name: "Profiles",
    columns: [
      S("user_id", 64),
      S("full_name", 128),
      S("email", 254),
      S("phone", 64),
      S("location", 256),
      S("website", 512),
      S("linkedin", 512),
      S("github", 512),
      S("avatar_url", 512),
      S("business_name", 256),
      S("business_type", 256),
      S("business_address", 512),
      S("business_city", 128),
      S("business_postal_code", 32),
      S("business_country", 128),
      S("business_id", 64),
      S("vat_number", 64),
      S("logo_url", 512),
      ...stamp,
    ],
    indexes: [{ id: "idx_user", type: "key", columns: ["user_id"] }],
  },
  {
    id: "user_settings",
    name: "User settings",
    columns: [
      S("user_id", 64),
      S("invoice_prefix", 16),
      I("invoice_start_number"),
      S("invoice_number_format", 64),
      S("default_currency", 8),
      F("default_tax_rate"),
      I("default_payment_terms_days"),
      T("default_notes"),
      T("default_terms"),
      T("invoice_footer"),
      S("bank_name", 128),
      S("account_holder", 128),
      S("iban", 64),
      S("bic", 32),
      T("payment_instructions"),
      T("payment_accounts"),
      T("project_types"),
      T("project_names"),
      T("project_clients"),
      S("email_sender_name", 128),
      S("email_sender_email", 254),
      S("email_default_subject", 256),
      T("email_default_body"),
      S("theme", 16),
      ...stamp,
    ],
    indexes: [{ id: "idx_user", type: "key", columns: ["user_id"] }],
  },
  {
    id: "clients",
    name: "Clients",
    columns: [
      S("user_id", 64),
      S("name", 128),
      S("company_name", 256),
      S("email", 254),
      S("phone", 64),
      S("address_line1", 256),
      S("address_line2", 256),
      S("city", 128),
      S("postal_code", 32),
      S("country", 128),
      S("vat_number", 64),
      S("website", 512),
      T("notes"),
      B("archived"),
      ...stamp,
    ],
    indexes: [{ id: "idx_user", type: "key", columns: ["user_id"] }],
  },
  {
    id: "invoices",
    name: "Invoices",
    columns: [
      S("user_id", 64),
      S("client_id", 64),
      S("invoice_number", 64),
      S("issue_date", 32),
      S("due_date", 32),
      S("currency", 8),
      S("status", 32),
      T("payment_terms"),
      S("reference", 128),
      S("purchase_order", 128),
      S("project_type", 160),
      S("project_name", 160),
      S("payment_account_1", 160),
      S("payment_account_2", 160),
      T("notes"),
      T("terms"),
      S("discount_type", 16),
      F("discount_value"),
      S("tax_treatment", 32),
      F("subtotal"),
      F("discount_amount"),
      F("taxable_amount"),
      F("tax_amount"),
      F("total"),
      F("amount_paid"),
      F("balance_due"),
      D("sent_at"),
      D("paid_at"),
      D("cancelled_at"),
      B("archived"),
      S("credit_note_for", 64),
      S("pdf_path", 512),
      D("last_emailed_at"),
      ...stamp,
    ],
    indexes: [
      { id: "idx_user", type: "key", columns: ["user_id"] },
      { id: "idx_client", type: "key", columns: ["client_id"] },
      { id: "idx_status", type: "key", columns: ["status"] },
      // The database — not the UI — is the last line of defence against a
      // reused invoice number.
      { id: "uniq_number", type: "unique", columns: ["invoice_number"] },
    ],
  },
  {
    id: "invoice_items",
    name: "Invoice items",
    columns: [
      S("user_id", 64),
      S("invoice_id", 64),
      I("position"),
      T("description"),
      F("quantity"),
      S("unit", 32),
      F("unit_price"),
      F("tax_rate"),
      F("line_subtotal"),
      F("line_tax"),
      F("line_total"),
      ...stamp,
    ],
    indexes: [{ id: "idx_invoice", type: "key", columns: ["invoice_id"] }],
  },
  {
    id: "payments",
    name: "Payments",
    columns: [
      S("user_id", 64),
      S("invoice_id", 64),
      S("client_id", 64),
      S("payment_date", 32),
      F("amount"),
      S("currency", 8),
      S("method", 32),
      S("reference", 256),
      T("notes"),
      ...stamp,
    ],
    indexes: [
      { id: "idx_invoice", type: "key", columns: ["invoice_id"] },
      { id: "idx_user", type: "key", columns: ["user_id"] },
    ],
  },
  {
    id: "email_logs",
    name: "Email logs",
    columns: [
      S("user_id", 64),
      S("invoice_id", 64),
      S("to_email", 254),
      S("subject", 512),
      T("body"),
      S("status", 16),
      S("provider_id", 128),
      T("error"),
      D("delivered_at"),
      ...stamp,
    ],
    indexes: [{ id: "idx_invoice", type: "key", columns: ["invoice_id"] }],
  },
  {
    id: "invoice_sequences",
    name: "Invoice sequences",
    columns: [S("user_id", 64), I("year"), S("prefix", 16), I("last_number"), ...stamp],
    indexes: [{ id: "idx_user", type: "key", columns: ["user_id"] }],
  },
];

/* ------------------------------- columns --------------------------------- */

async function createColumn(tableId, column) {
  const base = { databaseId: DB_ID, tableId, key: column.key, required: false, array: false };

  switch (column.type) {
    case "string":
      return tables.createStringColumn({ ...base, size: column.size ?? 256, xdefault: null });
    case "text":
      return tables.createTextColumn({ ...base, xdefault: null });
    case "float":
      return tables.createFloatColumn({ ...base, min: -1e12, max: 1e12, xdefault: null });
    case "integer":
      return tables.createIntegerColumn({ ...base, min: -1e9, max: 1e9, xdefault: null });
    case "boolean":
      return tables.createBooleanColumn({ ...base, xdefault: null });
    case "datetime":
      return tables.createDatetimeColumn({ ...base, xdefault: null });
    default:
      throw new Error(`Unknown column type ${column.type}`);
  }
}

async function waitForColumns(tableId) {
  const deadline = Date.now() + 180_000;
  for (;;) {
    const { columns } = await tables.listColumns({
      databaseId: DB_ID,
      tableId,
      queries: [Query.limit(200)],
      total: true,
    });
    const failed = columns.filter((c) => c.status === "failed");
    if (failed.length > 0) {
      throw new Error(`Column(s) failed in ${tableId}: ${failed.map((c) => c.key).join(", ")}`);
    }
    const pending = columns.filter((c) => c.status !== "available");
    if (pending.length === 0) return columns.length;
    if (Date.now() > deadline) {
      throw new Error(
        `Timed out waiting for ${tableId} columns: ${pending.map((c) => c.key).join(", ")}`,
      );
    }
    await sleep(800);
  }
}

async function waitForIndexes(tableId) {
  const deadline = Date.now() + 180_000;
  for (;;) {
    const { indexes } = await tables.listIndexes({
      databaseId: DB_ID,
      tableId,
      queries: [Query.limit(200)],
      total: true,
    });
    const failed = indexes.filter((i) => i.status === "failed");
    if (failed.length > 0) {
      throw new Error(`Index(es) failed in ${tableId}: ${failed.map((i) => i.key).join(", ")}`);
    }
    const pending = indexes.filter((i) => i.status !== "available");
    if (pending.length === 0) return indexes.length;
    if (Date.now() > deadline) {
      throw new Error(
        `Timed out waiting for ${tableId} indexes: ${pending.map((i) => i.key).join(", ")}`,
      );
    }
    await sleep(800);
  }
}

/* --------------------------------- main ---------------------------------- */

async function main() {
  console.log(`→ endpoint ${ENDPOINT}`);
  console.log(`→ project  ${PROJECT}`);

  try {
    await tables.create({ databaseId: DB_ID, name: "Hour Bill" });
    console.log(`✓ database "${DB_ID}" created`);
  } catch (error) {
    if (!isConflict(error)) throw error;
    console.log(`• database "${DB_ID}" already exists`);
  }

  for (const table of TABLES) {
    try {
      await withRetry(
        () =>
          tables.createTable({
            databaseId: DB_ID,
            tableId: table.id,
            name: table.name,
            // Users may create rows; row security and ownerPermissions keep
            // every account's data isolated from other accounts.
            permissions: ['create("users")'],
            rowSecurity: true,
            enabled: true,
          }),
        { label: table.id },
      );
      console.log(`✓ table "${table.id}" created`);
    } catch (error) {
      if (!isConflict(error)) throw error;
      console.log(`• table "${table.id}" already exists`);
    }
    await tables.updateTable({
      databaseId: DB_ID,
      tableId: table.id,
      name: table.name,
      permissions: ['create("users")'],
      rowSecurity: true,
      enabled: true,
    });

    let created = 0;
    for (const column of table.columns) {
      try {
        await withRetry(() => createColumn(table.id, column), {
          label: `${table.id}.${column.key}`,
        });
        created += 1;
      } catch (error) {
        if (!isConflict(error)) {
          throw new Error(`${table.id}.${column.key}: ${error.message}`);
        }
        if (
          table.id === "profiles" &&
          (column.key === "avatar_url" || column.key === "logo_url")
        ) {
          await withRetry(
            () =>
              tables.updateStringColumn({
                databaseId: DB_ID,
                tableId: table.id,
                key: column.key,
                required: false,
                xdefault: null,
                size: PROFILE_IMAGE_COLUMN_SIZE,
              }),
            { label: `${table.id}.${column.key} size migration` },
          );
        }
      }
    }
    const columnCount = await waitForColumns(table.id);
    console.log(`  columns: ${columnCount} available (${created} new)`);

    let newIndexes = 0;
    for (const index of table.indexes) {
      try {
        await withRetry(
          () =>
            tables.createIndex({
              databaseId: DB_ID,
              tableId: table.id,
              key: index.id,
              type: index.type,
              columns: index.columns,
              orders: index.columns.map(() => "ASC"),
            }),
          { label: `${table.id}.${index.id}` },
        );
        newIndexes += 1;
      } catch (error) {
        if (!isConflict(error)) {
          throw new Error(`${table.id}.${index.id}: ${error.message}`);
        }
      }
    }
    const indexCount = await waitForIndexes(table.id);
    console.log(`  indexes: ${indexCount} available (${newIndexes} new)`);
  }

  try {
    await storage.createBucket({
      bucketId: BUCKET_ID,
      name: "Invoice PDFs",
      permissions: ['create("users")'],
      fileSecurity: true,
      enabled: true,
      maximumFileSize: 20_000_000,
      allowedFileExtensions: ["pdf"],
      compression: "none",
      encryption: true,
      antivirus: true,
    });
    console.log(`✓ bucket "${BUCKET_ID}" created`);
  } catch (error) {
    if (!isConflict(error)) throw error;
    console.log(`• bucket "${BUCKET_ID}" already exists`);
  }

  console.log("\nDone. Appwrite is ready for Hour Bill.");
}

main().catch((error) => {
  console.error("\nSetup failed:", error?.message ?? error);
  if (error?.code) console.error(`  code: ${error.code} ${error.type ?? ""}`);
  process.exit(1);
});
