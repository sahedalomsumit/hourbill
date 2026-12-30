import { createInvoice as createDraft, issueInvoice, recordPayment, saveClient } from "@/lib/offline/repo";
import { addDaysISO, todayISO } from "@/lib/utils/dates";

/**
 * Optional demo data. Nothing is inserted automatically — the dashboard stays
 * empty until real records exist. Every sample record is ordinary data that
 * can be edited or deleted like any other.
 */
export async function loadSampleData(userId: string): Promise<{ invoices: number }> {
  const today = todayISO();

  const acme = await saveClient(userId, {
    name: "Elena Virtanen",
    company_name: "Nordic Craft Studio",
    email: "elena@nordiccraft.fi",
    phone: "+358 40 123 4567",
    address_line1: "Kalevankatu 12",
    address_line2: "",
    city: "Helsinki",
    postal_code: "00100",
    country: "Finland",
    vat_number: "FI12345678",
    website: "https://nordiccraft.fi",
    notes: "Prefers invoices on the 1st of the month.",
  });

  const bloom = await saveClient(userId, {
    name: "Marcus Berg",
    company_name: "Bloom Analytics AB",
    email: "marcus@bloomanalytics.se",
    phone: "+46 70 555 0199",
    address_line1: "Sveavägen 40",
    address_line2: "",
    city: "Stockholm",
    postal_code: "111 57",
    country: "Sweden",
    vat_number: "SE556677889901",
    website: "https://bloomanalytics.se",
    notes: "",
  });

  const studio = await saveClient(userId, {
    name: "Aino Koskinen",
    company_name: "Studio Aino",
    email: "aino@studioaino.com",
    phone: "",
    address_line1: "Runeberginkatu 5",
    address_line2: "",
    city: "Tampere",
    postal_code: "33100",
    country: "Finland",
    vat_number: "",
    website: "https://studioaino.com",
    notes: "Referral partner.",
  });

  const base = {
    currency: "EUR" as const,
    payment_terms: "14 days",
    reference: "",
    purchase_order: "",
    notes: "",
    terms: "Payment is due within 14 days of the invoice date.",
    discount_type: "none" as const,
    discount_value: 0,
    tax_treatment: "standard" as const,
  };

  const paidInvoice = await createDraft(userId, {
    ...base,
    client_id: acme.id,
    issue_date: addDaysISO(today, -40),
    due_date: addDaysISO(today, -26),
    items: [
      { description: "Website Design", quantity: 18, unit: "hours", unit_price: 30, tax_rate: 25.5 },
      { description: "Landing Page Development", quantity: 8, unit: "hours", unit_price: 30, tax_rate: 25.5 },
    ],
  });
  await issueInvoice(paidInvoice.id);
  await recordPayment(userId, {
    invoice_id: paidInvoice.id,
    payment_date: addDaysISO(today, -24),
    amount: paidInvoice.total,
    method: "bank_transfer",
    reference: "RF-sample-001",
    notes: "Paid in full",
  });

  const partialInvoice = await createDraft(userId, {
    ...base,
    client_id: bloom.id,
    issue_date: addDaysISO(today, -12),
    due_date: addDaysISO(today, 2),
    items: [
      { description: "Custom Web Application", quantity: 24, unit: "hours", unit_price: 30, tax_rate: 0 },
      { description: "UI/UX Design", quantity: 6, unit: "hours", unit_price: 30, tax_rate: 0 },
    ],
    tax_treatment: "reverse_charge",
  });
  await issueInvoice(partialInvoice.id);
  await recordPayment(userId, {
    invoice_id: partialInvoice.id,
    payment_date: addDaysISO(today, -3),
    amount: 300,
    method: "wise",
    reference: "WISE-8821",
    notes: "First instalment",
  });

  const overdueInvoice = await createDraft(userId, {
    ...base,
    client_id: studio.id,
    issue_date: addDaysISO(today, -45),
    due_date: addDaysISO(today, -31),
    items: [
      { description: "Webflow Development", quantity: 12, unit: "hours", unit_price: 30, tax_rate: 25.5 },
    ],
  });
  await issueInvoice(overdueInvoice.id);

  await createDraft(userId, {
    ...base,
    client_id: acme.id,
    issue_date: today,
    due_date: addDaysISO(today, 14),
    items: [
      { description: "Website Maintenance", quantity: 4, unit: "hours", unit_price: 30, tax_rate: 25.5 },
    ],
  });

  return { invoices: 4 };
}
