// The leader report's page frame (Prompt 51, Phase E: moved unchanged out of lib/exports/leader-report-layout.js, which passes it on): the A4
// page and its margins, the measure of a line in the embedded fonts (lib/exports/report-fonts.js), and the one helper each section of the
// report is laid out with. createFrame() holds what used to be compose()'s own: the colours of every page, the text and row helpers, a
// question's chart as rows, and the flow of rows onto pages (the page being filled, where on it, its section and running head). The
// sections (leader-report-glance.js, -activities.js, -people.js, -counting.js) are given it; leader-report-layout.js adds the running head and
// foot. Plain JS with JSDoc and no DOM.

import { chartFigure } from '../results/results-chart-figure.js';
import { LOOK } from './report-look.js';

/** @typedef {import('./leader-report.js').LeaderReport} LeaderReport */
/** @typedef {{ kind: string, x: number, y: number, [key: string]: any }} Item */
/** @typedef {{ h: number, items: Item[], glue?: boolean }} RowBox */

export const PAGE = Object.freeze({ width: 210, height: 297, left: 16, right: 16, top: 16, bottom: 19 });
export const CONFIDENTIAL = 'Confidential – internal';
export const WORDMARK_RATIO = 53 / 283.46; // height over width, the viewBox of components/DeloitteWordmark.svelte

export const LEFT = PAGE.left;
export const WIDTH = PAGE.width - PAGE.left - PAGE.right;
export const BOTTOM = PAGE.height - PAGE.bottom;
export const HEADER = 10; // the running head of every page but the cover
export const PT = 25.4 / 72;
export const PLATE = '#0B1F3A';

export const leading = (size) => size * PT * 1.36;
export const baseline = (size) => size * PT * 1.02;
export const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
export const sum = (values) => values.reduce((total, value) => total + value, 0);

/**
 * What every section of the report is laid out with: its colours, its text and row helpers, and the flow of rows onto pages.
 * @param {LeaderReport} report @param {ReturnType<typeof import('./report-fonts.js').createMeasure>} measure
 * @param {import('../results/results-palette.js').Palette} palette the pack's Light look of the Results palette
 */
