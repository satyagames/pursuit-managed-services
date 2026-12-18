// Setup's Sessions tools (Prompt 50, Phase B): their reads and writes, composed from the data service's own calls (every page carries lib/data, so a new
// name there would add to the participant page: none is added). The index of every session in one request; the counts of a page of rows in grouped reads
// (iPads and guest codes in one $batch, the answer items in one read, for up to COUNT_GROUP sessions: never one read a session); deleting sessions
// through Results' own Delete session (lib/admin/session-delete.js: imported, not copied), one after another, with the recheck it makes before each
// session, Stop between and within them, and words for a stop, a refusal (403) and a change; clearing the live session (the settings item stays); and
// the unused guest codes of ended sessions marked used and expired, as Go live and End session do (nothing deleted). `data` is the data service, or a
// test's stand-in (scripts/test-setup-sessions.js). Only the Setup page imports it.
import * as dataService from '../data/dataService.js';
import { INDEX_TOP } from '../common/paging.js';
import { livePointer } from '../admin/today-sessions.js';
import { DELETE_SESSION, countsText, deleteSessionData, planSessionDelete } from '../admin/session-delete.js';
import { previewWords } from './destructive.js';
import { countsFrom } from './sessions-browser.js';

/** The columns a row of the browser shows and filters by. */
const SESSION_COLUMNS = Object.freeze(['clientId', 'date', 'status', 'title', 'startTime', 'isLive', 'liveSince', 'liveUntil']);
/** How many sessions one grouped read of their counts names (each id is about 40 characters of the address). */
const COUNT_GROUP = 20;

const plural = (/** @type {number} */ count, /** @type {string} */ one) => `${count} ${count === 1 ? one : `${one}s`}`;

/**
 * Every session (its index columns), the clients' names and the live session's id: one request (a $batch on SharePoint).
 * @param {{ data?: any }} [options]
 */
export async function readSessionsIndex({ data = dataService } = {}) {
  const [sessions, clients, settings] = await data.readLists([
    { list: 'sessions', columns: SESSION_COLUMNS, top: INDEX_TOP },
    { list: 'clients', columns: ['name', 'status'] },
    { list: 'appsettings' },
  ]);
  const live = settings.find((/** @type {{ id: string }} */ item) => item.id === 'default');
  // (Prompt 72, Phase 2: live is the session's own row. Until Phase 5's Live sessions card this index marks one: the one that went live last.)
  return { sessions, clients, liveId: String(livePointer(null, sessions).activeSessionId ?? ''), settings: live ?? null };
}

/**
 * The counts of the sessions `ids` (lib/setup/sessions-browser.js countsFrom): for each group of COUNT_GROUP, their iPads and guest codes in one
 * $batch and their answer items in one read.
 * @param {string[]} ids @param {{ data?: any }} [options]
 */
export async function readSessionCounts(ids, { data = dataService } = {}) {
  const tracks = [];
  const codes = [];
  const answerIds = [];
  for (let at = 0; at < ids.length; at += COUNT_GROUP) {
    const group = ids.slice(at, at + COUNT_GROUP);
    const [[visits, guestCodes], answers] = await Promise.all([
      data.readLists([
        { list: 'tracks', where: { sessionId: group }, columns: ['sessionId', 'createdAt', 'lastResumedAt', 'restartedAt'], top: INDEX_TOP },
        { list: 'qrtokens', where: { sessionId: group }, columns: ['sessionId', 'used'], top: INDEX_TOP },
      ]),
      data.listItemKeys('responses', { sessionId: group }),
    ]);
    tracks.push(...visits);
    codes.push(...guestCodes);
    answerIds.push(...answers.map((/** @type {{ id: string }} */ item) => item.id));
  }
  return countsFrom(ids, { tracks, codes, answerIds });
}

/**
 * What deleting the sessions `ids` would remove: Results' own plan of each (lib/admin/session-delete.js planSessionDelete), read one session after
 * another; the totals and the words; and the refusal of the live session, in Today's words. Reads only. A session already gone is left out.
 * @param {string[]} ids @param {{ data?: any }} [options]
 */
export async function previewSessionDelete(ids, { data = dataService } = {}) {
  const plans = [];
  for (const id of ids) plans.push({ id, ...(await planSessionDelete(id, { data })) });
  const kept = plans.filter((plan) => plan.exists);
  const totals = {
    sessions: kept.length,
    answers: kept.reduce((sum, plan) => sum + plan.counts.answers, 0),
    ipads: kept.reduce((sum, plan) => sum + plan.counts.ipads, 0),
    codes: kept.reduce((sum, plan) => sum + plan.counts.codes, 0),
    pictures: kept.reduce((sum, plan) => sum + plan.items.visitorroster.filter((/** @type {{ pictureUrl?: string }} */ guest) => guest.pictureUrl).length, 0),
  };
  return {
    plans: kept, count: kept.length, words: previewWords(totals), refused: kept.some((plan) => plan.live) ? DELETE_SESSION.live : '',
    totals: { ...totals, items: kept.reduce((sum, plan) => sum + plan.total, 0) },
  };
}

/** What a run that stopped part way says. @param {number} left items @param {number} sessions still in the list */
const stoppedWords = (left, sessions) => `Stopped: ${plural(left, 'item')} ${left === 1 ? 'is' : 'are'} left. ${plural(sessions, 'session')} ${sessions === 1 ? 'stays' : 'stay'} in Sessions: press Run again to delete what is left.`;
/** An account that may not delete in a list (403). @param {string} title */
const refusedWords = (title) => `Your account may not delete items in ${title}, so the delete stopped there. Ask a site owner for Contribute on that list, then press Run again. What is left stays in Sessions.`;

