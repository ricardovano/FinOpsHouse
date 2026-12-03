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
 * A Pluggy devolve a data da instituição às 00:00Z. Usar `new Date()` direto
 * em um fuso a oeste de UTC recuaria um dia, então preservamos a parte da data.
 */
export function mapPluggyDate(value: string): Date | null {
  const key = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const date = new Date(`${key}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Sinal no app: negativo = saída. Em contas BANK a Pluggy já segue esse
 * padrão; em cartão de crédito o positivo é a compra (aumenta a fatura).
 */
export function mapPluggyAmountCents(
  amount: number,
  accountType: AccountType,
) {
  const cents = toCents(amount);
  return accountType === "CREDIT_CARD" ? -cents : cents;
}

/** Saldo do banco no sinal do app (cartão sempre negativo = dívida). */
export function mapPluggyBalanceCents(account: PluggyAccount) {
  const cents = toCents(account.balance);
  return account.type === "CREDIT" ? -Math.abs(cents) : cents;
}

/**
 * O categorizador da Pluggy é um recurso de plano pago e pode vir nulo no
 * Meu Pluggy. Quando vier, traduzimos as categorias mais comuns para os nomes
 * do seed; se não houver correspondência, as regras da casa decidem.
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
    // A quitação da fatura é transferência entre conta e cartão. Assim, as
    // compras individuais continuam sendo despesas, mas o pagamento não
    // duplica o gasto no orçamento.
    categoryHint: isCreditCardPayment
      ? "Pagamento de fatura"
      : mapCategoryHint(transaction.category),
    status,
    providerId: transaction.providerId ?? undefined,
  };
}
