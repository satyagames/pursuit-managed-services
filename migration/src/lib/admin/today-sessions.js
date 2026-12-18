// Prompt 47 (design pages 1 and 2): what Today offers in its Client and Session fields. Today chooses among sessions that exist (they are planned
// in Clients, Session and team, Add session); it never makes one. The client list in three groups, Live now, Upcoming (soonest first), Other
// clients (by name), each with a chip ("Live", "Next: 12 Dec"); the client's sessions, Live first then upcoming by date and time, as "Session name
// | Date & Time" with a status (Upcoming, Live | N participants, In progress, Ended; Prompt 68: Not held; Prompt 71: Left open); the default selection; the choice kept per signed-in
// person; the addresses (#today?session=<id>, and the old ?client= and ?date=); the listbox's keys. `mayRun(target)` is the page's
// can(access, 'events.run', target) (lib/access/can.js), so a list holds only what the person may run. Plain JS, no DOM
// (scripts/test-today-sessions.js). Reads nothing and writes nothing.

import { dayWords, sessionTitle } from '../access/people.js';
import { nb } from './text-wrap.js';
import { dayEnd, isLiveNow } from '../schema/live-rule.js';
import { recall, remember } from './admin-defaults.js';

/** The empty state: the Session field's placeholder, the open list's one row, and why Go live is off. */
export const NO_SESSIONS = Object.freeze({ placeholder: 'No upcoming sessions', add: 'Add a session in Clients', why: 'Pick a session to go live.' });

const WORDS = { upcoming: 'Upcoming', 'in-progress': 'In progress', 'left-open': 'Left open', ended: 'Ended', 'not-held': 'Not held' };

/** "11:00 AM" from "11:00"; '' for no time. @param {unknown} value HH:mm */
export function timeWords(value) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(value ?? ''));
  if (!match) return '';
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** "7 Dec 2026, 11:00 AM" (the day alone without a time), with nb()'s spaces. @param {{ date?: string, startTime?: string }} session */
export const whenWords = (session) => nb([dayWords(session?.date), timeWords(session?.startTime)].filter(Boolean).join(', '));

/** The session's Title, else "<Client> session". @param {any} session @param {string} clientName */
export const sessionName = (session, clientName) => sessionTitle(session) || `${clientName} session`;

/** "Session name | Date & Time". @param {any} session @param {string} clientName */
export const sessionOptionLabel = (session, clientName) => [sessionName(session, clientName), whenWords(session)].filter(Boolean).join(' | ');

/**
 * A session's status: the one rule every screen says (Prompt 71, the owner, 17 Dec 2026; Prompt 72: by the clock and the session's own row, not
 * a pointer). In this order: 'ended' (stored Status completed; an ended session is never live and never left open); 'live' (isLiveNow: IsLive
 * and `now` before LiveUntil); 'left-open' for one left live past its LiveUntil (overnight: a person presses End session, nothing is written
 * by itself); a started one (stored in-progress) is 'left-open' once its day has passed, else 'in-progress' (it can still be continued);
 * otherwise 'not-held' on a day before `today` (Prompt 68: planned, never run), else 'upcoming'. '' for none. `now` (milliseconds, the server's
 * clock where the page has it) and `today` (the local day) have no default: a screen that leaves one out must not fall back on a wrong word
 * (scripts/test-session-status.js holds every call to its two arguments). A word only: nothing is written.
 * @param {any} session @param {{ now: number, today: string }} clock
 */
export function sessionStatus(session, { now, today }) {
  if (!session) return '';
  if (session.status === 'completed') return 'ended';
  if (isLiveNow(session, now)) return 'live';
  if (session.isLive === true) return 'left-open';
  const past = Boolean(today && session.date && session.date < today);
  if (session.status === 'in-progress') return past ? 'left-open' : 'in-progress';
  return past ? 'not-held' : 'upcoming';
}

/** The pill's words. @param {string} kind sessionStatus() @param {number} [participants] */
export const statusWords = (kind, participants = 0) => (kind === 'live' ? `Live | ${participants} participant${participants === 1 ? '' : 's'}` : WORDS[kind] ?? '');

/**
 * The word every screen but Today's pill shows (Live without its count): Today's rows, Clients, Results, Previous sessions.
 * @param {any} session @param {{ now: number, today: string }} clock
 */
export const statusWord = (session, clock) => { const kind = sessionStatus(session, clock); return kind === 'live' ? 'Live' : statusWords(kind); };

// Prompt 72, Phase 1: until each screen reads live from the session's row (Phases 4 and 5), a screen that still holds the settings item's
// pointer asks the one rule through these: the session the pointer names is given the row a live session has (IsLive, LiveUntil the end of
// the day), and nothing else is changed. Removed with the last reader of the pointer.
const pointed = (session, liveId, now) => (session && liveId && session.id === liveId ? { ...session, isLive: true, liveUntil: dayEnd(now) } : session);
/**
 * (Prompt 72, Phase 2: nothing writes the pointer any more.) The settings item as a screen that still reads the pointer holds it, read off the
 * sessions' own rows: the session that went live last among those live now, its client and when. Removed with the last reader (Phases 4 and 5).
 * @param {any} settings @param {any[]} sessions @param {number} [now]
 */