/**
 * Deletes the sessions of a preview, one after another, each through deleteSessionData() with the numbers the preview showed (it reads them again just
 * before it writes, and refuses others: 'changed'). Stops at the first session that could not be deleted whole ('refused' for a 403, 'stopped' for
 * Stop or failures), whose session item stays, so a new preview and run delete only what is left. Resolves to { state, words, deleted: ids }.
 * @param {Awaited<ReturnType<typeof previewSessionDelete>>} preview
 * @param {{ data?: any, signal?: AbortSignal | null, onProgress?: (step: { done: number, total: number }) => void, gapMs?: number | null, concurrency?: number }} [options]
 * @returns {Promise<{ state: 'done' | 'stopped' | 'refused' | 'changed', words: string, deleted: string[] }>}
 */
export async function runSessionDelete(preview, { data = dataService, signal = null, onProgress = () => {}, gapMs = null, concurrency } = {}) {
  // (Stop reaches inside a session's delete: its paced runs are handed the signal.)
  const paced = signal ? { ...data, runPaced: (/** @type {any[]} */ items, /** @type {any} */ worker, /** @type {any} */ options) => data.runPaced(items, worker, { ...options, signal }) } : data;
  const total = preview.totals.items;
  /** @type {string[]} */
  const deleted = [];
  let before = 0;
  for (const [at, plan] of preview.plans.entries()) {
    const waiting = preview.plans.length - at;
    if (signal?.aborted) return { state: 'stopped', words: stoppedWords(total - before, waiting), deleted };
    let done = 0;
    let result;
    try {
      result = await deleteSessionData(plan.id, {
        expected: plan.counts, data: paced, gapMs, ...(concurrency ? { concurrency } : {}),
        onProgress: (step) => { done = step.done; onProgress({ done: before + step.done, total }); },
      });
    } catch (cause) {
      const failure = /** @type {{ code?: string, counts?: any, message?: string }} */ (cause);
      if (failure.code === 'session-changed') return { state: 'changed', words: `Something changed while this was open: there are now ${countsText(failure.counts)}. Check the numbers, then type the phrase again.`, deleted };
      if (failure.code === 'session-live') return { state: 'refused', words: DELETE_SESSION.live, deleted };
      throw cause;
    }
    if (result.refused) return { state: 'refused', words: refusedWords(result.refused), deleted };
    if (result.left > 0) return { state: 'stopped', words: stoppedWords(total - before - done, waiting), deleted };
    deleted.push(plan.id);
    before += plan.total;
  }
  return { state: 'done', words: `Deleted ${preview.words}. Nothing is left.`, deleted };
}

/** Clear the live session: the settings item names none (ActiveSessionId and ActiveClientId empty); the item and the session stay. @param {{ data?: any }} [options] */
export const clearLiveSession = ({ data = dataService } = {}) => data.updateAppSettings({ activeSessionId: '', activeClientId: '' });

/**
 * The guest codes nobody scanned of the ended sessions (the live one never): the sessions' index and the codes' (session and Used only), in one request.
 * @param {{ data?: any }} [options]
 */
export async function previewExpiry({ data = dataService } = {}) {
  const [sessions, codes, settings] = await data.readLists([
    { list: 'sessions', columns: ['status'], top: INDEX_TOP },
    { list: 'qrtokens', columns: ['sessionId', 'used'], top: INDEX_TOP },
    { list: 'appsettings' },
  ]);
  const liveId = settings.find((/** @type {{ id: string }} */ item) => item.id === 'default')?.activeSessionId;
  const ended = new Set(sessions.filter((/** @type {{ id: string, status?: string }} */ session) => session.status === 'completed' && session.id !== liveId).map((/** @type {{ id: string }} */ session) => session.id));
  const waiting = codes.filter((/** @type {{ sessionId: string, used?: boolean }} */ code) => ended.has(code.sessionId) && !code.used);
  const count = new Set(waiting.map((code) => code.sessionId)).size;
  return {
    codes: waiting, sessions: count, count: waiting.length, refused: '',
    words: waiting.length ? `${plural(waiting.length, 'unused guest code')} of ${plural(count, 'ended session')}.` : 'Every guest code of an ended session is used or expired.',
  };
}

/**
 * Marks the codes of a preview used and expired (`ExpiredAt` now), paced; Stop leaves the rest as they were. Resolves to { state, words, done }.
 * @param {Awaited<ReturnType<typeof previewExpiry>>} preview
 * @param {{ data?: any, signal?: AbortSignal | null, onProgress?: (step: { done: number, total: number }) => void, gapMs?: number | null }} [options]
 * @returns {Promise<{ state: 'done' | 'stopped', words: string, done: number }>}
 */
export async function expireCodes(preview, { data = dataService, signal = null, onProgress = () => {}, gapMs = null } = {}) {
  const expiredAt = new Date().toISOString();
  const total = preview.codes.length;
  let done = 0;
  onProgress({ done, total });
  const { results } = await data.runPaced(preview.codes, async (/** @type {{ id: string }} */ code) => {
    await data.updateQrToken(code.id, { used: true, expiredAt });
    done += 1;
    onProgress({ done, total });
  }, { gapMs, signal });
  const left = total - results.filter((result) => result?.ok).length;
  if (left > 0) return { state: 'stopped', done, words: `Stopped: ${plural(done, 'guest code')} expired, ${left} left as they were. Press Run again to expire the rest.` };
  return { state: 'done', done, words: `Expired ${plural(done, 'guest code')}. Nothing was deleted.` };
}
