import "server-only";

import type { AccountType, TransactionStatus } from "@/generated/prisma/enums";
import { applyRules, normalizeText } from "@/lib/categorize";
import { prisma } from "@/lib/db";
import { publishHouseholdEvent } from "@/lib/events";
import { IngestionError } from "@/lib/ingestion/types";
import { revalidateFinance } from "@/lib/revalidate";
import {
  getPluggyItem,
  isPluggyConfigured,
  listPluggyAccounts,
  listPluggyItems,
  listPluggyTransactions,
  PluggyError,
  type PluggyTransaction,
} from "./client";
import {
  mapPluggyAccountType,
  mapPluggyBalanceCents,
  mapPluggyTransaction,
  type MappedTransaction,
} from "./map";

const DAY_MS = 86_400_000;
/** A Pluggy entrega até 12 meses de histórico na primeira carga. */
const INITIAL_DAYS = 365;
/** Releitura por data para pegar PENDING -> POSTED e ajustes de valor. */
const REFRESH_DAYS = 45;
/** Transações que chegam atrasadas, mas com data antiga (ex.: fatura fechada). */
const CREATED_OVERLAP_DAYS = 7;

const ACCOUNT_COLORS: Record<AccountType, string> = {
  CHECKING: "#38bdf8",
  SAVINGS: "#34d399",
  INVESTMENT: "#a78bfa",
  CREDIT_CARD: "#fb7185",
  CASH: "#fbbf24",
};

export type PluggySyncResult = {
  connectionId: string;
  accountName: string;
  fetched: number;
  created: number;
  updated: number;
  skipped: number;
  status: "ok" | "error";
  error?: string;
};

export type PluggySyncSummary = {
  results: PluggySyncResult[];
  totals: {
    connections: number;
    fetched: number;
    created: number;
    updated: number;
    skipped: number;
    errors: number;
  };
};

export type PluggyLinkResult = {
  itemId: string;
  institution: string;
  accounts: { accountId: string; connectionId: string; name: string }[];
  sync: PluggySyncResult[];
};

export type AvailablePluggyItem = {
  id: string;
  institution: string;
  status: string;
  executionStatus: string;
  error: string | null;
  lastUpdatedAt: string | null;
};

function describeError(cause: unknown) {
  if (cause instanceof PluggyError) return cause.message;
  if (cause instanceof IngestionError) return cause.message;
  if (cause instanceof Error) return cause.message;
  return "Falha ao sincronizar com a Pluggy.";
}

function normalizeItemId(raw: string) {
  const itemId = raw.trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(itemId)) {
    throw new IngestionError(
      "invalid",
      "Informe o itemId no formato UUID que aparece na conexão do Dashboard da Pluggy.",
    );
  }
  return itemId;
}

function daysAgo(days: number) {
  return new Date(Date.now() - days * DAY_MS);
}

type PlannedCreate = {
  accountId: string;
  categoryId: string | null;
  postedAt: Date;
  amountCents: number;
  description: string;
  rawDescription: string | null;
  externalId: string;
  createdById: string;
  status: TransactionStatus;
};

type PlannedUpdate = {
  id: string;
  data: {
    postedAt: Date;
    amountCents: number;
    description: string;
    rawDescription: string | null;
    status: TransactionStatus;
    categoryId?: string | null;
  };
};

export async function listAvailablePluggyItems(params: {
  householdId: string;
}): Promise<AvailablePluggyItem[]> {
  if (!isPluggyConfigured()) {
    throw new IngestionError(
      "invalid",
      "Configure PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET no .env antes de buscar conexões.",
    );
  }

  const [items, linked] = await Promise.all([
    listPluggyItems(),
    prisma.bankConnection.findMany({
      where: { householdId: params.householdId, provider: "PLUGGY" },
      select: { providerItemId: true },
    }),
  ]);

  const linkedIds = new Set(linked.map((connection) => connection.providerItemId));

  return items
    .filter((item) => !linkedIds.has(item.id))
    .map((item) => ({
      id: item.id,
      institution: item.connector?.name?.trim() || "Pluggy",
      status: item.status,
      executionStatus: item.executionStatus,
      error: item.error?.message ?? null,
      lastUpdatedAt: item.lastUpdatedAt ?? null,
    }));
}

/**
 * Vincula um item do conector MeuPluggy. O vínculo/consentimento acontece no
 * Meu Pluggy + Dashboard; aqui só persistimos o itemId e criamos as contas
 * locais correspondentes.
 */
