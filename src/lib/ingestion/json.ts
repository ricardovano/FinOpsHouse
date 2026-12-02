import { parseAmountToCents } from "@/lib/money";
import { makeExternalId, normalizeForId } from "./ids";
import {
  IngestionError,
  periodOf,
  type ParseResult,
  type RawTransaction,
  type StatementAdapter,
} from "./types";

type JsonTransaction = {
  date?: string;
  postedAt?: string;
  amount?: number | string;
  amountCents?: number;
  description?: string;
  memo?: string;
  externalId?: string;
  id?: string;
  category?: string;
};

function parseJsonDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

/**
 * Adapter para payloads JSON normalizados. É o ponto de entrada para
 * integrações via API/MCP e Open Finance: basta mapear a resposta do provedor
 * para `{ date, amount, description, externalId, category? }`.
 */
export const jsonAdapter: StatementAdapter = {
  id: "json",
  name: "JSON (API / MCP / Open Finance)",
  description:
    "Payload JSON com lista de transações. Usado por integrações de API, MCP e agregadores de Open Finance.",
  extensions: [".json"],
  source: "API",
  accepts(input) {
    const name = input.filename.toLowerCase();
    if (name.endsWith(".json")) return true;
    const trimmed = input.content.trim();
    return trimmed.startsWith("[") || trimmed.startsWith("{");
  },
  parse(input) {
    let payload: unknown;
    try {
      payload = JSON.parse(input.content);
    } catch {
      throw new IngestionError("invalid", "O arquivo JSON não é válido.");
    }

    const list = Array.isArray(payload)
      ? payload
      : Array.isArray((payload as { transactions?: unknown }).transactions)
        ? (payload as { transactions: unknown[] }).transactions
        : null;

    if (!list) {
      throw new IngestionError(
        "invalid",
        "O JSON deve ser uma lista de transações ou um objeto com a chave `transactions`.",
      );
    }

    const warnings: string[] = [];
    const transactions: RawTransaction[] = [];

    list.forEach((item, index) => {
      const entry = item as JsonTransaction;
      const date = parseJsonDate(entry.date ?? entry.postedAt);
      const description = (entry.description ?? entry.memo ?? "").trim();
      const amountCents =
        typeof entry.amountCents === "number"
          ? Math.round(entry.amountCents)
          : parseAmountToCents(entry.amount ?? 0);

      if (!date) {
        warnings.push(`Item ${index + 1}: data ausente ou inválida.`);
        return;
      }
      if (!description) {
        warnings.push(`Item ${index + 1}: descrição ausente.`);
        return;
      }
      if (amountCents === 0) {
        warnings.push(`Item ${index + 1}: valor zero, ignorado.`);
        return;
      }

      transactions.push({
        postedAt: date,
        amountCents,
        description: description.slice(0, 200),
        externalId: entry.externalId ?? entry.id
          ? `api-${String(entry.externalId ?? entry.id).slice(0, 80)}`
          : makeExternalId("api", [
              date.toISOString().slice(0, 10),
              amountCents,
              normalizeForId(description),
              transactions.length,
            ]),
        categoryHint: entry.category?.trim() || undefined,
      });
    });

    if (transactions.length === 0) {
      throw new IngestionError(
        "empty",
        "Nenhuma transação válida encontrada no JSON.",
      );
    }

    const period = periodOf(transactions);
    return {
      adapterId: this.id,
      adapterName: this.name,
      source: this.source,
      transactions,
      warnings,
      periodStart: period.start,
      periodEnd: period.end,
    } satisfies ParseResult;
  },
};
