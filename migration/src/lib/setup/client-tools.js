// Setup's Clients tools (Prompt 50, Phase C): their reads and writes, composed from the data service's own calls (no new name there: every page carries
// lib/data). The index of every client with its counts in two requests (one $batch, and the answer items' keys); a client deleted for good, children
// first: each of its sessions through Results' own Delete session (lib/setup/session-tools.js, lib/admin/session-delete.js), then its answer options,
// questions and activities, the picture files that are its own (lib/setup/clients-browser.js ownPictures, removed through removeClientAsset, to the site's recycle bin), and the client item last, so a
// delete that stops part way leaves the client in Clients, where it can be deleted again. The live client is refused; numbers that changed since the
// preview stop the run before anything is deleted. `data` is the data service, or a test's stand-in (scripts/test-setup-clients.js). Only the Setup
// page imports it.
import * as dataService from '../data/dataService.js';
import { INDEX_TOP } from '../common/paging.js';
import { livePointer } from '../admin/today-sessions.js';
import { isHeldLive } from '../schema/live-rule.js';
import { clientRows, clientWords, liveClientWords, ownPictures } from './clients-browser.js';
import { previewSessionDelete, runSessionDelete } from './session-tools.js';

/** How many ids one filtered read names. */
const GROUP = 20;

const plural = (/** @type {number} */ count, /** @type {string} */ one) => `${count} ${count === 1 ? one : `${one}s`}`;

/** The client of the session that went live last (Prompt 72, Phase 2: from the sessions' own rows; Phase 5 marks every live one): none when no session is live. @param {any[]} _settings @param {any[]} sessions */
function liveClientOf(_settings, sessions) {
  return String(livePointer(null, sessions).activeClientId ?? '');
}

/** The items of `list` whose `field` is one of `values`, read GROUP values at a time. @param {any} data @param {string} list @param {string} field @param {string[]} values */
async function keysOf(data, list, field, values) {
  const found = [];
  for (let at = 0; at < values.length; at += GROUP) found.push(...(await data.listItemKeys(list, { [field]: values.slice(at, at + GROUP) })));
  return found;
}

/**
 * Every client as a row of Clients (lib/setup/clients-browser.js clientRows), and the clients as read: the clients, the sessions' clients, the
 * activities, the answer options' questions and pictures, the iPads' clients and the settings item in one request (a $batch on SharePoint), and the
 * answer items' keys in one more.
 * @param {{ data?: any }} [options]
 */
export async function readClientsIndex({ data = dataService } = {}) {
  const [[clients, sessions, sections, options, tracks, settings], answers] = await Promise.all([
    data.readLists([
      { list: 'clients' },
      { list: 'sessions', columns: ['clientId', 'isLive', 'liveSince', 'liveUntil'], top: INDEX_TOP },
      { list: 'sections', columns: ['clientId', 'questionIds'], top: INDEX_TOP },
      { list: 'options', columns: ['questionId', 'imageUrl'], top: INDEX_TOP },
      { list: 'tracks', columns: ['clientId'], top: INDEX_TOP },
      { list: 'appsettings' },
    ]),
    data.listItemKeys('responses'),
  ]);
  const liveClientId = liveClientOf(settings, sessions);
  const answerIds = answers.map((/** @type {{ id: string }} */ item) => item.id);
  return { rows: clientRows({ clients, sessions, sections, options, tracks, answerIds, liveClientId }), clients, liveClientId };
}

/**
 * What deleting the clients `ids` would remove, read now; it writes nothing. Each client's plan: its sessions (Results' own plan of each),
 * its activities, their questions and answer options, and its own pictures; the totals and the words; and the
 * refusal of the live client, in words. A client already gone is left out.
 * @param {string[]} ids @param {{ data?: any }} [options]
 */
