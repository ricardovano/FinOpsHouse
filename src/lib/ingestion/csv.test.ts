import assert from "node:assert/strict";
import test from "node:test";
import { csvAdapter, parseCsvRows } from "./csv";
import { IngestionError } from "./types";

test("parseCsvRows respeita aspas, delimitador e aspas escapadas", () => {
  assert.deepEqual(parseCsvRows('a;"b;c";d', ";"), [["a", "b;c", "d"]]);
  assert.deepEqual(parseCsvRows('"a""b",c', ","), [['a"b', "c"]]);
  assert.deepEqual(parseCsvRows("\uFEFFa;b\r\nc;d\r\n", ";"), [
    ["a", "b"],
    ["c", "d"],
  ]);
});

test("csvAdapter lê valores brasileiros e categoria", () => {
  const content = [
    "Data;Descrição;Valor;Categoria",
    "15/01/2026;Pão de Açúcar;-1.234,56;Mercado",
    "20/01/2026;Salário;5.000,00;Salário",
  ].join("\n");

  const result = csvAdapter.parse({ filename: "extrato.csv", content });
  assert.equal(result.source, "CSV");
  assert.equal(result.transactions.length, 2);

  const [expense, income] = result.transactions;
  assert.equal(expense.amountCents, -123456);
  assert.equal(expense.description, "Pão de Açúcar");
  assert.equal(expense.categoryHint, "Mercado");
  assert.equal(expense.postedAt.toISOString(), "2026-01-15T00:00:00.000Z");
  assert.equal(income.amountCents, 500000);
  assert.equal(result.periodStart?.toISOString(), "2026-01-15T00:00:00.000Z");
  assert.equal(result.periodEnd?.toISOString(), "2026-01-20T00:00:00.000Z");
});

test("csvAdapter suporta colunas de débito e crédito", () => {
  const content = [
    "Data;Descricao;Debito;Credito",
    "10/01/2026;Mercado;45,90;",
    "12/01/2026;Salario;;2000,00",
  ].join("\n");

  const result = csvAdapter.parse({ filename: "extrato.csv", content });
  assert.equal(result.transactions.length, 2);
  assert.equal(result.transactions[0].amountCents, -4590);
  assert.equal(result.transactions[1].amountCents, 200000);
});

test("csvAdapter gera identificadores distintos para linhas repetidas", () => {
  const content = [
    "Data;Descricao;Valor",
    "10/01/2026;Cafe;10,00",
    "10/01/2026;Cafe;10,00",
  ].join("\n");

  const result = csvAdapter.parse({ filename: "extrato.csv", content });
  assert.equal(result.transactions.length, 2);
  assert.notEqual(
    result.transactions[0].externalId,
    result.transactions[1].externalId,
  );
});

test("csvAdapter avisa sobre linhas inválidas", () => {
  const content = [
    "Data;Descricao;Valor",
    "data-ruim;Sem data;10,00",
    "10/01/2026;Valor zero;0,00",
    "11/01/2026;Valido;25,00",
  ].join("\n");

  const result = csvAdapter.parse({ filename: "extrato.csv", content });
  assert.equal(result.transactions.length, 1);
  assert.equal(result.warnings.length, 2);
});

test("csvAdapter rejeita CSV sem colunas obrigatórias", () => {
  assert.throws(
    () =>
      csvAdapter.parse({
        filename: "extrato.csv",
        content: "a;b\n1;2",
      }),
    (error: unknown) =>
      error instanceof IngestionError && error.code === "invalid",
  );
});

test("csvAdapter rejeita arquivo vazio", () => {
  assert.throws(
    () => csvAdapter.parse({ filename: "extrato.csv", content: "" }),
    (error: unknown) => error instanceof IngestionError && error.code === "empty",
  );
});
