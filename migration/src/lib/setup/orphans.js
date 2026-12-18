// Setup's Cleanup (Prompt 50, Phase C), as plain rules: which items are orphans, items that point to a session, client, activity or question that no
// longer exists, one rule per list, children before parents (the order they are deleted in); the lists that name a session or a client and are kept on
// purpose, with why; and the words. The lists a session delete owns and keeps (lib/admin/session-delete.js) are the source of what points where:
// scripts/test-setup-orphans.js fails if a list with a session or client column is in neither ORPHAN_RULES nor ORPHAN_KEPT. It reads nothing. No DOM.
// Only the Setup page imports it.
import { KEPT } from '../admin/session-delete.js';

/** What each rule's items are called, one and many. */
const word = (/** @type {string} */ one, many = `${one}s`) => Object.freeze({ one, many });

/**
 * One rule per list, in the order Delete orphans removes them: an item of `list` is an orphan when its `field` names a `parent` that is not there
 * (a session, a client, an activity or a question), or one that is an orphan itself. `heading` names the list in Cleanup's table.
 */
export const ORPHAN_RULES = Object.freeze([
  Object.freeze({ list: 'responses', field: 'sessionId', parent: 'sessions', what: word('answer'), heading: 'Answers' }),
  Object.freeze({ list: 'uservisitlogs', field: 'sessionId', parent: 'sessions', what: word('visit log entry', 'visit log entries'), heading: 'Visit log' }),
  Object.freeze({ list: 'tracks', field: 'sessionId', parent: 'sessions', what: word('iPad'), heading: 'iPads' }),
  Object.freeze({ list: 'visitorroster', field: 'sessionId', parent: 'sessions', what: word('guest'), heading: 'Guest list' }),
  Object.freeze({ list: 'qrtokens', field: 'sessionId', parent: 'sessions', what: word('guest code'), heading: 'Guest codes' }),
  // (A session's summary for the dashboard is keyed by its session's id.)
  Object.freeze({ list: 'sessionsummary', field: 'id', parent: 'sessions', what: word('dashboard summary', 'dashboard summaries'), heading: 'Dashboard summaries' }),
  Object.freeze({ list: 'sessions', field: 'clientId', parent: 'clients', what: word('session'), heading: 'Sessions' }),
  Object.freeze({ list: 'options', field: 'questionId', parent: 'questions', what: word('answer option'), heading: 'Answer options' }),
  Object.freeze({ list: 'questions', field: 'sectionId', parent: 'sections', what: word('question'), heading: 'Questions' }),
  Object.freeze({ list: 'sections', field: 'clientId', parent: 'clients', what: word('activity', 'activities'), heading: 'Activities' }),
]);

/** The lists that name a session or a client and are never scanned, and why: a session delete's own (KEPT), and their client columns. */
export const ORPHAN_KEPT = Object.freeze([
  ...KEPT,
  Object.freeze({ list: 'appsettings', field: 'activeClientId', why: 'Until version 13 it named the live client. Live is on the session\'s own row now: nothing reads it but Setup\'s check, and nothing writes it.' }),
  Object.freeze({ list: 'roleassignments', field: 'clientId', why: 'A role given for a client is access, not the client\'s data; a role for a deleted client matches nothing.' }),
  Object.freeze({ list: 'auditlog', field: 'clientId', why: 'The audit list only grows (decision J): its lines are kept whatever is deleted.' }),
]);

/** @typedef {Record<string, string[]>} OrphanLists the orphans' ids, by list, every list of ORPHAN_RULES named */

/**
 * The orphans of a site, from its items as read (each list's items with their id and the field its rule names; `responses` the answer items, else
 * none). Transitive: a question of an activity whose client is gone is an orphan too. A live session, and what is its, never is. An activity with no
 * client is shared, never an orphan; a question no activity names and whose activity is not given is left alone.
 * @param {Record<string, any[] | undefined>} index @param {{ liveSessionIds?: Iterable<string> }} [options] the sessions still marked live (Prompt 72: several can be)
 * @returns {{ lists: OrphanLists, goneSessions: string[], count: number }}
 */
export function findOrphans(index, { liveSessionIds = [] } = {}) {
  const live = new Set(liveSessionIds);
  const of = (/** @type {string} */ list) => index[list] ?? [];
  const ids = (/** @type {any[]} */ items) => items.map((item) => String(item.id));
  const clients = new Set(ids(of('clients')));
  const lostSections = of('sections').filter((section) => section.clientId && !clients.has(String(section.clientId)));
  const sections = new Set(ids(of('sections').filter((section) => !lostSections.includes(section))));
  const named = new Set(of('sections').filter((section) => sections.has(String(section.id))).flatMap((section) => section.questionIds ?? []));
  const lostQuestions = of('questions').filter((question) => question.sectionId && !sections.has(String(question.sectionId)) && !named.has(question.id));
  const questions = new Set(ids(of('questions').filter((question) => !lostQuestions.includes(question))));
  const lostOptions = of('options').filter((option) => option.questionId && !questions.has(String(option.questionId)));
  const lostSessions = of('sessions').filter((session) => !live.has(session.id) && !clients.has(String(session.clientId ?? '')));
  const sessions = new Set([...ids(of('sessions').filter((session) => !lostSessions.includes(session))), ...live]);
  const gone = (/** @type {unknown} */ id) => Boolean(id) && !sessions.has(String(id));
  /** @type {OrphanLists} */
  const lists = {};
  for (const rule of ORPHAN_RULES) {
    if (rule.parent === 'sessions') lists[rule.list] = ids(of(rule.list).filter((item) => gone(item[rule.field])));
  }
  lists.sessions = ids(lostSessions);
  lists.options = ids(lostOptions);
  lists.questions = ids(lostQuestions);
  lists.sections = ids(lostSections);
  const goneSessions = [...new Set([
    ...lists.sessions,
    ...lists.sessionsummary,
    ...['uservisitlogs', 'tracks', 'visitorroster', 'qrtokens', 'responses'].flatMap((list) => of(list).filter((item) => gone(item.sessionId)).map((item) => String(item.sessionId))),
  ])];
  return { lists, goneSessions, count: Object.values(lists).reduce((sum, found) => sum + found.length, 0) };
}

/** How many ids of each list the scan shows to look at. */
const SAMPLE = 5;

/**
 * The scan in words: the summary ("11 orphans: 1 visit log entry, 2 iPads, ...", the lists with none left out), and each list with orphans, its count
 * and a few ids.
 * @param {{ lists: OrphanLists, count: number }} found
 */
export function orphanWords(found) {
  const lists = ORPHAN_RULES.map((rule) => {
    const count = (found.lists[rule.list] ?? []).length;
    return { list: rule.list, what: count === 1 ? rule.what.one : rule.what.many, count, sample: (found.lists[rule.list] ?? []).slice(0, SAMPLE) };
  }).filter((entry) => entry.count > 0);
  const summary = found.count === 0
    ? 'No orphans: every item points to something that is there.'
    : `${found.count} ${found.count === 1 ? 'orphan' : 'orphans'}: ${lists.map((entry) => `${entry.count} ${entry.what}`).join(', ')}`;
  return { summary, lists };
}

/** Delete orphans' phrase: the site's list prefix (it is the widest tool), or words when the prefix is not known. @param {string | null | undefined} prefix */
export const orphanPhrase = (prefix) => (prefix ? String(prefix) : 'DELETE ORPHANS');
