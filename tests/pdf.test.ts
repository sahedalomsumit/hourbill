import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { buildInvoicePdf, pdfFileName } from "@/lib/pdf/invoice-pdf";
import type { Client, Invoice, InvoiceItem, Profile, UserSettings } from "@/types/db";

async function fonts() {
  const dir = path.join(process.cwd(), "public", "fonts");
  const [regular, semibold, bold] = await Promise.all([
    readFile(path.join(dir, "Montserrat-Regular.ttf")),
    readFile(path.join(dir, "Montserrat-SemiBold.ttf")),
    readFile(path.join(dir, "Montserrat-Bold.ttf")),
  ]);
  return {
    regular: new Uint8Array(regular),
    semibold: new Uint8Array(semibold),
    bold: new Uint8Array(bold),
  };
}

const profile: Profile = {
  id: "u1",
  user_id: "u1",
  full_name: "Sahed Alom Sumit",
  email: "sahedalomsumit@gmail.com",
  phone: "+358 41 576 5539",
  location: "Helsinki, Finland",
  website: "https://sahedalomsumit.com",
  linkedin: "",
  github: "",
  avatar_url: null,
  business_name: "Sahed Alom Sumit",
  business_type: "Freelance Web Design & Development",
  business_address: "Testikatu 1",
  business_city: "Helsinki",
  business_postal_code: "00100",
  business_country: "Finland",
  business_id: "",
  vat_number: "FI12345678",
  logo_url: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  version: 1,
  deleted_at: null,
};

const client: Client = {
  ...profile,
  id: "c1",
  name: "Elena Virtanen",
  company_name: "Nordic Craft Studio",
  address_line1: "Kalevankatu 12",
  address_line2: "",
  notes: "",
  postal_code: "00100",
  city: "Helsinki",
  country: "Finland",
  vat_number: "FI87654321",
  archived: false,
};

const settings: UserSettings = {
  ...profile,
  id: "s1",
  invoice_prefix: "INV",
  invoice_start_number: 1,
  invoice_number_format: "{prefix}-{year}-{seq:3}",
  default_currency: "EUR",
  default_tax_rate: 25.5,
  default_payment_terms_days: 14,
  default_notes: "",
  default_terms: "Payment due within 14 days.",
  invoice_footer: "Thank you for your business.",
  bank_name: "Test Bank",
  account_holder: "Sahed Alom Sumit",
  iban: "FI00 0000 0000 0000 00",
  bic: "TESPFIHH",
  payment_instructions: "Use the invoice number as reference.",
  email_sender_name: "Sahed Alom Sumit",
  email_sender_email: "sahedalomsumit@gmail.com",
  email_default_subject: "",
  email_default_body: "",
  theme: "dark",
};

const items: InvoiceItem[] = Array.from({ length: 28 }).map((_, index) => ({
  ...profile,
  id: `item-${index}`,
  invoice_id: "i1",
  position: index,
  description: `Website design and development work package ${index + 1} with a longer description to test wrapping`,
  quantity: 2,
  unit: "hours",
  unit_price: 30,
  tax_rate: 25.5,
  line_subtotal: 60,
  line_tax: 15.3,
  line_total: 75.3,
}));

const invoice: Invoice & { items: InvoiceItem[] } = {
  ...profile,
  id: "i1",
  invoice_number: "INV-2026-001",
  client_id: "c1",
  issue_date: "2026-01-10",
  due_date: "2026-01-24",
  currency: "EUR",
  status: "partially_paid",
  payment_terms: "14 days",
  reference: "PO-42",
  purchase_order: "PO-42",
  notes: "Thank you for the collaboration.",
  terms: "Payment due within 14 days.",
  discount_type: "percentage",
  discount_value: 5,
  tax_treatment: "standard",
  subtotal: 1680,
  discount_amount: 84,
  taxable_amount: 1596,
  tax_amount: 406.98,
  total: 2002.98,
  amount_paid: 500,
  balance_due: 1502.98,
  sent_at: "2026-01-10T10:00:00Z",
  paid_at: null,
  cancelled_at: null,
  archived: false,
  credit_note_for: null,
  pdf_path: null,
  last_emailed_at: null,
  items,
};

describe("PDF generation", () => {
  it("produces a valid multi-page PDF with embedded Montserrat", async () => {
    const bytes = await buildInvoicePdf({ invoice, client, profile, settings }, await fonts());
    expect(bytes.byteLength).toBeGreaterThan(20_000);
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    expect(header).toBe("%PDF-");

    const reloaded = await PDFDocument.load(bytes);
    expect(reloaded.getPageCount()).toBeGreaterThan(1);
    expect(reloaded.getTitle()).toContain("INV-2026-001");
  }, 30_000);

  it("handles cancellation watermarks and zero items", async () => {
    const bytes = await buildInvoicePdf(
      {
        invoice: { ...invoice, status: "cancelled", items: [], total: 0, balance_due: 0 },
        client,
        profile,
        settings,
      },
      await fonts(),
    );
    expect(bytes.byteLength).toBeGreaterThan(5_000);
  }, 30_000);

  it("creates safe file names", () => {
    expect(pdfFileName("INV-2026-001")).toBe("INV-2026-001.pdf");
    expect(pdfFileName("INV/2026 001")).toBe("INV_2026_001.pdf");
  });
});
