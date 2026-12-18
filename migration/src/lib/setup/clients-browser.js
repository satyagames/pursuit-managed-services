// Setup's Clients (Prompt 50, Phase C), as plain rules: each client as a row (its sessions, activities, questions, the iPads that saved answers, its own
// pictures, whether it is live or a sample), the pictures that are the client's own to remove (its uploads, named for it, that no other client uses),
// which clients Remove sample clients may take (the seeds' two, while nobody has confirmed them), and the words. It reads nothing. No DOM
// (scripts/test-setup-clients.js). Only the Setup page imports it.
import { slugify } from '../data/dataService.js';
import { isOwnUpload } from '../brand/asset-names.js';
import { isSampleClient, sampleState } from '../admin/sample-notice.js';

/** Remove sample clients' phrase, and its words when there is nothing to remove. */
export const SAMPLE_PHRASE = 'REMOVE SAMPLE CLIENTS';
export const NO_SAMPLES = 'No sample clients here.';

/** A live client refused, in the words Clients uses when it refuses to archive one. @param {string} name */
export const liveClientWords = (name) => `${name} has a live session. End it in Today, or stop it in Setup's Live sessions, before deleting the client.`;

const plural = (/** @type {number} */ count, /** @type {string} */ one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/**
 * What a client delete would remove, in words: "1 client: 2 sessions (3 answers, 4 iPads, 5 guest codes), 3 activities, 10 questions, 40 answer
 * options, 2 pictures".
 * @param {{ clients: number, sessions: number, answers: number, ipads: number, codes: number, activities: number, questions: number, options: number, pictures: number }} totals
 */
export const clientWords = (totals) => `${plural(totals.clients, 'client')}: ${plural(totals.sessions, 'session')} (${plural(totals.answers, 'answer')}, `
  + `${plural(totals.ipads, 'iPad')}, ${plural(totals.codes, 'guest code')}), ${plural(totals.activities, 'activity', 'activities')}, ${plural(totals.questions, 'question')}, `
  + `${plural(totals.options, 'answer option')}, ${plural(totals.pictures, 'picture')}`;

/** Every address in a value, however deep (a client's ThemeJson holds its pictures in more than one place). @param {unknown} value @returns {string[]} */
function addressesIn(value) {
  if (typeof value === 'string') return /^(https?:)?\/|^[\w-]+\.(png|webp|jpe?g)$/i.test(value) ? [value] : [];
  if (Array.isArray(value)) return value.flatMap(addressesIn);
  if (value && typeof value === 'object') return Object.values(value).flatMap(addressesIn);
  return [];
}

/** The slugs a client's uploads may be named with (Brand Studio names a picture for the client's slug, or its name). @param {any} client */
const slugsOf = (client) => [...new Set([client.slug, client.name, client.id].map((each) => slugify(each)).filter(Boolean))];

/**
 * The pictures that are the client's own to remove: the uploads named for it in its theme, its logo and its answer options, that no other client's
 * theme or option uses (a copied activity keeps the picture it was copied with). A seeded picture or another client's file is never among them.
 * @param {{ client: any, options: { imageUrl?: string | null }[], others: any[], otherOptions: { imageUrl?: string | null }[] }} found
 * @returns {string[]}
 */
export function ownPictures({ client, options, others, otherOptions }) {
  const slugs = slugsOf(client);
  const elsewhere = new Set([...others.flatMap((other) => addressesIn([other.theme, other.logoUrl])), ...otherOptions.map((option) => option.imageUrl).filter(Boolean)]);
  const candidates = [...addressesIn([client.theme, client.logoUrl]), ...options.map((option) => option.imageUrl).filter(Boolean)];
  return [.../** @type {Set<string>} */ (new Set(candidates))].filter((url) => slugs.some((slug) => isOwnUpload(url, slug)) && !elsewhere.has(url));
}

/**
 * Every client as a row, by name.
 * @param {{ clients: any[], sessions: { clientId: string }[], sections: { id: string, clientId?: string, questionIds?: string[] }[],
 *   options: { questionId: string, imageUrl?: string | null }[], tracks: { id: string, clientId?: string }[], answerIds: string[], liveClientIds?: Iterable<string> }} index
 */
export function clientRows({ clients, sessions, sections, options, tracks, answerIds, liveClientIds = [] }) {
  const liveClients = new Set(liveClientIds);
  const answered = new Set(answerIds);
  return clients.map((client) => {
    const own = sections.filter((section) => section.clientId === client.id);
    const questionIds = new Set(own.flatMap((section) => section.questionIds ?? []));
    const mine = options.filter((option) => questionIds.has(option.questionId));
    const others = clients.filter((other) => other.id !== client.id);
    const otherOptions = options.filter((option) => !questionIds.has(option.questionId));
    return {
      id: client.id, name: String(client.name || client.id), status: client.status === 'archived' ? 'Archived' : 'Active',
      live: liveClients.has(client.id), sample: isSampleClient(client),
      sessions: sessions.filter((session) => session.clientId === client.id).length, activities: own.length, questions: questionIds.size,
      answered: tracks.filter((track) => track.clientId === client.id && answered.has(track.id)).length,
      pictures: ownPictures({ client, options: mine, others, otherOptions }).length,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/** The clients Remove sample clients takes: the seeds' own (lib/admin/sample-notice.js), while nobody has confirmed them for real use. @param {any[]} clients */
export const sampleTargets = (clients) => clients.filter((client) => isSampleClient(client) && sampleState(client)?.confirmed === false);
