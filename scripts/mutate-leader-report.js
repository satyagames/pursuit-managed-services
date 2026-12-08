// A mutation check of the leader report's counting. Each entry below breaks ONE rule of migration/src/lib/exports/leader-report.js (or, for the
// rule that names a participant, of lib/results/participant-names.js, which the report and Admin → Results share) on purpose, in a copy beside it,
// never the file itself; scripts/test-leader-report.js is then run against the broken copy and MUST fail.
// Since Phase 11b the list ends with mutations of the drawing and the words of the files on the chart model (the leader report's results,
// the Live display's one-page PDF and PowerPoint, the figure, the palette, the iPads line): each names its file and the suites that hold it,
// and the broken copy is swapped in by a resolve hook (scripts/mutation-redirect.mjs) while those suites run. Phase 13 added 15 more: the takeaways
// (lib/results/export-summary.js), the leader report's At a glance and activity pages, the summary pack and the summary CSV (64 then). Prompt 23 added 7 of lib/results/aop-math.js, the only place Art of the Possible's formulas live (71 in all).
// A mutation the tests do not notice ("survived") is a rule nothing is holding, and this script exits 1.
//
//   node scripts/mutate-leader-report.js            (npm run test:report:mutations)
//
// It is not part of `npm test`: it runs the unit tests once per mutation (about 25 short runs).

import { spawnSync } from 'node:child_process';
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.join(import.meta.dirname, '..');
const LIB = path.join(ROOT, 'migration', 'src', 'lib');
const SOURCE = path.join(LIB, 'exports', 'leader-report.js');
// The rule that names a participant moved to its own file in Phase 7c. A mutation's text is found in exactly one of these two files.
const NAMES = path.join(LIB, 'results', 'participant-names.js');
const TESTS = path.join(ROOT, 'scripts', 'test-leader-report.js');
/** Prompt 44: the parts leader-report.js passes on. */
const REPORT_PARTS = ['leader-report-text.js', 'leader-report-csv.js'].map((file) => path.join(LIB, 'exports', file));
// Prompt 51: the CSV cell's rule moved from leader-report-csv.js to lib/results/csv-cell.js, which it passes on: its mutations are made there.
REPORT_PARTS.push(path.join(LIB, 'results', 'csv-cell.js'));
/** Prompt 44: the files that pass on parts which were their own lines, and those parts. */
const PASSED_ON = {
  'migration/src/lib/exports/resultsExport.js': ['migration/src/lib/exports/summary-pack.js', 'migration/src/lib/exports/summary-csv.js'],
  'migration/src/lib/exports/leader-report.js': ['migration/src/lib/exports/leader-report-text.js', 'migration/src/lib/exports/leader-report-csv.js', 'migration/src/lib/results/csv-cell.js'],
  'migration/src/lib/results/results-chart-model.js': ['migration/src/lib/results/chart-answers.js', 'migration/src/lib/results/chart-words.js'],
};

