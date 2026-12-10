// A client's Activities for one session (Prompt 52, Phase 5; design pages 21 to 31), as plain rules: the session picker's choices and the one
// it opens on, which activities and which confidence check are the choice's own, the Reorder dialog's draft and the one save it sends, and the
// words of the head and of the dialogs. Each session owns its activities (Phase 3, the owner's decision 3); the client's template is the ones no
// session owns, and is a choice of the picker too (TEMPLATE). Reads nothing and writes nothing: admin/ContentActivities.svelte does, through
// the data layer and lib/admin/session-activities.js. Keeps nothing.

import { activitiesOfClient, checkOfClient } from './admin-content.js';
import { sessionRows } from './session-plan.js';
import { timeWords } from './today-sessions.js';
import { isCheckActivity } from '../participant/confidence-check.js';

/** The picker's value for the client's template. */
export const TEMPLATE = '';

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/** "01" for 1: the place as the design writes it. @param {number} at */
export const place = (at) => String(at).padStart(2, '0');

/**
 * The picker's choices: the client's sessions as its Sessions list orders them (the live one, the upcoming soonest first, then the rest), each
 * "4 Dec 2026 · Live session" (with the time when two share a day), and the client's template last.
 * @param {any[]} sessions @param {{ clientId: string, settings: any }} context
 * @returns {{ value: string, label: string, stage: string }[]}
 */
export function sessionChoices(sessions, { clientId, settings }) {
  const rows = sessionRows(sessions, { clientId, settings });
  const shared = (row) => rows.filter((other) => other.session.date === row.session.date).length > 1;
  return [
    ...rows.map((row) => ({
      value: row.session.id,
      label: `${row.day}${shared(row) && row.session.startTime ? `, ${timeWords(row.session.startTime)}` : ''} · ${row.stage === 'Live' ? 'Live session' : row.stage}`,
      stage: row.stage,
    })),
    { value: TEMPLATE, label: 'Client template', stage: '' },
  ];
}

/**
 * The choice the page opens on: the one asked for (View activities puts ?session= in the address) when it is this client's, else the live
 * session, else the first that has not ended, else the client's template.
 * @param {{ value: string, stage: string }[]} choices @param {{ asked?: string | null }} [wanted]
 */
export function pickSession(choices, { asked = null } = {}) {
  if (asked !== null && choices.some((choice) => choice.value === asked)) return asked;
  return (choices.find((choice) => choice.stage === 'Live') ?? choices.find((choice) => choice.value !== TEMPLATE && choice.stage !== 'Ended'))?.value ?? TEMPLATE;
}

/**
 * The choice's activities, in order, without its confidence check: a session's are the ones it owns; the template's the ones no session owns.
 * @template {{ id: string, clientId?: string | null, sessionId?: string | null, kind?: unknown, order?: number }} S
 * @param {S[]} sections @param {string} clientId @param {string} sessionId
 */
export const ownedActivities = (sections, clientId, sessionId) => (sessionId === TEMPLATE
  ? activitiesOfClient(sections, clientId)
  : sections.filter((section) => section.clientId === clientId && section.sessionId === sessionId && !isCheckActivity(section)).sort(byOrder));

/**
 * The choice's own confidence check, or null.
 * @template {{ id: string, clientId?: string | null, sessionId?: string | null, kind?: unknown, order?: number }} S
 * @param {S[]} sections @param {string} clientId @param {string} sessionId @returns {S | null}
 */
export const ownedCheck = (sections, clientId, sessionId) => (sessionId === TEMPLATE
  ? checkOfClient(sections, clientId)
  : sections.find((section) => section.clientId === clientId && section.sessionId === sessionId && isCheckActivity(section)) ?? null);

/** "5 activities · 5 live": the Activity order card's count. @param {{ enabled?: boolean }[]} activities */
export const orderSummary = (activities) => `${plural(activities.length, 'activity', 'activities')} · ${activities.filter((section) => section.enabled === true).length} live`;

/** The draft's order with `id` one place up (-1) or down (1); null at either end or for an id not in it. @param {string[]} ids @param {string} id @param {-1 | 1} direction */
export function moveInOrder(ids, id, direction) {
  const at = ids.indexOf(id);
  const to = at + direction;
  if (at < 0 || to < 0 || to >= ids.length) return null;
  const next = [...ids];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

/** "Guess the Innovation moved from 02 to 01.", from the order the dialog opened with; '' when it is back where it was. */
export function movedWords(activities, start, ids, id) {
  const from = start.indexOf(id);
  const to = ids.indexOf(id);
  const title = activities.find((section) => section.id === id)?.title ?? '';
  return from < 0 || to < 0 || from === to ? '' : `${title} moved from ${place(from + 1)} to ${place(to + 1)}.`;
}

/**
 * What Save order sends, once: each activity whose place is not its new one, numbered 1 to n (old gaps close). [] when nothing moved.
 * @param {{ id: string, order?: number }[]} activities @param {string[]} ids
 */
export const orderChanges = (activities, ids) => ids
  .map((id, at) => ({ id, order: at + 1 }))
  .filter(({ id, order }) => activities.find((section) => section.id === id)?.order !== order);

/** The toast after Save order (design page 29). */
export const savedOrderWords = (activities, ids) => `Activity order saved. ${activities.find((section) => section.id === ids[0])?.title ?? 'The first activity'} is now first.`;

/** The Delete activity dialog's sentence (design page 28): what a live one does, and whose the activity is. @param {{ enabled?: boolean }} section @param {{ session: boolean }} owner */
export function deleteActivityLead(section, { session }) {
  if (section.enabled === true) return `This activity is live. Deleting it removes it from the ${session ? 'session' : 'client template'} and participants will see the change straight away.`;
  return session ? 'Deleting it removes it from this session, with its questions and their options.'
    : 'Deleting it removes it from the client template, with its questions and their options. Sessions already planned keep their own copy.';
}

/** The toast after Save to client template (lib/admin/session-activities.js saveSessionAsTemplate's result). */
export function templateSavedWords(result, clientName) {
  const kept = result.kept.length ? ` ${plural(result.kept.length, 'old activity stays', 'old activities stay')} with the session that uses it.` : '';
  const left = result.leftovers.length ? ` ${plural(result.leftovers.length, 'row', 'rows')} could not be removed and ${result.leftovers.length === 1 ? 'is' : 'are'} harmless.` : '';
  return `Saved ${result.rows} rows as ${clientName}’s client template.${kept}${left}`;
}
