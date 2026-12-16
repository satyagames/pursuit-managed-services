// Section 14 (Prompt 21, Phase 3): sessions planned ahead, several a day. planSession() writes a session an Admin planned on the client's page,
// under the id the page gives it (`<slug>-<yyyy-mm-dd>-<hhmm>`), and when SharePoint refuses that id as a duplicate tries it again with -2, then -3,
// and so on, unless the taken one is the client's at that very date and time (Prompt 68: two people adding at once, said plainly); both refuse a day
// before today or past two years ahead for a session that has not ended (the form's limits, lib/admin/plan-limits.js, as a backstop); updateSessionPlan() changes a planned session's day, time and title (Prompt 49); startSession() is the Producer's Start, the only thing that makes a planned session live. The rules (the id, the period, the order in
// the day) are lib/admin/session-plan.js's, which only the admin page imports: every page carries this part, so it holds the requests. Built on the
// generic calls of core.js and today.js's; keeps nothing. A session's id is opaque here: nothing reads a date or a time out of it.

import { createItem, currentAccessGuard, getItem, getItemWithVersion, queryItems, timeNow, updateItem, updateItemIfUnchanged } from './core.js';
import { failure, getAppSettings, unscanned, updateAppSettings } from './records.js';
import { fillNewSession } from './today.js';

/**
 * A session's end time (Prompt 52, Phase 3: optional, HH:mm like its start, which the screen's form checks as it checks the start) against the
 * start it will have: refused when it is not after it. An empty one is no end, and always allowed.
 */
function checkEnd(startTime, endTime) {
  if (endTime && endTime <= (startTime ?? '')) throw failure('end-before-start', 'The end time must be after the start time.');
}

/** (Prompt 68) How many years ahead a session may be planned: lib/admin/plan-limits.js's PLAN_AHEAD_YEARS (scripts/test-plan-limits.js holds them equal). */
const AHEAD_YEARS = 2;
const pad = (value) => String(value).padStart(2, '0');
/** The calendar day where the browser is, never the UTC one. @param {Date} date */
const dayOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * (Prompt 68) The backstop of the form's date limits (lib/admin/plan-limits.js, in its words): a session that has not ended is planned from today
 * (the local day) to two years ahead, so that a stale tab or a direct call cannot write one in the past. An ended session's date is a correction.
 */
function checkDay(date, status) {
  if (status === 'completed' || !date) return;
  const now = timeNow();
  if (date < dayOf(now)) throw failure('date-in-past', 'Choose today or a later date.');
  if (date > dayOf(new Date(now.getFullYear() + AHEAD_YEARS, now.getMonth(), now.getDate(), 12))) throw failure('date-in-past', `Choose a date within ${AHEAD_YEARS} years.`);
}

/** The tries of one id: itself, then -2 to -9 (ten sessions of one client at one time of one day is past any plan). */
const TRIES = 9;

/**
 * Writes a planned session: the fields the page worked out (id, clientId, date, startTime, title, sequence, period, plannedDate) and what every new
 * session starts with (not started, staff sign-in, one activity after another), and then gives it its own copy of the client's template
 * (Prompt 52, Phase 3, the owner's decision 3: today.js fillNewSession), which it lists last, with the confidence check when the client has one with a
 * question. The session is written first, listing nothing, so that its id is claimed; if the copy fails, it and the copies are removed again
 * (error.code 'copy-failed', error.leftovers). Resolves to the session as written, under the id that was free.
 * @param {{ id: string, clientId: string, date: string, startTime: string, endTime?: string, title?: string, sequence?: number, period?: string, plannedDate?: string }} fields
 * @param {import('./common.js').PaceOptions} [pace]
 */
