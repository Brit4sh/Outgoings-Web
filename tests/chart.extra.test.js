const test = require("node:test");
const assert = require("node:assert/strict");
const Ch = require("../js/chart.js");

test("money formatters handle zero, negatives and grouping", () => {
  assert.equal(Ch.formatGBP(0.5), "£0.50");
  assert.equal(Ch.formatGBP(100), "£100.00");
  assert.equal(Ch.formatGBP(1234567.89), "£1,234,567.89");
  assert.equal(Ch.formatGBP(-0.5), "£-0.50");
  assert.equal(Ch.formatGBP(-1234.5), "£-1,234.50");
  assert.equal(Ch.formatGBPPlain(0), "£0.00");
  assert.equal(Ch.formatGBPPlain(-5), "£-5.00");
  assert.equal(Ch.formatGBPPlain(1234.5), "£1234.50");
  assert.equal(Ch.formatGBPPlain(0.1), "£0.10");
});

test("model flags negative and zero slices and formats centre plainly", () => {
  const chart = Ch.model({
    payday: "2026-12-25",
    leftOver: -200,
    budget: 0,
    upcoming: 1234.5,
  });
  assert.deepEqual(chart.slices.map((slice) => slice.negative), [true, false, false]);
  assert.deepEqual(chart.slices.map((slice) => slice.display), ["£-200.00", "£0.00", "£1,234.50"]);
  assert.equal(chart.empty, false);
  assert.deepEqual(chart.centre, { top: "Due by 25 Dec", bottom: "£1234.50" });
});

test("model tolerates missing result fields", () => {
  const chart = Ch.model({ payday: "2026-01-01" });
  assert.deepEqual(chart.slices.map((slice) => slice.value), [0, 0, 0]);
  assert.deepEqual(chart.slices.map((slice) => slice.display), ["£0.00", "£0.00", "£0.00"]);
  assert.equal(chart.empty, true);
  assert.deepEqual(chart.centre, { top: "Due by 1 Jan", bottom: "£0.00" });
});

test("segments handle single, equal and fractional slices", () => {
  const single = Ch.segments([{ key: "only", colour: "#1", value: 5 }]);
  assert.equal(single.length, 1);
  assert.equal(single[0].startFraction, 0);
  assert.equal(single[0].endFraction, 1);

  const equal = Ch.segments([
    { key: "a", colour: "#1", value: 1 },
    { key: "b", colour: "#2", value: 1 },
    { key: "c", colour: "#3", value: 1 },
  ]);
  assert.equal(equal.length, 3);
  equal.forEach((segment, index) => {
    assert.ok(Math.abs(segment.startFraction - index / 3) < 1e-9);
    assert.ok(Math.abs(segment.endFraction - (index + 1) / 3) < 1e-9);
  });

  assert.deepEqual(Ch.segments([]), []);
  assert.deepEqual(Ch.segments([{ key: "z", colour: "#0", value: 0 }]), []);
  assert.deepEqual(Ch.segments([
    { key: "neg", colour: "#0", value: -5 },
    { key: "nan", colour: "#0" },
  ]), []);
});

test("svg draws one segment per positive slice and skips negatives", () => {
  const chart = Ch.model({ payday: "2026-03-25", leftOver: -300, budget: 500, upcoming: 300 });
  const out = Ch.svg(chart);
  assert.equal((out.match(/class="donut-segment"/g) || []).length, 2);
  assert.equal((out.match(/class="donut-segment"[^>]*stroke="#9acd32"/g) || []).length, 0);
  assert.equal((out.match(/class="donut-segment"[^>]*stroke="#6495ed"/g) || []).length, 1);
  assert.equal((out.match(/class="donut-segment"[^>]*stroke="#ff7f50"/g) || []).length, 1);
  assert.match(out, /role="img"/);
  assert.match(out, /aria-label="Monthly budget breakdown"/);
});

test("empty svg shows placeholder ring and all three legend rows", () => {
  const chart = Ch.model({ payday: "2026-03-25", leftOver: 0, budget: 0, upcoming: 0 });
  const out = Ch.svg(chart);
  assert.match(out, /class="donut-empty"/);
  assert.equal((out.match(/class="donut-segment"/g) || []).length, 0);
  assert.match(out, /Nothing to chart yet/);
  for (const label of ["Left Over", "Budget", "Debits"]) assert.match(out, new RegExp(`>${label}<`));
});

test("svg escapes dynamic text and attributes", () => {
  const out = Ch.svg({
    slices: [{
      key: 'k"<&>', label: 'A<B&"C', colour: "#123456",
      value: 1, display: "£1.00", negative: false,
    }],
    centre: { top: "Due <by> &", bottom: "£1.00" },
    empty: false,
  });
  assert.match(out, /data-key="k&quot;&lt;&amp;&gt;"/);
  assert.match(out, />A&lt;B&amp;&quot;C</);
  assert.match(out, /Due &lt;by&gt; &amp;/);
  assert.doesNotMatch(out, />A<B/);
});
