// A client's Guests & QR as the v2 design draws it (Prompt 52, Phase 7; design pages 38 to 44), as plain rules: the session picker (Prompt 66: any
// session of the client that is live or upcoming, and the latest ended; its order, words, default and the remembered pick), the chips' and the filter's
// words, the search and the filter of the Guest list, its lines, the banner's words, the Add and Edit guest drawer's checks and what each
// writes (the guest's group, and its Industry and Region, schema 10), the QR dialog's line, and Delete QR code (deleteGuestCode, handed the data
// layer: it expires the guest's code nobody has scanned, as Replace code and Disable do). The statuses themselves are admin-guests.js
// guestRows'. Reads nothing else, and keeps nothing.

import { MAX_GUEST_GROUP, MAX_GUEST_NAME, collapse, guestKey, tidyGroup } from './admin-guests.js';
import { dayWords } from '../access/people.js';
import { pointerStatus, pointerWord, timeWords } from './today-sessions.js';
import { recall, remember } from './admin-defaults.js';

const WORDS = Object.freeze({ none: 'No code yet', waiting: 'Unused', joined: 'Scanned', completed: 'Completed', disabled: 'Disabled' });
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const failure = (code, message) => Object.assign(new Error(message), { code });

/** A status's word on its chip (guestRows' key). @param {string} key */
export const chipWord = (key) => WORDS[key] ?? '';

/** The Guest list's status filter: All, then each status; Scanned holds the joined and the finished. */
export const STATUS_FILTERS = Object.freeze([
  { value: '', label: 'All QR statuses' }, { value: 'none', label: WORDS.none }, { value: 'waiting', label: WORDS.waiting },
  { value: 'scanned', label: WORDS.joined }, { value: 'disabled', label: WORDS.disabled },
]);

/**
 * The rows the search and the filter leave: the search finds a name or a group, whatever the case and the spaces.
 * @template {{ key: string, visitor: { displayName?: string, guestGroup?: string | null } }} R @param {R[]} rows @param {{ query?: string, status?: string }} wanted
 */
export function filterGuests(rows, { query = '', status = '' } = {}) {
  const words = guestKey(query);
  return rows.filter((row) => (!status || (status === 'scanned' ? row.key === 'joined' || row.key === 'completed' : row.key === status))
    && (!words || guestKey(row.visitor.displayName).includes(words) || guestKey(row.visitor.guestGroup).includes(words)));
}

/** "2 guests still need a code." @param {number} count */
export const needWords = (count) => (count ? `${plural(count, 'guest still needs', 'guests still need')} a code.` : 'Every guest has a code.');

/** "Generate 2 missing codes". @param {number} count */
export const generateWords = (count) => `Generate ${plural(count, 'missing code', 'missing codes')}`;

/** "Showing 1–5 of 6 guests" (the pager's state). @param {{ from: number, to: number, total: number }} state */
export const showingWords = ({ from, to, total }) => (total === 0 ? '' : total === 1 ? 'Showing 1 guest' : `Showing ${from}–${to} of ${total} guests`);

/** The session banner: "Domino’s · 4 Dec 2026", and its time when it has one: "Kroger · 15 Dec 2026 · 3:00 PM". */
export const liveWords = (client, session) => [client?.name ?? session?.clientId ?? '', dayWords(session?.date), timeWords(session?.startTime)].filter(Boolean).join(' · ');

const STAGES = Object.freeze({ live: 'Live', upcoming: 'Upcoming', ended: 'Ended' });
/** The banner's chip: "Live session", "Upcoming session" or "Ended session". @param {string} stage */
export const stageWords = (stage) => `${STAGES[stage] ?? STAGES.upcoming} session`;
const whenKey = (session) => `${session.date ?? ''}T${session.startTime || '00:00'}`;

/**
 * (Prompt 66) The session picker's choices among a client's sessions: its live one, then those not ended and not dated before today, soonest first,
 * then its latest ended one; each "15 Dec 2026 · 3:00 PM · Upcoming" (Prompt 71: the one rule's word, so In progress for one started today). Guests
 * and codes may be made for the first two kinds; an ended one is read only. A Left open session (an earlier day) is not offered, as before.
 * @param {any[]} sessions @param {{ clientId: string, liveId?: string | null, today: string }} context
 * @returns {{ value: string, label: string, stage: 'live' | 'upcoming' | 'ended' }[]}
 */
export function guestSessionChoices(sessions, { clientId, liveId = null, today }) {
  const own = sessions.filter((session) => session.clientId === clientId);
  const stageOf = (session) => { const status = pointerStatus(session, liveId, today); return status === 'live' || status === 'ended' ? status : 'upcoming'; };
  const soonest = (a, b) => whenKey(a).localeCompare(whenKey(b));
  const live = own.filter((session) => stageOf(session) === 'live');
  const upcoming = own.filter((session) => stageOf(session) === 'upcoming' && !(session.date && session.date < today)).sort(soonest);
  const ended = own.filter((session) => stageOf(session) === 'ended').sort(soonest).slice(-1);
  return [...live, ...upcoming, ...ended].map((session) => ({
    value: session.id, label: [dayWords(session.date), timeWords(session.startTime), pointerWord(session, liveId, today)].filter(Boolean).join(' · '), stage: stageOf(session),
  }));
}

