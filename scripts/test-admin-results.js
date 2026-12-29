// Phase 16, Part 1: the order of Admin → Results. Sessions newest first (by date, then by their latest visit, then by the later item of the
// list), the iPads of a session newest joiner first, and a refresh that never moves a card already on the screen. Plain functions of
// migration/src/lib/admin/admin-results.js, so the rule is held here and the screen only applies it. The leader report, the CSVs, the Live
// display and the oracle do not use it: their order is checked below to be what it was. Run: node --test scripts/test-admin-results.js.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import * as adminResults from '../migration/src/lib/admin/admin-results.js';
const { ROW_ORDER, SESSION_ORDER, keepShownOrder, newestFirst, rowsInOrder } = adminResults;

const ROOT = path.join(import.meta.dirname, '..');
/** A session's results, as getSessionResults() gives them, with only what the order reads. */
const result = (id, date, joined = []) => ({ session: { id, clientId: 'c', ...(date === undefined ? {} : { date }) }, tracks: joined.map((at, index) => ({ id: `${id}-t${index}`, createdAt: at })), sections: [] });
const ids = (list) => list.map((entry) => entry.session.id);

describe('Results: sessions newest first (Phase 16)', () => {
  it('orders by session date, newest first', () => {
    const list = [result('kroger-2026-10-01', '2026-10-01'), result('dominos-2026-10-15', '2026-10-15'), result('acme-2026-10-09', '2026-10-09')];
    assert.deepEqual(ids(newestFirst(list)), ['dominos-2026-10-15', 'acme-2026-10-09', 'kroger-2026-10-01']);
  });

  it('breaks a tie on the date by the most recent visit in the session', () => {
    const list = [
      result('dominos-2026-10-15', '2026-10-15', ['2026-10-15T09:00:00.000Z', '2026-10-15T09:20:00.000Z']),
      result('kroger-2026-10-15', '2026-10-15', ['2026-10-15T08:00:00.000Z', '2026-10-15T10:05:00.000Z']),
    ];
    assert.deepEqual(ids(newestFirst(list)), ['kroger-2026-10-15', 'dominos-2026-10-15'], 'the screenshot: Kroger had the later visit');
  });

  it('then by the later item of the list (the newer one), when the visits do not tell them apart', () => {
    const list = [result('a-2026-10-15', '2026-10-15'), result('b-2026-10-15', '2026-10-15'), result('c-2026-10-15', '2026-10-15')];
    assert.deepEqual(ids(newestFirst(list)), ['c-2026-10-15', 'b-2026-10-15', 'a-2026-10-15']);
    const visited = [result('x', '2026-10-15', ['2026-10-15T09:00:00.000Z']), result('y', '2026-10-15', ['2026-10-15T09:00:00.000Z'])];
    assert.deepEqual(ids(newestFirst(visited)), ['y', 'x']);
  });

  it('a session with a visit comes before one with none on the same day', () => {
    assert.deepEqual(ids(newestFirst([result('empty', '2026-10-15'), result('used', '2026-10-15', ['2026-10-15T08:00:00.000Z'])].reverse())), ['used', 'empty']);
    assert.deepEqual(ids(newestFirst([result('used', '2026-10-15', ['2026-10-15T08:00:00.000Z']), result('empty', '2026-10-15')])), ['used', 'empty']);
  });

  it('puts a missing or unreadable date last, and never throws', () => {
    const list = [result('none', undefined), result('bad', 'next week'), result('null', null), result('ok', '2026-10-02'), result('empty', ''), result('nonsense', '2026-13-45')];
    const order = ids(newestFirst(list));
    assert.equal(order[0], 'ok');
    assert.deepEqual(order.slice(1).sort(), ['bad', 'empty', 'none', 'nonsense', 'null']);
    assert.deepEqual(order.slice(1), ['nonsense', 'empty', 'null', 'bad', 'none'], 'among themselves: the later item first');
    assert.doesNotThrow(() => newestFirst([{ session: {} }, { session: { date: 42 } }, { session: { date: '2026-10-01' }, tracks: [{ createdAt: 'garbage' }, {}] }]));
  });

  it('compares dates as dates, not as words in a locale (a date with a time is its day)', () => {
    const list = [result('later', '2026-10-15T00:00:00.000Z'), result('earlier', '2026-09-30'), result('ten', '2026-10-10')];
    assert.deepEqual(ids(newestFirst(list)), ['later', 'ten', 'earlier']);
  });

  it('is stable and does not change the list it is given', () => {
    const list = [result('a', '2026-10-01'), result('b', '2026-10-03'), result('c', '2026-10-02')];
    const copy = structuredClone(list);
    const sorted = newestFirst(list);
    assert.notEqual(sorted, list);
    assert.deepEqual(list, copy, 'the input is unchanged');
    assert.deepEqual(ids(newestFirst(sorted)), ids(sorted), 'sorting the sorted list changes nothing');
  });

  it('sorts cards through what they hold: a card is ordered by its results', () => {
    const cards = [{ results: result('a', '2026-10-01') }, { results: result('b', '2026-10-05') }];
    assert.deepEqual(newestFirst(cards, (card) => card.results).map((card) => card.results.session.id), ['b', 'a']);
  });

  it('says its order in one named place', () => {
    assert.equal(SESSION_ORDER, 'newest-first');
  });
});

