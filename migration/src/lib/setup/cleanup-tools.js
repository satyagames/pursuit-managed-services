// Setup's Cleanup tools (Prompt 50, Phase C): the orphans scan and Delete orphans, composed from the data service's own calls (no new name there).
// The scan reads only: every list a rule names (the id and the field it points by) and the settings item in one request (a $batch on SharePoint),
// then the answer items of the sessions that are gone, by session, grouped (lib/setup/orphans.js holds the rules). The delete scans again first and
// refuses a scan that differs ('changed'), then removes each list's orphans in the rules' order, children first, paced, with Stop; a guest's
// picture file goes before the guest's row (a face is personal data). It stops at the first list that refused (403), naming it. `data` is the data
// service, or a test's stand-in (scripts/test-setup-orphans.js). Only the Setup page imports it.
import * as dataService from '../data/dataService.js';
import { INDEX_TOP } from '../common/paging.js';
import { livePointer } from '../admin/today-sessions.js';
import { ORPHAN_RULES, findOrphans, orphanWords } from './orphans.js';

/** How many ids one filtered read names. */
const GROUP = 20;
/** The columns the scan reads of a list, where its rule's field is not all (an id is always read). */
const COLUMNS = Object.freeze({ sections: ['clientId', 'questionIds'], sessionsummary: ['clientId'], sessions: ['clientId', 'isLive', 'liveSince', 'liveUntil'] });

const plural = (/** @type {number} */ count, /** @type {string} */ one) => `${count} ${count === 1 ? one : `${one}s`}`;

/** The items of `list` whose `field` is one of `values`, read GROUP values at a time. @param {any} data @param {string} list @param {string} field @param {string[]} values */
async function keysOf(data, list, field, values) {
  const found = [];
  for (let at = 0; at < values.length; at += GROUP) found.push(...(await data.listItemKeys(list, { [field]: values.slice(at, at + GROUP) })));
  return found;
}

/**
 * The orphans of the site, read now; it writes nothing. Resolves to the scan (lists, goneSessions, count), its words and the summary as `words`.
 * @param {{ data?: any }} [options]
 */
export async function scanOrphans({ data = dataService } = {}) {
  const read = ORPHAN_RULES.filter((rule) => rule.list !== 'responses');
  const answers = await data.readLists([
    { list: 'clients', columns: ['name'], top: INDEX_TOP },
    ...read.map((rule) => ({ list: rule.list, columns: COLUMNS[rule.list] ?? [rule.field], top: INDEX_TOP })),
    { list: 'appsettings' },
  ]);
  /** @type {Record<string, any[]>} */
  const index = { clients: answers[0] };
  read.forEach((rule, at) => { index[rule.list] = answers[at + 1]; });
  const liveSessionId = String(livePointer(null, index.sessions ?? []).activeSessionId ?? ''); // (Prompt 72, Phase 2: by the sessions' own rows)
  const found = findOrphans(index, { liveSessionId });
  // (The answer items are read by the gone sessions' ids, so each one found is an orphan.)
  const responses = await keysOf(data, 'responses', 'sessionId', found.goneSessions);
  found.lists.responses = responses.map((/** @type {{ id: string }} */ item) => item.id);
  found.count += responses.length;
  const words = orphanWords(found);
  return { ...found, words: words.summary, shown: words.lists, refused: '', responseKeys: responses };
}

const sameScan = (/** @type {Record<string, string[]>} */ a, /** @type {Record<string, string[]>} */ b) => ORPHAN_RULES.every(({ list }) => {
  const left = [...(a[list] ?? [])].sort();
  const right = [...(b[list] ?? [])].sort();
  return left.length === right.length && left.every((id, at) => id === right[at]);
});

/**
 * Deletes the orphans of a scan, list by list in the rules' order (see the top of this file). Resolves to { state, words, done }.
 * @param {Awaited<ReturnType<typeof scanOrphans>>} preview
 * @param {{ data?: any, signal?: AbortSignal | null, onProgress?: (step: { done: number, total: number }) => void, gapMs?: number | null, concurrency?: number }} [options]
 * @returns {Promise<{ state: 'done' | 'stopped' | 'refused' | 'changed', words: string, done: number }>}
 */
export async function runOrphanDelete(preview, { data = dataService, signal = null, onProgress = () => {}, gapMs = null, concurrency } = {}) {
  const now = await scanOrphans({ data });
  if (!sameScan(preview.lists, now.lists)) return { state: 'changed', done: 0, words: `Something changed while this was open: there are now ${now.words}. Check the numbers, then type the phrase again.` };
  const total = now.count;
  let done = 0;
  const pace = { gapMs, signal, ...(concurrency ? { concurrency } : {}) };
  onProgress({ done, total });
  const stopped = () => ({ state: /** @type {const} */ ('stopped'), done, words: `Stopped: ${plural(total - done, 'orphan')} ${total - done === 1 ? 'is' : 'are'} left. Press Run again to delete what is left.` });
  for (const rule of ORPHAN_RULES) {
    const ids = now.lists[rule.list] ?? [];
    if (ids.length === 0) continue;
    if (signal?.aborted) return stopped();
    const found = rule.list === 'responses' ? now.responseKeys : await keysOf(data, rule.list, 'id', ids);
    if (rule.list === 'visitorroster') {
      const faces = found.filter((/** @type {{ pictureUrl?: string }} */ guest) => guest.pictureUrl);
      let failed = 0;
      await data.runPaced(faces, async (/** @type {{ id: string, pictureUrl: string }} */ guest) => {
        const gone = await data.removeGuestPicture(guest.pictureUrl, guest);
        if (!gone.removed && !gone.missing) failed += 1;
      }, pace);
      if (failed > 0 || signal?.aborted) return stopped();
    }
    const { results } = await data.runPaced(found, async (/** @type {{ key: unknown }} */ item) => {
      await data.deleteByKey(rule.list, item.key);
      done += 1;
      onProgress({ done, total });
    }, pace);
    if (results.some((result) => result && !result.ok && /** @type {any} */ (result).error?.status === 403)) {
      const title = data.sharePointListTitles()[rule.list];
      return { state: 'refused', done, words: `Your account may not delete items in ${title}, so the delete stopped there. Ask a site owner for Contribute on that list, then press Run again.` };
    }
    if (!results.every((result) => result?.ok)) return stopped();
  }
  return { state: 'done', done, words: `Deleted ${plural(total, 'orphan')}. Nothing is left.` };
}
