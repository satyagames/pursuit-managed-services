// What the admin's Today screen works out for itself before it draws: the words of its status ("Live since"), of its Go live button and of
// the reason it is off, of its readiness line, the order of the other sessions, and how a changed session joins the
// list. Plain JS with JSDoc and no DOM or Svelte (scripts/test-today-view.js). Phase 17 moved these out of AdminToday.svelte unchanged; the
// rules of readiness and going live stay in admin-today.js. Reads nothing and writes nothing.

import { STAFF_MODE_WARNING, isStaffMode, localDate } from './admin-today.js';
import { errorText } from './session-notice.js';
import { NO_SESSIONS, pointerStatus, pointerWord } from './today-sessions.js';

/**
 * "Live since": the time on today's date, the date and time on another, "not recorded" when there is none or it cannot be read.
 * @param {string | null} iso @param {string} today the screen's date (localDate())
 */
export function sinceText(iso, today) {
  if (!iso) return 'not recorded';
  const moment = new Date(iso);
  if (Number.isNaN(moment.getTime())) return 'not recorded';
  return localDate(moment) === today
    ? moment.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : moment.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/**
 * Prompt 46: Today's description under its title, one sentence per line as the design draws it (PageHead's and Lines' `lines`).
 * @param {boolean} live
 */
export const todayLines = (live) => (live
  ? ['The session is running.', 'Changes apply to everyone straight away.']
  : ['Nothing is live yet.', 'Pick the client and session, check it is ready, then go live.']);

/** How many of the readiness rows are blockers and how many warnings. @param {{ level: string }[]} rows */
export const levelCounts = (rows) => ({
  blockers: rows.filter((row) => row.level === 'blocker').length,
  warnings: rows.filter((row) => row.level === 'warning').length,
});

/** The line under Readiness. @param {{ inputsBusy: boolean, blockers: number, warnings: number }} state */
export function readinessSummary({ inputsBusy, blockers, warnings }) {
  if (inputsBusy) return 'Checking...';
  // (Prompt 38: a blocker is said as what the leader does about it, "2 things to fix".)
  if (blockers > 0) return `${blockers} ${blockers === 1 ? 'thing' : 'things'} to fix${warnings ? `, ${warnings} warning${warnings === 1 ? '' : 's'}` : ''}`;
  if (warnings > 0) return `Ready to go live, with ${warnings} warning${warnings === 1 ? '' : 's'}`;
  return 'Ready to go live';
}

const things = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/**
 * The readiness card's title and the line under it (Prompt 45, design pages 1 and 2: "Ready to go live", "4 checks passed. 1 setting needs your
 * decision."). A warning is said as a thing that needs a decision (not every warning is a setting); what to fix leads when there is any.
 * @param {{ inputsBusy: boolean, blockers: number, warnings: number, passed: number }} state
 * @returns {{ title: string, detail: string, tone: 'busy' | 'blocker' | 'warning' | 'pass' }}
 */
export function readinessHead({ inputsBusy, blockers, warnings, passed }) {
  if (inputsBusy) return { title: 'Checking...', detail: 'Reading what the session needs.', tone: 'busy' };
  const decide = warnings ? `${things(warnings, 'thing needs', 'things need')} your decision.` : '';
  const ok = passed ? `${things(passed, 'check', 'checks')} passed.` : '';
  if (blockers) return { title: 'Not ready to go live', detail: [`${things(blockers, 'thing', 'things')} to fix.`, decide || ok].filter(Boolean).join(' '), tone: 'blocker' };
  return { title: 'Ready to go live', detail: [ok, decide].filter(Boolean).join(' '), tone: warnings ? 'warning' : 'pass' };
}

/**
 * A row of Previous sessions (Prompt 45): the session's state in a word and its button, both from the one rule (Prompt 71, lib/admin/today-sessions.js
 * statusWord): Ended, Reopen; Left open, End session; In progress, Continue; Not held or Upcoming, Make live; Live, none.
 * @param {{ id?: string, status?: string, date?: string }} session @param {string | null | undefined} liveId @param {string} today
 */
export function sessionRowWords(session, liveId, today) {
  const kind = pointerStatus(session, liveId, today);
  return { state: pointerWord(session, liveId, today), action: { ended: 'Reopen', 'left-open': 'End session', 'in-progress': 'Continue', live: '' }[kind] ?? 'Make live' };
}

/**
 * Why Go live cannot be pressed, in words ('' when it can, or before the screen has loaded). `reason` is blockedReason() of the rows. `mayRun`
 * (Prompt 21, Phase 3): whether this person may start the session (events.run, the role matrix's). Prompt 47: Today picks a session that exists
 * (no date): without one, "Pick a session to go live."; the live one has no Go live, so nothing is said for it.
 * @param {{ loaded: boolean, client: { name: string } | null, session: { id: string } | null, hasClients?: boolean, inputsBusy: boolean, blockers: number, reason: string | null, alreadyLive: boolean, mayRun?: boolean }} state
 */
export const goLiveWhy = ({ loaded, client, session, hasClients = true, inputsBusy, blockers, reason, alreadyLive, mayRun = true }) => (
  !loaded || alreadyLive ? '' : !session ? (client || hasClients ? NO_SESSIONS.why : 'Add a client first.')
    : !mayRun ? 'Only a Producer or a Super admin starts a session. You can plan sessions on the client\'s page under Clients.'
    : inputsBusy ? 'Checking that everything is ready...' : blockers > 0 ? (reason ?? '') : ''
);

/** The Go live button's words. @param {{ goingLive: boolean, checking: boolean, alreadyLive: boolean }} state */
export const goLiveLabel = ({ goingLive, checking, alreadyLive }) => (goingLive ? 'Going live...' : checking ? 'Checking...' : alreadyLive ? 'Already live' : 'Go live');

/**
 * The sessions of "All sessions": every session but the live one while it is live, the newest date first, then the later id.
 * @template {{ id: string, date?: string }} S @param {S[]} sessions @param {string | null | undefined} activeSessionId @param {boolean} live @returns {S[]}
 */
export const otherSessionsOf = (sessions, activeSessionId, live) => [...sessions].filter((session) => session.id !== activeSessionId || !live)
  .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.id.localeCompare(a.id));

