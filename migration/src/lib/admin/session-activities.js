// A session's own activities, for the admin page and Setup (Prompt 52, Phase 3, the owner's decisions 3 and 4): giving a session that owns no
// activity its copy of the client's template (copyTemplateToSession, which Setup's upgrade to version 10 runs), a new activity of one session
// (addSessionActivity), Save to client template (saveSessionAsTemplate), and the two plain rules the screens share (templateOf, activitiesOf).
// An activity has one owner: the client's template (PMSActivities.SessionId empty) or one session. Every function is handed the data layer
// (`data`, lib/data/dataService.js) and sends nothing itself, as lib/admin/session-delete.js does: the participant page carries the whole data
// layer, and none of this, which it never runs. The copy a NEW session takes is the data layer's own (planSession and Go live: today.js
// fillNewSession). A session's list of activities (SectionIds) is always the last thing written. Keeps nothing. (Phase 5: a confidence check
// made for the template or for one session, addCheckActivity.)

import { CHECK_DESCRIPTION, CHECK_KIND, CHECK_LABELS, CHECK_PROMPT, CHECK_TITLE } from '../participant/confidence-check.js';

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
const NONE = Object.freeze({ activities: 0, questions: 0, options: 0 });
const failure = (code, message, extra = {}) => Object.assign(new Error(message), { code, ...extra });

/** A client's template among its activities: the ones no session owns. @template {{ sessionId?: string | null }} S @param {S[]} sections */
export const templateOf = (sections) => sections.filter((section) => !section.sessionId);

/**
 * The activities a session shows and Results count: the ones it lists (SectionIds), in the activities' order. With no session (a client that
 * has none yet), the client's template, which the session Go live makes will copy.
 * @template {{ id: string, clientId?: string | null, sessionId?: string | null, order?: number }} S
 * @param {S[]} sections @param {{ sectionIds?: string[], clientId?: string } | null | undefined} session @param {string} [clientId]
 */
export const activitiesOf = (sections, session, clientId = session?.clientId) => (session
  ? sections.filter((section) => (session.sectionIds ?? []).includes(section.id))
  : templateOf(sections).filter((section) => section.clientId === clientId)).sort(byOrder);

/** Removes activities a copy made whole, each with its questions and options. Resolves to what could not be removed, as [{ list, id }]. */
async function undo(data, items, pace) {
  const leftovers = [];
  for (const item of items) {
    const gone = await data.deleteActivity(item.section.id, { ...pace, unlist: false, content: { questions: item.questions, options: item.options } })
      .catch(() => ({ leftovers: [{ list: 'sections', id: item.section.id }] }));
    leftovers.push(...gone.leftovers);
  }
  return leftovers;
}

/** The error of a copy that did not finish: plain words, and `leftovers`, the rows that could not be removed again ([] when nothing is left). */
const copyFailed = (what, leftovers, cause) => failure('copy-failed', `${what} could not be copied. ${leftovers.length
  ? `${leftovers.length} row${leftovers.length === 1 ? '' : 's'} could not be removed again and ${leftovers.length === 1 ? 'is' : 'are'} left: Setup lists them.` : 'Nothing was left behind.'} Try again.`, { leftovers, cause });

/** A whole copy (data.copyActivities) that is all or nothing: what a failed one wrote is removed again, and it throws copyFailed(). */
async function copyWhole(data, what, options) {
  const done = await data.copyActivities({ ...options, whole: true });
  if (done.failed.length || done.stopped || done.notAttempted.length) throw copyFailed(what, await undo(data, done.copied, options), done.failed[0]?.error);
  return done;
}

/**
 * Gives a session that owns no activity its copy of its client's template, and lists it (Setup's upgrade to version 10 runs this for a session
 * that has not ended and has no answers; the screen may offer it for a session planned before its client had a template). A session that owns
 * an activity already is left as it is, so running it again changes nothing. The session keeps its other settings (its confidence check too).
 * Resolves to { session, copied: { activities, questions, options }, skipped: null | 'owns-activities' | 'no-template' }.
 * @param {any} data @param {string} sessionId @param {{ concurrency?: number, gapMs?: number | null, signal?: AbortSignal | null }} [pace]
 */
export async function copyTemplateToSession(data, sessionId, pace = {}) {
  const session = await data.getSession(sessionId);
  if (!session) throw failure('session-missing', 'That session no longer exists.');
  const [rows] = await data.readLists([{ list: 'sections', where: { clientId: session.clientId } }]);
  if (rows.some((section) => section.sessionId === sessionId)) return { session, copied: NONE, skipped: 'owns-activities' };
  const template = templateOf(rows).sort(byOrder);
  if (!template.length) return { session, copied: NONE, skipped: 'no-template' };
  const done = await copyWhole(data, 'The session\'s activities', { ...pace, toClientId: session.clientId, toSessionId: sessionId, content: { sections: template } });
  try {
    return { session: await data.updateSession(sessionId, { sectionIds: done.copied.map((item) => item.section.id) }), copied: done.totals, skipped: null };
  } catch (error) {
    throw copyFailed('The session\'s activities', await undo(data, done.copied, pace), error);
  }
}

