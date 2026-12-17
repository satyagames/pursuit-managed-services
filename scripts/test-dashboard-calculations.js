// Prompt 67 (16 Dec 2026): the Leadership dashboard's calculations audit. Three defects, each held here by a test written before its fix: (1) the
// confidence index mixed scales of different lengths; (2) "The quarter before" and a client's change overlapped the window for a year or several
// quarters; (3) "today" was the UTC date. Then the four checks: the baselines and the trend pick by day, completion, low sample, rounding.
// Run: node --test scripts/test-dashboard-calculations.js (part of `npm test`). The modules are imported whole so that a name the fix adds fails its
// own test, not the file.
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import * as math from '../migration/src/lib/results/index-math.js';
import * as model from '../migration/src/lib/results/dashboard-model.js';
import * as fiscal from '../migration/src/lib/results/fiscal-period.js';
import { METRICS } from '../migration/src/lib/results/metric-words.js';
import { buildLeaderReport } from '../migration/src/lib/exports/leader-report.js';
import { summaryOf } from '../migration/src/lib/results/session-summary.js';
import { fourGuests } from './test-session-summary.js';

/** A summary as the dashboard reads it: `afters` Afters with a mean of `mean` on a `scale`-point scale (null: an older summary with no scale). */
const row = (id, clientId, sessionDate, { afters = 10, mean = 3, scale = 5, startMonth = 6, period = fiscal.periodOf(sessionDate, startMonth), guests = 10, completed = 0, paired = 0 } = {}) => ({
  id, clientId, period, sessionDate, guests, answers: 0, completed, beforeCount: paired, afterCount: afters, pairedCount: paired, meanBefore: null, meanAfter: mean,
  summary: { v: 1, title: '', startTime: '', facilitator: '', scaleMax: scale, pairedBefore: paired ? mean - 1 : null, pairedAfter: paired ? mean : null, moved: { started: 0, moved: 0 },
    distribution: null, firstChoices: [], kinds: {}, groups: {}, feedback: { count: 0, themes: [], quotes: [] } },
});
const CLIENTS = [{ id: 'alpha', name: 'Alpha' }, { id: 'beta', name: 'Beta' }];
const board = (summaries, filters = {}, { startMonth = 6, minSample = 10 } = {}) => model.dashboardOf({
  summaries, clients: CLIENTS, filters: { ...model.defaultFilters({ period: 'FY27-Q3', startMonth }), ...filters }, startMonth, minSample,
});
const near = (actual, expected, what) => assert.ok(actual !== null && actual !== undefined && Math.abs(actual - expected) < 1e-9, `${what}: ${actual}, not ${expected}`);
const client = (view, id) => view.byClient.find((each) => each.clientId === id);
/** Runs `body` with the time zone set to `zone`, then puts it back. */
const inZone = (zone, body) => {
  const was = process.env.TZ;
  process.env.TZ = zone;
  try { return body(); } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
};

