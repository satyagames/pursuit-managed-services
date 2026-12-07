// What the client's page decides about its sessions (Prompt 21, Phase 3; wireframe board 5): the period of a date from the fiscal-year start month,
// a planned session's id, the New session form's rules and what it plans, the day's sessions in order ("1 of 2 today"), the words Upcoming, Live,
// In progress and Ended for the existing Status values, and the one-live-session limit in plain words. Plain JS with JSDoc and no DOM (scripts/test-sessions-plan.js);
// the Clients workspace and Today import it. Reads nothing and writes nothing: the data layer's planSession() and startSession() do.
//
// A session's id is opaque everywhere: it is built here, once, and nothing reads a date or a time out of it.

import { effectiveSlug } from './admin-clients.js';
import { sessionLabel, sessionTitle } from '../access/people.js';
import { sessionStatus, statusWords } from './today-sessions.js';

/** The fiscal-year start month when the setting is empty: June (ASSUMED until the manager confirms it; PMSAppSettings.FiscalYearStartMonth). */
export const DEFAULT_FISCAL_START = 6;

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const text = (value) => (typeof value === 'string' ? value.trim() : '');
/** A real calendar date written YYYY-MM-DD. */
const isDay = (value) => DAY_PATTERN.test(value ?? '') && new Date(`${value}T00:00:00Z`).toISOString?.().slice(0, 10) === value;
const safeDay = (value) => { try { return isDay(value); } catch { return false; } };
/** The fiscal-year start month a setting gives: 1 to 12, else June. @param {unknown} month */
const startOf = (month) => (Number.isInteger(Number(month)) && Number(month) >= 1 && Number(month) <= 12 ? Number(month) : DEFAULT_FISCAL_START);

/**
 * The fiscal period of a day, like FY27-Q2: the year is the one the fiscal year ends in (a year that starts in January is the calendar year), and a
 * quarter is three months from the start month. '' for no date. ASSUMED: the firm names a fiscal year by the year it ends in (FY27 is June 2026 to
 * May 2027 with June as the start).
 * @param {string} date YYYY-MM-DD @param {unknown} [startMonth] PMSAppSettings.FiscalYearStartMonth
 */
export function periodOf(date, startMonth = DEFAULT_FISCAL_START) {
  if (!safeDay(String(date ?? '').slice(0, 10))) return '';
  const start = startOf(startMonth);
  const [year, month] = String(date).slice(0, 10).split('-').map(Number);
  const fiscalYear = start === 1 ? year : month >= start ? year + 1 : year;
  const quarter = Math.floor(((month - start + 12) % 12) / 3) + 1;
  return `FY${String(fiscalYear % 100).padStart(2, '0')}-Q${quarter}`;
}

/** A session's period as the screens show it: the one stored when it was planned, else its date's (a session made before version 6). */
export const periodLabel = (session, startMonth = DEFAULT_FISCAL_START) => text(session?.period) || periodOf(session?.date ?? '', startMonth);

/**
 * A planned session's id: the client's slug (or the name its session ids use), the date and the start time, `<slug>-<yyyy-mm-dd>-<hhmm>`. When
 * SharePoint refuses it as taken, the data layer tries -2, then -3 (planSession).
 * @param {{ slugify: (text: string) => string }} api @param {any} client @param {string} date @param {string} startTime HH:mm
 */
export const plannedSessionId = (api, client, date, startTime) => `${effectiveSlug(api, client)}-${date}-${String(startTime).replace(':', '')}`;

/** A client's sessions on one day, by start time (a session with none first), then id. @param {any[]} sessions @param {string} clientId @param {string} date */
export const daySessionsOf = (sessions, clientId, date) => sessions.filter((session) => session.clientId === clientId && session.date === date)
  .sort((a, b) => String(a.startTime ?? '').localeCompare(String(b.startTime ?? '')) || String(a.id).localeCompare(String(b.id)));

/**
 * The session a day's choice lands on: the one asked for when it is that client's on that day, else the first of the day that has not ended, else the
 * day's first; null when the client has none that day.
 * @param {any[]} sessions @param {string} clientId @param {string} date @param {string | null} [wanted]
 */
