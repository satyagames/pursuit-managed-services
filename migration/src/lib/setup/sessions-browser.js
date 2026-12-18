// Setup's Sessions browser (Prompt 50, Phase B), as plain rules: each session's stage in a word, every session of every client as rows (newest first),
// search, a client, a stage and the order, the counts of the rows on a page (from grouped reads: lib/setup/session-tools.js), and the quick filters
// that preselect sessions to clean up. It reads nothing. No DOM (scripts/test-setup-sessions.js). Only the Setup page imports it.
import { dayWords, sessionTitle } from '../access/people.js';
import { isHeldLive, isLiveNow } from '../schema/live-rule.js';

/** A session's stage, in a word. "Left open": still marked live after its day (Prompt 72). "Not ended": in progress, not live, never ended. */
export const STAGES = Object.freeze({ live: 'Live', left: 'Left open', ended: 'Ended', upcoming: 'Upcoming', open: 'Not ended' });

/**
 * By the session's own row (Prompt 72: several can be live; lib/schema/live-rule.js is the rule).
 * @param {{ id: string, status?: string, isLive?: boolean, liveUntil?: string | null }} session @param {number} [now]
 * @returns {'live' | 'left' | 'ended' | 'upcoming' | 'open'}
 */
export function stageOf(session, now = Date.now()) {
  if (isLiveNow(session, now)) return 'live';
  if (isHeldLive(session)) return 'left';
  if (session.status === 'completed') return 'ended';
  if (session.status === 'in-progress') return 'open';
  return 'upcoming';
}

/** @typedef {{ id: string, clientId: string, clientName: string, date: string, when: string, title: string, stage: 'live' | 'left' | 'ended' | 'upcoming' | 'open', stageWord: string, status: string }} Row */

const sortKey = (/** @type {{ date?: string, startTime?: string, id: string }} */ session) => `${String(session.date ?? '').slice(0, 10)} ${session.startTime ?? ''} ${session.id}`;

/**
 * Every session as a row, newest first.
 * @param {any[]} sessions @param {{ id: string, name?: string }[]} clients @param {number} [now]
 * @returns {Row[]}
 */
export function sessionRows(sessions, clients, now = Date.now()) {
  const names = new Map(clients.map((client) => [client.id, client.name || client.id]));
  return [...sessions].sort((a, b) => sortKey(b).localeCompare(sortKey(a))).map((session) => {
    const stage = stageOf(session, now);
    const date = String(session.date ?? '').slice(0, 10);
    return {
      id: session.id, clientId: session.clientId, clientName: names.get(session.clientId) ?? String(session.clientId ?? ''), date,
      when: [dayWords(date), session.startTime].filter(Boolean).join(', '), title: sessionTitle(session), stage, stageWord: STAGES[stage],
      status: String(session.status ?? ''),
    };
  });
}

/**
 * The rows a search, a client and a stage leave, newest first or oldest first. The search looks in the client's name, the title, the id and the day.
 * @param {Row[]} rows @param {{ search?: string, clientId?: string, stage?: string, order?: 'newest' | 'oldest' }} filters
 */
export function filterRows(rows, { search = '', clientId = '', stage = '', order = 'newest' }) {
  const words = search.trim().toLowerCase();
  const kept = rows.filter((row) => (!clientId || row.clientId === clientId) && (!stage || row.stage === stage)
    && (!words || [row.clientName, row.title, row.id, row.when].join(' ').toLowerCase().includes(words)));
  return order === 'oldest' ? kept.reverse() : kept;
}

/** @typedef {{ ipads: number, answered: number, codes: number, unused: number, lastVisit: string | null }} Counts */

/**
 * The counts of the sessions `ids` from the grouped reads of their iPads, their guest codes and their answer items (an answer item's id is its iPad's
 * visit id): how many iPads, how many saved answers, how many codes and how many of them nobody scanned, and when an iPad was last there.
 * @param {string[]} ids @param {{ tracks: any[], codes: any[], answerIds: string[] }} read
 * @returns {Record<string, Counts>}
 */
export function countsFrom(ids, { tracks, codes, answerIds }) {
  const answered = new Set(answerIds);
  /** @type {Record<string, Counts>} */
  const out = Object.fromEntries(ids.map((id) => [id, { ipads: 0, answered: 0, codes: 0, unused: 0, lastVisit: null }]));
  for (const track of tracks) {
    const counts = out[track.sessionId];
    if (!counts) continue;
    counts.ipads += 1;
    if (answered.has(track.id)) counts.answered += 1;
    for (const at of [track.createdAt, track.lastResumedAt, track.restartedAt]) if (at && (!counts.lastVisit || at > counts.lastVisit)) counts.lastVisit = at;
  }
  for (const code of codes) {
    const counts = out[code.sessionId];
    if (!counts) continue;
    counts.codes += 1;
    if (!code.used) counts.unused += 1;
  }
  return out;
}

/** The quick filters, each a choice of sessions to preselect. */
export const QUICK = Object.freeze({
  'ended-empty': { label: 'Ended with no answers', needsCounts: true },
  older: { label: 'Older than...', needsCounts: false },
  'past-unstarted': { label: 'Upcoming that never started and are past', needsCounts: true },
});

/** The day before which a session is "older": `years` before today, or a day given. @param {{ years?: number, date?: string, today: string }} at */
export function cutoffOf({ years, date, today }) {
  if (date) return String(date).slice(0, 10);
  const [year, rest] = [Number(today.slice(0, 4)), today.slice(4, 10)];
  return `${year - Number(years ?? 1)}${rest}`;
}

/**
 * The sessions a quick filter picks, newest first. The live session never. `counts` holds the counts of the sessions it needs them for.
 * @param {Row[]} rows @param {Record<string, Counts>} counts
 * @param {{ kind: keyof typeof QUICK, years?: number, date?: string, today: string }} filter
 * @returns {string[]}
 */
export function quickMatch(rows, counts, { kind, years, date, today }) {
  const candidates = rows.filter((row) => row.stage !== 'live' && row.stage !== 'left');
  if (kind === 'ended-empty') return candidates.filter((row) => row.stage === 'ended' && counts[row.id]?.answered === 0).map((row) => row.id);
  if (kind === 'older') {
    const cutoff = cutoffOf({ years, date, today });
    return candidates.filter((row) => row.date && row.date < cutoff).map((row) => row.id);
  }
  return candidates.filter((row) => row.stage === 'upcoming' && row.date && row.date < today && counts[row.id]?.ipads === 0).map((row) => row.id);
}

/** The sessions a quick filter must count before it can pick (those it would look at). @param {Row[]} rows @param {keyof typeof QUICK} kind @param {string} today */
export function quickCandidates(rows, kind, today) {
  if (kind === 'ended-empty') return rows.filter((row) => row.stage === 'ended').map((row) => row.id);
  if (kind === 'past-unstarted') return rows.filter((row) => row.stage === 'upcoming' && row.date && row.date < today).map((row) => row.id);
  return [];
}
