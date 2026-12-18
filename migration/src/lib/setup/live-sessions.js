// Setup's Live sessions card (Prompt 72, Phase 5), as plain rules and its reads and writes: every session marked live as a row (live now, left
// open past its day, or ended but still marked), the health checks, the limit of live sessions (PMSAppSettings.MaxLiveSessions, 1 to 30) and the
// Overview's line. The card is read in two requests however many sessions are live: the sessions marked live with the clients' names and the
// settings item, then every live session's iPads together (and the session the old setting names, when it names one that is not marked live).
// Stop live writes one column of one session and ends nothing; End is the data layer's own End session. Whether a session is live is asked of
// lib/schema/live-rule.js only. The old setting (ActiveSessionId) is read here for the check and never written. `data` is the data service, or a
// test's stand-in (scripts/test-setup-live.js). Only the Setup page imports it.
import * as dataService from '../data/dataService.js';
import { INDEX_TOP } from '../common/paging.js';
import { sessionTitle } from '../access/people.js';
import { isHeldLive, isLiveNow } from '../schema/live-rule.js';

/** What the limit's field says under it. */
export const LIMIT_WORDS = 'The most sessions that can be live at once.';
/** What a limit out of range is answered with: the data layer's own sentence (lib/access/field-values.js). */
export const LIMIT_RULE = 'The limit of live sessions is a whole number from 1 to 30.';

const SESSION_COLUMNS = Object.freeze(['clientId', 'date', 'status', 'title', 'startTime', 'isLive', 'liveSince', 'liveUntil']);
/** How many sessions one read of their iPads names. */
const GROUP = 15;

const plural = (/** @type {number} */ count, /** @type {string} */ one) => `${count} ${one}${count === 1 ? '' : 's'}`;

/** "18 Dec 2026, 09:05", or '' for no readable time (`timeZone` only for the tests: the page uses the browser's). */
function whenWords(/** @type {string | null | undefined} */ iso, /** @type {string | undefined} */ timeZone) {
  const when = iso ? new Date(iso) : null;
  if (!when || Number.isNaN(when.getTime())) return '';
  return `${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone })}, ${when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone })}`;
}

/** The limit a person typed: a whole number from 1 to 30, or the rule. @param {unknown} text @returns {{ value: number | null, problem: string }} */
export function limitOf(text) {
  const typed = String(text ?? '').trim();
  const value = /^\d+$/.test(typed) ? Number(typed) : NaN;
  return value >= 1 && value <= 30 ? { value, problem: '' } : { value: null, problem: LIMIT_RULE };
}

/** @typedef {{ id: string, clientId: string, clientName: string, title: string, name: string, state: 'Live' | 'Left open' | 'Ended, still marked live', kind: 'live' | 'left-open' | 'ended-live', since: string, until: string, participants: string, mayEnd: boolean }} LiveRow */

/**
 * Every session marked live as a row: the ones live now first (the latest to go live first), then those left open, then ended ones still marked.
 * @param {{ sessions: any[], clients: { id: string, name?: string }[], counts?: Record<string, number>, now: number, timeZone?: string }} read
 * @returns {LiveRow[]}
 */
export function liveRows({ sessions, clients, counts = {}, now, timeZone }) {
  const names = new Map(clients.map((client) => [client.id, client.name || client.id]));
  const order = { live: 0, 'left-open': 1, 'ended-live': 2 };
  return sessions.filter((session) => session.isLive === true).map((session) => {
    const kind = isLiveNow(session, now) ? /** @type {const} */ ('live') : isHeldLive(session) ? /** @type {const} */ ('left-open') : /** @type {const} */ ('ended-live');
    const clientName = String(names.get(session.clientId) ?? session.clientId ?? '');
    const title = sessionTitle(session) || String(session.date ?? '').slice(0, 10) || session.id;
    return {
      id: session.id, clientId: session.clientId, clientName, title, name: `${clientName}, ${title}`, kind,
      state: /** @type {LiveRow['state']} */ ({ live: 'Live', 'left-open': 'Left open', 'ended-live': 'Ended, still marked live' }[kind]),
      since: whenWords(session.liveSince, timeZone), until: whenWords(session.liveUntil, timeZone), sinceAt: String(session.liveSince ?? ''),
      participants: counts[session.id] === undefined ? '' : plural(counts[session.id], 'participant'), mayEnd: kind !== 'ended-live',
    };
  }).sort((a, b) => order[a.kind] - order[b.kind] || b.sinceAt.localeCompare(a.sinceAt)).map(({ sinceAt: _sinceAt, ...row }) => row);
}

/**
 * What is wrong with the sessions marked live, each in a sentence: one left open past its day, one that has ended but is still marked, and the
 * setting older versions used (`pointer`: the session it names, read) naming a session that is not marked live, has not ended and is of today
 * or a later day (the one Apply would have brought over).
 * @param {{ sessions: any[], clients: { id: string, name?: string }[], pointer?: any, now: number, today: string, timeZone?: string }} read
 * @returns {{ kind: 'left-open' | 'ended-live' | 'pointer', id: string, words: string }[]}
 */