export async function linkPluggyItem(params: {
  householdId: string;
  userId: string;
  itemId: string;
}): Promise<PluggyLinkResult> {
  if (!isPluggyConfigured()) {
    throw new IngestionError(
      "invalid",
      "Configure PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET no .env antes de conectar.",
    );
  }

  const itemId = normalizeItemId(params.itemId);

  const alreadyLinked = await prisma.bankConnection.findFirst({
    where: {
      householdId: params.householdId,
      provider: "PLUGGY",
      providerItemId: itemId,
    },
    select: { id: true },
  });
  if (alreadyLinked) {
    throw new IngestionError(
      "invalid",
      "Este item já está conectado nesta casa. Use Sincronizar para atualizar.",
    );
  }

  const item = await getPluggyItem(itemId);
  if (item.executionStatus === "ERROR" || item.status === "LOGIN_ERROR") {
    throw new IngestionError(
      "invalid",
      item.error?.message ??
        "O item está com erro na Pluggy. Reconecte o banco no Meu Pluggy e tente de novo.",
    );
  }

  const providerAccounts = (await listPluggyAccounts(itemId)).filter(
    (account) =>
      (account.type === "BANK" || account.type === "CREDIT") &&
      Number.isFinite(Number(account.balance)),
  );

  if (providerAccounts.length === 0) {
    throw new IngestionError(
      "empty",
      "O item não tem contas bancárias ou cartões disponíveis. Verifique a autorização no Meu Pluggy.",
    );
  }

  const created: PluggyLinkResult["accounts"] = [];

  for (const providerAccount of providerAccounts) {
    const type = mapPluggyAccountType(providerAccount);
    const name = (
      providerAccount.name?.trim() ||
      providerAccount.marketingName?.trim() ||
      "Conta Pluggy"
    ).slice(0, 80);

    const result = await prisma.$transaction(async (tx) => {
      const account = await tx.account.create({
        data: {
          householdId: params.householdId,
          name,
          institution: item.connector.name?.slice(0, 80) || "Pluggy",
          type,
          currency: providerAccount.currencyCode || "BRL",
          color: ACCOUNT_COLORS[type],
          externalBalanceCents: mapPluggyBalanceCents(providerAccount),
          externalBalanceAt: new Date(),
        },
      });

      const connection = await tx.bankConnection.create({
        data: {
          householdId: params.householdId,
          accountId: account.id,
          provider: "PLUGGY",
          providerItemId: itemId,
          providerAccountId: providerAccount.id,
          institutionName: item.connector.name?.slice(0, 80) ?? null,
        },
      });

      return {
        accountId: account.id,
        connectionId: connection.id,
        name,
      };
    });

    created.push(result);
  }

  const sync: PluggySyncResult[] = [];
  for (const entry of created) {
    try {
      sync.push(
        await syncPluggyConnection({
          householdId: params.householdId,
          userId: params.userId,
          connectionId: entry.connectionId,
          initial: true,
        }),
      );
    } catch (cause) {
      sync.push({
        connectionId: entry.connectionId,
        accountName: entry.name,
        fetched: 0,
        created: 0,
        updated: 0,
        skipped: 0,
        status: "error",
        error: describeError(cause),
      });
    }
  }

  publishHouseholdEvent(params.householdId, {
    type: "import.completed",
    message: `${created.length} conta(s) conectada(s) via Meu Pluggy.`,
  });
  revalidateFinance();

  return {
    itemId,
    institution: item.connector.name ?? "Pluggy",
    accounts: created,
    sync,
  };
}

async function loadExisting(accountId: string, externalIds: string[]) {
  const rows: {
    id: string;
    externalId: string | null;
    postedAt: Date;
    amountCents: number;
    description: string;
    rawDescription: string | null;
    status: TransactionStatus;
    categoryId: string | null;
  }[] = [];

  for (let index = 0; index < externalIds.length; index += 400) {
    const chunk = externalIds.slice(index, index + 400);
    const found = await prisma.transaction.findMany({
      where: { accountId, externalId: { in: chunk } },
      select: {
        id: true,
        externalId: true,
        postedAt: true,
        amountCents: true,
        description: true,
        rawDescription: true,
        status: true,
        categoryId: true,
      },
    });
    rows.push(...found);
  }

  return new Map(
    rows.flatMap((row) =>
      row.externalId ? ([[row.externalId, row]] as const) : [],
    ),
  );
}

