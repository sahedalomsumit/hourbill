import { z } from "zod";

export const CURRENCY_CODES = [
  "EUR",
  "USD",
  "GBP",
  "SEK",
  "NOK",
  "DKK",
  "CHF",
  "CAD",
  "AUD",
  "BDT",
] as const;

export const currencySchema = z.enum(CURRENCY_CODES);

export const optionalEmail = z
  .string()
  .trim()
  .refine((v) => v === "" || z.string().email().safeParse(v).success, {
    message: "Enter a valid email address",
  });

const optionalText = (max: number) => z.string().trim().max(max);

export const clientSchema = z.object({
  name: z.string().trim().min(1, "Client name is required").max(160),
  company_name: optionalText(160),
  email: optionalEmail,
  phone: optionalText(60),
  address_line1: optionalText(200),
  address_line2: optionalText(200),
  city: optionalText(120),
  postal_code: optionalText(40),
  country: optionalText(120),
  vat_number: optionalText(60),
  website: optionalText(200),
  notes: optionalText(2000),
});

export type ClientFormValues = z.infer<typeof clientSchema>;

export const invoiceItemSchema = z.object({
  id: z.string().optional(),
  description: z.string().trim().min(1, "Description is required").max(300),
  quantity: z.coerce.number().min(0, "Quantity cannot be negative").max(1_000_000),
  unit: z.string().trim().max(30),
  unit_price: z.coerce.number().min(0).max(100_000_000),
  tax_rate: z.coerce.number().min(0).max(100),
});

export const invoiceSchema = z
  .object({
    client_id: z.string().min(1, "Choose a client"),
    issue_date: z.string().min(1, "Issue date is required"),
    due_date: z.string().min(1, "Due date is required"),
    currency: currencySchema,
    payment_terms: optionalText(200),
    reference: optionalText(120),
    purchase_order: optionalText(120),
    project_type: optionalText(160).optional(),
    project_name: optionalText(160).optional(),
    payment_account_1: optionalText(160).optional(),
    payment_account_2: optionalText(160).optional(),
    notes: optionalText(4000),
    terms: optionalText(4000),
    discount_type: z.enum(["none", "percentage", "fixed"]),
    discount_value: z.coerce.number().min(0).max(100_000_000),
    tax_treatment: z.enum([
      "standard",
      "zero_rated",
      "exempt",
      "reverse_charge",
      "outside_scope",
    ]),
    items: z.array(invoiceItemSchema).min(1, "Add at least one line item"),
  })
  .refine((v) => !v.due_date || !v.issue_date || v.due_date >= v.issue_date, {
    message: "Due date must be on or after the issue date",
    path: ["due_date"],
  })
  .refine((v) => v.discount_type !== "percentage" || v.discount_value <= 100, {
    message: "Percentage discount cannot exceed 100%",
    path: ["discount_value"],
  });

export type InvoiceFormValues = z.infer<typeof invoiceSchema>;

export const paymentSchema = z.object({
  invoice_id: z.string().min(1, "Choose an invoice"),
  payment_date: z.string().min(1, "Payment date is required"),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  method: z.enum(["bank_transfer", "cash", "paypal", "wise", "other"]),
  reference: optionalText(160),
  notes: optionalText(1000),
});

export type PaymentFormValues = z.infer<typeof paymentSchema>;

export const profileSchema = z.object({
  full_name: z.string().trim().min(1, "Your name is required").max(160),
  email: optionalEmail,
  phone: optionalText(60),
  location: optionalText(160),
  website: optionalText(200),
  linkedin: optionalText(200),
  github: optionalText(200),
  avatar_url: z.string().nullable(),
  business_name: optionalText(160),
  business_type: optionalText(160),
  business_address: optionalText(200),
  business_city: optionalText(120),
  business_postal_code: optionalText(40),
  business_country: optionalText(120),
  business_id: optionalText(60),
  vat_number: optionalText(60),
  logo_url: z.string().nullable(),
});

export type ProfileFormValues = z.infer<typeof profileSchema>;

export const settingsSchema = z.object({
  invoice_prefix: z
    .string()
    .trim()
    .min(1, "Prefix is required")
    .max(12)
    .regex(/^[A-Za-z0-9-]+$/, "Use letters, numbers and dashes only"),
  invoice_start_number: z.coerce.number().int().min(1).max(1_000_000),
  invoice_number_format: z.string().trim().min(1).max(60),
  default_currency: currencySchema,
  default_tax_rate: z.coerce.number().min(0).max(100),
  default_payment_terms_days: z.coerce.number().int().min(0).max(365),
  default_notes: optionalText(4000),
  default_terms: optionalText(4000),
  invoice_footer: optionalText(500),
  bank_name: optionalText(160),
  account_holder: optionalText(160),
  iban: optionalText(40),
  bic: optionalText(20),
  payment_instructions: optionalText(2000),
  payment_accounts: optionalText(20000).optional(),
  project_types: optionalText(20000).optional(),
  project_names: optionalText(20000).optional(),
  project_clients: optionalText(20000).optional(),
  email_sender_name: optionalText(160),
  email_sender_email: optionalEmail,
  email_default_subject: optionalText(200),
  email_default_body: optionalText(8000),
  theme: z.enum(["dark", "light", "system"]),
});

export type SettingsFormValues = z.infer<typeof settingsSchema>;

export const emailSchema = z.object({
  to: z.string().email("Enter a valid recipient email"),
  subject: z.string().trim().min(1, "Subject is required").max(240),
  body: z.string().trim().min(1, "Message is required").max(20000),
});
