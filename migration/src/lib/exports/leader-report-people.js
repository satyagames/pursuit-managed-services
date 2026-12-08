// The leader report's pages about people (Prompt 51, Phase E: moved unchanged out of lib/exports/leader-report-layout.js, which passes them on):
// "What participants said" (every written answer, word for word), "Participants" (one block for each person, in the order they joined, a tick or
// a cross beside a graded answer), and the answers to questions no longer in the activity, when there are any. Laid out with the page frame,
// lib/exports/leader-report-frame.js. Plain JS with JSDoc and no DOM.

import { NO_ANSWERS, STRAY_TITLE, UNREADABLE_PERSON, answeredLine, scoreLine } from './leader-report.js';
import { LEFT, WIDTH, leading, plural } from './leader-report-frame.js';

/**
 * Lays out the written answers, the participants and the stray answers.
 * @param {ReturnType<typeof import('./leader-report-frame.js').createFrame>} frame @param {import('./leader-report.js').LeaderReport} report
 */
export function layoutPeople(frame, report) {
  const {
    INK, MUTED, RULE, TINT, GREEN, wrap, fit, text, row, gap, paragraph, block, startSection,
  } = frame;
  // (With Hide names, Prompt 21 decision B, nobody's name is printed: the line says how people are shown instead.)
  startSection('What participants said', report.meta.namesHidden ? 'Every written answer, word for word, with the person who wrote it as Guest 1, Guest 2 … (names are hidden).' : 'Every written answer, word for word, with the name of the person who wrote it.');
  if (report.comments.length === 0) block(paragraph('This session had no question that asked for a written answer.', { color: MUTED }));
  for (const question of report.comments) {
    block([
      row(leading(8.2), [text(LEFT, 0, WIDTH, fit(`Question ${question.number}, ${question.activity}`, WIDTH, 8.2)[0], 8.2, { color: MUTED })], true),
      ...paragraph(question.prompt, { size: 10.4, bold: true, glue: true }),
      row(leading(8.2) + 2, [text(LEFT, 0, WIDTH, question.entries.length === 0 ? 'Nobody wrote an answer.' : plural(question.entries.length, 'written answer'), 8.2, { color: MUTED })]),
    ]);
    for (const entry of question.entries) {
      block([
        ...fit(entry.name, WIDTH - 4, 9, true, 2).map((line) => row(leading(9), [{ kind: 'rect', x: LEFT, y: 0, w: 0.7, h: leading(9), fill: GREEN }, text(LEFT + 4, 0, WIDTH - 4, line, 9, { bold: true })], true)),
        ...paragraph(entry.text, { x: LEFT + 4, size: 9.5, keepBreaks: true, bar: GREEN }),
        gap(3),
      ]);
    }
    block([gap(3)]);
  }

  // ---- 4. Participants --------------------------------------------------------------------------------------------------------------

  startSection('Participants', 'One block for each person, in the order they joined. For a question with a correct answer, the answer shown first is the first one they gave; a tick or a cross says whether it was right.');
  if (report.participants.length === 0) block(paragraph('Nobody joined this session.', { color: MUTED }));
  for (const person of report.participants) {
    const rows = [];
    const name = fit(person.name, WIDTH - 60, 12, true, 3);
    name.forEach((line, index) => rows.push(row(leading(12), [
      text(LEFT, 0, WIDTH - 60, line, 12, { bold: true }),
      ...(index === 0 ? [text(LEFT + WIDTH - 58, 1, 58, `Activities finished: ${person.activitiesFinished} of ${person.activityCount}`, 9, { align: 'right' })] : []),
    ], true)));
    rows.push(...paragraph(`First-try score: ${scoreLine(person)}. ${answeredLine(person)}.`, { size: 9, glue: true }));
    rows.push(...paragraph(`${person.joined}.`, { size: 8.2, color: MUTED }));
    if (person.restart) rows.push(...paragraph(person.restart, { size: 8.6 }));
    rows.push(gap(1.2));
    if (person.unreadable) rows.push(...paragraph(UNREADABLE_PERSON, { size: 9.5, bold: true }));
    else if (person.answered === 0) rows.push(...paragraph(`${NO_ANSWERS}.`, { size: 9.5, bold: true }));
    else {
      for (const activity of person.activities) {
        const status = activity.status === 'finished' ? 'Finished' : activity.status === 'started' ? 'Started, not finished' : 'Not started';
        rows.push(row(leading(9.2) + 1.6, [
          { kind: 'rect', x: LEFT, y: 0, w: WIDTH, h: leading(9.2) + 1, fill: TINT },
          text(LEFT + 2, 0.5, WIDTH - 56, fit(`${activity.title}${activity.off ? ' (switched off)' : ''}`, WIDTH - 56, 9.2, true)[0], 9.2, { bold: true }),
          text(LEFT + WIDTH - 52, 0.6, 50, status, 8.6, { align: 'right' }),
        ], activity.status !== 'not-started' && activity.rows.length > 0));
        if (activity.status === 'not-started') continue;
        for (const answer of activity.rows) {
          const prompt = fit(answer.prompt, 74, 8.6, false, 2);
          const said = answer.answered
            ? wrap(answer.said, 86, 9, false, answer.kind === 'text').map((line) => ({ line, color: INK }))
            : [{ line: 'Not answered', color: MUTED }];
          const count = Math.max(prompt.length, said.length);
          for (let index = 0; index < count; index += 1) {
            rows.push(row(leading(9), [
              ...(index === 0 ? [text(LEFT + 2, 0.15, 9, `Q${answer.number}`, 8.2, { color: MUTED })] : []),
              ...(prompt[index] ? [text(LEFT + 11, 0.1, 74, prompt[index], 8.6)] : []),
              ...(index === 0 && answer.verdict ? [{ kind: answer.verdict === 'right' ? 'tick' : 'cross', x: LEFT + 87.4, y: 0.75, size: 2.9, color: INK }] : []),
              ...(said[index] ? [text(LEFT + 92, 0, 86, said[index].line, 9, { color: said[index].color })] : []),
            ], index < count - 1 && count <= 4));
          }
          rows.push(gap(0.5));
        }
      }
    }
    if (person.strays > 0) rows.push(...paragraph(`${plural(person.strays, 'answer')} to questions no longer in the activity: listed near the end of this report.`, { size: 8.2, color: MUTED }));
    rows.push(gap(2.2), row(0.4, [{ kind: 'line', x: LEFT, y: 0, x2: LEFT + WIDTH, y2: 0, color: RULE }]), gap(4));
    block(rows);
  }

  // ---- 5. Questions no longer in the activity (only when there are any) ------------------------------------------------------------

  if (report.strays.length > 0) {
    startSection(STRAY_TITLE, 'These answers were given to questions that have since been deleted or taken out of this session’s activities. They are shown so that nothing is lost, and they are counted in no score and no total.');
    for (const stray of report.strays) {
      block([
        ...paragraph(stray.title, { size: 10.4, bold: true, glue: true }),
        row(leading(8.2) + 1.6, [text(LEFT, 0, WIDTH, plural(stray.entries.length, 'answer'), 8.2, { color: MUTED })], true),
        ...stray.entries.flatMap((entry) => {
          const lines = wrap(entry.text, WIDTH - 60, 9, false, true);
          return [...lines.map((line, index) => row(leading(9), [
            ...(index === 0 ? [text(LEFT, 0, 56, fit(entry.name, 56, 9, true)[0], 9, { bold: true })] : []),
            text(LEFT + 60, 0, WIDTH - 60, line, 9),
          ])), gap(0.8)];
        }),
        gap(5),
      ]);
    }
  }
}
