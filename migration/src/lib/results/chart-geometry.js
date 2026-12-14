// The geometry of the Results charts (Prompt 59): a bar's length, a column's height and the baseline's place, as shares of their room (0 to
// 100). The figures are the models' (lib/results/results-chart-model.js, dashboard-model.js, confidence-shift.js); nothing here counts.
// Plain JS, no DOM. scripts/test-chart-geometry.js holds it.

/** A value on a scale that ends at `top`, as a share of 100: 0 when there is no figure or no scale. @param {number | null | undefined} value @param {number} top */
export function barShare(value, top) {
  if (!(top > 0) || value === null || value === undefined) return 0;
  return Math.max(0, Math.min(100, (value / top) * 100));
}

/** Each value as a share of the tallest (or of `peak` when given, so two runs can share one). @param {(number | null | undefined)[]} values @param {number} [peak] */
export function columnShares(values, peak = Math.max(0, ...values.map((value) => value ?? 0))) {
  return values.map((value) => barShare(value, peak));
}

/** The place of the last row that has a figure, or -1. @template T @param {T[]} rows @param {(row: T) => number | null | undefined} figure */
export function latestIndex(rows, figure) {
  for (let at = rows.length - 1; at >= 0; at -= 1) if (figure(rows[at]) !== null && figure(rows[at]) !== undefined) return at;
  return -1;
}
