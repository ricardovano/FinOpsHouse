import assert from "node:assert/strict";
import test from "node:test";
import {
  dateKey,
  daysInMonth,
  isValidMonthKey,
  monthDiff,
  monthLabel,
  monthLabelShort,
  monthRange,
  parseDateKey,
  shiftMonth,
} from "./dates";

test("valida chaves de mês", () => {
  assert.equal(isValidMonthKey("2026-01"), true);
  assert.equal(isValidMonthKey("2026-13"), false);
  assert.equal(isValidMonthKey("2026-1"), false);
  assert.equal(isValidMonthKey(undefined), false);
});

test("monthRange cobre o mês inteiro em UTC", () => {
  const { start, end } = monthRange("2026-02");
  assert.equal(start.toISOString(), "2026-02-01T00:00:00.000Z");
  assert.equal(end.toISOString(), "2026-03-01T00:00:00.000Z");
});

test("shiftMonth cruza virada de ano", () => {
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2026-06", -6), "2025-12");
  assert.equal(shiftMonth("2026-06", 7), "2027-01");
});

test("rótulos de mês em português", () => {
  assert.equal(monthLabel("2026-03"), "Março de 2026");
  assert.equal(monthLabel("2026-03", { withYear: false }), "Março");
  assert.equal(monthLabel("2026-03", { short: true }), "Mar de 2026");
  assert.equal(monthLabelShort("2026-03"), "mar");
});

test("daysInMonth conhece anos bissextos", () => {
  assert.equal(daysInMonth("2026-02"), 28);
  assert.equal(daysInMonth("2028-02"), 29);
  assert.equal(daysInMonth("2026-04"), 30);
  assert.equal(daysInMonth("2026-12"), 31);
});

test("parseDateKey e dateKey são simétricos", () => {
  const date = parseDateKey("2026-12-31");
  assert.ok(date);
  assert.equal(date.toISOString(), "2026-12-31T00:00:00.000Z");
  assert.equal(dateKey(date), "2026-12-31");
  assert.equal(parseDateKey("31/12/2026"), null);
});

test("monthDiff soma meses entre chaves", () => {
  assert.equal(monthDiff("2026-01", "2026-12"), 11);
  assert.equal(monthDiff("2025-12", "2026-01"), 1);
  assert.equal(monthDiff("2026-01", "2025-12"), -1);
});