describe('Results: a refresh never moves a card that is on the screen (Phase 16)', () => {
  const card = (id, date, joined) => ({ results: result(id, date, joined) });
  const of = (entry) => entry.results;
  const cardIds = (list) => list.map((entry) => entry.results.session.id);

  it('keeps the cards shown in their place, even when a new visit would now sort them differently', () => {
    const shown = newestFirst([card('dominos', '2026-10-15', ['2026-10-15T09:00:00.000Z']), card('kroger', '2026-10-15', ['2026-10-15T08:00:00.000Z']), card('acme', '2026-10-01')], of);
    assert.deepEqual(cardIds(shown), ['dominos', 'kroger', 'acme']);
    // Somebody joins Kroger: sorted afresh it would jump above Domino's.
    const fresh = newestFirst([card('dominos', '2026-10-15', ['2026-10-15T09:00:00.000Z']), card('kroger', '2026-10-15', ['2026-10-15T08:00:00.000Z', '2026-10-15T09:30:00.000Z']), card('acme', '2026-10-01')], of);
    assert.deepEqual(cardIds(fresh), ['kroger', 'dominos', 'acme']);
    assert.deepEqual(cardIds(keepShownOrder(cardIds(shown), fresh, of)), ['dominos', 'kroger', 'acme']);
  });

  it('puts a session that newly appears at its sorted place, and drops one that has gone', () => {
    const shown = ['b-2026-10-10', 'a-2026-10-01'];
    const fresh = newestFirst([card('a-2026-10-01', '2026-10-01'), card('c-2026-10-20', '2026-10-20'), card('m-2026-10-05', '2026-10-05')], of);
    assert.deepEqual(cardIds(keepShownOrder(shown, fresh, of)), ['c-2026-10-20', 'm-2026-10-05', 'a-2026-10-01']);
  });

  it('with nothing shown yet it is the sorted order, and it does not change its input', () => {
    const fresh = newestFirst([card('a', '2026-10-01'), card('b', '2026-10-02')], of);
    const copy = structuredClone(fresh);
    assert.deepEqual(cardIds(keepShownOrder([], fresh, of)), ['b', 'a']);
    assert.deepEqual(fresh, copy);
  });
});

describe('Results: the iPads of a session, newest joiner first (Phase 16)', () => {
  const row = (id, createdAt) => ({ track: { id, ...(createdAt === undefined ? {} : { createdAt }) }, name: id });

  it('puts the latest joiner at the top, by the time each joined', () => {
    const rows = [row('first', '2026-10-15T09:00:00.000Z'), row('second', '2026-10-15T09:05:00.000Z'), row('third', '2026-10-15T09:01:00.000Z')];
    assert.deepEqual(rowsInOrder(rows).map((entry) => entry.name), ['second', 'third', 'first']);
  });

  it('a tie, or a missing time, keeps them newest first by the order they joined in (the later row first); never throws', () => {
    const rows = [row('a', '2026-10-15T09:00:00.000Z'), row('b', '2026-10-15T09:00:00.000Z'), row('c'), row('d', 'later')];
    assert.deepEqual(rowsInOrder(rows).map((entry) => entry.name), ['b', 'a', 'd', 'c']);
  });

  it('is one constant to flip back to join order, and does not change its input', () => {
    assert.equal(ROW_ORDER, 'newest-first');
    const rows = [row('a', '2026-10-15T09:00:00.000Z'), row('b', '2026-10-15T09:05:00.000Z')];
    const copy = structuredClone(rows);
    assert.deepEqual(rowsInOrder(rows, 'join-order').map((entry) => entry.name), ['a', 'b']);
    rowsInOrder(rows);
    assert.deepEqual(rows, copy);
  });
});

