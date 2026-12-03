"use server";

import { z } from "zod";
import { formError, type FormState } from "@/lib/action-state";
import {
  centsField,
  ensureCategory,
  fail,
  monthKeySchema,
  notify,
  ok,
  parseDateKeyUtc,
} from "@/lib/action-helpers";
import { requireWriter } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { shiftMonth } from "@/lib/dates";

const budgetSchema = z.object({
  categoryId: z.string().min(1),
  month: monthKeySchema,
  amount: centsField,
});

export async function setBudget(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireWriter();

  const parsed = budgetSchema.safeParse({
    categoryId: formData.get("categoryId"),
    month: formData.get("month"),
    amount: formData.get("amount"),
  });

  if (!parsed.success) {
    return formError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const { categoryId, month, amount } = parsed.data;

  if (!(await ensureCategory(session, categoryId))) {
    return fail("Categoria inválida.");
  }

  const monthDate = parseDateKeyUtc(`${month}-01`);
  if (!monthDate) return fail("Mês inválido.");

  if (amount <= 0) {
    await prisma.budget.deleteMany({
      where: {
        householdId: session.user.householdId,
        categoryId,
        month: monthDate,
      },
    });
    notify(session, "budget.updated", "Limite removido.");
    return ok("Limite removido.");
  }

  await prisma.budget.upsert({
    where: { categoryId_month: { categoryId, month: monthDate } },
    update: { limitCents: amount },
    create: {
      householdId: session.user.householdId,
      categoryId,
      month: monthDate,
      limitCents: amount,
    },
  });

  notify(session, "budget.updated", "Orçamento atualizado.");
  return ok("Limite salvo.");
}

export async function copyBudgetsFromPrevious(formData: FormData) {
  const session = await requireWriter();
  const month = String(formData.get("month") ?? "");
  const parsedMonth = monthKeySchema.safeParse(month);
  if (!parsedMonth.success) return;

  const parseMonth = (value: string) => {
    const [year, m] = value.split("-").map(Number);
    return new Date(Date.UTC(year, m - 1, 1));
  };

  const targetDate = parseMonth(month);
  const previousDate = parseMonth(shiftMonth(month, -1));

  const [previousBudgets, existing] = await Promise.all([
    prisma.budget.findMany({
      where: { householdId: session.user.householdId, month: previousDate },
    }),
    prisma.budget.findMany({
      where: { householdId: session.user.householdId, month: targetDate },
      select: { categoryId: true },
    }),
  ]);

  const existingIds = new Set(existing.map((budget) => budget.categoryId));
  const toCreate = previousBudgets.filter(
    (budget) => !existingIds.has(budget.categoryId),
  );

  for (const budget of toCreate) {
    await prisma.budget.create({
      data: {
        householdId: session.user.householdId,
        categoryId: budget.categoryId,
        month: targetDate,
        limitCents: budget.limitCents,
      },
    });
  }

  notify(
    session,
    "budget.updated",
    `${toCreate.length} limites copiados do mês anterior.`,
  );
}

/** Replica os limites do mês de referência nos cinco meses anteriores.
 * Limites já existentes nunca são sobrescritos. */
export async function copyBudgetsToLastSixMonths(formData: FormData) {
  const session = await requireWriter();
  const month = String(formData.get("month") ?? "");
  const parsedMonth = monthKeySchema.safeParse(month);
  if (!parsedMonth.success) return;

  const parseMonth = (value: string) => {
    const [year, m] = value.split("-").map(Number);
    return new Date(Date.UTC(year, m - 1, 1));
  };

  const sourceDate = parseMonth(month);
  const sourceBudgets = await prisma.budget.findMany({
    where: { householdId: session.user.householdId, month: sourceDate },
  });
  if (sourceBudgets.length === 0) {
    notify(session, "budget.updated", "Não há limites no mês de referência para replicar.");
    return;
  }

  let createdCount = 0;
  for (let offset = 1; offset <= 5; offset += 1) {
    const targetDate = parseMonth(shiftMonth(month, -offset));
    const existing = await prisma.budget.findMany({
      where: { householdId: session.user.householdId, month: targetDate },
      select: { categoryId: true },
    });
    const existingIds = new Set(existing.map((budget) => budget.categoryId));
    const toCreate = sourceBudgets.filter(
      (budget) => !existingIds.has(budget.categoryId),
    );

    if (toCreate.length > 0) {
      await prisma.budget.createMany({
        data: toCreate.map((budget) => ({
          householdId: session.user.householdId,
          categoryId: budget.categoryId,
          month: targetDate,
          limitCents: budget.limitCents,
        })),
      });
      createdCount += toCreate.length;
    }
  }

  notify(
    session,
    "budget.updated",
    `${createdCount} limite(s) replicado(s) para os cinco meses anteriores.`,
  );
}
