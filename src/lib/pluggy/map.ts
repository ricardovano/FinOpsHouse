import type { AccountType } from "@/generated/prisma/enums";
import { normalizeText } from "@/lib/categorize";
import type { RawTransaction } from "@/lib/ingestion/types";
import type { PluggyAccount, PluggyTransaction } from "./client";

export type MappedTransaction = RawTransaction & {
  status: "POSTED" | "PENDING";
  providerId?: string;
};

export function toCents(value: number) {
  return Math.round(value * 100);
}

export function mapPluggyAccountType(account: PluggyAccount): AccountType {
  if (account.type === "CREDIT") return "CREDIT_CARD";
  if (account.subtype === "SAVINGS_ACCOUNT") return "SAVINGS";
  return "CHECKING";
}

/**
 * Pluggy returns the institution date at 00:00Z. Using `new Date()` directly
 * in a timezone west of UTC would shift it back a day, so we preserve the date part.
 */
export function mapPluggyDate(value: string): Date | null {
  const key = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const date = new Date(`${key}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Sign convention in the app: negative = outflow. On BANK accounts Pluggy already
 * follows this convention; on credit cards, positive is a purchase (increases the bill).
 */
export function mapPluggyAmountCents(
  amount: number,
  accountType: AccountType,
) {
  const cents = toCents(amount);
  return accountType === "CREDIT_CARD" ? -cents : cents;
}

/** Bank balance in the app's sign convention (card debt always negative). */
export function mapPluggyBalanceCents(account: PluggyAccount) {
  const cents = toCents(account.balance);
  return account.type === "CREDIT" ? -Math.abs(cents) : cents;
}

/**
 * Pluggy's categorizer is a paid-plan feature and may come back null on
 * Meu Pluggy. When present, we translate the most common categories to the
 * seed names; if there is no match, household rules decide.
 */
const CATEGORY_HINTS: Record<string, string> = {
  transfer: "Transferência entre contas",
  "transfer between accounts": "Transferência entre contas",
  "credit card payment": "Pagamento de fatura",
  salary: "Salário",
  income: "Salário",
  refund: "Reembolso",
  groceries: "Mercado",
  supermarket: "Mercado",
  restaurant: "Restaurantes",
  "food and beverage": "Restaurantes",
  transport: "Transporte",
  transportation: "Transporte",
  health: "Saúde",
  education: "Educação",
  entertainment: "Lazer",
  subscription: "Assinaturas",
  "streaming": "Assinaturas",
  clothing: "Vestuário",
  utilities: "Utilidades",
  pets: "Pets",
  travel: "Viagem",
  taxes: "Impostos",
  "personal care": "Cuidados Pessoais",
  housing: "Moradia",
};

export function mapCategoryHint(category: string | null | undefined) {
  if (!category) return undefined;
  const key = normalizeText(category);
  return CATEGORY_HINTS[key];
}

export function mapPluggyTransaction(
  transaction: PluggyTransaction,
  accountType: AccountType,
): MappedTransaction | null {
  if (!transaction.id) return null;

  const postedAt = mapPluggyDate(transaction.date ?? "");
  if (!postedAt) return null;

  const amountCents = mapPluggyAmountCents(
    Number(transaction.amount),
    accountType,
  );
  if (!Number.isFinite(amountCents) || amountCents === 0) return null;

  const description = (
    transaction.description ||
    transaction.descriptionRaw ||
    ""
  ).trim();
  if (!description) return null;

  const status =
    String(transaction.status).toUpperCase() === "POSTED"
      ? "POSTED"
      : "PENDING";

  const operationType = normalizeText(transaction.operationType ?? "");
  const normalizedDescription = normalizeText(description);
  const isCreditCardPayment =
    operationType === "pagamento_fatura" ||
    operationType === "pagamento de fatura" ||
    (normalizedDescription.includes("pagamento") &&
      normalizedDescription.includes("fatura"));

  return {
    postedAt,
    amountCents,
    description: description.slice(0, 300),
    rawDescription: transaction.descriptionRaw?.slice(0, 1000) ?? undefined,
    externalId: `pluggy-${transaction.id}`.slice(0, 200),
    // Paying a bill is a transfer between checking account and card. This way,
    // individual purchases remain expenses, but the payment does not
    // double-count spending in the budget.
    categoryHint: isCreditCardPayment
      ? "Pagamento de fatura"
      : mapCategoryHint(transaction.category),
    status,
    providerId: transaction.providerId ?? undefined,
  };
}