/**
 * The sessions with `next` in its place (its fields merged into the entry with its id), or added at the end. A new list.
 * @template {{ id: string }} S @param {S[]} list @param {S} next @returns {S[]}
 */
export const upsertSession = (list, next) => list.some((item) => item.id === next.id) ? list.map((item) => item.id === next.id ? { ...item, ...next } : item) : [...list, next];

/**
 * What a failure says on the screen: the error's own words, else `fallback`; a lost sign-in or a permission as lib/admin/session-notice.js says them.
 * @param {unknown} cause @param {string} fallback
 */
export const failureText = (cause, fallback) => errorText(cause, fallback);

/** Today's session settings as a new session starts (lib/data/today.js): staff sign-in, sequential, the confidence check off. */
export const SETTINGS_DEFAULTS = Object.freeze({ participationMode: 'staff', activityFlow: 'sequential', confidenceCheck: false });

/**
 * The staff-mode notice (STAFF_MODE_WARNING) while Staff sign in is chosen and the session has not ended, else ''.
 * @param {{ participationMode?: string, status?: string } | null} session
 */
export const staffNotice = (session) => (session && isStaffMode(session) && session.status !== 'completed' ? STAFF_MODE_WARNING : '');

/**
 * Today's three session settings as three chips, icon first then a short word (Prompt 43, which replaced Prompt 38's one line): how people are
 * identified, the activity flow, the confidence check. `group` is the panel's group the chip opens; `changed` marks a value other than
 * SETTINGS_DEFAULTS; the Identification chip carries the staff-mode notice as `warning` (its marker's words). An unset mode is staff sign-in, as the
 * data layer reads it.
 * @param {{ participationMode?: string, activityFlow?: string, confidenceCheck?: boolean | null, status?: string } | null} session
 * @returns {{ group: 'mode' | 'flow' | 'check', icon: string, text: string, changed: boolean, warning: string }[]}
 */
