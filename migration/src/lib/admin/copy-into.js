// Copy activities from another client, into the session the Activities page shows (Prompt 58, Phase 5; the owner's decisions 2 and 3; design
// page 39). Owns: which of a source client's activities are offered (its latest session's, or its own set when it has no session: sourceOf,
// readCopySource), the plan the Review step shows (planCopyInto: each picked activity is added, or updated when the target has one of that name),
// who and what is refused in words (copyRefusal: a live, started or ended session, an archived client, a role that cannot edit), the paced write
// (copyInto) with its one audit line, and the words of its outcome (copyIntoWords). An update keeps the activity's id, place, name and live
// switch: its new options and questions are written first, then its own row with the new list of questions (the moment the change shows), then
// what it had is removed; a failure before its row leaves it as it was. Every function is handed the data layer (`data`,
// lib/data/dataService.js) and sends nothing itself, as lib/admin/session-activities.js does. Keeps nothing.

import { can } from '../access/can.js';
import { writeAudit } from '../access/audit.js';
import { livePointer, pointerStatus } from './today-sessions.js';

const CHECK_KIND = 'confidence-check';
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const failure = (code, message) => Object.assign(new Error(message), { code });

/** What makes two activities "the same name": the title in one Unicode form, its spaces collapsed, trimmed, lower-cased (the data layer's rule). */
export const titleKey = (title) => String(title ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

/** The session with the latest date and start time, whatever its stage; null for none. @param {any[]} sessions */
export function latestSession(sessions) {
  const when = (session) => `${session.date ?? ''}T${session.startTime || '00:00'}`;
  return [...sessions].sort((a, b) => when(b).localeCompare(when(a)) || String(b.id).localeCompare(String(a.id)))[0] ?? null;
}

/**
 * What a source client offers: the activities its latest session lists, in their order, or, for a client with no session, its own set
 * (`fromTemplate`). A confidence check is never offered: a session has its own.
 * @param {{ clientId: string, sessions: any[], sections: any[] }} input
 */
export function sourceOf({ clientId, sessions, sections }) {
  const session = latestSession(sessions.filter((entry) => entry.clientId === clientId));
  const own = sections.filter((section) => section.clientId === clientId && section.kind !== CHECK_KIND);
  const offered = session ? own.filter((section) => (session.sectionIds ?? []).includes(section.id)) : own.filter((section) => !section.sessionId);
  return { session, fromTemplate: !session, sections: offered.sort(byOrder) };
}

/** Reads a source: its sessions and activities in one batch, then their questions and options in another. Resolves to sourceOf() with `questions` and `options`. */
export async function readCopySource(data, clientId) {
  const [sessions, sections] = await data.readLists([{ list: 'sessions', where: { clientId } }, { list: 'sections', where: { clientId } }]);
  const source = sourceOf({ clientId, sessions, sections });
  return { ...source, ...(await data.readActivityContent(source.sections)) };
}

/**
 * What a copy would do, without a request. `source` is readCopySource(), `picked` the ids ticked, `target` the activities the target owns (one
 * session's, or the client's own set) with their questions and options. Each row is { source, kind, target, section, questions, options, was,
 * message }: 'added' (a new activity, with the rows to write), 'updated' (the target's activity of that name, `was` counting what it holds now) or
 * 'skipped' (copied here before and renamed since: left alone). The totals count what will be written, as the first step counts them.
 * @param {any} data
 * @param {{ source: { sections: any[], questions: any[], options: any[] }, picked: string[], target: { sections: any[], questions?: any[], options?: any[] }, toClientId: string, toSessionId?: string, fromClientName?: string, toClientName?: string }} input
 */
export function planCopyInto(data, { source, picked, target, toClientId, toSessionId = '', fromClientName = '', toClientName = '' }) {
  const chosen = source.sections.filter((section) => picked.includes(section.id));
  const plan = data.planCopy({ sections: chosen, questions: source.questions, options: source.options, toClientId, toSessionId, targetSections: [], fromClientName, toClientName });
  const mine = target.sections.filter((section) => section.kind !== CHECK_KIND);
  const byTitle = new Map(mine.map((section) => [titleKey(section.title), section]));
  const taken = new Set(target.sections.map((section) => section.id));
  const questionsOf = (section) => (target.questions ?? []).filter((question) => (section.questionIds ?? []).includes(question.id));
  const rows = plan.items.map((item) => {
    const match = byTitle.get(titleKey(item.source.title)) ?? null;
    if (match) {
      const held = questionsOf(match);
      const options = (target.options ?? []).filter((option) => held.some((question) => question.id === option.questionId));
      return { ...item, kind: 'updated', target: match, was: { questions: (match.questionIds ?? []).length, options: options.length }, message: '' };
    }
    if (taken.has(item.section.id)) return { ...item, kind: 'skipped', target: null, was: null, message: `"${item.source.title}" was copied here before (it may have been renamed since).` };
    return { ...item, kind: 'added', target: null, was: null, message: '' };
  });
  const count = (kind) => rows.filter((row) => row.kind === kind).length;
  const written = rows.filter((row) => row.kind !== 'skipped');
  return {
    rows,
    notices: plan.notices,
    totals: {
      activities: written.length, questions: written.reduce((sum, row) => sum + row.questions.length, 0), options: written.reduce((sum, row) => sum + row.options.length, 0),
      added: count('added'), updated: count('updated'), skipped: count('skipped'),
    },
  };
}

/**
 * Why this target cannot receive a copy, in words; '' when it can. `session` null is the client's own set. `access` is the signed-in person's
 * (none on a page with no roles: nothing is refused for a role).
 * @param {{ client: { id: string, name: string, status?: string }, session: any, settings: any, access?: any }} input
 */
export function copyRefusal({ client, session, settings, access = null }) {
  if (access && !can(access, 'content.edit', { clientId: client.id, ...(session ? { sessionId: session.id } : {}) })) return `Your role cannot change ${client.name}'s activities. Ask an admin if you need to.`;
  if (client.status === 'archived') return `${client.name} is archived. Restore it on Clients before adding activities.`;
  // (Prompt 71: the day cannot matter here, so none is given: a started session, In progress or Left open, keeps its activities on any day.)
  const stage = session ? pointerStatus(session, settings?.activeSessionId, '') : '';
  if (stage === 'live') return 'A live session cannot receive a copy. Choose another session, or the client template.';
  if (stage === 'ended') return 'This session has ended. An ended session keeps its activities as they were.';
  if (stage === 'in-progress') return 'This session has started. A session that has started keeps its activities as they are.';
  return '';
}

/** The audit line's words: "Copied activities from Avangrid: 2 added, 3 updated, 0 failed, 0 not tried." */
export const copyAuditWords = (result, fromName) => `Copied activities from ${fromName}: ${result.added.length} added, ${result.updated.length} updated, ${result.failed.length} failed, ${result.notAttempted.length} not tried.`;

/**
 * What a copy did, in words: a headline ("Added 2 and updated 3 activities in the 12 Dec 2026 session."), a level for its mark, and the lines
 * under it. `where` is the target in words. Nothing is said that the result does not show.
 */
export function copyIntoWords(result, where) {
  const [added, updated] = [result.added.length, result.updated.length];
  const lines = [];
  if (added) lines.push(`${added === 1 ? 'The new activity is' : 'New activities are'} switched off: no guest sees ${added === 1 ? 'it' : 'them'} until you set ${added === 1 ? 'it' : 'them'} live.`);
  for (const entry of result.skipped) lines.push(`Skipped: ${entry.message}`);
  for (const entry of result.failed) lines.push(`Not copied: "${entry.source.title}" (${entry.error.message}). ${entry.kind === 'updated' ? 'It is as it was.' : 'Nothing of it was kept.'}`);
  for (const entry of result.notAttempted) lines.push(`Not tried: "${entry.title}".`);
  if (result.stopped === 'aborted') lines.push('You stopped the copy.');
  if (result.leftovers?.length) lines.push(`${plural(result.leftovers.length, 'old row', 'old rows')} could not be removed. Nothing shows ${result.leftovers.length === 1 ? 'it' : 'them'}; Setup lists ${result.leftovers.length === 1 ? 'it' : 'them'}.`);
  const problem = result.failed.length > 0 || result.notAttempted.length > 0;
  const done = added + updated;
  const headline = added && updated ? `Added ${added} and updated ${plural(updated, 'activity', 'activities')} in ${where}.`
    : added ? `Added ${plural(added, 'activity', 'activities')} to ${where}.`
      : updated ? `Updated ${plural(updated, 'activity', 'activities')} in ${where}.`
        : problem ? 'Nothing was copied.' : 'Nothing to copy.';
  return { headline, level: problem ? (done ? 'warning' : 'error') : 'success', lines, rerun: problem };
}

/** Writes `record` to `list`: over the row of that id when the activity holds one (`old`) or an earlier run left one, else as a new row. Resolves to how to undo it. */
async function put(data, list, record, old) {
  const [create, update, remove] = list === 'options' ? [data.createOption, data.updateOption, data.deleteOption] : [data.createQuestion, data.updateQuestion, data.deleteQuestion];
  const { id, ...fields } = record;
  const back = () => { const { id: _, ...was } = old; return update(id, was); };
  if (old) { await update(id, fields); return back; }
  try {
    await create(record);
  } catch (error) {
    if (error.status !== 409) throw error;
    await update(id, fields);
  }
  return () => remove(id);
}

/** One update (see the top of the file). Resolves to the rows of the old content that could not be removed, as [{ list, id }]. */
async function updateOne(data, row, held, { concurrency, gapMs, signal, tick }) {
  const old = {
    questions: new Map(held.questions.filter((question) => (row.target.questionIds ?? []).includes(question.id)).map((question) => [question.id, question])),
    options: new Map(),
  };
  for (const option of held.options) if (old.questions.has(option.questionId)) old.options.set(option.id, option);
  const undo = [];
  try {
    for (const list of ['options', 'questions']) {
      const records = row[list].map((record) => (list === 'questions' ? { ...record, sectionId: row.target.id } : record));
      const { results } = await data.runPaced(records, async (record) => { undo.push(await put(data, list, record, old[list].get(record.id))); tick(); }, { concurrency, gapMs, stopAfterFailures: 1, signal });
      const bad = results.find((result) => result && !result.ok);
      if (bad) throw bad.error;
      if (results.some((result) => result === undefined)) throw failure('copy-stopped', 'The copy was stopped.');
    }
    const description = typeof row.source.description === 'string' ? row.source.description : '';
    await data.updateSection(row.target.id, { questionIds: row.questions.map((question) => question.id), ...(description.trim() || row.target.description ? { description } : {}) });
    tick();
  } catch (error) {
    for (const back of undo.reverse()) await back().catch(() => {});
    throw Object.assign(error, { undone: undo.length });
  }
  const kept = { questions: new Set(row.questions.map((question) => question.id)), options: new Set(row.options.map((option) => option.id)) };
  const leftovers = [];
  for (const [list, remove] of [['options', data.deleteOption], ['questions', data.deleteQuestion]]) {
    const gone = [...old[list].keys()].filter((id) => !kept[list].has(id));
    const { results } = await data.runPaced(gone, (id) => remove(id), { concurrency, gapMs, stopAfterFailures: gone.length || 1 });
    gone.forEach((id, at) => { if (!results[at]?.ok) leftovers.push({ list, id }); });
  }
  return leftovers;
}

/**
 * Copies the picked activities of `content` (readCopySource) into `toSessionId` of `toClientId` ('' is the client's own set). The target is read
 * again first and refused in words when it may not receive a copy (copyRefusal). Updates go first, one activity at a time, then the new
 * activities (the data layer's copyActivities: options, questions, then the activity, switched off, after the target's last), and the session
 * lists the new ones last. Two activities failing in a row, or `signal`, end the run; a second run completes what is missing. One audit line
 * says what was done. Resolves to { client, session, added: [{ source, section }], updated: [{ source, section }], skipped: [{ source, message }],
 * failed: [{ source, error, kind }], notAttempted: [source], leftovers, stopped, totals }.
 * @param {any} data
 * @param {{ from: { id: string, name: string }, toClientId: string, toSessionId?: string, content: { sections: any[], questions: any[], options: any[] }, picked: string[], access?: any, concurrency?: number, gapMs?: number | null, signal?: AbortSignal | null, onProgress?: (step: { written: number, total: number, activity: string, activityIndex: number, activities: number }) => void }} input
 */
export async function copyInto(data, { from, toClientId, toSessionId = '', content, picked, access = null, concurrency, gapMs = null, signal = null, onProgress = () => {} }) {
  const [clients, sessions, settingsRows, all] = await data.readLists([
    { list: 'clients', where: { id: [toClientId] } }, { list: 'sessions', where: { clientId: toClientId } }, { list: 'appsettings' }, { list: 'sections', where: { clientId: toClientId } },
  ]);
  const client = clients[0];
  if (!client) throw failure('client-missing', 'That client no longer exists.');
  const session = toSessionId ? sessions.find((entry) => entry.id === toSessionId) ?? null : null;
  if (toSessionId && !session) throw failure('session-missing', 'That session no longer exists.');
  const refusal = copyRefusal({ client, session, settings: livePointer(settingsRows[0] ?? null, session ? [session] : []), access });
  if (refusal) throw failure('copy-refused', refusal);

  const mine = all.filter((section) => (toSessionId ? section.sessionId === toSessionId : !section.sessionId));
  const matched = mine.filter((section) => content.sections.some((entry) => picked.includes(entry.id) && titleKey(entry.title) === titleKey(section.title)));
  const held = matched.length ? await data.readActivityContent(matched) : { questions: [], options: [] };
  const plan = planCopyInto(data, { source: content, picked, target: { sections: mine, ...held }, toClientId, toSessionId, fromClientName: from.name, toClientName: client.name });
  const updates = plan.rows.filter((row) => row.kind === 'updated');
  const adds = plan.rows.filter((row) => row.kind === 'added');
  const result = {
    client, session, added: [], updated: [], skipped: plan.rows.filter((row) => row.kind === 'skipped').map((row) => ({ source: row.source, message: row.message })),
    failed: [], notAttempted: [], leftovers: [], stopped: null, totals: plan.totals,
  };
  const total = plan.totals.activities + plan.totals.questions + plan.totals.options;
  let written = 0;
  let streak = 0;

  for (const [at, row] of updates.entries()) {
    if (signal?.aborted) result.stopped = 'aborted';
    if (result.stopped) break;
    const before = written;
    const tick = () => { written += 1; onProgress({ written, total, activity: row.target.title, activityIndex: at + 1, activities: plan.totals.activities }); };
    try {
      result.leftovers.push(...await updateOne(data, row, held, { concurrency, gapMs, signal, tick }));
      result.updated.push({ source: row.source, section: row.target });
      streak = 0;
    } catch (error) {
      written = before;
      if (error.code === 'copy-stopped') { result.stopped = 'aborted'; break; }
      result.failed.push({ source: row.source, error, kind: 'updated' });
      streak += 1;
      if (streak >= 2) result.stopped = 'failures';
    }
  }

  if (adds.length && !result.stopped && !signal?.aborted) {
    const base = written;
    const done = await data.copyActivities({
      toClientId, toSessionId, fromClientName: from.name, concurrency, gapMs, signal,
      content: { sections: adds.map((row) => row.source), questions: content.questions, options: content.options },
      onProgress: (step) => { written = base + step.written; onProgress({ written, total, activity: step.activity, activityIndex: updates.length + step.activityIndex, activities: plan.totals.activities }); },
    });
    let made = done.copied;
    let listError = null;
    if (session && made.length) {
      try {
        const now = await data.getSession(session.id);
        await data.updateSession(session.id, { sectionIds: [...(now?.sectionIds ?? session.sectionIds ?? []), ...made.map((item) => item.section.id)] });
      } catch (error) {
        // The session could not list them: they are removed again, so that no activity is the session's and yet not shown in it.
        listError = error;
        for (const item of made) await data.deleteActivity(item.section.id, { concurrency, gapMs, unlist: false, content: { questions: item.questions, options: item.options } }).catch(() => {});
        made = [];
      }
    }
    result.added.push(...made.map((item) => ({ source: item.source, section: item.section })));
    result.failed.push(...[...done.failed, ...(listError ? done.copied.map((item) => ({ source: item.source, error: listError })) : [])].map((entry) => ({ ...entry, kind: 'added' })));
    result.skipped.push(...done.skipped.map((entry) => ({ source: entry.source, message: entry.message })));
    result.stopped = done.stopped;
  } else if (signal?.aborted && !result.stopped) {
    result.stopped = 'aborted';
  }
  const settled = new Set([...result.added, ...result.updated, ...result.failed, ...result.skipped].map((entry) => entry.source.id));
  result.notAttempted = plan.rows.map((row) => row.source).filter((source) => !settled.has(source.id));
  if (result.added.length + result.updated.length + result.failed.length > 0) {
    await writeAudit(data, access, { action: 'content', clientId: toClientId, sessionId: toSessionId, detail: copyAuditWords(result, from.name) }).catch(() => {});
  }
  return result;
}
