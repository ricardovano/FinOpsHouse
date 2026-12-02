import { parseAmountToCents } from "@/lib/money";
import { makeExternalId, normalizeForId } from "./ids";
import {
  IngestionError,
  periodOf,
  type ParseResult,
  type RawTransaction,
  type StatementAdapter,
} from "./types";

type CsvRow = string[];

function detectDelimiter(content: string) {
  const sample = content.split(/\r?\n/).slice(0, 10).join("\n");
  const counts = [
    { delimiter: ";", count: (sample.match(/;/g) ?? []).length },
    { delimiter: ",", count: (sample.match(/,/g) ?? []).length },
    { delimiter: "\t", count: (sample.match(/\t/g) ?? []).length },
  ].sort((a, b) => b.count - a.count);
  return counts[0].count > 0 ? counts[0].delimiter : ";";
}

/** Parser de CSV com suporte a campos entre aspas e aspas escapadas (""). */
export function parseCsvRows(content: string, delimiter: string): CsvRow[] {
  const rows: CsvRow[] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const text = content.replace(/^\uFEFF/, "");

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field.trim());
      field = "";
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }

  row.push(field.trim());
  if (row.some((value) => value.length > 0)) rows.push(row);
  return rows;
}

function normalizeHeader(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const DATE_HEADERS = [
  "data",
  "date",
  "datalancamento",
  "datadalancamento",
  "datadacompra",
  "datadeposito",
  "datatransacao",
  "posteddate",
  "transactiondate",
  "competencia",
];

const DESCRIPTION_HEADERS = [
  "descricao",
  "description",
  "historico",
  "historic",
  "lancamento",
  "estabelecimento",
  "memo",
  "detalhes",
  "title",
  "name",
  "beneficiario",
  "favorecido",
];

const AMOUNT_HEADERS = [
  "valor",
  "amount",
  "value",
  "montante",
  "total",
  "valorliquido",
  "valortransacao",
];

const DEBIT_HEADERS = ["debito", "debit", "saida", "valorsaida", "valordebito"];
const CREDIT_HEADERS = ["credito", "credit", "entrada", "valorentrada", "valorcredito"];
const CATEGORY_HEADERS = ["categoria", "category", "classificacao"];

type ColumnMap = {
  headerIndex: number;
  date: number;
  description: number;
  amount: number | null;
  debit: number | null;
  credit: number | null;
  category: number | null;
};

function findColumn(headers: string[], candidates: string[]) {
  for (const candidate of candidates) {
    const index = headers.indexOf(candidate);
    if (index >= 0) return index;
  }
  for (const candidate of candidates) {
    const index = headers.findIndex((header) => header.startsWith(candidate));
    if (index >= 0) return index;
  }
  return -1;
}

function headerScore(headers: string[]) {
  return (
    (findColumn(headers, DATE_HEADERS) >= 0 ? 2 : 0) +
    (findColumn(headers, DESCRIPTION_HEADERS) >= 0 ? 2 : 0) +
    (findColumn(headers, AMOUNT_HEADERS) >= 0 ? 2 : 0) +
    (findColumn(headers, DEBIT_HEADERS) >= 0 ? 1 : 0) +
    (findColumn(headers, CREDIT_HEADERS) >= 0 ? 1 : 0) +
    (findColumn(headers, CATEGORY_HEADERS) >= 0 ? 1 : 0)
  );
}

function detectColumns(rows: CsvRow[]): ColumnMap | null {
  let best: ColumnMap | null = null;
  let bestScore = 0;

  for (let i = 0; i < Math.min(rows.length, 20); i += 1) {
    const headers = rows[i].map(normalizeHeader);
    const date = findColumn(headers, DATE_HEADERS);
    const description = findColumn(headers, DESCRIPTION_HEADERS);
    const amount = findColumn(headers, AMOUNT_HEADERS);
    const debit = findColumn(headers, DEBIT_HEADERS);
    const credit = findColumn(headers, CREDIT_HEADERS);
    const category = findColumn(headers, CATEGORY_HEADERS);

    if (date >= 0 && description >= 0 && (amount >= 0 || debit >= 0 || credit >= 0)) {
      const score = headerScore(headers);
      if (score > bestScore) {
        bestScore = score;
        best = {
          headerIndex: i,
          date,
          description,
          amount: amount >= 0 ? amount : null,
          debit: debit >= 0 ? debit : null,
          credit: credit >= 0 ? credit : null,
          category: category >= 0 ? category : null,
        };
      }
    }
  }

  return best;
}

function parseCsvDate(value: string): Date | null {
  const text = value.trim();
  if (!text) return null;

  let match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (match) {
    return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  }

  match = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/.exec(text);
  if (match) {
    const [, day, month, rawYear] = match;
    const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    const date = new Date(
      Date.UTC(Number(year), Number(month) - 1, Number(day)),
    );
    return Number.isNaN(date.getTime()) ? null : date;
  }

  return null;
}

export const csvAdapter: StatementAdapter = {
  id: "csv",
  name: "CSV / planilha",
  description:
    "Aceita extratos em CSV com colunas de data, descrição e valor (ou débito/crédito), inclusive separador ; e valores no formato brasileiro.",
  extensions: [".csv", ".txt"],
  source: "CSV",
  accepts(input) {
    const name = input.filename.toLowerCase();
    if (name.endsWith(".csv") || name.endsWith(".txt")) return true;
    return input.content.includes(";") || input.content.includes(",");
  },
  parse(input) {
    const delimiter = detectDelimiter(input.content);
    const rows = parseCsvRows(input.content, delimiter);
    if (rows.length === 0) {
      throw new IngestionError("empty", "O arquivo CSV está vazio.");
    }

    const columns = detectColumns(rows);
    if (!columns) {
      throw new IngestionError(
        "invalid",
        "Não encontrei as colunas obrigatórias. O CSV precisa ter data, descrição e valor (ou débito/crédito).",
      );
    }

    const warnings: string[] = [];
    const transactions: RawTransaction[] = [];
    const occurrences = new Map<string, number>();

    for (let i = columns.headerIndex + 1; i < rows.length; i += 1) {
      const row = rows[i];
      const rawDate = row[columns.date] ?? "";
      const description = (row[columns.description] ?? "")
        .replace(/\s+/g, " ")
        .trim();

      if (!rawDate && !description) continue;

      const date = parseCsvDate(rawDate);
      if (!date) {
        warnings.push(`Linha ${i + 1}: data inválida ("${rawDate}").`);
        continue;
      }
      if (!description) {
        warnings.push(`Linha ${i + 1}: descrição vazia.`);
        continue;
      }

      let amountCents = 0;

      if (columns.amount !== null) {
        const rawAmount = row[columns.amount] ?? "";
        amountCents = parseAmountToCents(rawAmount);
      } else {
        const debit = columns.debit !== null
          ? Math.abs(parseAmountToCents(row[columns.debit] ?? ""))
          : 0;
        const credit = columns.credit !== null
          ? Math.abs(parseAmountToCents(row[columns.credit] ?? ""))
          : 0;
        amountCents = credit - debit;
      }

      if (amountCents === 0) {
        warnings.push(`Linha ${i + 1}: valor zero ou inválido, ignorada.`);
        continue;
      }

      const baseKey = `${date.toISOString().slice(0, 10)}|${amountCents}|${normalizeForId(description)}`;
      const occurrence = (occurrences.get(baseKey) ?? 0) + 1;
      occurrences.set(baseKey, occurrence);

      transactions.push({
        postedAt: date,
        amountCents,
        description: description.slice(0, 200),
        externalId: makeExternalId("csv", [baseKey, occurrence]),
        categoryHint: columns.category !== null
          ? (row[columns.category] ?? "").trim() || undefined
          : undefined,
      });
    }

    if (transactions.length === 0) {
      throw new IngestionError(
        "empty",
        "Nenhuma linha válida foi encontrada no CSV. Verifique o formato das datas e valores.",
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
