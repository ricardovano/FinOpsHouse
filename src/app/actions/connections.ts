"use server";

import { requireWriter } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notify } from "@/lib/action-helpers";

/**
 * Removes the link with the provider. Local accounts and already-imported
 * transactions are kept — disconnecting never erases financial history.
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
    // Switch back to the balance calculated from imported transactions.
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
