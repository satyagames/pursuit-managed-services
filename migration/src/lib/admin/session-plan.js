// What the client's page decides about its sessions (Prompt 21, Phase 3; wireframe board 5): the fiscal period of a date (lib/results/fiscal-period.js's, passed on),
// a planned session's id, the New session form's rules and what it plans, the day's sessions in order ("1 of 2 today"), the words Upcoming, Live,
// In progress and Ended for the existing Status values (Prompt 68: Not held; Prompt 71: Left open), the planning limits (lib/admin/plan-limits.js) and what Go live on
// another day asks, and the one-live-session limit in plain words. Plain JS with JSDoc and no DOM (scripts/test-sessions-plan.js);
// the Clients workspace and Today import it. Reads nothing and writes nothing: the data layer's planSession() and startSession() do.
//
// A session's id is opaque everywhere: it is built here, once, and nothing reads a date or a time out of it.

import { effectiveSlug } from './admin-clients.js';
import { dayWords, sessionLabel, sessionTitle } from '../access/people.js';
import { TEAM_ROLES } from '../access/team.js';
import { timeRange } from './today-day.js';
import { pointerStatus, pointerWord } from './today-sessions.js';
import { DEFAULT_FISCAL_START, localDay, periodLabel, periodOf, safeDay, text } from '../results/fiscal-period.js';
import { limitProblems } from './plan-limits.js';

// The fiscal period moved to lib/results/fiscal-period.js (Prompt 51, Phase B), the lowest layer that needs it; it is passed on from here.
export { DEFAULT_FISCAL_START, periodOf, periodLabel } from '../results/fiscal-period.js';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** (Prompt 52, Phase 4) Why an end time is refused: the data layer's words (lib/data/planning.js), so that the form and the write say the same. */
export const END_BEFORE_START = 'The end time must be after the start time.';

/** An end time that is given but not after a valid start; '' or a missing one is fine (the end is optional). @param {{ startTime?: string, endTime?: string }} form */
const endProblem = (form) => (form.endTime && TIME_PATTERN.test(form.startTime ?? '') && !(TIME_PATTERN.test(form.endTime) && form.endTime > form.startTime) ? END_BEFORE_START : '');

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
 * Upcoming, Live, In progress, Left open or Ended (Prompt 47: the words of Today's pills; Prompt 71: the one rule, lib/admin/today-sessions.js
 * statusWord), labels only for the existing Status values. Live is the session PMSAppSettings names (one at a time). (Prompt 68) Not held: planned
 * on a day before `today` and never run. (Prompt 71) Left open: started on a day before `today` and never ended.
 * @param {{ id: string, status?: string, date?: string }} session @param {{ activeSessionId?: string | null } | null} settings @param {string} [today] the local day
 * @returns {string}
 */
