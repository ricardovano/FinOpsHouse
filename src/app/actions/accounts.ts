"use server";

import { z } from "zod";
import { requireWriter } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formError, type FormState } from "@/lib/action-state";
import {
  centsField,
  ensureAccount,
  fail,
  hexColor,
  notify,
  ok,
} from "@/lib/action-helpers";

const ACCOUNT_TYPES = [
  "CHECKING",
  "SAVINGS",
  "CREDIT_CARD",
  "INVESTMENT",
  "CASH",
] as const;

const accountSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome à conta.").max(80),
  institution: z.string().trim().max(80).optional(),
  type: z.enum(ACCOUNT_TYPES),
  openingBalance: centsField,
  color: hexColor,
});

export async function createAccount(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireWriter();

  const parsed = accountSchema.safeParse({
    name: formData.get("name"),
    institution: formData.get("institution") || undefined,
    type: formData.get("type"),
    openingBalance: formData.get("openingBalance") ?? "0",
    color: formData.get("color") ?? "#38bdf8",
  });

  if (!parsed.success) {
    return formError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const { name, institution, type, openingBalance, color } = parsed.data;

  await prisma.account.create({
    data: {
      householdId: session.user.householdId,
      name,
      institution: institution || null,
      type,
      openingBalanceCents: openingBalance,
      color,
    },
  });

  notify(session, "account.updated", `Conta "${name}" criada.`);
  return ok("Conta criada com sucesso.");
}

export async function updateAccount(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireWriter();
  const id = String(formData.get("id") ?? "");
  if (!(await ensureAccount(session, id))) return fail("Conta não encontrada.");

  const parsed = accountSchema.safeParse({
    name: formData.get("name"),
    institution: formData.get("institution") || undefined,
    type: formData.get("type"),
    openingBalance: formData.get("openingBalance") ?? "0",
    color: formData.get("color") ?? "#38bdf8",
  });

  if (!parsed.success) {
    return formError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const { name, institution, type, openingBalance, color } = parsed.data;

  await prisma.account.update({
    where: { id },
    data: {
      name,
      institution: institution || null,
      type,
      openingBalanceCents: openingBalance,
      color,
    },
  });

  notify(session, "account.updated", `Conta "${name}" atualizada.`);
  return ok("Conta atualizada.");
}

export async function toggleAccountArchived(formData: FormData) {
  const session = await requireWriter();
  const id = String(formData.get("id") ?? "");

  if (!(await ensureAccount(session, id))) return;

  const account = await prisma.account.findUnique({ where: { id } });
  if (!account) return;

  await prisma.account.update({
    where: { id },
    data: { archived: !account.archived },
  });

  notify(
    session,
    "account.updated",
    account.archived ? "Conta reativada." : "Conta arquivada.",
  );
}
