import type { AccountType, ImportSource } from "@/generated/prisma/enums";

/** Transação normalizada, independente do formato de origem. */
export type RawTransaction = {
  postedAt: Date;
  /** Valor assinado em centavos: negativo = saída, positivo = entrada. */
  amountCents: number;
  description: string;
  rawDescription?: string;
  /** Identificador estável para deduplicação. */
  externalId: string;
  /** Nome de categoria vindo do arquivo, quando existir. */
  categoryHint?: string;
};

export type ParseResult = {
  adapterId: string;
  adapterName: string;
  source: ImportSource;
  transactions: RawTransaction[];
  warnings: string[];
  periodStart: Date | null;
  periodEnd: Date | null;
};

export type AdapterInput = {
  filename: string;
  content: string;
  accountType?: AccountType;
};

export interface StatementAdapter {
  id: string;
  name: string;
  description: string;
  extensions: string[];
  source: ImportSource;
  accepts(input: AdapterInput): boolean;
  parse(input: AdapterInput): ParseResult;
}

export class IngestionError extends Error {
  code: "unsupported" | "empty" | "invalid" | "too-large";

  constructor(code: IngestionError["code"], message: string) {
    super(message);
    this.name = "IngestionError";
    this.code = code;
  }
}

export function periodOf(transactions: RawTransaction[]) {
  if (transactions.length === 0) return { start: null, end: null };
  let start = transactions[0].postedAt;
  let end = transactions[0].postedAt;
  for (const tx of transactions) {
    if (tx.postedAt < start) start = tx.postedAt;
    if (tx.postedAt > end) end = tx.postedAt;
  }
  return { start, end };
}