export function liveChecks({ sessions, clients, pointer = null, now, today, timeZone }) {
  const checks = [];
  for (const row of liveRows({ sessions, clients, now, timeZone })) {
    if (row.kind === 'left-open') checks.push({ kind: row.kind, id: row.id, words: `Left open: ${row.name} was live until ${row.until} and takes no guests now. End it, or stop it.` });
    if (row.kind === 'ended-live') checks.push({ kind: row.kind, id: row.id, words: `${row.name} has ended but is still marked live. Stop it.` });
  }
  if (pointer && pointer.isLive !== true && isHeldLive({ ...pointer, isLive: true }) && String(pointer.date ?? '').slice(0, 10) >= today) {
    const [named] = liveRows({ sessions: [{ ...pointer, isLive: true }], clients, now });
    checks.push({ kind: /** @type {const} */ ('pointer'), id: pointer.id, words: `The setting older versions used names ${named.name} as live, but that session is not live. If guests should be in it, go live with it from Today.` });
  }
  return checks;
}

/** The Overview's Live sessions line. @param {LiveRow[] | null} rows null: not read */
export function liveLine(rows) {
  if (!rows) return 'Not read yet. Press Refresh.';
  const of = (/** @type {LiveRow['kind']} */ kind) => rows.filter((row) => row.kind === kind);
  const [live, left, ended] = [of('live'), of('left-open'), of('ended-live')];
  if (!rows.length) return 'None';
  if (live.length === 1 && rows.length === 1) return `${live[0].name}${live[0].since ? `, live since ${live[0].since}` : ''}`;
  const names = (/** @type {LiveRow[]} */ list) => list.map((row) => row.name).join('; ');
  return [
    live.length ? `${plural(live.length, 'session')} live: ${names(live)}` : 'None live',
    left.length ? `${left.length} left open: ${names(left)}` : '',
    ended.length ? `${ended.length} ended but still marked live: ${names(ended)}` : '',
  ].filter(Boolean).join('. ');
}

/** What Stop live will do, said before it does it. @param {{ clientName: string, title: string }} row */
export const stopWords = (row) => `${row.clientName}, ${row.title} stops taking guests. Nothing is ended or deleted: its answers and guest codes stay, and a Producer can go live with it again from Today.`;

const localDay = (/** @type {number} */ now) => { const at = new Date(now); return new Date(now - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };

/**
 * The card, read: the rows, the checks, the limit and the settings item. Two requests (one when nothing is marked live and the old setting
 * names nothing): never one for each live session.
 * @param {{ data?: any, now?: number }} [options]
 */
export async function readLive({ data = dataService, now = data.serverNow?.() ?? Date.now() } = {}) {
  const [sessions, clients, settingsRows] = await data.readLists([
    { list: 'sessions', where: { isLive: true }, columns: SESSION_COLUMNS, top: INDEX_TOP },
    { list: 'clients', columns: ['name'] },
    { list: 'appsettings' },
  ]);
  const settings = settingsRows.find((/** @type {{ id: string }} */ item) => item.id === 'default') ?? null;
  const ids = sessions.map((/** @type {{ id: string }} */ session) => session.id);
  const pointerId = String(settings?.activeSessionId ?? '');
  const asked = pointerId && !ids.includes(pointerId) ? [{ list: 'sessions', where: { id: pointerId }, columns: SESSION_COLUMNS }] : [];
  const groups = [];
  for (let at = 0; at < ids.length; at += GROUP) groups.push({ list: 'tracks', where: { sessionId: ids.slice(at, at + GROUP) }, columns: ['sessionId'], top: INDEX_TOP });
  const more = asked.length + groups.length ? await data.readLists([...asked, ...groups]) : [];
  const pointer = asked.length ? more[0][0] ?? null : null;
  /** @type {Record<string, number>} */
  const counts = Object.fromEntries(ids.map((/** @type {string} */ id) => [id, 0]));
  for (const track of more.slice(asked.length).flat()) if (track.sessionId in counts) counts[track.sessionId] += 1;
  return {
    rows: liveRows({ sessions, clients, counts, now }), checks: liveChecks({ sessions, clients, pointer, now, today: localDay(now) }),
    limit: /** @type {number} */ (data.liveLimit(settings)), settings,
  };
}

/** End: the data layer's own End session (that session ends and comes off live; only its own unused codes expire). */
export const endLiveSession = (/** @type {string} */ sessionId, { data = dataService } = {}) => data.endSession(sessionId);

/** The limit, saved: one column of the settings item. A number out of range is refused here, before anything is sent. */
export async function saveLimit(/** @type {unknown} */ typed, { data = dataService } = {}) {
  const { value, problem } = limitOf(typed);
  if (value === null) throw new Error(problem);
  await data.updateAppSettings({ maxLiveSessions: value });
  return value;
}
