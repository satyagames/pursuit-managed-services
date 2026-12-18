// Setup's "Sessions' own activities" (Prompt 52, Phase 3, the owner's decision 3): what brings the sessions of a site from before version 10 to
// "each session owns its activities", as a dry run that only reads (planOwnActivities, readOwnActivities) and a run (runOwnActivities), and the
// health check they feed ("Sessions without their own activities": lib/setup/setup-checks.js sessionsWithout, the Overview's line in overview.js).
//
// The rules, session by session:
//   - it owns an activity already (a row of PMSActivities carries its id): left as it is. So a second run changes nothing.
//   - it has not ended and has no answers: it is given its copy of its client's template (lib/admin/session-activities.js copyTemplateToSession),
//     and lists the copies. A client with no template has nothing to copy, and the dry run says what to do.
//   - it has ended, or has answers: it keeps the rows it names, because its answers point at them. A row no other session lists becomes its own
//     (its SessionId is written), after a copy of the row is left in the client's template, so that the client still has every activity for its
//     next session. A row another session lists too is shared: it stays as it is, in the template, and the dry run names the sessions.
// The columns themselves are added by Lists (Show the plan, Create), which also raises the version. The backup comes first: the run's gate
// (ownActivitiesGate) stays shut until one was downloaded in this visit. `data` is the data service, or a test's stand-in
// (scripts/test-setup-own-activities.js). No DOM. Only the Setup page imports it.
import * as dataService from '../data/dataService.js';
import { INDEX_TOP } from '../common/paging.js';
import { livePointer } from '../admin/today-sessions.js';
import { copyTemplateToSession, templateOf } from '../admin/session-activities.js';
import { DANGER } from './destructive.js';
import { sessionRows } from './sessions-browser.js';

