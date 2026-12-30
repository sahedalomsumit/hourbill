import { NextResponse, type NextRequest } from "next/server";
import { ID, Query } from "node-appwrite";
import { z } from "zod";
import { createAdminServices, isAppwriteAdminConfigured, DATABASE_ID } from "@/lib/appwrite/server";
import { ownerPermissions, toRowData } from "@/lib/appwrite/rows";
import { defaultProfile, defaultSettings } from "@/lib/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  secret: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(10, "Use at least 10 characters"),
  fullName: z.string().trim().max(160).optional(),
});

/** Tables that receive the owner's one-time defaults. */
const TABLES_TO_LOCK = [
  "profiles",
  "user_settings",
  "clients",
  "invoices",
  "invoice_items",
  "payments",
  "email_logs",
  "invoice_sequences",
];

/**
 * One-time owner account creation.
 *
 * There is no public sign-up anywhere in the app. This endpoint only works
 * while SETUP_SECRET is set, only while the project has zero users, and it
 * finishes by narrowing every table's create permission to the new owner — so
 * even an account created directly through the Appwrite console cannot write
 * workspace data.
 */
export async function POST(request: NextRequest) {
  const setupSecret = process.env.SETUP_SECRET;
  if (!setupSecret) {
    return NextResponse.json(
      {
        error:
          "Setup is disabled. Add SETUP_SECRET to the environment to create the owner account.",
      },
      { status: 503 },
    );
  }

  if (!isAppwriteAdminConfigured()) {
    return NextResponse.json(
      { error: "APPWRITE_API_KEY is required for one-time setup" },
      { status: 503 },
    );
  }

  const admin = createAdminServices();
  if (!admin) {
    return NextResponse.json({ error: "Appwrite is not configured" }, { status: 503 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid setup details" },
      { status: 400 },
    );
  }

  if (parsed.data.secret !== setupSecret) {
    return NextResponse.json({ error: "Invalid setup secret" }, { status: 401 });
  }

  const email = parsed.data.email.trim().toLowerCase();

  let existing;
  try {
    existing = await admin.users.list({ queries: [Query.limit(1)] });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message ?? "Could not read the user list" },
      { status: 500 },
    );
  }
  if (existing.total > 0) {
    return NextResponse.json(
      { error: "An owner account already exists. Sign in instead." },
      { status: 409 },
    );
  }

  const name = parsed.data.fullName?.trim() || "Workspace owner";

  let userId: string;
  try {
    const created = await admin.users.create({
      userId: ID.unique(),
      email,
      password: parsed.data.password,
      name,
    });
    userId = created.$id;
  } catch (error) {
    const message = (error as { message?: string }).message ?? "Could not create the account";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const permissions = ownerPermissions(userId);

  // Seed the profile and settings so the first sign-in never starts empty.
  try {
    const profile = {
      ...defaultProfile(userId),
      email,
      full_name: parsed.data.fullName?.trim() || defaultProfile(userId).full_name,
    };
    await admin.tables.upsertRow({
      databaseId: DATABASE_ID,
      tableId: "profiles",
      rowId: userId,
      data: toRowData(profile as unknown as Record<string, unknown>),
      permissions,
    });
    await admin.tables.upsertRow({
      databaseId: DATABASE_ID,
      tableId: "user_settings",
      rowId: userId,
      data: toRowData(defaultSettings(userId) as unknown as Record<string, unknown>),
      permissions,
    });
  } catch (error) {
    console.warn("[setup] could not seed defaults", error);
  }

  // Narrow creation rights: only this user may add rows from now on.
  const locked: string[] = [];
  for (const tableId of TABLES_TO_LOCK) {
    try {
      const table = await admin.tables.getTable({ databaseId: DATABASE_ID, tableId });
      await admin.tables.updateTable({
        databaseId: DATABASE_ID,
        tableId,
        name: table.name,
        permissions: [`create("user:${userId}")`],
        rowSecurity: true,
        enabled: true,
      });
      locked.push(tableId);
    } catch (error) {
      console.warn(`[setup] could not lock ${tableId}`, error);
    }
  }

  return NextResponse.json({ ok: true, email, lockedTables: locked.length });
}
