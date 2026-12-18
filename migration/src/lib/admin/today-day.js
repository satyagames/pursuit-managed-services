// Prompt 52, Phase 2 (the v2 design, pages 3 to 10): Today a day at a time. The navigator's days and words, a session's time ("9:30–10:00 AM"
// once schema 10 gives it an end), the day's schedule in its groups (Live now, Upcoming, Ended) with the strip's counts and Previous sessions,
// the day the page opens on, the selected session's phase, the one readiness chip (the selected row's only: the owner, 9 Dec 2026) and the
// Session settings' rule (Prompt 66: changed while upcoming or live, read only once ended or without events.run). Prompt 47's rules stay
// (lib/admin/today-sessions.js): Today chooses among sessions that exist, and `mayRun` is the page's can(access, 'events.run', target).
// Plain JS, no DOM (scripts/test-today-day.js). Reads nothing and writes nothing.
import { pointerStatus, statusWords, timeWords } from './today-sessions.js';
import { monthOf, validDay } from './field-dates.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The calendar day of a yyyy-mm-dd, at noon UTC so no time zone moves it. @param {string} iso */
const dateOf = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);

/** yyyy-mm-dd, `days` later (or earlier). @param {string} iso @param {number} days */
export function shiftDay(iso, days) {
  const date = dateOf(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** "Tue, 8 December 2026": the navigator's button. @param {string} iso */
export function navDay(iso) {
  const date = dateOf(iso);
  return `${DAYS[date.getUTCDay()].slice(0, 3)}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** "Wednesday, 9 December": the page's title on another day. @param {string} iso */
export function longDay(iso) {
  const date = dateOf(iso);
  return `${DAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** "Tuesday, 8 December 2026". @param {string} iso */
export const fullDay = (iso) => `${longDay(iso)} ${dateOf(iso).getUTCFullYear()}`;

/** 'today', 'past' or 'future'. @param {string} day @param {string} today */
export const dayKind = (day, today) => (day === today ? 'today' : day < today ? 'past' : 'future');

/** The page's title and its line (another day with no sessions: design page 9). @param {string} day @param {string} today @param {number} [total] */
export function pageLines(day, today, total = 1) {
  const kind = dayKind(day, today);
  if (kind === 'today') return { title: 'Today', line: 'View the day’s sessions and prepare each one to go live.' };
  if (total === 0) return { title: longDay(day), line: 'View the schedule for the selected date.' };
  return { title: longDay(day), line: kind === 'future' ? 'View and prepare the sessions scheduled for this date.' : 'Review sessions from this date.' };
}

/** The place's time zone in words ("India Standard Time"), for the line under the navigator; '' when the browser does not say. */
export function zoneWords(now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZoneName: 'long' }).formatToParts(now).find((part) => part.type === 'timeZoneName')?.value ?? '';
  } catch {
    return '';
  }
}

/** The zone's short name ("CST", "IST") when it is letters; '' for a GMT offset. @param {Date} [now] @param {string} [timeZone] */
export function zoneShort(now = new Date(), timeZone = undefined) {
  try {
    const short = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short', timeZone }).formatToParts(now).find((part) => part.type === 'timeZoneName')?.value ?? '';
    return /^[A-Z]{2,5}$/.test(short) ? short : '';
  } catch {
    return '';
  }
}

const half = (words) => /^(\S+) ([AP]M)$/.exec(words);

/**
 * "9:30–10:00 AM", "11:30 AM–1:00 PM" with an end (schema 10's EndTime), else "9:30 AM"; '' without a start.
 * @param {{ startTime?: string, endTime?: string }} session
 */
export function timeRange(session) {
  const start = timeWords(session?.startTime);
  const end = timeWords(session?.endTime);
  if (!start || !end) return start;
  const [a, b] = [half(start), half(end)];
  return a && b && a[2] === b[2] ? `${a[1]}–${end}` : `${start}–${end}`;
}

/** "to 10:00 AM" under a row's start, or ''. @param {{ endTime?: string }} session */
export const toLine = (session) => (timeWords(session?.endTime) ? `to ${timeWords(session.endTime)}` : '');

/** The schedule's group of each stage (sessionStatus()). */
const GROUP = { live: 'live', upcoming: 'upcoming', 'in-progress': 'upcoming', ended: 'ended', 'not-held': 'ended', 'left-open': 'ended' };

/**
 * A schedule row's chip: its look and the rule's word (statusWords; Live without its count). Not held has the ended look (Prompt 68); Left open the
 * warning look, as it waits for someone to end it; In progress the upcoming look. The word carries the meaning, never the colour alone.
 * @param {string} stage sessionStatus()
 */
export const stageChip = (stage) => ({ kind: { 'not-held': 'ended', 'left-open': 'warning', 'in-progress': 'upcoming' }[stage] ?? stage, word: stage === 'live' ? 'Live' : statusWords(stage) });

/** The selected session's chip, by its phase (selectedPhase); null for 'prepare' (its readiness and Go live instead) or none. @param {string} phase */
export const phaseChip = (phase) => (phase && phase !== 'prepare' ? stageChip({ future: 'upcoming', missed: 'not-held' }[phase] ?? phase) : null);

const byTime = (a, b) => `${a.startTime || '99:99'}|${String(a.sequence ?? 0).padStart(4, '0')}|${a.id}`
  .localeCompare(`${b.startTime || '99:99'}|${String(b.sequence ?? 0).padStart(4, '0')}|${b.id}`);

/**
 * The day's sessions the person may run, by time, in groups. Today: Live now and Upcoming, the ended ones in `previous` (the Previous sessions
 * card). Another day: Upcoming or Ended in the schedule itself, nothing in `previous`. `counts` is the strip's (for the client shown). An
 * archived client's sessions are left out unless one is live (Prompt 47: an archived client is not chosen on Today).
 * @param {{ sessions: any[], nameOf: (id: string) => string, day: string, today: string, liveId: string | null, clientId: string,
 *   mayRun: (target: object) => boolean, archived?: (clientId: string) => boolean }} input
 */
export function daySchedule({ sessions, nameOf, day, today, liveId, clientId, mayRun, archived = () => false }) {
  const shown = onSchedule({ clientId, liveId, mayRun, archived });
  const items = sessions
    .filter((session) => session.date === day && shown(session))
    .sort(byTime)
    .map((session) => ({ session, clientName: nameOf(session.clientId), stage: pointerStatus(session, liveId, today) }));
  // (Prompt 68: a Not held session, planned on an earlier day and never run, is in the Ended group with its own pill; it is never upcoming. Prompt
  // 71: the stage is the rule's word and nothing else; Left open sits in the Ended group too, and In progress, today's, with Upcoming.)
  const of = (group) => items.filter((item) => GROUP[item.stage] === group);
  const counts = { total: items.length, live: of('live').length, upcoming: of('upcoming').length, ended: of('ended').length };
  const groups = [
    { id: 'live', label: 'Live now', items: of('live') },
    { id: 'upcoming', label: 'Upcoming', items: of('upcoming') },
    ...(day === today ? [] : [{ id: 'ended', label: 'Ended', items: of('ended') }]),
  ].filter((group) => group.items.length > 0);
  return { groups, previous: day === today ? of('ended') : [], counts };
}

/**
 * Whether the Day schedule shows a session (on its day): the client filter's, the person may run it (Prompt 47's `mayRun`), and an archived
 * client's only while it is live. The calendar's counts use the same rule, so the two never disagree.
 * @param {{ clientId?: string, liveId?: string | null, mayRun: (target: object) => boolean, archived?: (clientId: string) => boolean }} scope
 */
const onSchedule = ({ clientId = '', liveId = null, mayRun, archived = () => false }) => (session) => (!clientId || session.clientId === clientId)
  && (!archived(session.clientId) || session.id === liveId)
  && mayRun({ clientId: session.clientId, sessionId: session.id, date: session.date });

/**
 * Prompt 63, Part C: how many sessions each day holds, as the Day schedule would list them (`onSchedule`), for the date picker's badges. Keyed
 * by the session's own yyyy-mm-dd (a day is a day: no time zone moves it); a day with none is absent, never 0; with `month` (yyyy-mm) only that
 * month's days. A date that is not a real day is not counted.
 * @param {{ date?: string, clientId: string, id: string }[]} sessions
 * @param {{ month?: string, clientId?: string, liveId?: string | null, mayRun: (target: object) => boolean, archived?: (clientId: string) => boolean }} scope
 * @returns {Record<string, number>}
 */
export function countSessionsByDate(sessions, scope) {
  const shown = onSchedule(scope);
  /** @type {Record<string, number>} */
  const counts = {};
  for (const session of sessions) {
    const day = session.date ?? '';
    if (!validDay(day) || (scope.month && monthOf(day) !== scope.month) || !shown(session)) continue;
    counts[day] = (counts[day] ?? 0) + 1;
  }
  return counts;
}

/** A day's count in the date picker, in words: "1 session", "3 sessions". @param {number} count */
export const sessionsWords = (count) => `${count} ${count === 1 ? 'session' : 'sessions'}`;

/** The schedule card's line. @param {string} kind dayKind() @param {{ total: number, upcoming: number, ended: number }} counts */
export function scheduleLine(kind, counts) {
  if (counts.total === 0) return 'No sessions on this date.';
  if (kind === 'future' || (counts.upcoming === counts.total && kind !== 'past')) return kind === 'today' ? 'Live and upcoming sessions' : 'All sessions on this date are upcoming.';
  if (counts.ended === counts.total) return 'All sessions on this date have ended.';
  return 'Live and upcoming sessions';
}

/** The session a day opens on: its live one, else its first upcoming, else its first; null for an empty day. */
export function firstOfDay(schedule) {
  const all = [...schedule.groups.flatMap((group) => group.items), ...schedule.previous];
  return (all.find((item) => item.stage === 'live') ?? all.find((item) => GROUP[item.stage] === 'upcoming') ?? all[0])?.session ?? null;
}

/**
 * The day the page opens on and what is selected there: always today (Prompt 55, the owner on 10 Dec 2026; the navigator goes to other days).
 * Prompt 47's pick (live, else the next upcoming, else the remembered one) is kept when it is today's; else today's own first session is
 * selected; when today has none nothing is selected (the remembered pick stays in storage), the empty day any date can show.
 * @param {{ sessions: any[], nameOf: (id: string) => string, today: string, liveId: string | null, mayRun: (target: object) => boolean,
 *   pick: { clientId: string, sessionId: string } }} input
 */
export function openingPick({ sessions, nameOf, today, liveId, mayRun, pick }) {
  const picked = sessions.find((session) => session.id === pick.sessionId);
  if (picked?.date === today) return { day: today, pick };
  const first = firstOfDay(daySchedule({ sessions, nameOf, day: today, today, liveId, clientId: '', mayRun }));
  if (first) return { day: today, pick: { clientId: first.clientId, sessionId: first.id } };
  return { day: today, pick: { clientId: '', sessionId: '' } };
}

/**
 * Where a load lands (Prompt 55). A re-check with nothing held, while the person is on another day, keeps that day (its first session, if one
 * has appeared, else nothing; a held session is kept by keptPick before this is asked). An address that names a session or a client opens on
 * that session's day. Else openingPick: today.
 * @param {{ sessions: any[], nameOf: (id: string) => string, today: string, liveId: string | null, mayRun: (target: object) => boolean,
 *   shown: string, keep: boolean, linked: boolean, pick: { clientId: string, sessionId: string } }} input
 */
export function landing({ sessions, nameOf, today, liveId, mayRun, shown, keep, linked, pick }) {
  if (keep && shown !== today) {
    const first = firstOfDay(daySchedule({ sessions, nameOf, day: shown, today, liveId, clientId: '', mayRun }));
    return { day: shown, pick: first ? { clientId: first.clientId, sessionId: first.id } : { clientId: '', sessionId: '' } };
  }
  const asked = linked ? sessions.find((session) => session.id === pick.sessionId) : undefined;
  if (asked) return { day: asked.date || today, pick };
  return openingPick({ sessions, nameOf, today, liveId, mayRun, pick });
}

/**
 * The selected session's phase: 'live'; 'prepare' (today's, not live: readiness and Go live, which also continues one in progress); 'future' (a
 * later day: its scheduled start); 'ended'; 'left-open' (Prompt 71: started on an earlier day, never ended: End session); 'missed' (Prompt 68's
 * Not held: an earlier day, never run); '' for none. The rule is sessionStatus()'s, given today.
 * @param {{ session: any, liveId: string | null, today: string }} input
 */
export function selectedPhase({ session, liveId, today }) {
  const status = pointerStatus(session, liveId, today);
  if (!status || status === 'live' || status === 'ended' || status === 'left-open') return status;
  if (status === 'not-held') return 'missed';
  return session.date && session.date > today ? 'future' : 'prepare';
}

/** The selected row's chip from its checks, or null while they run. @param {{ inputsBusy: boolean, blockers: number, warnings: number }} counts */
export function readinessChip({ inputsBusy, blockers, warnings }) {
  if (inputsBusy) return null;
  if (blockers > 0) return { kind: 'blocked', word: 'Blocked' };
  if (warnings > 0) return { kind: 'warning', word: 'Warning' };
  return { kind: 'ready', word: 'Ready' };
}

// (Prompt 66, the owner, 16 Dec 2026: no lock while live. The live line's times are the participant page's checks, lib/common/poll-schedule.js:
// every 20 s while waiting and every 60 s on a question, each up to 20% longer at random. Animations reach an open page when it next loads.)
const SAVES = 'Changes save automatically.';
const USED = 'Settings used for this session.';
const SETTINGS_LINES = {
  prepare: [SAVES, 'Review the settings for this upcoming session.'],
  future: [SAVES, 'Review the settings for this upcoming session.'],
  live: ['Changes save automatically and reach guests within about 25 seconds, or about 75 seconds for someone on a question. Animations change when a page next loads.', 'Review the settings for this live session.'],
  ended: [USED, USED],
  missed: [USED, USED],
  'left-open': [USED, USED],
};

/**
 * Whether Session settings can be changed, and the card's line: while the session is upcoming or live, by a person who may run it (events.run);
 * never once it has ended, was left open or was not held. @param {string} phase selectedPhase() @param {boolean} mayChange
 */
export function settingsState(phase, mayChange) {
  const editable = mayChange && phase in SETTINGS_LINES && SETTINGS_LINES[phase][0] !== USED;
  return { editable, line: SETTINGS_LINES[phase]?.[mayChange ? 0 : 1] ?? '' };
}

const ISSUES = (count) => (count === 1 ? 'the blocking issue' : count === 2 ? 'both blocking issues' : `the ${count} blocking issues`);

/**
 * The readiness head of today's session before it goes live (design pages 4 and 5): its title, its line and its tone.
 * @param {{ inputsBusy: boolean, blockers: number, warnings: number }} counts
 */
export function readyWords({ inputsBusy, blockers, warnings }) {
  if (inputsBusy) return { title: 'Checking…', detail: 'Reading what the session needs.', tone: 'busy' };
  if (blockers > 0) return { title: 'Launch blocked', detail: `Resolve ${ISSUES(blockers)}, then check again to enable Go live.`, tone: 'blocker' };
  if (warnings > 0) {
    return {
      title: warnings === 1 ? 'Ready with a warning' : `Ready with ${warnings} warnings`,
      detail: `No blockers. You can go live without resolving the warning${warnings === 1 ? '' : 's'}.`,
      tone: 'warning',
    };
  }
  return { title: 'Ready to go live', detail: 'Every check passed.', tone: 'pass' };
}

/** "5 of 6 passed". @param {number} passed @param {number} total */
export const passedWords = (passed, total) => `${passed} of ${total} passed`;

const zoned = (words, zone) => (words && zone ? `${words} ${zone}` : words);

/** "Wednesday, 9 December at 9:30 AM CT" (a later day's session). @param {{ date?: string, startTime?: string }} session @param {string} zone */
export function startWords(session, zone) {
  const start = timeWords(session?.startTime);
  return start ? `${longDay(String(session.date))} at ${zoned(start, zone)}` : longDay(String(session?.date));
}

/** "Scheduled for Monday, 7 December, 9:30–10:00 AM CT." @param {{ date?: string, startTime?: string, endTime?: string }} session @param {string} zone */
export function scheduledWords(session, zone) {
  const range = timeRange(session);
  return `Scheduled for ${longDay(String(session?.date))}${range ? `, ${zoned(range, zone)}` : ''}.`;
}

/**
 * (Prompt 71) A Left open session's line: "Scheduled for Wednesday, 16 December, 4:00 PM CT. 3 guests joined. No one ended it." Only what the page
 * holds: the guests who joined when it knows them (`joined`), else the line without them.
 * @param {{ date?: string, startTime?: string, endTime?: string }} session @param {string} zone @param {number | null} [joined]
 */
export const leftOpenWords = (session, zone, joined = null) => [scheduledWords(session, zone), joined === null ? '' : `${joined} guest${joined === 1 ? '' : 's'} joined.`, 'No one ended it.'].filter(Boolean).join(' ');
