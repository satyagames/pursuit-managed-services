// Saving the Edit session form (Prompt 49): what changed goes to the data layer's updateSessionPlan(); the other sessions of the old and the new day
// take their new numbers; and an ended session's summary (PMSSessionSummary, the Leadership dashboard's one read) takes the new period, day, time and
// title, so that the dashboard counts it where the confirmation said. The rules are session-plan.js's; the requests are the data layer's. No DOM
// (scripts/test-session-edit.js). Only the admin page imports it.

import { sessionTitle } from '../access/people.js';
import { periodOf, replanSessions } from './session-plan.js';

/**
 * The fields the form changes, with what follows from them (the period of a new day, the day's number after a new day or time). {} when nothing differs.
 * (Prompt 52, Phase 4) An end time that differs goes too; an emptied one is '' (the data layer clears it). A form without the field changes none.
 * @param {{ session: any, form: { date: string, startTime: string, endTime?: string, title: string }, sessions: any[], fiscalStartMonth?: unknown }} edit
 * @returns {{ date?: string, startTime?: string, endTime?: string, title?: string, period?: string, sequence?: number }}
 */
export function sessionChanges({ session, form, sessions, fiscalStartMonth }) {
  const changes = {};
  if (form.date !== (session.date ?? '')) Object.assign(changes, { date: form.date, period: periodOf(form.date, fiscalStartMonth) });
  if (form.startTime !== (session.startTime ?? '')) changes.startTime = form.startTime;
  if (form.endTime !== undefined && form.endTime !== (session.endTime ?? '')) changes.endTime = form.endTime;
  if (form.title.trim() !== sessionTitle(session)) changes.title = form.title.trim();
  const own = replanSessions(sessions, { id: session.id, date: form.date, startTime: form.startTime }).find((each) => each.id === session.id);
  if (own) changes.sequence = own.sequence;
  return changes;
}

/** The ended session's summary written again with what the edit changed; a session with no summary has nothing to move. */
async function moveSummary(ds, id, changes) {
  const [item] = await ds.readSessionSummaries({ sessionIds: [id] });
  if (!item) return;
  const { period, date, title, startTime } = changes;
  await ds.saveSessionSummary({
    ...item, ...(period ? { period } : {}), ...(date ? { sessionDate: date } : {}),
    summaryJson: { ...item.summaryJson, ...(title === undefined ? {} : { title }), ...(startTime ? { startTime } : {}) },
  });
}

/**
 * Writes the edit. An ended session's summary goes first, so that a write that fails leaves the form still to be saved and Save puts both right.
 * Resolves to { session, renumbered }: `renumbered` is false when another session of the day kept its old number (a number only: the screens order a
 * day by start time).
 * @param {any} ds @param {{ session: any, stage: string, form: { date: string, startTime: string, endTime?: string, title: string }, sessions: any[], fiscalStartMonth?: unknown }} edit
 */
export async function saveSessionEdit(ds, { session, stage, form, sessions, fiscalStartMonth }) {
  const changes = sessionChanges({ session, form, sessions, fiscalStartMonth });
  if (stage === 'Ended') await moveSummary(ds, session.id, changes);
  const saved = await ds.updateSessionPlan(session.id, changes);
  if (stage !== 'Ended' && saved.status === 'completed') await moveSummary(ds, session.id, changes); // (ended while it was being edited)
  const others = replanSessions(sessions, { id: session.id, date: form.date, startTime: form.startTime }).filter((each) => each.id !== session.id);
  const results = await Promise.allSettled(others.map((each) => ds.updateSession(each.id, { sequence: each.sequence })));
  return { session: saved, renumbered: results.every((each) => each.status === 'fulfilled') };
}
