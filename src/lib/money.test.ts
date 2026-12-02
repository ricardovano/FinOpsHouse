import assert from "node:assert/strict";
import test from "node:test";
import {
  centsToInput,
  clampPercent,
  formatBRL,
  formatBRLSigned,
  parseAmountToCents,
} from "./money";

test("parseAmountToCents entende o formato brasileiro", () => {
  assert.equal(parseAmountToCents("1.234,56"), 123456);
  assert.equal(parseAmountToCents("R$ 1.234,56"), 123456);
  assert.equal(parseAmountToCents("-45,90"), -4590);
  assert.equal(parseAmountToCents("(45,90)"), -4590);
  assert.equal(parseAmountToCents("+12,00"), 1200);
  assert.equal(parseAmountToCents("0,00"), 0);
});

test("parseAmountToCents aceita formato com ponto decimal", () => {
  assert.equal(parseAmountToCents("1234.56"), 123456);
  assert.equal(parseAmountToCents("1.234"), 123400);
  assert.equal(parseAmountToCents(12.5), 1250);
});

test("parseAmountToCents ignora texto inválido", () => {
  assert.equal(parseAmountToCents(""), 0);
  assert.equal(parseAmountToCents("abc"), 0);
});

test("centsToInput usa vírgula decimal", () => {
  assert.equal(centsToInput(123456), "1234,56");
  assert.equal(centsToInput(-4590), "-45,90");
});

test("formatação monetária em BRL", () => {
  assert.equal(formatBRL(123456).replace(/\u00a0/g, " "), "R$ 1.234,56");
  assert.equal(formatBRLSigned(123456).replace(/\u00a0/g, " "), "+R$ 1.234,56");
  assert.equal(formatBRLSigned(-4590).replace(/\u00a0/g, " "), "-R$ 45,90");
  assert.equal(formatBRLSigned(0).replace(/\u00a0/g, " "), "R$ 0,00");
});

test("clampPercent limita entre 0 e 1", () => {
  assert.equal(clampPercent(-2), 0);
  assert.equal(clampPercent(0.4), 0.4);
  assert.equal(clampPercent(2), 1);
});
