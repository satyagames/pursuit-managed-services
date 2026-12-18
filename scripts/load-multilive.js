// Prompt 72, Phase 6: the load rehearsal for many sessions live at once. Plain Node, no dependency, nothing of the network: the pages' own
// data layer (migration/src/lib/data) runs against the mocked SharePoint (scripts/sharepoint-fake.js), which counts every request.
//
// What it does: makes 10 clients with a session each (--sessions), goes live on all of them, and runs 50 participants in each (--each): 500
// iPads, each a page of its own (its own copy of the data layer), opening within one minute. Each opens its session by the session's link
// (lib/participant/boot.js bootParticipant, the page's own boot), starts a visit, waits on the hub, answers five questions (one save each, as
// the page saves) and is done. The looks between are asked when the page's own schedule says (lib/common/poll-schedule.js nextDelay) and are
// the page's own look (readParticipantWatch). Time is compressed: a clock of the rehearsal's own moves from one step to the next, so --wait
// minutes of waiting and a minute a question take seconds to run. One step runs at a time, so every request is counted against the iPad
// that made it.
//
// What it holds (it fails, with the sentence, when one does not): every answer row carries its own session and nobody else's; each session
// has exactly its own iPads and answers; ending the third session leaves the others live with their codes, iPads and answers as they were;
// no iPad looks more often than POLL allows and every look is one request; nothing on the timer, and no save, reads the settings item; the
// limit refuses an eleventh session; and what an admin's screens cost does not grow with the number of live sessions.
//
// It is not SharePoint: how fast the farm answers 25 requests a second is QA-TESTING.md's to see. Run: npm run load:multilive
// (-- --sessions 10 --each 50 --wait 5). docs/TESTING.md says how to read it.
import assert from 'node:assert/strict';
import { POLL, nextDelay } from '../migration/src/lib/common/poll-schedule.js';
import { bootParticipant } from '../migration/src/lib/participant/boot.js';
import { pollToday } from '../migration/src/lib/admin/admin-today.js';
import { readLive } from '../migration/src/lib/setup/live-sessions.js';
import { createSharePointFake } from './sharepoint-fake.js';

const option = (name, fallback) => { const at = process.argv.indexOf(`--${name}`); return at > 0 ? Number(process.argv[at + 1]) : fallback; };
const SESSIONS = option('sessions', 10);
const EACH = option('each', 50);
const WAIT_MIN = option('wait', 5);
const QUESTIONS = 5;
const OPEN_WITHIN_MS = 60_000;
const DAY = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

const fake = createSharePointFake();
fake.install();
let pages = 0;
const pageOn = async () => {
  const ds = await import(`../migration/src/lib/data/dataService.js?load-multilive=${pages += 1}`);
  ds.configure({ sharePoint: fake.settings });
  return ds;
};
/** Every read and write of a stretch of the log, the parts of a $batch among them. */
const flat = (entries) => entries.flatMap((entry) => [entry, ...(entry.parts ?? [])]);
const topLevel = (entries) => entries.filter((entry) => !entry.batched);

// ---- The site: the clients, a session each with its own activity, a guest code each, all live -------------------------------------------------
const admin = await pageOn();
const sessions = [];
for (let n = 1; n <= SESSIONS; n += 1) {
  const clientId = `client-${n}`;
  const questionIds = Array.from({ length: QUESTIONS }, (_, q) => `${clientId}-q${q + 1}`);
  await admin.createClient({ id: clientId, name: `Client ${n}`, slug: clientId, status: 'active' });
  await admin.createSection({ id: `${clientId}-act`, clientId, title: `Activity ${n}`, order: 1, enabled: true, questionIds });
  const id = `${clientId}-${DAY}`;
  await admin.createSession({ id, clientId, date: DAY, status: 'not-started', sectionIds: [`${clientId}-act`], participationMode: 'staff', activityFlow: 'sequential' });
  await admin.provisionQrToken(clientId, id);
  sessions.push({ id, clientId, questionIds });
}
fake.reset();
for (const session of sessions) await admin.goLive({ sessionId: session.id });
const goLiveWrites = fake.writes();
assert.deepEqual([...new Set(goLiveWrites.map((entry) => entry.list))], ['sessions'], 'Go live writes the session\'s own row and nothing else');
assert.equal(goLiveWrites.length, SESSIONS, 'one write for each Go live');
const limit = admin.liveLimit(await admin.getAppSettings());
let capWords = 'not reached in this run';
if (SESSIONS >= limit) {
  await admin.createSession({ id: 'one-too-many', clientId: 'client-1', date: DAY, status: 'not-started', sectionIds: [], participationMode: 'staff', activityFlow: 'sequential' });
  const refused = await admin.goLive({ sessionId: 'one-too-many' }).then(() => null, (error) => error);
  assert.equal(refused?.code, 'live-cap', `with ${SESSIONS} live and a limit of ${limit}, one more is refused`);
  capWords = `refused: "${refused.message}"`;
}