export const stageOf = (session, settings, today = localDay()) => pointerWord(session, settings?.activeSessionId, today);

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
 * (Prompt 52, Phase 4) The end time is optional, and after the start when it is given. (Prompt 68) `now` is the clock, read again at save: the
 * date from today to two years ahead, on today a start from the current quarter hour (lib/admin/plan-limits.js), unless `limits` is false (an
 * ended session's correction); and no second session of the client at the same date and time (SAME_TIME, as Edit always said).
 * @param {{ date: string, startTime: string, endTime?: string, title: string }} form
 * @param {{ sessions: any[], clientId: string, now?: Date, limits?: boolean }} context
 * @returns {{ date?: string, startTime?: string, endTime?: string, title?: string }}
 */
export function planProblems(form, { sessions, clientId, now = new Date(), limits = true }) {
  /** @type {{ date?: string, startTime?: string, endTime?: string, title?: string }} */
  const problems = {};
  if (!safeDay(form.date)) problems.date = 'Choose the date.';
  if (!TIME_PATTERN.test(form.startTime ?? '')) problems.startTime = 'Choose the start time.';
  if (limits && !problems.date) Object.assign(problems, { ...limitProblems(form, now), ...problems });
  if (!problems.date && !problems.startTime && daySessionsOf(sessions, clientId, form.date).some((each) => each.startTime === form.startTime)) problems.startTime = SAME_TIME;
  if (endProblem(form)) problems.endTime = END_BEFORE_START;
  if (!problems.date && !text(form.title) && daySessionsOf(sessions, clientId, form.date).length > 0) {
    problems.title = 'Give this session a title: the client has another session that day.';
  }
  return problems;
}

/**
 * What the New session form plans, for the data layer's planSession(): the id, the client, the day, the start time, the title, its place among the
 * client's sessions that day as planned (Sequence), its period, and when it was planned.
 * (Prompt 52, Phase 4) The end time goes with it when one is given.
 * @param {{ slugify: (text: string) => string }} api @param {any} client @param {{ date: string, startTime: string, endTime?: string, title: string }} form
 * @param {{ sessions: any[], fiscalStartMonth?: unknown, now?: Date }} context
 */
export function planSessionFor(api, client, form, { sessions, fiscalStartMonth = DEFAULT_FISCAL_START, now = new Date() }) {
  return {
    id: plannedSessionId(api, client, form.date, form.startTime), clientId: client.id, date: form.date, startTime: form.startTime, ...(form.endTime ? { endTime: form.endTime } : {}), title: text(form.title),
    sequence: daySessionsOf(sessions, client.id, form.date).length + 1, period: periodOf(form.date, fiscalStartMonth), plannedDate: now.toISOString(),
  };
}

// (Prompt 49: editing a session. Its id never changes: every list of the session's data points at it.)

/** Why another date and time is refused when the client already has a session then (Prompt 68: on Add as well as on Edit). */
export const SAME_TIME = 'The client already has a session at that date and time.';
/** (Prompt 68) The data layer's words when two people add a session of one client at the same date and time at once (lib/data/planning.js). */
export const TIME_TAKEN = 'Another session was just added at that time. Choose another start time.';

/** The fields a stage lets a person change: a session that is running, or ran and was left open (Prompt 71), keeps its date and time. @param {string} stage stageOf() */
export const editableFields = (stage) => (stage === 'Live' || stage === 'In progress' || stage === 'Left open' ? ['title'] : ['date', 'startTime', 'title']);

/** Whether the form's date or time differ from the session's. @param {any} session @param {{ date: string, startTime: string }} form */
const moved = (session, form) => form.date !== (session.date ?? '') || form.startTime !== (session.startTime ?? '');

/** An ended session's new date or time is confirmed first. @param {string} stage @param {any} session @param {{ date: string, startTime: string }} form */
export const needsConfirm = (stage, session, form) => stage === 'Ended' && moved(session, form);

/**
 * What is wrong with the Edit session form: New session's rules with the session itself left out, and no other session of the client at a new date
 * and time. A date and time left as they are raise nothing (a session made before there were start times has none). (Prompt 52, Phase 4) An end
 * time is checked against the start when either changes. (Prompt 68) A new date or time keeps to the limits (plan-limits.js), but an Ended
 * session's: it is in the past by nature, and its correction is confirmed instead (needsConfirm). `stage` is stageOf()'s.
 * @param {{ date: string, startTime: string, endTime?: string, title: string }} form
 * @param {{ sessions: any[], session: any, clientId: string, now?: Date, stage?: string, limits?: boolean }} context
 * @returns {{ date?: string, startTime?: string, endTime?: string, title?: string }}
 */
export function editProblems(form, { sessions, session, clientId, now = new Date(), stage = '', limits = stage !== 'Ended' }) {
  const others = sessions.filter((each) => each.id !== session.id);
  const problems = planProblems(form, { sessions: others, clientId, now, limits });
  if (!moved(session, form)) {
    delete problems.date;
    delete problems.startTime;
  }
  if (problems.endTime && form.startTime === (session.startTime ?? '') && (form.endTime ?? '') === (session.endTime ?? '')) delete problems.endTime;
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
 * (Prompt 68) What Today asks before going live with a session planned for another day; null when it is today's (or has no date). Results, the
 * period and the day's counts go by the planned date, so the choice is said: move the date to today (as Edit session would: its period, the order
 * of both days, the clash and title rules, but no earliest time, since it starts now) or keep it. Moving needs who plans sessions
 * (clients.manage, `mayPlan`); when it cannot be done the dialog says why and offers only to keep the date. { title, lead, points, confirm, keep, move }.
 * @param {{ session: any, sessions: any[], today: string, fiscalStartMonth?: unknown, mayPlan: boolean }} input
 */
export function otherDayDialog({ session, sessions, today, fiscalStartMonth = DEFAULT_FISCAL_START, mayPlan }) {
  if (!session?.date || session.date === today) return null;
  const keep = 'Go live, keep the planned date';
  const form = { date: today, startTime: session.startTime ?? '', endTime: session.endTime ?? '', title: sessionTitle(session) };
  const problem = Object.values(editProblems(form, { sessions, session, clientId: session.clientId, limits: false }))[0] ?? '';
  const why = !mayPlan ? 'Only someone who plans sessions can change its date.' : problem ? `Its date cannot be set to today: ${problem}` : '';
  const period = why ? '' : periodChange(session.date, today, fiscalStartMonth, session.period ?? '');
  return {
    title: 'Planned for another day', lead: `This session is planned for ${dayWords(session.date)}. Go live now?`,
    points: [why || period, `Kept, its results count on ${dayWords(session.date)}.`].filter(Boolean),
    confirm: why ? keep : 'Go live and set its date to today', keep, move: !why,
  };
}

/**
 * The rows of a client's Sessions list (Prompt 47): the live one, then the upcoming ones soonest first, then the rest the latest day first; a day's
 * sessions by start time. Each: { session, when, day, time, sequence, title, period, stage } (Prompt 52, Phase 4: the day and the time range apart,
 * "29 Oct 2026" and "9:30–10:00 AM", for the two lines of the design's Date & time).
 * (Prompt 68) A session planned on an earlier day that nobody ran is Not held, and sorts with the ended ones, never above Upcoming; so does a Left
 * open one (Prompt 71), started on an earlier day and never ended.
 * @param {any[]} sessions @param {{ clientId: string, settings: any, fiscalStartMonth?: unknown, today?: string }} context
 */
export function sessionRows(sessions, { clientId, settings, fiscalStartMonth = DEFAULT_FISCAL_START, today = localDay() }) {
  const own = sessions.filter((session) => session.clientId === clientId);
  const stage = (session) => stageOf(session, settings, today);
  const rank = (session) => ['Live', 'Upcoming'].indexOf(stage(session)) + 1 || 3;
  const when = (session) => `${session.date ?? ''}T${session.startTime ?? ''}`;
  return [...own].sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? when(a).localeCompare(when(b)) : String(b.date ?? '').localeCompare(String(a.date ?? ''))
    || String(a.startTime ?? '').localeCompare(String(b.startTime ?? ''))) || String(a.id).localeCompare(String(b.id)))
    .map((session) => ({
      session, when: sessionLabel({ date: session.date, startTime: session.startTime, id: session.id }), day: dayWords(session.date), time: timeRange(session), sequence: sequenceWords(session, own),
      title: sessionTitle(session), period: periodLabel(session, fiscalStartMonth), stage: stage(session),
    }));
}

