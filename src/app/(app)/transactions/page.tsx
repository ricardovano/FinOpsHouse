import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Search, Trash2 } from "lucide-react";
import { CategorySelect } from "./category-select";
import { FormDialog } from "@/components/form-dialog";
import { CategoryIcon } from "@/components/icons";
import { MonthPicker } from "@/components/month-picker";
import { SubmitButton } from "@/components/submit-button";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  SectionHeader,
} from "@/components/ui";
import { createTransaction, deleteTransaction } from "@/app/actions/transactions";
import { canWrite, requireUser } from "@/lib/auth";
import { formatDateShortBR, monthLabel, resolveMonth, todayKey } from "@/lib/dates";
import {
  getTransactionsPage,
  TRANSACTIONS_PAGE_SIZE,
  type TransactionKindFilter,
} from "@/lib/finance";
import { CATEGORY_KIND_LABEL } from "@/lib/labels";
import { formatBRL, formatBRLSigned } from "@/lib/money";
import { cn } from "@/lib/cn";

export const metadata = { title: "Transações" };

type SearchParams = Promise<{
  mes?: string | string[];
  conta?: string | string[];
  categoria?: string | string[];
  tipo?: string | string[];
  q?: string | string[];
  page?: string | string[];
}>;

const KIND_FILTERS: { value: TransactionKindFilter; label: string }[] = [
  { value: "all", label: "Todos os tipos" },
  { value: "expense", label: "Despesas" },
  { value: "income", label: "Receitas" },
  { value: "transfer", label: "Transferências" },
  { value: "uncategorized", label: "Sem categoria" },
];