// ---- The iPads -------------------------------------------------------------------------------------------------------------------------------
/** One iPad's visit, a step at a time. Each step says how long the page then waits before the next. */
async function* visit(session, seat) {
  const ds = await pageOn();
  const stats = seat.stats;
  const boot = await bootParticipant(ds, { path: '/', sessionId: session.id });
  assert.equal(boot.experience.status, 'live', `${seat.name} opens its session`);
  assert.equal(boot.experience.session.id, session.id, `${seat.name} is in its own session`);
  yield { kind: 'open', wait: 0 };
  const track = await ds.beginVisit(crypto.randomUUID(), session.id, session.clientId);
  seat.trackId = track.id;
  yield { kind: 'start', wait: nextDelay({ mode: 'idle' }) };
  // Waiting on the hub: the page's look, when its schedule says.
  let stamp;
  let waited = 0;
  while (waited < WAIT_MIN * 60_000) {
    const look = await ds.readParticipantWatch({ sessionId: session.id, trackId: track.id, clientId: session.clientId, activitiesStamp: stamp });
    stamp = look.activitiesStamp ?? stamp ?? '';
    assert.equal(look.session?.id, session.id);
    stats.idleLooks += 1;
    const wait = nextDelay({ mode: 'idle', requests: look.requests });
    waited += wait;
    yield { kind: 'idle', wait };
  }
  // The questions: an answer saved as each is answered, and the slow look of a question on screen.
  let ref = null;
  let nextLook = nextDelay({ mode: 'question' });
  const responses = [];
  for (const questionId of session.questionIds) {
    responses.push({ questionId, answer: seat.name, firstAnswer: seat.name, attempts: 1, correct: null, answeredAt: new Date().toISOString() });
    ({ ref } = await ds.saveParticipantResponses({ trackId: track.id, sessionId: session.id, clientId: session.clientId, responses: [...responses] }, ref));
    stats.saves += 1;
    yield { kind: 'save', wait: 0 };
    let left = 60_000; // (a minute on each question)
    while (left > 0) {
      if (nextLook > left) { nextLook -= left; yield { kind: 'none', wait: left }; break; }
      left -= nextLook;
      yield { kind: 'none', wait: nextLook };
      const look = await ds.readParticipantWatch({ sessionId: session.id, trackId: track.id });
      assert.equal(look.requests, 1);
      stats.questionLooks += 1;
      nextLook = nextDelay({ mode: 'question' });
      yield { kind: 'question', wait: 0 };
    }
  }
}

const seats = sessions.flatMap((session, s) => Array.from({ length: EACH }, (_, n) => {
  const seat = { name: `iPad ${s + 1}.${n + 1}`, session, trackId: '', stats: { boot: 0, start: 0, idleLooks: 0, questionLooks: 0, saves: 0, timer: 0, save: 0 }, at: 0, run: null };
  return seat;
}));
seats.forEach((seat, at) => { seat.at = Math.floor((at * 7919) % seats.length / seats.length * OPEN_WITHIN_MS); seat.run = visit(seat.session, seat); });

