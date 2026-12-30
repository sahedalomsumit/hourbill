#!/usr/bin/env node
/**
 * Creates the single owner account for Invoices Master.
 *
 *   node scripts/appwrite-owner.mjs --email you@example.com --password "…" [--name "Your Name"]
 *
 * The app has no sign-up route any more (it is a static site), so this is the
 * one command that provisions the account. It also seeds the profile and
 * settings rows and narrows every table's create permission to the owner, so
 * no other account can write workspace data.
 */
import { readFileSync } from "node:fs";
import { Client, Query, TablesDB, Users, ID } from "node-appwrite";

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

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const value = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
    args[key] = value;
  }
  return args;
}

const env = { ...loadEnv(".env.local"), ...process.env };
const args = parseArgs(process.argv.slice(2));

const ENDPOINT = env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
const PROJECT = env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const KEY = env.APPWRITE_API_KEY;
const DATABASE_ID = env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || "invoicesmaster";

if (!ENDPOINT || !PROJECT || !KEY) {
  console.error("Missing Appwrite credentials in .env.local (endpoint, project id, API key).");
  process.exit(1);
}

const email = String(args.email ?? "").trim().toLowerCase();
const password = String(args.password ?? "");
const fullName = String(args.name ?? "Workspace owner").trim();

if (!email || password.length < 10) {
  console.error(
    'Usage: node scripts/appwrite-owner.mjs --email you@example.com --password "at-least-10-chars" [--name "Your Name"]',
  );
  process.exit(1);
}

const client = new Client().setEndpoint(ENDPOINT).setProject(PROJECT).setKey(KEY);
const users = new Users(client);
const tables = new TablesDB(client);

const TABLES = [
  "profiles",
  "user_settings",
  "clients",
  "invoices",
  "invoice_items",
  "payments",
  "email_logs",
  "invoice_sequences",
];

const now = new Date().toISOString();

function profileData(userId) {
  return {
    user_id: userId,
    full_name: fullName,
    email,
    phone: "",
    location: "Helsinki, Finland",
    website: "",
    linkedin: "",
    github: "",
    avatar_url: null,
    business_name: fullName,
    business_type: "Freelance Web Design & Development",
    business_address: "",
    business_city: "Helsinki",
    business_postal_code: "",
    business_country: "Finland",
    business_id: "",
    vat_number: "",
    logo_url: null,
    created_at: now,
    updated_at: now,
    version: 1,
    deleted_at: null,
  };
}

function settingsData(userId) {
  return {
    user_id: userId,
    invoice_prefix: "INV",
    invoice_start_number: 1,
    invoice_number_format: "{prefix}-{year}-{seq:3}",
    default_currency: "EUR",
    default_tax_rate: 0,
    default_payment_terms_days: 14,
    default_notes: "",
    default_terms:
      "Payment is due by the date stated above. Late payments may incur a reminder fee in accordance with applicable law. All services remain the intellectual property of the service provider until the invoice is paid in full.",
    invoice_footer: "Thank you for your business.",
    bank_name: "",
    account_holder: "",
    iban: "",
    bic: "",
    payment_instructions: "",
    email_sender_name: fullName,
    email_sender_email: email,
    email_default_subject: "Invoice {{invoice_number}} from {{business_name}}",
    email_default_body: "Hello {{client_name}},\n\nPlease find attached invoice {{invoice_number}} for the services provided.\n\nBest regards,\n\n{{sender_name}}",
    theme: "dark",
    created_at: now,
    updated_at: now,
    version: 1,
    deleted_at: null,
  };
}

async function main() {
  const existing = await users.list({ queries: [Query.limit(1)] });
  if (existing.total > 0) {
    console.log("An account already exists — nothing to do. Sign in with it instead.");
    console.log(existing.users.map((user) => `  ${user.email}`).join("\n"));
    return;
  }

  const created = await users.create({
    userId: ID.unique(),
    email,
    password,
    name: fullName,
  });
  console.log(`✓ owner created: ${created.email} (${created.$id})`);

  const permissions = ["read", "update", "delete"].map(
    (action) => `${action}("user:${created.$id}")`,
  );

  await tables.upsertRow({
    databaseId: DATABASE_ID,
    tableId: "profiles",
    rowId: created.$id,
    data: profileData(created.$id),
    permissions,
  });
  await tables.upsertRow({
    databaseId: DATABASE_ID,
    tableId: "user_settings",
    rowId: created.$id,
    data: settingsData(created.$id),
    permissions,
  });
  console.log("✓ profile and settings seeded");

  for (const tableId of TABLES) {
    const table = await tables.getTable({ databaseId: DATABASE_ID, tableId });
    await tables.updateTable({
      databaseId: DATABASE_ID,
      tableId,
      name: table.name,
      permissions: [`create("user:${created.$id}")`],
      rowSecurity: true,
      enabled: true,
    });
  }
  console.log(`✓ create permission locked to the owner on ${TABLES.length} tables`);

  console.log("\nDone. Sign in with the email and password you just passed in.");
}

main().catch((error) => {
  console.error("\nOwner setup failed:", error?.message ?? error);
  if (error?.code) console.error(`  code: ${error.code} ${error.type ?? ""}`);
  process.exit(1);
});