describe('Defect 1: the confidence index weighs each session\'s mean as a share of its own scale', () => {
  // Alpha: 10 guests, a mean of 4 on a 5-point scale (80% of it). Beta: 10 guests, 8 on a 10-point scale (also 80%). Before the fix the all-client
  // average was (40 + 80) / 20 = 6, so Alpha 66.7 and Beta 133.3.
  const ALPHA = row('a1', 'alpha', '2026-12-03', { mean: 4, scale: 5 });
  const BETA = row('b1', 'beta', '2026-12-10', { mean: 8, scale: 10 });

  it('the demonstration: the same share of the scale is 100 and 100, on the tiles, by client and in the export', () => {
    const view = board([ALPHA, BETA]);
    near(client(view, 'alpha').index, 100, 'Alpha'); near(client(view, 'beta').index, 100, 'Beta');
    assert.equal(view.tiles[3].text, '100');
    near(math.clientIndex([ALPHA], [ALPHA, BETA]), 100, 'clientIndex, Alpha');
    near(math.clientIndex([BETA], [ALPHA, BETA]), 100, 'clientIndex, Beta');
    const lines = model.reportCsv(view).trim().split('\r\n');
    assert.deepEqual(lines.slice(1).map((line) => line.split(',').slice(0, 7).join(',')), ['Alpha,3 Dec,2026-12-03,10,0,100,100', 'Beta,10 Dec,2026-12-10,10,0,100,100']);
  });
  it('the session index: a client\'s 5-point and 10-point sessions at the same share are both 100', () => {
    const mine = [ALPHA, row('a2', 'alpha', '2026-12-17', { mean: 8, scale: 10 })];
    near(math.sessionIndex(mine[0], mine), 100, 'a1'); near(math.sessionIndex(mine[1], mine), 100, 'a2');
    assert.deepEqual(client(board(mine), 'alpha').sessions.map((each) => Math.round(each.index)), [100, 100]);
  });
  it('the trend: a quarter on the 5-point scale and one on the 10-point scale at the same share are both 100', () => {
    const view = board([row('q2', 'alpha', '2026-10-01', { mean: 4, scale: 5 }), row('q3', 'alpha', '2026-12-03', { mean: 8, scale: 10 })]);
    assert.deepEqual(view.trend.map((each) => each.period), ['FY26-Q4', 'FY27-Q1', 'FY27-Q2', 'FY27-Q3']);
    near(view.trend[2].index, 100, 'FY27-Q2'); near(view.trend[3].index, 100, 'FY27-Q3');
  });
  it('the change: each quarter has the same shares, so no client moved (before the fix Alpha moved +65)', () => {
    // FY27-Q2: Alpha 4 of 5 (0.8), Beta 6 of 10 (0.6). FY27-Q3: Alpha 8 of 10 (0.8), Beta 3 of 5 (0.6). Raw means gave Alpha 80 then 145.5.
    const view = board([
      row('a2', 'alpha', '2026-10-01', { mean: 4, scale: 5 }), row('b2', 'beta', '2026-10-02', { mean: 6, scale: 10 }),
      row('a3', 'alpha', '2026-12-03', { mean: 8, scale: 10 }), row('b3', 'beta', '2026-12-04', { mean: 3, scale: 5 }),
    ]);
    near(client(view, 'alpha').index, (0.8 / 0.7) * 100, 'Alpha now'); near(client(view, 'alpha').change, 0, 'Alpha\'s change');
    near(client(view, 'beta').change, 0, 'Beta\'s change');
  });
  it('one scale in view and in the baseline: every index is the ratio of the raw means, as before (the scale cancels)', () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const rand = (n) => ((seed * 9301 + n * 49297) % 233280) / 233280;
      const scale = 3 + (seed % 8);
      const list = Array.from({ length: 1 + (seed % 7) }, (_, at) => row(`s${at}`, at % 2 ? 'alpha' : 'beta', '2026-12-01', { afters: 1 + Math.floor(rand(at) * 40), mean: 1 + rand(at + 50) * (scale - 1), scale }));
      const raw = (group) => group.reduce((total, each) => total + each.afterCount * each.meanAfter, 0) / group.reduce((total, each) => total + each.afterCount, 0);
      const alpha = list.filter((each) => each.clientId === 'alpha');
      const expected = alpha.length ? (raw(alpha) / raw(list)) * 100 : null;
      const actual = math.clientIndex(alpha, list);
      assert.ok(expected === null ? actual === null : Math.abs(actual - expected) < 1e-9, `seed ${seed}`);
      for (const each of alpha) near(math.sessionIndex(each, alpha), (each.meanAfter / raw(alpha)) * 100, `seed ${seed}, ${each.id}`);
    }
  });
  it('a summary with no scale keeps its raw mean, as its own scale; a baseline of nothing is still null; Afters are counted as before', () => {
    const old = [row('o1', 'alpha', '2026-12-01', { mean: 3, scale: null }), row('o2', 'beta', '2026-12-02', { mean: 4, scale: null })];
    near(math.clientIndex([old[0]], old), (3 / 3.5) * 100, 'raw means, as before');
    assert.equal(math.clientIndex([ALPHA], [row('z', 'beta', '2026-12-01', { mean: 0 })]), null, 'a baseline of 0 gives no index');
    assert.equal(math.clientIndex([ALPHA], []), null);
    assert.deepEqual(math.meanAfterOf([ALPHA, BETA]), { mean: 6, n: 20 }, 'the mean After itself is unchanged: only the index reads shares');
    assert.equal(board([ALPHA, BETA]).tiles[3].n, 20, 'the low-sample count is still the Afters');
  });
  it('the i words say each session\'s mean is taken as a share of its scale', () => {
    for (const id of ['confidence-index', 'client-index', 'session-index', 'trend']) assert.match(METRICS[id].formula, /each session's mean as a share of its scale/, id);
  });
});