export function createFrame(report, measure, palette) {
  // (Prompt 34) The title band is the app's deep green with white words: no client colour in the file (its name and logo stay).
  const [accent, ink] = [LOOK.deep, LOOK.onDeep];
  const joined = report.summary.joined;
  // The words and rules of every page are the Results palette's: black and its secondary grey (brand guide p. 37), its gridline grey and shade.
  const INK = palette.text;
  const MUTED = palette.textSecondary;
  const RULE = palette.grid;
  const TINT = palette.bandShade;
  const GREEN = palette.brand;

  // ---- Text -------------------------------------------------------------------------------------------------------------------------

  /** Lines that fit `width`. A word longer than a line is broken; a line break in the text (a comment) is kept. */
  function wrap(value, width, size, bold = false, keepBreaks = false) {
    const lines = [];
    const space = measure.width(' ', size, bold);
    for (const paragraph of measure.clean(value, { keepBreaks }).split('\n')) {
      let line = '';
      let used = 0;
      for (const word of paragraph.split(' ')) {
        if (!word) continue;
        const wide = measure.width(word, size, bold);
        if (line && used + space + wide <= width) { line += ` ${word}`; used += space + wide; continue; }
        if (line) lines.push(line);
        let rest = word;
        while (measure.width(rest, size, bold) > width && rest.length > 1) {
          let cut = 1;
          while (cut < rest.length && measure.width(rest.slice(0, cut + 1), size, bold) <= width) cut += 1;
          lines.push(rest.slice(0, cut));
          rest = rest.slice(cut);
        }
        line = rest;
        used = measure.width(rest, size, bold);
      }
      lines.push(line);
    }
    while (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
    return lines;
  }

  /** At most `max` lines; the last ends in an ellipsis when something was left out. Never used for a comment. */
  function fit(value, width, size, bold = false, max = 1) {
    const lines = wrap(value, width, size, bold);
    if (lines.length <= max) return lines;
    let last = `${lines[max - 1]}…`;
    while (last.length > 1 && measure.width(last, size, bold) > width) last = `${last.slice(0, -2)}…`;
    return [...lines.slice(0, max - 1), last];
  }

  /** @returns {Item} one line, its baseline `top` below the row's top */
  const text = (x, top, w, line, size, style = {}) => ({ kind: 'text', x, y: top + baseline(size), w, text: line, size, color: INK, ...style });
  /** @returns {RowBox} */
  const row = (h, items = [], glue = false) => ({ h, items, glue });
  const gap = (h) => row(h);

  /** A paragraph: one row a line. */
  function paragraph(value, { x = LEFT, w = WIDTH - (x - LEFT), size = 9.5, bold = false, color = INK, max = 0, glue = false, keepBreaks = false, bar = '' } = {}) {
    const lines = max ? fit(value, w, size, bold, max) : wrap(value, w, size, bold, keepBreaks);
    return lines.map((line, index) => row(leading(size), [
      ...(bar ? [{ kind: 'rect', x: LEFT, y: -0.1, w: 0.7, h: leading(size) + 0.1, fill: bar }] : []),
      text(x, 0, w, line, size, { bold, color }),
    ], glue || index < lines.length - 1 && lines.length <= 3));
  }

  /** The measure the chart figure lays its words out with: the embedded fonts', and fit() where a line may be cut. */
  const figureMeasure = {
    wrap: (value, width, size, bold, max) => (max ? fit(value, width, size, bold, max) : wrap(value, width, size, bold)),
    width: (value, size, bold) => measure.width(measure.clean(value), size, bold),
    lineHeight: leading,
  };

  /** Rows marked with what they are (a test finds a chart's words by it); the writer draws them as any other. */
  const marked = (rows, role) => rows.map((box) => ({ ...box, items: box.items.map((item) => ({ ...item, role })) }));

  /**
   * A question's chart as rows: one for each bar (a chart longer than what is left of a page carries on overleaf between two bars), or one for a
   * split bar, a scale or the words. A text item's top becomes its baseline, as this file places text.
   */
  function figureRows(chart, x, width) {
    const figure = chartFigure(chart, { x, width, palette, measure: figureMeasure, size: 9, maxLabelLines: 4, comments: 0, plot: 22, points: true });
    if (figure.items.length === 0) return [];
    const cuts = [0, ...(figure.breaks?.length ? figure.breaks : [figure.h])];
    return cuts.slice(0, -1).map((top, index) => {
      const bottom = cuts[index + 1];
      const last = index === cuts.length - 2;
      const inRow = figure.items.filter((item) => item.y >= top - 0.01 && (last || item.y < bottom - 0.01));
      return row(bottom - top, inRow.map((item) => {
        const y = item.y - top;
        if (item.kind === 'text') return { ...item, y: y + baseline(item.size), text: measure.clean(item.text) };
        if (item.kind === 'line') return { ...item, y, y2: item.y2 - top };
        return { ...item, y };
      }));
    });
  }

  // ---- Pages ------------------------------------------------------------------------------------------------------------------------

  /** @type {{ items: Item[], section: string }[]} */
  const pages = [];
  let page = /** @type {{ items: Item[], section: string }} */ (/** @type {unknown} */ (null));
  let y = 0;
  let top = 0;
  let section = '';
  let head = '';
  const newPage = () => {
    page = { items: [], section, head };
    pages.push(page);
    top = pages.length === 1 ? PAGE.top : PAGE.top + HEADER;
    y = top;
  };
  const put = (box) => {
    for (const item of box.items) page.items.push({ ...item, y: item.y + y, ...(item.y2 === undefined ? {} : { y2: item.y2 + y }) });
    y += box.h;
  };
  /** Places rows: together on one page when they fit one, and otherwise row by row. */
  function block(rows, { keep = true } = {}) {
    // (Space at the end of a block is not part of what has to fit.)
    let last = rows.length;
    while (last > 0 && rows[last - 1].items.length === 0) last -= 1;
    const total = sum(rows.slice(0, last).map((box) => box.h));
    if (keep && total > BOTTOM - y && total <= BOTTOM - (PAGE.top + HEADER) && y > top) newPage();
    rows.forEach((box, index) => {
      if (box.items.length === 0 && y === top) return; // no space at the top of a page
      let need = box.h;
      for (let next = index; rows[next].glue && next + 1 < rows.length; next += 1) need += rows[next + 1].h;
      if (need > BOTTOM - y && y > top) newPage();
      if (box.items.length === 0 && y === top) return;
      put(box);
    });
  }
  function startSection(title, intro) {
    section = title;
    head = title;
    newPage();
    block([
      row(leading(16) + 1, [text(LEFT, 0, WIDTH, fit(title, WIDTH, 16, true)[0], 16, { bold: true })], true),
      row(1.4, [{ kind: 'rect', x: LEFT, y: 0, w: 22, h: 0.9, fill: GREEN }], true),
      gap(2.5),
      ...marked(paragraph(intro, { size: 8.8, color: MUTED }), 'section-intro'),
      gap(4),
    ], { keep: false });
  }

  return {
    accent, ink, joined, palette, INK, MUTED, RULE, TINT, GREEN, wrap, fit, text, row, gap, paragraph, figureMeasure, marked, figureRows,
    pages, newPage, put, block, startSection,
    get page() { return page; },
    get y() { return y; },
    set y(value) { y = value; },
    get head() { return head; },
    set head(value) { head = value; },
    set section(value) { section = value; },
  };
}