/**
 * The choice the screen opens on: the one the address asks for when it is a choice; else, as Today, the live session, else the next upcoming;
 * else the remembered one when it is a choice; else the latest ended; '' when the client has none.
 * @param {{ value: string, stage: string }[]} choices @param {{ asked?: string | null, remembered?: string | null }} [wanted]
 */
export function pickGuestSession(choices, { asked = null, remembered = null } = {}) {
  const has = (id) => Boolean(id) && choices.some((choice) => choice.value === id);
  if (has(asked)) return String(asked);
  const open = choices.find((choice) => choice.stage !== 'ended');
  if (open) return open.value;
  return has(remembered) ? String(remembered) : choices[0]?.value ?? '';
}

/** Keeps the session picked for a client, per signed-in person (admin-defaults.js, as Today's pick). */
export const rememberGuestPick = (storage, key, clientId, sessionId) => remember(storage, key, 'guestsPick', { ...recall(storage, key, 'guestsPick', {}), [clientId]: sessionId });
/** The session last picked for a client, or null. */
export const recallGuestPick = (storage, key, clientId) => recall(storage, key, 'guestsPick', {})?.[clientId] ?? null;

/** A client with no live or upcoming session (nor an ended one): where to add one. @param {string} name */
export const noSessionWords = (name) => `${name} has no upcoming session. Add one under Sessions & team.`;

/** The QR dialog's line: "Unused · 4 Dec 2026 session". */
export const qrLine = (row, session) => `${chipWord(row.key)} · ${dayWords(session?.date) || 'this'} session`;

/** The Delete QR code dialog's sentence (design page 44). @param {string} name */
export const deleteCodeLead = (name) => `${name} will stay on the guest list, but the current code and sign-in link will no longer work.`;

/**
 * The drawer's problems, by field: a name is required and must not already be on the list (whatever its case); the guest edited may keep
 * its own. {} when it may be saved.
 * @param {{ name: string, region?: string }} form @param {{ visitors: { id: string, displayName: string }[], ignoreId?: string | null }} context
 */
export function guestProblems(form, { visitors, ignoreId = null }) {
  const problems = {};
  const name = collapse(form.name);
  const twin = visitors.find((visitor) => visitor.id !== ignoreId && guestKey(visitor.displayName) === guestKey(name));
  if (!name) problems.name = 'Enter the guest’s name.';
  else if (name.length > MAX_GUEST_NAME) problems.name = `Keep the name to ${MAX_GUEST_NAME} characters.`;
  else if (twin) problems.name = `${twin.displayName} is already on the list.`;
  if (collapse(form.region).length > MAX_GUEST_GROUP) problems.region = `Keep the region to ${MAX_GUEST_GROUP} characters.`;
  return problems;
}

/** The drawer's fields, tidied. */
const tidy = (form) => ({ displayName: collapse(form.name), guestGroup: tidyGroup(form.group), industry: collapse(form.industry), region: collapse(form.region) });

/**
 * What Add guest writes: the name tidied, and the group, industry and region only when given.
 * @param {{ name: string, group?: string, industry?: string, region?: string }} form @param {string} sessionId
 */
export function guestFields(form, sessionId) {
  const { displayName, guestGroup, industry, region } = tidy(form);
  return { sessionId, displayName, enabled: true, ...(guestGroup ? { guestGroup } : {}), ...(industry ? { industry } : {}), ...(region ? { region } : {}) };
}

/**
 * What Edit guest writes: only what changed; an emptied field is cleared ('').
 * @param {{ displayName: string, guestGroup?: string | null, industry?: string | null, region?: string | null }} visitor
 * @param {{ name: string, group?: string, industry?: string, region?: string }} form
 */
export function guestChanges(visitor, form) {
  const next = tidy(form);
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => value !== collapse(visitor[key])));
}

/**
 * Delete QR code: the guest's code that nobody has scanned is expired (Used, ExpiredAt), so it and its link stop working; the guest stays.
 * A scanned code is refused: it has done its work, and Replace code gives that guest a new one.
 * @param {any} data @param {{ id: string, used?: boolean }} code @param {Date} [now]
 */
export async function deleteGuestCode(data, code, now = new Date()) {
  if (code.used) throw failure('code-used', 'This code has been scanned already. Use New visit code to give the guest another.');
  return data.updateQrToken(code.id, { used: true, expiredAt: now.toISOString() });
}
