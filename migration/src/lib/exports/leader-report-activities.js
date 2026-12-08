// The leader report's "Results by activity" (Prompt 51, Phase E: moved unchanged out of lib/exports/leader-report-layout.js, which passes it on):
// each activity starts a page of its own under a band with its title, its three numbers and its takeaway, and each question is one framed card
// that is never split, with the Live display's chart (lib/results/results-chart-figure.js), its headline and its facts; a graded activity ends with
// its scoreboard. Laid out with the page frame, lib/exports/leader-report-frame.js. Plain JS with JSDoc and no DOM.

import { wholePercent } from './leader-report.js';
import { LOOK } from './report-look.js';
import { fewAnswersLine } from '../results/results-chart-model.js';
import { PAGE, LEFT, WIDTH, BOTTOM, HEADER, leading, plural } from './leader-report-frame.js';

/**
 * Lays out every activity's pages.
 * @param {ReturnType<typeof import('./leader-report-frame.js').createFrame>} frame @param {import('./leader-report.js').LeaderReport} report
 */
export function layoutActivities(frame, report) {
  const {
    joined, palette, INK, MUTED, RULE, GREEN, wrap, fit, text, row, gap, paragraph, marked, figureRows, newPage, block, startSection,
  } = frame;
  startSection('Results by activity', 'Each activity starts a new page with what it found, then every question as the Live display shows it. For a question with a correct answer the bars count first answers only; the correct answer is in bold, with a tick and the word “Correct”.');
  if (report.activities.length === 0) block(paragraph('This session has no activity that is switched on, so there are no results.', { color: MUTED }));
  const indent = LEFT + 12;
  const cardWidth = WIDTH - 16;
  /** Rows stacked into one, so they can only be placed together (and framed). */
  const stack = (rows) => {
    let top = 0;
    const items = [];
    for (const box of rows) {
      for (const item of box.items) items.push({ ...item, y: item.y + top, ...(item.y2 === undefined ? {} : { y2: item.y2 + top }) });
      top += box.h;
    }
    return { h: top, items };
  };
  report.activities.forEach((activity, order) => {
    frame.head = activity.title;
    if (order > 0) newPage();
    else frame.page.head = frame.head;
    const { summary: found } = activity;
    const answers = activity.questions.reduce((total, question) => total + question.respondents, 0);
    // The band: the activity's title, whether it is switched off, its purpose line, its three numbers and its takeaway.
    const parts = [
      ...fit(activity.title, WIDTH - 10, 13, true, 2).map((line) => ({ line, size: 13, bold: true, role: 'activity-title' })),
      ...(activity.off ? [{ line: 'Switched off when this report was made.', size: 8.4, color: MUTED }] : []),
      ...(activity.description ? fit(activity.description, WIDTH - 10, 8.8, false, 2).map((line) => ({ line, size: 8.8, color: MUTED })) : []),
      { line: `${plural(activity.questions.length, 'question')} · ${plural(answers, 'answer')} · ${activity.finished} of ${joined} finished`, size: 9, color: MUTED, after: 1.4 },
      ...wrap(found.takeaway, WIDTH - 10, 9.6, true).map((line) => ({ line, size: 9.6, bold: true, role: 'takeaway' })),
    ];
    const bandH = parts.reduce((total, part) => total + leading(part.size) + (part.after ?? 0), 0) + 8;
    let top = 4;
    const bandItems = [
      { kind: 'rect', x: LEFT, y: 0, w: WIDTH, h: bandH, fill: LOOK.greenWash, radius: 2, role: 'activity-band' },
      { kind: 'rect', x: LEFT, y: 0, w: 1.4, h: bandH, fill: GREEN },
    ];
    for (const part of parts) {
      bandItems.push(text(LEFT + 6, top, WIDTH - 10, part.line, part.size, { bold: part.bold, color: part.color ?? INK, ...(part.role ? { role: part.role } : {}) }));
      top += leading(part.size) + (part.after ?? 0);
    }
    const lead = [row(bandH, bandItems, true), gap(4)];
    if (activity.questions.length === 0) { block([...lead, ...paragraph('This activity has no questions.', { color: MUTED }), gap(5)]); return; }
    activity.questions.forEach((question, index) => {
      const rows = [gap(3.4)];
      const prompt = wrap(question.prompt, cardWidth - 8, 10.4, true);
      prompt.forEach((line, at) => rows.push(row(leading(10.4), [
        ...(at === 0 ? [text(LEFT + 4, 0, 8, `Q${question.number}`, 10.4, { bold: true, color: MUTED })] : []),
        text(indent, 0, cardWidth - 8, line, 10.4, { bold: true }),
      ])));
      const meta = [`${question.kindLabel}. Answered by ${question.respondents} of ${joined}.`, fewAnswersLine(question.respondents)].filter(Boolean).join(' ');
      for (const line of wrap(meta, cardWidth - 8, 8.2)) rows.push(row(leading(8.2), [text(indent, 0, cardWidth - 8, line, 8.2, { color: MUTED })]));
      rows.push(gap(1.4));
      // As the Live display's card: the headline, then for a graded question "N of M got it right first time", then the chart (Phase 11b).
      const { chart } = question;
      rows.push(...marked(paragraph(chart.headline, { x: indent, w: cardWidth - 8, size: 9.6, bold: true, color: palette.text }), 'headline'));
      if (chart.gradedLine) rows.push(...marked(paragraph(chart.gradedLine, { x: indent, w: cardWidth - 8, size: 8.8, bold: true, color: palette.textSecondary }), 'graded-line'));
      rows.push(gap(1.6));
      rows.push(...figureRows(chart, indent, cardWidth - 8));
      // A ranking's caption says what its score means. (A multiple choice's is in the notes below, and so are answers to an option that has gone.)
      if (question.kind === 'ranking' && chart.caption) rows.push(...marked(paragraph(chart.caption, { x: indent, w: cardWidth - 8, size: 8.2, color: palette.textSecondary }), 'caption'));
      const facts = [];
      // (Prompt 23: Art of the Possible's own lines: where to start, and the disagreements apart.)
      if (question.kind === 'matrix' && question.respondents > 0) {
        const names = (list) => list.map((row) => `${row.label} (${row.people})`).join('; ');
        if (chart.where.start.length > 0) facts.push([`Where to start: ${names(chart.where.start)}`, true]);
        if (chart.where.discuss.length > 0) facts.push([`Discuss, guests disagree: ${names(chart.where.discuss)}`, false]);
      }
      if (question.kind === 'text') facts.push([`${plural(question.respondents, 'written answer')}. ${question.respondents > 0 ? 'Each is in “What participants said”, word for word.' : ''}`, false]);
      else if (question.respondents === 0) facts.push(['Nobody answered this question.', false]);
      if (question.firstTry && question.respondents > 0) {
        facts.push([`Right first time: ${question.firstTry.right} of ${question.firstTry.answered} (${wholePercent(question.firstTry.percent)})`, true]);
        facts.push([question.commonWrong ? `Most common wrong first answer: ${question.commonWrong.label} (${question.commonWrong.count} of ${question.respondents})` : 'Nobody gave a wrong first answer.', false]);
        if (question.retries) {
          const { later, shown: told, open } = question.retries;
          facts.push([`After a wrong first answer: ${[later ? `${later} got it right on the second try` : '', told ? `${told} ${told === 1 ? 'was' : 'were'} shown the answer` : '', open ? `${open} did not try again` : ''].filter(Boolean).join(', ')}.`, false]);
        }
      }
      if (question.average) facts.push([`Average: ${question.average.value.toFixed(1)} on a scale of ${question.average.min} to ${question.average.max} (${plural(question.average.answers, 'answer')})`, true]);
      if (question.ranking && question.respondents > 0) {
        facts.push([`Points: with ${plural(question.ranking.length, 'option')}, a first place earns ${question.ranking.length}, the next one fewer, the last 1.`, false]);
        facts.push([`Average place: ${question.ranking.map((option) => `${option.label} ${option.averagePlace === null ? '–' : option.averagePlace.toFixed(1)}`).join('; ')}`, false]);
      }
      rows.push(gap(0.8));
      for (const [fact, bold] of facts) rows.push(...paragraph(fact, { x: indent, w: cardWidth - 8, size: 9, bold }));
      for (const note of question.notes) rows.push(...paragraph(note, { x: indent, w: cardWidth - 8, size: 8.2, color: MUTED }));
      rows.push(gap(3));
      const whole = stack(rows);
      const before = index === 0 ? lead : [];
      // A card that fits a page is one row in a frame, so it is never split; one longer than a page (some forty answer options) breaks between two bars.
      if (whole.h <= BOTTOM - (PAGE.top + HEADER)) {
        const card = row(whole.h, [
          { kind: 'rect', x: LEFT, y: 0, w: WIDTH, h: whole.h, stroke: RULE, radius: 2, role: 'card', of: question.id },
          { kind: 'rect', x: LEFT, y: 0, w: WIDTH, h: 1, fill: GREEN, role: 'card-rule' },
          ...whole.items.map((item) => ({ ...item, card: question.id })),
        ]);
        block([...before, card, gap(4)]);
      } else block([...before, ...rows, gap(4)]);
    });
    // A graded activity ends with its scoreboard: the average share right first time, and the question most often missed.
    if (found.scoreboard) block([...marked(paragraph(found.scoreboard.line, { x: LEFT + 4, w: WIDTH - 4, size: 9.2, bold: true, bar: GREEN }), 'scoreboard'), gap(5)]);
  });
  frame.head = '';
}
