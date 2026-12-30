import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { ID } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import { z } from "zod";
import { BUCKET_ID, DATABASE_ID, getUserTables, isAppwriteConfigured } from "@/lib/appwrite/server";
import { filePermissions, ownerPermissions } from "@/lib/appwrite/rows";
import { loadInvoiceBundle } from "@/lib/appwrite/queries";
import { buildFallbackPdf, buildInvoicePdf, pdfFileName } from "@/lib/pdf/invoice-pdf";
import { loadPdfFontsServer } from "@/lib/pdf/fonts-server";
import { buildTemplateVars, renderInvoiceEmail } from "@/lib/email/template";
import { isEmailConfigured, sendEmail } from "@/lib/email/send";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  invoiceId: z.string().min(1).max(64),
  to: z.string().email(),
  subject: z.string().trim().min(1).max(240),
  body: z.string().trim().min(1).max(20000),
});

export async function POST(request: NextRequest) {
  if (!isAppwriteConfigured()) {
    return NextResponse.json(
      { error: "Email sending requires Appwrite authentication." },
      { status: 503 },
    );
  }
  if (!isEmailConfigured()) {
    return NextResponse.json(
      {
        error:
          "Email is not configured yet. Add RESEND_API_KEY and RESEND_FROM_EMAIL to your environment.",
      },
      { status: 503 },
    );
  }

  const auth = await getUserTables(request);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { tables, storage, user } = auth;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid email details" },
      { status: 400 },
    );
  }

  const bundle = await loadInvoiceBundle(tables, parsed.data.invoiceId);
  if (!bundle) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  if (bundle.invoice.status === "cancelled") {
    return NextResponse.json({ error: "Cancelled invoices cannot be sent" }, { status: 409 });
  }

  const { invoice, client, profile, settings } = bundle;
  const businessName = profile.business_name || profile.full_name;
  const senderName = settings?.email_sender_name || profile.full_name;
  const senderEmail = settings?.email_sender_email || profile.email;

  const vars = buildTemplateVars({
    clientName: client.company_name || client.name,
    invoiceNumber: invoice.invoice_number,
    issueDate: invoice.issue_date,
    dueDate: invoice.due_date,
    total: invoice.total,
    currency: invoice.currency,
    businessName,
    businessType: profile.business_type,
    senderName,
    website: profile.website,
    paymentInstructions: settings?.payment_instructions ?? "",
  });

  const content = renderInvoiceEmail({
    subject: parsed.data.subject,
    bodyText: parsed.data.body,
    vars,
    invoiceNumber: invoice.invoice_number,
    issueDate: invoice.issue_date,
    dueDate: invoice.due_date,
    total: vars.total,
    clientName: client.company_name || client.name,
    businessName,
    senderName,
    senderEmail,
    website: profile.website,
  });

  let pdf: Uint8Array;
  try {
    pdf = await buildInvoicePdf(bundle, await loadPdfFontsServer());
  } catch (error) {
    console.error("[email] PDF generation failed, using fallback", error);
    pdf = await buildFallbackPdf(bundle);
  }

  const fileName = pdfFileName(invoice.invoice_number);
  const permissions = ownerPermissions(user.id);

  const logEmail = async (row: {
    status: "sent" | "failed";
    providerId: string | null;
    error: string | null;
  }): Promise<string | null> => {
    const id = randomUUID();
    try {
      await tables.createRow({
        databaseId: DATABASE_ID,
        tableId: "email_logs",
        rowId: id,
        data: {
          user_id: user.id,
          invoice_id: invoice.id,
          to_email: parsed.data.to,
          subject: content.subject,
          body: content.text,
          status: row.status,
          provider_id: row.providerId,
          error: row.error,
          delivered_at: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          version: 1,
          deleted_at: null,
        },
        permissions,
      });
      return id;
    } catch (error) {
      console.warn("[email] could not write the email log", error);
      return null;
    }
  };

  const result = await sendEmail({
    to: parsed.data.to,
    subject: content.subject,
    html: content.html,
    text: content.text,
    attachment: { filename: fileName, content: pdf },
  });

  if (!result.ok) {
    const logId = await logEmail({
      status: "failed",
      providerId: null,
      error: result.error ?? "Unknown error",
    });
    return NextResponse.json(
      { error: result.error ?? "The email provider rejected the message", logId },
      { status: 502 },
    );
  }

  // Save the PDF privately; failures here never undo a sent email.
  let pdfPath: string | null = null;
  try {
    const file = await storage.createFile({
      bucketId: BUCKET_ID,
      fileId: ID.unique(),
      file: InputFile.fromBuffer(Buffer.from(pdf), fileName),
      permissions: filePermissions(user.id),
    });
    pdfPath = `${BUCKET_ID}/${file.$id}`;
  } catch (error) {
    console.warn("[email] PDF could not be stored", error);
  }

  const now = new Date().toISOString();
  const updates: Record<string, unknown> = {
    last_emailed_at: now,
    sent_at: invoice.sent_at ?? now,
    updated_at: now,
  };
  if (invoice.status === "draft") updates.status = "sent";
  if (pdfPath) updates.pdf_path = pdfPath;

  try {
    await tables.updateRow({
      databaseId: DATABASE_ID,
      tableId: "invoices",
      rowId: invoice.id,
      data: updates,
    });
  } catch (error) {
    console.warn("[email] invoice could not be marked as sent", error);
  }

  const logId = await logEmail({
    status: "sent",
    providerId: result.providerId ?? null,
    error: null,
  });

  return NextResponse.json({
    ok: true,
    providerId: result.providerId,
    logId,
    pdfPath,
    warning: pdfPath ? undefined : "Email sent, but the PDF could not be stored.",
  });
}
