const test = require("node:test");
const assert = require("node:assert/strict");
const { createBackend, makeDebit } = require("./fake-storage.js");
const S = require("../js/storage.js");
const D = require("../js/date.js");

const KEY = "outgoings.debits.v1";
const TODAY = "2026-03-10";
const SEED = {
  id: 1, payee: "🏠 Rent", price: 100, dueOn: TODAY,
  frequencyMonths: 1, amountLeft: 600, expires: "30th", notes: "Add some notes",
};

function draft(overrides = {}) {
  const { id, ...rest } = makeDebit(overrides);
  return rest;
}

test("KEY and seed shape", () => {
  assert.equal(S.KEY, KEY);
  const backend = createBackend();
  const store = S.create(backend, TODAY);
  assert.deepEqual(store.all(), [SEED]);
  assert.deepEqual(Object.keys(store.all()[0]), [
    "id", "payee", "price", "dueOn", "frequencyMonths", "amountLeft", "expires", "notes",
  ]);
});

test("seed is only written once, not on every read", () => {
  const backend = createBackend();
  let writes = 0;
  const rawSet = backend.setItem;
  backend.setItem = (key, value) => { writes += 1; rawSet(key, value); };
  const store = S.create(backend, TODAY);
  assert.deepEqual(store.all(), [SEED]);
  store.all();
  store.get(1);
  S.create(backend, "2030-01-01").all();
  assert.equal(writes, 1);
});

test("default todayISO uses Date.todayISO", () => {
  const backend = createBackend();
  const store = S.create(backend);
  assert.equal(store.all()[0].dueOn, D.todayISO());
});

test("non-array or invalid stored JSON falls back to the seed", () => {
  for (const raw of ["{not json", "{}", "null", '"x"', "42", "true", ""]) {
    const backend = createBackend();
    backend.setItem(KEY, raw);
    const store = S.create(backend, TODAY);
    assert.deepEqual(store.all(), [SEED], `raw ${JSON.stringify(raw)}`);
  }
});

test("insert uses max id + 1 despite gaps and drops extra keys", () => {
  const backend = createBackend();
  backend.setItem(KEY, JSON.stringify([
    makeDebit({ id: 2, payee: "Two" }),
    makeDebit({ id: 9, payee: "Nine" }),
  ]));
  const store = S.create(backend, TODAY);
  const input = { ...draft({ payee: "New", price: 5 }), extra: "drop-me", id: 999 };
  const saved = store.insert(input);
  assert.equal(saved.id, 10);
  assert.deepEqual(Object.keys(saved), [
    "id", "payee", "price", "dueOn", "frequencyMonths", "amountLeft", "expires", "notes",
  ]);
  assert.equal("extra" in saved, false);
  assert.equal(store.get(10).payee, "New");
});

test("update replaces only the target record and keeps its id", () => {
  const backend = createBackend();
  const store = S.create(backend, TODAY);
  const first = store.insert(draft({ payee: "One", price: 1 }));
  const second = store.insert(draft({ payee: "Two", price: 2 }));
  const changed = { ...draft({ payee: "Changed", price: 99 }), id: 123 };
  assert.equal(store.update(first.id, changed), true);
  assert.deepEqual(store.get(first.id), { id: first.id, ...draft({ payee: "Changed", price: 99 }) });
  assert.deepEqual(store.get(second.id), second);
  const before = store.all();
  assert.equal(store.update(999, changed), false);
  assert.deepEqual(store.all(), before);
  assert.equal(store.update(String(first.id), changed), false);
});

test("remove only deletes the matching record and keeps order", () => {
  const backend = createBackend();
  const store = S.create(backend, TODAY);
  const a = store.insert(draft({ payee: "A" }));
  const b = store.insert(draft({ payee: "B" }));
  const c = store.insert(draft({ payee: "C" }));
  assert.equal(store.remove(b.id), true);
  assert.deepEqual(store.all().map((r) => r.id), [1, a.id, c.id]);
  assert.equal(store.get(b.id), null);
  assert.equal(store.remove(b.id), false);
});

test("replaceAll with empty list uses one write and is not re-seeded", () => {
  const backend = createBackend();
  let writes = 0;
  const rawSet = backend.setItem;
  backend.setItem = (key, value) => { writes += 1; rawSet(key, value); };
  const store = S.create(backend, TODAY);
  store.all();
  writes = 0;
  store.replaceAll([]);
  assert.equal(writes, 1);
  assert.deepEqual(store.all(), []);
  assert.deepEqual(S.create(backend, TODAY).all(), []);
});

test("insert after replaceAll assigns id after imported max", () => {
  const backend = createBackend();
  const store = S.create(backend, TODAY);
  store.replaceAll([makeDebit({ id: 5, payee: "Imported" }), makeDebit({ id: 2, payee: "Other" })]);
  const saved = store.insert(draft({ payee: "Fresh" }));
  assert.equal(saved.id, 6);
  assert.equal(store.all().length, 3);
});

test("malformed stored arrays fall back to seed and report the error", () => {
  const bad = [
    [null], [{}], [1], [makeDebit({ price: "12.5" })],
    [makeDebit({ price: -1 })], [makeDebit({ dueOn: "2026-02-30" })],
    [makeDebit({ id: 1, payee: "A" }), makeDebit({ id: 1, payee: "B" })],
  ];
  for (const value of bad) {
    const backend = createBackend();
    backend.setItem(KEY, JSON.stringify(value));
    let reports = 0;
    const store = S.create(backend, TODAY, () => { reports += 1; });
    assert.deepEqual(store.all(), [SEED], `value ${JSON.stringify(value)}`);
    assert.equal(reports, 1, `reports ${JSON.stringify(value)}`);
    assert.deepEqual(JSON.parse(backend.getItem(KEY)), [SEED]);
  }
  const backend = createBackend();
  let reports = 0;
  backend.setItem(KEY, JSON.stringify([makeDebit({ id: 2 })]));
  const store = S.create(backend, TODAY, () => { reports += 1; });
  assert.equal(store.all().length, 1);
  assert.equal(reports, 0);
});
