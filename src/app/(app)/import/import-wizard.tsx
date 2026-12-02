"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import type { ImportPreview } from "@/lib/ingestion/service";
import { Badge, Card, SectionHeader } from "@/components/ui";
import { formatDateBR } from "@/lib/dates";
import { CATEGORY_KIND_LABEL } from "@/lib/labels";
import { formatBRL, formatBRLSigned } from "@/lib/money";

type AccountOption = {
  id: string;
  name: string;
  institution: string | null;
};

type CategoryOption = {
  id: string;
  name: string;
  kind: string;
};

type CommitResult = {
  batchId: string;
  imported: number;
  skipped: number;
  accountName: string;
};

const ACCEPT = ".ofx,.qfx,.csv,.txt,.json";

export function ImportWizard({
  accounts,
  categories,
  writable,
}: {
  accounts: AccountOption[];
  categories: CategoryOption[];
  writable: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [result, setResult] = useState<CommitResult | null>(null);

  const chosenRows = useMemo(
    () => (preview ? preview.rows.filter((row) => selected.has(row.index)) : []),
    [preview, selected],
  );

  const chosenTotalCents = useMemo(
    () => chosenRows.reduce((sum, row) => sum + row.amountCents, 0),
    [chosenRows],
  );

  const reset = () => {
    setPreview(null);
    setSelected(new Set());
    setOverrides({});
    setError(null);
    setResult(null);
    setFile(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const analyze = async () => {
    if (!writable) return;
    if (!accountId) {
      setError("Escolha a conta de destino antes de analisar.");
      return;
    }
    if (!file) {
      setError("Selecione um arquivo OFX ou CSV.");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const body = new FormData();
      body.set("accountId", accountId);
      body.set("file", file);

      const response = await fetch("/api/import/preview", {
        method: "POST",
        body,
      });
      const payload = (await response.json()) as ImportPreview & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Falha ao analisar o arquivo.");
      }

      setPreview(payload);
      setSelected(
        new Set(
          payload.rows
            .filter((row) => !row.duplicate)
            .map((row) => row.index),
        ),
      );
      setOverrides(
        Object.fromEntries(
          payload.rows.map((row) => [row.index, row.categoryId ?? ""]),
        ),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível analisar o arquivo.",
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleRow = (index: number) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const commit = async () => {
    if (!preview) return;
    if (chosenRows.length === 0) {
      setError("Selecione ao menos uma transação para importar.");
      return;
    }

    setCommitting(true);
    setError(null);

    try {
      const response = await fetch("/api/import/commit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          accountId: preview.accountId,
          filename: preview.filename,
          source: preview.source,
          rows: chosenRows.map((row) => ({
            postedAt: row.postedAt,
            amountCents: row.amountCents,
            description: row.description,
            externalId: row.externalId,
            categoryId: overrides[row.index] || null,
          })),
        }),
      });
      const payload = (await response.json()) as CommitResult & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Falha ao salvar a importação.");
      }

      setResult(payload);
      setPreview(null);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível salvar a importação.",
      );
    } finally {
      setCommitting(false);
    }
  };

  if (!writable) {
    return (
      <Card className="overflow-hidden">
        <SectionHeader title="Importar extrato" />
        <div className="p-6 text-center">
          <p className="text-sm font-medium text-fg">
            Seu perfil é somente leitura
          </p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-muted">
            Peça a um administrador ou membro da casa para importar extratos e
            lançar movimentações.
          </p>
        </div>
      </Card>
    );
  }

  if (result) {
    return (
      <Card className="overflow-hidden">
        <SectionHeader
          title="Importação concluída"
          subtitle={result.accountName}
        />
        <div className="p-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-income/15 text-income">
            <CheckCircle2 className="h-6 w-6" />
          </span>
          <p className="mt-3 text-sm font-semibold text-fg">
            {result.imported} transaç
            {result.imported === 1 ? "ão importada" : "ões importadas"}
          </p>
          <p className="mt-1 text-xs text-muted">
            {result.skipped > 0
              ? `${result.skipped} linha(s) ignorada(s) por duplicidade ou data inválida.`
              : "Nenhuma duplicidade encontrada."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={reset} className="btn btn-primary">
              <RefreshCw className="h-4 w-4" /> Importar outro arquivo
            </button>
            <button
              type="button"
              onClick={() => router.push("/transactions")}
              className="btn btn-ghost"
            >
              Ver transações
            </button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <SectionHeader
          title="Selecionar arquivo"
          subtitle="OFX, CSV, TXT ou JSON exportado pelo banco"
        />
        <div className="space-y-4 p-5">
          {accounts.length === 0 ? (
            <div className="rounded-xl border border-warn/25 bg-warn/10 px-3 py-2 text-xs text-warn">
              Cadastre uma conta antes de importar um extrato.
            </div>
          ) : (
            <div>
              <label className="label" htmlFor="import-account">
                Conta de destino
              </label>
              <select
                id="import-account"
                className="field"
                value={accountId}
                onChange={(event) => setAccountId(event.target.value)}
              >
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                    {account.institution ? ` · ${account.institution}` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="label" htmlFor="import-file">
              Arquivo do extrato
            </label>
            <label
              htmlFor="import-file"
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-surface-2/40 px-4 py-8 text-center transition hover:border-brand/60 hover:bg-surface-2/70"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand/15 text-brand">
                <FileUp className="h-5 w-5" />
              </span>
              <span className="text-xs font-medium text-fg">
                {file ? file.name : "Clique para escolher o arquivo"}
              </span>
              <span className="text-[10px] text-muted">
                OFX, QFX, CSV, TXT ou JSON · até 10 MB
              </span>
              <input
                id="import-file"
                ref={inputRef}
                type="file"
                accept={ACCEPT}
                className="sr-only"
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null);
                  setPreview(null);
                  setResult(null);
                  setError(null);
                }}
              />
            </label>
            {file ? (
              <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-muted">
                <span>
                  {(file.size / 1024).toFixed(0)} KB · {file.type || "arquivo"}
                </span>
                <button
                  type="button"
                  onClick={reset}
                  className="inline-flex items-center gap-1 text-muted hover:text-expense"
                >
                  <X className="h-3 w-3" /> Remover
                </button>
              </div>
            ) : null}
          </div>

          {error ? (
            <div className="flex items-start gap-2 rounded-xl border border-expense/25 bg-expense/10 px-3 py-2 text-xs text-expense">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={analyze}
              className="btn btn-primary"
              disabled={loading || !file || accounts.length === 0}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Analisando...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" /> Analisar extrato
                </>
              )}
            </button>
          </div>
        </div>
      </Card>

      {preview ? (
        <>
          <Card className="overflow-hidden">
            <SectionHeader
              title="Resumo do arquivo"
              subtitle={`${preview.adapterName} · ${preview.accountName}`}
              action={<Badge tone="brand">{preview.source}</Badge>}
            />
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
              <MiniStat label="Linhas" value={String(preview.summary.total)} />
              <MiniStat
                label="Novas"
                value={String(preview.summary.newCount)}
                tone="income"
              />
              <MiniStat
                label="Duplicadas"
                value={String(preview.summary.duplicates)}
                tone={preview.summary.duplicates > 0 ? "warn" : "muted"}
              />
              <MiniStat
                label="Período"
                value={
                  preview.periodStart && preview.periodEnd
                    ? `${formatDateBR(preview.periodStart)} – ${formatDateBR(preview.periodEnd)}`
                    : "—"
                }
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-line-soft px-4 py-2.5 text-[11px]">
              <span className="text-muted">Entradas</span>
              <span className="font-semibold text-income">
                {formatBRL(preview.summary.incomeCents)}
              </span>
              <span className="text-muted/40">·</span>
              <span className="text-muted">Saídas</span>
              <span className="font-semibold text-expense">
                {formatBRL(preview.summary.expenseCents)}
              </span>
              <span className="ml-auto text-muted">
                Conta: {preview.accountName}
              </span>
            </div>

            {preview.warnings.length > 0 ? (
              <div className="border-t border-line-soft px-4 py-3">
                <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-warn">
                  <AlertTriangle className="h-3 w-3" /> Avisos
                </p>
                <ul className="space-y-1 text-[10px] leading-relaxed text-muted">
                  {preview.warnings.map((warning) => (
                    <li key={warning}>· {warning}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>

          <Card className="overflow-hidden">
            <SectionHeader
              title="Conferir transações"
              subtitle="Desmarque o que não deve ser importado e ajuste as categorias"
              action={
                <Badge tone={chosenRows.length > 0 ? "income" : "muted"}>
                  {chosenRows.length} selecionadas
                </Badge>
              }
            />
            <div className="max-h-[520px] overflow-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="sticky top-0 z-10 bg-surface-2">
                  <tr className="border-b border-line">
                    <th className="table-head px-3 py-2 text-left">
                      <input
                        type="checkbox"
                        aria-label="Selecionar todas as novas"
                        checked={
                          preview.rows.filter((row) => !row.duplicate).length >
                            0 &&
                          chosenRows.length ===
                            preview.rows.filter((row) => !row.duplicate).length
                        }
                        onChange={(event) => {
                          const newRows = preview.rows.filter(
                            (row) => !row.duplicate,
                          );
                          setSelected(
                            event.target.checked
                              ? new Set(newRows.map((row) => row.index))
                              : new Set(),
                          );
                        }}
                      />
                    </th>
                    <th className="table-head px-3 py-2 text-left">Data</th>
                    <th className="table-head px-3 py-2 text-left">
                      Descrição
                    </th>
                    <th className="table-head px-3 py-2 text-left">
                      Categoria
                    </th>
                    <th className="table-head px-3 py-2 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {preview.rows.map((row) => (
                    <tr
                      key={row.index}
                      className={
                        row.duplicate
                          ? "opacity-45"
                          : selected.has(row.index)
                            ? "row-hover"
                            : "opacity-55"
                      }
                    >
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={selected.has(row.index)}
                          disabled={row.duplicate}
                          onChange={() => toggleRow(row.index)}
                          aria-label={`Selecionar ${row.description}`}
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-[11px] tabular-nums text-muted">
                        {formatDateBR(row.postedAt)}
                      </td>
                      <td className="max-w-[280px] px-3 py-2">
                        <p className="truncate text-xs text-fg">
                          {row.description}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          {row.duplicate ? (
                            <Badge tone="warn">Duplicada</Badge>
                          ) : null}
                          {row.suggestedByRule ? (
                            <Badge tone="brand">regra</Badge>
                          ) : null}
                          <span className="truncate font-mono text-[9px] text-muted/60">
                            {row.externalId}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          className="field max-w-[160px] py-1 text-[11px]"
                          value={overrides[row.index] ?? ""}
                          disabled={row.duplicate}
                          onChange={(event) =>
                            setOverrides((current) => ({
                              ...current,
                              [row.index]: event.target.value,
                            }))
                          }
                          aria-label="Categoria da linha"
                        >
                          <option value="">Sem categoria</option>
                          {categories.map((category) => (
                            <option key={category.id} value={category.id}>
                              {CATEGORY_KIND_LABEL[
                                category.kind as keyof typeof CATEGORY_KIND_LABEL
                              ] ?? category.kind}{" "}
                              · {category.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td
                        className={`whitespace-nowrap px-3 py-2 text-right text-xs font-semibold tabular-nums ${
                          row.amountCents >= 0 ? "text-income" : "text-expense"
                        }`}
                      >
                        {formatBRLSigned(row.amountCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-3 border-t border-line-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-muted">
                {chosenRows.length} de {preview.summary.newCount} novas · saldo
                selecionado{" "}
                <span
                  className={
                    chosenTotalCents >= 0 ? "text-income" : "text-expense"
                  }
                >
                  {formatBRLSigned(chosenTotalCents)}
                </span>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={reset}
                  className="btn btn-ghost"
                  disabled={committing}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={commit}
                  className="btn btn-primary"
                  disabled={committing || chosenRows.length === 0}
                >
                  {committing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Importando...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" /> Importar{" "}
                      {chosenRows.length}
                    </>
                  )}
                </button>
              </div>
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}

function MiniStat({
  label,
  value,
  tone = "muted",
}: {
  label: string;
  value: string;
  tone?: "muted" | "income" | "warn";
}) {
  const color =
    tone === "income"
      ? "text-income"
      : tone === "warn"
        ? "text-warn"
        : "text-fg";
  return (
    <div className="rounded-xl border border-line-soft bg-surface-2/40 px-3 py-2">
      <p className="text-[9px] uppercase tracking-wider text-muted">{label}</p>
      <p className={`mt-0.5 truncate text-sm font-semibold tabular-nums ${color}`}>
        {value}
      </p>
    </div>
  );
}