export async function previewClientDelete(ids, { data = dataService } = {}) {
  const [clients, sessions, sections, questions, options, settings] = await data.readLists([
    { list: 'clients' },
    { list: 'sessions', columns: ['clientId', 'status', 'isLive', 'liveSince', 'liveUntil'], top: INDEX_TOP },
    { list: 'sections', columns: ['clientId', 'questionIds'], top: INDEX_TOP },
    { list: 'questions', columns: ['sectionId'], top: INDEX_TOP },
    { list: 'options', columns: ['questionId', 'imageUrl'], top: INDEX_TOP },
    { list: 'appsettings' },
  ]);
  const wanted = new Set(ids);
  const going = clients.filter((/** @type {{ id: string }} */ client) => wanted.has(client.id));
  // (Prompt 72: a client is live while any session of its own says so on its row, left open included; several clients can be.)
  const liveClients = new Set(sessions.filter((/** @type {any} */ session) => isHeldLive(session)).map((/** @type {any} */ session) => session.clientId));
  const live = going.find((/** @type {{ id: string }} */ client) => liveClients.has(client.id));
  // (A question another client's activity, or a shared one, also names is not this client's to delete; nor is its answer option's picture.)
  const staying = sections.filter((/** @type {{ clientId?: string }} */ section) => !wanted.has(String(section.clientId ?? '')));
  const kept = new Set(staying.flatMap((/** @type {{ questionIds?: string[] }} */ section) => section.questionIds ?? []));
  const questionsOf = new Map(going.map((/** @type {{ id: string }} */ client) => {
    const own = new Set(sections.filter((/** @type {{ clientId?: string }} */ section) => section.clientId === client.id).map((/** @type {{ id: string }} */ section) => section.id));
    const named = sections.filter((/** @type {{ id: string }} */ section) => own.has(section.id)).flatMap((/** @type {{ questionIds?: string[] }} */ section) => section.questionIds ?? []);
    const pointing = questions.filter((/** @type {{ sectionId?: string }} */ question) => own.has(String(question.sectionId ?? ''))).map((/** @type {{ id: string }} */ question) => question.id);
    return [client.id, [...new Set([...named, ...pointing])].filter((id) => !kept.has(id))];
  }));
  const allGoing = new Set([...questionsOf.values()].flat());
  const plans = [];
  for (const client of going) {
    const questionIds = questionsOf.get(client.id) ?? [];
    const asked = new Set(questionIds);
    const sessionIds = sessions.filter((/** @type {{ clientId: string }} */ session) => session.clientId === client.id).map((/** @type {{ id: string }} */ session) => session.id);
    const pictures = ownPictures({
      client,
      options: options.filter((/** @type {{ questionId: string }} */ option) => asked.has(option.questionId)),
      others: clients.filter((/** @type {{ id: string }} */ other) => !wanted.has(other.id)),
      otherOptions: options.filter((/** @type {{ questionId: string }} */ option) => !allGoing.has(option.questionId)),
    });
    const sessionPreview = await previewSessionDelete(sessionIds, { data });
    plans.push({
      id: client.id, name: String(client.name || client.id), sessions: sessionPreview, questionIds, pictures,
      options: await keysOf(data, 'options', 'questionId', questionIds),
      questions: await keysOf(data, 'questions', 'id', questionIds),
      sections: await data.listItemKeys('sections', { clientId: client.id }),
      client: await data.listItemKeys('clients', { id: client.id }),
    });
  }
  // (A picture two of the clients share is removed once.)
  const seen = new Set();
  for (const plan of plans) plan.pictures = plan.pictures.filter((url) => !seen.has(url) && seen.add(url));
  const sum = (/** @type {(plan: any) => number} */ pick) => plans.reduce((total, plan) => total + pick(plan), 0);
  const totals = {
    clients: plans.length,
    sessions: sum((plan) => plan.sessions.totals.sessions),
    answers: sum((plan) => plan.sessions.totals.answers),
    ipads: sum((plan) => plan.sessions.totals.ipads),
    codes: sum((plan) => plan.sessions.totals.codes),
    activities: sum((plan) => plan.sections.length),
    questions: sum((plan) => plan.questions.length),
    options: sum((plan) => plan.options.length),
    pictures: sum((plan) => plan.pictures.length),
  };
  const items = sum((plan) => plan.sessions.totals.items + plan.options.length + plan.questions.length
    + plan.sections.length + plan.pictures.length + plan.client.length);
  return { plans, count: plans.length, words: clientWords(totals), refused: live ? liveClientWords(String(live.name || live.id)) : '', totals: { ...totals, items } };
}

const sameTotals = (/** @type {Record<string, number>} */ a, /** @type {Record<string, number>} */ b) => Object.keys(a).every((key) => a[key] === b[key]);

