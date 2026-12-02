import {
  CalendarDays,
  Landmark,
  PiggyBank,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import { archiveGoal, contributeToGoal, createGoal, deleteContribution } from "@/app/actions/goals";
import { FormDialog } from "@/components/form-dialog";
import { CategoryIcon, CATEGORY_ICON_OPTIONS } from "@/components/icons";
import { MonthPicker } from "@/components/month-picker";
import { SubmitButton } from "@/components/submit-button";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  Progress,
  SectionHeader,
  StatCard,
} from "@/components/ui";
import { canWrite, requireUser } from "@/lib/auth";
import {
  formatDateBR,
  monthLabel,
  resolveMonth,
  todayKey,
} from "@/lib/dates";
import { getGoalsData } from "@/lib/finance";
import { formatBRL, formatPercent } from "@/lib/money";

export const metadata = { title: "Reservas" };

export default async function GoalsPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  const session = await requireUser();
  const params = await searchParams;
  const month = resolveMonth(
    Array.isArray(params.mes) ? params.mes[0] : params.mes,
  );
  const data = await getGoalsData(session.user.householdId, month);
  const writable = canWrite(session.user.role);

  return (
    <div>
      <PageHeader
        title="Reservas"
        subtitle={`Objetivos da família · aportes de ${monthLabel(month).toLowerCase()}`}
      >
        <MonthPicker month={month} label={monthLabel(month)} />
        {writable ? (
          <FormDialog
            trigger={
              <>
                <Plus className="h-4 w-4" /> Nova reserva
              </>
            }
            title="Nova reserva"
            description="Defina um objetivo e acompanhe os aportes ao longo do tempo."
            action={createGoal}
            submitLabel="Criar reserva"
          >
            <div>
              <label className="label" htmlFor="goal-name">
                Nome da reserva
              </label>
              <input
                id="goal-name"
                name="name"
                className="field"
                placeholder="Ex.: Reserva de emergência"
                required
                maxLength={80}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="goal-target">
                  Objetivo
                </label>
                <input
                  id="goal-target"
                  name="target"
                  className="field"
                  placeholder="0,00"
                  inputMode="decimal"
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="goal-target-date">
                  Data alvo
                </label>
                <input
                  id="goal-target-date"
                  type="date"
                  name="targetDate"
                  className="field"
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="goal-account">
                Conta vinculada
              </label>
              <select id="goal-account" name="accountId" className="field">
                <option value="">Sem conta específica</option>
                {data.accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="goal-color">
                  Cor
                </label>
                <input
                  id="goal-color"
                  type="color"
                  name="color"
                  defaultValue="#34d399"
                  className="field h-10 cursor-pointer p-1"
                />
              </div>
              <div>
                <label className="label" htmlFor="goal-icon">
                  Ícone
                </label>
                <select
                  id="goal-icon"
                  name="icon"
                  className="field"
                  defaultValue="piggy-bank"
                >
                  {CATEGORY_ICON_OPTIONS.map((icon) => (
                    <option key={icon} value={icon}>
                      {icon}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </FormDialog>
        ) : null}
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total reservado"
          value={formatBRL(data.totalSavedCents)}
          hint={`${data.items.length} reservas ativas`}
          icon={<PiggyBank className="h-4 w-4" />}
          tone="brand"
        />
        <StatCard
          label="Meta da casa"
          value={formatBRL(data.totalTargetCents)}
          hint="Soma de todos os objetivos"
          icon={<Target className="h-4 w-4" />}
          tone="brand"
        />
        <StatCard
          label="Aportes no mês"
          value={formatBRL(data.totalThisMonthCents)}
          hint={monthLabel(month)}
          icon={<CalendarDays className="h-4 w-4" />}
          tone="income"
        />
        <StatCard
          label="Progresso geral"
          value={formatPercent(
            data.totalTargetCents > 0
              ? data.totalSavedCents / data.totalTargetCents
              : 0,
          )}
          hint={
            data.totalTargetCents > 0
              ? `${formatBRL(Math.max(0, data.totalTargetCents - data.totalSavedCents))} restantes`
              : "Defina objetivos"
          }
          icon={<Landmark className="h-4 w-4" />}
          tone="income"
        />
      </div>

      {data.items.length === 0 ? (
        <Card className="mt-4">
          <EmptyState
            icon={<PiggyBank className="h-5 w-5" />}
            title="Nenhuma reserva criada"
            description="Comece pela reserva de emergência: três a seis meses de despesas guardados dão tranquilidade à família."
          />
        </Card>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {data.items.map((goal) => {
            const progress = goal.progress;
            return (
              <Card key={goal.id}>
                <SectionHeader
                  title={goal.name}
                  subtitle={
                    goal.account
                      ? `Vinculada a ${goal.account.name}`
                      : "Sem conta vinculada"
                  }
                  action={
                    <Badge tone={progress >= 1 ? "income" : "muted"}>
                      {formatPercent(progress)}
                    </Badge>
                  }
                />
                <div className="p-5">
                  <div className="flex items-start gap-3">
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                      style={{
                        backgroundColor: `${goal.color}1f`,
                        color: goal.color,
                      }}
                    >
                      <CategoryIcon name={goal.icon} className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-lg font-semibold tabular-nums text-fg">
                          {formatBRL(goal.savedCents)}
                        </p>
                        <p className="text-[11px] text-muted">
                          de {formatBRL(goal.targetCents)}
                        </p>
                      </div>
                      <Progress
                        value={progress}
                        tone={progress >= 1 ? "income" : "brand"}
                        className="mt-2"
                      />
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-muted">
                        <span className="text-income">
                          +{formatBRL(goal.thisMonthCents)} este mês
                        </span>
                        <span className="text-muted/40">·</span>
                        <span>
                          {goal.remainingCents > 0
                            ? `${formatBRL(goal.remainingCents)} para a meta`
                            : "Meta alcançada"}
                        </span>
                        {goal.targetDate ? (
                          <>
                            <span className="text-muted/40">·</span>
                            <span className="inline-flex items-center gap-1">
                              <CalendarDays className="h-3 w-3" />
                              {formatDateBR(goal.targetDate)}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl border border-line-soft bg-surface-2/40">
                    <div className="flex items-center justify-between border-b border-line-soft px-3 py-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                        Últimos aportes
                      </p>
                      <span className="text-[10px] text-muted">
                        {goal.contributions.length} registro
                        {goal.contributions.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    {goal.contributions.length === 0 ? (
                      <p className="px-3 py-4 text-center text-[11px] text-muted">
                        Nenhum aporte registrado ainda.
                      </p>
                    ) : (
                      <ul className="divide-y divide-line-soft">
                        {goal.contributions.slice(0, 4).map((contribution) => (
                          <li
                            key={contribution.id}
                            className="flex items-center gap-2 px-3 py-2"
                          >
                            <span className="text-[10px] tabular-nums text-muted">
                              {formatDateBR(contribution.date)}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-[11px] text-muted">
                              {contribution.note ?? "Aporte"}
                            </span>
                            <span className="text-[11px] font-medium tabular-nums text-income">
                              +{formatBRL(contribution.amountCents)}
                            </span>
                            {writable ? (
                              <form action={deleteContribution}>
                                <input
                                  type="hidden"
                                  name="id"
                                  value={contribution.id}
                                />
                                <SubmitButton
                                  className="rounded-md p-1 text-muted hover:text-expense"
                                  title="Remover aporte"
                                  pendingLabel=""
                                >
                                  <Trash2 className="h-3 w-3" />
                                </SubmitButton>
                              </form>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {writable ? (
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <FormDialog
                        trigger={
                          <>
                            <Plus className="h-3.5 w-3.5" /> Aportar
                          </>
                        }
                        title={`Aportar em ${goal.name}`}
                        description="Registre quanto a família separou para esta reserva."
                        action={contributeToGoal}
                        submitLabel="Registrar aporte"
                        triggerClassName="btn btn-primary px-3 py-1.5 text-xs"
                      >
                        <input type="hidden" name="goalId" value={goal.id} />
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="label" htmlFor={`amount-${goal.id}`}>
                              Valor
                            </label>
                            <input
                              id={`amount-${goal.id}`}
                              name="amount"
                              className="field"
                              placeholder="0,00"
                              inputMode="decimal"
                              required
                            />
                          </div>
                          <div>
                            <label className="label" htmlFor={`date-${goal.id}`}>
                              Data
                            </label>
                            <input
                              id={`date-${goal.id}`}
                              type="date"
                              name="date"
                              className="field"
                              defaultValue={todayKey()}
                              required
                            />
                          </div>
                        </div>
                        <div>
                          <label className="label" htmlFor={`note-${goal.id}`}>
                            Observação
                          </label>
                          <input
                            id={`note-${goal.id}`}
                            name="note"
                            className="field"
                            placeholder="Opcional"
                            maxLength={200}
                          />
                        </div>
                      </FormDialog>

                      <form action={archiveGoal}>
                        <input type="hidden" name="id" value={goal.id} />
                        <SubmitButton
                          className="btn btn-ghost px-3 py-1.5 text-xs"
                          pendingLabel="..."
                        >
                          Arquivar
                        </SubmitButton>
                      </form>
                    </div>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
