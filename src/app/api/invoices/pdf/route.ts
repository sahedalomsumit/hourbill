import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { loadInvoiceBundle } from "@/lib/supabase/queries";
import { buildFallbackPdf, buildInvoicePdf, pdfFileName } from "@/lib/pdf/invoice-pdf";
import { loadPdfFontsServer } from "@/lib/pdf/fonts-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ invoiceId: z.string().uuid() });

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Server PDF generation needs Supabase. Offline PDFs are generated in the browser." },
      { status: 503 },
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "invoiceId is required" }, { status: 400 });
  }

  const bundle = await loadInvoiceBundle(supabase, parsed.data.invoiceId);
  if (!bundle) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  let pdf: Uint8Array;
  try {
    pdf = await buildInvoicePdf(bundle, await loadPdfFontsServer());
  } catch (error) {
    console.error("[pdf] generation failed, using fallback", error);
    pdf = await buildFallbackPdf(bundle);
  }

  const store = request.nextUrl.searchParams.get("store") === "1";
  if (store) {
    const path = `${user.id}/${bundle.invoice.id}/${pdfFileName(bundle.invoice.invoice_number)}`;
    const { error: uploadError } = await supabase.storage
      .from("invoice-pdfs")
      .upload(path, pdf, { contentType: "application/pdf", upsert: true });
    if (uploadError) {
      console.warn("[pdf] storage upload failed", uploadError.message);
    } else {
      await supabase
        .from("invoices")
        .update({ pdf_path: path, updated_at: new Date().toISOString() })
        .eq("id", bundle.invoice.id);
    }
  }

  return new NextResponse(Buffer.from(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${pdfFileName(bundle.invoice.invoice_number)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
