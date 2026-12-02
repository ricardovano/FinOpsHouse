import { z } from "zod";
import { applyRules, normalizeText } from "@/lib/categorize";
import { prisma } from "@/lib/db";
import { publishHouseholdEvent } from "@/lib/events";
import { parseStatement } from "./registry";
import { IngestionError } from "./types";

export type PreviewRow = {
  index: number;
  postedAt: string;
  description: string;
  amountCents: number;
  externalId: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  duplicate: boolean;
  suggestedByRule: boolean;
};

export type ImportPreview = {
  adapterId: string;
  adapterName: string;
  source: "OFX" | "CSV" | "API" | "MCP";
  filename: string;
  accountId: string;
  accountName: string;
  currency: string;
  periodStart: string | null;
  periodEnd: string | null;
  warnings: string[];
  summary: {
    total: number;
    duplicates: number;
    newCount: number;
    incomeCents: number;
    expenseCents: number;
  };
  rows: PreviewRow[];
};

export async function buildImportPreview(params: {
  householdId: string;
  accountId: string;
  filename: string;
  content: string;
}): Promise<ImportPreview> {
  const account = await prisma.account.findFirst({
    where: { id: params.accountId, householdId: params.householdId },
  });

  if (!account) {
    throw new IngestionError("invalid", "Conta não encontrada nesta casa.");
  }

  const parsed = parseStatement({
    filename: params.filename,
    content: params.content,
    accountType: account.type,
  });

  const [categories, rules] = await Promise.all([
    prisma.category.findMany({ where: { householdId: params.householdId } }),
    prisma.categorizationRule.findMany({
      where: { householdId: params.householdId, enabled: true },
      orderBy: { priority: "asc" },
    }),
  ]);

  const categoryByName = new Map(
    categories.map((category) => [normalizeText(category.name), category]),
  );
  const categoryById = new Map(categories.map((category) => [category.id, category]));

  const existingIds = new Set<string>();
  const ids = parsed.transactions
    .map((transaction) => transaction.externalId)
    .filter(Boolean);

  for (let i = 0; i < ids.length; i += 400) {
    const chunk = ids.slice(i, i + 400);
    const existing = await prisma.transaction.findMany({
      where: { accountId: account.id, externalId: { in: chunk } },
      select: { externalId: true },
    });
    for (const row of existing) {
      if (row.externalId) existingIds.add(row.externalId);
    }
  }

  const seen = new Set<string>();
  let incomeCents = 0;
  let expenseCents = 0;

  const rows: PreviewRow[] = parsed.transactions.map((transaction, index) => {
    const hinted = transaction.categoryHint
      ? categoryByName.get(normalizeText(transaction.categoryHint))
      : undefined;

    const ruleCategoryId = applyRules(transaction.description, rules);
    const ruleCategory = ruleCategoryId
      ? categoryById.get(ruleCategoryId)
      : undefined;

    const category = hinted ?? ruleCategory ?? null;
    const duplicate = existingIds.has(transaction.externalId) || seen.has(transaction.externalId);
    seen.add(transaction.externalId);

    if (!duplicate) {
      if (transaction.amountCents >= 0) incomeCents += transaction.amountCents;
      else expenseCents += Math.abs(transaction.amountCents);
    }

    return {
      index,
      postedAt: transaction.postedAt.toISOString(),
      description: transaction.description,
      amountCents: transaction.amountCents,
      externalId: transaction.externalId,
      categoryId: category?.id ?? null,
      categoryName: category?.name ?? null,
      categoryColor: category?.color ?? null,
      duplicate,
      suggestedByRule: !hinted && !!ruleCategory,
    };
  });

  const duplicates = rows.filter((row) => row.duplicate).length;

  return {
    adapterId: parsed.adapterId,
    adapterName: parsed.adapterName,
    source: parsed.source as ImportPreview["source"],
    filename: params.filename,
    accountId: account.id,
    accountName: account.name,
    currency: account.currency,
    periodStart: parsed.periodStart?.toISOString() ?? null,
    periodEnd: parsed.periodEnd?.toISOString() ?? null,
    warnings: parsed.warnings.slice(0, 20),
    summary: {
      total: rows.length,
      duplicates,
      newCount: rows.length - duplicates,
      incomeCents,
      expenseCents,
    },
    rows,
  };
}