describe('Defect 2: "The quarter before" is the period of the same length just before the window, never overlapping it', () => {
  it('the baseline\'s quarters: one quarter, a year, several quarters; the same quarter last year moves a year by four', () => {
    assert.deepEqual(math.baselinePeriods?.('prior-quarter', ['FY27-Q3']), ['FY27-Q2']);
    assert.deepEqual(math.baselinePeriods?.('prior-quarter', ['FY27-Q1', 'FY27-Q2', 'FY27-Q3', 'FY27-Q4']), ['FY26-Q1', 'FY26-Q2', 'FY26-Q3', 'FY26-Q4']);
    assert.deepEqual(math.baselinePeriods?.('prior-quarter', ['FY27-Q1', 'FY27-Q2', 'FY27-Q3']), ['FY26-Q2', 'FY26-Q3', 'FY26-Q4']);
    assert.deepEqual(math.baselinePeriods?.('prior-quarter', ['FY27-Q1', 'FY27-Q2']), ['FY26-Q3', 'FY26-Q4']);
    assert.deepEqual(math.baselinePeriods?.('last-year', ['FY27-Q1', 'FY27-Q2', 'FY27-Q3', 'FY27-Q4']), ['FY26-Q1', 'FY26-Q2', 'FY26-Q3', 'FY26-Q4']);
    assert.deepEqual(math.baselinePeriods?.('last-year', ['FY27-Q3']), ['FY26-Q3']);
    assert.deepEqual(math.baselinePeriods?.('prior-quarter', []), []);
  });
  // FY26 sessions at 3, FY27 sessions at 4 (all on 5 points). Before the fix FY27's baseline was FY26-Q4 and FY27-Q1 to Q3: itself, mostly.
  const YEARS = [
    row('p1', 'alpha', '2025-07-10', { mean: 3 }), row('p4', 'beta', '2026-04-10', { mean: 3 }),
    row('n1', 'alpha', '2026-07-10', { mean: 4 }), row('n4', 'beta', '2027-04-10', { mean: 4 }),
  ];
  it('FY27 against the period before is against FY26, and the headline says "the period before"', () => {
    const view = board(YEARS, { span: 'fy', year: 'FY27', compare: 'prior-quarter' });
    near(view.tiles[3].value, (4 / 3) * 100, 'FY27 against FY26');
    assert.match(view.headline, /Confidence ran 33% above the period before \(index 133\)/);
    assert.match(board(YEARS, { period: 'FY27-Q1', year: 'FY27', span: 'q1', compare: 'prior-quarter' }).headline, /Confidence ran 33% above the quarter before \(index 133\)/,
      'one quarter in view: still "the quarter before" (FY27-Q1 against FY26-Q4)');
  });
  it('FY27 against the same quarter last year is against FY26 too (four quarters back, as before)', () => {
    near(board(YEARS, { span: 'fy', year: 'FY27', compare: 'last-year' }).tiles[3].value, (4 / 3) * 100, 'FY27 against FY26');
  });
  it('a client\'s change over FY27 is against its index in FY26', () => {
    // FY26: Alpha 3, Beta 3 (Alpha 100). FY27: Alpha 4, Beta 2 (Alpha 133.3). Before the fix FY27-Q1 was in the "quarter before": a change of 0.
    const view = board([
      row('pa', 'alpha', '2025-10-01', { mean: 3 }), row('pb', 'beta', '2025-10-02', { mean: 3 }),
      row('na', 'alpha', '2026-07-01', { mean: 4 }), row('nb', 'beta', '2026-07-02', { mean: 2 }),
    ], { span: 'fy', year: 'FY27' });
    near(client(view, 'alpha').change, (4 / 3) * 100 - 100, 'Alpha\'s change');
  });
  it('a month inside a quarter, and a month at a quarter\'s edge, compare with the quarter before theirs', () => {
    const list = [row('jun', 'alpha', '2026-06-15', { mean: 2 }), row('oct', 'alpha', '2026-10-15', { mean: 3 }), row('sep', 'beta', '2026-09-01', { mean: 4 }), row('dec', 'beta', '2026-12-15', { mean: 4 })];
    near(board(list, { span: 'month', month: '2026-12', compare: 'prior-quarter' }).tiles[3].value, (4 / 3.5) * 100, 'December against September to November');
    near(board(list, { span: 'month', month: '2026-09', year: 'FY27', compare: 'prior-quarter' }).tiles[3].value, (4 / 2) * 100, 'September against June to August');
    assert.match(board(list, { span: 'month', month: '2026-12', compare: 'prior-quarter' }).headline, /the quarter before/);
  });
  it('a custom range over three quarters compares with the three quarters before them', () => {
    // 15 Aug 2026 to 10 Jan 2027 touches FY27-Q1 to Q3: the baseline is FY26-Q2 to Q4 (Sep 2025 to May 2026), never FY27-Q1's July.
    const list = [row('base', 'alpha', '2025-10-01', { mean: 2 }), row('jul', 'beta', '2026-07-20', { mean: 5 }), row('view', 'alpha', '2026-09-15', { mean: 4 })];
    const view = board(list, { span: 'custom', from: '2026-08-15', to: '2027-01-10', compare: 'prior-quarter' });
    near(view.tiles[3].value, 200, 'September against FY26-Q2 to Q4');
    assert.match(view.headline, /the period before/);
  });
  it('a year that starts in January: FY27 (2027) against FY26 (2026)', () => {
    const list = [row('a', 'alpha', '2026-03-10', { mean: 3, startMonth: 1 }), row('b', 'alpha', '2027-02-10', { mean: 4, startMonth: 1 }), row('c', 'beta', '2027-11-10', { mean: 4, startMonth: 1 })];
    near(board(list, { span: 'fy', year: 'FY27', period: 'FY27-Q1', compare: 'prior-quarter' }, { startMonth: 1 }).tiles[3].value, (4 / 3) * 100, 'FY27 against FY26');
  });
  it('the i words of Change say the period before, of the same length', () => {
    assert.match(METRICS.change.formula, /the period just before/);
  });
});