export function livePointer(settings, sessions, now = Date.now()) {
  const live = (sessions ?? []).filter((session) => isLiveNow(session, now)).sort((a, b) => String(a.liveSince ?? '').localeCompare(String(b.liveSince ?? ''))).at(-1) ?? null;
  return { ...(settings ?? { id: 'default' }), activeSessionId: live?.id ?? null, activeClientId: live?.clientId ?? null, activatedAt: live?.liveSince ?? null };
}
/** sessionStatus() for a screen that still holds the pointer. @param {any} session @param {string | null | undefined} liveId @param {string} today */
export const pointerStatus = (session, liveId, today, now = Date.now()) => sessionStatus(pointed(session, liveId, now), { now, today });
/** statusWord() for a screen that still holds the pointer. @param {any} session @param {string | null | undefined} liveId @param {string} today */
export const pointerWord = (session, liveId, today, now = Date.now()) => statusWord(pointed(session, liveId, now), { now, today });

/** Live or In progress: the Results refresh note and the wall's Live mark (never Left open, never Ended). @param {string} kind sessionStatus() */
export const isRunning = (kind) => kind === 'live' || kind === 'in-progress';

const targetOf = (session) => ({ clientId: session.clientId, sessionId: session.id, date: session.date });
const whenKey = (session) => `${session.date ?? ''}T${session.startTime || '00:00'}`;
const soonest = (a, b) => whenKey(a).localeCompare(whenKey(b)) || String(a.id).localeCompare(String(b.id));
/** Not started, not live, and not dated before today. */
const isUpcoming = (session, liveId, today) => pointerStatus(session, liveId, today) === 'upcoming';

/**
 * The sessions the person may run (of a client not archived, but the picked one), with what the lists need: live, upcoming.
 * @param {{ clients: any[], sessions: any[], liveId?: string | null, today: string, mayRun: (target: object) => boolean, keepClientId?: string }} input
 */
function runnable({ clients, sessions, liveId, today, mayRun, keepClientId = '' }) {
  const open = new Set(clients.filter((client) => client.status !== 'archived' || client.id === keepClientId).map((client) => client.id));
  const own = sessions.filter((session) => open.has(session.clientId) && mayRun(targetOf(session)));
  return {
    own,
    live: own.find((session) => liveId && session.id === liveId && session.status !== 'completed') ?? null,
    upcoming: own.filter((session) => isUpcoming(session, liveId, today)).sort(soonest),
  };
}

/**
 * The Client field's groups, those with entries only: Live now, Upcoming (soonest first), Other clients (by name). A client is offered when the
 * person may run it, or one of its sessions (a session's grant covers that session, not its client); archived clients are left out but the picked
 * one (`keepClientId`). Each entry: { id, name, chip } with chip "Live", "Next: 9 Dec" or ''.
 * @param {{ clients: any[], sessions: any[], liveId?: string | null, today: string, mayRun: (target: object) => boolean, keepClientId?: string }} input
 */
export function clientGroups({ clients, sessions, liveId = null, today, mayRun, keepClientId = '' }) {
  const { own, live, upcoming } = runnable({ clients, sessions, liveId, today, mayRun, keepClientId });
  const offered = clients.filter((client) => (client.status !== 'archived' || client.id === keepClientId)
    && (mayRun({ clientId: client.id }) || own.some((session) => session.clientId === client.id)));
  const next = (client) => upcoming.find((session) => session.clientId === client.id);
  const liveNow = offered.filter((client) => live?.clientId === client.id);
  const soon = offered.filter((client) => !liveNow.includes(client) && next(client)).sort((a, b) => soonest(next(a), next(b)));
  const other = offered.filter((client) => !liveNow.includes(client) && !soon.includes(client)).sort((a, b) => a.name.localeCompare(b.name));
  const entry = (client, chip) => ({ id: client.id, name: client.name, chip });
  return [
    { id: 'live', label: 'Live now', clients: liveNow.map((client) => entry(client, 'Live')) },
    { id: 'upcoming', label: 'Upcoming', clients: soon.map((client) => entry(client, nb(`Next: ${dayWords(next(client).date).replace(/ \d{4}$/, '')}`))) },
    { id: 'other', label: 'Other clients', clients: other.map((client) => entry(client, '')) },
  ].filter((group) => group.clients.length > 0);
}

/**
 * The Session field's options for a client: its live session, then its upcoming ones by date and time, those the person may run; the selected one
 * (chosen in Previous sessions: in progress or ended) after them when it is neither. Each: { id, label, kind, chip }.
 * @param {{ clients: any[], sessions: any[], liveId?: string | null, today: string, mayRun: (target: object) => boolean, clientId: string, participants?: number, selectedId?: string }} input
 */
