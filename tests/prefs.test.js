const test = require("node:test");
const assert = require("node:assert/strict");
const { createBackend } = require("./fake-storage.js");
const P = require("../js/prefs.js");

const KEY = "outgoings.prefs.v1";
const DEFAULTS = {
  income1: 0,
  income2: 0,
  otherIncome: 0,
  twoIncomes: false,
  guidedBudget: true,
  fixedBudget: 0,
  payDate: 1,
  welcomeSeen: false,
};

test("defaults match on an empty backend", () => {
  assert.deepEqual(P.DEFAULTS, DEFAULTS);
  const prefs = P.create(createBackend());
  assert.deepEqual(prefs.all(), DEFAULTS);
  assert.equal(prefs.get("payDate"), 1);
});

test("num parses numbers and trimmed strings", () => {
  for (const value of ["", "abc", "12abc", NaN, null]) {
    assert.equal(P.num(value), 0);
  }
  assert.equal(P.num("12.5"), 12.5);
  assert.equal(P.num(" 7 "), 7);
  assert.equal(P.num(7), 7);
});

test("save coerces numerics and drops unknown keys", () => {
  const backend = createBackend();
  const prefs = P.create(backend);
  prefs.save({ income1: "2500.50", bogus: 1 });
  assert.equal(prefs.get("income1"), 2500.5);
  assert.equal("bogus" in prefs.all(), false);
  assert.deepEqual(JSON.parse(backend.getItem(KEY)), { ...DEFAULTS, income1: 2500.5 });
});

test("save ignores invalid payDate and round-trips welcomeSeen", () => {
  const backend = createBackend();
  const prefs = P.create(backend);
  prefs.save({ payDate: 15 });
  prefs.save({ payDate: 40 });
  assert.equal(prefs.get("payDate"), 15);
  prefs.save({ payDate: "x" });
  assert.equal(prefs.get("payDate"), 15);
  prefs.save({ welcomeSeen: true });
  assert.equal(P.create(backend).get("welcomeSeen"), true);
});

test("save coerces booleans", () => {
  const prefs = P.create(createBackend());
  prefs.save({ twoIncomes: 1, guidedBudget: 0 });
  assert.equal(prefs.get("twoIncomes"), true);
  assert.equal(prefs.get("guidedBudget"), false);
});

test("corrupt stored JSON yields defaults", () => {
  const backend = createBackend();
  backend.setItem(KEY, "{bad");
  assert.deepEqual(P.create(backend).all(), DEFAULTS);
});

test("filterPayDate", () => {
  const cases = [
    ["5", "3", "3"],
    ["3", "31", "31"],
    ["3", "32", "3"],
    ["5", "0", "5"],
    ["5", "", "5"],
    ["5", "abc", "5"],
    ["1", "01", "1"],
  ];
  for (const [prev, next, expected] of cases) {
    assert.equal(P.filterPayDate(prev, next), expected);
  }
});
