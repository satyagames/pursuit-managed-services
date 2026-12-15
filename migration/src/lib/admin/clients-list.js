// Prompt 52, Phase 2 (the v2 design, pages 12 to 15): the Clients list, in rows under column heads. The search (a client's name, slug, industry or region) and the
// two filters (an industry; Active, Live now or Archived), each row's status, "5 activities · 5 live", its last live day, its initial and tone,
// the count, and the drawers' industry choices (Deloitte's six, and a client's own older word kept). The rows are lib/admin/admin-clients.js's
// (what Clients already reads: nothing here reads or writes). Plain JS, no DOM (scripts/test-clients-list.js).
import { dayWords } from '../access/people.js';
import { INDUSTRIES, cleanTag } from './client-tags.js';
import { officialIndustry } from '../schema/industries.js';

/** A row's status: Live now, Archived or Active. @param {{ liveNow: boolean, archived: boolean }} row */
export function clientStatus(row) {
  if (row.liveNow) return { kind: 'live', word: 'Live now' };
  if (row.archived) return { kind: 'archived', word: 'Archived' };
  return { kind: 'active', word: 'Active' };
}

/** "5 activities · 5 live". @param {number} count @param {number} live */
export const activitiesWords = (count, live) => `${count} activit${count === 1 ? 'y' : 'ies'} · ${live} live`;

/** "10 Nov 2026", or "Never". @param {string | null | undefined} date */
export const lastLiveWords = (date) => (date ? dayWords(date) || date : 'Never');

/** The avatar: the name's first letter and one of two tones, by the row's place. @param {string} name @param {number} index */
export function avatarOf(name, index) {
  const letter = String(name ?? '').trim().charAt(0).toUpperCase();
  return { letter: letter || '?', tone: index % 2 === 0 ? 1 : 2 };
}

/** "2 clients". @param {number} count */
export const clientCount = (count) => `${count} client${count === 1 ? '' : 's'}`;

/**
 * The rows the search and the filters leave, in their order. `status` is '' (all), 'active' (not archived, a live one too), 'live' or 'archived'.
 * @template {{ client: any, liveNow: boolean, archived: boolean }} R
 * @param {R[]} rows @param {{ query: string, industry: string, status: string }} filters @returns {R[]}
 */
export function filterRows(rows, { query, industry, status }) {
  const words = String(query ?? '').trim().toLowerCase();
  return rows.filter((row) => {
    const { client } = row;
    if (industry && officialIndustry(cleanTag(client.industry)) !== industry) return false;
    if (status === 'live' && !row.liveNow) return false;
    if (status === 'archived' && !row.archived) return false;
    if (status === 'active' && row.archived) return false;
    if (!words) return true;
    return [client.name, client.slug, client.industry, client.region].some((value) => String(value ?? '').toLowerCase().includes(words));
  });
}

/** The Industry field's choices: the six, and the client's own word when it is not one of them. @param {string | null | undefined} current */
export function industryChoices(current) {
  const own = cleanTag(current);
  return own && !INDUSTRIES.includes(own) ? [...INDUSTRIES, own] : [...INDUSTRIES];
}
