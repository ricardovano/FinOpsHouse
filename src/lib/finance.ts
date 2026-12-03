import type { Prisma } from "@/generated/prisma/client";
import type { AccountType, CategoryKind } from "@/generated/prisma/enums";
import { prisma } from "./db";
import {
  daysInMonth,
  monthKeyOf,
  monthLabel,
  monthLabelShort,
  monthRange,
  shiftMonth,
} from "./dates";

export type Totals = {
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  transfersCents: number;
  savingsRate: number;
  count: number;
};

export function summarize(
  transactions: {
    amountCents: number;
    category: { kind: CategoryKind } | null;
  }[],
): Totals {
  let incomeCents = 0;
  let expenseCents = 0;
  let transfersCents = 0;
  let count = 0;

  for (const tx of transactions) {
    if (tx.category?.kind === "TRANSFER") {
      transfersCents += Math.abs(tx.amountCents);
      continue;
    }
    count += 1;
    if (tx.amountCents >= 0) incomeCents += tx.amountCents;
    else expenseCents += Math.abs(tx.amountCents);
  }

  const netCents = incomeCents - expenseCents;
  return {
    incomeCents,
    expenseCents,
    netCents,
    transfersCents,
    savingsRate: incomeCents > 0 ? netCents / incomeCents : 0,
    count,
  };
}

const ACCOUNT_ORDER: Record<AccountType, number> = {
  CHECKING: 0,
  SAVINGS: 1,
  INVESTMENT: 2,
  CREDIT_CARD: 3,
  CASH: 4,
};