fake.reset();
const perSecond = new Map();
const onTimer = [];
let waiting = [...seats];
const started = Date.now();
while (waiting.length) {
  let next = waiting[0];
  for (const seat of waiting) if (seat.at < next.at) next = seat;
  const before = fake.requests.length;
  const step = await next.run.next();
  const made = fake.requests.slice(before);
  const requests = topLevel(made).length;
  const second = Math.floor(next.at / 1000);
  perSecond.set(second, (perSecond.get(second) ?? 0) + requests);
  if (step.done) { waiting = waiting.filter((seat) => seat !== next); continue; }
  const { kind, wait } = step.value;
  if (kind === 'open') next.stats.boot = requests;
  if (kind === 'start') next.stats.start = requests;
  if (kind === 'idle' || kind === 'question') {
    assert.equal(requests, 1, `${next.name}: a look is one request, not ${requests}`);
    next.stats.timer += requests;
    onTimer.push(...made);
  }
  if (kind === 'save') {
    assert.ok(requests <= 2, `${next.name}: a save is one request (two for the first, with the write token), not ${requests}`);
    next.stats.save += requests;
    onTimer.push(...made);
  }
  next.at += wait;
}
const total = topLevel(fake.requests).length;
const tookMs = Date.now() - started;

// ---- What must hold ---------------------------------------------------------------------------------------------------------------------------
const settingsReads = flat(onTimer).filter((entry) => entry.list === 'appsettings').length;
assert.equal(settingsReads, 0, 'no look and no save reads the settings item');
const idleMost = Math.floor((WAIT_MIN * 60_000) / ((60_000 / POLL.idlePerMinute) * (1 - POLL.jitter))) + 1;
const questionMost = Math.floor((QUESTIONS * 60_000) / ((60_000 / POLL.questionPerMinute) * (1 - POLL.jitter))) + 1;
for (const seat of seats) {
  assert.ok(seat.stats.idleLooks <= idleMost, `${seat.name} looked ${seat.stats.idleLooks} times in ${WAIT_MIN} minutes of waiting; POLL allows ${idleMost}`);
  assert.ok(seat.stats.idleLooks / WAIT_MIN <= 4, `${seat.name}: more than 4 looks a minute, waiting`);
  assert.ok(seat.stats.questionLooks <= questionMost, `${seat.name} looked ${seat.stats.questionLooks} times on its questions; POLL allows ${questionMost}`);
  assert.equal(seat.stats.saves, QUESTIONS);
}
const bySession = new Map(sessions.map((session) => [session.id, new Set()]));
for (const seat of seats) bySession.get(seat.session.id).add(seat.trackId);
async function holds(session) {
  const tracks = (await admin.listClientTracks(session.id)).map((track) => track.id).sort();
  const answers = (await admin.listItemKeys('responses', { sessionId: session.id })).map((item) => item.id).sort();
  return { tracks, answers, row: await admin.getSession(session.id), codes: (await admin.listQrTokens()).filter((code) => code.sessionId === session.id) };
}
const before = new Map();
for (const session of sessions) {
  const found = await holds(session);
  const own = [...bySession.get(session.id)].sort();
  assert.deepEqual(found.tracks, own, `${session.id} has exactly its own ${EACH} iPads`);
  assert.deepEqual(found.answers, own, `${session.id} has exactly its own ${EACH} answer rows, each of an iPad of its own`);
  before.set(session.id, found);
}
for (const seat of seats) {
  const row = fake.item('responses', seat.trackId);
  assert.equal(row.SessionId, seat.session.id, `${seat.name}'s answers carry its own session`);
  const stored = await admin.getParticipantResponses(seat.trackId);
  assert.deepEqual(stored.responses.map((answer) => answer.questionId), seat.session.questionIds, `${seat.name}: its five answers, of its own session's questions`);
}

// Ending one session leaves the others as they were.
const ended = sessions[Math.min(2, sessions.length - 1)];
fake.reset();
await admin.endSession(ended.id);
const endWrites = fake.writes();
assert.ok(endWrites.every((entry) => entry.list === 'sessions' || entry.list === 'qrtokens'), 'End writes the session and its codes only');
assert.equal(endWrites.filter((entry) => entry.list === 'sessions').length, 1, 'End writes one session');
const after = await holds(ended);
assert.equal(after.row.status, 'completed');
assert.equal(after.row.isLive, false);
assert.ok(after.codes.every((code) => code.used), 'the ended session\'s unused code stopped working');
for (const session of sessions.filter((other) => other !== ended)) {
  const now = await holds(session);
  const was = before.get(session.id);
  assert.equal(now.row.isLive, true, `${session.id} is still live`);
  assert.deepEqual([now.row.status, now.row.liveSince, now.row.liveUntil], [was.row.status, was.row.liveSince, was.row.liveUntil], `${session.id}'s row is as it was`);
  assert.deepEqual(now.codes, was.codes, `${session.id}'s codes are as they were`);
  assert.deepEqual([now.tracks, now.answers], [was.tracks, was.answers], `${session.id}'s iPads and answers are as they were`);
}

