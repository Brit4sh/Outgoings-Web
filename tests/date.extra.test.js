const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../js/date.js");

test("toISO pads parts and fromISO returns local midnight", () => {
  assert.equal(D.toISO(new Date(2026, 0, 5)), "2026-01-05");
  assert.equal(D.toISO(new Date(2026, 11, 31)), "2026-12-31");
  assert.equal(D.toISO(new Date(999, 8, 9)), "0999-09-09");
  for (const iso of ["2026-01-01", "2024-02-29", "2026-12-31"]) {
    const date = D.fromISO(iso);
    assert.equal(date.getHours(), 0);
    assert.equal(date.getMinutes(), 0);
    assert.equal(date.getSeconds(), 0);
    assert.equal(D.toISO(date), iso);
  }
});

test("addMonths handles rollover, clamping and zero/negative steps", () => {
  assert.equal(D.addMonths("2026-05-31", 1), "2026-06-30");
  assert.equal(D.addMonths("2026-01-31", 12), "2027-01-31");
  assert.equal(D.addMonths("2026-03-31", 0), "2026-03-31");
  assert.equal(D.addMonths("2026-03-31", -1), "2026-02-28");
  assert.equal(D.addMonths("2024-02-29", 1), "2024-03-29");
  assert.equal(D.addMonths("2024-02-29", 12), "2025-02-28");
  assert.equal(D.addMonths("2026-12-15", 1), "2027-01-15");
});

test("nextDue advances until the date is on or after today", () => {
  assert.equal(D.nextDue("2026-04-15", 1, "2026-03-10"), "2026-04-15");
  assert.equal(D.nextDue("2025-12-31", 2, "2026-03-10"), "2026-04-28");
  assert.equal(D.nextDue("2026-03-10", 12, "2026-03-10"), "2026-03-10");
  assert.equal(D.nextDue("2026-01-15", 3, "2026-04-15"), "2026-04-15");
  assert.equal(D.nextDue("2026-01-15", 3, "2026-04-16"), "2026-07-15");
});

test("nextDue treats non-integer or sub-one frequencies as monthly", () => {
  for (const step of [0, -2, 1.5, NaN, "3", null, undefined]) {
    assert.equal(D.nextDue("2026-01-15", step, "2026-03-10"), "2026-03-15");
  }
  assert.equal(D.nextDue("2026-01-15", 3, "2026-03-10"), "2026-04-15");
});

test("nextPayday clamps short months, leap years and year end", () => {
  assert.equal(D.nextPayday("2024-02-10", 31), "2024-02-29");
  assert.equal(D.nextPayday("2026-01-31", 31), "2026-01-31");
  assert.equal(D.nextPayday("2026-01-01", 1), "2026-01-01");
  assert.equal(D.nextPayday("2026-01-02", 1), "2026-02-01");
  assert.equal(D.nextPayday("2026-04-30", 31), "2026-04-30");
  assert.equal(D.nextPayday("2026-04-29", 31), "2026-04-30");
  assert.equal(D.nextPayday("2026-12-31", 31), "2026-12-31");
  assert.equal(D.nextPayday("2026-12-31", 30), "2027-01-30");
});

test("ordinal handles larger numbers and the teens", () => {
  const cases = {
    0: "0th", 100: "100th", 101: "101st", 110: "110th",
    111: "111th", 112: "112th", 113: "113th",
    121: "121st", 122: "122nd", 123: "123rd", 230: "230th",
  };
  for (const [day, expected] of Object.entries(cases)) {
    assert.equal(D.ordinal(Number(day)), expected);
  }
});

test("formatShort formats every month with no zero padding", () => {
  const cases = [
    ["2026-01-01", "1 Jan"], ["2026-02-09", "9 Feb"], ["2026-03-10", "10 Mar"],
    ["2026-04-15", "15 Apr"], ["2026-05-20", "20 May"], ["2026-06-30", "30 Jun"],
    ["2026-07-04", "4 Jul"], ["2026-08-08", "8 Aug"], ["2026-09-05", "5 Sep"],
    ["2026-10-31", "31 Oct"], ["2026-11-11", "11 Nov"], ["2026-12-25", "25 Dec"],
  ];
  for (const [iso, expected] of cases) assert.equal(D.formatShort(iso), expected);
});