export async function syncPluggyConnection(params: {
  householdId: string;
  userId: string;
  connectionId: string;
  initial?: boolean;
}): Promise<PluggySyncResult> {
  if (!isPluggyConfigured()) {
    throw new IngestionError(
      "invalid",
      "Configure PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET no .env.",
    );
  }

  const connection = await prisma.bankConnection.findFirst({
    where: { id: params.connectionId, householdId: params.householdId },
    include: { account: true },
  });

  if (!connection) {
    throw new IngestionError("invalid", "Conexão não encontrada nesta casa.");
  }

  const accountType = connection.account.type;

  try {
    const providerAccounts = await listPluggyAccounts(
      connection.providerItemId,
    );
    const providerAccount = providerAccounts.find(
      (account) => account.id === connection.providerAccountId,
    );

    if (!providerAccount) {
      throw new IngestionError(
        "invalid",
        "A conta não existe mais neste item da Pluggy. Reconecte o banco no Meu Pluggy.",
      );
    }

    const now = new Date();
    let transactions: PluggyTransaction[];

    if (params.initial || !connection.lastSyncAt) {
      transactions = await listPluggyTransactions({
        accountId: connection.providerAccountId,
        dateFrom: daysAgo(INITIAL_DAYS),
        dateTo: now,
      });
    } else {
      const [lateArrivals, recent] = await Promise.all([
        listPluggyTransactions({
          accountId: connection.providerAccountId,
          createdAtFrom: daysAgo(CREATED_OVERLAP_DAYS),
        }),
        listPluggyTransactions({
          accountId: connection.providerAccountId,
          dateFrom: daysAgo(REFRESH_DAYS),
          dateTo: now,
        }),
      ]);

      const byId = new Map<string, PluggyTransaction>();
      for (const transaction of [...lateArrivals, ...recent]) {
        byId.set(transaction.id, transaction);
      }
      transactions = [...byId.values()];
    }

    const mapped: MappedTransaction[] = [];
    let ignored = 0;

    for (const transaction of transactions) {
      const row = mapPluggyTransaction(transaction, accountType);
      if (!row) {
        ignored += 1;
        continue;
      }
      // No cartão, compras da fatura aberta chegam como PENDING e são úteis.
      // Em conta corrente, PENDING costuma ser agendamento futuro: fica fora.
      if (row.status === "PENDING" && accountType !== "CREDIT_CARD") {
        ignored += 1;
        continue;
      }
      mapped.push(row);
    }

    const [categories, rules, existing] = await Promise.all([
      prisma.category.findMany({
        where: { householdId: params.householdId },
        select: { id: true, name: true },
      }),
      prisma.categorizationRule.findMany({
        where: { householdId: params.householdId, enabled: true },
        orderBy: { priority: "asc" },
      }),
      loadExisting(
        connection.accountId,
        mapped.map((row) => row.externalId),
      ),
    ]);

    const categoryByName = new Map(
      categories.map((category) => [normalizeText(category.name), category.id]),
    );

    const resolveCategory = (
      row: MappedTransaction,
      currentId: string | null,
    ) => {
      if (currentId) return currentId;
      const hinted = row.categoryHint
        ? categoryByName.get(normalizeText(row.categoryHint))
        : undefined;
      return hinted ?? applyRules(row.description, rules);
    };

    const toCreate: PlannedCreate[] = [];
    const toUpdate: PlannedUpdate[] = [];
    let skipped = ignored;

    for (const row of mapped) {
      const current = existing.get(row.externalId);

      if (!current) {
        toCreate.push({
          accountId: connection.accountId,
          categoryId: resolveCategory(row, null),
          postedAt: row.postedAt,
          amountCents: row.amountCents,
          description: row.description,
          rawDescription: row.rawDescription ?? null,
          externalId: row.externalId,
          createdById: params.userId,
          status: row.status,
        });
        continue;
      }

      // A categoria escolhida manualmente no portal é uma decisão local e
      // nunca é substituída pelo provedor. Se ainda estiver vazia, porém,
      // podemos preencher com a categoria do banco ou com uma regra local.
      const nextCategoryId = resolveCategory(row, current.categoryId);
      const categoryChanged =
        !current.categoryId && Boolean(nextCategoryId);
      const changed =
        current.amountCents !== row.amountCents ||
        current.description !== row.description ||
        current.status !== row.status ||
        current.postedAt.getTime() !== row.postedAt.getTime() ||
        (current.rawDescription ?? null) !== (row.rawDescription ?? null) ||
        categoryChanged;

      if (!changed) {
        skipped += 1;
        continue;
      }

      toUpdate.push({
        id: current.id,
        data: {
          postedAt: row.postedAt,
          amountCents: row.amountCents,
          description: row.description,
          rawDescription: row.rawDescription ?? null,
          status: row.status,
          categoryId: nextCategoryId,
        },
      });
    }

    const imported = toCreate.length + toUpdate.length;
    const providerBalanceCents = mapPluggyBalanceCents(providerAccount);

    await prisma.$transaction(async (tx) => {
      if (mapped.length > 0) {
        const batch = await tx.importBatch.create({
          data: {
            householdId: params.householdId,
            accountId: connection.accountId,
            source: "API",
            filename: `Pluggy · ${connection.account.name}`.slice(0, 255),
            importedById: params.userId,
            rowsTotal: mapped.length,
            rowsImported: imported,
            rowsSkipped: skipped,
            periodStart: mapped.length
              ? new Date(
                  mapped.reduce(
                    (min, row) => Math.min(min, row.postedAt.getTime()),
                    Number.POSITIVE_INFINITY,
                  ),
                )
              : null,
            periodEnd: mapped.length
              ? new Date(
                  mapped.reduce(
                    (max, row) => Math.max(max, row.postedAt.getTime()),
                    Number.NEGATIVE_INFINITY,
                  ),
                )
              : null,
          },
        });

        if (toCreate.length > 0) {
          // SQLite tem limite de parâmetros por statement; fatias de 400 evitam
          // "too many SQL variables" em extratos longos.
          for (let index = 0; index < toCreate.length; index += 400) {
            await tx.transaction.createMany({
              data: toCreate
                .slice(index, index + 400)
                .map((row) => ({ ...row, importBatchId: batch.id })),
            });
          }
        }

        for (const update of toUpdate) {
          await tx.transaction.update({
            where: { id: update.id },
            data: update.data,
          });
        }
      }

      await tx.account.update({
        where: { id: connection.accountId },
        data: {
          externalBalanceCents: providerBalanceCents,
          externalBalanceAt: now,
          ...(imported > 0 ? { lastImportAt: now } : {}),
        },
      });

      await tx.bankConnection.update({
        where: { id: connection.id },
        data: {
          status: "ACTIVE",
          lastSyncAt: now,
          lastSyncError: null,
        },
      });
    });

    return {
      connectionId: connection.id,
      accountName: connection.account.name,
      fetched: mapped.length,
      created: toCreate.length,
      updated: toUpdate.length,
      skipped,
      status: "ok",
    };
  } catch (cause) {
    const message = describeError(cause).slice(0, 500);
    await prisma.bankConnection
      .update({
        where: { id: connection.id },
        data: { status: "ERROR", lastSyncError: message },
      })
      .catch(() => undefined);
    throw cause;
  }
}

