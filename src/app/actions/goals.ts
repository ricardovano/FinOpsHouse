"use server";

import { z } from "zod";
import { formError, type FormState } from "@/lib/action-state";
import {
  centsField,
  dateKeySchema,
  ensureAccount,
  fail,
  hexColor,
  notify,
  ok,
  parseDateKeyUtc,
} from "@/lib/action-helpers";
import { requireWriter } from "@/lib/auth";
import { prisma } from "@/lib/db";

const goalSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome à reserva.").max(80),
  target: centsField,
  targetDate: z.string().optional(),
  color: hexColor,
  icon: z.string().trim().max(40).optional(),
  accountId: z.string().optional(),
});

export async function createGoal(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireWriter();

  const parsed = goalSchema.safeParse({
    name: formData.get("name"),
    target: formData.get("target"),
    targetDate: formData.get("targetDate") || undefined,
    color: formData.get("color") ?? "#34d399",
    icon: formData.get("icon") || undefined,
    accountId: formData.get("accountId") || undefined,
  });

  if (!parsed.success) {
    return formError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const { name, target, targetDate, color, icon, accountId } = parsed.data;

  if (target <= 0) return fail("O objetivo deve ser maior que zero.");
  if (accountId && !(await ensureAccount(session, accountId))) {
    return fail("Conta inválida.");
  }

  const parsedTargetDate = targetDate ? parseDateKeyUtc(targetDate) : null;
  if (targetDate && !parsedTargetDate) return fail("Data alvo inválida.");

  await prisma.goal.create({
    data: {
      householdId: session.user.householdId,
      name,
      targetCents: target,
      targetDate: parsedTargetDate,
      color,
      icon: icon || "piggy-bank",
      accountId: accountId || null,
    },
  });

  notify(session, "goal.updated", `Reserva "${name}" criada.`);
  return ok("Reserva criada.");
}

const contributionSchema = z.object({
  goalId: z.string().min(1),
  amount: centsField,
  date: dateKeySchema,
  note: z.string().trim().max(200).optional(),
});

export async function contributeToGoal(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireWriter();

  const parsed = contributionSchema.safeParse({
    goalId: formData.get("goalId"),
    amount: formData.get("amount"),
    date: formData.get("date"),
    note: formData.get("note") || undefined,
  });

  if (!parsed.success) {
    return formError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const { goalId, amount, date, note } = parsed.data;

  const goal = await prisma.goal.findFirst({
    where: { id: goalId, householdId: session.user.householdId },
  });
  if (!goal) return fail("Reserva não encontrada.");
  if (amount <= 0) return fail("O aporte deve ser maior que zero.");

  const contributionDate = parseDateKeyUtc(date);
  if (!contributionDate) return fail("Data inválida.");

  await prisma.goalContribution.create({
    data: { goalId, amountCents: amount, date: contributionDate, note: note || null },
  });

  notify(session, "goal.updated", `Aporte em "${goal.name}".`);
  return ok("Aporte registrado.");
}

export async function deleteContribution(formData: FormData) {
  const session = await requireWriter();
  const id = String(formData.get("id") ?? "");

  const contribution = await prisma.goalContribution.findFirst({
    where: { id, goal: { householdId: session.user.householdId } },
  });
  if (!contribution) return;

  await prisma.goalContribution.delete({ where: { id } });
  notify(session, "goal.updated", "Aporte removido.");
}

export async function archiveGoal(formData: FormData) {
  const session = await requireWriter();
  const id = String(formData.get("id") ?? "");

  const goal = await prisma.goal.findFirst({
    where: { id, householdId: session.user.householdId },
  });
  if (!goal) return;

  await prisma.goal.update({
    where: { id },
    data: { archived: !goal.archived },
  });

  notify(session, "goal.updated", "Reserva atualizada.");
}
