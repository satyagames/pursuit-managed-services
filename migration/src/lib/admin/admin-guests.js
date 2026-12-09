// What the admin's Guests & QR screen decides (Prompt 51, Phase E: moved unchanged out of lib/admin/admin-content.js, which passes it on, since
// only that screen, AdminGuests.svelte, and its print sheet, PrintSheet.svelte, use it): what a pasted list of names and groups means, each
// guest's status, the CSV of the guests and the print sheet's cards and pages. It also holds how a name or a title is tidied (collapse), which
// admin-content.js imports for Content's titles. Plain JS with JSDoc and no DOM, Svelte or requests (scripts/test-admin-content.js).

import { isRecordSettled } from '../participant/pager-logic.js';

/** The longest guest name kept. A name is printed large on a card, so a long one would not fit it. */
export const MAX_GUEST_NAME = 60;
/** Three columns by four rows: what one printed page of QR cards holds, on A4 and on US Letter. */
export const CARDS_PER_PAGE = 12;

/** A name or a title as the screens compare and keep it: Unicode composed, control characters as spaces, spaces collapsed, ends trimmed. */
export const collapse = (value) => String(value ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();

// ---- Guests: reading a pasted list -----------------------------------------------------------------

/** A guest's name as the list compares it. Keep in step with guestNameKey() in dataService.js (the tests do). @param {string} name */
export const guestKey = (name) => collapse(name).toLowerCase();

/**
 * Reads pasted names: one per line, and a comma or semicolon also separates names ("Lee, Jordan" is
 * therefore two names: write it "Jordan Lee"). Spaces are collapsed, each name is cut to `maxLength`
 * characters, and names already on the roster or repeated in the paste are set aside, whatever their
 * case. Blank lines are counted, not errors.
 * @param {string} text @param {{ existing?: string[], maxLength?: number }} [options]
 * @returns {{ names: string[], duplicates: { name: string, reason: 'on-roster' | 'in-paste' }[], blankLines: number, shortened: string[] }}
 */
export function parseGuestNames(text, { existing = [], maxLength = MAX_GUEST_NAME } = {}) {
  const seen = new Set(existing.map(guestKey));
  const inPaste = new Set();
  const names = [];
  const duplicates = [];
  const shortened = [];
  let blankLines = 0;
  for (const line of String(text ?? '').split(/\r\n|\r|\n/)) {
    if (!collapse(line)) { blankLines += 1; continue; }
    for (const piece of line.split(/[,;]/)) {
      let name = collapse(piece);
      if (!name) continue;
      const letters = Array.from(name);
      if (letters.length > maxLength) {
        shortened.push(name);
        name = letters.slice(0, maxLength).join('').trim();
      }
      const key = guestKey(name);
      if (inPaste.has(key)) { duplicates.push({ name, reason: 'in-paste' }); continue; }
      inPaste.add(key);
      if (seen.has(key)) { duplicates.push({ name, reason: 'on-roster' }); continue; }
      names.push(name);
    }
  }
  return { names, duplicates, blankLines, shortened };
}

/** The longest a guest's group may be (the column holds 60; Prompt 21, Phase 4). */
export const MAX_GUEST_GROUP = 60;
/** A group as the list keeps it: tidy, and cut to its length. @param {unknown} value */
export const tidyGroup = (value) => Array.from(collapse(value)).slice(0, MAX_GUEST_GROUP).join('').trim();

/**
 * Reads a pasted guest list with its groups (Prompt 21, Phase 4): as parseGuestNames, and a line may end with a group after a bar or a tab
 * ("Jordan Lee | Finance", or two columns pasted from a sheet); every name of that line is in it. A line that names none takes `group`, the
 * form's own (empty for none).
 * @param {string} text @param {{ existing?: string[], maxLength?: number, group?: string }} [options]
 * @returns {{ guests: { name: string, group: string, industry?: string, region?: string }[], duplicates: { name: string, reason: 'on-roster' | 'in-paste' }[], blankLines: number, shortened: string[] }}
 */
export function parseGuestList(text, { existing = [], maxLength = MAX_GUEST_NAME, group = '' } = {}) {
  const seen = new Set(existing.map(guestKey));
  const inPaste = new Set();
  const guests = [];
  const duplicates = [];
  const shortened = [];
  let blankLines = 0;
  for (const line of String(text ?? '').split(/\r\n|\r|\n/)) {
    if (!collapse(line)) { blankLines += 1; continue; }
    const cut = line.search(/[|\t]/);
    const names = cut === -1 ? line : line.slice(0, cut);
    // (Prompt 52, Phase 3: after the group, the guest's industry and region, each after another bar or tab.)
    const [given, industry, region] = (cut === -1 ? '' : line.slice(cut + 1)).split(/[|\t]/).map(tidyGroup);
    for (const piece of names.split(/[,;]/)) {
      let name = collapse(piece);
      if (!name) continue;
      const letters = Array.from(name);
      if (letters.length > maxLength) {
        shortened.push(name);
        name = letters.slice(0, maxLength).join('').trim();
      }
      const key = guestKey(name);
      if (inPaste.has(key)) { duplicates.push({ name, reason: 'in-paste' }); continue; }
      inPaste.add(key);
      if (seen.has(key)) { duplicates.push({ name, reason: 'on-roster' }); continue; }
      guests.push({ name, group: given || tidyGroup(group), ...(industry ? { industry } : {}), ...(region ? { region } : {}) });
    }
  }
  return { guests, duplicates, blankLines, shortened };
}

/** The groups on a guest list, once each, alphabetically. @param {{ guestGroup?: string | null }[]} visitors */
export const guestGroups = (visitors) => [...new Set(visitors.map((visitor) => collapse(visitor.guestGroup)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
/** The guests of one group ('' for all). @template {{ guestGroup?: string | null }} T @param {T[]} visitors @param {string} group */
export const inGroup = (visitors, group) => (group ? visitors.filter((visitor) => collapse(visitor.guestGroup) === group) : visitors);

/** "3 new, 2 duplicates skipped" and what else the paste had. @param {ReturnType<typeof parseGuestNames>} parsed */
export function pasteSummary(parsed) {
  const parts = [`${parsed.names.length} new`, `${parsed.duplicates.length} duplicate${parsed.duplicates.length === 1 ? '' : 's'} skipped`];
  const notes = [];
  if (parsed.shortened.length) notes.push(`${parsed.shortened.length} name${parsed.shortened.length === 1 ? '' : 's'} shortened to ${MAX_GUEST_NAME} characters`);
  if (parsed.blankLines) notes.push(`${parsed.blankLines} blank line${parsed.blankLines === 1 ? '' : 's'} ignored`);
  return `${parts.join(', ')}.${notes.length ? ` ${notes.join('; ')}.` : ''}`;
}

// ---- Guests: status --------------------------------------------------------------------------------

const GUEST_STATUS_LABEL = Object.freeze({ none: 'No code', waiting: 'Not scanned', joined: 'Joined', completed: 'Completed', disabled: 'Disabled' });

/**
 * The newest code of a guest that has not expired (scanned or not), or null.
 * @template {{ id: string, visitorId?: string | null, used?: boolean, expiredAt?: string | null, createdAt?: string }} T
 * @param {T[]} tokens @param {string} visitorId @returns {T | null}
 */
const liveCode = (tokens, visitorId) => tokens.filter((token) => token.visitorId === visitorId && !token.expiredAt)
  .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))[0] ?? null;

/**
 * Which tracks have finished: they hold a settled answer to every question of every live activity.
 * That is when the participant page lets someone reach the finale. With no live question nobody has
 * finished anything.
 * @param {{ tracks: { id: string }[], responses: { clientTrackId?: string | null, questionId: string, correct?: boolean | null, attempts?: number | null }[], sections: { enabled?: boolean, questionIds?: string[] }[] }} data
 * @returns {Set<string>}
 */
export function completedTrackIds({ tracks, responses, sections }) {
  const required = [...new Set(sections.filter((section) => section.enabled !== false).flatMap((section) => section.questionIds ?? []))];
  const done = new Set();
  if (required.length === 0) return done;
  const settled = new Map();
  for (const response of responses) {
    if (!response.clientTrackId || !isRecordSettled({ correct: response.correct ?? null, attempts: response.attempts ?? 0 })) continue;
    settled.set(response.clientTrackId, (settled.get(response.clientTrackId) ?? new Set()).add(response.questionId));
  }
  for (const track of tracks) {
    const answered = settled.get(track.id);
    if (answered && required.every((id) => answered.has(id))) done.add(track.id);
  }
  return done;
}

/**
 * One row per guest, by name: what the guest's status is, from real data. No code (nothing that has
 * not expired), Not scanned (a code is out), Joined (a track exists, or the code was used), Completed
 * (the track finished every live activity), Disabled.
 * @template {{ id: string, displayName: string, enabled?: boolean }} V
 * @template {{ id: string, visitorId?: string | null, used?: boolean, expiredAt?: string | null, createdAt?: string }} T
 * @param {{ visitors: V[], tokens: T[], tracks: { id: string, visitorId?: string | null, createdAt?: string }[], completed?: Set<string> }} data
 */
export function guestRows({ visitors, tokens, tracks, completed = new Set() }) {
  return [...visitors].sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' })).map((visitor) => {
    const code = liveCode(tokens, visitor.id);
    const track = tracks.filter((entry) => entry.visitorId === visitor.id)
      .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))[0] ?? null;
    const joined = Boolean(track) || code?.used === true;
    const key = visitor.enabled === false ? 'disabled'
      : joined ? (track && completed.has(track.id) ? 'completed' : 'joined')
        : code ? 'waiting' : 'none';
    return { visitor, key, label: GUEST_STATUS_LABEL[key], code, track, joined };
  });
}

