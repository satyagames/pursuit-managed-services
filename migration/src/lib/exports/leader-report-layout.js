// The leader report, placed on A4 pages. Input: the report as data (lib/exports/leader-report.js) and a measure made from the embedded
// fonts (lib/exports/report-fonts.js). Output: pages of primitives in millimetres, which lib/exports/leader-report-pdf.js only draws:
//   { kind: 'text', x, y, w, text, size, bold?, color, align? }   ONE line; y is the baseline; w is the box it must stay inside
//   { kind: 'rect', x, y, w, h, fill?, stroke?, radius? }
//   { kind: 'line', x, y, x2, y2, color, width? }                width in mm (0.2 when it is not given)
//   { kind: 'tick' | 'cross', x, y, size, color }                the mark beside a right or a wrong answer (never colour alone)
//   { kind: 'image', x, y, w, h, data }                          the client's logo
//   { kind: 'wordmark', x, y, w }                                the Deloitte wordmark
// Everything is measured here, so a test can check that no line leaves its box or the page without opening a PDF.
//
// How it flows. Content is a list of ROWS (a height and its items); a block of rows stays on one page when it fits a page, and
// otherwise breaks between rows (a long comment is one row a line, so it carries on overleaf and is never cut). A row marked
// `glue` is never the last on a page.
//
// Each question's chart in "Results by activity" (Phase 11b) is the Live display's: lib/results/results-chart-figure.js draws the chart model's bars, split,
// scale or words in the Results palette (lib/results/results-palette.js, from styles/results-tokens.css), with its headline and "N of M got it right first
// time" above it.
//
// Phase 13 (EXPORT-DESIGN.md): page 1 is "At a glance" (four tiles, one takeaway per activity from lib/results/export-summary.js, the hardest and easiest
// question, how to read the report) and never needs a second page; each activity then starts a page of its own under a band with its title, its
// three numbers and its takeaway, and each question is one framed card that is never split. Prompt 34: the app's Light look (lib/exports/report-look.js,
// packPalette): the title band deep green, an activity's band the pale green, the charts as the pack's; no client colour (its name and logo stay).
//
// Prompt 51, Phase E: this file is the one door, as it was, and holds what joins the sections: the page frame is lib/exports/leader-report-frame.js,
// page 1 leader-report-glance.js, the activities leader-report-activities.js, the people leader-report-people.js and the counting rules
// leader-report-counting.js, each moved unchanged; the running head and foot of every page are here.
//
// Plain JS with JSDoc and no DOM.

import { packPalette } from './report-look.js';
import { CONFIDENTIAL, LEFT, PAGE, WIDTH, createFrame } from './leader-report-frame.js';
import { layoutGlance } from './leader-report-glance.js';
import { layoutActivities } from './leader-report-activities.js';
import { layoutPeople } from './leader-report-people.js';
import { layoutCounting } from './leader-report-counting.js';

export { CONFIDENTIAL, PAGE } from './leader-report-frame.js';
export { HOW_TO_READ, SESSION_ENDED, SESSION_NOT_ENDED, WORDMARK_RATIO } from './leader-report-glance.js';

/** @typedef {import('./leader-report.js').LeaderReport} LeaderReport */
/** @typedef {import('./leader-report-frame.js').Item} Item */

/**
 * @param {LeaderReport} report
 * @param {ReturnType<typeof import('./report-fonts.js').createMeasure>} measure
 * @param {{ logo?: { data: string, width: number, height: number } | null, palette: import('../results/results-palette.js').Palette }} assets The palette is the Results palette (lib/results/results-palette.js).
 * @returns {{ pages: { items: Item[], section: string }[], missing: number }}
 */
export function layoutLeaderReport(report, measure, { logo = null, palette } = /** @type {any} */ ({})) {
  if (!palette) throw new Error('layoutLeaderReport needs the Results palette (lib/results-palette.js).');
  // (Prompt 34) The app's Light look, as the pack's: its charts and words in packPalette, its bands in report-look.js's colours.
  palette = packPalette('light', palette);
  const before = measure.stats.missing;
  let pages = compose(report, measure, logo, false, palette);
  const missing = measure.stats.missing - before;
  // Something could not be printed: say so on the cover, which means laying the pages out once more.
  if (missing > 0) pages = compose(report, measure, logo, true, palette);
  return { pages, missing };
}

function compose(report, measure, logo, noteMissing, palette) {
  const frame = createFrame(report, measure, palette);
  const { pages, fit, text, MUTED, RULE } = frame;
  layoutGlance(frame, report, logo);
  layoutActivities(frame, report);
  layoutPeople(frame, report);
  layoutCounting(frame, report, noteMissing);

  // ---- Running head and foot --------------------------------------------------------------------------------------------------------

  const client = fit(report.meta.clientName, 70, 7.8)[0];
  pages.forEach((sheet, index) => {
    if (index > 0) {
      sheet.items.push(
        text(LEFT, PAGE.top - 0.6, 110, fit(`${report.meta.clientName}, leader report`, 110, 7.8)[0], 7.8, { color: MUTED }),
        text(LEFT + WIDTH - 64, PAGE.top - 0.6, 64, fit(sheet.head || sheet.section, 64, 7.8)[0], 7.8, { color: MUTED, align: 'right' }),
        { kind: 'line', x: LEFT, y: PAGE.top + 4.6, x2: LEFT + WIDTH, y2: PAGE.top + 4.6, color: RULE },
      );
    }
    const foot = PAGE.height - 13.5;
    sheet.items.push(
      { kind: 'line', x: LEFT, y: foot - 2.2, x2: LEFT + WIDTH, y2: foot - 2.2, color: RULE },
      text(LEFT, foot, 50, CONFIDENTIAL, 7.8, { color: MUTED }),
      text(LEFT + 54, foot, 70, client, 7.8, { color: MUTED, align: 'center' }),
      text(LEFT + WIDTH - 50, foot, 50, `Page ${index + 1} of ${pages.length}`, 7.8, { color: MUTED, align: 'right' }),
    );
  });
  return pages;
}
