import "server-only";

/**
 * Cliente mínimo da API da Pluggy.
 *
 * O caminho suportado aqui é o **Meu Pluggy** (uso pessoal): o vínculo com o
 * banco é feito no Meu Pluggy e depois autorizado no Dashboard da Pluggy pelo
 * conector "MeuPluggy". O resultado é um `itemId` por banco, que guardamos em
 * `BankConnection`.
 *
 * Não usamos `GET /v2/items`: a listagem é opt-in e responde 403 no plano
 * gratuito/Meu Pluggy. O `itemId` é informado uma única vez ao conectar.
 */

const DEFAULT_BASE_URL = "https://api.pluggy.ai";
const API_KEY_TTL_MS = 110 * 60 * 1000; // a chave oficial dura 2h
const REQUEST_TIMEOUT_MS = 30_000;

export type PluggyItem = {
  id: string;
  status: string;
  executionStatus: string;
  error: { code?: string; message?: string } | null;
  connector: {
    id: number;
    name: string;
    imageUrl?: string;
    primaryColor?: string;
    isOpenFinance?: boolean;
  };
  lastUpdatedAt?: string | null;
  nextAutoSyncAt?: string | null;
  consentExpiresAt?: string | null;
  products?: string[];
};

export type PluggyAccount = {
  id: string;
  type: "BANK" | "CREDIT" | string;
  subtype: string;
  name: string;
  marketingName?: string | null;
  number?: string | null;
  balance: number;
  currencyCode: string;
  itemId: string;
  owner?: string | null;
  bankData?: { transferNumber?: string | null } | null;
  creditData?: {
    creditLimit?: number | null;
    availableCreditLimit?: number | null;
  } | null;
};

export type PluggyTransaction = {
  id: string;
  date: string;
  description: string;
  descriptionRaw?: string | null;
  amount: number;
  amountInAccountCurrency?: number | null;
  currencyCode?: string;
  status: "POSTED" | "PENDING" | string;
  type?: "DEBIT" | "CREDIT" | string;
  category?: string | null;
  operationType?: string | null;
  accountId: string;
  providerId?: string | null;
  createdAt?: string;
  updatedAt?: string;
  creditCardMetadata?: {
    installmentNumber?: number | null;
    totalInstallments?: number | null;
    billId?: string | null;
  } | null;
};

export type PluggyLoan = {
  id: string;
  itemId: string;
  productName: string;
  type?: string | null;
  kind?: string | null;
  contractAmount?: number | null;
  currencyCode?: string | null;
  installments?: {
    totalNumberOfInstallments?: number | null;
    contractRemainingNumber?: number | null;
    paidInstallments?: number | null;
    dueInstallments?: number | null;
  } | null;
  payments?: {
    contractOutstandingBalance?: number | null;
    releases?: {
      paidAmount?: number | null;
      paidDate?: string | null;
      isOverParcelPayment?: boolean | null;
    }[] | null;
  } | null;
};

type PluggyPage<T> = {
  results: T[];
  next: string | null;
};

type CachedApiKey = {
  key: string;
  expiresAt: number;
};

const globalForPluggy = globalThis as unknown as {
  pluggyApiKey?: CachedApiKey;
};

export class PluggyError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "PluggyError";
    this.status = status;
    this.code = code;
  }
}

