import type { Invoice, UserSettings } from "@/types/db";

export type PaymentAccountType = "link" | "bank";

export interface PaymentAccount {
  id: string;
  type: PaymentAccountType;
  label: string;
  url: string;
  bank_name: string;
  account_holder: string;
  iban: string;
  bic: string;
  instructions: string;
}

const EMPTY_ACCOUNT_FIELDS = {
  url: "",
  bank_name: "",
  account_holder: "",
  iban: "",
  bic: "",
  instructions: "",
};

export function createPaymentAccount(type: PaymentAccountType): PaymentAccount {
  return {
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    type,
    label: type === "link" ? "Payment link" : "Bank account",
    ...EMPTY_ACCOUNT_FIELDS,
  };
}

export function parsePaymentAccounts(value: unknown): PaymentAccount[] {
  if (!value) return [];
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item, index) => {
        const type: PaymentAccountType = item.type === "link" ? "link" : "bank";
        const str = (key: string) => (typeof item[key] === "string" ? String(item[key]) : "");
        return {
          id: str("id") || `${type}-${index}`,
          type,
          label: str("label") || (type === "link" ? "Payment link" : "Bank account"),
          url: str("url"),
          bank_name: str("bank_name"),
          account_holder: str("account_holder"),
          iban: str("iban"),
          bic: str("bic"),
          instructions: str("instructions"),
        };
      });
  } catch {
    return [];
  }
}

export function serializePaymentAccounts(accounts: PaymentAccount[]): string {
  return JSON.stringify(accounts);
}

export function getInitialPaymentAccounts(settings: UserSettings): PaymentAccount[] {
  const accounts = parsePaymentAccounts(settings.payment_accounts);
  if (accounts.length > 0) return accounts;
  if (
    settings.bank_name ||
    settings.account_holder ||
    settings.iban ||
    settings.bic
  ) {
    return [
      {
        id: "legacy-bank-account",
        type: "bank",
        label: settings.bank_name || "Bank account",
        url: "",
        bank_name: settings.bank_name || "",
        account_holder: settings.account_holder || "",
        iban: settings.iban || "",
        bic: settings.bic || "",
        instructions: "",
      },
    ];
  }
  return [];
}

export function getInvoicePaymentAccounts(
  settings: UserSettings,
  invoice?: Pick<Invoice, "payment_account_1" | "payment_account_2"> | null,
): PaymentAccount[] {
  const all = parsePaymentAccounts(settings.payment_accounts);
  const ids = [invoice?.payment_account_1, invoice?.payment_account_2].filter(
    (id): id is string => Boolean(id),
  );
  const selected = ids
    .map((id) => all.find((account) => account.id === id))
    .filter((account): account is PaymentAccount => Boolean(account))
    .filter((account, index, list) => list.findIndex((item) => item.id === account.id) === index);
  if (selected.length > 0) return selected;
  const hasSelectionFields = Boolean(
    invoice && ("payment_account_1" in invoice || "payment_account_2" in invoice),
  );
  if (hasSelectionFields && all.length > 0) return [];
  if (all.length > 0) return all.slice(0, 2);
  return getInitialPaymentAccounts(settings);
}

export function paymentAccountPdfLines(account: PaymentAccount): string[] {
  const title = account.label || (account.type === "link" ? "Payment link" : "Bank account");
  if (account.type === "link") {
    return [
      title,
      account.url ? `Pay online: ${account.url}` : "",
      account.instructions,
    ].filter(Boolean);
  }
  return [
    title,
    account.bank_name ? `Bank: ${account.bank_name}` : "",
    account.account_holder ? `Account holder: ${account.account_holder}` : "",
    account.iban ? `IBAN: ${account.iban}` : "",
    account.bic ? `BIC / SWIFT / ACH: ${account.bic}` : "",
    account.instructions,
  ].filter(Boolean);
}
