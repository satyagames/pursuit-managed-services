// A client's Guests & QR as the v2 design draws it (Prompt 52, Phase 7; design pages 38 to 44), as plain rules: the chips' and the filter's
// words, the search and the filter of the Guest list, its lines, the live banner's words, the Add and Edit guest drawer's checks and what each
// writes (the guest's group, and its Industry and Region, schema 10), the QR dialog's line, and Delete QR code (deleteGuestCode, handed the data
// layer: it expires the guest's code nobody has scanned, as Replace code and Disable do). The statuses themselves are admin-guests.js
// guestRows'. Reads nothing else, and keeps nothing.

import { MAX_GUEST_GROUP, MAX_GUEST_NAME, collapse, guestKey, tidyGroup } from './admin-guests.js';
import { dayWords } from '../access/people.js';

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

/** The live banner: "Domino’s · 4 Dec 2026". */
export const liveWords = (client, session) => [client?.name ?? session?.clientId ?? '', dayWords(session?.date)].filter(Boolean).join(' · ');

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