export async function getDashboardData(householdId: string, month: string) {
  const { start, end } = monthRange(month);
  const previousMonth = shiftMonth(month, -1);
  const previousRange = monthRange(previousMonth);
  const trendMonths = Array.from({ length: 6 }, (_, i) =>
    shiftMonth(month, i - 5),
  );
  const trendRange = monthRange(trendMonths[0]);

  const [
    accounts,
    categories,
    budgets,
    goals,
    monthTransactions,
    budgetTransactions,
    previousTransactions,
    recent,
    balanceRows,
    trendTransactions,
    pluggyLoans,
  ] = await Promise.all([
    prisma.account.findMany({
      where: { householdId, archived: false },
      orderBy: { createdAt: "asc" },
    }),
    prisma.category.findMany({
      where: { householdId, archived: false },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.budget.findMany({
      where: { householdId, month: start },
    }),
    prisma.goal.findMany({
      where: { householdId, archived: false },
      include: { contributions: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.transaction.findMany({
      where: {
        account: { householdId },
        postedAt: { gte: start, lt: end },
        status: "POSTED",
      },
      include: { category: true, account: true },
      orderBy: { postedAt: "desc" },
    }),
    // O orçamento considera também compromissos pendentes, principalmente
    // compras de cartão ainda não lançadas na fatura.
    prisma.transaction.findMany({
      where: {
        account: { householdId },
        postedAt: { gte: start, lt: end },
        status: { in: ["POSTED", "PENDING"] },
      },
      select: { amountCents: true, categoryId: true, category: true },
    }),
    prisma.transaction.findMany({
      where: {
        account: { householdId },
        postedAt: { gte: previousRange.start, lt: previousRange.end },
        status: "POSTED",
      },
      include: { category: true },
    }),
    prisma.transaction.findMany({
      where: { account: { householdId }, status: "POSTED" },
      include: { category: true, account: true },
      orderBy: [{ postedAt: "desc" }, { createdAt: "desc" }],
      take: 7,
    }),
    prisma.transaction.groupBy({
      by: ["accountId"],
      where: { account: { householdId }, status: "POSTED" },
      _sum: { amountCents: true },
    }),
    prisma.transaction.findMany({
      where: {
        account: { householdId },
        postedAt: { gte: trendRange.start, lt: end },
        status: "POSTED",
      },
      select: { postedAt: true, amountCents: true, category: { select: { kind: true } } },
    }),
    getDashboardPluggyLoans(householdId),
  ]);

  const totals = summarize(monthTransactions);
  const previousTotals = summarize(previousTransactions);
  const creditCardSpentCents = monthTransactions.reduce((sum, tx) => {
    if (
      tx.account.type !== "CREDIT_CARD" ||
      tx.amountCents >= 0 ||
      tx.category?.kind === "TRANSFER"
    ) {
      return sum;
    }
    return sum + Math.abs(tx.amountCents);
  }, 0);
  const balanceByAccount = new Map(
    balanceRows.map((row) => [row.accountId, row._sum.amountCents ?? 0]),
  );
  const budgetByCategory = new Map(
    budgets.map((budget) => [budget.categoryId, budget.limitCents]),
  );

  const spendByCategory = new Map<
    string,
    { amountCents: number; count: number }
  >();
  let uncategorizedCount = 0;
  let uncategorizedCents = 0;

  for (const tx of budgetTransactions) {
    if (tx.amountCents >= 0) continue;
    if (tx.category?.kind === "TRANSFER") continue;

    const key = tx.categoryId ?? "uncategorized";
    const current = spendByCategory.get(key) ?? { amountCents: 0, count: 0 };
    current.amountCents += Math.abs(tx.amountCents);
    current.count += 1;
    spendByCategory.set(key, current);

    if (!tx.categoryId) {
      uncategorizedCount += 1;
      uncategorizedCents += Math.abs(tx.amountCents);
    }
  }

  const byCategory = categories
    .filter((category) => category.kind === "EXPENSE")
    .map((category) => {
      const spend = spendByCategory.get(category.id) ?? {
        amountCents: 0,
        count: 0,
      };
      const budgetCents = budgetByCategory.get(category.id) ?? null;
      return {
        id: category.id,
        name: category.name,
        color: category.color,
        icon: category.icon,
        amountCents: spend.amountCents,
        count: spend.count,
        budgetCents,
        usage: budgetCents ? spend.amountCents / budgetCents : null,
      };
    })
    .filter((category) => category.amountCents > 0 || category.budgetCents)
    .sort((a, b) => b.amountCents - a.amountCents);

  if (uncategorizedCents > 0) {
    byCategory.push({
      id: "uncategorized",
      name: "Sem categoria",
      color: "#64748b",
      icon: "help-circle",
      amountCents: uncategorizedCents,
      count: uncategorizedCount,
      budgetCents: null,
      usage: null,
    });
  }

  const totalBudgetCents = budgets.reduce(
    (sum, budget) => sum + budget.limitCents,
    0,
  );

  const accountsWithBalance = accounts
    .map((account) => {
      const movementCents =
        account.openingBalanceCents + (balanceByAccount.get(account.id) ?? 0);
      return {
        ...account,
        balanceCents: account.externalBalanceCents ?? movementCents,
      };
    })
    .sort(
      (a, b) =>
        ACCOUNT_ORDER[a.type] - ACCOUNT_ORDER[b.type] ||
        a.name.localeCompare(b.name),
    );

  const goalsWithProgress = goals.map((goal) => {
    const savedCents = goal.contributions.reduce(
      (sum, contribution) => sum + contribution.amountCents,
      0,
    );
    const monthContributionsCents = goal.contributions
      .filter(
        (contribution) =>
          contribution.date >= start && contribution.date < end,
      )
      .reduce((sum, contribution) => sum + contribution.amountCents, 0);

    return {
      id: goal.id,
      name: goal.name,
      color: goal.color,
      icon: goal.icon,
      targetCents: goal.targetCents,
      targetDate: goal.targetDate,
      savedCents,
      monthContributionsCents,
      progress: goal.targetCents > 0 ? savedCents / goal.targetCents : 0,
    };
  });

  const totalReservedCents = goalsWithProgress.reduce(
    (sum, goal) => sum + goal.savedCents,
    0,
  );
  const totalReservedThisMonthCents = goalsWithProgress.reduce(
    (sum, goal) => sum + goal.monthContributionsCents,
    0,
  );

  const trend = trendMonths.map((key) => {
    const monthTransactions = trendTransactions.filter(
      (tx) => monthKeyOf(tx.postedAt) === key,
    );
    const monthTotals = summarize(monthTransactions);
    return {
      month: key,
      label: monthLabelShort(key),
      incomeCents: monthTotals.incomeCents,
      expenseCents: monthTotals.expenseCents,
    };
  });

  const merchantMap = new Map<string, { amountCents: number; count: number }>();
  for (const tx of monthTransactions) {
    if (tx.amountCents >= 0) continue;
    if (tx.category?.kind === "TRANSFER") continue;
    const key = tx.description.trim().toUpperCase();
    const current = merchantMap.get(key) ?? { amountCents: 0, count: 0 };
    current.amountCents += Math.abs(tx.amountCents);
    current.count += 1;
    merchantMap.set(key, current);
  }
  const topMerchants = [...merchantMap.entries()]
    .map(([name, value]) => ({ name, ...value }))
    .sort((a, b) => b.amountCents - a.amountCents)
    .slice(0, 5);

  const totalDays = daysInMonth(month);
  let running = 0;
  const daily = Array.from({ length: totalDays }, (_, index) => {
    const day = index + 1;
    const dayTotal = monthTransactions
      .filter(
        (tx) =>
          tx.amountCents < 0 &&
          tx.category?.kind !== "TRANSFER" &&
          tx.postedAt.getUTCDate() === day,
      )
      .reduce((sum, tx) => sum + Math.abs(tx.amountCents), 0);
    running += dayTotal;
    return { day, amountCents: dayTotal, cumulativeCents: running };
  });

  return {
    month,
    previousMonth,
    totals,
    previousTotals,
    budget: {
      limitCents: totalBudgetCents,
      spentCents: byCategory.reduce((sum, category) => sum + category.amountCents, 0),
      usage: totalBudgetCents > 0
        ? byCategory.reduce((sum, category) => sum + category.amountCents, 0) / totalBudgetCents
        : 0,
    },
    byCategory,
    uncategorizedCount,
    uncategorizedCents,
    accounts: accountsWithBalance,
    goals: {
      items: goalsWithProgress,
      totalSavedCents: totalReservedCents,
      totalThisMonthCents: totalReservedThisMonthCents,
      targetCents: goalsWithProgress.reduce((sum, goal) => sum + goal.targetCents, 0),
    },
    trend,
    recent,
    topMerchants,
    daily,
    transactionCount: monthTransactions.length,
    creditCardSpentCents,
    pluggyLoans,
  };
}

async function getDashboardPluggyLoans(householdId: string) {
  const { isPluggyConfigured, listPluggyLoans } = await import("./pluggy/client");
  if (!isPluggyConfigured()) return [];

  try {
    const connections = await prisma.bankConnection.findMany({
      where: { householdId, provider: "PLUGGY" },
      distinct: ["providerItemId"],
      select: { providerItemId: true },
    });

    const pages = await Promise.all(
      connections.map((connection) => listPluggyLoans(connection.providerItemId)),
    );
    return pages.flat().map((loan) => ({
      id: loan.id,
      productName: loan.productName,
      type: loan.type ?? null,
      kind: loan.kind ?? null,
      contractAmountCents:
        loan.contractAmount == null ? null : Math.round(loan.contractAmount * 100),
      outstandingBalanceCents:
        loan.payments?.contractOutstandingBalance == null
          ? null
          : Math.round(loan.payments.contractOutstandingBalance * 100),
      paidInstallments: loan.installments?.paidInstallments ?? null,
      totalInstallments: loan.installments?.totalNumberOfInstallments ?? null,
      remainingInstallments: loan.installments?.contractRemainingNumber ?? null,
      lastInstallmentCents:
        loan.payments?.releases
          ?.filter((release) => !release.isOverParcelPayment)
          .at(-1)?.paidAmount == null
          ? null
          : Math.round(
              loan.payments.releases
                .filter((release) => !release.isOverParcelPayment)
                .at(-1)!.paidAmount! * 100,
            ),
    }));
  } catch {
    // A financial product unavailable in one connector must not break the dashboard.
    return [];
  }
}

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;

export type TransactionKindFilter =
  | "all"
  | "income"
  | "expense"
  | "transfer"
  | "uncategorized";

export type TransactionFilters = {
  month?: string;
  accountId?: string;
  categoryId?: string;
  kind?: TransactionKindFilter;
  q?: string;
  page?: number;
  pageSize?: number;
};

export const TRANSACTIONS_PAGE_SIZE = 25;

export async function getTransactionsPage(
  householdId: string,
  filters: TransactionFilters,
) {
  const month = filters.month;
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? TRANSACTIONS_PAGE_SIZE));
  const range = month ? monthRange(month) : null;

  const accountFilter: Prisma.AccountWhereInput = { householdId };
  if (filters.accountId) accountFilter.id = filters.accountId;
  if (filters.q) accountFilter.name = { contains: filters.q };

  const where: Prisma.TransactionWhereInput = {
    account: accountFilter,
    ...(range ? { postedAt: { gte: range.start, lt: range.end } } : {}),
  };

  if (filters.categoryId) {
    where.categoryId = filters.categoryId;
  } else if (filters.kind === "uncategorized") {
    where.categoryId = null;
  } else if (filters.kind === "income" || filters.kind === "expense" || filters.kind === "transfer") {
    where.category = {
      kind:
        filters.kind === "income"
          ? "INCOME"
          : filters.kind === "expense"
            ? "EXPENSE"
            : "TRANSFER",
    };
  }

  if (filters.q) {
    where.OR = [
      { description: { contains: filters.q } },
      { notes: { contains: filters.q } },
      { account: { name: { contains: filters.q } } },
    ];
  }

  const totalsWhere: Prisma.TransactionWhereInput = {
    ...where,
    status: "POSTED",
  };
  if (filters.kind === "transfer") {
    totalsWhere.category = { kind: "TRANSFER" };
  } else {
    totalsWhere.NOT = { category: { kind: "TRANSFER" } };
  }

  const [rows, total, income, expense, accounts, categories] = await Promise.all([
    prisma.transaction.findMany({
      where,
      include: { account: true, category: true },
      orderBy: [{ postedAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.transaction.count({ where }),
    prisma.transaction.aggregate({
      where: { ...totalsWhere, amountCents: { gt: 0 } },
      _sum: { amountCents: true },
    }),
    prisma.transaction.aggregate({
      where: { ...totalsWhere, amountCents: { lt: 0 } },
      _sum: { amountCents: true },
    }),
    prisma.account.findMany({
      where: { householdId, archived: false },
      orderBy: { name: "asc" },
    }),
    prisma.category.findMany({
      where: { householdId, archived: false },
      orderBy: [{ kind: "asc" }, { sortOrder: "asc" }],
    }),
  ]);

  return {
    rows,
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    totals: {
      incomeCents: income._sum.amountCents ?? 0,
      expenseCents: Math.abs(expense._sum.amountCents ?? 0),
    },
    accounts,
    categories,
  };
}

export type TransactionsPageData = Awaited<ReturnType<typeof getTransactionsPage>>;

export async function getBudgetsData(householdId: string, month: string) {
  const { start, end } = monthRange(month);

  const [categories, budgets, groupedSpend] = await Promise.all([
    prisma.category.findMany({
      where: { householdId, archived: false, kind: "EXPENSE" },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.budget.findMany({ where: { householdId, month: start } }),
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: {
        account: { householdId },
        postedAt: { gte: start, lt: end },
        status: "POSTED",
        amountCents: { lt: 0 },
        category: { kind: "EXPENSE" },
      },
      _sum: { amountCents: true },
      _count: { _all: true },
    }),
  ]);

  const budgetByCategory = new Map(
    budgets.map((budget) => [budget.categoryId, budget]),
  );
  const spendByCategory = new Map(
    groupedSpend.map((row) => [
      row.categoryId,
      {
        amountCents: Math.abs(row._sum.amountCents ?? 0),
        count: row._count._all,
      },
    ]),
  );

  const items = categories.map((category) => {
    const budget = budgetByCategory.get(category.id);
    const spend = spendByCategory.get(category.id) ?? {
      amountCents: 0,
      count: 0,
    };
    return {
      category,
      limitCents: budget?.limitCents ?? null,
      spentCents: spend.amountCents,
      count: spend.count,
      usage: budget && budget.limitCents > 0 ? spend.amountCents / budget.limitCents : null,
      remainingCents: budget ? budget.limitCents - spend.amountCents : null,
    };
  });

  const totalLimitCents = items.reduce(
    (sum, item) => sum + (item.limitCents ?? 0),
    0,
  );
  const totalSpentCents = items.reduce((sum, item) => sum + item.spentCents, 0);
  const budgetedSpentCents = items.reduce(
    (sum, item) => sum + (item.limitCents !== null ? item.spentCents : 0),
    0,
  );

  return {
    month,
    items,
    totalLimitCents,
    totalSpentCents,
    budgetedSpentCents,
    budgetedUsage:
      totalLimitCents > 0 ? budgetedSpentCents / totalLimitCents : 0,
    overBudgetCount: items.filter(
      (item) => item.limitCents !== null && item.spentCents > item.limitCents,
    ).length,
    budgetCount: items.filter((item) => item.limitCents !== null).length,
  };
}

export type BudgetsData = Awaited<ReturnType<typeof getBudgetsData>>;

export async function getGoalsData(householdId: string, month: string) {
  const { start, end } = monthRange(month);
  const [goals, accounts] = await Promise.all([
    prisma.goal.findMany({
      where: { householdId, archived: false },
      include: {
        contributions: { orderBy: { date: "desc" } },
        account: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.account.findMany({
      where: { householdId, archived: false },
      orderBy: { name: "asc" },
    }),
  ]);

  const items = goals.map((goal) => {
    const savedCents = goal.contributions.reduce(
      (sum, contribution) => sum + contribution.amountCents,
      0,
    );
    const thisMonthCents = goal.contributions
      .filter((contribution) => contribution.date >= start && contribution.date < end)
      .reduce((sum, contribution) => sum + contribution.amountCents, 0);
    return {
      ...goal,
      savedCents,
      thisMonthCents,
      progress: goal.targetCents > 0 ? savedCents / goal.targetCents : 0,
      remainingCents: Math.max(0, goal.targetCents - savedCents),
    };
  });

  return {
    month,
    items,
    accounts,
    totalSavedCents: items.reduce((sum, goal) => sum + goal.savedCents, 0),
    totalTargetCents: items.reduce((sum, goal) => sum + goal.targetCents, 0),
    totalThisMonthCents: items.reduce((sum, goal) => sum + goal.thisMonthCents, 0),
  };
}

export type GoalsData = Awaited<ReturnType<typeof getGoalsData>>;

export async function getAccountsData(householdId: string) {
  const [accounts, balanceRows, importBatches] = await Promise.all([
    prisma.account.findMany({
      where: { householdId },
      include: { _count: { select: { transactions: true } } },
      orderBy: [{ archived: "asc" }, { createdAt: "asc" }],
    }),
    prisma.transaction.groupBy({
      by: ["accountId"],
      where: { account: { householdId }, status: "POSTED" },
      _sum: { amountCents: true },
      _count: { _all: true },
      _max: { postedAt: true },
    }),
    prisma.importBatch.findMany({
      where: { householdId },
      include: { account: true },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
  ]);

  const balanceByAccount = new Map(
    balanceRows.map((row) => [
      row.accountId,
      {
        movementCents: row._sum.amountCents ?? 0,
        count: row._count._all,
        lastTransactionAt: row._max.postedAt,
      },
    ]),
  );

  const items = accounts.map((account) => {
    const stats = balanceByAccount.get(account.id);
    const movementCents =
      account.openingBalanceCents + (stats?.movementCents ?? 0);
    return {
      ...account,
      balanceCents: account.externalBalanceCents ?? movementCents,
      transactionCount: stats?.count ?? 0,
      lastTransactionAt: stats?.lastTransactionAt ?? null,
    };
  });

  return {
    items,
    importBatches,
    totalBalanceCents: items
      .filter((account) => account.type !== "CREDIT_CARD" && !account.archived)
      .reduce((sum, account) => sum + account.balanceCents, 0),
    creditCardDebtCents: items
      .filter((account) => account.type === "CREDIT_CARD" && !account.archived)
      .reduce((sum, account) => sum + Math.min(0, account.balanceCents), 0),
  };
}

export type AccountsData = Awaited<ReturnType<typeof getAccountsData>>;

export async function getCategoriesData(householdId: string, month: string) {
  const [categories, rules, budgets] = await Promise.all([
    prisma.category.findMany({
      where: { householdId },
      include: { _count: { select: { transactions: true } } },
      orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.categorizationRule.findMany({
      where: { householdId },
      include: { category: true },
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    }),
    prisma.budget.findMany({
      where: { householdId, month: monthRange(month).start },
    }),
  ]);

  return { categories, rules, budgets };
}

export type CategoriesData = Awaited<ReturnType<typeof getCategoriesData>>;

export async function getMonthlySeries(householdId: string, month: string) {
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5));
  const range = monthRange(months[0]);
  const end = monthRange(month).end;

  const rows = await prisma.transaction.findMany({
    where: {
      account: { householdId },
      postedAt: { gte: range.start, lt: end },
      status: "POSTED",
    },
    select: {
      postedAt: true,
      amountCents: true,
      category: { select: { kind: true } },
    },
  });

  return months.map((key) => {
    const totals = summarize(
      rows.filter((row) => monthKeyOf(row.postedAt) === key),
    );
    return {
      month: key,
      label: monthLabel(key, { short: true, withYear: false }),
      incomeCents: totals.incomeCents,
      expenseCents: totals.expenseCents,
    };
  });
}
