import { AlertTriangle, Copy, PiggyBank, Wallet } from "lucide-react";
import {
  copyBudgetsFromPrevious,
  copyBudgetsToLastSixMonths,
} from "@/app/actions/budgets";
import { BudgetLimitForm } from "./budget-limit-form";
import { CategoryIcon } from "@/components/icons";
import { MonthPicker } from "@/components/month-picker";
import { SubmitButton } from "@/components/submit-button";
import {
  Badge,
  Card,
  EmptyState,
  LinkButton,
  PageHeader,
  Progress,
  SectionHeader,
  StatCard,
} from "@/components/ui";
import { canWrite, requireUser } from "@/lib/auth";
import { monthLabel, resolveMonth } from "@/lib/dates";
import { getBudgetsData } from "@/lib/finance";
import { formatBRL, formatPercent } from "@/lib/money";

export const metadata = { title: "Orçamentos" };

export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  const session = await requireUser();
  const params = await searchParams;
  const month = resolveMonth(
    Array.isArray(params.mes) ? params.mes[0] : params.mes,
  );
  const data = await getBudgetsData(session.user.householdId, month);
  const writable = canWrite(session.user.role);

  const availableCents = data.totalLimitCents - data.budgetedSpentCents;

  return (
    <div>
      <PageHeader
        title="Orçamentos"
        subtitle={`Limites por categoria em ${monthLabel(month).toLowerCase()}`}
      >
        <MonthPicker month={month} label={monthLabel(month)} />
        {writable ? (
          <>
            <form action={copyBudgetsFromPrevious}>
              <input type="hidden" name="month" value={month} />
              <SubmitButton
                className="btn btn-ghost"
                pendingLabel="Copiando..."
                title="Copia os limites que ainda não existem neste mês"
              >
                <Copy className="h-4 w-4" /> Copiar mês anterior
              </SubmitButton>
            </form>
            <form action={copyBudgetsToLastSixMonths}>
              <input type="hidden" name="month" value={month} />
              <SubmitButton
                className="btn btn-ghost"
                pendingLabel="Replicando..."
                title="Replica os limites deste mês para os cinco meses anteriores sem sobrescrever valores existentes"
              >
                <Copy className="h-4 w-4" /> 6 últimos meses
              </SubmitButton>
            </form>
          </>
        ) : null}
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total orçado"
          value={formatBRL(data.totalLimitCents)}
          hint={`${data.budgetCount} categorias com limite`}
          icon={<PiggyBank className="h-4 w-4" />}
          tone="brand"
        />
        <StatCard
          label="Gasto no orçamento"
          value={formatBRL(data.budgetedSpentCents)}
          hint={`${formatPercent(data.budgetedUsage)} do total`}
          icon={<Wallet className="h-4 w-4" />}
          tone="expense"
        />
        <StatCard
          label={availableCents >= 0 ? "Disponível" : "Excedido"}
          value={formatBRL(Math.abs(availableCents))}
          hint={
            availableCents >= 0
              ? "Ainda dentro dos limites"
              : "Acima do orçamento planejado"
          }
          icon={<PiggyBank className="h-4 w-4" />}
          tone={availableCents >= 0 ? "income" : "expense"}
        />
        <StatCard
          label="Categorias acima"
          value={data.overBudgetCount}
          hint={
            data.overBudgetCount === 0
              ? "Tudo sob controle"
              : "Revise os limites ou os gastos"
          }
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={data.overBudgetCount > 0 ? "warn" : "income"}
        />
      </div>

      <Card className="mt-4 overflow-hidden">
        <SectionHeader
          title="Limites do mês"
          subtitle="Edite o valor e salve — zero remove o limite"
          action={
            <Badge tone={data.budgetedUsage > 1 ? "expense" : "muted"}>
              {formatBRL(data.budgetedSpentCents)} /{" "}
              {formatBRL(data.totalLimitCents)}
            </Badge>
          }
        />
        {data.items.length === 0 ? (
          <EmptyState
            icon={<PiggyBank className="h-5 w-5" />}
            title="Nenhuma categoria de despesa"
            description="Crie categorias para começar a planejar o orçamento da casa."
            action={
              <LinkButton href="/categories" variant="primary">
                Criar categorias
              </LinkButton>
            }
          />
        ) : (
          <div className="divide-y divide-line-soft">
            {data.items.map((item) => {
              const usage = item.usage ?? 0;
              const over = item.limitCents !== null && item.spentCents > item.limitCents;
              return (
                <div
                  key={item.category.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-4 sm:px-5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: `${item.category.color}1f`,
                        color: item.category.color,
                      }}
                    >
                      <CategoryIcon
                        name={item.category.icon}
                        className="h-4 w-4"
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-xs font-medium text-fg">
                          {item.category.name}
                        </p>
                        {over ? (
                          <Badge tone="expense">acima</Badge>
                        ) : item.limitCents === null ? (
                          <Badge tone="muted">sem limite</Badge>
                        ) : null}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[10px] tabular-nums text-muted">
                        <span>{formatBRL(item.spentCents)} gastos</span>
                        {item.limitCents !== null ? (
                          <>
                            <span className="text-muted/40">·</span>
                            <span>
                              {item.remainingCents !== null &&
                              item.remainingCents >= 0
                                ? `${formatBRL(item.remainingCents)} disponíveis`
                                : `${formatBRL(Math.abs(item.remainingCents ?? 0))} acima`}
                            </span>
                          </>
                        ) : null}
                        <span className="text-muted/40">·</span>
                        <span>
                          {item.count} lançamento{item.count === 1 ? "" : "s"}
                        </span>
                      </div>
                      <Progress
                        value={usage}
                        tone={over ? "expense" : usage > 0.8 ? "warn" : "brand"}
                        className="mt-2 max-w-md"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className="text-[11px] font-medium tabular-nums text-muted sm:w-12 sm:text-right">
                      {item.limitCents !== null
                        ? formatPercent(usage)
                        : "—"}
                    </span>
                    {writable ? (
                      <BudgetLimitForm
                        categoryId={item.category.id}
                        month={month}
                        limitCents={item.limitCents}
                      />
                    ) : (
                      <span className="text-xs font-medium tabular-nums text-fg">
                        {item.limitCents !== null
                          ? formatBRL(item.limitCents)
                          : "Sem limite"}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <p className="mt-3 text-[11px] text-muted">
        Os limites valem apenas para o mês selecionado. Use{" "}
        <span className="text-fg">Copiar mês anterior</span> para reaproveitar o
        planejamento sem sobrescrever limites já definidos.
      </p>
    </div>
  );
}
