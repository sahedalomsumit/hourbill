import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { loadInvoiceBundle } from "@/lib/supabase/queries";
import { buildFallbackPdf, buildInvoicePdf, pdfFileName } from "@/lib/pdf/invoice-pdf";
import { loadPdfFontsServer } from "@/lib/pdf/fonts-server";
import { buildTemplateVars, renderInvoiceEmail } from "@/lib/email/template";
import { isEmailConfigured, sendEmail } from "@/lib/email/send";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  invoiceId: z.string().uuid(),
  to: z.string().email(),
  subject: z.string().trim().min(1).max(240),
  body: z.string().trim().min(1).max(20000),
});

async function logEmail(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  row: Record<string, unknown>,
) {
  if (!supabase) return null;
  const { data } = await supabase.from("email_logs").insert(row).select("id").maybeSingle();
  return data?.id as string | undefined;
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Email sending requires Supabase authentication." },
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

  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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

  const bundle = await loadInvoiceBundle(supabase, parsed.data.invoiceId);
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
  const storagePath = `${user.id}/${invoice.id}/${fileName}`;

  const result = await sendEmail({
    to: parsed.data.to,
    subject: content.subject,
    html: content.html,
    text: content.text,
    attachment: { filename: fileName, content: pdf },
  });

  if (!result.ok) {
    const logId = await logEmail(supabase, {
      user_id: user.id,
      invoice_id: invoice.id,
      to_email: parsed.data.to,
      subject: content.subject,
      body: content.text,
      status: "failed",
      provider_id: null,
      error: result.error ?? "Unknown error",
    });
    return NextResponse.json(
      { error: result.error ?? "The email provider rejected the message", logId },
      { status: 502 },
    );
  }

  // Save the PDF privately; failures here never undo a sent email.
  const { error: uploadError } = await supabase.storage
    .from("invoice-pdfs")
    .upload(storagePath, pdf, { contentType: "application/pdf", upsert: true });

  const now = new Date().toISOString();
  const updates: Record<string, unknown> = {
    last_emailed_at: now,
    sent_at: invoice.sent_at ?? now,
    updated_at: now,
  };
  if (invoice.status === "draft") updates.status = "sent";
  if (!uploadError) updates.pdf_path = storagePath;

  await supabase.from("invoices").update(updates).eq("id", invoice.id);

  const logId = await logEmail(supabase, {
    user_id: user.id,
    invoice_id: invoice.id,
    to_email: parsed.data.to,
    subject: content.subject,
    body: content.text,
    status: "sent",
    provider_id: result.providerId ?? null,
    error: null,
  });

  return NextResponse.json({
    ok: true,
    providerId: result.providerId,
    logId,
    pdfPath: uploadError ? null : storagePath,
    warning: uploadError ? "Email sent, but the PDF could not be stored." : undefined,
  });
}
