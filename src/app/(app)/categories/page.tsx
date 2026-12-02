import { Archive, Plus, Tags, Trash2, Wand2 } from "lucide-react";
import {
  createCategory,
  createRule,
  deleteRule,
  toggleCategoryArchived,
  toggleRule,
} from "@/app/actions/categories";
import { FormDialog } from "@/components/form-dialog";
import { CategoryIcon, CATEGORY_ICON_OPTIONS } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  SectionHeader,
} from "@/components/ui";
import { canWrite, requireUser } from "@/lib/auth";
import { currentMonthKey, monthLabel } from "@/lib/dates";
import { getCategoriesData } from "@/lib/finance";
import { CATEGORY_KIND_LABEL } from "@/lib/labels";
import { formatBRL } from "@/lib/money";
import type { CategoryKind } from "@/generated/prisma/enums";

export const metadata = { title: "Categorias" };

const KINDS: CategoryKind[] = ["EXPENSE", "INCOME", "TRANSFER"];

const MATCH_LABEL: Record<string, string> = {
  CONTAINS: "Contém",
  STARTS_WITH: "Começa com",
  REGEX: "Regex",
};

const KIND_TONE: Record<CategoryKind, "expense" | "income" | "muted"> = {
  EXPENSE: "expense",
  INCOME: "income",
  TRANSFER: "muted",
};