export function daySessionPick(sessions, clientId, date, wanted = null) {
  const day = daySessionsOf(sessions, clientId, date);
  return day.find((session) => session.id === wanted) ?? day.find((session) => session.status !== 'completed') ?? day[0] ?? null;
}

/** "1 of 2 today": a session's place in its client's day by start time; '' when it is the only one. @param {any} session @param {any[]} sessions */
export function sequenceWords(session, sessions) {
  const day = daySessionsOf(sessions, session.clientId, session.date);
  return day.length > 1 ? `${day.findIndex((entry) => entry.id === session.id) + 1} of ${day.length} today` : '';
}

/**
 * Upcoming, Live, In progress or Ended (Prompt 47: the words of Today's pills, lib/admin/today-sessions.js), labels only for the existing Status
 * values. Live is the session PMSAppSettings names (one at a time).
 * @param {{ id: string, status?: string }} session @param {{ activeSessionId?: string | null } | null} settings
 * @returns {string}
 */
export const stageOf = (session, settings) => {
  const kind = sessionStatus(session, settings?.activeSessionId);
  return kind === 'live' ? 'Live' : statusWords(kind);
};

/** The known limit of this release, as the screens say it. */
export const ONE_LIVE_LIMIT = 'One session can be live at a time: starting a session takes the place of the live one for participants, and ends nothing.';

/**
 * What Today says before going live with `target` while another session is live; '' when nothing else is live or `target` is it.
 * @param {{ live: boolean, session?: any, client?: { name: string } | null }} status @param {{ id: string } | null} target
 */
export function oneLiveWords(status, target) {
  if (!status?.live || !target || status.session?.id === target.id) return '';
  return `One session can be live at a time. Going live with this one takes the place of ${[status.client?.name, sessionLabel(status.session)].filter(Boolean).join(', ')} for participants; that session is not ended.`;
}

/**
 * What is wrong with the New session form, by field; {} when it can be planned. A title is needed when the client has another session that day.
 * @param {{ date: string, startTime: string, title: string }} form @param {{ sessions: any[], clientId: string }} context
 * @returns {{ date?: string, startTime?: string, title?: string }}
 */
export function planProblems(form, { sessions, clientId }) {
  /** @type {{ date?: string, startTime?: string, title?: string }} */
  const problems = {};
  if (!safeDay(form.date)) problems.date = 'Choose the date.';
  if (!TIME_PATTERN.test(form.startTime ?? '')) problems.startTime = 'Choose the start time.';
  if (!problems.date && !text(form.title) && daySessionsOf(sessions, clientId, form.date).length > 0) {
    problems.title = 'Give this session a title: the client has another session that day.';
  }
  return problems;
}

/**
 * What the New session form plans, for the data layer's planSession(): the id, the client, the day, the start time, the title, its place among the
 * client's sessions that day as planned (Sequence), its period, and when it was planned.
 * @param {{ slugify: (text: string) => string }} api @param {any} client @param {{ date: string, startTime: string, title: string }} form
 * @param {{ sessions: any[], fiscalStartMonth?: unknown, now?: Date }} context
 */
export function planSessionFor(api, client, form, { sessions, fiscalStartMonth = DEFAULT_FISCAL_START, now = new Date() }) {
  return {
    id: plannedSessionId(api, client, form.date, form.startTime), clientId: client.id, date: form.date, startTime: form.startTime, title: text(form.title),
    sequence: daySessionsOf(sessions, client.id, form.date).length + 1, period: periodOf(form.date, fiscalStartMonth), plannedDate: now.toISOString(),
  };
}

// (Prompt 49: editing a session. Its id never changes: every list of the session's data points at it.)

/** Why another date and time is refused when the client already has a session then. */
export const SAME_TIME = 'The client already has a session at that date and time.';

/** The fields a stage lets a person change: a session that is running keeps its date and time. @param {string} stage stageOf() */
export const editableFields = (stage) => (stage === 'Live' || stage === 'In progress' ? ['title'] : ['date', 'startTime', 'title']);