/** [what is broken, the exact text to find (once), what to put in its place, and (Phase 11b) { file, tests } when it is not the counting's] */
const MUTATIONS = [
  ['A question’s first-try count uses the LAST answer (a Retry would raise it)',
    'const right = given.filter(({ record }) => isRight(question, record.first, record)).length;',
    'const right = given.filter(({ record }) => isRight(question, record.final, record)).length;'],
  ['A person’s score counts the LAST answer',
    'if (row.answered && question.kind === \'graded\') { gradedAnswered += 1; if (row.firstRight) gradedRight += 1; }',
    'if (row.answered && question.kind === \'graded\') { gradedAnswered += 1; if (row.finalRight) gradedRight += 1; }'],
  ['A score is out of every graded question, not the ones answered',
    'scorePercent: gradedAnswered > 0 ? share(gradedRight, gradedAnswered) : null,',
    'scorePercent: gradedAnswered > 0 ? share(gradedRight, allQuestions.filter((question) => question.kind === \'graded\').length) : null,'],
  ['The average includes people with no graded answer, as zero',
    'averageScore: scored.length > 0 ? scored.reduce((sum, person) => sum + /** @type {number} */ (person.scorePercent), 0) / scored.length : null,',
    'averageScore: scored.length > 0 ? scored.reduce((sum, person) => sum + /** @type {number} */ (person.scorePercent), 0) / participants.length : null,'],
  ['The bars of a graded question count the LAST answer',
    'for (const id of kind === \'graded\' ? [record.first] : [...new Set(list(record.counted))]) {',
    'for (const id of kind === \'graded\' ? [record.final] : [...new Set(list(record.counted))]) {'],
  ['The most common wrong answer is the LEAST common',
    'const wrong = rows.filter((row) => !row.correct && row.count > 0).sort((a, b) => b.count - a.count)[0];',
    'const wrong = rows.filter((row) => !row.correct && row.count > 0).sort((a, b) => a.count - b.count)[0];'],
  ['The most common "wrong" answer may be the right one',
    'const wrong = rows.filter((row) => !row.correct && row.count > 0).sort((a, b) => b.count - a.count)[0];',
    'const wrong = rows.filter((row) => row.count > 0).sort((a, b) => b.count - a.count)[0];'],
  ['A wrong first answer that was never tried again counts as final (so "finished" is too generous)',
    'const isFinal = (question, record) => isRecordSettled({ correct: record.stored, attempts: record.attempts ?? MAX_WRONG_TRIES }) || isRight(question, record.final, record);',
    'const isFinal = () => true;'],
  ['"Finished" needs only one answer in the activity',
    'status: rows.length > 0 && final === rows.length ? \'finished\' : given > 0 ? \'started\' : \'not-started\' };',
    'status: rows.length > 0 && final > 0 ? \'finished\' : given > 0 ? \'started\' : \'not-started\' };'],
  ['A switched-off activity must be finished too',
    'const required = own.filter((activity) => !activity.off && activity.rows.length > 0);',
    'const required = own.filter((activity) => activity.rows.length > 0);'],
  ['A switched-off activity with answers is left out',
    'if (!on && !own.some((question) => answeredIds.has(String(question.id)))) continue;',
    'if (!on) continue;'],
  ['Answers to a deleted question are dropped without a word',
    'if (placed.has(questionId)) continue;',
    'if (placed.has(questionId) || !strayIndex.has(questionId)) continue;'],
  ['An unnamed participant is given the number 0 first',
    'if (isUnnamed) name = `Unnamed participant ${unnamed += 1}`;',
    'if (isUnnamed) name = `Unnamed participant ${unnamed++}`;'],
  ['A second visit under the same name is not told apart',
    'if (count > 1) name = `${name} (${count})`;',
    'if (count > 99) name = `${name} (${count})`;'],
  ['A guest’s visit takes the name of the iPad’s account',
    'if (!name && !track.visitorId && track.sharePointUserId !== null && track.sharePointUserId !== undefined) name = byAccount.get(String(track.sharePointUserId)) ?? \'\';',
    'if (!name && track.sharePointUserId !== null && track.sharePointUserId !== undefined) name = byAccount.get(String(track.sharePointUserId)) ?? \'\';'],
  ['Participants are listed newest first',
    'const ordered = [...tracks].sort((a, b) => String(a.createdAt ?? \'\').localeCompare(String(b.createdAt ?? \'\')) || String(a.id).localeCompare(String(b.id)));',
    'const ordered = [...tracks].sort((a, b) => String(b.createdAt ?? \'\').localeCompare(String(a.createdAt ?? \'\')) || String(a.id).localeCompare(String(b.id)));'],
  ['A restart is not mentioned',
    'restart: track?.restartedAt\n',
    'restart: track?.neverSet\n'],
  ['Ranking points are one too few (the last place earns nothing)',
    'score: places.reduce((sum, place) => sum + (size - place + 1), 0)',
    'score: places.reduce((sum, place) => sum + (size - place), 0)'],
  ['The confidence average divides by one answer too many',
    'result.average = { value: chosen.reduce((sum, value) => sum + value, 0) / chosen.length,',
    'result.average = { value: chosen.reduce((sum, value) => sum + value, 0) / (chosen.length + 1),'],
  ['A percentage is a share of the picks, not of the people (choose-any would add up to 100)',
    'for (const row of rows) row.percent = share(row.count, respondents);',
    'for (const row of rows) row.percent = share(row.count, rows.reduce((sum, each) => sum + each.count, 0));'],
  ['Hardest and easiest are the wrong way round',
    'hardest: flat ? null : highlight(ranked(1)), easiest: flat ? null : highlight(ranked(-1)),',
    'hardest: flat ? null : highlight(ranked(-1)), easiest: flat ? null : highlight(ranked(1)),'],
  ['A switched-off question can be "the hardest"',
    'const graded = results.filter((activity) => !activity.off).flatMap(',
    'const graded = results.flatMap('],
  ['An answer whose option was removed is judged wrong, whatever was recorded',
    'return option ? option.correct === true : record.first === id && record.stored === true;',
    'return option ? option.correct === true : false;'],
  ['The CSV does not guard against a formula',
    'if (FORMULA_AT_START.test(text)) text = `\'${text}`;',
    'if (/^[\\t\\r]/.test(text)) text = `\'${text}`;'],
  // Phase 9a: the guard also covers a sign behind white space, and one after a semicolon or a tab inside the text.
  ['The CSV lets a formula through behind a space',
    'const FORMULA_AT_START = new RegExp(`^${BLANK}[=+\\\\-@]|^[\\\\t\\\\r]`);',
    'const FORMULA_AT_START = new RegExp(`^[=+\\\\-@]|^[\\\\t\\\\r]`);'],
  ['The CSV lets a formula through after a semicolon inside a cell',
    "let text = String(value ?? '').replace(FORMULA_AFTER_SPLIT, \"$1\'\");",
    "let text = String(value ?? '');"],
  ['The CSV has no byte-order mark',
    'export const participantAnswersCsv = (report) => `${BOM}${',
    'export const participantAnswersCsv = (report) => `${'],
  ['The CSV leaves out the people who answered nothing',
    // (Phase 20: the loop sets each guest's confidence scores before its rows.)
    'for (const person of report.participants) {\n    const scores',
    'for (const person of report.participants.filter((each) => each.answered > 0)) {\n    const scores'],
  ['The CSV’s "Correct" and "Correct on first try" are swapped',
    'row.answered ? yes(row.finalRight) : \'\', row.answered ? yes(row.firstRight) : \'\'',
    'row.answered ? yes(row.firstRight) : \'\', row.answered ? yes(row.finalRight) : \'\''],
  // Phase 9b: answers that could not be read, and sample content.
  ['The cover never says that answers could not be read',
    'unreadableNotice: unreadableText,',
    "unreadableNotice: '',"],
  ['Somebody whose answers could not be read is counted as having "answered nothing"',
    'answeredNothing: participants.filter((person) => person.answered === 0 && person.strays === 0 && !person.unreadable).length,',
    'answeredNothing: participants.filter((person) => person.answered === 0 && person.strays === 0).length,'],
  ['A sample client\'s cover never says it is not yet confirmed',
    "sampleNotice: needsConfirmation(client) ? SAMPLE_REPORT_LINE : '',",
    "sampleNotice: '',"],
  ['Every client\'s cover says the content is not yet confirmed',
    "sampleNotice: needsConfirmation(client) ? SAMPLE_REPORT_LINE : '',",
    "sampleNotice: client ? SAMPLE_REPORT_LINE : '',"],
  ['A light client colour is used as it is (a bar that cannot be seen on white)',
    'for (let step = 1; contrastRatio(accent, \'#FFFFFF\') < MIN_GRAPHIC_CONTRAST && step <= 50; step += 1)',
    'for (let step = 1; contrastRatio(accent, \'#FFFFFF\') < 1 && step <= 50; step += 1)'],
  // Phase 11b: the drawing and the words on the chart model (each with its file and the suites that hold it).
  ["The leader report's chart counts the LAST answer of a graded question",
    "answer: graded ? record.first : record.counted,",
    "answer: graded ? record.final : record.counted,",
    { file: "migration/src/lib/exports/leader-report.js", tests: ["scripts/test-leader-report-charts.js"] }],
  ["The leader report prints no headline above a chart",
    "rows.push(...marked(paragraph(chart.headline,",
    "rows.push(...marked(paragraph('',",
    { file: "migration/src/lib/exports/leader-report-activities.js", tests: ["scripts/test-leader-report-charts.js"] }],
  ["The leader report prints no \"N of M got it right first time\"",
    "if (chart.gradedLine) rows.push(",
    "if (false) rows.push(",
    { file: "migration/src/lib/exports/leader-report-activities.js", tests: ["scripts/test-leader-report-charts.js"] }],
  ["The leader report draws its bars in the client's colour",
    "chartFigure(chart, { x, width, palette, measure: figureMeasure,",
    "chartFigure(chart, { x, width, palette: { ...palette, primary: accent, tint: accent, correct: accent }, measure: figureMeasure,",
    { file: "migration/src/lib/exports/leader-report-frame.js", tests: ["scripts/test-leader-report-charts.js"] }],
  ["The last page does not say what the Live display's files count",
    "const notes = [...report.rules, LIVE_FILES_NOTE, ...report.notes,",
    "const notes = [...report.rules, ...report.notes,",
    { file: "migration/src/lib/exports/leader-report-counting.js", tests: ["scripts/test-leader-report-charts.js"] }],
  ["A correct answer is drawn without its tick",
    "items.push({ kind: 'tick', x: tagX,",
    "if (false) items.push({ kind: 'tick', x: tagX,",
    { file: "migration/src/lib/results/results-chart-figure.js", tests: ["scripts/test-leader-report-charts.js","scripts/test-results-export.js"] }],
  ["A correct answer's words are not bold",
    "lh, text, size, palette.text, { bold: row.strong, role: 'label' })",
    "lh, text, size, palette.text, { bold: false, role: 'label' })",
    { file: "migration/src/lib/results/results-chart-figure.js", tests: ["scripts/test-leader-report-charts.js"] }],
  ["A ranking's places are left out",
    "if (row.rank) items.push(",
    "if (false) items.push(",
    { file: "migration/src/lib/results/results-chart-figure.js", tests: ["scripts/test-leader-report-charts.js","scripts/test-results-export.js"] }],
  ["A scale's average is not marked",
    "items.push({ kind: 'line', x: at, y: plotTop,",
    "if (false) items.push({ kind: 'line', x: at, y: plotTop,",
    { file: "migration/src/lib/results/results-chart-figure.js", tests: ["scripts/test-results-export.js"] }],
  ["The top choice is drawn in the tint",
    "tone === 'top' ? palette.primary : palette.tint",
    "tone === 'top' ? palette.tint : palette.tint",
    { file: "migration/src/lib/results/results-palette.js", tests: ["scripts/test-leader-report-charts.js","scripts/test-results-export.js"] }],
  ["A scale's columns are all one blue",
    "export function rampFill(palette, tone, tones) {\n",
    "export function rampFill(palette, tone, tones) {\n  return palette.primary;\n",
    { file: "migration/src/lib/results/results-palette.js", tests: ["scripts/test-results-export.js"] }],
  ["The one-pager counts every visit as an iPad",
    "iPads: counts.visits,",
    "iPads: results.tracks.length,",
    { file: "migration/src/lib/exports/resultsExport.js", tests: ["scripts/test-results-export.js"] }],
  ["The one-pager prints no headline",
    "lines(chart.headline, SIZE.headline, ink,",
    "lines('', SIZE.headline, ink,",
    { file: "migration/src/lib/exports/resultsExport.js", tests: ["scripts/test-results-export.js"] }],
  ["The one-pager's words take a colour of their own",
    "const ink = bare(palette.text);\n  const soft = bare(palette.textSecondary);\n  let cursor",
    "const ink = '111827';\n  const soft = bare(palette.textSecondary);\n  let cursor",
    { file: "migration/src/lib/exports/resultsExport.js", tests: ["scripts/test-results-export.js"] }],
  ["\"1 answer from 1 iPad\" is in the plural",
    "${visits === 1 ? 'iPad' : 'iPads'}",
    "${'iPads'}",
    { file: "migration/src/lib/results/results-chart-model.js", tests: ["scripts/test-results-export.js","scripts/test-results-chart-model.js"] }],
  // Phase 13: the takeaways, the leader report's At a glance and activity pages, the summary pack and the summary CSV.
  ["A takeaway resting on few answers does not say so",
    "    const few = fewAnswersLine(mostMissed.answered);\n    if (few) takeaway += ` ${few}`;",
    "    const few = '';\n    if (few) takeaway += ` ${few}`;",
    { file: "migration/src/lib/results/export-summary.js", tests: ["scripts/test-export-summary.js"] }],
  ["The most missed question is the one most people got right",
    ".sort((a, b) => a.share - b.share || b.chart.answered - a.chart.answered || a.order - b.order)[0].chart;",
    ".sort((a, b) => b.share - a.share || b.chart.answered - a.chart.answered || a.order - b.order)[0].chart;",
    { file: "migration/src/lib/results/export-summary.js", tests: ["scripts/test-export-summary.js"] }],
  ["A poll's takeaway is its first question, not its clearest",
    "const chart = best(shared.filter((each) => lead(each).single), (each) => lead(each).percent)",
    "const chart = best(shared.filter((each) => lead(each).single), () => 0)",
    { file: "migration/src/lib/results/export-summary.js", tests: ["scripts/test-export-summary.js"] }],
  ["\"Only N answers.\" is said at five answers too",
    "export const FEW_ANSWERS = 5;",
    "export const FEW_ANSWERS = 6;",
    { file: "migration/src/lib/results/results-chart-model.js", tests: ["scripts/test-export-summary.js"] }],
  ["Page 1 of the leader report lists every activity, however many, and runs onto a second page",
    "while (shown > 0 && sum(coverRows(shown).map((box) => box.h)) > room) shown -= 1;",
    "while (false) shown -= 1;",
    { file: "migration/src/lib/exports/leader-report-glance.js", tests: ["scripts/test-leader-report-glance.js"] }],
  ["A question of the leader report is not framed as one card",
    "      if (whole.h <= BOTTOM - (PAGE.top + HEADER)) {",
    "      if (false) {",
    { file: "migration/src/lib/exports/leader-report-activities.js", tests: ["scripts/test-leader-report-glance.js"] }],
  ["The leader report's rules wear the client's colour again",
    "  const GREEN = palette.brand;",
    "  const GREEN = accent;",
    { file: "migration/src/lib/exports/leader-report-frame.js", tests: ["scripts/test-leader-report-glance.js"] }],
  ["A graded activity of the leader report has no scoreboard",
    "    if (found.scoreboard) block(",
    "    if (false) block(",
    { file: "migration/src/lib/exports/leader-report-activities.js", tests: ["scripts/test-leader-report-glance.js"] }],
  ["The pack puts more than four cards on a page",
    "const CARDS_A_PAGE = 4;",
    "const CARDS_A_PAGE = 99;",
    { file: "migration/src/lib/exports/resultsExport.js", tests: ["scripts/test-results-pack.js"] }],
  ["The pack's slides have no speaker notes",
    "    if (page.notes) slide.addNotes(page.notes);",
    "    if (false) slide.addNotes(page.notes);",
    { file: "migration/src/lib/exports/resultsExport.js", tests: ["scripts/test-results-pack.js"] }],
  ["The pack writes its small words at 11 pt",
    "question: 14, details: 14, small: 12, chart: 13.7",
    "question: 14, details: 14, small: 11, chart: 13.7",
    { file: "migration/src/lib/exports/resultsExport.js", tests: ["scripts/test-results-pack.js"] }],
  ["The pack's PDF says nothing of its language",
    "  doc.setLanguage('en-US');\n  for (const face of [fonts.regular, fonts.bold]) {",
    "  for (const face of [fonts.regular, fonts.bold]) {",
    { file: "migration/src/lib/exports/resultsExport.js", tests: ["scripts/test-results-pack.js"] }],
  ["The summary CSV prints the takeaway on every row",
    "own.forEach((cells, index) => rows.push([...base, ...cells, chart.answered, index === 0 ? chart.headline : '']));",
    "own.forEach((cells) => rows.push([...base, ...cells, chart.answered, chart.headline]));",
    { file: "migration/src/lib/exports/resultsExport.js", tests: ["scripts/test-results-csv.js"] }],
  ["The summary CSV writes a share as text with a % sign",
    "own.push([option.label, option.count, option.percent, place, yes(option.isCorrect), yes(option.isTop)]);",
    "own.push([option.label, option.count, `${option.percent}%`, place, yes(option.isCorrect), yes(option.isTop)]);",
    { file: "migration/src/lib/exports/resultsExport.js", tests: ["scripts/test-results-csv.js"] }],
  ["The pack's cards run down into the footer",
    "  const bottom = PACK_BODY_BOTTOM;",
    "  const bottom = PACK_PAGE.height - 2;",
    { file: "migration/src/lib/exports/resultsExport.js", tests: ["scripts/test-results-pack.js"] }],
];

