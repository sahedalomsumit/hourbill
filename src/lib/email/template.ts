import { formatDate } from "@/lib/utils/dates";
import { formatCurrency } from "@/lib/utils/money";

export interface EmailTemplateVars {
  client_name: string;
  invoice_number: string;
  issue_date: string;
  due_date: string;
  total: string;
  business_name: string;
  business_type: string;
  sender_name: string;
  website: string;
  payment_instructions: string;
}

export function fillTemplate(template: string, vars: EmailTemplateVars): string {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (match, key: string) => {
    const value = vars[key as keyof EmailTemplateVars];
    return value !== undefined ? value : match;
  });
}

export function buildTemplateVars(input: {
  clientName: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  total: number;
  currency: string;
  businessName: string;
  businessType: string;
  senderName: string;
  website: string;
  paymentInstructions: string;
}): EmailTemplateVars {
  return {
    client_name: input.clientName,
    invoice_number: input.invoiceNumber,
    issue_date: formatDate(input.issueDate),
    due_date: formatDate(input.dueDate),
    total: formatCurrency(input.total, input.currency),
    business_name: input.businessName,
    business_type: input.businessType,
    sender_name: input.senderName,
    website: input.website.replace(/^https?:\/\//, ""),
    payment_instructions: input.paymentInstructions,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function plainTextToHtml(body: string): string {
  return escapeHtml(body)
    .split(/\n{2,}/)
    .map((paragraph) => `<p style="margin:0 0 16px 0;line-height:1.65;">${paragraph.replace(/\n/g, "<br />")}</p>`)
    .join("");
}

export interface InvoiceEmailContent {
  subject: string;
  text: string;
  html: string;
}

/** Branded HTML email that mirrors the invoice PDF. */
export function renderInvoiceEmail(input: {
  subject: string;
  bodyText: string;
  vars: EmailTemplateVars;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  total: string;
  clientName: string;
  businessName: string;
  senderName: string;
  senderEmail: string;
  website: string;
}): InvoiceEmailContent {
  const subject = fillTemplate(input.subject, input.vars).trim();
  const textBody = fillTemplate(input.bodyText, input.vars).trim();
  const safeBody = plainTextToHtml(textBody);

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f1f5f9;font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
            <tr>
              <td style="background-color:#0f172a;padding:22px 28px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="font-size:16px;font-weight:700;color:#ffffff;letter-spacing:0.2px;">
                      ${escapeHtml(input.businessName)}
                    </td>
                    <td align="right" style="font-size:10px;font-weight:600;letter-spacing:0.16em;text-transform:uppercase;color:#a6e3e9;">
                      Time tracking and invoicing, together.
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="height:5px;background-color:#71c9ce;font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px;">
                ${safeBody}
              </td>
            </tr>
            <tr>
              <td style="padding:0 28px 8px 28px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
                  <tr style="background-color:#e3fdfd;">
                    <td colspan="2" style="padding:12px 16px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:#0f172a;">
                      Invoice ${escapeHtml(input.invoiceNumber)}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:10px 16px;font-size:13px;color:#64748b;border-top:1px solid #f1f5f9;">Invoice date</td>
                    <td align="right" style="padding:10px 16px;font-size:13px;font-weight:600;color:#0f172a;border-top:1px solid #f1f5f9;">${escapeHtml(formatDate(input.issueDate))}</td>
                  </tr>
                  <tr>
                    <td style="padding:10px 16px;font-size:13px;color:#64748b;border-top:1px solid #f1f5f9;">Due date</td>
                    <td align="right" style="padding:10px 16px;font-size:13px;font-weight:600;color:#0f172a;border-top:1px solid #f1f5f9;">${escapeHtml(formatDate(input.dueDate))}</td>
                  </tr>
                  <tr>
                    <td style="padding:12px 16px;font-size:13px;font-weight:700;color:#0f172a;background-color:#f8fafc;border-top:1px solid #e2e8f0;">Total amount</td>
                    <td align="right" style="padding:12px 16px;font-size:15px;font-weight:700;color:#0f172a;background-color:#f8fafc;border-top:1px solid #e2e8f0;">${escapeHtml(input.total)}</td>
                  </tr>
                </table>
                <p style="margin:14px 0 0 0;font-size:12px;color:#64748b;">
                  The invoice is attached to this email as a PDF.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 28px 28px 28px;">
                <p style="margin:0;font-size:13px;font-weight:600;color:#0f172a;">${escapeHtml(input.senderName)}</p>
                <p style="margin:4px 0 0 0;font-size:12px;color:#64748b;">${escapeHtml(input.senderEmail)}${input.website ? ` · ${escapeHtml(input.website.replace(/^https?:\/\//, ""))}` : ""}</p>
              </td>
            </tr>
            <tr>
              <td style="background-color:#f8fafc;padding:14px 28px;border-top:1px solid #e2e8f0;font-size:11px;color:#94a3b8;">
                Sent with Hour Bill — Time tracking and invoicing, together.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text: textBody, html };
}