describe('the oracle recounts both rules by its own code, and catches either defect if it came back', async () => {
  const { compareIndexes, generateIndexes, indexOracle } = await import('./oracle-results.js');
  const diffsOver = (indexMath, seeds = 120) => Array.from({ length: seeds }, (_, at) => generateIndexes(at + 1))
    .flatMap((fixture) => compareIndexes(fixture, indexOracle(fixture), { indexMath }));
  it('the app and the oracle agree over 120 seeds of mixed scales and windows of a quarter, a year and two quarters', () => {
    assert.deepEqual(diffsOver(math), []);
  });
  it('an index of raw means, scales mixed (defect 1), is caught', () => {
    const raw = (group, base) => math.indexOf(math.meanAfterOf(group).mean, math.meanAfterOf(base).mean);
    assert.ok(diffsOver({ ...math, clientIndex: raw }).some((line) => /'s index is /.test(line)), 'the raw means went unseen');
  });
  it('a baseline that moves each quarter back one (defect 2) is caught in the year and the two quarters, and only there', () => {
    const overlapping = (summaries, choice) => (choice.kind === 'prior-quarter'
      ? summaries.filter((each) => (choice.periods ?? []).map(math.priorQuarter).includes(each.period)) : math.baselineOf(summaries, choice));
    const diffs = diffsOver({ ...math, baselineOf: overlapping });
    assert.ok(diffs.some((line) => / in the year against prior-quarter is /.test(line)) && diffs.some((line) => /change in the two quarters is /.test(line)), 'the overlap went unseen');
    assert.ok(!diffs.some((line) => / in the quarter against prior-quarter is /.test(line)), 'one quarter was right all along');
  });
});

describe('Defect 3: the dashboard opens on the local day of the person\'s browser', () => {
  it('localDay gives the calendar day where the person is', () => {
    assert.equal(typeof fiscal.localDay, 'function');
    assert.equal(inZone('Asia/Kolkata', () => fiscal.localDay(new Date('2026-11-30T20:00:00Z'))), '2026-12-01');
    assert.equal(inZone('America/Los_Angeles', () => fiscal.localDay(new Date('2026-12-01T03:00:00Z'))), '2026-11-30');
  });
  it('at 01:30 on 1 Dec in India it opens on FY27-Q3 and December; at 19:00 on 30 Nov in California on FY27-Q2 and November', () => {
    mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-30T20:00:00Z') });
    try {
      const india = inZone('Asia/Kolkata', () => model.defaultFilters());
      assert.deepEqual([india.period, india.span, india.month], ['FY27-Q3', 'q3', '2026-12']);
    } finally { mock.timers.reset(); }
    mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-01T03:00:00Z') });
    try {
      const california = inZone('America/Los_Angeles', () => model.defaultFilters());
      assert.deepEqual([california.period, california.span, california.month], ['FY27-Q2', 'q2', '2026-11']);
    } finally { mock.timers.reset(); }
  });
  it('Export report\'s file is named by the local day as well', () => {
    assert.equal(inZone('Asia/Kolkata', () => model.dashboardFileName('FY27 Q3', new Date('2026-11-30T20:00:00Z'))), 'dashboard-fy27-q3-2026-12-01.csv');
  });
});

describe('Also check 1: the baselines and the trend pick sessions by their day, as the window does', () => {
  // Summaries stored under a June start; the start month is then changed to July (FY27-Q1 is July to September, Q2 October to December).
  const JUNE = 6;
  const list = [
    row('s-jun', 'alpha', '2026-06-15', { mean: 5, startMonth: JUNE }), // stored FY27-Q1; under July it is FY26-Q4
    row('s-sep', 'alpha', '2026-09-15', { mean: 3, startMonth: JUNE }), // stored FY27-Q2; under July it is FY27-Q1
    row('s-oct', 'beta', '2026-10-15', { mean: 3, startMonth: JUNE }), // stored FY27-Q2; under July FY27-Q2 too
  ];
  const july = (filters) => board(list, { period: 'FY27-Q2', year: 'FY27', span: 'q2', ...filters }, { startMonth: 7 });
  it('the quarter before FY27-Q2 (October to December) is July to September by day, not the stored FY27-Q1', () => {
    near(july({ compare: 'prior-quarter' }).tiles[3].value, 100, 's-oct against s-sep');
    assert.deepEqual(math.baselineOf(list, { kind: 'prior-quarter', periods: ['FY27-Q2'], startMonth: 7 }).map((each) => each.id), ['s-sep']);
    assert.deepEqual(math.baselineOf(list, { kind: 'prior-quarter', periods: ['FY27-Q2'] }).map((each) => each.id), ['s-jun'], 'without a start month: the stored quarter');
  });
  it('the trend puts each session in the quarter of its day', () => {
    const { trend } = july({});
    assert.deepEqual(trend.map((each) => each.period), ['FY26-Q3', 'FY26-Q4', 'FY27-Q1', 'FY27-Q2']);
    assert.deepEqual(trend.map((each) => (each.index === null ? null : Math.round(each.index * 10) / 10)), [null, 136.4, 81.8, 81.8]);
  });
  it('with one start month nothing moves: the stored quarter is the day\'s', () => {
    const view = board(list.map((each) => ({ ...each })), { period: 'FY27-Q2', year: 'FY27', span: 'q2', compare: 'prior-quarter' });
    near(view.tiles[3].value, (3 / 5) * 100, 'FY27-Q2 (Sep to Nov) against FY27-Q1 (Jun to Aug)');
  });
});

describe('Also check 2: completion counts a guest who finished every activity, the check aside', () => {
  it('a guest who opened the session and did only the confidence check is a guest, not completed', () => {
    const records = fourGuests();
    records.tracks.push({ id: 't5', sessionId: records.session.id, clientId: 'kroger', participantName: 'Eve', visitorId: 'v5', joinedVia: 'qr', createdAt: '2026-10-27T09:35:00.000Z' });
    records.answers.push({ questionId: 'cq@before', clientTrackId: 't5', answer: 'c1', firstAnswer: 'c1', attempts: 1, correct: null }, { questionId: 'cq@after', clientTrackId: 't5', answer: 'c5', firstAnswer: 'c5', attempts: 1, correct: null });
    const at = new Date('2026-10-27T12:00:00.000Z');
    const made = summaryOf(records, buildLeaderReport(records, { generatedAt: at }), { at, startMonth: 6 });
    assert.deepEqual([made.guests, made.completed, made.afterCount, made.pairedCount], [5, 2, 4, 3], 'Eve joined, answered both, finished nothing');
  });
});

describe('Also check 3: each low-sample mark is made on the n of the figure it marks', () => {
  it('the index on Afters, the shift on paired guests, a client\'s and a quarter\'s index on their own Afters', () => {
    const view = board([row('a', 'alpha', '2026-12-01', { afters: 6, paired: 12 }), row('b', 'beta', '2026-12-02', { afters: 6, paired: 0 })]);
    assert.deepEqual([view.tiles[3].n, view.tiles[3].low], [12, false]);
    assert.deepEqual([view.tiles[4].n, view.tiles[4].low], [12, false]);
    assert.deepEqual(view.byClient.map((each) => each.low), [true, true], '6 Afters each');
    assert.equal(view.trend.at(-1).low, false, 'the quarter has 12 Afters');
    assert.doesNotMatch(view.headline, /low sample/);
  });
});

describe('Also check 4: rounding never makes the headline and a tile disagree, and the export carries the screen\'s figures', () => {
  it('an index of 100.4 shows 100 and "matched"; 102.4 shows 102 and "ran 2% above"', () => {
    for (const [mean, text, words] of [[3.012, '100', /Confidence matched the all-client average \(index 100\)/], [3.072, '102', /Confidence ran 2% above the all-client average \(index 102\)/]]) {
      const view = board([row('a', 'alpha', '2026-12-01', { mean }), row('b', 'beta', '2026-12-02', { mean: 6 - mean })], { clientIds: ['alpha'] });
      assert.equal(view.tiles[3].text, text);
      assert.match(view.headline, words);
      assert.equal(model.reportCsv(view).trim().split('\r\n')[1].split(',')[5], text, 'the CSV\'s client index is the tile\'s');
    }
  });
});
