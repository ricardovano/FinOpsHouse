import { csvAdapter } from "./csv";
import { jsonAdapter } from "./json";
import { ofxAdapter } from "./ofx";
import {
  IngestionError,
  type AdapterInput,
  type ParseResult,
  type StatementAdapter,
} from "./types";

export const statementAdapters: StatementAdapter[] = [
  ofxAdapter,
  csvAdapter,
  jsonAdapter,
];

export function detectAdapter(input: AdapterInput): StatementAdapter {
  const filename = input.filename.toLowerCase();
  const byExtension = statementAdapters.find((adapter) =>
    adapter.extensions.some((extension) => filename.endsWith(extension)),
  );
  if (byExtension) return byExtension;

  const byContent = statementAdapters.find((adapter) => adapter.accepts(input));
  if (byContent) return byContent;

  throw new IngestionError(
    "unsupported",
    "Formato não suportado. Envie um arquivo .ofx, .csv ou .json.",
  );
}

export function parseStatement(input: AdapterInput): ParseResult {
  const adapter = detectAdapter(input);
  const result = adapter.parse(input);

  if (result.transactions.length > 5000) {
    throw new IngestionError(
      "too-large",
      "O arquivo tem mais de 5.000 transações. Divida o extrato em períodos menores.",
    );
  }

  return result;
}

export { IngestionError };
