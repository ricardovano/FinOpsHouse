"use server";

import { z } from "zod";
import { formError, type FormState } from "@/lib/action-state";
import { fail, hexColor, notify, ok } from "@/lib/action-helpers";
import { requireWriter } from "@/lib/auth";
import { prisma } from "@/lib/db";

const categorySchema = z.object({
  name: z.string().trim().min(2, "Dê um nome à categoria.").max(60),
  kind: z.enum(["EXPENSE", "INCOME", "TRANSFER"]),
  color: hexColor,
  icon: z.string().trim().max(40).optional(),
});

export async function createCategory(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireWriter();

  const parsed = categorySchema.safeParse({
    name: formData.get("name"),
    kind: formData.get("kind"),
    color: formData.get("color") ?? "#94a3b8",
    icon: formData.get("icon") || undefined,
  });

  if (!parsed.success) {
    return formError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const { name, kind, color, icon } = parsed.data;

  const exists = await prisma.category.findFirst({
    where: { householdId: session.user.householdId, name },
  });
  if (exists) return fail("Já existe uma categoria com esse nome.");

  await prisma.category.create({
    data: {
      householdId: session.user.householdId,
      name,
      kind,
      color,
      icon: icon || "circle",
    },
  });

  notify(session, "settings.updated", `Categoria "${name}" criada.`);
  return ok("Categoria criada.");
}

export async function toggleCategoryArchived(formData: FormData) {
  const session = await requireWriter();
  const id = String(formData.get("id") ?? "");

  const category = await prisma.category.findFirst({
    where: { id, householdId: session.user.householdId },
  });
  if (!category) return;

  await prisma.category.update({
    where: { id },
    data: { archived: !category.archived },
  });

  notify(session, "settings.updated", "Categoria atualizada.");
}

const ruleSchema = z.object({
  pattern: z.string().trim().min(2, "Informe o texto da regra.").max(120),
  categoryId: z.string().min(1, "Selecione a categoria."),
  matchType: z.enum(["CONTAINS", "STARTS_WITH", "REGEX"]),
  priority: z.coerce.number().int().min(1).max(999),
});

export async function createRule(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireWriter();

  const parsed = ruleSchema.safeParse({
    pattern: formData.get("pattern"),
    categoryId: formData.get("categoryId"),
    matchType: formData.get("matchType") ?? "CONTAINS",
    priority: formData.get("priority") ?? 100,
  });

  if (!parsed.success) {
    return formError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const { pattern, categoryId, matchType, priority } = parsed.data;

  const category = await prisma.category.findFirst({
    where: { id: categoryId, householdId: session.user.householdId },
  });
  if (!category) return fail("Categoria inválida.");

  if (matchType === "REGEX") {
    try {
      new RegExp(pattern);
    } catch {
      return fail("Expressão regular inválida.");
    }
  }

  await prisma.categorizationRule.create({
    data: {
      householdId: session.user.householdId,
      pattern,
      categoryId,
      matchType,
      priority,
    },
  });

  notify(session, "settings.updated", "Regra de categorização criada.");
  return ok("Regra criada.");
}

export async function deleteRule(formData: FormData) {
  const session = await requireWriter();
  const id = String(formData.get("id") ?? "");

  await prisma.categorizationRule.deleteMany({
    where: { id, householdId: session.user.householdId },
  });

  notify(session, "settings.updated", "Regra removida.");
}

export async function toggleRule(formData: FormData) {
  const session = await requireWriter();
  const id = String(formData.get("id") ?? "");

  const rule = await prisma.categorizationRule.findFirst({
    where: { id, householdId: session.user.householdId },
  });
  if (!rule) return;

  await prisma.categorizationRule.update({
    where: { id },
    data: { enabled: !rule.enabled },
  });

  notify(session, "settings.updated", "Regra atualizada.");
}
