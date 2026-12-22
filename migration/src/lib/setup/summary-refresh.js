// Refresh summaries (Prompt 77, Setup's Restore a backup card): a session's summary (PMSSessionSummary) is made from its answers, and one made on a new
// site before the answers were restored holds the old, empty numbers, which Restore, as it never overwrites, leaves as they are. This rebuilds the
// summary of every ended session that has answers on this site, from those answers, with the dashboard's own builder (rebuildSummaries in
// lib/admin/session-summaries.js), and replaces the stored row. It keeps who the old summary says ran the session. It writes no other list, not
// even an audit line, and nothing for a session without answers here. A site owner's or a Super admin's. Plain JS with no DOM; only Setup imports it.
import { can } from '../access/can.js';
import { rebuildSummaries } from '../admin/session-summaries.js';

/** Whether this person may refresh: a site owner, or a Super admin. @param {any} access */
export const mayRefresh = (access) => Boolean(access) && can(access, 'roles.global', {});

/** The one question before it writes. */
export const refreshQuestion = () => ({
  title: 'Refresh the summaries?',
  lead: 'For each ended session that has answers on this site, it counts the answers again and replaces the stored summary, which the dashboard reads. The answers are only read. No other list is written. You can press Stop, and press it again later.',
  confirm: 'Refresh summaries',
});

/** The ids of the ended sessions that have an answer item here: the sessions, then the answers' session column, in pages. Reads only. */
async function sessionsWithAnswers({ data, staff }, signal) {
  const [sessions] = await data.readLists([{ list: 'sessions' }]);
  const answered = new Set();
  await staff.readListPages('responses', { columns: ['sessionId'], top: 5000, signal, onPage: (/** @type {any[]} */ records) => { for (const record of records) answered.add(String(record.sessionId)); } });
  return sessions.filter((/** @type {any} */ session) => session.status === 'completed' && answered.has(String(session.id))).map((/** @type {any} */ session) => String(session.id)).sort();
}

/**
 * Rebuilds and replaces the summaries, one session after another. Never throws: { ok, stopped, written, of, failed, words }.
 * @param {{ data: any, staff: any, access: any }} doors the data layer's two doors, and who is signed in
 * @param {{ signal?: AbortSignal | null, onProgress?: (step: { done: number, total: number }) => void }} [options]
 */
export async function refreshSummaries({ data, staff, access }, { signal = null, onProgress = () => {} } = {}) {
  const failed = /** @type {string[]} */ ([]);
  let written = 0;
  let ids = /** @type {string[]} */ ([]);
  const end = (/** @type {string} */ words, stopped = false) => ({ ok: !stopped && failed.length === 0 && written === ids.length && !/^(Could not|Only)/.test(words), stopped, written, of: ids.length, failed, words });
  if (!mayRefresh(access)) return end('Only a site owner or a Super admin refreshes the summaries. Nothing was read or changed.');
  let startMonth;
  const ranBy = new Map();
  try {
    ids = await sessionsWithAnswers({ data, staff }, signal);
    startMonth = Number((await data.getAppSettings())?.fiscalYearStartMonth) || undefined;
    for (const row of await data.readSessionSummaries()) ranBy.set(String(row.id), row.summaryJson?.facilitator ?? '');
  } catch (cause) {
    ids = [];
    return end(`Could not read the sessions and their answers: ${/** @type {Error} */ (cause).message} Nothing was changed.`);
  }
  if (!ids.length) return end('No ended session has answers on this site: there is no summary to refresh.');
  let done = 0;
  onProgress({ done, total: ids.length });
  for (const id of ids) {
    if (signal?.aborted) break;
    const result = await rebuildSummaries([id], { writtenBy: ranBy.get(id) || access.person?.name || '', startMonth });
    written += result.written;
    failed.push(...result.failed);
    done += 1;
    onProgress({ done, total: ids.length });
  }
  const stopped = done < ids.length;
  return end(`${stopped ? 'Stopped. ' : ''}Refreshed ${written} of ${ids.length} ${ids.length === 1 ? 'summary' : 'summaries'}.${failed.length ? ` ${failed.length} could not be refreshed: ${failed.slice(0, 5).join(', ')}${failed.length > 5 ? ', and more' : ''}. Press it again.` : ''} The dashboard reads the new numbers.`, stopped);
}