/** How many guests are in each status, for the summary line. @param {ReturnType<typeof guestRows>} rows */
export function statusCounts(rows) {
  const counts = { none: 0, waiting: 0, joined: 0, completed: 0, disabled: 0 };
  for (const row of rows) counts[row.key] += 1;
  return counts;
}

// ---- Guests: CSV and the print sheet ---------------------------------------------------------------

// White space a spreadsheet ignores in front of a formula's sign: what \s matches, and the zero-width space (written as a number:
// the character itself does not show in an editor).
const BLANK = `[\\s${String.fromCharCode(0x200B)}]*`;
const FORMULA_AT_START = new RegExp(`^${BLANK}[=+\\-@]|^[\\t\\r]`);
const FORMULA_AFTER_SPLIT = new RegExp(`([;\\t])(?=${BLANK}[=+\\-@])`, 'g');

/**
 * One CSV cell. A name that starts like a formula is made text, so a spreadsheet does not run it: with white space in front of the
 * sign too, and after a semicolon or a tab inside the name (where a spreadsheet set to split on those would begin a new cell).
 */
export function csvCell(value) {
  let text = String(value ?? '').replace(FORMULA_AFTER_SPLIT, "$1'");
  if (FORMULA_AT_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * The guest list as CSV: name, code status, joined or not, then the guest's industry and region (Prompt 52, Phase 3). A byte-order mark leads, so a spreadsheet
 * reads accented names as UTF-8, and lines end CRLF.
 * @param {ReturnType<typeof guestRows>} rows
 */
export function guestsCsv(rows) {
  const lines = [['Name', 'Code status', 'Joined', 'Industry', 'Region'], ...rows.map((row) => {
    const guest = /** @type {{ displayName: string, industry?: string | null, region?: string | null }} */ (row.visitor);
    return [guest.displayName, row.label, row.joined ? 'Yes' : 'No', guest.industry ?? '', guest.region ?? ''];
  })];
  return `﻿${lines.map((line) => line.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

/** `guests-kroger-2026-10-11.csv`. @param {{ clientName?: string, date?: string }} parts */
export function csvFileName({ clientName = '', date = '' }) {
  const slug = collapse(clientName).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `guests-${[slug, date].filter(Boolean).join('-') || 'list'}.csv`;
}

/**
 * The cards of the print sheet: one for every enabled guest holding a code nobody has scanned, by
 * name. `qrUrl(tokenId)` gives the address the code carries. Guests without a card are counted by why.
 * @param {ReturnType<typeof guestRows>} rows @param {(tokenId: string) => string} qrUrl
 */
export function printCards(rows, qrUrl) {
  const cards = [];
  const left = { none: 0, joined: 0, disabled: 0 };
  for (const row of rows) {
    if (row.key === 'disabled') left.disabled += 1;
    else if (row.code && !row.code.used) cards.push({ id: row.visitor.id, name: row.visitor.displayName, url: qrUrl(row.code.id) });
    else if (row.joined) left.joined += 1;
    else left.none += 1;
  }
  return { cards, left };
}

/** Pages of `size` cards (12: three by four). A card is never split across pages. @template T @param {T[]} items @param {number} [size] @returns {T[][]} */
export function paginate(items, size = CARDS_PER_PAGE) {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
}
