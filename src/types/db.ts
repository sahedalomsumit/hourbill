/**
 * Domain types shared by the browser (IndexedDB), the server and Supabase.
 * Monetary values are always stored in major units (e.g. 30.50 EUR).
 */

export type UUID = string;

export type Currency = "EUR" | "USD" | "GBP" | "SEK" | "NOK" | "DKK" | "CHF" | "CAD" | "AUD" | "BDT";

export type InvoiceStatus =
  | "draft"
  | "sent"
  | "partially_paid"
  | "paid"
  | "cancelled";

export type EffectiveInvoiceStatus = InvoiceStatus | "overdue";

export type TaxTreatment =
  | "standard"
  | "zero_rated"
  | "exempt"
  | "reverse_charge"
  | "outside_scope";

export type DiscountType = "none" | "percentage" | "fixed";

export type PaymentMethod = "bank_transfer" | "cash" | "paypal" | "wise" | "other";

export type EmailStatus = "queued" | "sent" | "delivered" | "bounced" | "failed";

export type ThemePreference = "dark" | "light" | "system";

/** Fields every synced record carries. */
export interface BaseRecord {
  id: UUID;
  user_id: string;
  created_at: string;
  updated_at: string;
  /** Monotonic local/remote revision used for conflict detection. */
  version: number;
  deleted_at: string | null;
}

/** Local-only bookkeeping fields (never uploaded). */
export interface LocalMeta {
  _pending?: boolean;
  _synced_at?: string | null;
  /** Remote version this record was last reconciled with (conflict detection). */
  _synced_version?: number | null;
  _conflict?: boolean;
}

export interface Profile extends BaseRecord {
  full_name: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  linkedin: string;
  github: string;
  avatar_url: string | null;
  business_name: string;
  business_type: string;
  business_address: string;
  business_city: string;
  business_postal_code: string;
  business_country: string;
  business_id: string;
  vat_number: string;
  logo_url: string | null;
}

export interface UserSettings extends BaseRecord {
  invoice_prefix: string;
  invoice_start_number: number;
  invoice_number_format: string;
  default_currency: Currency;
  default_tax_rate: number;
  default_payment_terms_days: number;
  default_notes: string;
  default_terms: string;
  invoice_footer: string;
  bank_name: string;
  account_holder: string;
  iban: string;
  bic: string;
  payment_instructions: string;
  payment_accounts?: string;
  project_types?: string;
  project_names?: string;
  project_clients?: string;
  email_sender_name: string;
  email_sender_email: string;
  email_default_subject: string;
  email_default_body: string;
  theme: ThemePreference;
}

export interface Client extends BaseRecord {
  name: string;
  company_name: string;
  email: string;
  phone: string;
  address_line1: string;
  address_line2: string;
  city: string;
  postal_code: string;
  country: string;
  vat_number: string;
  website: string;
  notes: string;
  archived: boolean;
}

export interface Invoice extends BaseRecord {
  invoice_number: string;
  client_id: UUID;
  issue_date: string; // YYYY-MM-DD
  due_date: string; // YYYY-MM-DD
  currency: Currency;
  status: InvoiceStatus;
  payment_terms: string;
  reference: string;
  purchase_order: string;
  project_type?: string;
  project_name?: string;
  payment_account_1?: string;
  payment_account_2?: string;
  notes: string;
  terms: string;
  discount_type: DiscountType;
  discount_value: number;
  tax_treatment: TaxTreatment;
  subtotal: number;
  discount_amount: number;
  taxable_amount: number;
  tax_amount: number;
  total: number;
  amount_paid: number;
  balance_due: number;
  sent_at: string | null;
  paid_at: string | null;
  cancelled_at: string | null;
  archived: boolean;
  credit_note_for: UUID | null;
  pdf_path: string | null;
  last_emailed_at: string | null;
}

export interface InvoiceItem extends BaseRecord {
  invoice_id: UUID;
  position: number;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  tax_rate: number;
  line_subtotal: number;
  line_tax: number;
  line_total: number;
}

export interface Payment extends BaseRecord {
  invoice_id: UUID;
  client_id: UUID;
  payment_date: string;
  amount: number;
  currency: Currency;
  method: PaymentMethod;
  reference: string;
  notes: string;
}

export interface EmailLog extends BaseRecord {
  invoice_id: UUID;
  to_email: string;
  subject: string;
  body: string;
  status: EmailStatus;
  provider_id: string | null;
  error: string | null;
  delivered_at: string | null;
}

export interface InvoiceSequence extends BaseRecord {
  year: number;
  prefix: string;
  last_number: number;
}

/** Composite shapes used by the UI. */
export interface InvoiceWithItems extends Invoice {
  items: InvoiceItem[];
}

export interface InvoiceWithClient extends InvoiceWithItems {
  client?: Client;
  payments?: Payment[];
}

export interface ClientMetrics {
  invoiceCount: number;
  totalInvoiced: number;
  totalPaid: number;
  outstanding: number;
  lastInvoiceDate: string | null;
}

export type Summary = {
  invoiceCount: number;
  invoiced: number;
  paid: number;
  outstanding: number;
  overdueCount: number;
  overdueAmount: number;
  clientCount: number;
  revenueThisMonth: number;
  revenueThisYear: number;
};

export type SyncEntity =
  | "profiles"
  | "user_settings"
  | "clients"
  | "invoices"
  | "invoice_items"
  | "payments"
  | "email_logs"
  | "invoice_sequences";

export type SyncOperation = "upsert" | "delete";

export interface OutboxEntry {
  id: UUID;
  entity: SyncEntity;
  entity_id: UUID;
  operation: SyncOperation;
  created_at: string;
  attempts: number;
  last_error: string | null;
}

export interface SyncConflict {
  id: UUID;
  entity: SyncEntity;
  entity_id: UUID;
  local_updated_at: string;
  remote_updated_at: string;
  local_version: number;
  remote_version: number;
  detected_at: string;
  resolved: boolean;
  label: string;
}

export interface SyncState {
  status: "idle" | "syncing" | "error" | "offline";
  lastSyncedAt: string | null;
  lastError: string | null;
  pendingCount: number;
}
