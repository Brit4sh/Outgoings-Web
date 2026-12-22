const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../js/backup.js");
const { makeDebit } = require("./fake-storage.js");

const TODAY = "2026-03-10";

test("exportJSON keeps values, types and pretty formatting", () => {
  const list = [
    makeDebit({ id: 1, payee: "Café <Rent>", price: 0, amountLeft: 0, expires: "", notes: "a" }),
    makeDebit({ id: 2, payee: "Mobile", price: 12.345, frequencyMonths: 12, amountLeft: 12.5 }),
  ];
  const parsed = JSON.parse(B.exportJSON(list));
  assert.deepEqual(parsed, list);
  assert.match(B.exportJSON(list), /^\{\n|\n  \{/);
});

test("parseImport rejects non-null non-object and non-array files", () => {
  for (const text of ["null", "true", "42", '"hello"', "{}", "{bad"]) {
    const result = B.parseImport(text, TODAY);
    assert.equal(result.ok, false, `text ${text}`);
    assert.equal(typeof result.error, "string");
  }
});

test("parseImport rejects invalid items and fields", () => {
  const bad = [
    "[[]]", "[1]", '["x"]', "[true]",
    '[{"payee":null,"price":1}]',
    '[{"payee":5,"price":1}]',
    '[{"payee":[],"price":1}]',
    '[{"price":1,"payee":{}}]',
    '[{"payee":"x","price":null}]',
    '[{"payee":"x","price":true}]',
    '[{"payee":"x","price":"12"}]',
    '[{"payee":"x","price":[]}]',
    '[{"payee":"x","price":1e400}]',
  ];
  for (const text of bad) {
    const result = B.parseImport(text, TODAY);
    assert.equal(result.ok, false, `text ${text}`);
    assert.equal(typeof result.error, "string");
  }
});

test("parseImport validates dueOn as a real ISO date", () => {
  const badDates = [
    "2026-02-29", "2026-2-3", "2026-13-01", "2026-00-10", "2026-01-32",
    "2026-01-00", " 2026-01-01", "2026-01-01 ", "", null, 20260101,
  ];
  for (const dueOn of badDates) {
    const result = B.parseImport(JSON.stringify([{ payee: "x", price: 1, dueOn }]), TODAY);
    assert.equal(result.ok, false, `dueOn ${JSON.stringify(dueOn)}`);
  }
  const leap = B.parseImport('[{"payee":"x","price":1,"dueOn":"2024-02-29"}]', TODAY);
  assert.equal(leap.ok, true);
  assert.equal(leap.list[0].dueOn, "2024-02-29");
  const missing = B.parseImport('[{"payee":"x","price":1}]', TODAY);
  assert.equal(missing.list[0].dueOn, TODAY);
});

test("parseImport normalises frequencyMonths, amountLeft and optional strings", () => {
  const result = B.parseImport(JSON.stringify([
    { payee: "a", price: 0, frequencyMonths: -2, amountLeft: "12.5", expires: 7, notes: null },
    { payee: "b", price: 1, frequencyMonths: "6", amountLeft: 0, expires: " 30th ", notes: " note " },
    { payee: "", price: 2, frequencyMonths: 12, amountLeft: 0.01, expires: [], notes: {} },
  ]), TODAY);
  assert.equal(result.ok, true);
  assert.deepEqual(result.list, [
    { id: 1, payee: "a", price: 0, dueOn: TODAY, frequencyMonths: 1, amountLeft: 0, expires: "", notes: "" },
    { id: 2, payee: "b", price: 1, dueOn: TODAY, frequencyMonths: 1, amountLeft: 0, expires: " 30th ", notes: " note " },
    { id: 3, payee: "", price: 2, dueOn: TODAY, frequencyMonths: 12, amountLeft: 0.01, expires: "", notes: "" },
  ]);
});

test("parseImport assigns ids after the max for invalid or missing ids", () => {
  const result = B.parseImport(JSON.stringify([
    { id: 3, payee: "a", price: 1 },
    { id: 0, payee: "b", price: 1 },
    { id: "7", payee: "c", price: 1 },
    { id: 2.5, payee: "d", price: 1 },
  ]), TODAY);
  assert.equal(result.ok, true);
  assert.deepEqual(result.list.map((r) => r.id), [3, 4, 5, 6]);
});

test("applyImport skips replaceAll when any item is invalid", () => {
  const store = {
    data: [makeDebit({ id: 1 })], calls: 0,
    replaceAll(list) { this.calls += 1; this.data = list; },
  };
  const result = B.applyImport('[{"payee":"ok","price":1},{"payee":"bad","price":"2"}]', store, TODAY);
  assert.equal(result.ok, false);
  assert.equal(store.calls, 0);
  assert.equal(store.data.length, 1);
  assert.equal(store.data[0].id, 1);
});

test("imported ids must be unique", () => {
  const result = B.parseImport(JSON.stringify([
    { id: 1, payee: "A", price: 1 },
    { id: 1, payee: "B", price: 2 },
  ]), TODAY);
  assert.equal(result.ok, true);
  const ids = result.list.map((record) => record.id);
  assert.equal(new Set(ids).size, ids.length, `duplicate ids preserved: ${ids.join(",")}`);
});

test("negative price is rejected as invalid data", () => {
  const result = B.parseImport('[{"payee":"Neg","price":-100}]', TODAY);
  assert.equal(result.ok, false, "negative price accepted");
});