function baseUrl() {
  return (process.env.PLUGGY_API_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
}

export function isPluggyConfigured() {
  return Boolean(
    process.env.PLUGGY_CLIENT_ID?.trim() &&
      process.env.PLUGGY_CLIENT_SECRET?.trim(),
  );
}

export function assertPluggyConfigured() {
  if (!isPluggyConfigured()) {
    throw new PluggyError(
      "Configure PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET no .env para conectar contas.",
      503,
      "NOT_CONFIGURED",
    );
  }
}

async function readError(response: Response) {
  let message: string | undefined;

  try {
    const body = (await response.json()) as {
      message?: string;
      codeDescription?: string;
      code?: string | number;
    };
    const detail =
      body.codeDescription ?? (body.code ? String(body.code) : undefined);
    message = body.message ?? detail;
  } catch {
    // resposta sem JSON (timeout, HTML de proxy etc.)
  }

  if (response.status === 429) {
    return "A Pluggy limitou as requisições. Tente novamente em instantes.";
  }
  if (response.status === 401 || response.status === 403) {
    return (
      message ??
      "Credenciais da Pluggy inválidas ou sem permissão para este recurso."
    );
  }
  return message ?? `A Pluggy respondeu ${response.status}.`;
}

async function createApiKey(): Promise<CachedApiKey> {
  assertPluggyConfigured();

  const response = await fetch(`${baseUrl()}/auth`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      clientId: process.env.PLUGGY_CLIENT_ID,
      clientSecret: process.env.PLUGGY_CLIENT_SECRET,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new PluggyError(
      await readError(response),
      response.status,
      "AUTH_FAILED",
    );
  }

  const body = (await response.json()) as { apiKey?: string };
  if (!body.apiKey) {
    throw new PluggyError(
      "A Pluggy não retornou uma chave de API.",
      502,
      "AUTH_FAILED",
    );
  }

  const entry = {
    key: body.apiKey,
    expiresAt: Date.now() + API_KEY_TTL_MS,
  };
  globalForPluggy.pluggyApiKey = entry;
  return entry;
}

async function getApiKey(force = false) {
  const cached = globalForPluggy.pluggyApiKey;
  if (!force && cached && cached.expiresAt > Date.now()) return cached.key;
  return (await createApiKey()).key;
}

/**
 * GET/POST autenticado. Renova a chave uma vez quando a Pluggy responde 401
 * (chave expirada ou revogada).
 */
export async function pluggyFetch<T>(
  path: string,
  init?: RequestInit,
  retry = true,
): Promise<T> {
  const key = await getApiKey();

  let response: Response;
  try {
    response = await fetch(`${baseUrl()}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        "X-API-KEY": key,
        ...init?.headers,
      },
      cache: "no-store",
      signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (cause) {
    if (cause instanceof Error && cause.name === "TimeoutError") {
      throw new PluggyError(
        "A Pluggy demorou demais para responder. Tente novamente.",
        504,
        "TIMEOUT",
      );
    }
    throw new PluggyError(
      "Não foi possível falar com a Pluggy. Verifique a conexão.",
      502,
      "NETWORK",
    );
  }

  if (response.status === 401 && retry) {
    await getApiKey(true);
    return pluggyFetch<T>(path, init, false);
  }

  if (!response.ok) {
    throw new PluggyError(await readError(response), response.status);
  }

  return (await response.json()) as T;
}

export function getPluggyItem(itemId: string) {
  return pluggyFetch<PluggyItem>(`/items/${encodeURIComponent(itemId)}`);
}

/**
 * Lista os itens da aplicação. Em alguns planos esse recurso é opt-in e
 * responde 403 (`LIST_ITEMS_FEATURE_NOT_ENABLED`); nesse caso a tela de
 * conexões continua funcionando com o `itemId` informado manualmente.
 */
export async function listPluggyItems(maxPages = 50): Promise<PluggyItem[]> {
  let path = "/v2/items";
  const items: PluggyItem[] = [];

  for (let page = 0; page < maxPages; page += 1) {
    const response = await pluggyFetch<PluggyPage<PluggyItem>>(path);
    items.push(...response.results);
    if (!response.next) break;
    path = `/v2/items${response.next}`;
  }

  return items;
}

export async function listPluggyAccounts(itemId: string) {
  const payload = await pluggyFetch<PluggyAccount[] | PluggyPage<PluggyAccount>>(
    `/accounts?itemId=${encodeURIComponent(itemId)}`,
  );
  return Array.isArray(payload) ? payload : payload.results;
}

export async function listPluggyLoans(itemId: string) {
  const payload = await pluggyFetch<
    PluggyLoan[] | { results: PluggyLoan[]; total?: number }
  >(`/loans?itemId=${encodeURIComponent(itemId)}`);
  return Array.isArray(payload) ? payload : payload.results;
}

function toDateParam(date: Date) {
  return date.toISOString().slice(0, 10);
}

export type TransactionQuery = {
  accountId: string;
  /** Primeira carga: filtra pela data da transação (yyyy-mm-dd). */
  dateFrom?: Date;
  dateTo?: Date;
  /** Sincronizações seguintes: pega o que chegou depois, mesmo com data antiga. */
  createdAtFrom?: Date;
  maxPages?: number;
};

/**
 * Percorre todas as páginas de `/v2/transactions` (500 por página).
 * O `next` já vem pronto para ser anexado ao path.
 */
export async function listPluggyTransactions(
  params: TransactionQuery,
): Promise<PluggyTransaction[]> {
  const query = new URLSearchParams({ accountId: params.accountId });

  if (params.createdAtFrom) {
    query.set("createdAtFrom", params.createdAtFrom.toISOString());
  } else if (params.dateFrom) {
    query.set("dateFrom", toDateParam(params.dateFrom));
  }
  if (params.dateTo) {
    query.set("dateTo", toDateParam(params.dateTo));
  }

  let path = `/v2/transactions?${query.toString()}`;
  const transactions: PluggyTransaction[] = [];
  const maxPages = params.maxPages ?? 200;

  for (let page = 0; page < maxPages; page += 1) {
    const response = await pluggyFetch<PluggyPage<PluggyTransaction>>(path);
    transactions.push(...response.results);
    if (!response.next) break;
    path = `/v2/transactions${response.next}`;
  }

  return transactions;
}
