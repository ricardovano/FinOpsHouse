"use server";

import { z } from "zod";
import { formError, type FormState } from "@/lib/action-state";
import {
  centsField,
  dateKeySchema,
  ensureAccount,
  ensureCategory,
  fail,
  notify,
  ok,
  parseDateKeyUtc,
} from "@/lib/action-helpers";
import { requireWriter } from "@/lib/auth";
import { prisma } from "@/lib/db";

const transactionSchema = z.object({
  accountId: z.string().min(1, "Selecione a conta."),
  description: z.string().trim().min(2, "Descreva a transação.").max(200),
  amount: centsField,
  direction: z.enum(["expense", "income"]).default("expense"),
  date: dateKeySchema,
  categoryId: z.string().optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function createTransaction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireWriter();

  const parsed = transactionSchema.safeParse({
    accountId: formData.get("accountId"),
    description: formData.get("description"),
    amount: formData.get("amount"),
    direction: formData.get("direction") ?? "expense",
    date: formData.get("date"),
    categoryId: formData.get("categoryId") || undefined,
    notes: formData.get("notes") || undefined,
  });

  if (!parsed.success) {
    return formError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const { accountId, description, direction, date, categoryId, notes } =
    parsed.data;
  const amount =
    direction === "expense"
      ? -Math.abs(parsed.data.amount)
      : Math.abs(parsed.data.amount);

  if (!(await ensureAccount(session, accountId))) {
    return fail("Conta inválida.");
  }
  if (amount === 0) return fail("O valor não pode ser zero.");
  if (categoryId && !(await ensureCategory(session, categoryId))) {
    return fail("Categoria inválida.");
  }

  const postedAt = parseDateKeyUtc(date);
  if (!postedAt) return fail("Data inválida.");

  await prisma.transaction.create({
    data: {
      accountId,
      categoryId: categoryId || null,
      description,
      amountCents: amount,
      postedAt,
      notes: notes || null,
      createdById: session.user.id,
    },
  });

  notify(session, "transaction.created", "Nova transação lançada.");
  return ok("Transação criada.");
}

export async function updateTransactionCategory(formData: FormData) {
  const session = await requireWriter();
  const id = String(formData.get("id") ?? "");
  const categoryId = String(formData.get("categoryId") ?? "");

  const transaction = await prisma.transaction.findFirst({
    where: { id, account: { householdId: session.user.householdId } },
  });
  if (!transaction) return;

  if (categoryId && !(await ensureCategory(session, categoryId))) return;

  await prisma.transaction.update({
    where: { id },
    data: { categoryId: categoryId || null },
  });

  notify(session, "transaction.updated", "Categoria atualizada.");
}

export async function updateTransactionNotes(formData: FormData) {
  const session = await requireWriter();
  const id = String(formData.get("id") ?? "");
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 500);

  const transaction = await prisma.transaction.findFirst({
    where: { id, account: { householdId: session.user.householdId } },
  });
  if (!transaction) return;

  await prisma.transaction.update({
    where: { id },
    data: { notes: notes || null },
  });

  notify(session, "transaction.updated", "Anotação salva.");
}

export async function deleteTransaction(formData: FormData) {
  const session = await requireWriter();
  const id = String(formData.get("id") ?? "");

  const transaction = await prisma.transaction.findFirst({
    where: { id, account: { householdId: session.user.householdId } },
  });
  if (!transaction) return;

  await prisma.transaction.delete({ where: { id } });
  notify(session, "transaction.deleted", "Transação excluída.");
}
