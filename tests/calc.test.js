const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/calc.js");
const P = require("../js/prefs.js");
const { makeDebit } = require("./fake-storage.js");

const prefs = (overrides = {}) => ({ ...P.DEFAULTS, ...overrides });

test("upcoming sums debits due on or before next payday", () => {
  const result = C.compute({
    todayISO: "2026-03-10",
    prefs: prefs({ payDate: 25, income1: 1000 }),
    debits: [
      makeDebit({ payee: "Rent", price: 100, dueOn: "2026-03-28", frequencyMonths: 1 }),
      makeDebit({ payee: "Mobile", price: 40, dueOn: "2026-03-15", frequencyMonths: 1 }),
      makeDebit({ payee: "Car tax", price: 50, dueOn: "2026-03-20", frequencyMonths: 6 }),
      makeDebit({ payee: "Insurance", price: 60, dueOn: "2026-05-01", frequencyMonths: 12 }),
    ],
  });
  assert.equal(result.today, "2026-03-10");
  assert.equal(result.payday, "2026-03-25");
  assert.equal(result.income, 1000);
  assert.equal(result.upcoming, 90);
  assert.equal(result.remaining, 910);
});

test("income includes other income and optional second income", () => {
  const base = { debits: [], todayISO: "2026-03-10" };
  const withoutSecond = C.compute({
    ...base,
    prefs: prefs({ income1: 1000, income2: 500, otherIncome: 100 }),
  });
  assert.equal(withoutSecond.income, 1100);
  assert.equal(withoutSecond.remaining, 1100);

  const withSecond = C.compute({
    ...base,
    prefs: prefs({ income1: 1000, income2: 500, otherIncome: 100, twoIncomes: true }),
  });
  assert.equal(withSecond.income, 1600);
  assert.equal(withSecond.remaining, 1600);
});

test("payday window boundaries", () => {
  const cases = [
    { todayISO: "2026-02-10", payDate: 31, payday: "2026-02-28", inDue: "2026-02-28", outDue: "2026-03-01" },
    { todayISO: "2026-03-25", payDate: 25, payday: "2026-03-25", inDue: "2026-03-25", outDue: "2026-03-26" },
    { todayISO: "2026-03-26", payDate: 25, payday: "2026-04-25", inDue: "2026-04-25", outDue: "2026-04-26" },
  ];
  for (const c of cases) {
    const debits = [
      makeDebit({ id: 1, price: 10, dueOn: c.inDue, frequencyMonths: 1 }),
      makeDebit({ id: 2, price: 20, dueOn: c.outDue, frequencyMonths: 1 }),
    ];
    const result = C.compute({
      debits,
      prefs: prefs({ payDate: c.payDate }),
      todayISO: c.todayISO,
    });
    assert.equal(result.payday, c.payday);
    assert.equal(result.upcoming, 10);
  }
});

test("past monthly debits advance by their frequency", () => {
  const base = { prefs: prefs({ payDate: 25 }), todayISO: "2026-03-10" };
  const after = C.compute({
    ...base,
    debits: [makeDebit({ price: 100, dueOn: "2026-01-28", frequencyMonths: 1 })],
  });
  assert.equal(after.upcoming, 0);

  const inside = C.compute({
    ...base,
    debits: [makeDebit({ price: 30, dueOn: "2026-01-20", frequencyMonths: 1 })],
  });
  assert.equal(inside.upcoming, 30);
});

test("no debits leaves upcoming at 0", () => {
  const result = C.compute({
    debits: [],
    prefs: prefs({ income1: 500 }),
    todayISO: "2026-03-10",
  });
  assert.equal(result.upcoming, 0);
  assert.equal(result.remaining, 500);
});

test("missing prefs keys fall back to defaults", () => {
  const result = C.compute({
    debits: [makeDebit({ price: 10, dueOn: "2026-03-01" })],
    prefs: { income1: 50 },
    todayISO: "2026-03-10",
  });
  assert.equal(result.payday, "2026-04-01");
  assert.equal(result.income, 50);
  assert.equal(result.upcoming, 10);
  assert.equal(result.remaining, 40);
});

test("budget and leftOver in guided and fixed modes", () => {
  const run = (income, price, guidedBudget, fixedBudget = 0) => C.compute({
    debits: price ? [makeDebit({ price, dueOn: "2026-03-15" })] : [],
    prefs: prefs({ payDate: 25, income1: income, guidedBudget, fixedBudget }),
    todayISO: "2026-03-10",
  });

  let r = run(2000, 100, true);
  assert.deepEqual([r.remaining, r.budget, r.leftOver], [1900, 1140, 760]);
  r = run(1100, 100, true);
  assert.deepEqual([r.remaining, r.budget, r.leftOver], [1000, 600, 400]);
  r = run(1100, 100, false, 450);
  assert.deepEqual([r.remaining, r.budget, r.leftOver], [1000, 450, 550]);
  for (const fixedBudget of [-10, "abc"]) {
    r = run(1100, 100, false, fixedBudget);
    assert.equal(r.budget, 0);
  }
  r = run(100, 300, true);
  assert.deepEqual([r.remaining, r.budget, r.leftOver], [-200, 0, -200]);
  r = run(500, 300, false, 500);
  assert.deepEqual([r.remaining, r.budget, r.leftOver], [200, 500, -300]);
  r = run(2000, 100, true, 9999);
  assert.equal(r.budget, 1140);
});
