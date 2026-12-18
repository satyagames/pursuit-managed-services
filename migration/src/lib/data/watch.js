// What a page that stays open reads on a timer (dataService.js section 8; Phase 17 cut it out unchanged): the participant page's one
// look (readParticipantWatch) and the Live display's feed (readLiveFeed), each one request where the site can batch, saying what it
// cost. Read-only; a busy answer is thrown for the caller's timer to back off.

import { ID } from '../schema/pms-schema.js';
import { READ_CHUNK, RESPONSE, chunked, columnsOf, indexById, nextOf, pick, rowsIn, spLiteral } from './encoding.js';
import { getItem, getItems, queryItems, serverNow, sharePoint, spByAppId, spDecode, spListPath, spReadOrBatch } from './core.js';
import { spAllRows, spItemsAddress, spOne } from './common.js';
import { notMade, versionFirst } from './records.js';
import { inOrder } from './today.js';
import { isLiveNow } from '../schema/live-rule.js';
import { PARTICIPANT_SELECT, askRead, combineAnswers, decodeResponsesRow, readAnswers, spParticipants } from './responses.js';

// ============================================================================
// 8. Pages that stay open: what a timer reads, in one request
// ============================================================================
// Added for Phase 7 (migration/src/lib/common/page-watch.ts, App.svelte's check, and the facilitator's Live display).
// (readSessionResponses had its merge step moved into combineAnswers, which this section shares.) No new SharePoint column
// is used. A page that stays open reads on a timer, so what it reads is what it costs: each function sends ONE
// request where the site can batch (a $batch of reads, the same envelope as a QR scan's) and says how many
// requests it used, so its caller can wait longer where a site cannot batch (three reads are three requests).
// A busy answer (429, 503, 504) is not retried here and is not turned into plain reads: it throws, with
// `retryAfter` when SharePoint gave one, so the caller's timer can back off for as long as it was asked.

/** The light read of a client's activities: each one's id and when it last changed. Names the columns it reads, like every item read. */
const spStampAddress = (clientId) => `${spListPath('sections')}/items?$top=200&$filter=(${columnsOf('sections').clientId} eq ${spLiteral(clientId)})&$select=Id,${ID},Modified`;

/**
 * What an open participant page checks on its timer: its own session (has it ended? is it still live? did its flow change?), the page's own
 * track (was it restarted?) and, for the hub, the client's activities. One request on SharePoint, however many of them are asked for. The
 * settings item is not read (Prompt 72: live is the session's own row, so no row is read by every page).
 *
 *   readParticipantWatch({ sessionId, trackId, clientId, activitiesStamp })
 *   -> { session, track, sections, activitiesStamp, requests }
 *
 * A page with no session yet (the plain link, waiting) asks `live: true` instead: the sessions that are live now, in the same one request, as
 * `live` (one indexed read; the page opens it when there is exactly one, and shows nothing of them otherwise).
 *
 * Leave out what the page has no use for: with no `sessionId` there is no session read, with no `trackId`
 * no track, and `sections` is null unless a `clientId` is given. A record that does not exist reads as null.
 * `sections` are the session's activities as getSessionActivities() gives them (the ones it lists among its client's, enabled or not, in order:
 * Prompt 52, Phase 3), so they are asked for with the session.
 *
 * The small thing first (Prompt 26). With `activitiesStamp` (what the last look gave) the look asks only each activity's id and Modified: `sections` is null, and when
 * those moved the stamp it gives back is '', so the next look carries the activities themselves, in its one request. With '' it carries them, and says their stamp. Without
 * one it reads them as it always did. Every look is one request.
 * @param {{ sessionId?: string | null, trackId?: string | null, clientId?: string | null, activitiesStamp?: string, live?: boolean }} [options]
 */
