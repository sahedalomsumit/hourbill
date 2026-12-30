import type {
  DiscountType,
  Invoice,
  TaxTreatment,
} from "@/types/db";
import { fromCents, roundMoney, toCents } from "@/lib/utils/money";

export interface CalculationLineInput {
  description?: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
}

export interface CalculationLineResult {
  line_subtotal: number;
  discount_share: number;
  taxable_amount: number;
  line_tax: number;
  line_total: number;
}

export interface InvoiceTotals {
  subtotal: number;
  discount_amount: number;
  taxable_amount: number;
  tax_amount: number;
  total: number;
  lines: CalculationLineResult[];
}

/** Treatments that legally mean "no VAT is charged on this invoice". */
export const ZERO_TAX_TREATMENTS: TaxTreatment[] = [
  "zero_rated",
  "exempt",
  "reverse_charge",
  "outside_scope",
];

export const TAX_TREATMENT_LABELS: Record<TaxTreatment, string> = {
  standard: "Standard VAT",
  zero_rated: "Zero-rated (0% VAT)",
  exempt: "VAT exempt",
  reverse_charge: "Reverse charge (VAT shifted to client)",
  outside_scope: "Outside the scope of VAT",
};

export const TAX_TREATMENT_NOTES: Record<TaxTreatment, string> = {
  standard: "",
  zero_rated: "Zero-rated supply. VAT charged at 0%.",
  exempt: "VAT exempt supply.",
  reverse_charge:
    "Reverse charge: VAT is to be accounted for by the recipient of the service.",
  outside_scope: "Outside the scope of VAT.",
};

/**
 * Calculate one invoice line. Discounts are allocated across lines
 * proportionally so that per-line VAT stays auditable.
 */
export function calculateLine(
  input: CalculationLineInput,
  discountShare = 0,
  taxTreatment: TaxTreatment = "standard",
): CalculationLineResult {
  const quantity = Number(input.quantity) || 0;
  const unitPrice = Number(input.unit_price) || 0;
  const rate = Number(input.tax_rate) || 0;

  const rawSubtotal = toCents(quantity * unitPrice);
  const shareCents = Math.min(toCents(discountShare), Math.max(rawSubtotal, 0));
  const taxableCents = Math.max(rawSubtotal - shareCents, 0);

  const appliesTax = !ZERO_TAX_TREATMENTS.includes(taxTreatment);
  const taxCents = appliesTax ? Math.round((taxableCents * rate) / 100) : 0;

  return {
    line_subtotal: fromCents(rawSubtotal),
    discount_share: fromCents(shareCents),
    taxable_amount: fromCents(taxableCents),
    line_tax: fromCents(taxCents),
    line_total: fromCents(taxableCents + taxCents),
  };
}

/**
 * Full invoice calculation with cent-accurate arithmetic.
 * Order of operations: line subtotals → discount → taxable amount → VAT → total.
 */
export function calculateInvoiceTotals(
  items: CalculationLineInput[],
  discountType: DiscountType = "none",
  discountValue = 0,
  taxTreatment: TaxTreatment = "standard",
): InvoiceTotals {
  const safeItems = items.length > 0 ? items : [{ quantity: 0, unit_price: 0, tax_rate: 0 }];
  const subtotals = safeItems.map((item) =>
    toCents((Number(item.quantity) || 0) * (Number(item.unit_price) || 0)),
  );
  const subtotalCents = subtotals.reduce((acc, v) => acc + v, 0);

  let discountCents = 0;
  if (discountType === "percentage") {
    const pct = Math.min(Math.max(Number(discountValue) || 0, 0), 100);
    discountCents = Math.round((subtotalCents * pct * 100) / 10000);
  } else if (discountType === "fixed") {
    discountCents = toCents(Math.max(Number(discountValue) || 0, 0));
  }
  discountCents = Math.min(discountCents, subtotalCents);
  discountCents = Math.max(discountCents, 0);

  // Allocate the discount proportionally, giving the remainder to the last line
  // so that the allocated parts always add up to the total discount exactly.
  const shares = new Array(safeItems.length).fill(0) as number[];
  if (discountCents > 0 && subtotalCents > 0) {
    let allocated = 0;
    const lastIndex = safeItems.length - 1;
    for (let i = 0; i < lastIndex; i += 1) {
      shares[i] = Math.floor((discountCents * subtotals[i]) / subtotalCents);
      allocated += shares[i];
    }
    shares[lastIndex] = Math.max(discountCents - allocated, 0);
  }

  const lines = safeItems.map((item, index) =>
    calculateLine(item, fromCents(shares[index]), taxTreatment),
  );

  const subtotal = fromCents(subtotalCents);
  const discount_amount = fromCents(discountCents);
  const taxable_amount = fromCents(
    lines.reduce((acc, line) => acc + toCents(line.taxable_amount), 0),
  );
  const tax_amount = fromCents(lines.reduce((acc, line) => acc + toCents(line.line_tax), 0));
  const total = fromCents(toCents(taxable_amount) + toCents(tax_amount));

  return {
    subtotal: roundMoney(subtotal),
    discount_amount: roundMoney(discount_amount),
    taxable_amount: roundMoney(taxable_amount),
    tax_amount: roundMoney(tax_amount),
    total: roundMoney(total),
    lines,
  };
}

export function recalculateInvoice(
  invoice: Pick<Invoice, "discount_type" | "discount_value" | "tax_treatment">,
  items: CalculationLineInput[],
): InvoiceTotals {
  return calculateInvoiceTotals(
    items,
    invoice.discount_type,
    invoice.discount_value,
    invoice.tax_treatment,
  );
}

/** Remaining balance for an invoice, never negative. */
export function balanceOf(total: number, amountPaid: number): number {
  return Math.max(roundMoney((Number(total) || 0) - (Number(amountPaid) || 0)), 0);
}