export function sessionOptions({ clients, sessions, liveId = null, today, mayRun, clientId, participants = 0, selectedId = '' }) {
  const { own, live, upcoming } = runnable({ clients, sessions, liveId, today, mayRun, keepClientId: clientId });
  const name = clients.find((client) => client.id === clientId)?.name ?? '';
  const listed = [live, ...upcoming].filter((session) => session && session.clientId === clientId);
  const chosen = own.find((session) => session.id === selectedId && session.clientId === clientId);
  if (chosen && !listed.includes(chosen)) listed.push(chosen);
  return listed.map((session) => {
    const kind = pointerStatus(session, liveId, today);
    return { id: session.id, label: sessionOptionLabel(session, name), kind, chip: statusWords(kind, participants) };
  });
}

/** A client's own default session: its live one, else its soonest upcoming, else ''. @param {Parameters<typeof sessionOptions>[0]} input */
export function clientSessionDefault(input) {
  const { live, upcoming } = runnable(input);
  return (live?.clientId === input.clientId ? live : upcoming.find((session) => session.clientId === input.clientId))?.id ?? '';
}

/**
 * What Today selects as it opens: the live session (its client too); else the next upcoming session across the person's clients; else the
 * remembered choice if it still exists (its session, else its client with that client's default); else nothing. Never a session the person may not run.
 * @param {{ clients: any[], sessions: any[], liveId?: string | null, today: string, mayRun: (target: object) => boolean, remembered?: { clientId?: string, sessionId?: string } | null }} input
 * @returns {{ clientId: string, sessionId: string }}
 */
export function defaultPick(input) {
  const { own, live, upcoming } = runnable(input);
  const first = live ?? upcoming[0];
  if (first) return { clientId: first.clientId, sessionId: first.id };
  const kept = input.remembered;
  const session = own.find((entry) => entry.id === kept?.sessionId);
  if (session) return { clientId: session.clientId, sessionId: session.id };
  const offered = clientGroups(input).some((group) => group.clients.some((client) => client.id === kept?.clientId));
  return offered ? { clientId: String(kept?.clientId), sessionId: clientSessionDefault({ ...input, clientId: String(kept?.clientId) }) } : { clientId: '', sessionId: '' };
}

const memory = new Map();
const NAME = 'todayPick';

/** Keeps the person's choice in this browser (admin-defaults.js remember, under pms.prefs.), and in this page's memory where that is blocked. */
export function rememberPick(storage, key, pick) {
  memory.set(key, pick);
  remember(storage, key, NAME, pick);
}

/** The person's last choice, or null. */
export function recallPick(storage, key) {
  let saved = null;
  try { saved = recall(storage, key, NAME, null); } catch { /* blocked: memory */ }
  return saved && typeof saved === 'object' ? saved : memory.get(key) ?? null;
}

/** What #today?... asks for: { session, client, date } ('' each when absent or another address). @param {string} hash */
export function todayParams(hash) {
  const [path, query = ''] = String(hash ?? '').split('?');
  const params = new URLSearchParams(path === '#today' ? query : '');
  return { session: params.get('session') ?? '', client: params.get('client') ?? '', date: params.get('date') ?? '' };
}

/** The address of Today with a session selected; #today for none. @param {string} sessionId */
export const todayHash = (sessionId) => (sessionId ? `#today?session=${encodeURIComponent(sessionId)}` : '#today');

/**
 * The selection an address asks for, and a notice when it cannot be given. ?session=<id>: that session (only one the person may run; else the
 * default and the no-access words); the old ?client= and ?date=: that client's session that day (not ended first, by time), else the client's
 * default and a notice; ?client= alone: the client's default. No address: defaultPick().
 * @param {Parameters<typeof defaultPick>[0] & { params: { session: string, client: string, date: string } }} input
 * @returns {{ pick: { clientId: string, sessionId: string }, notice: string }}
 */
export function linkPick(input) {
  const { params } = input;
  const { own } = runnable(input);
  if (params.session) {
    const session = own.find((entry) => entry.id === params.session);
    return session ? { pick: { clientId: session.clientId, sessionId: session.id }, notice: '' }
      : { pick: defaultPick(input), notice: 'You cannot open that session here: it is not one of yours, or it no longer exists.' };
  }
  const client = clientGroups({ ...input, keepClientId: params.client }).flatMap((group) => group.clients).find((entry) => entry.id === params.client);
  if (!client) return { pick: defaultPick(input), notice: '' };
  const fallback = { clientId: client.id, sessionId: clientSessionDefault({ ...input, clientId: client.id }) };
  if (!params.date) return { pick: fallback, notice: '' };
  const day = own.filter((session) => session.clientId === client.id && session.date === params.date).sort(soonest);
  const session = day.find((entry) => entry.status !== 'completed') ?? day[0];
  return session ? { pick: { clientId: client.id, sessionId: session.id }, notice: '' }
    : { pick: fallback, notice: nb(`${client.name} has no session on ${dayWords(params.date) || params.date}.`) };
}

// (Prompt 58: the keys of a list are listbox.js's, which the Select of admin/ui/ shares; the names stay here for the Today picker.)
export { listboxMove, typeAheadIndex } from './listbox.js';
