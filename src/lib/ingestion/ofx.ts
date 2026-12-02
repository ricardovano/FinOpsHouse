import { parseAmountToCents } from "@/lib/money";
import { makeExternalId, normalizeForId } from "./ids";
import {
  IngestionError,
  periodOf,
  type ParseResult,
  type RawTransaction,
  type StatementAdapter,
} from "./types";

function decodeEntities(value: string) {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .trim();
}

function getTag(block: string, tag: string): string | undefined {
  const match = new RegExp(`<${tag}>([^<\\r\\n]*)`, "i").exec(block);
  return match ? decodeEntities(match[1]) : undefined;
}

function parseOfxDate(value: string | undefined): Date | null {
  if (!value) return null;
  const match = /^(\d{4})(\d{2})(\d{2})/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return Number.isNaN(date.getTime()) ? null : date;
}

export const ofxAdapter: StatementAdapter = {
  id: "ofx",
  name: "OFX (Open Financial Exchange)",
  description:
    "Formato padrão exportado por Nubank, Itaú, Bradesco, Santander, Inter e a maioria dos bancos brasileiros.",
  extensions: [".ofx", ".qfx"],
  source: "OFX",
  accepts(input) {
    const name = input.filename.toLowerCase();
    if (name.endsWith(".ofx") || name.endsWith(".qfx")) return true;
    return /<OFX>|<STMTTRN>/i.test(input.content.slice(0, 4000));
  },
  parse(input) {
    const content = input.content;
    if (!/<OFX>|<STMTTRN>/i.test(content)) {
      throw new IngestionError(
        "invalid",
        "Arquivo não parece ser um OFX válido (tag <OFX> não encontrada).",
      );
    }

    const blocks =
      content.match(
        /<STMTTRN>([\s\S]*?)(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>|$)/gi,
      ) ?? [];

    if (blocks.length === 0) {
      throw new IngestionError(
        "empty",
        "Nenhuma transação (<STMTTRN>) encontrada no arquivo OFX.",
      );
    }

    const warnings: string[] = [];
    const transactions: RawTransaction[] = [];

    for (const rawBlock of blocks) {
      const block = rawBlock.replace(/<\/?STMTTRN>/gi, "");
      const date = parseOfxDate(getTag(block, "DTPOSTED"));
      const amountRaw = getTag(block, "TRNAMT")?.replace(/\u2212/g, "-");
      const amountCents = amountRaw ? parseAmountToCents(amountRaw) : 0;
      const memo = getTag(block, "MEMO") ?? getTag(block, "NAME");
      const fitId = getTag(block, "FITID");

      if (!date) {
        warnings.push("Uma transação sem data válida foi ignorada.");
        continue;
      }
      if (amountCents === 0) {
        warnings.push("Uma transação com valor zero foi ignorada.");
        continue;
      }

      const description = (memo || getTag(block, "TRNTYPE") || "Lançamento")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 200);

      const externalId = fitId
        ? `ofx-${fitId.slice(0, 80)}`
        : makeExternalId("ofx", [
            date.toISOString().slice(0, 10),
            amountCents,
            normalizeForId(description),
            transactions.length,
          ]);

      transactions.push({
        postedAt: date,
        amountCents,
        description,
        rawDescription: block.slice(0, 500),
        externalId,
      });
    }

    if (transactions.length === 0) {
      throw new IngestionError(
        "empty",
        "Não foi possível extrair transações válidas do OFX.",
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