export async function syncAllPluggyConnections(params: {
  householdId: string;
  userId: string;
}): Promise<PluggySyncSummary> {
  const connections = await prisma.bankConnection.findMany({
    where: { householdId: params.householdId },
    orderBy: { createdAt: "asc" },
    select: { id: true, account: { select: { name: true } } },
  });

  const results: PluggySyncResult[] = [];

  for (const connection of connections) {
    try {
      results.push(
        await syncPluggyConnection({
          householdId: params.householdId,
          userId: params.userId,
          connectionId: connection.id,
        }),
      );
    } catch (cause) {
      results.push({
        connectionId: connection.id,
        accountName: connection.account.name,
        fetched: 0,
        created: 0,
        updated: 0,
        skipped: 0,
        status: "error",
        error: describeError(cause),
      });
    }
  }

  const totals = summarizeSyncResults(results);

  if (totals.created + totals.updated > 0) {
    publishHouseholdEvent(params.householdId, {
      type: "import.completed",
      message: `${totals.created} nova(s) e ${totals.updated} atualizada(s) via Meu Pluggy.`,
    });
  }
  revalidateFinance();

  return { results, totals };
}

export function summarizeSyncResults(
  results: PluggySyncResult[],
): PluggySyncSummary["totals"] {
  return results.reduce(
    (acc, result) => ({
      connections: acc.connections + 1,
      fetched: acc.fetched + result.fetched,
      created: acc.created + result.created,
      updated: acc.updated + result.updated,
      skipped: acc.skipped + result.skipped,
      errors: acc.errors + (result.status === "error" ? 1 : 0),
    }),
    {
      connections: 0,
      fetched: 0,
      created: 0,
      updated: 0,
      skipped: 0,
      errors: 0,
    },
  );
}
