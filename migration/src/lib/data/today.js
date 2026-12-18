// Today's client (dataService.js section 3; Phase 17 cut it out unchanged): making a client today's (activateClient), what the
// participant page shows for it (getLiveExperience), an activity's questions, and the stamps of a visit (recordParticipantVisit,
// noteTrackResumed). Reads the settings item (Go live alone, for the lists' version and the limit), sessions, activities and questions;
// writes sessions and the visit log. Keeps nothing.

import { ID } from '../schema/pms-schema.js';
import { READ_CHUNK, chunked, indexById, pick, spEncode } from './encoding.js';
import {
  createItem, deleteItem, getItem, getItems, queryItems, request, serverNow, sharePoint, spFind, spHttp, spListPath, spRefs, updateItem,
} from './core.js';
import { failure, getAppSettings, liveProblem, makeLive, notMade, recordUserVisit, versionFirst } from './records.js';
import { copyActivities, deleteActivity, templateOf } from './content-copy.js';
import { isCheckActivity } from '../participant/confidence-check.js';
import { isLiveNow } from '../schema/live-rule.js';

// ============================================================================
// 3. Today's client and per-participant responses
// ============================================================================
// PMS-IMPLEMENTATION-PLAN.md 4.2 to 4.5 (in git history at 7347c72). Everything from here down was added for the Svelte pages, from Phase 4 on.

// ---- Today's client -----------------------------------------------------------

