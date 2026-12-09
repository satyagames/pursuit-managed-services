// What the admin's Content screen decides: which activities belong where, in what order, the layouts and pictures of a question, and the
// words of a copy. (Prompt 51, Phase E: what a pasted list of names means, each guest's status, the CSV and the print sheet are
// lib/admin/admin-guests.js, passed on from here.) Plain JS with JSDoc and no DOM, Svelte or requests, so `node --test` can run it
// (scripts/test-admin-content.js). AdminContent.svelte and its pieces only render what this says; the data work
// (copying, bulk guests, codes) is migration/src/lib/data/dataService.js, section 6.

import { isCheckActivity } from '../participant/confidence-check.js';
import { collapse } from './admin-guests.js';

// (Prompt 51, Phase E: the Guests & QR rules are lib/admin/admin-guests.js; this file passes them on, so nothing that imports them changed.)
export {
  MAX_GUEST_NAME, CARDS_PER_PAGE, guestKey, parseGuestNames, MAX_GUEST_GROUP, tidyGroup, parseGuestList, guestGroups, inGroup, pasteSummary,
  completedTrackIds, guestRows, statusCounts, csvCell, guestsCsv, csvFileName, printCards, paginate,
} from './admin-guests.js';

/** The longest activity title. */
export const MAX_ACTIVITY_TITLE = 100;
/** Options.ImageUrl is a single line of text on SharePoint, which holds 255 characters. */
export const MAX_IMAGE_URL = 255;
/**
 * An answer's text, and the value Content makes from it (Options.Label and Options.OptionValue): single lines of text, 255 characters at most
 * (pms-schema-meta.js; this page cannot carry that file, so scripts/test-text-limits.js holds the two equal). Phase 10c-3.
 */
export const MAX_OPTION_TEXT = 255;


// ---- Which client the screen shows -----------------------------------------------------------------

/** @type {{ id: string, live: string | null } | null} */
let remembered = null;
/**
 * Remembers the client picked on the Content screen during this visit to the admin page (a reload
 * forgets it), together with which client was live when it was picked.
 * @param {string} id @param {string | null} [live]
 */
export const rememberClient = (id, live = null) => { remembered = { id, live }; };
/**
 * The client picked earlier this visit, as long as the live client is still the one that was live
 * when it was picked: when something else goes live, the screen follows it instead.
 * @param {string | null} [live]
 * @returns {string | null}
 */
export const lastClientId = (live = null) => (remembered && remembered.live === live ? remembered.id : null);

/**
 * The client the Content screen opens on: the one picked earlier this visit (while the live client
 * has not changed), otherwise the live one, otherwise the first active client in name order.
 * @param {{ clients: { id: string, name?: string, status?: string }[], liveClientId?: string | null, last?: string | null }} state
 * @returns {string}
 */
export function defaultClientId({ clients, liveClientId = null, last = null }) {
  const has = (/** @type {string | null} */ id) => Boolean(id) && clients.some((client) => client.id === id);
  if (last && has(last)) return last;
  if (liveClientId && has(liveClientId)) return liveClientId;
  const sorted = [...clients].sort((a, b) => String(a.name ?? '').localeCompare(String(b.name ?? '')));
  return (sorted.find((client) => client.status !== 'archived') ?? sorted[0])?.id ?? '';
}

// ---- Activities ------------------------------------------------------------------------------------

/** Two titles are the same when they read the same: case and the spacing between words do not count. */
export const titleKey = (title) => collapse(title).toLowerCase();

const byOrder = (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.title ?? '').localeCompare(String(b.title ?? ''));

/**
 * One client's own activities, in order. (Every activity belongs to a client; the Content screen shows one client's at a time.)
 * @template {{ id: string, title?: string, order?: number, clientId?: string | null, sessionId?: string | null }} S
 * @param {S[]} sections @param {string} clientId
 * @returns {S[]}
 */
export const activitiesOfClient = (sections, clientId) => sections.filter((section) => section.clientId === clientId && !section.sessionId && !isCheckActivity(section)).sort(byOrder);

/**
 * The client's confidence check (Phase 20): its activity of Kind confidence-check, or null. It is not one of the client's activities
 * (activitiesOfClient leaves it out): Content shows it as a row of its own above them, it is never reordered among them, and it is not copied.
 * @param {{ id: string, clientId?: string | null, sessionId?: string | null, kind?: unknown, order?: number }[]} sections @param {string} clientId
 */
