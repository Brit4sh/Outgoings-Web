const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../js/model.js");

const TODAY = "2026-03-10";

test("price validation boundaries", () => {
  const zero = M.validate({ payee: "Free", price: "0" }, TODAY);
  assert.equal(zero.ok, true);
  assert.equal(zero.record.price, 0);
  const numericZero = M.validate({ payee: "Free", price: 0 }, TODAY);
  assert.equal(numericZero.ok, true);
  assert.equal(numericZero.record.price, 0);
  const numeric = M.validate({ payee: "Rent", price: 125.5 }, TODAY);
  assert.equal(numeric.ok, true);
  assert.equal(numeric.record.price, 125.5);

  const cases = [
    ["", "Price is a required field"],
    ["   ", "Price is a required field"],
    ["-0.01", "Price has to be greater than or equal to 0"],
    ["-100", "Price has to be greater than or equal to 0"],
    ["abc", "Price has to be greater than or equal to 0"],
    ["1,000", "Price has to be greater than or equal to 0"],
    ["Infinity", "Price has to be greater than or equal to 0"],
    ["-Infinity", "Price has to be greater than or equal to 0"],
    ["NaN", "Price has to be greater than or equal to 0"],
  ];
  for (const [price, message] of cases) {
    const result = M.validate({ payee: "X", price }, TODAY);
    assert.equal(result.ok, false, `price ${JSON.stringify(price)}`);
    assert.deepEqual(result.errors, [{ field: "price", message }]);
  }
});

test("frequency blank is monthly; invalid values report the exact error", () => {
  for (const value of ["", "   ", undefined, null]) {
    const result = M.validate({ payee: "X", price: "1", frequencyMonths: value }, TODAY);
    assert.equal(result.ok, true);
    assert.equal(result.record.frequencyMonths, 1);
  }
  for (const value of [0, "0", "0.0", "-2", "-0.5", "1.5", "2.5", "abc", "Infinity"]) {
    const result = M.validate({ payee: "X", price: "1", frequencyMonths: value }, TODAY);
    assert.equal(result.ok, false, `frequency ${JSON.stringify(value)}`);
    assert.deepEqual(result.errors, [{ field: "frequencyMonths", message: "Frequency has to be greater than 0" }]);
  }
  for (const [value, expected] of [["2.0", 2], ["01", 1], [3, 3], ["12", 12]]) {
    const result = M.validate({ payee: "X", price: "1", frequencyMonths: value }, TODAY);
    assert.equal(result.ok, true, `frequency ${JSON.stringify(value)}`);
    assert.equal(result.record.frequencyMonths, expected);
  }
});

test("text fields are trimmed, unicode and inner whitespace preserved", () => {
  const result = M.validate({
    payee: "  Café  Rent  ",
    price: "12.30",
    expires: "  30th ",
    notes: " line 1\nline 2 ",
    amountLeft: " 0 ",
  }, TODAY);
  assert.equal(result.ok, true);
  assert.equal(result.record.payee, "Café  Rent");
  assert.equal(result.record.expires, "30th");
  assert.equal(result.record.notes, "line 1\nline 2");
  assert.equal(result.record.amountLeft, 0);
  assert.equal(result.record.dueOn, TODAY);
});

test("amountLeft keeps only finite positive values", () => {
  for (const value of ["", "  ", "0", "-0.01", "-5", "abc", "Infinity", "NaN", null, undefined]) {
    const result = M.validate({ payee: "X", price: "1", amountLeft: value }, TODAY);
    assert.equal(result.ok, true);
    assert.equal(result.record.amountLeft, 0, `amountLeft ${JSON.stringify(value)}`);
  }
  for (const [value, expected] of [["0.01", 0.01], ["12.5", 12.5], [25.5, 25.5], ["1e2", 100]]) {
    const result = M.validate({ payee: "X", price: "1", amountLeft: value }, TODAY);
    assert.equal(result.record.amountLeft, expected);
  }
});

test("missing input and error ordering", () => {
  for (const input of [undefined, null, {}]) {
    const result = M.validate(input, TODAY);
    assert.equal(result.ok, false);
    assert.deepEqual(result.errors.map((e) => e.field), ["payee", "price"]);
  }
  const mixed = M.validate({ payee: "A", price: "", frequencyMonths: "0" }, TODAY);
  assert.deepEqual(mixed.errors.map((e) => e.field), ["price", "frequencyMonths"]);
  assert.deepEqual(mixed.errors.map((e) => e.message), [
    "Price is a required field",
    "Frequency has to be greater than 0",
  ]);
});

test("successful record has FIELDS keys in export order", () => {
  const result = M.validate({ payee: "A", price: "1" }, TODAY);
  assert.deepEqual(Object.keys(result.record), M.FIELDS);
  assert.deepEqual(M.FIELDS, ["payee", "price", "dueOn", "frequencyMonths", "amountLeft", "expires", "notes"]);
});

test("sort orders by next due date then id and leaves input intact", () => {
  const records = [
    { id: 1, dueOn: "2025-01-20", frequencyMonths: 12 },
    { id: 5, dueOn: "2026-01-15", frequencyMonths: 1 },
    { id: 2, dueOn: "2026-03-15", frequencyMonths: 1 },
    { id: 3, dueOn: "2026-04-01", frequencyMonths: 1 },
  ];
  const original = records.slice();
  assert.deepEqual(M.sort(records, TODAY).map((record) => record.id), [2, 5, 3, 1]);
  assert.deepEqual(records, original);
  assert.deepEqual(M.sort([], TODAY), []);
});

test("nextId ignores non-positive and non-integer ids", () => {
  assert.equal(M.nextId([]), 1);
  assert.equal(M.nextId([{ id: 0 }, { id: -5 }, { id: 2.5 }, { id: "9" }]), 1);
  assert.equal(M.nextId([{ id: 1 }, { id: 3 }, { id: 2 }]), 4);
});
