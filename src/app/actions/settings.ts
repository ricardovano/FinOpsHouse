"use server";

import { z } from "zod";
import { formError, type FormState } from "@/lib/action-state";
import { fail, hexColor, notify, ok } from "@/lib/action-helpers";
import {
  createSession,
  hashPassword,
  requireAdmin,
  requireUser,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/db";

const householdSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da casa.").max(80),
  currency: z.string().trim().length(3, "Use o código de 3 letras (ex.: BRL)."),
});

export async function updateHousehold(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireAdmin();

  const parsed = householdSchema.safeParse({
    name: formData.get("name"),
    currency: (formData.get("currency") ?? "BRL").toString().toUpperCase(),
  });

  if (!parsed.success) {
    return formError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  await prisma.household.update({
    where: { id: session.user.householdId },
    data: parsed.data,
  });

  notify(session, "settings.updated", "Dados da casa atualizados.");
  return ok("Casa atualizada.");
}

const memberSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome.").max(80),
  email: z.string().trim().toLowerCase().email("E-mail inválido."),
  password: z.string().min(8, "A senha precisa de ao menos 8 caracteres.").max(100),
  role: z.enum(["ADMIN", "MEMBER", "VIEWER"]),
  color: hexColor,
});

export async function createMember(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireAdmin();

  const parsed = memberSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    role: formData.get("role") ?? "MEMBER",
    color: formData.get("color") ?? "#6366f1",
  });

  if (!parsed.success) {
    return formError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const { name, email, password, role, color } = parsed.data;

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return fail("Já existe um membro com esse e-mail.");

  await prisma.user.create({
    data: {
      householdId: session.user.householdId,
      name,
      email,
      passwordHash: await hashPassword(password),
      role,
      color,
    },
  });

  notify(session, "settings.updated", `Membro "${name}" adicionado.`);
  return ok("Membro adicionado.");
}

async function hasAnotherAdmin(householdId: string, exceptUserId: string) {
  const count = await prisma.user.count({
    where: {
      householdId,
      role: "ADMIN",
      NOT: { id: exceptUserId },
    },
  });
  return count > 0;
}

export async function updateMemberRole(formData: FormData) {
  const session = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const role = String(formData.get("role") ?? "");

  const parsedRole = z.enum(["ADMIN", "MEMBER", "VIEWER"]).safeParse(role);
  if (!parsedRole.success) return;

  const member = await prisma.user.findFirst({
    where: { id, householdId: session.user.householdId },
  });
  if (!member) return;

  if (
    member.role === "ADMIN" &&
    parsedRole.data !== "ADMIN" &&
    !(await hasAnotherAdmin(session.user.householdId, member.id))
  ) {
    return;
  }

  await prisma.user.update({
    where: { id },
    data: { role: parsedRole.data },
  });

  notify(session, "settings.updated", "Permissão atualizada.");
}

export async function removeMember(formData: FormData) {
  const session = await requireAdmin();
  const id = String(formData.get("id") ?? "");

  if (id === session.user.id) return;

  const member = await prisma.user.findFirst({
    where: { id, householdId: session.user.householdId },
  });
  if (!member) return;

  if (
    member.role === "ADMIN" &&
    !(await hasAnotherAdmin(session.user.householdId, member.id))
  ) {
    return;
  }

  await prisma.user.delete({ where: { id } });
  notify(session, "settings.updated", "Membro removido.");
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Informe a senha atual."),
    newPassword: z
      .string()
      .min(8, "A nova senha precisa de ao menos 8 caracteres.")
      .max(100),
    confirmPassword: z.string(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "As senhas não coincidem.",
    path: ["confirmPassword"],
  });

export async function changePassword(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireUser();

  const parsed = passwordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return formError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const valid = await verifyPassword(
    parsed.data.currentPassword,
    session.user.passwordHash,
  );
  if (!valid) return fail("Senha atual incorreta.");

  await prisma.user.update({
    where: { id: session.user.id },
    data: { passwordHash: await hashPassword(parsed.data.newPassword) },
  });

  await prisma.session.deleteMany({ where: { userId: session.user.id } });
  await createSession(session.user.id);
  notify(session, "settings.updated", "Senha alterada.");
  return ok("Senha alterada com sucesso.");
}