function single(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const session = await requireUser();
  const params = await searchParams;

  const month = resolveMonth(single(params.mes));
  const accountId = single(params.conta) ?? "";
  const categoryId = single(params.categoria) ?? "";
  const q = (single(params.q) ?? "").trim();
  const rawKind = single(params.tipo) ?? "all";
  const kind = (KIND_FILTERS.some((item) => item.value === rawKind)
    ? rawKind
    : "all") as TransactionKindFilter;
  const requestedPage = Number(single(params.page) ?? "1");
  const page = Number.isFinite(requestedPage) ? Math.max(1, requestedPage) : 1;

  const data = await getTransactionsPage(session.user.householdId, {
    month,
    accountId: accountId || undefined,
    categoryId: categoryId || undefined,
    kind: kind === "all" ? undefined : kind,
    q: q || undefined,
    page,
  });
  const writable = canWrite(session.user.role);

  const baseParams = new URLSearchParams();
  baseParams.set("mes", month);
  if (accountId) baseParams.set("conta", accountId);
  if (categoryId) baseParams.set("categoria", categoryId);
  if (kind !== "all") baseParams.set("tipo", kind);
  if (q) baseParams.set("q", q);

  const hrefForPage = (target: number) => {
    const next = new URLSearchParams(baseParams.toString());
    next.set("page", String(target));
    return `/transactions?${next.toString()}`;
  };

  const from = data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const to = Math.min(data.total, data.page * data.pageSize);
  const hasFilters = Boolean(accountId || categoryId || q || kind !== "all");

  return (
    <div>
      <PageHeader
        title="Transações"
        subtitle={`${monthLabel(month)} · ${data.total} lançamento${data.total === 1 ? "" : "s"}`}
      >
        <MonthPicker month={month} label={monthLabel(month)} />
        {writable ? (
          <FormDialog
            trigger={
              <>
                <Plus className="h-4 w-4" /> Nova transação
              </>
            }
            title="Nova transação"
            description="Lance uma movimentação manual na conta escolhida."
            action={createTransaction}
            submitLabel="Salvar transação"
          >
            <div>
              <label className="label" htmlFor="tx-direction">
                Tipo
              </label>
              <select
                id="tx-direction"
                name="direction"
                className="field"
                defaultValue="expense"
              >
                <option value="expense">Despesa (saída)</option>
                <option value="income">Receita (entrada)</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="tx-description">
                Descrição
              </label>
              <input
                id="tx-description"
                name="description"
                className="field"
                placeholder="Ex.: Mercado do bairro"
                required
                maxLength={200}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="tx-amount">
                  Valor
                </label>
                <input
                  id="tx-amount"
                  name="amount"
                  className="field"
                  placeholder="0,00"
                  inputMode="decimal"
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="tx-date">
                  Data
                </label>
                <input
                  id="tx-date"
                  type="date"
                  name="date"
                  className="field"
                  defaultValue={todayKey()}
                  required
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="tx-account">
                Conta
              </label>
              <select id="tx-account" name="accountId" className="field" required>
                <option value="">Selecione</option>
                {data.accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="tx-category">
                Categoria
              </label>
              <select id="tx-category" name="categoryId" className="field">
                <option value="">Sem categoria</option>
                {data.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {CATEGORY_KIND_LABEL[category.kind]} · {category.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="tx-notes">
                Observações
              </label>
              <textarea
                id="tx-notes"
                name="notes"
                className="field min-h-20 resize-y"
                placeholder="Opcional"
                maxLength={500}
              />
            </div>
          </FormDialog>
        ) : null}
      </PageHeader>

      <Card className="mb-4">
        <form
          action="/transactions"
          method="get"
          className="flex flex-col gap-3 p-4 lg:flex-row lg:items-end"
        >
          <input type="hidden" name="mes" value={month} />
          <div className="min-w-0 flex-1">
            <label className="label" htmlFor="filter-q">
              Buscar
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                id="filter-q"
                name="q"
                defaultValue={q}
                className="field pl-9"
                placeholder="Descrição, conta ou observação"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:w-auto">
            <div>
              <label className="label" htmlFor="filter-account">
                Conta
              </label>
              <select
                id="filter-account"
                name="conta"
                defaultValue={accountId}
                className="field min-w-[150px]"
              >
                <option value="">Todas</option>
                {data.accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="filter-category">
                Categoria
              </label>
              <select
                id="filter-category"
                name="categoria"
                defaultValue={categoryId}
                className="field min-w-[150px]"
              >
                <option value="">Todas</option>
                {data.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="filter-kind">
                Tipo
              </label>
              <select
                id="filter-kind"
                name="tipo"
                defaultValue={kind}
                className="field min-w-[150px]"
              >
                {KIND_FILTERS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="btn btn-primary">
              Filtrar
            </button>
            {hasFilters ? (
              <Link
                href={`/transactions?mes=${month}`}
                className="btn btn-ghost text-xs"
              >
                Limpar
              </Link>
            ) : null}
          </div>
        </form>
      </Card>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone="income">
          Entradas {formatBRL(data.totals.incomeCents)}
        </Badge>
        <Badge tone="expense">
          Saídas {formatBRL(data.totals.expenseCents)}
        </Badge>
        <span className="text-[11px] text-muted">
          Exibindo {from}–{to} de {data.total}
        </span>
      </div>

      <Card className="overflow-hidden">
        <SectionHeader
          title="Lançamentos"
          subtitle="Ajuste a categoria direto na tabela"
        />
        {data.rows.length === 0 ? (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="Nenhuma transação encontrada"
            description={
              hasFilters
                ? "Tente remover alguns filtros ou escolher outro mês."
                : "Importe um extrato ou lance a primeira transação manual."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line-soft">
                  <th className="table-head px-4 py-2.5 text-left">Data</th>
                  <th className="table-head px-4 py-2.5 text-left">Descrição</th>
                  <th className="table-head px-4 py-2.5 text-left">Conta</th>
                  <th className="table-head px-4 py-2.5 text-left">Categoria</th>
                  <th className="table-head px-4 py-2.5 text-right">Valor</th>
                  {writable ? <th className="table-head px-4 py-2.5" /> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {data.rows.map((transaction) => {
                  const isTransfer =
                    transaction.category?.kind === "TRANSFER";
                  const positive = transaction.amountCents >= 0;
                  return (
                    <tr key={transaction.id} className="row-hover">
                      <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted">
                        {formatDateShortBR(transaction.postedAt)}
                      </td>
                      <td className="max-w-[280px] px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                            style={{
                              backgroundColor: transaction.category
                                ? `${transaction.category.color}1f`
                                : "rgba(100,116,139,0.16)",
                              color: transaction.category?.color ?? "#94a3b8",
                            }}
                          >
                            <CategoryIcon
                              name={transaction.category?.icon}
                              className="h-3.5 w-3.5"
                            />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-fg">
                              {transaction.description}
                            </p>
                            {transaction.notes ? (
                              <p className="truncate text-[10px] text-muted">
                                {transaction.notes}
                              </p>
                            ) : null}
                            {transaction.status === "PENDING" ? (
                              <span className="mt-0.5 inline-flex">
                                <Badge tone="warn">Pendente</Badge>
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">
                        {transaction.account.name}
                      </td>
                      <td className="px-4 py-3">
                        <CategorySelect
                          transactionId={transaction.id}
                          value={transaction.categoryId}
                          categories={data.categories}
                          disabled={!writable}
                        />
                      </td>
                      <td
                        className={cn(
                          "whitespace-nowrap px-4 py-3 text-right text-xs font-semibold tabular-nums",
                          isTransfer
                            ? "text-muted"
                            : positive
                              ? "text-income"
                              : "text-expense",
                        )}
                      >
                        {formatBRLSigned(transaction.amountCents)}
                      </td>
                      {writable ? (
                        <td className="px-4 py-3 text-right">
                          <form action={deleteTransaction}>
                            <input
                              type="hidden"
                              name="id"
                              value={transaction.id}
                            />
                            <SubmitButton
                              className="btn btn-ghost p-1.5 text-muted hover:text-expense"
                              title="Excluir transação"
                              pendingLabel="..."
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </SubmitButton>
                          </form>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {data.pageCount > 1 ? (
          <div className="flex items-center justify-between gap-3 border-t border-line-soft px-4 py-3">
            <span className="text-[11px] text-muted">
              Página {data.page} de {data.pageCount}
            </span>
            <div className="flex items-center gap-2">
              {data.page > 1 ? (
                <Link
                  href={hrefForPage(data.page - 1)}
                  className="btn btn-ghost px-2.5 py-1.5 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Anterior
                </Link>
              ) : (
                <span className="btn btn-ghost cursor-not-allowed px-2.5 py-1.5 text-xs opacity-40">
                  <ChevronLeft className="h-3.5 w-3.5" /> Anterior
                </span>
              )}
              {data.page < data.pageCount ? (
                <Link
                  href={hrefForPage(data.page + 1)}
                  className="btn btn-ghost px-2.5 py-1.5 text-xs"
                >
                  Próxima <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <span className="btn btn-ghost cursor-not-allowed px-2.5 py-1.5 text-xs opacity-40">
                  Próxima <ChevronRight className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="border-t border-line-soft px-4 py-2.5 text-[10px] text-muted">
            {TRANSACTIONS_PAGE_SIZE} lançamentos por página
          </div>
        )}
      </Card>
    </div>
  );
}
