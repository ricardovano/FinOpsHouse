import {
  Archive,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  RotateCcw,
  Wallet,
} from "lucide-react";
import {
  createAccount,
  toggleAccountArchived,
  updateAccount,
} from "@/app/actions/accounts";
import { FormDialog } from "@/components/form-dialog";
import { SubmitButton } from "@/components/submit-button";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  SectionHeader,
  StatCard,
} from "@/components/ui";
import { canWrite, requireUser } from "@/lib/auth";
import { formatDateBR } from "@/lib/dates";
import { getAccountsData } from "@/lib/finance";
import {
  ACCOUNT_TYPE_LABEL,
  SOURCE_LABEL,
} from "@/lib/labels";
import { centsToInput, formatBRL } from "@/lib/money";
import type { AccountType } from "@/generated/prisma/enums";

export const metadata = { title: "Contas" };

const ACCOUNT_TYPES: AccountType[] = [
  "CHECKING",
  "SAVINGS",
  "CREDIT_CARD",
  "INVESTMENT",
  "CASH",
];

export default async function AccountsPage() {
  const session = await requireUser();
  const data = await getAccountsData(session.user.householdId);
  const writable = canWrite(session.user.role);

  return (
    <div>
      <PageHeader
        title="Contas"
        subtitle="Contas correntes, cartões, investimentos e carteira da casa"
      >
        {writable ? (
          <FormDialog
            trigger={
              <>
                <Plus className="h-4 w-4" /> Nova conta
              </>
            }
            title="Nova conta"
            description="Cadastre uma conta para importar extratos e acompanhar saldos."
            action={createAccount}
            submitLabel="Criar conta"
          >
            <div>
              <label className="label" htmlFor="acc-name">
                Nome
              </label>
              <input
                id="acc-name"
                name="name"
                className="field"
                placeholder="Ex.: Conta corrente"
                required
                maxLength={80}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="acc-institution">
                  Instituição
                </label>
                <input
                  id="acc-institution"
                  name="institution"
                  className="field"
                  placeholder="Ex.: Nubank"
                  maxLength={80}
                />
              </div>
              <div>
                <label className="label" htmlFor="acc-type">
                  Tipo
                </label>
                <select id="acc-type" name="type" className="field">
                  {ACCOUNT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {ACCOUNT_TYPE_LABEL[type]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="acc-opening">
                  Saldo inicial
                </label>
                <input
                  id="acc-opening"
                  name="openingBalance"
                  className="field"
                  placeholder="0,00"
                  inputMode="decimal"
                  defaultValue="0,00"
                />
              </div>
              <div>
                <label className="label" htmlFor="acc-color">
                  Cor
                </label>
                <input
                  id="acc-color"
                  type="color"
                  name="color"
                  defaultValue="#38bdf8"
                  className="field h-10 cursor-pointer p-1"
                />
              </div>
            </div>
          </FormDialog>
        ) : null}
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Saldo total"
          value={formatBRL(data.totalBalanceCents)}
          hint="Contas correntes, poupança e carteira"
          icon={<Wallet className="h-4 w-4" />}
          tone="brand"
        />
        <StatCard
          label="Dívida do cartão"
          value={formatBRL(Math.abs(data.creditCardDebtCents))}
          hint="Somatório das faturas em aberto"
          icon={<CreditCard className="h-4 w-4" />}
          tone={data.creditCardDebtCents < 0 ? "expense" : "income"}
        />
        <StatCard
          label="Contas cadastradas"
          value={data.items.filter((account) => !account.archived).length}
          hint={`${data.items.filter((account) => account.archived).length} arquivadas`}
          icon={<Landmark className="h-4 w-4" />}
          tone="muted"
        />
      </div>

      {data.items.length === 0 ? (
        <Card className="mt-4">
          <EmptyState
            icon={<Wallet className="h-5 w-5" />}
            title="Nenhuma conta cadastrada"
            description="Adicione a primeira conta para começar a importar extratos e acompanhar o saldo."
          />
        </Card>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.items.map((account) => (
            <Card
              key={account.id}
              className={account.archived ? "opacity-60" : undefined}
            >
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: `${account.color}1f`,
                        color: account.color,
                      }}
                    >
                      {account.type === "CREDIT_CARD" ? (
                        <CreditCard className="h-5 w-5" />
                      ) : (
                        <Landmark className="h-5 w-5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-fg">
                        {account.name}
                      </p>
                      <p className="truncate text-[11px] text-muted">
                        {account.institution ?? "Sem instituição"}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge tone="muted">
                      {ACCOUNT_TYPE_LABEL[account.type]}
                    </Badge>
                    {account.archived ? (
                      <Badge tone="warn">Arquivada</Badge>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4">
                  <p className="text-[10px] uppercase tracking-wider text-muted">
                    Saldo atual
                  </p>
                  <p
                    className={`mt-0.5 text-xl font-semibold tabular-nums ${
                      account.balanceCents < 0 ? "text-expense" : "text-fg"
                    }`}
                  >
                    {formatBRL(account.balanceCents)}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted">
                    <span>
                      {account.transactionCount} transaç
                      {account.transactionCount === 1 ? "ão" : "ões"}
                    </span>
                    {account.lastTransactionAt ? (
                      <>
                        <span className="text-muted/40">·</span>
                        <span>
                          Última em {formatDateBR(account.lastTransactionAt)}
                        </span>
                      </>
                    ) : null}
                    {account.lastImportAt ? (
                      <>
                        <span className="text-muted/40">·</span>
                        <span>
                          Importada em {formatDateBR(account.lastImportAt)}
                        </span>
                      </>
                    ) : null}
                    {account.externalBalanceAt ? (
                      <>
                        <span className="text-muted/40">·</span>
                        <span>
                          Saldo do banco em{" "}
                          {formatDateBR(account.externalBalanceAt)}
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>

                {writable ? (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <FormDialog
                      trigger={
                        <>
                          <Pencil className="h-3.5 w-3.5" /> Editar
                        </>
                      }
                      title={`Editar ${account.name}`}
                      description="Atualize os dados da conta. O saldo inicial não recalcula transações já importadas."
                      action={updateAccount}
                      submitLabel="Salvar alterações"
                      triggerClassName="btn btn-ghost px-2.5 py-1.5 text-xs"
                    >
                      <input type="hidden" name="id" value={account.id} />
                      <div>
                        <label className="label" htmlFor={`name-${account.id}`}>
                          Nome
                        </label>
                        <input
                          id={`name-${account.id}`}
                          name="name"
                          className="field"
                          defaultValue={account.name}
                          required
                          maxLength={80}
                        />
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            className="label"
                            htmlFor={`institution-${account.id}`}
                          >
                            Instituição
                          </label>
                          <input
                            id={`institution-${account.id}`}
                            name="institution"
                            className="field"
                            defaultValue={account.institution ?? ""}
                            maxLength={80}
                          />
                        </div>
                        <div>
                          <label
                            className="label"
                            htmlFor={`type-${account.id}`}
                          >
                            Tipo
                          </label>
                          <select
                            id={`type-${account.id}`}
                            name="type"
                            className="field"
                            defaultValue={account.type}
                          >
                            {ACCOUNT_TYPES.map((type) => (
                              <option key={type} value={type}>
                                {ACCOUNT_TYPE_LABEL[type]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            className="label"
                            htmlFor={`opening-${account.id}`}
                          >
                            Saldo inicial
                          </label>
                          <input
                            id={`opening-${account.id}`}
                            name="openingBalance"
                            className="field"
                            defaultValue={centsToInput(
                              account.openingBalanceCents,
                            )}
                            inputMode="decimal"
                          />
                        </div>
                        <div>
                          <label
                            className="label"
                            htmlFor={`color-${account.id}`}
                          >
                            Cor
                          </label>
                          <input
                            id={`color-${account.id}`}
                            type="color"
                            name="color"
                            defaultValue={account.color}
                            className="field h-10 cursor-pointer p-1"
                          />
                        </div>
                      </div>
                    </FormDialog>

                    <form action={toggleAccountArchived}>
                      <input type="hidden" name="id" value={account.id} />
                      <SubmitButton
                        className="btn btn-ghost px-2.5 py-1.5 text-xs"
                        pendingLabel="..."
                      >
                        {account.archived ? (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" /> Reativar
                          </>
                        ) : (
                          <>
                            <Archive className="h-3.5 w-3.5" /> Arquivar
                          </>
                        )}
                      </SubmitButton>
                    </form>
                  </div>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card className="mt-4 overflow-hidden">
        <SectionHeader
          title="Histórico de importações"
          subtitle="Últimos arquivos processados pela casa"
        />
        {data.importBatches.length === 0 ? (
          <EmptyState
            icon={<Archive className="h-5 w-5" />}
            title="Nenhuma importação ainda"
            description="Importe um OFX ou CSV para ver o histórico aqui."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line-soft">
                  <th className="table-head px-4 py-2.5 text-left">Arquivo</th>
                  <th className="table-head px-4 py-2.5 text-left">Conta</th>
                  <th className="table-head px-4 py-2.5 text-left">Origem</th>
                  <th className="table-head px-4 py-2.5 text-right">
                    Importadas
                  </th>
                  <th className="table-head px-4 py-2.5 text-right">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {data.importBatches.map((batch) => (
                  <tr key={batch.id} className="row-hover">
                    <td className="max-w-[260px] truncate px-4 py-2.5 text-xs text-fg">
                      {batch.filename ?? "Importação sem arquivo"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted">
                      {batch.account.name}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <Badge tone="muted">{SOURCE_LABEL[batch.source]}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs tabular-nums text-muted">
                      <span className="text-income">{batch.rowsImported}</span>{" "}
                      / {batch.rowsTotal}
                      {batch.rowsSkipped > 0
                        ? ` · ${batch.rowsSkipped} ignoradas`
                        : ""}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs tabular-nums text-muted">
                      {formatDateBR(batch.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
