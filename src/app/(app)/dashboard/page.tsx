import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CreditCard,
  Landmark,
  PiggyBank,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { DonutChart, SpendingArea, TrendBars } from "@/components/charts";
import { CategoryIcon } from "@/components/icons";
import { MonthPicker } from "@/components/month-picker";
import {
  Badge,
  Card,
  EmptyState,
  Hint,
  LinkButton,
  PageHeader,
  Progress,
  SectionHeader,
  StatCard,
} from "@/components/ui";
import { canWrite, requireUser } from "@/lib/auth";
import { monthLabel, resolveMonth } from "@/lib/dates";
import { getDashboardData } from "@/lib/finance";
import { ACCOUNT_TYPE_LABEL } from "@/lib/labels";
import { formatBRL, formatBRLSigned, formatPercent } from "@/lib/money";
import { cn } from "@/lib/cn";

export const metadata = { title: "Visão geral" };

const AVISOS: Record<string, string> = {
  "somente-leitura":
    "Seu perfil é somente leitura. Você pode acompanhar tudo, mas não alterar lançamentos.",
  "acesso-restrito":
    "Esta área é restrita a administradores da casa.",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; aviso?: string }>;
}) {
  const session = await requireUser();
  const params = await searchParams;
  const month = resolveMonth(params.mes);
  const data = await getDashboardData(session.user.householdId, month);
  const writable = canWrite(session.user.role);

  const balanceCents = data.accounts
    .filter((account) => account.type !== "CREDIT_CARD")
    .reduce((sum, account) => sum + account.balanceCents, 0);

  const incomeDelta =
    data.previousTotals.incomeCents > 0
      ? (data.totals.incomeCents - data.previousTotals.incomeCents) /
        data.previousTotals.incomeCents
      : null;
  const expenseDelta =
    data.previousTotals.expenseCents > 0
      ? (data.totals.expenseCents - data.previousTotals.expenseCents) /
        data.previousTotals.expenseCents
      : null;

  const donutData = data.byCategory
    .filter((category) => category.amountCents > 0)
    .slice(0, 7)
    .map((category) => ({
      label: category.name,
      value: category.amountCents,
      color: category.color,
    }));

  const budgetCategories = data.byCategory
    .filter((category) => category.budgetCents)
    .sort((a, b) => (b.usage ?? 0) - (a.usage ?? 0))
    .slice(0, 7);

  const aviso = params.aviso ? AVISOS[params.aviso] : undefined;

  return (
    <div>
      <PageHeader
        title="Visão geral"
        subtitle={`${monthLabel(month)} · ${session.household.name}`}
      >
        <MonthPicker month={month} label={monthLabel(month)} />
        {writable ? (
          <LinkButton href="/import" variant="primary">
            <ArrowUpRight className="h-4 w-4" />
            Importar extrato
          </LinkButton>
        ) : null}
      </PageHeader>

      {aviso ? (
        <div className="mb-5">
          <Hint>{aviso}</Hint>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Saldo consolidado"
          value={formatBRL(balanceCents)}
          hint={`${data.accounts.length} contas ativas`}
          icon={<Wallet className="h-4 w-4" />}
          tone="brand"
        />
        <StatCard
          label="Receitas do mês"
          value={formatBRL(data.totals.incomeCents)}
          hint="Lançamentos de entrada"
          icon={<TrendingUp className="h-4 w-4" />}
          tone="income"
          delta={incomeDelta}
        />
        <StatCard
          label="Despesas do mês"
          value={formatBRL(data.totals.expenseCents)}
          hint={`${data.transactionCount} lançamentos`}
          icon={<TrendingDown className="h-4 w-4" />}
          tone="expense"
          delta={expenseDelta}
          positiveIsGood={false}
        />
        <StatCard
          label="Reservas da casa"
          value={formatBRL(data.goals.totalSavedCents)}
          hint={`${formatBRL(data.goals.totalThisMonthCents)} guardados este mês`}
          icon={<PiggyBank className="h-4 w-4" />}
          tone="brand"
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <SectionHeader
              title="Receitas x despesas"
              subtitle="Últimos 6 meses"
              action={
                <Badge tone={data.totals.netCents >= 0 ? "income" : "expense"}>
                  {data.totals.netCents >= 0 ? "Saldo positivo" : "Saldo negativo"}{" "}
                  {formatBRLSigned(data.totals.netCents)}
                </Badge>
              }
            />
            <div className="p-5">
              <TrendBars data={data.trend} />
              <div className="mt-5 border-t border-line-soft pt-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold text-fg">
                    Ritmo de gastos do mês
                  </p>
                  <span className="text-[11px] text-muted">
                    {formatPercent(data.totals.savingsRate)} da receita poupada
                  </span>
                </div>
                <SpendingArea data={data.daily} />
              </div>
            </div>
          </Card>

          <Card>
            <SectionHeader
              title="Orçamento do mês"
              subtitle={
                data.budget.limitCents > 0
                  ? `${formatBRL(data.budget.spentCents)} de ${formatBRL(data.budget.limitCents)}`
                  : "Nenhum limite definido"
              }
              action={
                <Link
                  href={`/budgets?mes=${month}`}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:text-brand-2"
                >
                  Gerenciar <ArrowRight className="h-3 w-3" />
                </Link>
              }
            />
            {budgetCategories.length === 0 ? (
              <EmptyState
                icon={<PiggyBank className="h-5 w-5" />}
                title="Defina limites por categoria"
                description="Acompanhe o quanto cada área da vida pode gastar neste mês."
                action={
                  <LinkButton href={`/budgets?mes=${month}`}>
                    Criar orçamento
                  </LinkButton>
                }
              />
            ) : (
              <div className="divide-y divide-line-soft">
                {budgetCategories.map((category) => {
                  const usage = category.usage ?? 0;
                  const over = usage > 1;
                  return (
                    <div
                      key={category.id}
                      className="flex items-center gap-3 px-5 py-3"
                    >
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        style={{
                          backgroundColor: `${category.color}1f`,
                          color: category.color,
                        }}
                      >
                        <CategoryIcon name={category.icon} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-3">
                          <p className="truncate text-xs font-medium text-fg">
                            {category.name}
                          </p>
                          <p className="shrink-0 text-[11px] tabular-nums text-muted">
                            {formatBRL(category.amountCents)}{" "}
                            <span className="text-muted/60">
                              / {formatBRL(category.budgetCents ?? 0)}
                            </span>
                          </p>
                        </div>
                        <Progress
                          value={usage}
                          tone={over ? "expense" : usage > 0.8 ? "warn" : "brand"}
                          className="mt-2"
                        />
                      </div>
                      {over ? (
                        <Badge tone="expense" className="shrink-0">
                          {formatPercent(usage - 1)} acima
                        </Badge>
                      ) : (
                        <span className="shrink-0 text-[10px] font-medium tabular-nums text-muted">
                          {formatPercent(usage)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card>
            <SectionHeader
              title="Últimas transações"
              subtitle="Movimentações mais recentes da casa"
              action={
                <Link
                  href="/transactions"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:text-brand-2"
                >
                  Ver todas <ArrowRight className="h-3 w-3" />
                </Link>
              }
            />
            {data.recent.length === 0 ? (
              <EmptyState
                icon={<Wallet className="h-5 w-5" />}
                title="Nenhuma transação ainda"
                description="Importe um extrato ou lance uma transação manualmente."
                action={
                  <LinkButton href="/import" variant="primary">
                    Importar extrato
                  </LinkButton>
                }
              />
            ) : (
              <ul className="divide-y divide-line-soft">
                {data.recent.map((transaction) => {
                  const isTransfer = transaction.category?.kind === "TRANSFER";
                  const positive = transaction.amountCents >= 0;
                  return (
                    <li
                      key={transaction.id}
                      className="flex items-center gap-3 px-5 py-3"
                    >
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        style={{
                          backgroundColor: transaction.category
                            ? `${transaction.category.color}1f`
                            : "rgba(100,116,139,0.16)",
                          color: transaction.category?.color ?? "#94a3b8",
                        }}
                      >
                        <CategoryIcon
                          name={transaction.category?.icon}
                          className="h-4 w-4"
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-fg">
                          {transaction.description}
                        </p>
                        <p className="truncate text-[10px] text-muted">
                          {transaction.category?.name ?? "Sem categoria"} ·{" "}
                          {transaction.account.name}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 text-xs font-semibold tabular-nums",
                          isTransfer
                            ? "text-muted"
                            : positive
                              ? "text-income"
                              : "text-expense",
                        )}
                      >
                        {formatBRLSigned(transaction.amountCents)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <SectionHeader
              title="Gastos por categoria"
              subtitle={monthLabel(month)}
            />
            <div className="p-5">
              <DonutChart
                data={donutData}
                centerLabel="Despesas"
                centerValue={formatBRL(data.totals.expenseCents)}
              />
              <ul className="mt-5 space-y-2.5">
                {donutData.length === 0 ? (
                  <li className="text-center text-xs text-muted">
                    Sem despesas registradas neste mês.
                  </li>
                ) : (
                  donutData.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate text-muted">{item.label}</span>
                      </span>
                      <span className="shrink-0 font-medium tabular-nums text-fg">
                        {formatBRL(item.value)}
                      </span>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </Card>

          <Card>
            <SectionHeader
              title="Contas"
              subtitle={`${data.accounts.length} contas ativas`}
              action={
                <Link
                  href="/accounts"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:text-brand-2"
                >
                  Abrir <ArrowRight className="h-3 w-3" />
                </Link>
              }
            />
            <ul className="divide-y divide-line-soft">
              {data.accounts.length === 0 ? (
                <li className="px-5 py-6 text-center text-xs text-muted">
                  Nenhuma conta cadastrada.
                </li>
              ) : (
                data.accounts.map((account) => (
                  <li
                    key={account.id}
                    className="flex items-center gap-3 px-5 py-3"
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: `${account.color}1f`,
                        color: account.color,
                      }}
                    >
                      {account.type === "CREDIT_CARD" ? (
                        <CreditCard className="h-4 w-4" />
                      ) : (
                        <Landmark className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-fg">
                        {account.name}
                      </p>
                      <p className="truncate text-[10px] text-muted">
                        {ACCOUNT_TYPE_LABEL[account.type]}
                        {account.institution ? ` · ${account.institution}` : ""}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 text-xs font-semibold tabular-nums",
                        account.balanceCents < 0 ? "text-expense" : "text-fg",
                      )}
                    >
                      {formatBRL(account.balanceCents)}
                    </span>
                  </li>
                ))
              )}
            </ul>
          </Card>

          <Card>
            <SectionHeader
              title="Reservas"
              subtitle={`${formatBRL(data.goals.totalSavedCents)} de ${formatBRL(data.goals.targetCents)}`}
              action={
                <Link
                  href="/goals"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:text-brand-2"
                >
                  Abrir <ArrowRight className="h-3 w-3" />
                </Link>
              }
            />
            {data.goals.items.length === 0 ? (
              <EmptyState
                icon={<PiggyBank className="h-5 w-5" />}
                title="Crie a primeira reserva"
                description="Separe dinheiro para emergências, viagens e planos da família."
                action={
                  <LinkButton href="/goals" variant="primary">
                    Nova reserva
                  </LinkButton>
                }
              />
            ) : (
              <ul className="divide-y divide-line-soft">
                {data.goals.items.slice(0, 4).map((goal) => (
                  <li key={goal.id} className="px-5 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                          style={{
                            backgroundColor: `${goal.color}1f`,
                            color: goal.color,
                          }}
                        >
                          <CategoryIcon
                            name={goal.icon}
                            className="h-3.5 w-3.5"
                          />
                        </span>
                        <span className="truncate text-xs font-medium text-fg">
                          {goal.name}
                        </span>
                      </span>
                      <span className="shrink-0 text-[10px] font-medium tabular-nums text-muted">
                        {formatPercent(goal.progress)}
                      </span>
                    </div>
                    <Progress
                      value={goal.progress}
                      tone={goal.progress >= 1 ? "income" : "brand"}
                      className="mt-2"
                    />
                    <p className="mt-1.5 text-[10px] tabular-nums text-muted">
                      {formatBRL(goal.savedCents)} de{" "}
                      {formatBRL(goal.targetCents)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
