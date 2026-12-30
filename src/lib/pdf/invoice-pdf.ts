import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { Client, Invoice, InvoiceItem, Profile, UserSettings } from "@/types/db";
import { TAX_TREATMENT_NOTES } from "@/lib/invoices/calculate";
import { effectiveStatus, INVOICE_STATUS_LABELS } from "@/lib/invoices/status";
import { formatDate } from "@/lib/utils/dates";
import { formatCurrency } from "@/lib/utils/money";

export interface InvoicePdfInput {
  invoice: Invoice & { items: InvoiceItem[] };
  client: Client;
  profile: Profile;
  settings: UserSettings;
}

export interface PdfFonts {
  regular: ArrayBuffer | Uint8Array;
  semibold: ArrayBuffer | Uint8Array;
  bold: ArrayBuffer | Uint8Array;
}

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 46;

const COLORS = {
  ink: rgb(0.06, 0.09, 0.16),
  body: rgb(0.25, 0.3, 0.39),
  muted: rgb(0.45, 0.51, 0.6),
  line: rgb(0.88, 0.91, 0.94),
  turquoise: rgb(0.443, 0.788, 0.808),
  lightTurquoise: rgb(0.651, 0.89, 0.913),
  pale: rgb(0.796, 0.945, 0.961),
  ice: rgb(0.89, 0.992, 0.992),
  white: rgb(1, 1, 1),
  zebra: rgb(0.976, 0.984, 0.988),
  danger: rgb(0.72, 0.11, 0.11),
};

const STATUS_COLORS: Record<string, ReturnType<typeof rgb>> = {
  paid: rgb(0.05, 0.5, 0.35),
  overdue: COLORS.danger,
  cancelled: COLORS.muted,
  draft: COLORS.muted,
  sent: rgb(0.05, 0.42, 0.65),
  partially_paid: rgb(0.75, 0.45, 0.05),
};

function safeText(value: string | null | undefined): string {
  return (value ?? "").replace(/\r/g, "").trim();
}

function joinLines(parts: (string | null | undefined)[], separator = "\n"): string {
  return parts.map(safeText).filter(Boolean).join(separator);
}

interface Ctx {
  doc: PDFDocument;
  page: PDFPage;
  regular: PDFFont;
  semibold: PDFFont;
  bold: PDFFont;
  y: number;
}

function addPage(doc: PDFDocument, regular: PDFFont, semibold: PDFFont, bold: PDFFont): Ctx {
  const page = doc.addPage([A4.width, A4.height]);
  return { doc, page, regular, semibold, bold, y: MARGIN };
}

function wrapLines(value: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of String(value).split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [""];
}

function text(
  ctx: Ctx,
  value: string,
  x: number,
  yTop: number,
  opts: {
    size?: number;
    font?: PDFFont;
    color?: ReturnType<typeof rgb>;
    maxWidth?: number;
    align?: "left" | "right" | "center";
    lineHeight?: number;
  } = {},
): number {
  const size = opts.size ?? 9.5;
  const font = opts.font ?? ctx.regular;
  const color = opts.color ?? COLORS.body;
  const lineHeight = opts.lineHeight ?? size * 1.35;
  const maxWidth = opts.maxWidth ?? A4.width - MARGIN * 2;
  const paragraphs = String(value).split("\n");
  let cursor = yTop;

  for (const paragraph of paragraphs) {
    const lines = wrapLines(paragraph, font, size, maxWidth);
    for (const line of lines) {
      if (!line) {
        cursor += lineHeight;
        continue;
      }
      const width = font.widthOfTextAtSize(line, size);
      const drawX =
        opts.align === "right"
          ? x - width
          : opts.align === "center"
            ? x - width / 2
            : x;
      ctx.page.drawText(line, {
        x: Math.max(drawX, MARGIN / 2),
        y: A4.height - cursor - size,
        size,
        font,
        color,
      });
      cursor += lineHeight;
    }
  }
  return cursor;
}