/** What a run that stopped part way says. @param {number} left items @param {number} clients still in Clients */
const stoppedWords = (left, clients) => `Stopped: ${plural(left, 'item')} ${left === 1 ? 'is' : 'are'} left. ${plural(clients, 'client')} ${clients === 1 ? 'stays' : 'stay'} in Clients: press Run again to delete what is left.`;
/** An account that may not delete in a list (403). @param {string} title */
const refusedWords = (title) => `Your account may not delete items in ${title}, so the delete stopped there. Ask a site owner for Contribute on that list, then press Run again. What is left stays in Clients.`;

/**
 * Deletes the clients of a preview for good, one after another, children first (see the top of this file). It reads everything again first and
 * refuses the live client, and numbers that are not the ones the person saw ('changed'), before anything is deleted. It stops at the first list where
 * something could not be deleted ('refused' for a 403, naming the list; 'stopped' for Stop or failures), and the client item goes only when everything
 * else of it is gone. Resolves to { state, words, deleted: ids }.
 * @param {Awaited<ReturnType<typeof previewClientDelete>>} preview
 * @param {{ data?: any, signal?: AbortSignal | null, onProgress?: (step: { done: number, total: number }) => void, gapMs?: number | null, concurrency?: number }} [options]
 * @returns {Promise<{ state: 'done' | 'stopped' | 'refused' | 'changed', words: string, deleted: string[] }>}
 */
export async function runClientDelete(preview, { data = dataService, signal = null, onProgress = () => {}, gapMs = null, concurrency } = {}) {
  /** @type {string[]} */
  const deleted = [];
  const now = await previewClientDelete(preview.plans.map((plan) => plan.id), { data });
  if (now.refused) return { state: 'refused', words: now.refused, deleted };
  if (!sameTotals(preview.totals, now.totals)) return { state: 'changed', words: `Something changed while this was open: there are now ${now.words}. Check the numbers, then type the phrase again.`, deleted };
  const total = now.totals.items;
  let done = 0;
  const step = () => { done += 1; onProgress({ done, total }); };
  const pace = { gapMs, signal, ...(concurrency ? { concurrency } : {}) };
  onProgress({ done, total });
  /** Deletes `found` in `list`; the title of a list that refused (403), 'stopped' when something is left, or '' when all went. */
  const remove = async (/** @type {string} */ list, /** @type {{ key: unknown }[]} */ found) => {
    if (found.length === 0) return '';
    const { results } = await data.runPaced(found, async (/** @type {{ key: unknown }} */ item) => { await data.deleteByKey(list, item.key); step(); }, pace);
    if (results.some((result) => result && !result.ok && /** @type {any} */ (result).error?.status === 403)) return data.sharePointListTitles()[list];
    return results.every((result) => result?.ok) ? '' : 'stopped';
  };
  for (const [at, plan] of now.plans.entries()) {
    const waiting = now.plans.length - at;
    const halt = (/** @type {string} */ why) => (why === 'stopped'
      ? { state: /** @type {const} */ ('stopped'), words: stoppedWords(total - done, waiting), deleted }
      : { state: /** @type {const} */ ('refused'), words: refusedWords(why), deleted });
    if (signal?.aborted) return halt('stopped');
    const before = done;
    const sessions = await runSessionDelete(plan.sessions, { data, signal, gapMs, concurrency, onProgress: (inner) => { done = before + inner.done; onProgress({ done, total }); } });
    if (sessions.state === 'refused') return { state: 'refused', words: sessions.words.replace('stays in Sessions', 'stays in Clients'), deleted };
    if (sessions.state === 'changed') return { state: 'changed', words: sessions.words, deleted };
    if (sessions.state !== 'done') return halt('stopped');
    done = before + plan.sessions.totals.items;
    for (const list of /** @type {const} */ (['options', 'questions', 'sections'])) {
      const why = await remove(list, plan[list]);
      if (why) return halt(why);
    }
    if (signal?.aborted) return halt('stopped');
    // (removeClientAsset never throws: a file already gone, or one it may not remove, stays a file in the library and is not a reason to keep the client.)
    const { results } = await data.runPaced(plan.pictures, async (/** @type {string} */ url) => { await data.removeClientAsset(url); step(); }, pace);
    if (!results.every((result) => result?.ok)) return halt('stopped');
    const why = await remove('clients', plan.client);
    if (why) return halt(why);
    deleted.push(plan.id);
  }
  return { state: 'done', words: `Deleted ${now.words}. Nothing is left.`, deleted };
}