/** "Domino's" -> 'dominos'. A client's slug, and through it the id of each day's session. */
export const slugify = (text) => String(text ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

/**
 * A client's template in order, enabled or not: its activities that no session owns (Prompt 52, Phase 3). One query on the indexed ClientId,
 * which also brings its sessions' own copies; they are left out here.
 */
export const listClientSections = async (clientId) => templateOf(await queryItems('sections', { clientId })).sort(byOrder);

/**
 * (Prompt 52, Phase 3, the owner's decision 3) A session just made, which lists nothing yet, takes its own copy of its client's template
 * (content-copy.js: each activity, its questions and their options under ids made from the session's, carrying its SessionId) and then lists
 * the copies, with the confidence check when the client has one with a question (Phase 20). That list is the last thing written. If the copy
 * or that write fails, the copies and the session are removed again, and the error (code 'copy-failed') names in `leftovers` the rows that
 * could not be ([] when nothing is left; Setup's health check lists a session that was left with no activities of its own).
 * Resolves to the session as written.
 */
export async function fillNewSession(session, pace = {}) {
  let made = [];
  try {
    const done = await copyActivities({ ...pace, toClientId: session.clientId, toSessionId: session.id, whole: true });
    made = done.copied.map((item) => item.section).sort(byOrder);
    if (done.failed.length || done.stopped) throw done.failed[0]?.error;
    if (!made.length) return session;
    return await updateItem('sessions', session.id, {
      sectionIds: made.map((section) => section.id), confidenceCheck: made.some((section) => isCheckActivity(section) && section.questionIds.length > 0),
    });
  } catch (cause) {
    const leftovers = [];
    for (const { id } of made) leftovers.push(...(await deleteActivity(id, { ...pace, unlist: false }).catch(() => ({ leftovers: [{ list: 'sections', id }] }))).leftovers);
    await deleteItem('sessions', session.id).catch(() => leftovers.push({ list: 'sessions', id: session.id }));
    throw Object.assign(failure('copy-failed', 'The session\'s activities could not be copied. Try again.'), { leftovers, cause });
  }
}

/** The id of a client's session for a day: `<slug>-<yyyy-mm-dd>`. The same for every admin, so it can't be created twice. */
export const sessionIdFor = (client, date) => `${slugify(client.slug) || slugify(client.name) || slugify(client.id)}-${date}`;

/**
 * Admin "Go live" for a client and a day: finds that client's session for `dateString` (YYYY-MM-DD) or creates it with its own copy of the
 * client's template (Prompt 52, Phase 3: fillNewSession), then makes it live as goLive() does (Prompt 72): one write, to the session's own row.
 * A session that exists keeps the activities it has: nothing the template gained since joins it (the owner's decision 3). The session's id is derived from the
 * client's slug and the date, and AppId is unique, so two admins pressing the button together end
 * up with the same single session. Resolves to { session, client }.
 */
export async function activateClient(clientId, dateString, pace = {}) {
  const date = String(dateString ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    throw failure('date-invalid', 'Give the date as YYYY-MM-DD.');
  }
  // Read first: on lists of another version it stops here, before anything is written.
  const before = await getAppSettings();
  const client = await getItem('clients', clientId);
  if (!client) throw failure('client-missing', 'That client no longer exists.');
  if (client.status === 'archived') throw failure('client-archived', `${client.name} is archived. Restore it before going live.`);
  const sessionId = sessionIdFor(client, date);
  let session = await getItem('sessions', sessionId);
  if (!session) {
    let made = null;
    try {
      // (The session is written first, listing nothing, which claims its id; its copy of the template follows, and it lists the copy last.)
      made = await createItem('sessions', {
        id: sessionId, clientId, date, sectionIds: [], activeSectionId: null, status: 'not-started', endedAt: null,
        participationMode: 'staff', activityFlow: 'sequential', confidenceCheck: false,
      });
    } catch (error) {
      if (error.status !== 409) throw error;
      session = await getItem('sessions', sessionId); // another admin created it in the same moment (and is copying its activities)
      if (!session) throw error;
    }
    if (made) session = await fillNewSession(made, pace);
  }
  if (session.clientId !== clientId) {
    throw failure('client-session-mismatch', `The session ${sessionId} belongs to a different client. Give ${client.name} its own slug.`);
  }
  if (session.status === 'completed') {
    throw failure('session-ended', `${client.name}'s session for ${date} has ended. Reopen it before going live.`);
  }
  return makeLive(sessionId, { settings: before, client });
}

/**
 * The activities a participant sees are the ones their session lists (SectionIds), among its client's rows, in the activities' order
 * (Prompt 52, Phase 3, the owner's decision 3: a session has its own, and the client's template and its other sessions' are not shown).
 * `owned` is the read of the client's rows, which every reader already makes: no new request. An activity of another client is shown to nobody.
 */
const inOrder = (owned, session) => owned.filter((section) => (session?.sectionIds ?? []).includes(section.id)).sort(byOrder);

/**
 * What a participant page needs to show a session, by the session (Prompt 72: never by the settings item, which is not read here):
 *   getLiveExperience({ sessionId })            the session, then its client and that client's activities side by side. Three requests.
 *   getLiveExperience({ sessionId, clientId })  the same three side by side, for a caller that holds the visit or the code (they name the client).
 *   getLiveExperience()                         the plain link: the sessions that are live, in one indexed read. One live is opened (two more
 *                                               requests); several are 'several-live', and nothing of any of them is handed on.
 *   ...({ visits: true })                       with a named session or on the plain link: a staff session's visits are read beside its
 *                                               client and activities (answered as `visits`, null when they cannot be read).
 *   { status: 'live', reason: null, client, session, sections }
 *   { status: 'not-live' | 'archived', reason, client: null, session: null, sections: [], sessionId }
 * `sessionId` is the session that has ended or is not live yet, for the page to watch (the one the caller named, or its visit's); else null.
 * `reason` is 'no-session', 'several-live', 'session-missing', 'session-not-live', 'session-ended' (ended, or left live past its day),
 * 'client-missing' or 'client-archived'.
 * @param {{ sessionId?: string | null, clientId?: string | null, visits?: boolean } | null} [which]
 */
export async function getLiveExperience(which) {
  const { sessionId = null, clientId = null, visits = false } = which ?? {};
  const first = (read) => read.catch(notMade).catch(versionFirst); // (a site of another version says so here: no settings read otherwise)
  const now = serverNow();
  if (sessionId && clientId) {
    const [client, session, owned] = await first(Promise.all([getItem('clients', clientId), getItem('sessions', sessionId), queryItems('sections', { clientId })]));
    return liveExperienceOf(client, session, owned, now);
  }
  let session;
  if (sessionId) session = await first(getItem('sessions', sessionId));
  else {
    const live = (await first(queryItems('sessions', { isLive: true }))).filter((row) => isLiveNow(row, now));
    if (live.length !== 1) return liveExperienceOf(null, null, [], now, live.length ? 'several-live' : 'no-session');
    [session] = live;
  }
  if (!session || liveProblem(session, now)) return liveExperienceOf(null, session, [], now);
  // (`visits`: a session of staff has its visits read beside the other two, for Welcome's offer of an earlier one; the first screen can do
  // without them, so a failed read is null.)
  const beside = visits && session.participationMode !== 'client-visit'
    ? queryItems('tracks', { sessionId: session.id }).catch((cause) => { console.warn('Could not look for an earlier visit of this account.', cause); return null; })
    : undefined;
  const [client, owned, tracks] = await Promise.all([getItem('clients', session.clientId), queryItems('sections', { clientId: session.clientId }), beside]);
  const experience = liveExperienceOf(client, session, owned, now);
  return beside ? { ...experience, visits: tracks } : experience;
}

/** getLiveExperience()'s answer for records that are already in hand: a session, its client, and that client's activities. */
function liveExperienceOf(client, session, owned, now, known = null) {
  const off = (reason) => ({ status: reason === 'client-archived' ? 'archived' : 'not-live', reason, client: null, session: null, sections: [], sessionId: /^session-(ended|not-live)$/.test(reason) ? session?.id ?? null : null });
  if (known) return off(known);
  if (!session) return off('session-missing');
  const reason = liveProblem(session, now);
  if (reason) return off(reason);
  if (!client || session.clientId !== client.id) return off('client-missing');
  if (client.status === 'archived') return off('client-archived');
  return { status: 'live', reason: null, client, session, sections: inOrder(owned, session) };
}

/** The hub's fuller refresh: the session (its flow and status) and the client's activities, side by side. Resolves to { session, sections }. */
export async function getSessionActivities(sessionId, clientId) {
  const [session, owned] = await Promise.all([getItem('sessions', sessionId), queryItems('sections', { clientId })]);
  return { session, sections: inOrder(owned, session) };
}

/** The hub's usual refresh: the session's activities alone, for a caller that already holds the session record. One request. */
export const getClientActivities = async (clientId, session) => inOrder(await queryItems('sections', { clientId }), session);

/**
 * recordUserVisit() for the participant page, which sends it once the screen is up. The row and
 * the "already logged" rule are the same; what differs is that the list's columns are not all
 * read and checked first, which recordUserVisit() does through the general create path.
 */
export async function recordParticipantVisit(fields) {
  if (!sharePoint) return recordUserVisit(fields);
  const { visitKey, ...record } = fields;
  const id = fields.id ?? visitKey;
  if (!id) throw new Error('A stable visit id is required.');
  try {
    await spHttp('POST', `${spListPath('uservisitlogs')}/items`, {
      body: { Title: id, ...spEncode('uservisitlogs', { ...record, id }), [ID]: id },
    });
  } catch (error) {
    if (error.status !== 409) throw error; // this tab's row is there already
  }
  return { ...record, id };
}

/**
 * The questions of an activity whose section record the caller already holds, each with its
 * options in order. Two requests, side by side (getSectionContent() takes three, one after another).
 * An activity of more than 20 questions is read in groups of 20 (Phase 9b), each group again as two
 * reads side by side, so that no address grows with the activity: with 30 questions the one read that
 * asked for them all had an address of about 2,000 characters. Up to 20 questions it is exactly the two
 * requests it always was (the boot budget counts them). getSectionContent() is the older reader, and is untouched.
 */
export async function getSectionQuestions(section) {
  const ids = section?.questionIds ?? [];
  if (ids.length === 0) return [];
  const groups = chunked([...new Set(ids.map(String))], READ_CHUNK);
  const read = await Promise.all(groups.flatMap((group) => [
    getItems('questions', group),
    request('GET', `/options?${new URLSearchParams(group.map((id) => ['questionId', id]))}`),
  ]));
  const questions = indexById(read.filter((_rows, at) => at % 2 === 0).flat());
  const index = indexById(read.filter((_rows, at) => at % 2 === 1).flat());
  return pick(questions, ids).map((question) => ({ ...question, options: pick(index, question.optionIds) }));
}

/**
 * Notes that a participant came back to their visit (resumeCount, lastResumedAt), given the track
 * record a read returned. It checks nothing and is meant to be sent after the page is up:
 * resumeClientTrack() does the same stamp, but only after three reads of its own.
 */
export async function noteTrackResumed(track) {
  const changes = { lastResumedAt: new Date().toISOString(), resumeCount: (track.resumeCount ?? 0) + 1 };
  if (!sharePoint) return updateItem('tracks', track.id, changes);
  let ref = spRefs.get(track);
  if (!ref) {
    const found = await spFind('tracks', track.id);
    if (!found) return null;
    ref = { id: found.numericId };
  }
  await spHttp('POST', `${spListPath('tracks')}/items(${ref.id})`, {
    idempotent: true,
    headers: { 'X-HTTP-Method': 'MERGE', 'If-Match': '*' },
    body: spEncode('tracks', changes),
  });
  return { ...track, ...changes };
}

// Shared with the other parts of lib/data (dataService.js does not pass these on).
export { inOrder, liveExperienceOf };