export function settingsChips(session) {
  if (!session) return [];
  const guests = session.participationMode === 'client-visit';
  const open = session.activityFlow === 'open';
  const check = session.confidenceCheck === true;
  return [
    { group: 'mode', icon: guests ? 'qr' : 'badge', text: guests ? 'Guests scan QR' : 'Staff sign in', changed: guests, warning: staffNotice(session) },
    { group: 'flow', icon: open ? 'grid' : 'steps', text: open ? 'Open' : 'Sequential', changed: open, warning: '' },
    { group: 'check', icon: 'gauge', text: `Confidence ${check ? 'on' : 'off'}`, changed: check !== SETTINGS_DEFAULTS.confidenceCheck, warning: '' },
  ];
}

// ---- (Prompt 51, Phase D) The rules AdminToday.svelte wrote inline, out of it unchanged; its state is lib/admin/today-state.svelte.ts. ----

/** Whether Go live may be pressed: loaded, a session chosen and checked, nothing to fix, not live yet, nothing running, and the role may run it. */
export const canGoLive = ({ loaded, target, inputsBusy, blockers, alreadyLive, busy, mayRun }) =>
  loaded && Boolean(target) && !inputsBusy && blockers === 0 && !alreadyLive && !busy && mayRun;

/**
 * A re-check's selection: the client held, and its session while it still exists, else `fallback()` (the client's default).
 * @param {{ clientId: string, sessionId: string, sessions: { id: string }[] }} held @param {() => string} fallback
 */
export const keptPick = ({ clientId, sessionId, sessions }, fallback) =>
  ({ clientId, sessionId: sessions.some((session) => session.id === sessionId) ? sessionId : fallback() });

/** @param {string} name */
export const verifiedText = (name) => `Verified: participants now see ${name}`;

/** Go live wrote, but the settings item names another client now. @param {{ list: string, now: string, name: string }} words */
export const notVerifiedText = ({ list, now, name }) =>
  `Not verified: ${list} now names ${now}, not ${name}. Another admin may have switched it. Check the status above.`;

/**
 * What a readiness row's button does: open Session settings, reopen the session chosen (only with one), or go to a tab; null for nothing.
 * @param {{ go?: { tab?: string, action?: string } }} row @param {boolean} hasTarget
 * @returns {{ action: 'settings' | 'reopen' } | { tab: string } | null}
 */
export function rowGoal(row, hasTarget) {
  if (row.go?.action === 'settings') return { action: 'settings' };
  if (row.go?.action === 'reopen' && hasTarget) return { action: 'reopen' };
  return row.go?.tab ? { tab: row.go.tab } : null;
}

/**
 * Whether the live session's setting is already as asked (nothing is written then). Unset reads as SETTINGS_DEFAULTS; the check is on only when true.
 * @param {Record<string, unknown>} session @param {'participationMode' | 'activityFlow' | 'confidenceCheck'} key @param {unknown} value
 */
export const settingUnchanged = (session, key, value) =>
  (key === 'confidenceCheck' ? session.confidenceCheck === true : session[key] ?? SETTINGS_DEFAULTS[key]) === value;

/** The wall's address (Results' Live display as the wall) while something is live, else ''. @param {string} pathname @param {{ live: boolean, session?: { id: string } | null }} status */
export const wallAddress = (pathname, status) => (status.live && status.session ? `${pathname}#live-display/${status.session.id}/wall` : '');

/** The question before guests' codes stop working (Prompt 66: also while live; records.js setSessionParticipationMode expires, never deletes). */
export const STAFF_SWITCH_CONFIRM = 'Switch to staff sign-in? Guests already in keep their visit and answers. QR codes nobody has scanned yet, printed ones too, stop working, and switching back does not bring them back: you would generate new ones. Nothing is deleted.';
/** The question before a live session changes to personal codes (Prompt 66). */
export const QR_SWITCH_CONFIRM = 'Switch to personal QR codes while the session is live? People already in keep their visit and answers. Anyone who joins from now on needs their own code from Guests & QR. Nothing is deleted.';
/** The question before End session. @param {string} owner */
export const END_SESSION_CONFIRM = (owner) => `End the ${owner} session? iPads can't join or resume afterwards, and QR codes nobody has scanned stop working.`;
/** @param {string} mode */
export const modeToast = (mode) => (mode === 'client-visit' ? 'Guests now scan a personal QR code' : 'Staff now sign in');
