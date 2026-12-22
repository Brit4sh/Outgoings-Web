const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../js/date.js");

test("ordinal", () => {
  const cases = {
    1: "1st", 2: "2nd", 3: "3rd", 4: "4th",
    11: "11th", 12: "12th", 13: "13th",
    21: "21st", 22: "22nd", 23: "23rd", 31: "31st",
  };
  for (const [day, expected] of Object.entries(cases)) {
    assert.equal(D.ordinal(Number(day)), expected);
  }
});

test("toISO / fromISO round trip and todayISO", () => {
  assert.equal(D.toISO(D.fromISO("2026-03-10")), "2026-03-10");
  assert.equal(D.todayISO(), D.toISO(new Date()));
  const date = D.fromISO("2026-03-10");
  assert.equal(date.getHours(), 0);
  assert.equal(date.getDate(), 10);
});

test("addMonths clamps the day", () => {
  assert.equal(D.addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(D.addMonths("2024-01-31", 1), "2024-02-29");
  assert.equal(D.addMonths("2026-01-31", 2), "2026-03-31");
  assert.equal(D.addMonths("2026-12-15", 1), "2027-01-15");
});

test("nextDue steps forward by frequency", () => {
  assert.equal(D.nextDue("2026-01-15", 3, "2026-03-10"), "2026-04-15");
  assert.equal(D.nextDue("2026-03-10", 1, "2026-03-10"), "2026-03-10");
  assert.equal(D.nextDue("2026-01-31", 1, "2026-03-10"), "2026-03-28");
  assert.equal(D.nextDue("2026-01-15", 0, "2026-03-10"), "2026-03-15");
  assert.equal(D.nextDue("2026-01-15", 1.5, "2026-03-10"), "2026-03-15");
});

test("nextPayday clamps and rolls over", () => {
  assert.equal(D.nextPayday("2026-02-10", 31), "2026-02-28");
  assert.equal(D.nextPayday("2026-03-26", 25), "2026-04-25");
  assert.equal(D.nextPayday("2026-03-25", 25), "2026-03-25");
  assert.equal(D.nextPayday("2026-12-22", 1), "2027-01-01");
});

test("formatShort", () => {
  assert.equal(D.formatShort("2026-12-25"), "25 Dec");
  assert.equal(D.formatShort("2027-01-01"), "1 Jan");
});
