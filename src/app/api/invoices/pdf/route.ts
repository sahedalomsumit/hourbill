import { NextResponse, type NextRequest } from "next/server";
import { ID } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import { z } from "zod";
import { BUCKET_ID, DATABASE_ID, getUserTables, isAppwriteConfigured } from "@/lib/appwrite/server";
import { filePermissions } from "@/lib/appwrite/rows";
import { loadInvoiceBundle } from "@/lib/appwrite/queries";
import { buildFallbackPdf, buildInvoicePdf, pdfFileName } from "@/lib/pdf/invoice-pdf";
import { loadPdfFontsServer } from "@/lib/pdf/fonts-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ invoiceId: z.string().min(1).max(64) });

export async function POST(request: NextRequest) {
  if (!isAppwriteConfigured()) {
    return NextResponse.json(
      {
        error:
          "Server PDF generation needs Appwrite. Offline PDFs are generated in the browser instead.",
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
    return NextResponse.json({ error: "invoiceId is required" }, { status: 400 });
  }

  const bundle = await loadInvoiceBundle(tables, parsed.data.invoiceId);
  if (!bundle) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

  let pdf: Uint8Array;
  try {
    pdf = await buildInvoicePdf(bundle, await loadPdfFontsServer());
  } catch (error) {
    console.error("[pdf] generation failed, using fallback", error);
    pdf = await buildFallbackPdf(bundle);
  }

  const fileName = pdfFileName(bundle.invoice.invoice_number);
  const store = request.nextUrl.searchParams.get("store") === "1";

  if (store) {
    try {
      const file = await storage.createFile({
        bucketId: BUCKET_ID,
        fileId: ID.unique(),
        file: InputFile.fromBuffer(Buffer.from(pdf), fileName),
        permissions: filePermissions(user.id),
      });
      await tables.updateRow({
        databaseId: DATABASE_ID,
        tableId: "invoices",
        rowId: bundle.invoice.id,
        data: {
          pdf_path: `${BUCKET_ID}/${file.$id}`,
          updated_at: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.warn("[pdf] storage upload failed", error);
    }
  }

  return new NextResponse(Buffer.from(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