export default async function CategoriesPage() {
  const session = await requireUser();
  const month = currentMonthKey();
  const data = await getCategoriesData(session.user.householdId, month);
  const writable = canWrite(session.user.role);

  const budgetByCategory = new Map(
    data.budgets.map((budget) => [budget.categoryId, budget.limitCents]),
  );

  const activeCategories = data.categories.filter(
    (category) => !category.archived,
  );
  const activeRules = data.rules.filter((rule) => rule.enabled).length;
  const ruleCategories = data.categories.filter(
    (category) => !category.archived && category.kind !== "TRANSFER",
  );

  return (
    <div>
      <PageHeader
        title="Categorias e regras"
        subtitle="Organize os gastos e automatize a categorização das importações"
      >
        {writable ? (
          <FormDialog
            trigger={
              <>
                <Plus className="h-4 w-4" /> Nova categoria
              </>
            }
            title="Nova categoria"
            description="Categorias separam despesas, receitas e transferências nos relatórios."
            action={createCategory}
            submitLabel="Criar categoria"
          >
            <div>
              <label className="label" htmlFor="cat-name">
                Nome
              </label>
              <input
                id="cat-name"
                name="name"
                className="field"
                placeholder="Ex.: Mercado"
                required
                maxLength={60}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="cat-kind">
                  Tipo
                </label>
                <select id="cat-kind" name="kind" className="field">
                  {KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {CATEGORY_KIND_LABEL[kind]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="cat-color">
                  Cor
                </label>
                <input
                  id="cat-color"
                  type="color"
                  name="color"
                  defaultValue="#94a3b8"
                  className="field h-10 cursor-pointer p-1"
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="cat-icon">
                Ícone
              </label>
              <select id="cat-icon" name="icon" className="field" defaultValue="circle">
                {CATEGORY_ICON_OPTIONS.map((icon) => (
                  <option key={icon} value={icon}>
                    {icon}
                  </option>
                ))}
              </select>
            </div>
          </FormDialog>
        ) : null}
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone="muted">{activeCategories.length} categorias ativas</Badge>
        <Badge tone="brand">{activeRules} regras ativas</Badge>
        <Badge tone="muted">Orçamento de {monthLabel(month).toLowerCase()}</Badge>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-4">
          {KINDS.map((kind) => {
            const categories = data.categories.filter(
              (category) => category.kind === kind,
            );
            if (categories.length === 0) return null;
            return (
              <Card key={kind} className="overflow-hidden">
                <SectionHeader
                  title={CATEGORY_KIND_LABEL[kind]}
                  subtitle={`${categories.filter((category) => !category.archived).length} ativas`}
                  action={<Badge tone={KIND_TONE[kind]}>{categories.length}</Badge>}
                />
                <ul className="divide-y divide-line-soft">
                  {categories.map((category) => {
                    const limit = budgetByCategory.get(category.id);
                    return (
                      <li
                        key={category.id}
                        className={`flex items-center gap-3 px-4 py-3 ${
                          category.archived ? "opacity-50" : ""
                        }`}
                      >
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                          style={{
                            backgroundColor: `${category.color}1f`,
                            color: category.color,
                          }}
                        >
                          <CategoryIcon
                            name={category.icon}
                            className="h-4 w-4"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-fg">
                            {category.name}
                          </p>
                          <p className="text-[10px] text-muted">
                            {category._count.transactions} transaç
                            {category._count.transactions === 1 ? "ão" : "ões"}
                            {kind === "EXPENSE" && limit
                              ? ` · limite de ${formatBRL(limit)}`
                              : ""}
                          </p>
                        </div>
                        {category.archived ? (
                          <Badge tone="warn">Arquivada</Badge>
                        ) : null}
                        {writable ? (
                          <form action={toggleCategoryArchived}>
                            <input
                              type="hidden"
                              name="id"
                              value={category.id}
                            />
                            <SubmitButton
                              className="btn btn-ghost p-1.5 text-muted"
                              title={
                                category.archived
                                  ? "Reativar categoria"
                                  : "Arquivar categoria"
                              }
                              pendingLabel="..."
                            >
                              {category.archived ? (
                                <Archive className="h-3.5 w-3.5 rotate-180" />
                              ) : (
                                <Archive className="h-3.5 w-3.5" />
                              )}
                            </SubmitButton>
                          </form>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            );
          })}
        </div>

        <Card className="overflow-hidden self-start">
          <SectionHeader
            title="Regras de categorização"
            subtitle="Aplicadas automaticamente na importação"
            action={
              writable ? (
                <FormDialog
                  trigger={
                    <>
                      <Plus className="h-3.5 w-3.5" /> Nova regra
                    </>
                  }
                  title="Nova regra"
                  description="Quando a descrição combinar, a transação recebe a categoria indicada."
                  action={createRule}
                  submitLabel="Criar regra"
                  triggerClassName="btn btn-ghost px-2.5 py-1.5 text-xs"
                >
                  <div>
                    <label className="label" htmlFor="rule-pattern">
                      Texto ou expressão
                    </label>
                    <input
                      id="rule-pattern"
                      name="pattern"
                      className="field font-mono text-xs"
                      placeholder="Ex.: ifood"
                      required
                      maxLength={120}
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="label" htmlFor="rule-match">
                        Correspondência
                      </label>
                      <select
                        id="rule-match"
                        name="matchType"
                        className="field"
                        defaultValue="CONTAINS"
                      >
                        <option value="CONTAINS">Contém</option>
                        <option value="STARTS_WITH">Começa com</option>
                        <option value="REGEX">Expressão regular</option>
                      </select>
                    </div>
                    <div>
                      <label className="label" htmlFor="rule-priority">
                        Prioridade
                      </label>
                      <input
                        id="rule-priority"
                        name="priority"
                        type="number"
                        min={1}
                        max={999}
                        defaultValue={100}
                        className="field"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="label" htmlFor="rule-category">
                      Categoria
                    </label>
                    <select
                      id="rule-category"
                      name="categoryId"
                      className="field"
                      required
                    >
                      <option value="">Selecione</option>
                      {ruleCategories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {CATEGORY_KIND_LABEL[category.kind]} · {category.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </FormDialog>
              ) : null
            }
          />
          {data.rules.length === 0 ? (
            <EmptyState
              icon={<Wand2 className="h-5 w-5" />}
              title="Nenhuma regra criada"
              description="Regras economizam tempo: a importação já chega categorizada."
              action={
                <span className="text-[11px] text-muted">
                  Use a regra padrão de exemplo: “ifood” → Restaurantes.
                </span>
              }
            />
          ) : (
            <ul className="divide-y divide-line-soft">
              {data.rules.map((rule) => (
                <li
                  key={rule.id}
                  className={`px-4 py-3 ${rule.enabled ? "" : "opacity-50"}`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: `${rule.category.color}1f`,
                        color: rule.category.color,
                      }}
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-[11px] text-fg">
                        {rule.pattern}
                      </p>
                      <p className="mt-0.5 text-[10px] text-muted">
                        {MATCH_LABEL[rule.matchType]} · prioridade{" "}
                        {rule.priority} · {rule.category.name}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {writable ? (
                        <>
                          <form action={toggleRule}>
                            <input type="hidden" name="id" value={rule.id} />
                            <SubmitButton
                              className="btn btn-ghost px-2 py-1 text-[10px]"
                              title={
                                rule.enabled ? "Desativar regra" : "Ativar regra"
                              }
                              pendingLabel="..."
                            >
                              {rule.enabled ? "Ativa" : "Inativa"}
                            </SubmitButton>
                          </form>
                          <form action={deleteRule}>
                            <input type="hidden" name="id" value={rule.id} />
                            <SubmitButton
                              className="rounded-md p-1 text-muted hover:text-expense"
                              title="Excluir regra"
                              pendingLabel=""
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </SubmitButton>
                          </form>
                        </>
                      ) : (
                        <Badge tone={rule.enabled ? "income" : "muted"}>
                          {rule.enabled ? "Ativa" : "Inativa"}
                        </Badge>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-line-soft px-4 py-3 text-[10px] leading-relaxed text-muted">
            <Tags className="mr-1 inline h-3 w-3" />
            As regras são avaliadas da menor para a maior prioridade. A primeira
            que combinar define a categoria da transação importada.
          </div>
        </Card>
      </div>
    </div>
  );
}
