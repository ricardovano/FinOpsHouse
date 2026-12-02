"use server";

import { requireWriter } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notify } from "@/lib/action-helpers";

/**
 * Remove o vínculo com o provedor. As contas locais e as transações já
 * importadas são mantidas — desconectar não apaga histórico financeiro.
 */
export async function disconnectPluggyConnection(formData: FormData) {
  const session = await requireWriter();
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const connection = await prisma.bankConnection.findFirst({
    where: { id, householdId: session.user.householdId },
    select: { id: true, accountId: true },
  });
  if (!connection) return;

  await prisma.$transaction([
    prisma.bankConnection.delete({ where: { id: connection.id } }),
    // Volta a usar o saldo calculado a partir das transações importadas.
    prisma.account.update({
      where: { id: connection.accountId },
      data: { externalBalanceCents: null, externalBalanceAt: null },
    }),
  ]);

  notify(
    session,
    "account.updated",
    "Conexão removida. As transações importadas foram mantidas.",
  );
}