export const checkOfClient = (sections, clientId) => sections.filter((section) => section.clientId === clientId && !section.sessionId && isCheckActivity(section)).sort(byOrder)[0] ?? null;

/**
 * Why the client's check may not be deleted now, or '' when it may: a session of the client that is open (not ended) and asks it. Since Prompt 21,
 * Phase 3 a client may have several open sessions (planned ahead, several a day), and any one of them that asks it refuses.
 * @param {{ status?: string, confidenceCheck?: boolean | null } | { status?: string, confidenceCheck?: boolean | null }[] | null} open the client's sessions (or one)
 */
export const checkDeleteRefusal = (open) => ([open ?? []].flat().some((session) => session && session.status !== 'completed' && session.confidenceCheck === true)
  ? 'The confidence check is asked in an open session. End that session, or switch its confidence check off on Today, before deleting it.' : '');

/**
 * What is wrong with an activity's title, or ''. A client's activities must read differently from one
 * another: copying skips an activity whose title the client already has.
 * @param {string} title @param {{ id: string, title?: string }[]} siblings the client's other activities (or all of them) @param {string | null} [ignoreId]
 */
export function titleProblem(title, siblings, ignoreId = null) {
  const clean = collapse(title);
  if (!clean) return 'Enter a name for the activity.';
  if (clean.length > MAX_ACTIVITY_TITLE) return `Keep the name to ${MAX_ACTIVITY_TITLE} characters or fewer.`;
  const clash = siblings.find((section) => section.id !== ignoreId && titleKey(section.title) === titleKey(clean));
  return clash ? `This client already has an activity called "${clash.title}".` : '';
}

/** A title as it is stored: spaces collapsed, ends trimmed. */
export const cleanTitle = collapse;

/**
 * Moving an activity one place up or down: the new order of the client's activities, and the records
 * whose Order has to change (only those). Orders are renumbered 1, 2, 3... so two activities that
 * shared an order (older data) are separated by the move. Null at the ends of the list.
 * @template {{ id: string, order?: number }} S
 * @param {S[]} owned the client's activities in order @param {string} id @param {-1 | 1} direction
 * @returns {{ next: S[], changes: { id: string, order: number }[] } | null}
 */
export function reorderActivities(owned, id, direction) {
  const from = owned.findIndex((section) => section.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= owned.length) return null;
  const next = [...owned];
  [next[from], next[to]] = [next[to], next[from]];
  const changes = next.flatMap((section, index) => (Number(section.order) === index + 1 ? [] : [{ id: section.id, order: index + 1 }]));
  return { next: next.map((section, index) => ({ ...section, order: index + 1 })), changes };
}

/** The order a new activity takes: after the client's last one. */
export const nextOrder = (owned) => Math.max(0, ...owned.map((section) => Number(section.order) || 0)) + 1;

/**
 * A question's options, each activity's questions and the rest in the order participants meet them:
 * a question's own Order (ties keep the order of the activity's list), and each question's options in
 * the order of its optionIds.
 * @template {{ id: string, order?: number, optionIds?: string[] }} Q @template {{ id: string }} O
 * @param {{ questionIds?: string[] }} section @param {Q[]} questions @param {O[]} options
 */
export function orderedContent(section, questions, options) {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const optionById = new Map(options.map((option) => [option.id, option]));
  return (section.questionIds ?? []).flatMap((id) => (byId.has(id) ? [byId.get(id)] : []))
    .map((question) => ({ ...question, options: (question.optionIds ?? []).flatMap((id) => (optionById.has(id) ? [optionById.get(id)] : [])) }))
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
}

// ---- Layout and pictures ---------------------------------------------------------------------------

/** The two layouts of a choice question (Questions.Layout). */
export const LAYOUTS = Object.freeze([
  { value: 'text-list', label: 'List of answers' },
  { value: 'image-grid', label: 'Picture tiles' },
]);

/** Layout means something only for the types that are chosen from a list; a ranking or free text has none. @param {string} type */
export const layoutApplies = (type) => ['single-select', 'multi-select', 'true-false'].includes(type);

/** What is wrong with an answer's text, or '': only its length (the screen asks for the rest). @param {string} label */
export function optionTextProblem(label) {
  const length = String(label ?? '').trim().length;
  return length > MAX_OPTION_TEXT ? `The text is ${length} characters; an answer can hold ${MAX_OPTION_TEXT}.` : '';
}

