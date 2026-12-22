const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const B = require("../js/backup.js");
const { makeDebit } = require("./fake-storage.js");

const TODAY = "2026-03-10";
const epoch = (y, m, d) => Math.floor(new Date(y, m - 1, d, 12).getTime() / 1000);

function legacy(overrides = {}) {
  return {
    ID: 7,
    Due_on: epoch(2026, 6, 15),
    Notes: "Phone",
    Price: 12.5,
    Amount_left: 25,
    Expires: "30th",
    Payee: "Mobile",
    Archived: 0,
    Frequency: 3,
    ...overrides,
  };
}

test("legacy backup converts fields and timestamp to web format", () => {
  const result = B.parseImport(JSON.stringify([legacy()]), TODAY);
  assert.equal(result.ok, true);
  assert.deepEqual(result.list, [{
    id: 7, payee: "Mobile", price: 12.5, dueOn: "2026-06-15",
    frequencyMonths: 3, amountLeft: 25, expires: "30th", notes: "Phone",
  }]);
  assert.deepEqual(JSON.parse(B.exportJSON(result.list)), result.list);
});

test("legacy rows default missing optional fields and renumber duplicate ids", () => {
  const result = B.parseImport(JSON.stringify([
    legacy({ ID: 1, Payee: "A", Price: 10, Due_on: epoch(2026, 6, 15) }),
    legacy({ ID: 1, Payee: "B", Price: 20, Due_on: epoch(2026, 6, 15) }),
    { Payee: "Minimal", Price: 0 },
  ]), TODAY);
  assert.equal(result.ok, true);
  assert.deepEqual(result.list.map((r) => r.id), [1, 2, 3]);
  assert.deepEqual(result.list[2], {
    id: 3, payee: "Minimal", price: 0, dueOn: TODAY,
    frequencyMonths: 1, amountLeft: 0, expires: "", notes: "",
  });
  assert.equal(result.list[0].frequencyMonths, 3);
  assert.equal(result.list[0].amountLeft, 25);
});

test("legacy archived rows are skipped", () => {
  for (const archived of [1, "1", true]) {
    const result = B.parseImport(JSON.stringify([
      legacy({ ID: 1, Payee: "Keep", Archived: 0 }),
      legacy({ ID: 2, Payee: "Hidden", Archived: archived }),
    ]), TODAY);
    assert.equal(result.ok, true, `archived ${String(archived)}`);
    assert.deepEqual(result.list.map((r) => r.payee), ["Keep"]);
  }
  const allHidden = B.parseImport(JSON.stringify([legacy({ Archived: 1 })]), TODAY);
  assert.deepEqual(allHidden, { ok: true, list: [] });
});

test("legacy backups reject invalid fields and mixed formats", () => {
  const bad = [
    [legacy({ Price: -1 })],
    [legacy({ Price: "12" })],
    [legacy({ Price: undefined })],
    [legacy({ Payee: 5 })],
    [legacy({ Due_on: null })],
    [legacy({ Due_on: "2026-06-15" })],
    [legacy({ Due_on: -1 })],
    [legacy({ Due_on: 1.5 })],
    [legacy({ Due_on: 1e20 })],
    [{ Payee: "x", Due_on: epoch(2026, 6, 15) }],
    [legacy({ price: 1 })],
    [legacy(), { payee: "web", price: 1 }],
    [{ ID: 1, Price: 1, price: 1, Payee: "x" }],
  ];
  for (const list of bad) {
    const result = B.parseImport(JSON.stringify(list), TODAY);
    assert.equal(result.ok, false, JSON.stringify(list));
    assert.equal(typeof result.error, "string");
  }
  for (const text of ["[null]", "[1]", "[[]]", '["x"]']) {
    assert.equal(B.parseImport(text, TODAY).ok, false, text);
  }
});

test("failed legacy import does not replace data", () => {
  const store = {
    data: [makeDebit({ id: 1 })], calls: 0,
    replaceAll(list) { this.calls += 1; this.data = list; },
  };
  const result = B.applyImport(JSON.stringify([legacy({ Price: -5 })]), store, TODAY);
  assert.equal(result.ok, false);
  assert.equal(store.calls, 0);
  assert.equal(store.data.length, 1);
});

test("legacy fixture imports with archived row skipped and duplicate id renumbered", () => {
  const text = fs.readFileSync(path.join(__dirname, "fixtures", "legacy-backup.json"), "utf8");
  const result = B.parseImport(text, TODAY);
  assert.equal(result.ok, true);
  assert.deepEqual(result.list.map((r) => r.id), [7, 8]);
  assert.deepEqual(result.list.map((r) => r.payee), ["Mobile", "Duplicate id"]);
  assert.equal(result.list[0].price, 12.5);
  assert.equal(result.list[0].frequencyMonths, 3);
  assert.equal(result.list[0].amountLeft, 25);
  assert.equal(result.list[0].expires, "30th");
  assert.equal(result.list[0].notes, "Phone");
  assert.equal(result.list[1].price, 0);
  assert.equal(result.list[1].frequencyMonths, 1);
  assert.equal(result.list[1].amountLeft, 0);
  assert.equal(result.list[1].expires, "");
  assert.equal(result.list[1].notes, "");
  assert.equal(result.list[0].dueOn, result.list[1].dueOn);
});