const run = (modulePath) => spawnSync(process.execPath, ['--test', TESTS], {
  cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...(modulePath ? { LEADER_REPORT_MODULE: pathToFileURL(modulePath).href } : {}) },
});
/** Phase 11b: `tests` run with `original` swapped for `copy` (scripts/mutation-redirect.mjs), or as they are. */
const runWith = (tests, original, copy) => spawnSync(process.execPath, ['--import', pathToFileURL(path.join(ROOT, 'scripts', 'mutation-redirect.mjs')).href, '--test', ...tests.map((test) => path.join(ROOT, test))], {
  cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...(copy ? { MUTATE_FROM: pathToFileURL(original).href, MUTATE_TO: pathToFileURL(copy).href } : {}) },
});
/** How many tests failed, from the spec reporter or the TAP one (a pipe gets TAP). */
const failures = (result) => result.stdout.match(/^ℹ fail (\d+)/m)?.[1] ?? result.stdout.match(/^# fail (\d+)/m)?.[1] ?? '?';

const source = await readFile(SOURCE, 'utf8');
const names = await readFile(NAMES, 'utf8');
const control = run(null);
if (control.status !== 0) {
  console.error('The tests do not pass on the real file, so a mutation check would prove nothing.\n', control.stdout.slice(-2000));
  process.exit(1);
}
MUTATIONS.push(
  ['Art of the Possible counts a criterion that is against as if it favoured', "criterion.direction === 'against' ? 4 - average : average", 'average', { file: "migration/src/lib/results/aop-math.js", tests: ["scripts/test-aop-math.js","scripts/test-aop-results.js"] }],
  ['Art of the Possible scores a criterion that is not in the score', "average === null || criterion.direction === 'none' ? undefined", 'average === null ? undefined', { file: "migration/src/lib/results/aop-math.js", tests: ["scripts/test-aop-math.js","scripts/test-aop-results.js"] }],
  ['Art of the Possible\'s opportunity forgets to take off the 1', "((mean(scored.map((cell) => cell.aligned)) - 1) / 2) * 100", "(mean(scored.map((cell) => cell.aligned)) / 2) * 100", { file: "migration/src/lib/results/aop-math.js", tests: ["scripts/test-aop-math.js","scripts/test-aop-results.js"] }],
  ['The High band starts above two thirds, not at them', "opportunity >= BAND_HIGH - EPSILON", "opportunity > BAND_HIGH + EPSILON", { file: "migration/src/lib/results/aop-math.js", tests: ["scripts/test-aop-math.js","scripts/test-aop-results.js"] }],
  ['People in scope count rows nobody rated', "const inScope = shown.filter((row) => row.inScope);", "const inScope = shown;", { file: "migration/src/lib/results/aop-math.js", tests: ["scripts/test-aop-math.js","scripts/test-aop-results.js"] }],
  ['A later answer overwrites the first rating', "(grid[rowId] ??= {})[criterionId] ??= level;", "(grid[rowId] ??= {})[criterionId] = level;", { file: "migration/src/lib/results/aop-math.js", tests: ["scripts/test-aop-math.js","scripts/test-aop-results.js"] }],
  ['The dashboard adds a client\'s people for every session', "if (!latest.has(each.clientId) || when(each) >= when(latest.get(each.clientId))) latest.set(each.clientId, each);", "latest.set(each.id, each);", { file: "migration/src/lib/results/aop-math.js", tests: ["scripts/test-aop-math.js","scripts/test-aop-results.js"] }],
);

const drawingSuites = [...new Set(MUTATIONS.filter((entry) => entry[3]).flatMap((entry) => entry[3].tests))];
const drawingControl = runWith(drawingSuites, null, null);
if (drawingControl.status !== 0) {
  console.error('The suites that hold the drawing do not pass on the real files, so a mutation check would prove nothing.\n', drawingControl.stdout.slice(-2000));
  process.exit(1);
}

const survived = [];
let number = 0;
for (const [what, find, replace, where] of MUTATIONS) {
  number += 1;
  if (where) {
    // Phase 11b: a mutation of another file, held by the suites it names.
    let original = path.join(ROOT, where.file);
    let text = await readFile(original, 'utf8');
    // (Prompt 44: a file that passes on parts which were its own lines: the mutation is made in the part that now holds its text.)
    if (text.split(find).length - 1 === 0 && PASSED_ON[where.file]) {
      for (const part of PASSED_ON[where.file]) {
        const partText = await readFile(path.join(ROOT, part), 'utf8');
        if (partText.split(find).length - 1 === 1) { original = path.join(ROOT, part); text = partText; break; }
      }
    }
    if (text.split(find).length - 1 !== 1) {
      console.error(`Mutation ${number} no longer applies (its text is in ${where.file} ${text.split(find).length - 1} times, not once): ${what}`);
      process.exit(1);
    }
    const copy = path.join(path.dirname(original), `.${path.basename(original, path.extname(original))}.mutant-${number}${path.extname(original)}`);
    await writeFile(copy, text.replace(find, replace));
    let result;
    try { result = runWith(where.tests, original, copy); } finally { await rm(copy, { force: true }); }
    const failed = failures(result);
    const killed = result.status !== 0;
    if (!killed) survived.push(what);
    console.log(`${killed ? 'caught  ' : 'SURVIVED'}  ${String(number).padStart(2)}  ${what}${killed ? `  (${failed} test${failed === '1' ? '' : 's'} failed)` : ''}`);
    continue;
  }
  const inReport = source.split(find).length - 1;
  const inNames = names.split(find).length - 1;
  // (Prompt 44: leader-report.js passes on two parts that were its own lines, leader-report-text.js and leader-report-csv.js. A counting
  // mutation whose text is now in one of them is made there and held by the same suite, through the redirect the drawing mutations use.)
  const inPart = [];
  for (const part of REPORT_PARTS) if ((await readFile(part, 'utf8')).split(find).length - 1 === 1) inPart.push(part);
  if (inReport + inNames === 0 && inPart.length === 1) {
    const text = await readFile(inPart[0], 'utf8');
    const copy = path.join(path.dirname(inPart[0]), `.${path.basename(inPart[0], '.js')}.mutant-${number}.js`);
    await writeFile(copy, text.replace(find, replace));
    let result;
    try { result = runWith([path.relative(ROOT, TESTS)], inPart[0], copy); } finally { await rm(copy, { force: true }); }
    const failed = failures(result);
    const killed = result.status !== 0;
    if (!killed) survived.push(what);
    console.log(`${killed ? 'caught  ' : 'SURVIVED'}  ${String(number).padStart(2)}  ${what}${killed ? `  (${failed} test${failed === '1' ? '' : 's'} failed)` : ''}`);
    continue;
  }
  if (inReport + inNames !== 1) {
    console.error(`Mutation ${number} no longer applies (its text is in the files ${inReport + inNames} times, not once): ${what}`);
    process.exit(1);
  }
  const mutant = path.join(LIB, 'exports', `.leader-report.mutant-${number}.js`);
  const mutantNames = path.join(LIB, 'results', `.participant-names.mutant-${number}.js`);
  if (inReport === 1) await writeFile(mutant, source.replace(find, replace));
  else {
    // The broken naming rule is wired in by a copy of the report that imports it from the copy.
    await writeFile(mutantNames, names.replace(find, replace));
    await writeFile(mutant, source.split('../results/participant-names.js').join(`../results/.participant-names.mutant-${number}.js`));
  }
  let result;
  try { result = run(mutant); } finally { await rm(mutant, { force: true }); await rm(mutantNames, { force: true }); }
  const failed = failures(result);
  const killed = result.status !== 0;
  if (!killed) survived.push(what);
  console.log(`${killed ? 'caught  ' : 'SURVIVED'}  ${String(number).padStart(2)}  ${what}${killed ? `  (${failed} test${failed === '1' ? '' : 's'} failed)` : ''}`);
}

console.log(`\n${MUTATIONS.length - survived.length} of ${MUTATIONS.length} mutations caught.`);
if (survived.length > 0) {
  console.error(`Not caught:\n${survived.map((what) => `  - ${what}`).join('\n')}`);
  process.exit(1);
}
