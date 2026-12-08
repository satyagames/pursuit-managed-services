// Setup's Backup reads (Prompt 50, Phase D), composed from the data service's own calls (no new name there): the content lists in one request (a
// $batch on SharePoint; a list of more than a page follows by its link), and, when "Include answers" is on, the iPads in the same request and each
// session's answer items (listSessionParticipants: one read a session, by its indexed SessionId, in the shape saveParticipantResponses takes). It reads
// only. The rules and the file are lib/setup/backup.js. `data` is the data service, or a test's stand-in (scripts/test-setup-backup.js). Only the Setup
// page imports it.
import * as dataService from '../data/dataService.js';
import { INDEX_TOP } from '../common/paging.js';
import { BACKUP_LISTS } from './backup.js';

/**
 * Reads what a backup holds. Resolves to { state: 'done', backup: { version: 1, data }, counts } or, when Stop was pressed, { state: 'stopped',
 * backup: null }. Progress counts reads: the lists' request, then one a session for the answers.
 * @param {{ data?: any, includeAnswers?: boolean, signal?: AbortSignal | null, onProgress?: (step: { done: number, total: number }) => void }} [options]
 * @returns {Promise<{ state: 'done', backup: { version: 1, data: Record<string, any[]> }, counts: Record<string, number> } | { state: 'stopped', backup: null, counts: null }>}
 */
export async function takeBackup({ data = dataService, includeAnswers = true, signal = null, onProgress = () => {} } = {}) {
  const stopped = /** @type {const} */ ({ state: 'stopped', backup: null, counts: null });
  if (signal?.aborted) return stopped;
  const lists = [...BACKUP_LISTS.content, ...(includeAnswers ? ['tracks'] : [])];
  onProgress({ done: 0, total: 1 });
  const read = await data.readLists(lists.map((list) => ({ list, top: INDEX_TOP })));
  /** @type {Record<string, any[]>} */
  const found = {};
  lists.forEach((list, at) => { found[list] = read[at]; });
  if (includeAnswers) {
    const sessions = found.sessions.map((/** @type {{ id: string }} */ session) => session.id);
    const total = 1 + sessions.length;
    onProgress({ done: 1, total });
    found.responses = [];
    for (const [at, sessionId] of sessions.entries()) {
      if (signal?.aborted) return stopped;
      let cursor = null;
      do {
        const page = await data.listSessionParticipants(sessionId, { pageSize: 200, cursor });
        found.responses.push(...page.items);
        cursor = page.next;
      } while (cursor);
      onProgress({ done: at + 2, total });
    }
  } else {
    onProgress({ done: 1, total: 1 });
  }
  if (signal?.aborted) return stopped;
  const order = [...BACKUP_LISTS.content, ...(includeAnswers ? BACKUP_LISTS.answers : [])];
  const backup = { version: /** @type {1} */ (1), data: Object.fromEntries(order.map((list) => [list, found[list]])) };
  return { state: 'done', backup, counts: Object.fromEntries(order.map((list) => [list, found[list].length])) };
}