/** Whether the form's date or time differ from the session's. @param {any} session @param {{ date: string, startTime: string }} form */
const moved = (session, form) => form.date !== (session.date ?? '') || form.startTime !== (session.startTime ?? '');

/** An ended session's new date or time is confirmed first. @param {string} stage @param {any} session @param {{ date: string, startTime: string }} form */
export const needsConfirm = (stage, session, form) => stage === 'Ended' && moved(session, form);

/**
 * What is wrong with the Edit session form: New session's rules with the session itself left out, and no other session of the client at a new date
 * and time. A date and time left as they are raise nothing (a session made before there were start times has none).
 * @param {{ date: string, startTime: string, title: string }} form @param {{ sessions: any[], session: any, clientId: string }} context
 * @returns {{ date?: string, startTime?: string, title?: string }}
 */
export function editProblems(form, { sessions, session, clientId }) {
  const others = sessions.filter((each) => each.id !== session.id);
  const problems = planProblems(form, { sessions: others, clientId });
  if (!moved(session, form)) {
    delete problems.date;
    delete problems.startTime;
  } else if (!problems.date && !problems.startTime && daySessionsOf(others, clientId, form.date).some((each) => each.startTime === form.startTime)) {
    problems.startTime = SAME_TIME;
  }
  return problems;
}

/**
 * The Sequence numbers a new date or time changes: the day left and the day joined, each numbered by start time; only those that differ.
 * @param {any[]} sessions the client's, as they were @param {{ id: string, date: string, startTime: string }} edited
 * @returns {{ id: string, sequence: number }[]}
 */
export function replanSessions(sessions, edited) {
  const before = sessions.find((each) => each.id === edited.id);
  if (!before || !moved(before, edited)) return [];
  const after = sessions.map((each) => (each.id === edited.id ? { ...each, ...edited } : each));
  return [...new Set([before.date, edited.date])].flatMap((date) => daySessionsOf(after, before.clientId, date)
    .flatMap((each, at) => (each.sequence === at + 1 ? [] : [{ id: each.id, sequence: at + 1 }])));
}

/**
 * The sentence of a move into another fiscal period; '' when the period is the same. `stored` is the period the session counts in now, when it has one.
 * @param {string} oldDate @param {string} newDate @param {unknown} [fiscalStartMonth] @param {string} [stored]
 */
export function periodChange(oldDate, newDate, fiscalStartMonth = DEFAULT_FISCAL_START, stored = '') {
  const from = text(stored) || periodOf(oldDate, fiscalStartMonth);
  const to = periodOf(newDate, fiscalStartMonth);
  return oldDate !== newDate && to && to !== from ? `Results for this session will count in ${to} instead of ${from || 'no period'}.` : '';
}

/**
 * The rows of a client's Sessions list (Prompt 47): the live one, then the upcoming ones soonest first, then the rest the latest day first; a day's
 * sessions by start time. Each: { session, when, sequence, title, period, stage }.
 * @param {any[]} sessions @param {{ clientId: string, settings: any, fiscalStartMonth?: unknown }} context
 */
export function sessionRows(sessions, { clientId, settings, fiscalStartMonth = DEFAULT_FISCAL_START }) {
  const own = sessions.filter((session) => session.clientId === clientId);
  const rank = (session) => ['Live', 'Upcoming'].indexOf(stageOf(session, settings)) + 1 || 3;
  const when = (session) => `${session.date ?? ''}T${session.startTime ?? ''}`;
  return [...own].sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? when(a).localeCompare(when(b)) : String(b.date ?? '').localeCompare(String(a.date ?? ''))
    || String(a.startTime ?? '').localeCompare(String(b.startTime ?? ''))) || String(a.id).localeCompare(String(b.id)))
    .map((session) => ({
      session, when: sessionLabel({ date: session.date, startTime: session.startTime, id: session.id }), sequence: sequenceWords(session, own),
      title: sessionTitle(session), period: periodLabel(session, fiscalStartMonth), stage: stageOf(session, settings),
    }));
}
