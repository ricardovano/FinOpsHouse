import assert from "node:assert/strict";
import test from "node:test";
import { applyRules, normalizeText, type RuleLike } from "./categorize";
import type { MatchType } from "../generated/prisma/enums";

function rule(
  partial: Partial<RuleLike> & { pattern: string; categoryId: string },
): RuleLike {
  return {
    id: partial.id ?? partial.pattern,
    pattern: partial.pattern,
    categoryId: partial.categoryId,
    matchType: (partial.matchType ?? "CONTAINS") as MatchType,
    priority: partial.priority ?? 100,
    enabled: partial.enabled ?? true,
  };
}

test("normalizeText remove acentos e normaliza espaços", () => {
  assert.equal(normalizeText("  Pão   de Açúcar "), "pao de acucar");
});

test("applyRules encontra regra CONTAINS ignorando acentos e caixa", () => {
  const rules = [rule({ pattern: "pao de acucar", categoryId: "mercado" })];
  assert.equal(
    applyRules("COMPRA PÃO DE AÇÚCAR LTDA", rules),
    "mercado",
  );
});

test("applyRules respeita prioridade (menor primeiro)", () => {
  const rules = [
    rule({ pattern: "uber", categoryId: "transporte", priority: 20 }),
    rule({ pattern: "uber eats", categoryId: "restaurantes", priority: 10 }),
  ];
  assert.equal(applyRules("UBER EATS *JAPA", rules), "restaurantes");
  assert.equal(applyRules("UBER *TRIP", rules), "transporte");
});

test("applyRules suporta STARTS_WITH", () => {
  const rules = [
    rule({
      pattern: "pix recebido",
      categoryId: "receita",
      matchType: "STARTS_WITH",
    }),
  ];
  assert.equal(applyRules("PIX RECEBIDO FREELANCE", rules), "receita");
  assert.equal(applyRules("TED PIX RECEBIDO", rules), null);
});

test("applyRules suporta REGEX e ignora regex inválido", () => {
  const rules = [
    rule({ pattern: "netflix|spotify", categoryId: "assinaturas", matchType: "REGEX" }),
    rule({ pattern: "([", categoryId: "quebrada", matchType: "REGEX", priority: 1 }),
  ];
  assert.equal(applyRules("NETFLIX.COM", rules), "assinaturas");
});

test("applyRules ignora regras desativadas e vazias", () => {
  const rules = [
    rule({ pattern: "mercado", categoryId: "mercado", enabled: false }),
    rule({ pattern: "   ", categoryId: "vazia" }),
  ];
  assert.equal(applyRules("MERCADO MUNDIAL", rules), null);
});

test("applyRules retorna null sem regras", () => {
  assert.equal(applyRules("qualquer coisa", []), null);
});