export async function readParticipantWatch({ sessionId = null, trackId = null, clientId = null, activitiesStamp = undefined, live = false } = {}) {
  const liveNow = (rows) => { const now = serverNow(); return rows.filter((row) => isLiveNow(row, now)); };
  if (!sharePoint) {
    const [session, track, owned, marked] = await Promise.all([
      sessionId ? getItem('sessions', sessionId) : null,
      trackId ? getItem('tracks', trackId) : null,
      clientId ? queryItems('sections', { clientId }) : null,
      live ? queryItems('sessions', { isLive: true }) : null,
    ]);
    return {
      session, track, sections: owned ? inOrder(owned, session) : null, ...(live ? { live: liveNow(marked) } : {}),
      requests: [sessionId, trackId, clientId, live].filter(Boolean).length,
    };
  }
  const light = activitiesStamp !== undefined;
  const { data, requests } = await spReadOrBatch({
    ...(sessionId ? { session: spByAppId('sessions', sessionId) } : {}),
    ...(trackId ? { track: spByAppId('tracks', trackId) } : {}),
    ...(clientId ? { owned: activitiesStamp ? spStampAddress(clientId) : `${spItemsAddress('sections', { clientId })}${light ? ',Modified' : ''}` } : {}),
    ...(live ? { live: spItemsAddress('sessions', { isLive: true }) } : {}),
  }).catch(notMade).catch(versionFirst);
  const session = sessionId ? spOne('sessions', sessionId, data.session)?.item ?? null : null;
  const rows = clientId ? await spAllRows(data.owned) : null;
  const stampOf = () => rows.map((row) => `${row.Id}:${row.Modified}`).join();
  // (A stamp held: only ids and dates came back. Nothing held: the activities did, with their dates.)
  const stamp = clientId && light ? (activitiesStamp ? (stampOf() === activitiesStamp ? activitiesStamp : '') : stampOf()) : undefined;
  const owned = rows && !activitiesStamp ? rows.map((row) => spDecode('sections', row).item) : null;
  return {
    session,
    track: trackId ? spOne('tracks', trackId, data.track)?.item ?? null : null,
    sections: owned ? inOrder(owned, session) : null,
    ...(stamp === undefined ? {} : { activitiesStamp: stamp }),
    ...(live ? { live: liveNow((await spAllRows(data.live)).map((row) => spDecode('sessions', row).item)) } : {}),
    requests,
  };
}

/**
 * What the facilitator's Live display refreshes on its timer: the session record (so an activity added to the live
 * session shows up), its tracks, every answer (the records readSessionResponses() gives, in the same shape) and,
 * when `sectionIds` is given, those activities' own records (so a switch of
 * an activity on or off, or a question added to it, shows up). One request on SharePoint.
 *
 *   readLiveFeed(sessionId, { sectionIds })  ->  { session, tracks, answers, sections, requests }
 *
 * `session` is null when the session no longer exists. `sections` are in the order of `sectionIds` (null when none were
 * asked for). The questions and options are not read here: they change rarely, and readActivityContent() reads them
 * when they must be.
 */
export async function readLiveFeed(sessionId, { sectionIds = [], tolerant = false } = {}) {
  // `tolerant` (Phase 9b, DI-6): an answer item that is not a list is left out and named in `unreadable`, where it used to stop the feed.
  const damaged = tolerant ? [] : null;
  askRead(sessionId); // (Prompt 21, Phase 7: the read check, before the batch)
  if (!sharePoint) {
    const [session, tracks, answers, sections] = await Promise.all([
      getItem('sessions', sessionId), queryItems('tracks', { sessionId }), readAnswers(sessionId, damaged), sectionIds.length ? getItems('sections', sectionIds) : null,
    ]);
    return { session, tracks, answers, sections, unreadable: damaged ?? [], requests: 4 };
  }
  const { data, requests } = await spReadOrBatch({
    session: spByAppId('sessions', sessionId),
    tracks: spItemsAddress('tracks', { sessionId }),
    responses: `${spListPath('responses')}/items?$filter=${RESPONSE.sessionId} eq ${spLiteral(sessionId)}&${PARTICIPANT_SELECT}&$top=200`,
    // The activities, in groups of 20 ids to an address (Phase 9b): the feed is one batch whatever the session holds.
    ...Object.fromEntries(chunked(sectionIds, READ_CHUNK).map((group, at) => [`sections${at}`, spItemsAddress('sections', { id: group })])),
  });
  const rows = rowsIn(data.responses);
  const items = rows.filter((row) => row[RESPONSE.trackId]).flatMap((row) => {
    const found = decodeResponsesRow(row, damaged);
    return found ? [{ ...found.item, trackId: row[RESPONSE.trackId] }] : [];
  });
  // A session with more than one page of participants reads the rest one page at a time, as readSessionResponses() does.
  let cursor = nextOf(data.responses);
  let more = 0;
  while (cursor) {
    const page = await spParticipants.page(sessionId, 200, cursor, damaged);
    items.push(...page.items);
    cursor = page.next;
    more += 1;
  }
  const sectionGroups = chunked(sectionIds, READ_CHUNK).map((_group, at) => data[`sections${at}`]);
  const sections = sectionIds.length ? pick(indexById((await Promise.all(sectionGroups.map(spAllRows))).flat().map((row) => spDecode('sections', row).item)), sectionIds) : null;
  return {
    session: spOne('sessions', sessionId, data.session)?.item ?? null,
    tracks: (await spAllRows(data.tracks)).map((row) => spDecode('tracks', row).item),
    answers: combineAnswers(items),
    sections,
    unreadable: damaged ?? [],
    requests: requests + more,
  };
}
