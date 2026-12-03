import assert from "node:assert/strict";
import test from "node:test";
import type { PluggyAccount, PluggyTransaction } from "./client";
import {
  mapCategoryHint,
  mapPluggyAccountType,
  mapPluggyAmountCents,
  mapPluggyBalanceCents,
  mapPluggyDate,
  mapPluggyTransaction,
} from "./map";

function account(overrides: Partial<PluggyAccount> = {}): PluggyAccount {
  return {
    id: "account-1",
    type: "BANK",
    subtype: "CHECKING_ACCOUNT",
    name: "Conta corrente",
    balance: 1209.5,
    currencyCode: "BRL",
    itemId: "item-1",
    ...overrides,
  };
}

function transaction(
  overrides: Partial<PluggyTransaction> = {},
): PluggyTransaction {
  return {
    id: "tx-1",
    date: "2026-11-20T00:00:00.000Z",
    description: "Mercado do bairro",
    amount: -45.9,
    status: "POSTED",
    accountId: "account-1",
    ...overrides,
  };
}

test("mapPluggyDate preserva o dia da instituição", () => {
  const date = mapPluggyDate("2026-11-20T00:00:00.000Z");
  assert.ok(date);
  assert.equal(date.toISOString(), "2026-11-20T00:00:00.000Z");
  assert.equal(mapPluggyDate("20/11/2026"), null);
});

test("conta bancária mantém o sinal; cartão inverte a compra", () => {
  assert.equal(mapPluggyAmountCents(-45.9, "CHECKING"), -4590);
  assert.equal(mapPluggyAmountCents(2500, "CHECKING"), 250000);
  assert.equal(mapPluggyAmountCents(45.9, "CREDIT_CARD"), -4590);
  assert.equal(mapPluggyAmountCents(-300, "CREDIT_CARD"), 30000);
});

test("saldo do cartão é dívida (negativo); conta bancária mantém o valor", () => {
  assert.equal(mapPluggyBalanceCents(account()), 120950);
  assert.equal(
    mapPluggyBalanceCents(account({ type: "CREDIT", balance: 142.41 })),
    -14241,
  );
  assert.equal(
    mapPluggyBalanceCents(account({ type: "CREDIT", balance: -142.41 })),
    -14241,
  );
});

test("tipo da conta Pluggy vira AccountType local", () => {
  assert.equal(mapPluggyAccountType(account()), "CHECKING");
  assert.equal(
    mapPluggyAccountType(account({ subtype: "SAVINGS_ACCOUNT" })),
    "SAVINGS",
  );
  assert.equal(mapPluggyAccountType(account({ type: "CREDIT" })), "CREDIT_CARD");
});

test("transação mapeada usa centavos, externalId e status", () => {
  const row = mapPluggyTransaction(transaction(), "CHECKING");
  assert.ok(row);
  assert.equal(row.amountCents, -4590);
  assert.equal(row.externalId, "pluggy-tx-1");
  assert.equal(row.postedAt.toISOString(), "2026-11-20T00:00:00.000Z");
  assert.equal(row.status, "POSTED");
  assert.equal(row.description, "Mercado do bairro");
});

test("PENDING é preservado no mapeamento", () => {
  const row = mapPluggyTransaction(
    transaction({ status: "PENDING" }),
    "CREDIT_CARD",
  );
  assert.ok(row);
  assert.equal(row.status, "PENDING");
});

test("transação inválida é descartada", () => {
  assert.equal(
    mapPluggyTransaction(transaction({ date: "invalida" }), "CHECKING"),
    null,
  );
  assert.equal(
    mapPluggyTransaction(transaction({ amount: 0 }), "CHECKING"),
    null,
  );
  assert.equal(
    mapPluggyTransaction(transaction({ description: "   " }), "CHECKING"),
    null,
  );
});

test("descrição cai para descriptionRaw quando necessário", () => {
  const row = mapPluggyTransaction(
    transaction({ description: "", descriptionRaw: "PIX ENVIADO JOAO" }),
    "CHECKING",
  );
  assert.ok(row);
  assert.equal(row.description, "PIX ENVIADO JOAO");
});

test("categorias conhecidas são traduzidas e desconhecidas ignoradas", () => {
  assert.equal(mapCategoryHint("Transfer"), "Transferência entre contas");
  assert.equal(mapCategoryHint("Groceries"), "Mercado");
  assert.equal(mapCategoryHint("Categoria Nova"), undefined);
  assert.equal(mapCategoryHint(null), undefined);
});

test("pagamento de fatura vira sugestão de transferência", () => {
  const row = mapPluggyTransaction(
    transaction({
      description: "Pagamento de fatura Fatura Paga",
      category: null,
      operationType: "PAGAMENTO_FATURA",
    }),
    "CHECKING",
  );
  assert.ok(row);
  assert.equal(row.categoryHint, "Pagamento de fatura");
});
