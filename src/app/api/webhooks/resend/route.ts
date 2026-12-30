import { NextResponse, type NextRequest } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { Query } from "node-appwrite";
import { createAdminServices, DATABASE_ID } from "@/lib/appwrite/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUS_BY_EVENT: Record<string, "sent" | "delivered" | "bounced" | "failed"> = {
  "email.sent": "sent",
  "email.delivered": "delivered",
  "email.delivery_delayed": "sent",
  "email.bounced": "bounced",
  "email.complained": "bounced",
  "email.failed": "failed",
};

/** Svix-compatible signature verification (used by Resend webhooks). */
function verifySignature(rawBody: string, headers: Headers): boolean {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return true; // signature checking optional until configured

  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signatureHeader = headers.get("svix-signature");
  if (!id || !timestamp || !signatureHeader) return false;

  const secretBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", secretBytes)
    .update(`${id}.${timestamp}.${rawBody}`)
    .digest("base64");

  return signatureHeader
    .split(" ")
    .map((part) => part.split(",")[1])
    .filter(Boolean)
    .some((candidate) => {
      const a = Buffer.from(candidate);
      const b = Buffer.from(expected);
      return a.length === b.length && timingSafeEqual(a, b);
    });
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();

  if (!verifySignature(rawBody, request.headers)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const admin = createAdminServices();
  if (!admin) {
    return NextResponse.json({ error: "Server not configured" }, { status: 503 });
  }

  let event: { type?: string; data?: { email_id?: string } };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const status = event.type ? STATUS_BY_EVENT[event.type] : undefined;
  const providerId = event.data?.email_id;
  if (!status || !providerId) {
    return NextResponse.json({ received: true, ignored: true });
  }

  try {
    const { rows } = await admin.tables.listRows({
      databaseId: DATABASE_ID,
      tableId: "email_logs",
      queries: [Query.equal("provider_id", providerId), Query.limit(5)],
    });

    if (rows.length === 0) {
      return NextResponse.json({ received: true, ignored: true });
    }

    const now = new Date().toISOString();
    for (const row of rows) {
      const data: Record<string, unknown> = { status, updated_at: now };
      if (status === "delivered") data.delivered_at = now;
      await admin.tables.updateRow({
        databaseId: DATABASE_ID,
        tableId: "email_logs",
        rowId: row.$id,
        data,
      });
    }
  } catch (error) {
    console.error("[resend-webhook] update failed", error);
    return NextResponse.json({ error: "Could not update log" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
