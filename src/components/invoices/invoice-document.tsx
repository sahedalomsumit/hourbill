import type { Client, Invoice, InvoiceItem, Profile, UserSettings } from "@/types/db";
import { TAX_TREATMENT_NOTES } from "@/lib/invoices/calculate";
import { effectiveStatus, INVOICE_STATUS_LABELS } from "@/lib/invoices/status";
import { formatCurrency } from "@/lib/utils/money";
import { formatDate } from "@/lib/utils/dates";
import { LogoMark } from "@/components/ui/logo";
import { cn } from "@/lib/utils/cn";
import { Badge } from "@/components/ui/badge";
import { getInvoicePaymentAccounts } from "@/lib/payments/accounts";

export function InvoiceDocument({
  invoice,
  items,
  client,
  profile,
  settings,
  className,
  id,
}: {
  invoice: Invoice;
  items: InvoiceItem[];
  client: Client;
  profile: Profile;
  settings: UserSettings;
  className?: string;
  id?: string;
}) {
  const money = (value: number) => formatCurrency(value, invoice.currency);
  const businessName = profile.business_name || profile.full_name;
  const status = effectiveStatus(invoice);
  const paymentAccounts = getInvoicePaymentAccounts(settings, invoice);
  const addressLine = [
    profile.business_address,
    [profile.business_postal_code, profile.business_city].filter(Boolean).join(" "),
    profile.business_country,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div
      id={id}
      className={cn(
        "invoice-paper mx-auto w-full max-w-[820px] rounded-lg border border-slate-200 p-6 text-[13px] leading-relaxed text-slate-800 shadow-sm sm:p-10",
        className,
      )}
    >
      <div className="-mx-6 -mt-6 mb-8 h-1.5 bg-gradient-to-r from-[#A6E3E9] via-[#71C9CE] to-[#71C9CE] sm:-mx-10 sm:-mt-10" />

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="flex items-start gap-3">
          {profile.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.logo_url} alt="" className="h-12 w-auto max-w-[120px] object-contain" />
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#71C9CE]/20">
              <LogoMark size={26} />
            </div>
          )}
          <div>
            <p className="text-[15px] font-bold text-slate-900">{businessName}</p>
            <p className="text-[11px] text-slate-500">{profile.business_type}</p>
            {addressLine ? <p className="text-[11px] text-slate-500">{addressLine}</p> : null}
            <p className="text-[11px] text-slate-500">
              {[profile.email, profile.phone].filter(Boolean).join(" · ")}
            </p>
            {profile.vat_number ? (
              <p className="text-[11px] text-slate-500">VAT {profile.vat_number}</p>
            ) : null}
          </div>
        </div>

        <div className="text-right">
          <p className="text-2xl font-extrabold tracking-tight text-slate-900">INVOICE</p>
          <p className="text-[13px] font-semibold text-slate-700">{invoice.invoice_number}</p>
          <Badge
            className="mt-2 border-slate-200 bg-slate-50 text-slate-600"
            variant="outline"
          >
            {INVOICE_STATUS_LABELS[status]}
          </Badge>
        </div>
      </div>

      <div className="my-6 h-px w-full bg-slate-200" />

      {/* Parties */}
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
            Billed to
          </p>
          <p className="text-[13px] font-bold text-slate-900">
            {client.name || client.company_name}
          </p>
          <p className="whitespace-pre-line text-[12px] text-slate-600">
            {[
              client.address_line1,
              client.address_line2,
              [client.postal_code, client.city].filter(Boolean).join(" "),
              client.country,
            ]
              .filter(Boolean)
              .join("\n")}
          </p>
          {client.email ? <p className="text-[12px] text-slate-600">{client.email}</p> : null}
          {client.vat_number ? (
            <p className="text-[11px] text-slate-500">VAT {client.vat_number}</p>
          ) : null}
        </div>

        <dl className="space-y-1.5 text-[12px] sm:text-right">
          <MetaRow label="Issue date" value={formatDate(invoice.issue_date)} />
          <MetaRow label="Due date" value={formatDate(invoice.due_date)} />
          {invoice.payment_terms ? (
            <MetaRow label="Payment terms" value={invoice.payment_terms} />
          ) : null}
          {invoice.reference ? <MetaRow label="Reference" value={invoice.reference} /> : null}
          {invoice.purchase_order ? (
            <MetaRow label="PO number" value={invoice.purchase_order} />
          ) : null}
          {invoice.project_type ? (
            <MetaRow label="Project type" value={invoice.project_type} />
          ) : null}
          {invoice.project_name ? (
            <MetaRow label="Project name" value={invoice.project_name} />
          ) : null}
        </dl>
      </div>

      {/* Items */}
      <div className="mt-7 overflow-hidden rounded-md border border-slate-200">
        <table className="w-full border-collapse text-[12px]">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="px-3 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider">
                Description
              </th>
              <th className="px-2 py-2.5 text-right text-[10px] font-bold uppercase tracking-wider">
                Qty
              </th>
              <th className="hidden px-2 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider sm:table-cell">
                Unit
              </th>
              <th className="px-2 py-2.5 text-right text-[10px] font-bold uppercase tracking-wider">
                Price
              </th>
              <th className="hidden px-2 py-2.5 text-right text-[10px] font-bold uppercase tracking-wider sm:table-cell">
                VAT
              </th>
              <th className="px-3 py-2.5 text-right text-[10px] font-bold uppercase tracking-wider">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr
                key={item.id}
                className={cn("border-t border-slate-200", index % 2 === 1 && "bg-slate-50/70")}
              >
                <td className="px-3 py-2.5 align-top font-medium text-slate-800">
                  {item.description}
                </td>
                <td className="px-2 py-2.5 text-right align-top tabular-nums">{item.quantity}</td>
                <td className="hidden px-2 py-2.5 align-top text-slate-500 sm:table-cell">
                  {item.unit}
                </td>
                <td className="px-2 py-2.5 text-right align-top tabular-nums">
                  {money(item.unit_price)}
                </td>
                <td className="hidden px-2 py-2.5 text-right align-top text-slate-500 tabular-nums sm:table-cell">
                  {item.tax_rate}%
                </td>
                <td className="px-3 py-2.5 text-right align-top font-semibold tabular-nums">
                  {money(item.line_total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:justify-between">
        <div className="max-w-sm space-y-3 text-[11px] text-slate-500">
          {TAX_TREATMENT_NOTES[invoice.tax_treatment] ? (
            <p>{TAX_TREATMENT_NOTES[invoice.tax_treatment]}</p>
          ) : null}
          {invoice.notes ? (
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                Notes
              </p>
              <p className="whitespace-pre-line">{invoice.notes}</p>
            </div>
          ) : null}
        </div>

        <div className="w-full sm:max-w-[280px]">
          <div className="space-y-1.5 text-[12px]">
            <TotalRow label="Subtotal" value={money(invoice.subtotal)} />
            {invoice.discount_amount > 0 ? (
              <>
                <TotalRow
                  label={
                    invoice.discount_type === "percentage"
                      ? `Discount (${invoice.discount_value}%)`
                      : "Discount"
                  }
                  value={`− ${money(invoice.discount_amount)}`}
                />
                <TotalRow label="Taxable amount" value={money(invoice.taxable_amount)} />
              </>
            ) : null}
            <TotalRow
              label={invoice.tax_treatment === "standard" ? "VAT" : "VAT (0%)"}
              value={money(invoice.tax_amount)}
            />
          </div>
          <div className="mt-2 flex items-center justify-between rounded-md bg-[#E3FDFD] px-3 py-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Total
            </span>
            <span className="text-[17px] font-extrabold text-slate-900 tabular-nums">
              {money(invoice.total)}
            </span>
          </div>
          {invoice.amount_paid > 0 ? (
            <div className="mt-2 space-y-1.5 text-[12px]">
              <TotalRow label="Paid" value={`− ${money(invoice.amount_paid)}`} />
              <TotalRow
                label="Balance due"
                value={money(invoice.balance_due)}
                strong
                tone="text-red-600"
              />
            </div>
          ) : null}
        </div>
      </div>

      {/* Payment details & terms */}
      {paymentAccounts.length > 0 || settings.payment_instructions ? (
        <div className="mt-7 rounded-md border border-slate-200 bg-slate-50/60 p-4">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
            Payment details
          </p>
          {paymentAccounts.length > 0 ? (
            <div className="grid gap-3 text-[11px] text-slate-600 sm:grid-cols-2">
              {paymentAccounts.map((account) => (
                <div key={account.id} className="rounded border border-slate-200 bg-white/70 p-2.5">
                  <p className="mb-1 font-semibold text-slate-800">{account.label}</p>
                  {account.type === "link" ? (
                    <>
                      {account.url ? (
                        <a
                          href={account.url}
                          target="_blank"
                          rel="noreferrer"
                          className="break-all text-[#2b8a91] underline underline-offset-2"
                        >
                          {account.url}
                        </a>
                      ) : null}
                    </>
                  ) : (
                    <div className="grid gap-0.5">
                      {account.bank_name ? <span>Bank: {account.bank_name}</span> : null}
                      {account.account_holder ? <span>Account holder: {account.account_holder}</span> : null}
                      {account.iban ? <span>IBAN: {account.iban}</span> : null}
                      {account.bic ? <span>BIC / SWIFT / ACH: {account.bic}</span> : null}
                    </div>
                  )}
                  {account.instructions ? (
                    <p className="mt-1.5 whitespace-pre-line text-slate-500">{account.instructions}</p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
          {settings.payment_instructions ? (
            <p className="mt-2 whitespace-pre-line text-[11px] text-slate-500">
              {settings.payment_instructions}
            </p>
          ) : null}
        </div>
      ) : null}

      {invoice.terms ? (
        <div className="mt-5">
          <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
            Terms & conditions
          </p>
          <p className="whitespace-pre-line text-[10.5px] leading-relaxed text-slate-500">
            {invoice.terms}
          </p>
        </div>
      ) : null}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[10px] text-slate-400">
        <span>{settings.invoice_footer || `${businessName} — thank you for your business.`}</span>
        <span>Generated with Invoices Master</span>
      </div>
    </div>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 sm:justify-end sm:gap-6">
      <dt className="text-slate-400">{label}</dt>
      <dd className="font-medium text-slate-700">{value}</dd>
    </div>
  );
}

function TotalRow({
  label,
  value,
  strong,
  tone,
}: {
  label: string;
  value: string;
  strong?: boolean;
  tone?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className={cn("text-slate-500", strong && "font-semibold text-slate-900")}>{label}</span>
      <span
        className={cn(
          "tabular-nums",
          strong ? "font-bold text-slate-900" : "font-medium text-slate-700",
          tone,
        )}
      >
        {value}
      </span>
    </div>
  );
}