/**
 * A new activity of one session. It carries the session's id and its client, comes after the session's last activity, and the session lists
 * it last; no other session and not the client's template change. Resolves to the activity.
 * @param {any} data @param {string} sessionId @param {Record<string, any>} fields
 */
export async function addSessionActivity(data, sessionId, fields) {
  const session = await data.getSession(sessionId);
  if (!session) throw failure('session-missing', 'That session no longer exists.');
  const listed = session.sectionIds ?? [];
  const [rows] = listed.length ? await data.readLists([{ list: 'sections', where: { id: listed } }]) : [[]];
  const last = Math.max(0, ...rows.map((section) => Number(section.order) || 0));
  const section = await data.createSection({ order: last + 1, ...fields, clientId: session.clientId, sessionId });
  await data.updateSession(sessionId, { sectionIds: [...listed, section.id] });
  return section;
}

/**
 * Save to client template (the owner's decision 4): the activities the session lists, with their questions and options, are written as the
 * client's new template (new ids, no SessionId, as the session has them: their order, live or not), and then the old template's rows are
 * removed. The new rows are written first, so a save that fails leaves the template as it was (and removes what it wrote). An old template
 * row that a session still lists (a session from before version 10, whose answers point at it) is not deleted: it leaves the template and
 * becomes that session's. The session's own rows are not touched. Resolves to
 * { written: { activities, questions, options }, rows, removed: { activities, questions, options }, kept: [{ id, sessionId }], leftovers },
 * where `rows` is how many rows the new template is (the screen's "Saved 12 rows").
 * @param {any} data @param {string} sessionId @param {{ concurrency?: number, gapMs?: number | null, signal?: AbortSignal | null }} [pace]
 */
export async function saveSessionAsTemplate(data, sessionId, pace = {}) {
  const session = await data.getSession(sessionId);
  if (!session) throw failure('session-missing', 'That session no longer exists.');
  const [rows, sessions] = await data.readLists([{ list: 'sections', where: { clientId: session.clientId } }, { list: 'sessions', where: { clientId: session.clientId } }]);
  const mine = activitiesOf(rows, session);
  if (!mine.length) throw failure('session-empty', 'This session has no activities to save as the template.');
  const old = templateOf(rows);
  const done = await copyWhole(data, 'The template', { ...pace, toClientId: session.clientId, ids: 'random', content: { sections: mine } });
  const removed = { activities: 0, questions: 0, options: 0 };
  const kept = [];
  const leftovers = [];
  const content = old.length ? await data.readActivityContent(old) : null;
  for (const section of old) {
    const user = sessions.find((each) => (each.sectionIds ?? []).includes(section.id));
    try {
      if (user) {
        await data.updateSection(section.id, { sessionId: user.id });
        kept.push({ id: section.id, sessionId: user.id });
        continue;
      }
      const gone = await data.deleteActivity(section.id, { ...pace, unlist: false, content });
      removed.activities += 1;
      removed.questions += gone.deleted.questions;
      removed.options += gone.deleted.options;
      leftovers.push(...gone.leftovers);
    } catch {
      leftovers.push({ list: 'sections', id: section.id });
    }
  }
  const written = done.totals;
  return { written, rows: written.activities + written.questions + written.options, removed, kept, leftovers };
}

/**
 * A confidence check (Phase 20) made for the client's template (sessionId '') or for one session (Prompt 52, Phase 5, design page 23): its
 * activity (Kind confidence-check), one question and five steps, 1 to 5, in the wireframe's words. A session's check carries the session's id,
 * and the session lists it and asks it (ConfidenceCheck), as a session planned with a check does (today.js fillNewSession). What a check that
 * fails half way wrote is removed again. Resolves to the check's activity.
 * @param {any} data @param {{ clientId: string, sessionId?: string }} owner
 */
export async function addCheckActivity(data, { clientId, sessionId = '' }) {
  const made = [];
  try {
    const section = await data.createSection({
      title: CHECK_TITLE, order: 0, enabled: true, industryTags: [], questionIds: [], clientId, description: CHECK_DESCRIPTION, kind: CHECK_KIND, ...(sessionId ? { sessionId } : {}),
    });
    made.push(() => data.deleteActivity(section.id, { unlist: false }));
    const question = await data.createQuestion({ sectionId: section.id, type: 'confidence-continuum', prompt: CHECK_PROMPT, optionIds: [], order: 1, layout: 'text-list' });
    made.push(() => data.deleteQuestion(question.id));
    const optionIds = [];
    for (const [at, label] of CHECK_LABELS.entries()) {
      const option = await data.createOption({ questionId: question.id, label, value: at + 1, correct: false });
      made.push(() => data.deleteOption(option.id));
      optionIds.push(option.id);
    }
    await data.updateQuestion(question.id, { optionIds });
    const saved = await data.updateSection(section.id, { questionIds: [question.id] });
    if (sessionId) {
      const session = await data.getSession(sessionId);
      if (!session) throw failure('session-missing', 'That session no longer exists.');
      await data.updateSession(sessionId, { sectionIds: [...(session.sectionIds ?? []), section.id], confidenceCheck: true });
    }
    return { ...section, ...saved, questionIds: [question.id] };
  } catch (cause) {
    for (const undoOne of made.reverse()) await undoOne().catch(() => {});
    throw cause;
  }
}
