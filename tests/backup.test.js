const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../js/backup.js");
const { makeDebit } = require("./fake-storage.js");

const TODAY = "2026-03-10";
const KEYS = ["id", "payee", "price", "dueOn", "frequencyMonths", "amountLeft", "expires", "notes"];

test("exportJSON rebuilds keys in order and drops extras", () => {
  const records = [
    { ...makeDebit({ id: 1, payee: "Rent" }), extra: "nope" },
    makeDebit({ id: 2, payee: "Mobile", price: 40, frequencyMonths: 3 }),
  ];
  const text = B.exportJSON(records);
  const parsed = JSON.parse(text);
  assert.deepEqual(parsed, records.map(({ extra, ...rest }) => rest));
  for (const record of parsed) assert.deepEqual(Object.keys(record), KEYS);
  assert.equal(B.exportJSON([]), "[]");
  assert.match(text, /\n  \{/);
});

test("parseImport rejects invalid files", () => {
  const bad = [
    "{bad",
    "{}",
    "[null]",
    '[{"payee": 5, "price": 1}]',
    '[{"payee": "x", "price": "12"}]',
    '[{"payee": "x"}]',
    '[{"payee": "x", "price": 1, "dueOn": "2026-02-30"}]',
    '[{"payee": "x", "price": 1, "dueOn": "15/06/2026"}]',
  ];
  for (const text of bad) {
    const result = B.parseImport(text, TODAY);
    assert.equal(result.ok, false);
    assert.equal(typeof result.error, "string");
  }
});

test("parseImport accepts empty array and fills optional defaults", () => {
  assert.deepEqual(B.parseImport("[]", TODAY), { ok: true, list: [] });
  const result = B.parseImport('[{"payee": "x", "price": 1}]', TODAY);
  assert.equal(result.ok, true);
  assert.deepEqual(result.list, [{
    id: 1,
    payee: "x",
    price: 1,
    dueOn: TODAY,
    frequencyMonths: 1,
    amountLeft: 0,
    expires: "",
    notes: "",
  }]);

  const noPayee = B.parseImport('[{"price": 5}]', TODAY);
  assert.equal(noPayee.list[0].payee, "");
});

test("parseImport normalises frequencyMonths and amountLeft", () => {
  const result = B.parseImport(JSON.stringify([
    { payee: "a", price: 1, frequencyMonths: 0, amountLeft: -5, expires: 7, notes: null },
    { payee: "b", price: 1, frequencyMonths: 1.5, amountLeft: 12.5 },
  ]), TODAY);
  assert.equal(result.ok, true);
  assert.equal(result.list[0].frequencyMonths, 1);
  assert.equal(result.list[0].amountLeft, 0);
  assert.equal(result.list[0].expires, "");
  assert.equal(result.list[0].notes, "");
  assert.equal(result.list[1].frequencyMonths, 1);
  assert.equal(result.list[1].amountLeft, 12.5);
});

test("parseImport preserves ids and assigns missing ones after the max", () => {
  const result = B.parseImport(JSON.stringify([
    { payee: "a", price: 1 },
    { id: 7, payee: "b", price: 1 },
    { payee: "c", price: 1 },
    { id: -2, payee: "d", price: 1 },
  ]), TODAY);
  assert.equal(result.ok, true);
  assert.deepEqual(result.list.map((record) => record.id), [8, 7, 9, 10]);
});

test("export and import round trip", () => {
  const list = [
    makeDebit({ id: 4, payee: "Rent", price: 100 }),
    makeDebit({ id: 9, payee: "Mobile", price: 40, frequencyMonths: 2, amountLeft: 12.5 }),
  ];
  const result = B.parseImport(B.exportJSON(list), TODAY);
  assert.equal(result.ok, true);
  assert.deepEqual(result.list, list);
});

test("applyImport only replaces data when parsing succeeds", () => {
  const store = {
    data: [makeDebit({ id: 1 })],
    calls: 0,
    replaceAll(list) {
      this.calls += 1;
      this.data = list;
    },
  };
  const failed = B.applyImport("{bad", store, TODAY);
  assert.equal(failed.ok, false);
  assert.equal(store.calls, 0);
  assert.equal(store.data.length, 1);

  const ok = B.applyImport('[{"payee": "New", "price": 2}]', store, TODAY);
  assert.equal(ok.ok, true);
  assert.equal(store.calls, 1);
  assert.equal(store.data[0].payee, "New");
});