/**
 * The value Content stores for an answer of a choice question: its text in lower case with every run of other signs as one hyphen, then `-2`,
 * `-3`... when another answer of the question has it already (`taken`). Cut so that it fits its column with the number after it.
 * @param {string} label
 * @param {Set<string>} taken
 */
export function optionValueFrom(label, taken) {
  const base = (String(label).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'option').slice(0, MAX_OPTION_TEXT - 4);
  let value = base;
  for (let suffix = 2; taken.has(value); suffix += 1) value = `${base}-${suffix}`;
  return value;
}

/**
 * What is wrong with a picture address, or ''. Empty is fine: that option is shown as a text tile.
 * Anything but an https or http address, or a path on this site, is refused, as is one too long for
 * the SharePoint column.
 * @param {string} value
 */
export function imageUrlProblem(value) {
  const url = String(value ?? '').trim();
  if (!url) return '';
  if (url.length > MAX_IMAGE_URL) return `The address is ${url.length} characters; the limit is ${MAX_IMAGE_URL}. Use a shorter link.`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^https?:\/\//i.test(url)) return 'Use an address that starts with https:// or a path on this site such as /assets/...';
  if (/\s/.test(url)) return 'The address cannot contain spaces.';
  return '';
}

/**
 * Which of these picture addresses an answer still shows, in any activity of any client: a duplicate of an activity, and a
 * copy made for another client, show the same file as the original. Every activity's answers are read by their question, as
 * Content reads them (two requests on SharePoint, however many pictures are asked about), and the addresses are compared
 * here: the list is never asked for the rows with one picture address, a column with no index. Resolves to the addresses
 * still shown, or to null when that cannot be told (a read failed), and then no file should be removed.
 * @param {{ readLists: Function, readActivityContent: Function }} api the data service
 * @param {string[]} urls
 * @returns {Promise<Set<string> | null>}
 */
export async function picturesStillShown(api, urls) {
  if (urls.length === 0) return new Set();
  try {
    const [sections] = await api.readLists([{ list: 'sections' }]);
    const { options } = await api.readActivityContent(sections);
    const shown = new Set(options.map((option) => option.imageUrl).filter(Boolean));
    return new Set(urls.filter((url) => shown.has(url)));
  } catch {
    return null;
  }
}

// ---- Words for copying and assigning -----------------------------------------------------------------

/** "3 activities, 14 questions, 52 options". @param {{ activities: number, questions: number, options: number }} totals */
export function copyTotalsText({ activities, questions, options }) {
  const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
  return `${plural(activities, 'activity', 'activities')}, ${plural(questions, 'question', 'questions')}, ${plural(options, 'option', 'options')}`;
}

/** What to tell when the activities are made or assigned but the live session could not be updated to count them. */
const liveSessionNote = (clientName) => `${clientName} is live, and its results may not count the new activities until you press Go live again.`;

/**
 * What a copy did, in words: a headline, a level for its colour, and the lines under it. Nothing is
 * said that the result does not show.
 * @param {{ copied: any[], skipped: { source: { title: string }, message: string }[], failed: { source: { title: string }, error: Error }[], notAttempted: { title: string }[], stopped: string | null, liveSessionSynced: boolean | null }} result
 * @param {string} clientName
 */
export function copyOutcome(result, clientName) {
  const lines = [];
  for (const entry of result.skipped) lines.push(`Skipped: ${entry.message}`);
  for (const entry of result.failed) lines.push(`Not copied: "${entry.source.title}" (${entry.error.message}). Nothing of it was kept.`);
  for (const entry of result.notAttempted) lines.push(`Not tried: "${entry.title}".`);
  if (result.stopped === 'aborted') lines.push('You stopped the copy.');
  if (result.liveSessionSynced === false) lines.push(liveSessionNote(clientName));
  const done = result.copied.length;
  const problem = result.failed.length > 0 || result.notAttempted.length > 0;
  const headline = done
    ? `Copied ${done} activit${done === 1 ? 'y' : 'ies'} to ${clientName}. ${done === 1 ? 'It is' : 'They are'} not live yet.`
    : problem ? 'Nothing was copied.' : 'Nothing to copy: everything chosen is already there.';
  return { headline, level: problem ? (done ? 'warning' : 'error') : 'success', lines, rerun: problem };
}
