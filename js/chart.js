(function (O) {
  "use strict";

  const D = O.Date || (typeof require === "function" ? require("./date.js") : null);

  const SLICES = [
    { key: "leftOver", label: "Left Over", colour: "#9acd32", field: "leftOver" },
    { key: "budget", label: "Budget", colour: "#6495ed", field: "budget" },
    { key: "debits", label: "Debits", colour: "#ff7f50", field: "upcoming" },
  ];

  function formatGBP(n) {
    return "£" + Number(n).toLocaleString("en-GB", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function formatGBPPlain(n) {
    return "£" + Number(n).toFixed(2);
  }

  function model(result) {
    const slices = SLICES.map((slice) => {
      const value = Number(result[slice.field]) || 0;
      return {
        key: slice.key,
        label: slice.label,
        colour: slice.colour,
        value,
        display: formatGBP(value),
        negative: value < 0,
      };
    });
    const centre = {
      top: "Due by " + D.formatShort(result.payday),
      bottom: formatGBPPlain(Number(result.upcoming) || 0),
    };
    const empty = !slices.some((slice) => slice.value > 0);
    return { slices, centre, empty };
  }

  function segments(slices) {
    const total = slices.reduce((sum, slice) => sum + (slice.value > 0 ? slice.value : 0), 0);
    if (total <= 0) return [];
    const result = [];
    let cumulative = 0;
    for (const slice of slices) {
      if (!(slice.value > 0)) continue;
      const startFraction = cumulative / total;
      cumulative += slice.value;
      result.push({
        key: slice.key,
        colour: slice.colour,
        startFraction,
        endFraction: cumulative / total,
      });
    }
    return result;
  }

  function escapeText(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const CX = 160;
  const CY = 100;
  const RADIUS = 72;
  const STROKE = 32;

  function svg(chart) {
    const { slices, centre, empty } = chart;
    const arcs = segments(slices).map((segment) => {
      const length = (segment.endFraction - segment.startFraction) * 100;
      const offset = -segment.startFraction * 100;
      return `<circle class="donut-segment" data-key="${escapeText(segment.key)}" cx="${CX}" cy="${CY}" r="${RADIUS}" fill="none" stroke="${segment.colour}" stroke-width="${STROKE}" pathLength="100" stroke-dasharray="${length} ${100 - length}" stroke-dashoffset="${offset}" transform="rotate(-90 ${CX} ${CY})"></circle>`;
    }).join("");
    const ring = empty
      ? `<circle class="donut-empty" cx="${CX}" cy="${CY}" r="${RADIUS}" fill="none" stroke="var(--outline)" stroke-width="${STROKE}"></circle>`
      : arcs;
    const legend = slices.map((slice, index) => {
      const y = 238 + index * 22;
      const negativeClass = slice.negative ? " negative" : "";
      return `<g class="legend-entry">
        <rect x="40" y="${y - 12}" width="14" height="14" rx="3" fill="${slice.colour}"></rect>
        <text class="legend-label" x="62" y="${y}">${escapeText(slice.label)}</text>
        <text class="legend-value${negativeClass}" x="280" y="${y}" text-anchor="end">${escapeText(slice.display)}</text>
      </g>`;
    }).join("");
    const emptyText = empty
      ? `<text class="chart-empty" x="${CX}" y="210" text-anchor="middle">Nothing to chart yet</text>`
      : "";
    return `<svg class="chart" viewBox="0 0 320 300" role="img" aria-label="Monthly budget breakdown">
      <g class="donut">${ring}</g>
      <text class="centre-top" x="${CX}" y="${CY - 6}" text-anchor="middle">${escapeText(centre.top)}</text>
      <text class="centre-bottom" x="${CX}" y="${CY + 18}" text-anchor="middle">${escapeText(centre.bottom)}</text>
      ${emptyText}
      <g class="legend">${legend}</g>
    </svg>`;
  }

  O.Chart = { formatGBP, formatGBPPlain, model, segments, svg };

  if (typeof module !== "undefined") module.exports = O.Chart;
})(globalThis.Outgoings = globalThis.Outgoings || {});