const plural = (/** @type {number} */ count, /** @type {string} */ one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const activities = (/** @type {number} */ count) => plural(count, 'activity', 'activities');
const byOrder = (/** @type {any} */ a, /** @type {any} */ b) => (a.order ?? 0) - (b.order ?? 0);
const listed = (/** @type {string[]} */ names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** The words of the card and of its states. */
export const OWN_ACTIVITIES = Object.freeze({
  title: 'Sessions\' own activities',
  nothing: 'Nothing to do: every session that needs its own activities has them.',
  backup: DANGER.required.replace('This delete', 'This run'),
  dryRun: 'Check first: the run does what the check listed.',
  noTemplate: 'Its client has no activities to copy. Add them on the client\'s Activities page, then run this again.',
  owns: 'Has its own activities already: left as it is.',
  answeredSince: 'It has answers now, so it keeps the activities it names. Check again.',
});

/**
 * @typedef {{ id: string, name: string, clientId: string, action: 'copy' | 'keep' | 'skip' | 'none', words: string, copy: number, mark: string[],
 *   shared: { id: string, title: string, sessions: string[] }[] }} OwnRow
 * @typedef {{ rows: OwnRow[], totals: { copy: number, activities: number, mark: number, shared: number, none: number, skip: number }, changes: number, summary: string }} OwnPlan
 */

/**
 * The dry run, from what was read: for each session, what the run would do and what it leaves. Reads nothing.
 * @param {{ sessions: any[], clients: any[], sections: any[], answered: Iterable<string>, liveId?: string | null }} read `answered`: the ids of
 *   the sessions that have at least one answer item (asked only of sessions that have not ended and own nothing)
 * @returns {OwnPlan}
 */
export function planOwnActivities({ sessions, clients, sections, answered, liveId = null }) {
  const hasAnswers = new Set(answered);
  const names = new Map(sessionRows(sessions, clients, liveId).map((row) => [row.id, `${row.clientName}, ${row.title || row.when || row.id}`]));
  const owners = new Set(sections.map((section) => section.sessionId).filter(Boolean));
  const byId = new Map(sections.map((section) => [section.id, section]));
  const kindOf = (/** @type {any} */ session) => (owners.has(session.id) ? 'skip' : session.status === 'completed' || hasAnswers.has(session.id) ? 'keep' : 'copy');
  // (A session that takes a copy stops listing the template's rows, so it shares none of them afterwards.)
  const listers = sessions.filter((session) => kindOf(session) !== 'copy');
  /** @type {OwnRow[]} */
  const rows = sessions.map((session) => {
    const row = { id: String(session.id), name: names.get(session.id) ?? String(session.id), clientId: String(session.clientId ?? ''), copy: 0, mark: /** @type {string[]} */ ([]), shared: /** @type {OwnRow['shared']} */ ([]) };
    const kind = kindOf(session);
    if (kind === 'skip') return { ...row, action: 'skip', words: OWN_ACTIVITIES.owns };
    if (kind === 'copy') {
      const template = templateOf(sections).filter((section) => section.clientId === session.clientId);
      if (!template.length) return { ...row, action: 'none', words: OWN_ACTIVITIES.noTemplate };
      return { ...row, action: 'copy', copy: template.length, words: `Not ended, no answers: gets its own copy of ${activities(template.length)} from its client's template.` };
    }
    const named = (session.sectionIds ?? []).map((/** @type {string} */ id) => byId.get(id)).filter((/** @type {any} */ section) => section && !section.sessionId).sort(byOrder);
    for (const section of named) {
      const others = listers.filter((other) => other.id !== session.id && (other.sectionIds ?? []).includes(section.id));
      if (others.length) row.shared.push({ id: section.id, title: String(section.title ?? section.id), sessions: others.map((other) => names.get(other.id) ?? String(other.id)) });
      else row.mark.push(section.id);
    }
    const why = session.status === 'completed' ? 'Ended' : 'Has answers';
    const parts = [
      row.mark.length ? `${row.mark.length} become${row.mark.length === 1 ? 's' : ''} its own, and a copy of each stays in the client's template` : '',
      row.shared.length ? `${row.shared.length} ${row.shared.length === 1 ? 'is' : 'are'} shared and stay${row.shared.length === 1 ? 's' : ''} as ${row.shared.length === 1 ? 'it is' : 'they are'} (${row.shared.map((each) => `"${each.title}" with ${listed(each.sessions)}`).join('; ')})` : '',
    ].filter(Boolean);
    return { ...row, action: 'keep', words: named.length ? `${why}: keeps the ${activities(named.length)} it names. ${parts.join('; ')}.` : `${why}: names no activity of the template. Left as it is.` };
  });
  const count = (/** @type {OwnRow['action']} */ action) => rows.filter((row) => row.action === action).length;
  const totals = {
    copy: count('copy'), activities: rows.reduce((sum, row) => sum + row.copy, 0), mark: rows.reduce((sum, row) => sum + row.mark.length, 0),
    shared: new Set(rows.flatMap((row) => row.shared.map((each) => each.id))).size, none: count('none'), skip: count('skip'),
  };
  const changes = totals.copy + totals.mark;
  const summary = changes === 0 && totals.none === 0 ? OWN_ACTIVITIES.nothing : [
    totals.copy ? `${plural(totals.copy, 'session')} would get ${totals.copy === 1 ? 'its' : 'their'} own copy (${activities(totals.activities)} in all)` : '',
    totals.mark ? `${activities(totals.mark)} would become the own of the ended session that names ${totals.mark === 1 ? 'it' : 'them'}` : '',
    totals.shared ? `${activities(totals.shared)} shared by several sessions would stay as ${totals.shared === 1 ? 'it is' : 'they are'}` : '',
    totals.none ? `${plural(totals.none, 'session')} cannot be given any: ${totals.none === 1 ? 'its client has' : 'their clients have'} no activities` : '',
  ].filter(Boolean).join('; ').replace(/^./, (first) => first.toUpperCase()).concat('. Nothing was changed.');
  return { rows, totals, changes, summary };
}

/** True when the session has at least one answer item: one small read, by its indexed SessionId. */
const answeredNow = async (/** @type {any} */ data, /** @type {string} */ sessionId) => (await data.listItemKeys('responses', { sessionId })).length > 0;

/**
 * The dry run on the site: every session, client and activity in one request (a $batch on SharePoint), then one small read of the answers for
 * each session that has not ended and owns nothing (the only ones the question decides). It only reads. Resolves to planOwnActivities()'s plan.
 * @param {{ data?: any }} [options] @returns {Promise<OwnPlan>}
 */
export async function readOwnActivities({ data = dataService } = {}) {
  const [sessions, clients, sections, settings] = await data.readLists([
    { list: 'sessions', columns: ['clientId', 'date', 'status', 'title', 'startTime', 'sectionIds', 'isLive', 'liveSince', 'liveUntil'], top: INDEX_TOP },
    { list: 'clients', columns: ['name', 'status'] },
    { list: 'sections', columns: ['clientId', 'sessionId', 'title', 'order'], top: INDEX_TOP },
    { list: 'appsettings' },
  ]);
  const owners = new Set(sections.map((/** @type {any} */ section) => section.sessionId).filter(Boolean));
  const answered = [];
  for (const session of sessions) {
    if (session.status === 'completed' || owners.has(session.id)) continue;
    if (await answeredNow(data, session.id)) answered.push(session.id);
  }
  return planOwnActivities({ sessions, clients, sections, answered, liveId: livePointer(null, sessions).activeSessionId ?? null }); // (Prompt 72, Phase 2: by the sessions' own rows)
}

/**
 * Whether the run may start: a dry run that found something to change, and a backup downloaded in this visit.
 * @param {{ plan: OwnPlan | null, backupTaken: boolean, running: boolean }} at @returns {{ ready: boolean, words: string }}
 */
export function ownActivitiesGate({ plan, backupTaken, running }) {
  if (running) return { ready: false, words: '' };
  if (!plan) return { ready: false, words: OWN_ACTIVITIES.dryRun };
  if (!plan.changes) return { ready: false, words: '' };
  if (!backupTaken) return { ready: false, words: OWN_ACTIVITIES.backup };
  return { ready: true, words: '' };
}

/**
 * The run of a dry run: the copies first (a session that has answers by now is left, and said), then the ended sessions' own rows. A row that
 * becomes a session's own is copied into the template first and marked after; when the mark fails the copy is removed again, so the template
 * never holds the activity twice. One session's failure does not stop the others; Stop does, between sessions. Resolves to
 * { state: 'done' | 'stopped', copied, marked, left: [{ id, name, words }], words }.
 * @param {OwnPlan} plan
 * @param {{ data?: any, signal?: AbortSignal | null, onProgress?: (step: { done: number, total: number }) => void, gapMs?: number | null, concurrency?: number }} [options]
 */
export async function runOwnActivities(plan, { data = dataService, signal = null, onProgress = () => {}, gapMs = null, concurrency } = {}) {
  const pace = { gapMs, ...(concurrency ? { concurrency } : {}) };
  const work = plan.rows.filter((row) => row.action === 'copy' || row.mark.length);
  const left = [];
  let copied = 0;
  let marked = 0;
  let done = 0;
  let stopped = false;
  onProgress({ done, total: work.length });
  for (const row of [...work.filter((each) => each.action === 'copy'), ...work.filter((each) => each.action !== 'copy')]) {
    if (signal?.aborted) { stopped = true; break; }
    try {
      if (row.action === 'copy') {
        if (await answeredNow(data, row.id)) left.push({ id: row.id, name: row.name, words: OWN_ACTIVITIES.answeredSince });
        else if (!(await copyTemplateToSession(data, row.id, pace)).skipped) copied += 1;
      } else {
        const [sections] = await data.readLists([{ list: 'sections', where: { id: row.mark } }]);
        for (const section of sections.filter((/** @type {any} */ each) => !each.sessionId).sort(byOrder)) {
          const kept = await data.copyActivities({ ...pace, toClientId: section.clientId, whole: true, ids: 'random', content: { sections: [section] } });
          if (kept.failed.length || kept.copied.length !== 1) throw kept.failed[0]?.error ?? new Error('The template\'s copy could not be written.');
          try {
            await data.updateSection(section.id, { sessionId: row.id });
          } catch (error) {
            await data.deleteActivity(kept.copied[0].section.id, { ...pace, unlist: false }).catch(() => {});
            throw error;
          }
          marked += 1;
        }
      }
    } catch (error) {
      left.push({ id: row.id, name: row.name, words: `Not done: ${error instanceof Error ? error.message : String(error)}` });
    }
    done += 1;
    onProgress({ done, total: work.length });
  }
  const words = [
    stopped ? `Stopped after ${done} of ${plural(work.length, 'session')}.` : '',
    `${plural(copied, 'session')} got ${copied === 1 ? 'its' : 'their'} own activities; ${activities(marked)} became an ended session's own.`,
    left.length ? `${plural(left.length, 'session')} left: ${left.map((each) => `${each.name} (${each.words})`).join(' ')}` : '',
    stopped || left.length ? 'Check again to see what is left.' : '',
  ].filter(Boolean).join(' ');
  return { state: stopped ? 'stopped' : 'done', copied, marked, left, words };
}