/**
 * (Prompt 52, Phase 4; design page 17) The Sessions & team page's two counts: the client's past sessions, those that ran (Prompt 71: Ended and Left
 * open; never Not held, which never ran), and the people with a team role on the client (on the whole client or on one of its sessions), each counted once.
 * @param {{ sessions: any[], settings: any, assignments: any[], clientId: string, today?: string }} input
 */
export function workspaceCounts({ sessions, settings, assignments, clientId, today = localDay() }) {
  const own = sessions.filter((session) => session.clientId === clientId);
  const ids = new Set(own.map((session) => session.id));
  const people = new Set(assignments.filter((row) => TEAM_ROLES.includes(row.role)
    && ((row.scopeType === 'client' && row.clientId === clientId) || (row.scopeType === 'session' && ids.has(row.sessionId)))).map((row) => row.userKey));
  return { past: own.filter((session) => ['Ended', 'Left open'].includes(stageOf(session, settings, today))).length, team: people.size };
}

/**
 * (Prompt 52, Phase 4; design page 17) The line across the page: which session is live (this client's with its day, another client's by its name),
 * and the one-live rule. The rule alone when nothing is live. (Prompt 71) Live is the one rule's: the session AppSettings names, found among the
 * sessions the page holds (this client's and the others Clients read) and not ended; End leaves AppSettings naming it, so an ended one is not said.
 * @param {{ settings: any, sessions: any[], client: { id: string, name: string }, clients: { id: string, name: string }[] }} input
 */
export function liveLine({ settings, sessions, client, clients }) {
  const rule = 'Only one session can be live at a time. A Producer starts sessions from Today.';
  const id = settings?.activeSessionId;
  const live = sessions.find((session) => session.id === id);
  if (!id || pointerStatus(live, id, '') !== 'live') return rule;
  if (live.clientId === client.id) return `Live: ${client.name}${live.date ? ` · ${dayWords(live.date)}` : ''}. ${rule}`;
  const other = clients.find((each) => each.id === live.clientId);
  return other ? `Live: ${other.name}. ${rule}` : rule;
}
