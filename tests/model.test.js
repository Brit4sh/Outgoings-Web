const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../js/model.js");

const TODAY = "2026-03-10";

test("validate errors have exact fields and messages", () => {
  const cases = [
    [{ payee: "", price: "1" }, "payee", "Payee is a required field"],
    [{ payee: "   ", price: "1" }, "payee", "Payee is a required field"],
    [{ payee: "Rent" }, "price", "Price is a required field"],
    [{ payee: "Rent", price: "-1" }, "price", "Price has to be greater than or equal to 0"],
    [{ payee: "Rent", price: "abc" }, "price", "Price has to be greater than or equal to 0"],
    [{ payee: "Rent", price: "1", frequencyMonths: "0" }, "frequencyMonths", "Frequency has to be greater than 0"],
    [{ payee: "Rent", price: "1", frequencyMonths: "-2" }, "frequencyMonths", "Frequency has to be greater than 0"],
    [{ payee: "Rent", price: "1", frequencyMonths: "1.5" }, "frequencyMonths", "Frequency has to be greater than 0"],
  ];
  for (const [input, field, message] of cases) {
    const result = M.validate(input, TODAY);
    assert.equal(result.ok, false);
    assert.deepEqual(result.errors, [{ field, message }]);
  }
});

test("errors are ordered payee, price, frequency", () => {
  const result = M.validate({ payee: " ", price: "", frequencyMonths: "0" }, TODAY);
  assert.deepEqual(result.errors.map((error) => error.field), ["payee", "price", "frequencyMonths"]);
  assert.deepEqual(result.errors.map((error) => error.message), [
    "Payee is a required field",
    "Price is a required field",
    "Frequency has to be greater than 0",
  ]);
});

test("blank frequency and date pass with defaults", () => {
  const result = M.validate({ payee: "Rent", price: "100" }, TODAY);
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assert.equal(result.record.frequencyMonths, 1);
  assert.equal(result.record.dueOn, TODAY);
});

test("valid full form yields typed, trimmed record", () => {
  const result = M.validate({
    payee: " Rent ",
    price: "125.50",
    dueOn: "2026-06-15",
    frequencyMonths: "3",
    amountLeft: " 25.5 ",
    expires: " 30th ",
    notes: " note ",
  }, TODAY);
  assert.equal(result.ok, true);
  assert.deepEqual(result.record, {
    payee: "Rent",
    price: 125.5,
    dueOn: "2026-06-15",
    frequencyMonths: 3,
    amountLeft: 25.5,
    expires: "30th",
    notes: "note",
  });
});

test("minimal form fills defaults", () => {
  const result = M.validate({ payee: " Rent ", price: "100" }, TODAY);
  assert.deepEqual(result.record, {
    payee: "Rent",
    price: 100,
    dueOn: TODAY,
    frequencyMonths: 1,
    amountLeft: 0,
    expires: "",
    notes: "",
  });
});

test("amountLeft normalises non-positive and invalid values", () => {
  for (const value of ["-5", "abc", ""]) {
    const result = M.validate({ payee: "Rent", price: "1", amountLeft: value }, TODAY);
    assert.equal(result.record.amountLeft, 0);
  }
  const positive = M.validate({ payee: "Rent", price: "1", amountLeft: "12.5" }, TODAY);
  assert.equal(positive.record.amountLeft, 12.5);
});

test("sort uses next due date then id and does not mutate", () => {
  const records = [
    { id: 3, dueOn: "2026-01-20", frequencyMonths: 1 },
    { id: 7, dueOn: "2026-03-15", frequencyMonths: 1 },
    { id: 4, dueOn: "2026-03-15", frequencyMonths: 1 },
  ];
  assert.deepEqual(M.sort(records, TODAY).map((record) => record.id), [4, 7, 3]);
  assert.equal(records[0].id, 3);
});

test("nextId and FIELDS", () => {
  assert.equal(M.nextId([]), 1);
  assert.equal(M.nextId([{ id: 3 }, { id: 7 }]), 8);
  assert.deepEqual(M.FIELDS, ["payee", "price", "dueOn", "frequencyMonths", "amountLeft", "expires", "notes"]);
});