const commitSchema = z.object({
  accountId: z.string().min(1).max(60),
  filename: z.string().max(255).optional(),
  source: z.enum(["OFX", "CSV", "API", "MCP", "MANUAL"]).default("CSV"),
  rows: z
    .array(
      z.object({
        postedAt: z.string().min(8).max(40),
        amountCents: z.number().int().min(-1_000_000_000_00).max(1_000_000_000_00),
        description: z.string().trim().min(1).max(300),
        rawDescription: z.string().max(1000).optional(),
        externalId: z.string().min(1).max(200),
        categoryId: z.string().max(60).nullable().optional(),
      }),
    )
    .min(1)
    .max(5000),
});

export type CommitInput = z.input<typeof commitSchema>;

export type CommitResult = {
  batchId: string;
  imported: number;
  skipped: number;
  accountName: string;
};

export async function commitImport(params: {
  householdId: string;
  userId: string;
  input: unknown;
}): Promise<CommitResult> {
  const parsedInput = commitSchema.safeParse(params.input);
  if (!parsedInput.success) {
    throw new IngestionError(
      "invalid",
      "Dados de importação inválidos. Analise o arquivo novamente.",
    );
  }

  const { accountId, filename, rows, source } = parsedInput.data;

  const account = await prisma.account.findFirst({
    where: { id: accountId, householdId: params.householdId },
  });
  if (!account) {
    throw new IngestionError("invalid", "Conta não encontrada nesta casa.");
  }

  const [categories, rules, existing] = await Promise.all([
    prisma.category.findMany({
      where: { householdId: params.householdId },
      select: { id: true },
    }),
    prisma.categorizationRule.findMany({
      where: { householdId: params.householdId, enabled: true },
      orderBy: { priority: "asc" },
    }),
    prisma.transaction.findMany({
      where: {
        accountId,
        externalId: { in: rows.map((row) => row.externalId) },
      },
      select: { externalId: true },
    }),
  ]);

  const validCategoryIds = new Set(categories.map((category) => category.id));
  const existingIds = new Set(
    existing.map((row) => row.externalId).filter(Boolean) as string[],
  );

  const prepared: {
    accountId: string;
    categoryId: string | null;
    postedAt: Date;
    amountCents: number;
    description: string;
    rawDescription: string | null;
    externalId: string;
    createdById: string;
    status: "POSTED";
  }[] = [];
  let skipped = 0;

  for (const row of rows) {
    const postedAt = new Date(row.postedAt);
    if (
      Number.isNaN(postedAt.getTime()) ||
      postedAt.getUTCFullYear() < 2000 ||
      postedAt.getUTCFullYear() > 2100
    ) {
      skipped += 1;
      continue;
    }

    if (existingIds.has(row.externalId)) {
      skipped += 1;
      continue;
    }

    let categoryId =
      row.categoryId && validCategoryIds.has(row.categoryId)
        ? row.categoryId
        : null;

    if (!categoryId) {
      categoryId = applyRules(row.description, rules);
    }

    existingIds.add(row.externalId);

    prepared.push({
      accountId,
      categoryId,
      postedAt: new Date(
        Date.UTC(
          postedAt.getUTCFullYear(),
          postedAt.getUTCMonth(),
          postedAt.getUTCDate(),
        ),
      ),
      amountCents: row.amountCents,
      description: row.description,
      rawDescription: row.rawDescription?.slice(0, 1000) ?? null,
      externalId: row.externalId,
      createdById: params.userId,
      status: "POSTED" as const,
    });
  }

  const result = await prisma.$transaction(async (tx) => {
    const batch = await tx.importBatch.create({
      data: {
        householdId: params.householdId,
        accountId,
        source,
        filename: filename ?? null,
        importedById: params.userId,
        rowsTotal: rows.length,
        rowsImported: prepared.length,
        rowsSkipped: skipped,
        periodStart: prepared.length
          ? new Date(Math.min(...prepared.map((row) => row.postedAt.getTime())))
          : null,
        periodEnd: prepared.length
          ? new Date(Math.max(...prepared.map((row) => row.postedAt.getTime())))
          : null,
      },
    });

    if (prepared.length > 0) {
      await tx.transaction.createMany({
        data: prepared.map((row) => ({ ...row, importBatchId: batch.id })),
      });

      await tx.account.update({
        where: { id: accountId },
        data: { lastImportAt: new Date() },
      });
    }

    return batch;
  });

  publishHouseholdEvent(params.householdId, {
    type: "import.completed",
    message: `${result.rowsImported} transações importadas em ${account.name}`,
  });

  return {
    batchId: result.id,
    imported: result.rowsImported,
    skipped,
    accountName: account.name,
  };
}
