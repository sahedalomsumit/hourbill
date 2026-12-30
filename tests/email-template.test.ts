import { describe, expect, it } from "vitest";
import { buildTemplateVars, fillTemplate, renderInvoiceEmail } from "@/lib/email/template";

const vars = buildTemplateVars({
  clientName: "Acme Oy",
  invoiceNumber: "INV-2026-001",
  issueDate: "2026-01-10",
  dueDate: "2026-01-24",
  total: 1234.5,
  currency: "EUR",
  businessName: "Sahed Alom Sumit",
  businessType: "Freelance Web Design & Development",
  senderName: "Sahed Alom Sumit",
  website: "https://sahedalomsumit.com",
  paymentInstructions: "Use the invoice number as reference.",
});

describe("email templates", () => {
  it("fills placeholders", () => {
    expect(fillTemplate("Hello {{client_name}}, invoice {{invoice_number}}", vars)).toBe(
      "Hello Acme Oy, invoice INV-2026-001",
    );
  });

  it("formats the total with currency", () => {
    expect(vars.total).toContain("1,234.50");
    expect(vars.total).toContain("€");
  });

  it("leaves unknown placeholders untouched", () => {
    expect(fillTemplate("{{unknown}}", vars)).toBe("{{unknown}}");
  });

  it("renders an email with subject, text and HTML", () => {
    const content = renderInvoiceEmail({
      subject: "Invoice {{invoice_number}} from {{business_name}}",
      bodyText: "Hello {{client_name}}, total is {{total}}.",
      vars,
      invoiceNumber: "INV-2026-001",
      issueDate: "2026-01-10",
      dueDate: "2026-01-24",
      total: vars.total,
      clientName: "Acme Oy",
      businessName: "Sahed Alom Sumit",
      senderName: "Sahed Alom Sumit",
      senderEmail: "sahedalomsumit@gmail.com",
      website: "https://sahedalomsumit.com",
    });
    expect(content.subject).toBe("Invoice INV-2026-001 from Sahed Alom Sumit");
    expect(content.text).toContain("Hello Acme Oy");
    expect(content.html).toContain("<!doctype html>");
    expect(content.html).toContain("INV-2026-001");
    expect(content.html).toContain("#71c9ce");
  });

  it("escapes HTML in user content", () => {
    const content = renderInvoiceEmail({
      subject: "Invoice",
      bodyText: "<script>alert(1)</script>",
      vars,
      invoiceNumber: "INV-1",
      issueDate: "2026-01-10",
      dueDate: "2026-01-24",
      total: vars.total,
      clientName: "Acme",
      businessName: "Business",
      senderName: "Sender",
      senderEmail: "s@example.com",
      website: "",
    });
    expect(content.html).not.toContain("<script>alert(1)</script>");
    expect(content.html).toContain("&lt;script&gt;");
  });
});