function hr(ctx: Ctx, yTop: number, color = COLORS.line, thickness = 1) {
  ctx.page.drawLine({
    start: { x: MARGIN, y: A4.height - yTop },
    end: { x: A4.width - MARGIN, y: A4.height - yTop },
    thickness,
    color,
  });
}

async function embedLogo(
  doc: PDFDocument,
  logoUrl: string | null | undefined,
): Promise<{ width: number; height: number; draw: (page: PDFPage, x: number, yTop: number, max: number) => void } | null> {
  if (!logoUrl || !logoUrl.startsWith("data:image")) return null;
  try {
    const match = logoUrl.match(/^data:image\/(png|jpe?g);base64,(.+)$/i);
    if (!match) return null;
    const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
    const image = match[1].toLowerCase().includes("png")
      ? await doc.embedPng(bytes)
      : await doc.embedJpg(bytes);
    const scale = Math.min(120 / image.width, 46 / image.height, 1);
    const width = image.width * scale;
    const height = image.height * scale;
    return {
      width,
      height,
      draw: (page, x, yTop, max) => {
        const s = Math.min(max / width, max / height, 1);
        page.drawImage(image, {
          x,
          y: A4.height - yTop - height * s,
          width: width * s,
          height: height * s,
        });
      },
    };
  } catch {
    return null;
  }
}

function statusLabel(invoice: Invoice): string {
  const status = effectiveStatus(invoice);
  return INVOICE_STATUS_LABELS[status] ?? status;
}

/**
 * Renders a professional A4 invoice. Runs in the browser (offline) and on the
 * server with the same code, so previews always match the PDF.
 */
