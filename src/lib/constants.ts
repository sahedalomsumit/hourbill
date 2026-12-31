import type { Profile, UserSettings } from "@/types/db";

export const LOCAL_USER_ID = "00000000-0000-4000-8000-000000000001";

export const APP_NAME = "Hour Bill";
export const APP_TAGLINE = "Time tracking and invoicing, together.";
export const APP_DESCRIPTION =
  "A personal invoice management workspace for creating invoices, managing clients, tracking payments, and keeping freelance business finances organized.";

export const DEFAULT_EMAIL_SUBJECT = "Invoice {{invoice_number}} from {{business_name}}";

export const DEFAULT_EMAIL_BODY = `Hello {{client_name}},

I hope you are doing well.

Please find attached invoice {{invoice_number}} for the services provided.

Invoice Details:
Invoice Number: {{invoice_number}}
Invoice Date: {{issue_date}}
Due Date: {{due_date}}
Total Amount: {{total}}

Please complete the payment by the due date.

If you have any questions, feel free to contact me.

Best regards,

{{sender_name}}
{{business_type}}
{{website}}`;

export const DEFAULT_TERMS =
  "Payment is due by the date stated above. Late payments may incur a reminder fee in accordance with applicable law. All services remain the intellectual property of the service provider until the invoice is paid in full.";

export const DEFAULT_NOTES = "";

export function defaultProfile(userId: string): Profile {
  const now = new Date().toISOString();
  return {
    id: userId,
    user_id: userId,
    full_name: "Sahed Alom Sumit",
    email: "sahedalomsumit@gmail.com",
    phone: "+358 41 576 5539",
    location: "Helsinki, Finland",
    website: "https://sahedalomsumit.com",
    linkedin: "https://linkedin.com/in/sahedalomsumit",
    github: "https://github.com/sahedalomsumit",
    avatar_url: null,
    business_name: "Sahed Alom Sumit",
    business_type: "Freelance Web Design & Development",
    business_address: "",
    business_city: "Helsinki",
    business_postal_code: "",
    business_country: "Finland",
    business_id: "",
    vat_number: "",
    logo_url: null,
    created_at: now,
    updated_at: now,
    version: 1,
    deleted_at: null,
  };
}

export function defaultSettings(userId: string): UserSettings {
  const now = new Date().toISOString();
  return {
    id: userId,
    user_id: userId,
    invoice_prefix: "INV",
    invoice_start_number: 1,
    invoice_number_format: "{prefix}-{year}-{seq:3}",
    default_currency: "EUR",
    default_tax_rate: 0,
    default_payment_terms_days: 14,
    default_notes: DEFAULT_NOTES,
    default_terms: DEFAULT_TERMS,
    invoice_footer: "Thank you for your business.",
    bank_name: "",
    account_holder: "",
    iban: "",
    bic: "",
    payment_instructions: "",
    payment_accounts: "[]",
    project_types: "[]",
    project_names: "[]",
    project_clients: "{}",
    email_sender_name: "Sahed Alom Sumit",
    email_sender_email: "sahedalomsumit@gmail.com",
    email_default_subject: DEFAULT_EMAIL_SUBJECT,
    email_default_body: DEFAULT_EMAIL_BODY,
    theme: "dark",
    created_at: now,
    updated_at: now,
    version: 1,
    deleted_at: null,
  };
}

export const SERVICE_SUGGESTIONS = [
  "Website Design",
  "Web Development",
  "UI/UX Design",
  "WordPress Development",
  "Webflow Development",
  "Framer Development",
  "E-commerce Development",
  "Website Maintenance",
  "Landing Page Development",
  "Custom Web Applications",
];

export const UNITS = ["hours", "days", "pieces", "projects", "licenses", "words"];

/** Public Appwrite configuration (safe to expose). */
export const APPWRITE_ENDPOINT = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ?? "";
export const APPWRITE_PROJECT_ID = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ?? "";
export const APPWRITE_DATABASE_ID =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || "invoicesmaster";
export const APPWRITE_BUCKET_ID = process.env.NEXT_PUBLIC_APPWRITE_BUCKET_ID || "invoice-pdfs";
export const APPWRITE_EMAIL_FUNCTION_ID =
  process.env.NEXT_PUBLIC_APPWRITE_EMAIL_FUNCTION_ID || "send-invoice";
export const APPWRITE_CONFIGURED = Boolean(APPWRITE_ENDPOINT && APPWRITE_PROJECT_ID);

export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "";

/**
 * Sub-path the app is served from, e.g. "/hourbill" on a GitHub Pages
 * project site. Empty string when served from the domain root.
 */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");