// What the admin's screens cost, with one session live fewer than at the start (never a request for each).
const liveIds = sessions.filter((session) => session !== ended).map((session) => session.id);
fake.reset();
const poll = await pollToday(admin, { liveIds });
const pollRequests = topLevel(fake.requests).length;
assert.equal(pollRequests, 1, `Today's refresh is one request with ${liveIds.length} sessions live`);
assert.equal(Object.values(poll.counts).reduce((sum, count) => sum + count, 0), liveIds.length * EACH, 'and it counts every live session\'s participants');
fake.reset();
const card = await readLive({ data: admin });
const cardRequests = topLevel(fake.requests).length;
assert.equal(cardRequests, 2, 'Setup\'s Live sessions is two requests');
assert.equal(card.rows.length, liveIds.length);

// ---- The table --------------------------------------------------------------------------------------------------------------------------------
const of = (key) => seats.map((seat) => seat.stats[key]);
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const range = (values) => (Math.min(...values) === Math.max(...values) ? `${values[0]}` : `${Math.min(...values)} to ${Math.max(...values)}`);
const peak = (from, to) => Math.max(0, ...[...perSecond].filter(([second]) => second >= from && second < to).map(([, count]) => count));
const openEnd = OPEN_WITHIN_MS / 1000;
const waitEnd = openEnd + WAIT_MIN * 60;
const lines = [
  ['Sessions live at once', `${SESSIONS} (limit ${limit}; one more: ${capWords})`],
  ['iPads', `${seats.length} (${EACH} in each session), each a page of its own, opening within ${OPEN_WITHIN_MS / 1000} s`],
  ['Requests to open the page on its session, each iPad', range(of('boot'))],
  ['Requests to start a visit, each iPad (the first of a session also marks it in progress)', range(of('start'))],
  ['Looks a minute while waiting, each iPad (POLL: 3, at most 4)', `${mean(of('idleLooks').map((looks) => looks / WAIT_MIN)).toFixed(2)} on average, ${(Math.max(...of('idleLooks')) / WAIT_MIN).toFixed(2)} at most`],
  ['Looks a minute on a question, each iPad (POLL: 1)', `${mean(of('questionLooks').map((looks) => looks / QUESTIONS)).toFixed(2)} on average`],
  ['Requests for each look', '1'],
  ['Requests to save five answers, each iPad', range(of('save'))],
  ['Reads of the settings item by a look or a save', `${settingsReads}`],
  ['Most requests in one second: opening / waiting / answering', `${peak(0, openEnd)} / ${peak(openEnd, waitEnd)} / ${peak(waitEnd, Infinity)}`],
  ['Requests in all', `${total} over ${Math.round(Math.max(...perSecond.keys()) / 60)} minutes of the rehearsal's clock (${(tookMs / 1000).toFixed(1)} s to run)`],
  ['Answer rows, each carrying its own session', `${seats.length} of ${seats.length}`],
  [`Ending ${ended.id}`, `${endWrites.length} writes, all its own; the other ${sessions.length - 1} sessions untouched`],
  [`Today's refresh with ${liveIds.length} sessions live`, `${pollRequests} request`],
  [`Setup's Live sessions with ${liveIds.length} sessions live`, `${cardRequests} requests`],
];
const width = Math.max(...lines.map(([what]) => what.length));
console.log(`\nThe load rehearsal: ${SESSIONS} sessions live, ${seats.length} iPads (the mocked SharePoint; time compressed)\n`);
for (const [what, value] of lines) console.log(`  ${what.padEnd(width)}  ${value}`);
console.log('\nEvery check held.');
