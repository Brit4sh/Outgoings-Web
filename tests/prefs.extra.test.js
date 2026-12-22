const test = require("node:test");
const assert = require("node:assert/strict");
const { createBackend } = require("./fake-storage.js");
const P = require("../js/prefs.js");

const KEY = "outgoings.prefs.v1";
const DEFAULTS = {
  income1: 0, income2: 0, otherIncome: 0, twoIncomes: false,
  guidedBudget: true, fixedBudget: 0, payDate: 1, welcomeSeen: false,
};

test("num parses finite numbers and rejects everything else", () => {
  assert.equal(P.num("0"), 0);
  assert.equal(P.num("-5"), -5);
  assert.equal(P.num("  -5.5 "), -5.5);
  assert.equal(P.num("1e3"), 1000);
  for (const value of ["Infinity", "-Infinity", "NaN", "1,000", true, false, undefined, null, {}, []]) {
    assert.equal(P.num(value), 0, `value ${String(value)}`);
  }
  assert.equal(P.num(NaN), 0);
  assert.equal(P.num(Infinity), 0);
  assert.equal(P.num(-Infinity), 0);
});

test("filterPayDate accepts 1-31 without leading zeros", () => {
  const valid = ["1", "2", "9", "10", "19", "20", "29", "30", "31"];
  for (const next of valid) assert.equal(P.filterPayDate("12", next), next);
  const invalid = ["0", "00", "01", "32", "33", "-1", " 5", "5 ", " 5 ", "1.0", "1e1", "abc", ""];
  for (const next of invalid) assert.equal(P.filterPayDate("12", next), "12", `next ${JSON.stringify(next)}`);
});

test("save merges partial patches across all keys", () => {
  const backend = createBackend();
  const prefs = P.create(backend);
  prefs.save({ income1: 100 });
  prefs.save({ income2: "200.25" });
  prefs.save({ otherIncome: " 50 ", fixedBudget: "300.50" });
  prefs.save({ twoIncomes: true, guidedBudget: false });
  assert.deepEqual(P.create(backend).all(), {
    ...DEFAULTS,
    income1: 100, income2: 200.25, otherIncome: 50,
    fixedBudget: 300.5, twoIncomes: true, guidedBudget: false,
  });
  const stored = JSON.parse(backend.getItem(KEY));
  assert.equal(stored.income2, 200.25);
  assert.equal(stored.twoIncomes, true);
  assert.equal(stored.guidedBudget, false);
});

test("invalid numeric strings are stored as zero", () => {
  const prefs = P.create(createBackend());
  prefs.save({ income1: "abc", otherIncome: "", income2: "12abc", fixedBudget: "Infinity" });
  assert.equal(prefs.get("income1"), 0);
  assert.equal(prefs.get("otherIncome"), 0);
  assert.equal(prefs.get("income2"), 0);
  assert.equal(prefs.get("fixedBudget"), 0);
});

test("payDate only accepts integers from 1 to 31", () => {
  const prefs = P.create(createBackend());
  prefs.save({ payDate: 1 });
  assert.equal(prefs.get("payDate"), 1);
  prefs.save({ payDate: 31 });
  assert.equal(prefs.get("payDate"), 31);
  for (const bad of [0, 32, -1, 1.5, "15", null, undefined, NaN, Infinity]) {
    prefs.save({ payDate: bad });
    assert.equal(prefs.get("payDate"), 31, `payDate ${String(bad)}`);
  }
});

test("welcomeSeen and booleans coerce to booleans", () => {
  const prefs = P.create(createBackend());
  prefs.save({ welcomeSeen: true });
  assert.equal(prefs.get("welcomeSeen"), true);
  prefs.save({ welcomeSeen: 0 });
  assert.equal(prefs.get("welcomeSeen"), false);
  prefs.save({ welcomeSeen: "yes" });
  assert.equal(prefs.get("welcomeSeen"), true);
});

test("corrupt or non-object stored JSON falls back to defaults", () => {
  for (const raw of ["{bad", "null", "[]", "42", '"hello"', "true", ""]) {
    const backend = createBackend();
    backend.setItem(KEY, raw);
    assert.deepEqual(P.create(backend).all(), DEFAULTS, `raw ${JSON.stringify(raw)}`);
  }
});

test("partial stored object merges defaults and ignores unknown keys", () => {
  const backend = createBackend();
  backend.setItem(KEY, JSON.stringify({
    income1: "250", twoIncomes: 1, guidedBudget: 0, payDate: 20, unknown: "x",
  }));
  const all = P.create(backend).all();
  assert.deepEqual(all, {
    ...DEFAULTS, income1: 250, twoIncomes: true, guidedBudget: false, payDate: 20,
  });
  assert.equal("unknown" in all, false);
});

test("stored payDate string or out of range value keeps the default", () => {
  for (const payDate of ["20", 0, 40, 1.5, null]) {
    const backend = createBackend();
    backend.setItem(KEY, JSON.stringify({ payDate }));
    assert.equal(P.create(backend).get("payDate"), 1, `payDate ${String(payDate)}`);
  }
});

test("save tolerates non-object patches", () => {
  const backend = createBackend();
  const prefs = P.create(backend);
  for (const patch of [null, "x", 42]) prefs.save(patch);
  assert.deepEqual(prefs.all(), DEFAULTS);
});

test("money prefs clamp negative values to zero", () => {
  const backend = createBackend();
  const prefs = P.create(backend);
  prefs.save({ income1: -5, income2: "-0.01", otherIncome: -100, fixedBudget: -1 });
  for (const key of ["income1", "income2", "otherIncome", "fixedBudget"]) {
    assert.equal(prefs.get(key), 0, key);
  }
  backend.setItem(KEY, JSON.stringify({ income1: -10, payDate: 15 }));
  const loaded = P.create(backend);
  assert.equal(loaded.get("income1"), 0);
  assert.equal(loaded.get("payDate"), 15);
});
