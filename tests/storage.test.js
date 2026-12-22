const test = require("node:test");
const assert = require("node:assert/strict");
const { createBackend, makeDebit } = require("./fake-storage.js");
const S = require("../js/storage.js");

const KEY = "outgoings.debits.v1";
const TODAY = "2026-03-10";
const SEED = {
  id: 1,
  payee: "🏠 Rent",
  price: 100,
  dueOn: TODAY,
  frequencyMonths: 1,
  amountLeft: 600,
  expires: "30th",
  notes: "Add some notes",
};

function draft(overrides = {}) {
  const { id, ...rest } = makeDebit(overrides);
  return rest;
}

test("seeds once on first all and does not duplicate", () => {
  const backend = createBackend();
  const store = S.create(backend, TODAY);
  assert.deepEqual(store.all(), [SEED]);
  const again = S.create(backend, "2030-01-01");
  assert.deepEqual(again.all(), [SEED]);
});

test("insert assigns next id and returns the stored record", () => {
  const backend = createBackend();
  const store = S.create(backend, TODAY);
  const mobile = draft({ payee: "Mobile", price: 40 });
  const saved = store.insert(mobile);
  assert.deepEqual(saved, { id: 2, ...mobile });
  assert.deepEqual(store.all(), [SEED, { id: 2, ...mobile }]);
});

test("update changes fields, keeps id, and reports misses", () => {
  const backend = createBackend();
  const store = S.create(backend, TODAY);
  const saved = store.insert(draft({ payee: "Mobile", price: 40 }));
  const changed = { ...saved, id: 99, payee: "Changed", price: 50 };
  assert.equal(store.update(saved.id, changed), true);
  const found = store.get(saved.id);
  assert.equal(found.id, saved.id);
  assert.equal(found.payee, "Changed");
  assert.equal(found.price, 50);
  assert.equal(store.update(999, changed), false);
  assert.equal(store.get(999), null);
});

test("remove deletes and reports misses; empty list is not re-seeded", () => {
  const backend = createBackend();
  const store = S.create(backend, TODAY);
  assert.equal(store.remove(1), true);
  assert.equal(store.remove(1), false);
  assert.deepEqual(store.all(), []);
  assert.deepEqual(S.create(backend, TODAY).all(), []);
});

test("replaceAll uses one setItem call", () => {
  const backend = createBackend();
  const calls = [];
  const rawSet = backend.setItem;
  backend.setItem = (key, value) => {
    calls.push([key, value]);
    rawSet(key, value);
  };
  const store = S.create(backend, TODAY);
  const list = [makeDebit({ id: 4, payee: "A" }), makeDebit({ id: 9, payee: "B" })];
  store.replaceAll(list);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], KEY);
  assert.deepEqual(store.all(), list);
});

test("invalid stored JSON yields the seed", () => {
  const backend = createBackend();
  backend.setItem(KEY, "{not json");
  const store = S.create(backend, TODAY);
  assert.deepEqual(store.all(), [SEED]);
});
