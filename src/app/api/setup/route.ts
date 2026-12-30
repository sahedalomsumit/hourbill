import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { defaultProfile, defaultSettings } from "@/lib/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  secret: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(10, "Use at least 10 characters"),
  fullName: z.string().trim().max(160).optional(),
});

/**
 * One-time owner account creation. Public registration is disabled entirely;
 * this endpoint is disabled unless SETUP_SECRET is configured.
 */
export async function POST(request: NextRequest) {
  const setupSecret = process.env.SETUP_SECRET;
  if (!setupSecret) {
    return NextResponse.json(
      { error: "Setup is disabled. Add SETUP_SECRET to the environment to create the owner account." },
      { status: 503 },
    );
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is required for one-time setup" },
      { status: 503 },
    );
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

  const { data: existing, error: listError } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1,
  });
  if (listError) {
    return NextResponse.json({ error: listError.message }, { status: 500 });
  }
  if (existing.users.length > 0) {
    return NextResponse.json(
      { error: "An owner account already exists. Sign in instead." },
      { status: 409 },
    );
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.fullName ?? "" },
  });

  if (createError || !created.user) {
    return NextResponse.json(
      { error: createError?.message ?? "Could not create the account" },
      { status: 500 },
    );
  }

  const userId = created.user.id;
  const profile = {
    ...defaultProfile(userId),
    email: parsed.data.email,
    full_name: parsed.data.fullName || defaultProfile(userId).full_name,
  };

  await admin.from("profiles").upsert(profile, { onConflict: "id" });
  await admin.from("user_settings").upsert(defaultSettings(userId), { onConflict: "id" });

  return NextResponse.json({ ok: true, email: parsed.data.email });
}