export async function buildInvoicePdf(input: InvoicePdfInput, fonts: PdfFonts): Promise<Uint8Array> {
  const { invoice, client, profile, settings } = input;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`Invoice ${invoice.invoice_number}`);
  doc.setAuthor(profile.business_name || profile.full_name);
  doc.setSubject(`Invoice ${invoice.invoice_number} for ${client.company_name || client.name}`);
  doc.setCreator("Invoices Master");
  doc.setProducer("Invoices Master");

  const regular = await doc.embedFont(fonts.regular, { subset: true });
  const semibold = await doc.embedFont(fonts.semibold, { subset: true });
  const bold = await doc.embedFont(fonts.bold, { subset: true });
  const logo = await embedLogo(doc, profile.logo_url);

  let ctx = addPage(doc, regular, semibold, bold);
  const currency = invoice.currency;
  const money = (value: number) => formatCurrency(value, currency);

  // Top brand bar
  ctx.page.drawRectangle({
    x: 0,
    y: A4.height - 7,
    width: A4.width,
    height: 7,
    color: COLORS.turquoise,
  });
  ctx.page.drawRectangle({
    x: 0,
    y: A4.height - 7,
    width: A4.width * 0.45,
    height: 7,
    color: COLORS.lightTurquoise,
  });

  // Header: logo + business identity
  const headerY = 48;
  if (logo) {
    logo.draw(ctx.page, MARGIN, headerY, 46);
  }
  const brandX = logo ? MARGIN + Math.min(logo.width, 46) + 14 : MARGIN;
  const businessName = safeText(profile.business_name) || safeText(profile.full_name);
  const nameSize = 15;
  let nameY = headerY;
  if (!logo) {
    // Built-in placeholder mark when no logo has been uploaded.
    ctx.page.drawRectangle({
      x: MARGIN,
      y: A4.height - headerY - 38,
      width: 38,
      height: 38,
      color: COLORS.turquoise,

    });
    text(ctx, businessName.slice(0, 1).toUpperCase(), MARGIN + 19, headerY + 10, {
      size: 18,
      font: bold,
      color: COLORS.ink,
      align: "center",
    });
    nameY = headerY + 1;
  }
  const actualBrandX = logo ? brandX : MARGIN + 52;
  text(ctx, businessName, actualBrandX, nameY, {
    size: nameSize,
    font: bold,
    color: COLORS.ink,
    maxWidth: 250,
  });
  text(ctx, safeText(profile.business_type), actualBrandX, nameY + 21, {
    size: 8.5,
    font: regular,
    color: COLORS.muted,
    maxWidth: 250,
  });
  const contactLine = joinLines([
    profile.business_address,
    [profile.business_postal_code, profile.business_city].filter(Boolean).join(" "),
    profile.business_country,
  ], ", ");
  text(ctx, contactLine, actualBrandX, nameY + 34, {
    size: 8,
    color: COLORS.muted,
    maxWidth: 250,
  });
  text(
    ctx,
    joinLines([profile.email, profile.phone], "  ·  "),
    actualBrandX,
    nameY + 45,
    { size: 8, color: COLORS.muted, maxWidth: 250 },
  );
  text(ctx, profile.vat_number ? `VAT ${profile.vat_number}` : "", actualBrandX, nameY + 56, {
    size: 8,
    color: COLORS.muted,
  });

  // Right side: invoice title + number
  const rightX = A4.width - MARGIN;
  text(ctx, "INVOICE", rightX, 46, {
    size: 26,
    font: bold,
    color: COLORS.ink,
    align: "right",
  });
  text(ctx, invoice.invoice_number, rightX, 78, {
    size: 11,
    font: semibold,
    color: COLORS.body,
    align: "right",
  });
  const pillLabel = statusLabel(invoice).toUpperCase();
  const pillWidth = semibold.widthOfTextAtSize(pillLabel, 7.5) + 16;
  ctx.page.drawRectangle({
    x: rightX - pillWidth,
    y: A4.height - 104,
    width: pillWidth,
    height: 16,
    color: COLORS.ice,
    borderColor: COLORS.pale,
    borderWidth: 0.75,

  });
  text(ctx, pillLabel, rightX - pillWidth / 2, 96.5, {
    size: 7.5,
    font: semibold,
    color: STATUS_COLORS[effectiveStatus(invoice)] ?? COLORS.body,
    align: "center",
  });

  ctx.y = 128;
  hr(ctx, ctx.y, COLORS.line, 0.8);

  // Bill to + invoice meta
  ctx.y += 22;
  text(ctx, "BILLED TO", MARGIN, ctx.y, {
    size: 7.5,
    font: semibold,
    color: COLORS.muted,
  });
  let billY = ctx.y + 16;
  billY = text(ctx, safeText(client.company_name) || safeText(client.name), MARGIN, billY, {
    size: 11,
    font: semibold,
    color: COLORS.ink,
    maxWidth: 240,
  });
  if (client.company_name && client.name) {
    billY = text(ctx, client.name, MARGIN, billY, { size: 9, color: COLORS.body, maxWidth: 240 });
  }
  billY = text(
    ctx,
    joinLines([
      client.address_line1,
      client.address_line2,
      [client.postal_code, client.city].filter(Boolean).join(" "),
      client.country,
    ]),
    MARGIN,
    billY + 2,
    { size: 8.5, color: COLORS.body, maxWidth: 240, lineHeight: 11.5 },
  );
  if (client.email) {
    billY = text(ctx, client.email, MARGIN, billY + 2, { size: 8.5, color: COLORS.body });
  }
  if (client.vat_number) {
    billY = text(ctx, `VAT ${client.vat_number}`, MARGIN, billY, {
      size: 8.5,
      color: COLORS.muted,
    });
  }

  const metaX = A4.width - MARGIN;
  const metaLabelX = A4.width - MARGIN - 170;
  let metaY = ctx.y;
  const metaRow = (label: string, value: string) => {
    text(ctx, label, metaLabelX, metaY, { size: 8, color: COLORS.muted });
    text(ctx, value, metaX, metaY, { size: 8.5, font: semibold, color: COLORS.ink, align: "right" });
    metaY += 15;
  };
  metaRow("Issue date", formatDate(invoice.issue_date));
  metaRow("Due date", formatDate(invoice.due_date));
  if (invoice.payment_terms) metaRow("Payment terms", invoice.payment_terms);
  if (invoice.reference) metaRow("Reference", invoice.reference);
  if (invoice.purchase_order) metaRow("PO number", invoice.purchase_order);

  // Items table
  const tableTop = Math.max(billY, metaY) + 22;
  const columns = {
    description: MARGIN + 8,
    qty: 300,
    unit: 325,
    price: 404,
    vat: 452,
    amount: A4.width - MARGIN - 8,
  };

  const drawTableHeader = (pageCtx: Ctx, top: number) => {
    pageCtx.page.drawRectangle({
      x: MARGIN,
      y: A4.height - top - 24,
      width: A4.width - MARGIN * 2,
      height: 24,
      color: COLORS.ink,
    });
    text(pageCtx, "DESCRIPTION", columns.description, top + 7.5, {
      size: 7.5,
      font: semibold,
      color: COLORS.white,
    });
    text(pageCtx, "QTY", columns.qty + 12, top + 7.5, {
      size: 7.5,
      font: semibold,
      color: COLORS.white,
      align: "right",
    });
    text(pageCtx, "UNIT", columns.unit, top + 7.5, {
      size: 7.5,
      font: semibold,
      color: COLORS.white,
    });
    text(pageCtx, "UNIT PRICE", columns.price + 32, top + 7.5, {
      size: 7.5,
      font: semibold,
      color: COLORS.white,
      align: "right",
    });
    text(pageCtx, "VAT", columns.vat + 22, top + 7.5, {
      size: 7.5,
      font: semibold,
      color: COLORS.white,
      align: "right",
    });
    text(pageCtx, "AMOUNT", columns.amount, top + 7.5, {
      size: 7.5,
      font: semibold,
      color: COLORS.white,
      align: "right",
    });
    return top + 24;
  };

  let cursorY = drawTableHeader(ctx, tableTop);
  const items = invoice.items.length > 0 ? invoice.items : [];

  const descriptionWidth = columns.qty - columns.description - 16;
  items.forEach((item, index) => {
    const descriptionLines = wrapLines(
      safeText(item.description),
      regular,
      8.8,
      descriptionWidth,
    ).length;
    const rowHeight = Math.max(24, descriptionLines * 11.5 + 12);

    if (cursorY + rowHeight > A4.height - 210) {
      ctx = addPage(doc, regular, semibold, bold);
      cursorY = 60;
      text(ctx, `Invoice ${invoice.invoice_number} — continued`, MARGIN, 36, {
        size: 8,
        font: semibold,
        color: COLORS.muted,
      });
      cursorY = drawTableHeader(ctx, cursorY);
    }

    if (index % 2 === 1) {
      ctx.page.drawRectangle({
        x: MARGIN,
        y: A4.height - cursorY - rowHeight,
        width: A4.width - MARGIN * 2,
        height: rowHeight,
        color: COLORS.zebra,
      });
    }

    const textTop = cursorY + 8;
    text(ctx, safeText(item.description), columns.description, textTop, {
      size: 8.8,
      color: COLORS.ink,
      maxWidth: descriptionWidth,
      lineHeight: 11.5,
    });
    text(ctx, String(item.quantity), columns.qty + 12, textTop, {
      size: 8.8,
      color: COLORS.body,
      align: "right",
    });
    text(ctx, safeText(item.unit), columns.unit, textTop, {
      size: 8.8,
      color: COLORS.muted,
      maxWidth: 55,
    });
    text(ctx, money(item.unit_price), columns.price + 32, textTop, {
      size: 8.8,
      color: COLORS.body,
      align: "right",
    });
    text(ctx, `${item.tax_rate}%`, columns.vat + 22, textTop, {
      size: 8.8,
      color: COLORS.muted,
      align: "right",
    });
    text(ctx, money(item.line_total), columns.amount, textTop, {
      size: 9,
      font: semibold,
      color: COLORS.ink,
      align: "right",
    });

    cursorY += rowHeight;
    ctx.page.drawLine({
      start: { x: MARGIN, y: A4.height - cursorY },
      end: { x: A4.width - MARGIN, y: A4.height - cursorY },
      thickness: 0.5,
      color: COLORS.line,
    });
  });

  // Totals (right column)
  let totalsY = cursorY + 20;
  const labelX = A4.width - MARGIN - 215;
  const valueX = A4.width - MARGIN;
  const totalRow = (label: string, value: string, strong = false, tone?: ReturnType<typeof rgb>) => {
    text(ctx, label, labelX, totalsY, {
      size: strong ? 9.5 : 8.8,
      font: strong ? bold : regular,
      color: strong ? COLORS.ink : COLORS.body,
    });
    text(ctx, value, valueX, totalsY, {
      size: strong ? 10.5 : 8.8,
      font: strong ? bold : semibold,
      color: tone ?? (strong ? COLORS.ink : COLORS.body),
      align: "right",
    });
    totalsY += strong ? 18 : 14;
  };

  totalRow("Subtotal", money(invoice.subtotal));
  if (invoice.discount_amount > 0) {
    const discountLabel =
      invoice.discount_type === "percentage"
        ? `Discount (${invoice.discount_value}%)`
        : "Discount";
    totalRow(discountLabel, `− ${money(invoice.discount_amount)}`);
    totalRow("Taxable amount", money(invoice.taxable_amount));
  }
  totalRow(
    invoice.tax_treatment === "standard" ? "VAT" : "VAT (0%)",
    money(invoice.tax_amount),
  );

  totalsY += 4;
  ctx.page.drawRectangle({
    x: labelX - 12,
    y: A4.height - totalsY - 30,
    width: valueX - labelX + 12,
    height: 30,
    color: COLORS.ice,
    borderColor: COLORS.pale,
    borderWidth: 0.75,
  });
  text(ctx, "TOTAL", labelX, totalsY + 9, {
    size: 10,
    font: bold,
    color: COLORS.ink,
  });
  text(ctx, money(invoice.total), valueX - 8, totalsY + 6, {
    size: 13,
    font: bold,
    color: COLORS.ink,
    align: "right",
  });
  totalsY += 40;

  if (invoice.amount_paid > 0) {
    totalRow("Paid", `− ${money(invoice.amount_paid)}`);
    totalRow("Balance due", money(invoice.balance_due), true, COLORS.danger);
  }

  const hasPaymentDetails = Boolean(
    settings.bank_name ||
      settings.account_holder ||
      settings.iban ||
      settings.bic ||
      settings.payment_instructions,
  );

  // Notes / tax treatment / payment details (left column, below the table)
  let leftY = cursorY + 26;
  const taxNote = TAX_TREATMENT_NOTES[invoice.tax_treatment];
  if (taxNote) {
    leftY = text(ctx, taxNote, MARGIN, leftY, {
      size: 8,
      color: COLORS.muted,
      maxWidth: 230,
      lineHeight: 10.5,
    });
    leftY += 10;
  }

  if (invoice.notes) {
    if (leftY > A4.height - 160) {
      ctx = addPage(doc, regular, semibold, bold);
      leftY = MARGIN;
    }
    text(ctx, "NOTES", MARGIN, leftY, { size: 7.5, font: semibold, color: COLORS.muted });
    leftY = text(ctx, invoice.notes, MARGIN, leftY + 14, {
      size: 8.2,
      color: COLORS.body,
      maxWidth: 230,
      lineHeight: 10.5,
    });
    leftY += 14;
  }

  if (hasPaymentDetails) {
    if (leftY > A4.height - 170) {
      ctx = addPage(doc, regular, semibold, bold);
      leftY = MARGIN;
    }
    text(ctx, "PAYMENT DETAILS", MARGIN, leftY, {
      size: 7.5,
      font: semibold,
      color: COLORS.muted,
    });
    leftY += 14;
    const bankLines = joinLines([
      settings.bank_name ? `Bank: ${settings.bank_name}` : "",
      settings.account_holder ? `Account holder: ${settings.account_holder}` : "",
      settings.iban ? `IBAN: ${settings.iban}` : "",
      settings.bic ? `BIC/SWIFT: ${settings.bic}` : "",
      settings.payment_instructions,
    ]);
    leftY = text(ctx, bankLines, MARGIN, leftY, {
      size: 8.2,
      color: COLORS.body,
      maxWidth: 230,
      lineHeight: 11.5,
    });
    leftY += 14;
  }

  if (invoice.terms) {
    if (leftY > A4.height - 150) {
      ctx = addPage(doc, regular, semibold, bold);
      leftY = MARGIN;
    }
    text(ctx, "TERMS & CONDITIONS", MARGIN, leftY, {
      size: 7.5,
      font: semibold,
      color: COLORS.muted,
    });
    text(ctx, invoice.terms, MARGIN, leftY + 14, {
      size: 7.6,
      color: COLORS.muted,
      maxWidth: 460,
      lineHeight: 10,
    });
  }

  // Footer on every page
  const pages = doc.getPages();
  pages.forEach((page, index) => {
    page.drawLine({
      start: { x: MARGIN, y: 58 },
      end: { x: A4.width - MARGIN, y: 58 },
      thickness: 0.75,
      color: COLORS.line,
    });
    page.drawText(
      safeText(settings.invoice_footer) || `${businessName} — thank you for your business.`,
      { x: MARGIN, y: 42, size: 7.5, font: regular, color: COLORS.muted },
    );
    const pageLabel = `Page ${index + 1} of ${pages.length}`;
    const width = regular.widthOfTextAtSize(pageLabel, 7.5);
    page.drawText(pageLabel, {
      x: A4.width - MARGIN - width,
      y: 42,
      size: 7.5,
      font: regular,
      color: COLORS.muted,
    });
    const credit = `Generated with Invoices Master · ${invoice.invoice_number}`;
    const creditWidth = regular.widthOfTextAtSize(credit, 6.5);
    page.drawText(credit, {
      x: (A4.width - creditWidth) / 2,
      y: 28,
      size: 6.5,
      font: regular,
      color: COLORS.muted,
    });
  });

  // Cancelled watermark
  if (invoice.status === "cancelled") {
    const watermark = "CANCELLED";
    const size = 64;
    const width = bold.widthOfTextAtSize(watermark, size);
    doc.getPages().forEach((page) => {
      page.drawText(watermark, {
        x: (A4.width - width) / 2,
        y: A4.height / 2 - 40,
        size,
        font: bold,
        color: COLORS.danger,
        opacity: 0.18,
      });
    });
  }

  return doc.save();
}

/** Fallback used only if custom fonts cannot be loaded (keeps the app usable). */
export async function buildFallbackPdf(input: InvoicePdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([A4.width, A4.height]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  page.drawText(`Invoice ${input.invoice.invoice_number}`, {
    x: MARGIN,
    y: A4.height - 80,
    size: 22,
    font: bold,
    color: COLORS.ink,
  });
  page.drawText(
    `${safeText(input.profile.business_name) || safeText(input.profile.full_name)} → ${
      safeText(input.client.company_name) || safeText(input.client.name)
    }`,
    { x: MARGIN, y: A4.height - 108, size: 10, font, color: COLORS.body },
  );
  page.drawText(`Total: ${formatCurrency(input.invoice.total, input.invoice.currency)}`, {
    x: MARGIN,
    y: A4.height - 130,
    size: 12,
    font: bold,
    color: COLORS.ink,
  });
  return doc.save();
}

export function pdfFileName(invoiceNumber: string): string {
  return `${invoiceNumber.replace(/[^\w.-]+/g, "_")}.pdf`;
}
