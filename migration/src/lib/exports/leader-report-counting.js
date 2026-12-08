// The leader report's last section, "How the numbers are counted" (Prompt 51, Phase E: moved unchanged out of lib/exports/leader-report-layout.js,
// which passes it on): which session, and every rule the figures follow (lib/exports/leader-report.js's COUNTING_RULES and notes), with a line for
// a character the font cannot print when there was one. Laid out with the page frame, lib/exports/leader-report-frame.js. Plain JS with JSDoc and no DOM.

import { LIVE_FILES_NOTE } from './leader-report.js';
import { MISSING } from './report-fonts.js';
import { LEFT, WIDTH, leading, sum } from './leader-report-frame.js';

/**
 * Lays out the last section.
 * @param {ReturnType<typeof import('./leader-report-frame.js').createFrame>} frame @param {import('./leader-report.js').LeaderReport} report
 * @param {boolean} noteMissing whether a character could not be printed
 */
export function layoutCounting(frame, report, noteMissing) {
  const {
    MUTED, RULE, TINT, wrap, text, row, gap, block, startSection,
  } = frame;
  startSection('How the numbers are counted', 'Every figure and name in this report follows these rules.');
  const aboutWidth = WIDTH - 12;
  const about = [];
  const aboutLine = (value, style = {}) => {
    const size = style.size ?? 8.4;
    const lines = wrap(value, aboutWidth - (style.indent ?? 0), size, style.bold);
    lines.forEach((line, index) => about.push({ line, size, ...style, after: index === lines.length - 1 ? style.after ?? 0 : 0 }));
  };
  aboutLine('About this report', { size: 11, bold: true, after: 1.2 });
  aboutLine(`Session: ${[report.meta.clientName, report.meta.eventTitle, report.meta.dateText].filter(Boolean).join(', ')}. ${report.meta.status}.`, { after: 1.6 });
  const notes = [...report.rules, LIVE_FILES_NOTE, ...report.notes, ...(noteMissing ? [`A character this report’s font cannot print (an emoji, a script other than Latin) appears as ${MISSING}. The participant CSV holds every answer in full.`] : [])];
  for (const note of notes) {
    const from = about.length;
    aboutLine(note, { indent: 3.4, after: 0.7 });
    about[from].bullet = true;
  }
  const aboutHeight = 10 + sum(about.map((part) => leading(part.size) + (part.after ?? 0)));
  const aboutItems = [{ kind: 'rect', x: LEFT, y: 0, w: WIDTH, h: aboutHeight, fill: TINT, stroke: RULE, radius: 2 }];
  let cursor = 5;
  for (const part of about) {
    if (part.bullet) aboutItems.push(text(LEFT + 6, cursor, 3, '•', part.size, { color: MUTED }));
    aboutItems.push(text(LEFT + 6 + (part.indent ?? 0), cursor, aboutWidth - (part.indent ?? 0), part.line, part.size, { bold: part.bold }));
    cursor += leading(part.size) + (part.after ?? 0);
  }
  block([row(aboutHeight, aboutItems), gap(7)]);
}
