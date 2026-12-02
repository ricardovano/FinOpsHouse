import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import type { Session } from "@/lib/auth";
import { publishHouseholdEvent } from "@/lib/events";
import { parseAmountToCents } from "@/lib/money";
import { revalidateFinance } from "@/lib/revalidate";
import { prisma } from "@/lib/db";

export const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Informe uma cor hexadecimal válida.");

export const monthKeySchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido.");

export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.");

export const centsField = z
  .string()
  .trim()
  .min(1, "Informe um valor.")
  .refine(
    (value) => {
      const cents = parseAmountToCents(value);
      return Number.isFinite(cents) && Math.abs(cents) <= 100_000_000_00;
    },
    { message: "Valor inválido." },
  )
  .transform((value) => parseAmountToCents(value));

export function parseDateKeyUtc(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function ensureAccount(
  session: Session,
  accountId: string,
): Promise<boolean> {
  const count = await prisma.account.count({
    where: { id: accountId, householdId: session.user.householdId },
  });
  return count > 0;
}

export async function ensureCategory(
  session: Session,
  categoryId: string,
): Promise<boolean> {
  const count = await prisma.category.count({
    where: { id: categoryId, householdId: session.user.householdId },
  });
  return count > 0;
}

export function notify(
  session: Session,
  type:
    | "transaction.created"
    | "transaction.updated"
    | "transaction.deleted"
    | "budget.updated"
    | "goal.updated"
    | "account.updated"
    | "settings.updated",
  message: string,
) {
  publishHouseholdEvent(session.user.householdId, { type, message });
  revalidateFinance();
}

export function fail(message: string): FormState {
  return { ok: false, message };
}

export function ok(message: string): FormState {
  return { ok: true, message };
}
