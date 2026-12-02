import assert from "node:assert/strict";
import test from "node:test";
import { summarize } from "./finance";

test("summarize separa receitas, despesas e transferências", () => {
  const totals = summarize([
    { amountCents: 500_000, category: { kind: "INCOME" } },
    { amountCents: -120_000, category: { kind: "EXPENSE" } },
    { amountCents: -30_000, category: { kind: "EXPENSE" } },
    { amountCents: -150_000, category: { kind: "TRANSFER" } },
    { amountCents: 150_000, category: { kind: "TRANSFER" } },
  ]);

  assert.equal(totals.incomeCents, 500_000);
  assert.equal(totals.expenseCents, 150_000);
  assert.equal(totals.transfersCents, 300_000);
  assert.equal(totals.netCents, 350_000);
  assert.equal(totals.count, 3);
  assert.equal(totals.savingsRate, 0.7);
});

test("summarize trata lançamentos sem categoria como movimentação", () => {
  const totals = summarize([
    { amountCents: 100_000, category: null },
    { amountCents: -25_000, category: null },
  ]);

  assert.equal(totals.incomeCents, 100_000);
  assert.equal(totals.expenseCents, 25_000);
  assert.equal(totals.netCents, 75_000);
  assert.equal(totals.count, 2);
});

test("summarize não divide por zero sem receitas", () => {
  const totals = summarize([
    { amountCents: -10_000, category: { kind: "EXPENSE" } },
  ]);

  assert.equal(totals.savingsRate, 0);
  assert.equal(totals.netCents, -10_000);
});
