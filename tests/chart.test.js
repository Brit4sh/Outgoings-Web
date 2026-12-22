const test = require("node:test");
const assert = require("node:assert/strict");
const Ch = require("../js/chart.js");

test("money formatters", () => {
  assert.equal(Ch.formatGBP(0), "£0.00");
  assert.equal(Ch.formatGBP(1234.5), "£1,234.50");
  assert.equal(Ch.formatGBP(-5), "£-5.00");
  assert.equal(Ch.formatGBPPlain(1234.5), "£1234.50");
});

test("model slices order, labels, colours and centre", () => {
  const chart = Ch.model({
    payday: "2026-03-25",
    leftOver: 760,
    budget: 1140,
    upcoming: 90,
  });
  assert.deepEqual(chart.slices.map((slice) => slice.label), ["Left Over", "Budget", "Debits"]);
  assert.deepEqual(chart.slices.map((slice) => slice.colour), ["#9acd32", "#6495ed", "#ff7f50"]);
  assert.deepEqual(chart.slices.map((slice) => slice.value), [760, 1140, 90]);
  assert.deepEqual(chart.slices.map((slice) => slice.display), ["£760.00", "£1,140.00", "£90.00"]);
  assert.deepEqual(chart.slices.map((slice) => slice.negative), [false, false, false]);
  assert.equal(chart.empty, false);
  assert.deepEqual(chart.centre, { top: "Due by 25 Mar", bottom: "£90.00" });
});

test("segments cover positive slices contiguously", () => {
  const segs = Ch.segments([
    { key: "a", colour: "#1", value: 760 },
    { key: "b", colour: "#2", value: 1140 },
    { key: "c", colour: "#3", value: 100 },
  ]);
  assert.equal(segs.length, 3);
  assert.equal(segs[0].startFraction, 0);
  assert.equal(segs[segs.length - 1].endFraction, 1);
  let total = 0;
  for (let i = 0; i < segs.length; i += 1) {
    if (i > 0) assert.equal(segs[i].startFraction, segs[i - 1].endFraction);
    total += segs[i].endFraction - segs[i].startFraction;
  }
  assert.ok(Math.abs(total - 1) < 1e-9);
});

test("segments skip zero and negative values", () => {
  const withZero = Ch.segments([
    { key: "zero", colour: "#0", value: 0 },
    { key: "a", colour: "#1", value: 500 },
    { key: "b", colour: "#2", value: 300 },
  ]);
  assert.deepEqual(withZero.map((seg) => seg.key), ["a", "b"]);
  assert.equal(withZero[0].startFraction, 0);
  assert.equal(withZero[1].endFraction, 1);

  const withNegative = Ch.segments([
    { key: "negative", colour: "#0", value: -200 },
    { key: "zero", colour: "#1", value: 0 },
    { key: "positive", colour: "#2", value: 300 },
  ]);
  assert.equal(withNegative.length, 1);
  assert.equal(withNegative[0].key, "positive");
  assert.equal(withNegative[0].startFraction, 0);
  assert.equal(withNegative[0].endFraction, 1);
});

test("all non-positive gives empty model and no segments", () => {
  const chart = Ch.model({
    payday: "2026-03-25",
    leftOver: -200,
    budget: 0,
    upcoming: 0,
  });
  assert.equal(chart.empty, true);
  assert.deepEqual(Ch.segments(chart.slices), []);
  assert.match(Ch.svg(chart), /Nothing to chart yet/);
});

test("svg marks negative legend values and draws centre and legend", () => {
  const chart = Ch.model({
    payday: "2026-03-25",
    leftOver: -300,
    budget: 500,
    upcoming: 300,
  });
  assert.deepEqual(chart.slices.map((slice) => slice.negative), [true, false, false]);
  const out = Ch.svg(chart);
  assert.match(out, /class="[^"]*negative[^"]*"[^>]*>£-300\.00/);
  assert.match(out, /Due by 25 Mar/);
  assert.match(out, /£300\.00/);
  assert.match(out, /#9acd32/);
  assert.match(out, /#6495ed/);
  assert.match(out, /#ff7f50/);
  assert.match(out, /<circle class="donut-segment"/);
});
