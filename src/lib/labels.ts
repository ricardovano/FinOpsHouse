import type { AccountType, CategoryKind, ImportSource, Role } from "@/generated/prisma/enums";

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  CHECKING: "Conta corrente",
  SAVINGS: "Poupança",
  CREDIT_CARD: "Cartão de crédito",
  INVESTMENT: "Investimento",
  CASH: "Dinheiro",
};

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrador",
  MEMBER: "Membro",
  VIEWER: "Somente leitura",
};

export const CATEGORY_KIND_LABEL: Record<CategoryKind, string> = {
  EXPENSE: "Despesa",
  INCOME: "Receita",
  TRANSFER: "Transferência",
};

export const SOURCE_LABEL: Record<ImportSource, string> = {
  OFX: "OFX",
  CSV: "CSV",
  API: "API",
  MCP: "MCP",
  MANUAL: "Manual",
};

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
