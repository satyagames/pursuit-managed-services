// The leader report's page 1, "At a glance" (Prompt 51, Phase E: moved unchanged out of lib/exports/leader-report-layout.js, which passes it
// on): the client's logo and the Deloitte wordmark, the title band, four tiles, one takeaway per activity (as many as leave room, so page 1
// never needs a second page), the hardest and easiest question, how to read the report, and when it was made. Laid out with the page frame,
// lib/exports/leader-report-frame.js. Plain JS with JSDoc and no DOM.

import { wholePercent } from './leader-report.js';
import { numberWords } from '../results/results-chart-model.js';
import { PAGE, LEFT, WIDTH, BOTTOM, PLATE, leading, plural, sum } from './leader-report-frame.js';

/** The session's status on the cover (page 1), in one line each; the full "Session: ..." line, with the time it ended, is on the last page. */
export const SESSION_ENDED = 'This session had ended when the report was made.';
export const SESSION_NOT_ENDED = 'This session had not ended when the report was made, so answers may still arrive.';
export const WORDMARK_RATIO = 53 / 283.46; // height over width, the viewBox of components/DeloitteWordmark.svelte

export const HOW_TO_READ = Object.freeze([
  'Each activity has its own pages: its takeaway first, then every question with its chart.',
  'For a question with a correct answer the bars count first answers; the correct one has a tick and the word “Correct”.',
  'A figure that rests on fewer than five answers says so; how everything is counted is on the last page.',
]);

/**
 * Lays out page 1 on the frame's first page.
 * @param {ReturnType<typeof import('./leader-report-frame.js').createFrame>} frame
 * @param {import('./leader-report.js').LeaderReport} report @param {{ data: string, width: number, height: number } | null} logo
 */