describe('Results order stays on Results (Phase 16)', () => {
  it('the leader report, the CSVs, the Live display and the oracle do not use it', async () => {
    const files = [
      'migration/src/lib/exports/leader-report.js', 'migration/src/lib/exports/leader-report-data.js', 'migration/src/lib/exports/resultsExport.js',
      'migration/src/lib/results/export-summary.js', 'migration/src/lib/results/results-chart-model.js', 'migration/src/lib/results/results-tally.js',
      'migration/src/admin/LiveDisplay.svelte', 'migration/src/lib/admin/live-state.svelte.ts', 'scripts/oracle-results.js',
    ];
    for (const file of files) {
      const source = await readFile(path.join(ROOT, file), 'utf8');
      assert.doesNotMatch(source, /newestFirst|rowsInOrder|keepShownOrder/, `${file} keeps its own order`);
    }
  });

  it('the screen applies the order where it builds its cards and its rows', async () => {
    // (Prompt 51, Phase D: the screen's cards and rows are built in its state, lib/admin/results-state.svelte.ts.)
    const screen = await readFile(path.join(ROOT, 'migration/src/lib/admin/results-state.svelte.ts'), 'utf8');
    assert.match(screen, /newestFirst\(/);
    assert.match(screen, /keepShownOrder\(/);
    assert.match(screen, /rowsInOrder\(/);
  });
});

// Prompt 34, the session page: a list of sessions on the left, the one chosen on the right with four figures at the top, one Downloads box
// (the leader report, the packs in Light or Dark, the two CSVs), the charts open, the people folded, and Delete at the foot of the session.
describe('Results: the session page (Prompt 34)', () => {
  const rows = [
    { status: 'completed', answered: 10, total: 10 }, { status: 'completed', answered: 10, total: 10 },
    { status: 'in-progress', answered: 4, total: 10 }, { status: 'not-started', answered: 0, total: 10 },
  ];

  it('glanceOf gives the four figures: joined, answered, answers, finished every activity', () => {
    assert.equal(typeof adminResults.glanceOf, 'function', 'glanceOf is a rule of lib/admin/admin-results.js');
    assert.deepEqual(adminResults.glanceOf(rows, { answers: 24, visits: 3 }), [
      { key: 'joined', figure: '4', label: 'Joined' },
      { key: 'answered', figure: '3', label: 'Answered' },
      { key: 'answers', figure: '24', label: 'Total answers' },
      { key: 'finished', figure: '2 of 4', label: 'Finished every activity' },
    ]);
  });

  // (Prompt 56, Phase 5: the Dec 11 design's labels, each over its figure: "Joined", "Answered", "Total answers", "Finished every activity".
  // "Total answers" does not change with the count, so the singular "answer" this test pinned is gone with the label it belonged to.)
  it('glanceOf says nobody yet as 0, under the same four labels', () => {
    assert.deepEqual(adminResults.glanceOf([], { answers: 0, visits: 0 }).map((each) => `${each.label} ${each.figure}`), ['Joined 0', 'Answered 0', 'Total answers 0', 'Finished every activity 0 of 0']);
    assert.equal(adminResults.glanceOf([rows[2]], { answers: 1, visits: 1 })[2].label, 'Total answers');
  });

  // (Prompt 56, Phase 5: the Dec 11 design, pages 47 to 54. The files are a dialog opened by Download in the head's row, so the session's
  // card no longer holds a Downloads box; the order pinned here is the card's as drawn: figures, the charts, the people, Danger last.)
  it('the screen lists the sessions on the left and shows the one chosen, its figures first, then the charts open, the people, and Delete last', async () => {
    const screen = await readFile(path.join(ROOT, 'migration/src/admin/AdminResults.svelte'), 'utf8');
    assert.match(screen, /<nav class="session-list/, 'one list of the sessions');
    assert.match(screen, /aria-current=\{row\.id === t\.shownId/, 'the chosen session is marked in the list');
    assert.doesNotMatch(screen, /data-shut/, 'no shut cards with their own buttons');
    const opened = screen.indexOf('<article class="card" data-session={session.id}');
    const card = screen.slice(opened, screen.indexOf('</article>', opened));
    const at = (needle) => { const found = card.indexOf(needle); assert.ok(found > 0, `the session has ${needle}`); return found; };
    const order = [at('class="glance"'), at('<details class="tally"'), at('<Fold title="People"'), at('card__foot')];
    assert.deepEqual([...order].sort((a, b) => a - b), order, 'figures, charts, people, then the foot');
    assert.ok(card.indexOf('data-delete-session') > at('card__foot'), 'Delete is in the foot of the session, not beside Live display');
    assert.match(card, /<summary class="tally__summary">/, 'the charts fold by a summary');
    assert.match(card, />Charts</, 'the charts are called Charts, not Live results');
    assert.match(screen, /<ReportExports /, 'the files are the one Downloads component');
    assert.doesNotMatch(screen, /window\.confirm/, 'no browser confirm');
  });

  it('Downloads holds every file in three groups, and the packs are made by the one maker the Live display uses', async () => {
    // (Prompt 78: the Live display's Download is this same dialog, so its files are made where Results' are.)
    const [exportsBox, live, liveState] = await Promise.all(['admin/ReportExports.svelte', 'admin/LiveDisplay.svelte', 'lib/admin/live-state.svelte.ts'].map((file) => readFile(path.join(ROOT, 'migration/src', file), 'utf8')));
    for (const words of ['For leaders', 'For the room', 'Data', 'Leader report (PDF)', 'PDF pack', 'PowerPoint pack', 'Summary by activity (CSV)', 'All answers (CSV)', 'Download all']) assert.ok(exportsBox.includes(words), words);
    assert.match(exportsBox, /<LookChoice /, 'the packs\' Light or Dark');
    // (Prompt 75, Phase 1: the dialog's files are made by lib/exports/session-files.ts, which the email step uses too; it makes the packs through the
    // same one maker.)
    const files = await readFile(path.join(ROOT, 'migration/src/lib/exports/session-files.ts'), 'utf8');
    assert.match(exportsBox, /from '\.\.\/lib\/exports\/session-files\.js'/, 'the dialog makes its files through session-files.ts');
    assert.match(files, /import \{ packFile \} from '\.\/pack-download\.js';/, 'one maker of the packs');
    assert.match(live, /import ReportExports from '\.\/ReportExports\.svelte';/, 'the Live display opens the same dialog');
    assert.match(live, /<ReportExports [^>]*sessionId=\{t\.structure\.session\.id\}[^>]* hideNames /, 'for the session it shows, with names hidden (rule 7)');
    for (const source of [live, liveState]) assert.doesNotMatch(source, /pack-download|downloadCsv|session-files/, 'and makes no file of its own');
  });
});

describe('Prompt 38: Results leads with three figures', () => {
  it('guests, completion and the confidence shift of the session shown', () => {
    const rows = [{ status: 'completed' }, { status: 'completed' }, { status: 'in-progress' }];
    // (Prompt 56, Phase 5: the design's label over each figure and a line under it; the figures themselves are as they were.)
    assert.deepEqual(adminResults.leadFigures(rows, null), [
      { key: 'guests', figure: '3', label: 'Guests', note: '' },
      { key: 'completion', figure: '67%', label: 'Finished every activity', note: '2 of 3 guests' },
      { key: 'shift', figure: '–', label: 'Confidence shift', note: 'Not measured' },
    ]);
    assert.equal(adminResults.leadFigures([], null)[1].figure, '0%', 'no guests: nothing finished, never NaN');
    assert.equal(adminResults.leadFigures([], null)[1].note, 'No guests joined');
    assert.equal(adminResults.leadFigures([rows[0]], null)[1].note, '1 of 1 guest');
    const check = { measured: true, answeredBoth: 4, guests: 5, shift: { percent: 12.4, beforeMean: 2.1, afterMean: 2.6 }, moved: null, lowSample: false };
    assert.deepEqual(adminResults.leadFigures(rows, check)[2], { key: 'shift', figure: '+12%', label: 'Confidence shift', note: '4 guests answered both' });
    assert.deepEqual(adminResults.leadFigures(rows, { ...check, shift: null })[2], { key: 'shift', figure: '–', label: 'Confidence shift', note: 'No guest answered both' });
    assert.equal(adminResults.longDay('2026-12-08'), 'Tue, 8 December 2026');
    assert.equal(adminResults.longDay(''), '');
    assert.equal(adminResults.visitHistory({ resumeCount: 2 }), 'Resumed 2×');
    assert.equal(adminResults.visitHistory({}), '');
  });
});

describe('Results: Charts or Downloads first (Prompt 45, decision D6; design pages 20 and 21)', () => {
  it('Charts first once there is an answer; Downloads first while there is none', async () => {
    const { downloadsFirst } = await import('../migration/src/lib/results/results-chart-model.js');
    assert.equal(downloadsFirst({ answers: 0, devices: 0 }), true, 'no answers: Downloads above the waiting charts');
    assert.equal(downloadsFirst({ answers: 1, devices: 1 }), false, 'an answer: the charts first');
    assert.equal(downloadsFirst({ answers: 12, devices: 3 }), false);
    assert.equal(downloadsFirst(null), true, 'nothing read yet: Downloads first');
  });
});

// Prompt 51, Phase D: the words and small rules AdminResults.svelte wrote inline until its state moved to lib/admin/results-state.svelte.ts.
describe('Results: its words, out of the screen (Prompt 51)', () => {
  const { answersWords, codeCounts, codeStates, guestGroups, rowStatusClass, rowStatusText, sessionWord } = adminResults;
  // (Prompt 71, the owner, 17 Dec 2026: Results says the one rule's word, lib/admin/today-sessions.js, given the live session and the day; its own
  // copy, which read the stored Status alone and called a session left open "In progress", is gone. scripts/test-session-status.js has every case.)
  it('a session\u2019s status in a word, by the one rule; none as "Status unknown"', () => {
    const today = '2026-12-17';
    const at = (status, date = today, id = 's') => ({ id, status, date });
    assert.deepEqual([at('in-progress'), at('not-started'), at('completed'), at('planned', '2026-12-18'), at('in-progress', '2026-12-16'), at('not-started', '2026-12-16')]
      .map((session) => sessionWord(session, today)), ['In progress', 'Upcoming', 'Ended', 'Upcoming', 'Left open', 'Not held']);
    // (Prompt 72: live is the session's own row; the rule was handed the id the settings item named until then.)
    const live = { isLive: true, liveUntil: '2999-12-31T23:59:59Z' };
    assert.equal(sessionWord({ ...at('not-started'), ...live }, today), 'Live');
    assert.equal(sessionWord({ ...at('completed'), ...live }, today), 'Ended', 'the live mark still on an ended session does not make it live');
    assert.equal(sessionWord(null, today), 'Status unknown');
  });

  it('a row\u2019s status in a word, and its pill', () => {
    assert.deepEqual(['in-progress', 'completed', 'used', 'expired', 'unused', 'unreadable', 'not-started', 'other'].map(rowStatusText),
      ['In progress', 'Completed', 'Scanned', 'Expired', 'Unused', 'Answers unreadable', 'Not started', 'Not started']);
    assert.equal(rowStatusClass('used'), 'pill pill--used');
  });

  it('"60 answers" for a session read; one answer in the singular', () => {
    const answered = (count) => ({ results: { sections: [{ questions: [{ id: 'q1', type: 'single', responses: Array.from({ length: count }, (_, at) => ({ id: `r${at}`, trackId: `t${at}`, answer: 'a' })) }] }] } });
    assert.equal(answersWords(answered(1)), '1 answer');
    assert.equal(answersWords(answered(3)), '3 answers');
    assert.equal(answersWords({ results: { sections: [] } }), '0 answers');
  });

  it('the QR codes of a session, as states, and their count in words', () => {
    const tokens = [{ id: 'a', sessionId: 's1', used: true }, { id: 'b', sessionId: 's1', expiredAt: '2026-10-01' }, { id: 'c', sessionId: 's1' }, { id: 'd', sessionId: 's2', used: true }];
    assert.deepEqual(codeStates(tokens, 's1'), ['used', 'expired', 'unused']);
    assert.equal(codeCounts(codeStates(tokens, 's1')), '1 unused · 1 scanned · 1 expired');
    assert.equal(codeCounts([]), '0 unused · 0 scanned · 0 expired');
  });

  it('each visit\u2019s guest group from the roster, or none when the roster names no group', () => {
    const result = { tracks: [{ id: 't1', visitorId: 'v1' }, { id: 't2', visitorId: null }, { id: 3, visitorId: 9 }] };
    assert.equal(guestGroups(result, undefined), null);
    assert.equal(guestGroups(result, { visits: [], roster: [{ id: 'v1', guestGroup: '' }] }), null);
    assert.deepEqual([...guestGroups(result, { visits: [], roster: [{ id: 'v1', guestGroup: 'Leaders' }, { id: 9, guestGroup: 'Ops' }] })], [['t1', 'Leaders'], ['t2', ''], ['3', 'Ops']]);
  });
});

// Prompt 76, Phase 1: Results → Sessions and a client's Session results are one component over one state, made per mount. What Results keeps
// for the life of the page is kept under the person's reach AND the client it was drawn for, so neither place ever shows the other's list or
// chosen session; Hide names is one switch, the same value in both (decision B).
describe('one Sessions view in two places (Prompt 76, Phase 1)', () => {
  it('what is kept is keyed by reach and client: Results\' own key is as before, each client\'s is its own', () => {
    const { keptKey } = adminResults;
    assert.equal(typeof keptKey, 'function');
    assert.equal(keptKey('all', null), 'all', 'Results → Sessions: the key it always had');
    assert.equal(keptKey('all', undefined), 'all');
    assert.notEqual(keptKey('all', 'c-dominos'), keptKey('all', null), 'a client\'s view never reads back Results\' list');
    assert.notEqual(keptKey('all', 'c-dominos'), keptKey('all', 'c-kroger'), 'nor another client\'s');
    assert.equal(keptKey('all', 'c-dominos'), keptKey('all', 'c-dominos'), 'a return to the same client finds what it kept');
    assert.notEqual(keptKey('{"x":1}', 'c-dominos'), keptKey('all', 'c-dominos'), 'nor another reach\'s');
  });

  it('Hide names is one value for the page, turned in either place, and a role without results.names never sees a name', async () => {
    const hide = await import('../migration/src/lib/admin/hide-names.js');
    const { HIDE_NAMES_BY_DEFAULT } = await import('../migration/src/lib/results/metric-words.js');
    assert.equal(hide.switchedHidden(), HIDE_NAMES_BY_DEFAULT, 'as the page opens');
    hide.keepHidden(true);
    assert.equal(hide.switchedHidden(), true, 'turned on in one place, on in the other');
    hide.keepHidden(false);
    assert.equal(hide.switchedHidden(), false);
    const person = (role, scopeType = 'global', more = {}) => ({ person: { key: 'x@deloitte.com' }, owner: false, legacy: false, user: { id: 'x@deloitte.com', status: 'Active' },
      assignments: [{ userKey: 'x@deloitte.com', role, scopeType, clientId: null, sessionId: null, validUntil: null, extras: '', ...more }] });
    assert.equal(hide.mayNameFor(null), true, 'the PIN\'s legacy admin');
    assert.equal(hide.mayNameFor(person('Producer', 'client', { clientId: 'c1' })), true);
    assert.equal(hide.mayNameFor(person('Admin')), false);
    hide.keepHidden(HIDE_NAMES_BY_DEFAULT);
  });

  it('the screens share it: ResultsTab and the client\'s item read the one module, and AdminResults takes the client as a prop', async () => {
    const [tab, screen, state] = await Promise.all(['admin/ResultsTab.svelte', 'admin/AdminResults.svelte', 'lib/admin/results-state.svelte.ts'].map((file) => readFile(path.join(ROOT, 'migration/src', file), 'utf8')));
    assert.doesNotMatch(tab, /let keptHidden/, 'no second copy of the switch in ResultsTab');
    assert.match(tab, /lib\/admin\/hide-names\.js/);
    assert.match(state, /clientId\?: string \| null/, 'the filter is a prop of the state');
    assert.match(state, /keptKey\(reachKey\(access\), clientId\)/, 'kept by reach and client');
    assert.match(screen, /createResults\(props\)/, 'one state, made per mount');
  });
});
