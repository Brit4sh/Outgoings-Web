const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/calc.js");
const P = require("../js/prefs.js");
const D = require("../js/date.js");
const { makeDebit } = require("./fake-storage.js");

const prefs = (overrides = {}) => ({ ...P.DEFAULTS, ...overrides });

test("leap-year and month-end payday boundaries", () => {
  const leap = C.compute({
    todayISO: "2024-02-10",
    prefs: prefs({ payDate: 31 }),
    debits: [
      makeDebit({ id: 1, price: 10, dueOn: "2024-02-29", frequencyMonths: 1 }),
      makeDebit({ id: 2, price: 20, dueOn: "2024-03-01", frequencyMonths: 1 }),
    ],
  });
  assert.equal(leap.payday, "2024-02-29");
  assert.equal(leap.upcoming, 10);

  const monthEnd = C.compute({
    todayISO: "2026-02-28",
    prefs: prefs({ payDate: 31 }),
    debits: [
      makeDebit({ id: 1, price: 10, dueOn: "2026-02-28", frequencyMonths: 1 }),
      makeDebit({ id: 2, price: 20, dueOn: "2026-03-01", frequencyMonths: 1 }),
    ],
  });
  assert.equal(monthEnd.payday, "2026-02-28");
  assert.equal(monthEnd.upcoming, 10);

  const march = C.compute({
    todayISO: "2026-03-01",
    prefs: prefs({ payDate: 31 }),
    debits: [
      makeDebit({ id: 1, price: 10, dueOn: "2026-03-31", frequencyMonths: 1 }),
      makeDebit({ id: 2, price: 20, dueOn: "2026-04-01", frequencyMonths: 1 }),
    ],
  });
  assert.equal(march.payday, "2026-03-31");
  assert.equal(march.upcoming, 10);
});

test("yearly and monthly due dates advance before comparison", () => {
  const result = C.compute({
    todayISO: "2026-03-10",
    prefs: prefs({ payDate: 1 }),
    debits: [
      makeDebit({ id: 1, price: 50, dueOn: "2025-04-01", frequencyMonths: 12 }),
      makeDebit({ id: 2, price: 60, dueOn: "2025-04-02", frequencyMonths: 12 }),
      makeDebit({ id: 3, price: 40, dueOn: "2026-03-01", frequencyMonths: 1 }),
      makeDebit({ id: 4, price: 70, dueOn: "2026-03-02", frequencyMonths: 1 }),
    ],
  });
  assert.equal(result.payday, "2026-04-01");
  assert.equal(result.upcoming, 90);
});

test("income strings and optional second income parse numerically", () => {
  const base = { debits: [], todayISO: "2026-03-10" };
  const one = C.compute({
    ...base,
    prefs: prefs({ income1: "1000.50", income2: "500.25", otherIncome: "100.25" }),
  });
  assert.equal(one.income, 1100.75);
  const two = C.compute({
    ...base,
    prefs: prefs({ income1: "1000.50", income2: "500.25", otherIncome: "100.25", twoIncomes: true }),
  });
  assert.equal(two.income, 1601);
  assert.equal(two.remaining, 1601);
});

test("empty or missing inputs produce safe defaults", () => {
  const result = C.compute({ todayISO: "2026-03-10" });
  assert.equal(result.payday, "2026-04-01");
  assert.equal(result.income, 0);
  assert.equal(result.upcoming, 0);
  assert.equal(result.remaining, 0);
  assert.equal(result.budget, 0);
  assert.equal(result.leftOver, 0);

  const noDebits = C.compute({ prefs: prefs({ payDate: 25 }), todayISO: "2026-03-10" });
  assert.equal(noDebits.upcoming, 0);
  assert.equal(noDebits.remaining, 0);

  const defaultsToday = C.compute({});
  assert.equal(defaultsToday.today, D.todayISO());
  assert.equal(defaultsToday.payday, D.nextPayday(D.todayISO(), 1));
});

test("fractional guided budget and fixed budget with negative remaining", () => {
  const fractional = C.compute({
    debits: [],
    prefs: prefs({ income1: 100.5, guidedBudget: true }),
    todayISO: "2026-03-10",
  });
  assert.equal(fractional.remaining, 100.5);
  assert.ok(Math.abs(fractional.budget - 60.3) < 1e-9);
  assert.ok(Math.abs(fractional.leftOver - 40.2) < 1e-9);

  const fixed = C.compute({
    debits: [makeDebit({ price: 500, dueOn: "2026-03-15" })],
    prefs: prefs({ payDate: 25, income1: 300, guidedBudget: false, fixedBudget: "100.50" }),
    todayISO: "2026-03-10",
  });
  assert.equal(fixed.remaining, -200);
  assert.equal(fixed.budget, 100.5);
  assert.equal(fixed.leftOver, -300.5);

  const zeroRemaining = C.compute({
    debits: [],
    prefs: prefs({ income1: 0, guidedBudget: false, fixedBudget: 50 }),
    todayISO: "2026-03-10",
  });
  assert.equal(zeroRemaining.remaining, 0);
  assert.equal(zeroRemaining.budget, 50);
  assert.equal(zeroRemaining.leftOver, -50);
});

test("zero-price and zero-remaining debits are tolerated", () => {
  const result = C.compute({
    debits: [
      makeDebit({ id: 1, price: 0, dueOn: "2026-03-15" }),
      makeDebit({ id: 2, price: 10, dueOn: "2026-03-20" }),
    ],
    prefs: prefs({ payDate: 25, income1: 100 }),
    todayISO: "2026-03-10",
  });
  assert.equal(result.upcoming, 10);
  assert.equal(result.remaining, 90);
  assert.equal(result.budget, 54);
  assert.equal(result.leftOver, 36);
});