export function layoutGlance(frame, report, logo) {
  const {
    accent, ink, MUTED, RULE, TINT, GREEN, wrap, fit, text, row, gap, paragraph, newPage, put,
  } = frame;
  frame.section = 'Summary';
  newPage();
  const { page } = frame;
  let { y } = frame;
  const markWidth = 34;
  const markHeight = markWidth * WORDMARK_RATIO;
  let headHeight = markHeight;
  if (logo && logo.width > 0 && logo.height > 0) {
    const dark = report.brand.plate === 'dark';
    const pad = dark ? 3 : 0;
    const scale = Math.min((62 - pad * 2) / logo.width, (22 - pad * 2) / logo.height);
    const [w, h] = [logo.width * scale, logo.height * scale];
    // A logo drawn for the dark plate (white artwork) would vanish on a white page: it keeps its plate.
    if (dark) page.items.push({ kind: 'rect', x: LEFT, y, w: w + pad * 2, h: h + pad * 2, fill: PLATE, radius: 1.5 });
    page.items.push({ kind: 'image', x: LEFT + pad, y: y + pad, w, h, data: logo.data });
    headHeight = Math.max(markHeight, h + pad * 2);
  }
  page.items.push({ kind: 'wordmark', x: PAGE.width - PAGE.right - markWidth, y: y + (headHeight - markHeight) / 2, w: markWidth });
  y += headHeight + 7;

  // The title band, in the client's colour: the one place the report wears it.
  const inner = WIDTH - 16;
  const band = [
    { size: 9, bold: true, lines: ['LEADER REPORT'], after: 1.5 },
    { size: 25, bold: true, lines: fit(report.meta.clientName, inner, 25, true, 3), after: 1 },
    ...(report.meta.eventTitle ? [{ size: 13, bold: false, lines: fit(report.meta.eventTitle, inner, 13, false, 2), after: 0.5 }] : []),
    { size: 11, bold: false, lines: fit(report.meta.dateText || 'No date recorded', inner, 11), after: 0 },
  ];
  const bandHeight = 14 + sum(band.map((part) => part.lines.length * leading(part.size) + part.after));
  page.items.push({ kind: 'rect', x: LEFT, y, w: WIDTH, h: bandHeight, fill: accent, radius: 2, role: 'title-band' });
  let cursor = y + 7;
  for (const part of band) {
    for (const line of part.lines) {
      page.items.push({ ...text(LEFT + 8, cursor, inner, line, part.size, { bold: part.bold, color: ink, role: 'title-band' }) });
      cursor += leading(part.size);
    }
    cursor += part.after;
  }
  y += bandHeight + 7;

  // At a glance: four tiles, what each activity found, the hardest and easiest question, how to read the report, and when it was made. It is
  // laid out with as many activities as leave room for the rest, so page 1 never needs a second page; any left over are counted in one line.
  const { summary } = report;
  const questionCount = report.activities.reduce((total, activity) => total + activity.questions.length, 0);
  const tileWidth = (WIDTH - 15) / 4;
  const tiles = [
    { figure: summary.joined.toLocaleString('en-US'), label: 'People who joined', detail: 'Everyone who opened it' },
    { figure: summary.answeredSomething.toLocaleString('en-US'), label: 'People who answered', detail: summary.answeredNothing > 0 ? `${summary.answeredNothing} answered nothing` : '' },
    { figure: summary.answers.toLocaleString('en-US'), label: summary.answers === 1 ? 'Answer' : 'Answers', detail: `Across ${numberWords(questionCount)} ${questionCount === 1 ? 'question' : 'questions'}` },
    { figure: `${summary.finishedAll} of ${summary.joined}`, label: 'Finished every activity', detail: summary.joined > 0 ? `${wholePercent((summary.finishedAll / summary.joined) * 100)} of those who joined` : '' },
  ];
  const tileHeight = 33;
  const tileItems = tiles.flatMap((tile, index) => {
    const x = LEFT + index * (tileWidth + 5);
    const label = fit(tile.label, tileWidth - 9, 8.8, true, 2);
    return [
      { kind: 'rect', x, y: 0, w: tileWidth, h: tileHeight, stroke: RULE, radius: 2 },
      { kind: 'rect', x: x + 3, y: 4.5, w: 1.1, h: tileHeight - 9, fill: GREEN },
      text(x + 6.5, 3.2, tileWidth - 9, fit(tile.figure, tileWidth - 9, 20, true)[0], 20, { bold: true }),
      ...label.map((line, at) => text(x + 6.5, 12.6 + at * leading(8.8), tileWidth - 9, line, 8.8, { bold: true })),
      ...fit(tile.detail, tileWidth - 9, 8, false, 2).filter(Boolean).map((line, at) => text(x + 6.5, 12.6 + label.length * leading(8.8) + 0.4 + at * leading(8), tileWidth - 9, line, 8, { color: MUTED })),
    ];
  });
  const heading = (title, size = 11) => row(leading(size) + 1.5, [text(LEFT, 0, WIDTH, title, size, { bold: true })], true);

  const takeaways = report.activities.map((activity) => {
    const title = fit(`${activity.title}${activity.off ? ' (switched off)' : ''}`, 46, 9.2, true, 2);
    const said = fit(activity.summary.takeaway, WIDTH - 54, 8.8, false, 3);
    const h = Math.max(title.length * leading(9.2), said.length * leading(8.8)) + 2.2;
    return row(h, [
      { kind: 'rect', x: LEFT, y: 0.3, w: 0.9, h: h - 2, fill: GREEN },
      ...title.map((line, at) => text(LEFT + 3.5, at * leading(9.2), 46, line, 9.2, { bold: true })),
      ...said.map((line, at) => text(LEFT + 54, at * leading(8.8) + 0.2, WIDTH - 54, line, 8.8, { role: 'takeaway' })),
    ]);
  });

  const highlights = [heading('Hardest and easiest question')];
  // (Phase 20: a session with the confidence check says how far confidence moved, in confidence-shift.js's one line.)
  if (summary.confidence) highlights.push(...paragraph(summary.confidence.line, { size: 8.8 }), gap(1.6));
  highlights.push(...paragraph(summary.averageScore === null ? 'No graded question was answered, so there is no first-try score.' : `Average first-try score: ${wholePercent(summary.averageScore)}, over ${plural(summary.scored, 'participant')}.`, { size: 8.8, color: MUTED }), gap(1.6));
  if (summary.hardest && summary.easiest) {
    const boxWidth = (WIDTH - 6) / 2;
    const boxes = [['Hardest (fewest right first time)', summary.hardest], ['Easiest (most right first time)', summary.easiest]].map(([label, question], index) => {
      const x = LEFT + index * (boxWidth + 6);
      const prompt = fit(question.prompt, boxWidth - 10, 9.6, true, 3);
      const items = [
        text(x + 5, 3, boxWidth - 10, label, 8.4, { bold: true, color: MUTED }),
        text(x + 5, 3 + leading(8.4), boxWidth - 10, fit(`Question ${question.number}, ${question.activity}`, boxWidth - 10, 8.2)[0], 8.2, { color: MUTED }),
        ...prompt.map((line, at) => text(x + 5, 4 + leading(8.4) + leading(8.2) + at * leading(9.6), boxWidth - 10, line, 9.6, { bold: true })),
        text(x + 5, 5 + leading(8.4) + leading(8.2) + prompt.length * leading(9.6), boxWidth - 10, `${question.right} of ${question.answered} right first time (${wholePercent(question.percent)})`, 9.2),
      ];
      return { x, items, h: 9 + leading(8.4) + leading(8.2) + prompt.length * leading(9.6) + leading(9.2) };
    });
    const h = Math.max(...boxes.map((box) => box.h));
    highlights.push(row(h, boxes.flatMap((box) => [{ kind: 'rect', x: box.x, y: 0, w: boxWidth, h, stroke: RULE, radius: 2 }, ...box.items])));
  } else if (summary.flat) {
    highlights.push(...paragraph(summary.flat.questions === 1
      ? `Only one graded question was answered (${wholePercent(summary.flat.percent)} right first time), so there is nothing to compare.`
      : `All ${summary.flat.questions} graded questions had the same share right first time (${wholePercent(summary.flat.percent)}), so none stands out.`, { color: MUTED }));
  } else highlights.push(...paragraph('No graded question was answered, so there is no hardest or easiest question.', { color: MUTED }));

  // How to read this report: a tinted box of three lines, each a bullet.
  const readLines = HOW_TO_READ.flatMap((line) => wrap(line, WIDTH - 16, 8.4).map((part, at) => ({ part, first: at === 0 })));
  const readHeight = 6.5 + leading(9.5) + 1 + readLines.length * leading(8.4);
  const howToRead = row(readHeight, [
    { kind: 'rect', x: LEFT, y: 0, w: WIDTH, h: readHeight, fill: TINT, stroke: RULE, radius: 2, role: 'how-to-read' },
    text(LEFT + 5, 3.2, WIDTH - 10, 'How to read this report', 9.5, { bold: true, role: 'how-to-read' }),
    ...readLines.flatMap(({ part, first }, at) => {
      const top = 3.2 + leading(9.5) + 1 + at * leading(8.4);
      return [...(first ? [text(LEFT + 5, top, 3, '•', 8.4, { color: MUTED, role: 'how-to-read' })] : []), text(LEFT + 9, top, WIDTH - 14, part, 8.4, { role: 'how-to-read', bullet: first })];
    }),
  ]);

  // Then one line: when it was made, and where the counting rules are; and (Phase 8) whether the session had ended: a leader who reads only page 1
  // of a report made during the event must learn that answers are still arriving, so a session that had not ended says so in bold. A sample client's
  // content not yet confirmed (Phase 9b, SAM-2) and answers that could not be read (DI-6) are said here too, in bold.
  const closing = [
    ...paragraph(`Made on ${report.meta.generated} from the answers saved for this session. How the numbers are counted is on the last page.`, { size: 8.8, color: MUTED }),
    gap(1.6),
    ...paragraph(report.meta.ended ? SESSION_ENDED : SESSION_NOT_ENDED, report.meta.ended ? { size: 8.8, color: MUTED } : { size: 9.2, bold: true }),
    ...(report.meta.sampleNotice ? [gap(1.6), ...paragraph(report.meta.sampleNotice, { size: 9.2, bold: true })] : []),
    ...(report.meta.unreadableNotice ? [gap(1.6), ...paragraph(report.meta.unreadableNotice, { size: 9.2, bold: true })] : []),
  ];

  const coverRows = (shown) => {
    const hidden = takeaways.length - shown;
    return [
      row(leading(14) + 1.5, [text(LEFT, 0, WIDTH, 'At a glance', 14, { bold: true })], true),
      row(1.4, [{ kind: 'rect', x: LEFT, y: 0, w: 22, h: 0.9, fill: GREEN }], true),
      gap(2.5),
      row(tileHeight, tileItems),
      gap(6),
      heading('What each activity found'),
      ...(takeaways.length === 0 ? paragraph('This session has no activity that is switched on.', { color: MUTED }) : takeaways.slice(0, shown)),
      ...(hidden > 0 ? paragraph(`And ${numberWords(hidden)} more ${hidden === 1 ? 'activity' : 'activities'}, each on its own pages.`, { size: 8.8, color: MUTED }) : []),
      gap(5),
      ...highlights,
      gap(5),
      howToRead,
      gap(4),
      ...closing,
    ];
  };
  frame.y = y;
  const room = BOTTOM - y;
  let shown = takeaways.length;
  while (shown > 0 && sum(coverRows(shown).map((box) => box.h)) > room) shown -= 1;
  for (const box of coverRows(shown)) put(box);
}