export async function planSession(fields, pace = {}) {
  checkEnd(fields.startTime, fields.endTime);
  checkDay(fields.date, 'not-started');
  const record = {
    ...fields, title: fields.title ?? '', sectionIds: [], activeSectionId: null, status: 'not-started', endedAt: null,
    participationMode: 'staff', activityFlow: 'sequential', confidenceCheck: false,
  };
  for (let attempt = 1; attempt <= TRIES; attempt += 1) {
    let session;
    try {
      session = await createItem('sessions', { ...record, id: attempt === 1 ? fields.id : `${fields.id}-${attempt}` });
    } catch (error) {
      if (/** @type {{ status?: number }} */ (error)?.status !== 409) throw error;
      // (Prompt 68: the id is taken. A session moved since keeps its old id, so the next suffix is right for it; but one of this client at this
      // date and time means two people added it at once: say so, rather than make a twin. The form refuses a clash it knows of: SAME_TIME.)
      const taken = await getItem('sessions', attempt === 1 ? fields.id : `${fields.id}-${attempt}`).catch(() => null);
      if (taken && taken.clientId === fields.clientId && taken.date === fields.date && (taken.startTime ?? '') === (fields.startTime ?? '')) {
        throw failure('session-time-taken', 'Another session was just added at that time. Choose another start time.');
      }
      continue;
    }
    return fillNewSession(session, pace);
  }
  throw failure('session-id-taken', 'Every id for a session at that time is taken. Choose another start time.');
}

/**
 * (Prompt 49) Edit session: writes only the fields given that differ from the session as it is now; the id never changes. A new date or time is
 * refused once the session runs (the settings item names it, or it has been visited), whatever the page showed. An end time (Prompt 52, Phase 3) is
 * kept, cleared by an empty one, and refused when it is not after the start the session will have. Resolves to the session.
 * @param {string} sessionId
 * @param {{ date?: string, startTime?: string, endTime?: string, title?: string, sequence?: number, period?: string }} fields
 */
export async function updateSessionPlan(sessionId, { date, startTime, endTime, title, sequence, period }) {
  const read = await getItemWithVersion('sessions', sessionId);
  if (!read) throw failure('session-missing', 'That session no longer exists.');
  const session = read.item;
  const changes = Object.fromEntries(Object.entries({ date, startTime, endTime, title, sequence, period })
    .filter(([key, value]) => value !== undefined && value !== (session[key] ?? '')));
  if (!Object.keys(changes).length) return session;
  if ('endTime' in changes || 'startTime' in changes) checkEnd(changes.startTime ?? session.startTime, changes.endTime ?? session.endTime);
  if ('date' in changes || 'startTime' in changes) checkDay(changes.date ?? session.date, session.status);
  currentAccessGuard()?.record?.({ key: 'sessions', op: 'update', row: session, changes, users: [], assignments: [] });
  if (('date' in changes || 'startTime' in changes) && session.status !== 'completed'
    && (session.status === 'in-progress' || (await getAppSettings())?.activeSessionId === sessionId)) {
    throw failure('session-running', 'The session started while you were editing. Its date and time are fixed now.');
  }
  // (Only what changed is sent, with the ETag of the read: 412 if someone wrote the session in between.)
  return { ...session, ...(await updateItemIfUnchanged('sessions', sessionId, changes, read.etag)) };
}

/**
 * The Producer's Start: makes a session that exists the live one. As Go live does: the session's activities are its own, and nothing the client's
 * template gained since joins them (Prompt 52, Phase 3, the owner's decision 3); the codes nobody scanned for the session it replaces stop working, and PMSAppSettings names the session
 * and its client. One session is live at a time (PMSAppSettings.ActiveSessionId): starting one replaces the other for participants and ends nothing.
 * Resolves to { session, client, settings }.
 * @param {string} sessionId
 */
export async function startSession(sessionId) {
  const before = await getAppSettings(); // (first: on lists of another version nothing is done)
  const session = await getItem('sessions', sessionId);
  if (!session) throw failure('session-missing', 'That session no longer exists.');
  const client = await getItem('clients', session.clientId);
  if (!client) throw failure('client-missing', 'That session\'s client no longer exists.');
  if (client.status === 'archived') throw failure('client-archived', `${client.name} is archived. Restore it before going live.`);
  if (session.status === 'completed') throw failure('session-ended', 'That session has ended. Reopen it before going live.');
  if (before?.activeSessionId && before.activeSessionId !== sessionId) {
    const stale = unscanned(await queryItems('qrtokens', { sessionId: before.activeSessionId }));
    const expiredAt = new Date().toISOString();
    await Promise.all(stale.map((token) => updateItem('qrtokens', token.id, { used: true, expiredAt })));
  }
  const settings = await updateAppSettings({ activeSessionId: sessionId, activeClientId: client.id, activatedAt: new Date().toISOString() });
  return { session, client, settings };
}
