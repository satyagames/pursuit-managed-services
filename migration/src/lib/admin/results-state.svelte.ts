// Admin → Results, its state and actions (Prompt 51, Phase D: moved unchanged out of admin/AdminResults.svelte, which keeps its markup, its two
// snippets and its sheet). The sessions the person may read, newest first, five to a page; each card opened read in full once and kept in memory;
// the session shown; the timer that keeps the live session up to date (lib/common/page-watch.ts: 15 s on SharePoint, 2.5 s locally); the reads
// through the one loader (lib/admin/loader.svelte.ts); and the actions: Refresh, Restart, Remove a visit, Delete a session, Hide names. The
// rules are plain JS in lib/admin/admin-results.js and session-delete.js. Only the admin page imports it.
// Prompt 76: the same state draws a client's Session results (its workspace's last item): `clientId` narrows it to that client's sessions, and what
// it keeps is kept under the reach and the client (keptKey), so Results → Sessions and a client's view never show each other's list or chosen session.

import { onMount, tick, untrack, type Snippet } from 'svelte';
import * as dataService from '../data/dataService.js';
import { restartClientTrack, getSessionResults, removeEmptyVisit } from './adminData.js';
import type { SessionResults, SessionTrack, SessionSection } from './adminData.js';
import { openLive, readLive, type LiveStructure } from './live-session.js';
import { namesByVisit, unreadableNotice } from '../results/unreadable.js';
import { createPageWatcher, type PageWatcher } from '../common/page-watch.js';
import { adminDelay } from '../common/poll-schedule.js';
import {
  codeStates, forgetNameSources, guestGroups, holdNameSources, keepShownOrder, newestFirst, readNameSources, resultRows, rowsInOrder,
  keptKey, rowsToLookForAgain, sessionsNeedingNames, type NameSources,
} from './admin-results.js';
import { answerCounts, answersOf, chartsOf, namesFor, picturesFor } from '../results/results-chart-model.js';
import { cardCounts, deleteSessionData, deletedText, progressText, refusedText, stoppedText } from './session-delete.js';
import { focusHeading } from '../common/focus.js';
import { PER_PAGE, hashWithPage, pageOfHash, pageRows, pagerState } from '../common/paging.js';
import { RESULTS_INDEX } from './list-index.js';
import { createLoader } from './loader.svelte.js';
import { can } from '../access/can.js';
import { clientSessionReads, clientSessionsFrom, reachOf, readQueries, sessionsFor } from '../access/scope.js';
import { heldLive } from './today-sessions.js';
import { countsBySession, liveTrackQueries } from './admin-today.js';
import { isLiveNow } from '../schema/live-rule.js';

export type Session = { id: string; clientId: string; date?: string; sectionIds?: string[]; status?: string; isLive?: boolean; liveSince?: string | null; liveUntil?: string | null };
export type Client = { id: string; name: string };
export type Token = { id: string; sessionId: string; used?: boolean; expiredAt?: string | null };
export type TrackRow = { track: SessionTrack; name: string; unnamed: boolean; status: string; answered: number; total: number; pictureUrl?: string };
export type SessionCard = { results: SessionResults; owner: string; clientName: string; codes: string[]; tracks: TrackRow[]; unreadable: string; charts: ReturnType<typeof chartsOf> };
export type Deleting = { card: SessionCard; counts: ReturnType<typeof cardCounts>; working: boolean; status: string; error: string; failed: boolean };

export type ResultsProps = {
  /** The signed-in person's access (Phase 4): the sessions listed are those they hold, and a button shows only for an action their role has on that session. */
  access?: any;
  onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  /** Opens the Live display (and the exports) for a session. */
  onLiveDisplay: (sessionId: string) => void;
  /** Results' one Hide names switch (Prompt 21, Phase 6; decision B, ResultsTab): every row, chart and export names Guest 1, Guest 2 ... */
  hideNames?: boolean;
  /** Whether the role may see names at all (results.names): without it the switch is not offered and names stay hidden. */
  mayName?: boolean;
  onHideNames?: (on: boolean) => void;
  /** ResultsTab's Dashboard and Sessions switch, drawn in this title row (Prompt 39). */
  viewSwitch?: Snippet;
  /** (Prompt 76) The client whose sessions only are listed: a client's Session results. None: every client the person may read, as Results always was. */
  clientId?: string | null;
  /** (Prompt 76) That client's name, known to the workspace: its sessions are named by it without a read of the clients. */
  clientName?: string;
  /** (Prompt 76) Opens the client's Sessions & team, from the empty state; absent when the person's role does not draw that item. */
  onPlan?: () => void;
};

// Prompt 59, Phase 3: what Results read is kept for the life of the page (in memory only, never stored), under the person's reach
// (lib/access/scope.js), so a person never sees what another reach read. Coming back to Results (from the Dashboard or another tab) draws
// from it at once and reads behind it: the list of sessions again, and in full every session kept that has not ended (the live one is never
// shown stale; its own timer carries on). An ended session's answers do not change by themselves, so a card read after its session
// ended is not read again on a return (unless this page has sent a write since); Refresh reads everything, and so does anything this screen changes (Restart, Remove a visit, Delete).
type Kept = { sessionRows: Session[]; results: SessionResults[]; names: Map<string, string>; tokens: Token[]; sources: Map<string, NameSources>; joined: Record<string, number>; chosenId: string | null; updated: string; writes: number };
const kept = new Map<string, Kept>();
/** The name a person's reach is kept under. */
export const reachKey = (access: unknown) => { const reach = access ? reachOf(access as never) : null; return !reach || reach.all ? 'all' : JSON.stringify(reach); };
/** Forgets what is kept (a test's, and a sign-out's). */
export const forgetResults = () => kept.clear();

export function createResults(props: ResultsProps) {
  const access = $derived(props.access ?? null);
  const onToast = $derived(props.onToast);
  const onLiveDisplay = $derived(props.onLiveDisplay);
  const hideNames = $derived(props.hideNames ?? false);
  const mayName = $derived(props.mayName ?? true);
  const onHideNames = $derived(props.onHideNames ?? (() => {}));
  const viewSwitch = $derived(props.viewSwitch);
  // (Prompt 76: the client a view is drawn for stays the same for its life: the workspace draws a new one for another client.)
  // svelte-ignore state_referenced_locally
  const clientId = props.clientId ?? null;
  /** Where what this view reads is kept: the person's reach and, for a client's Session results, the client. */
  const keptAt = () => keptKey(reachKey(access), clientId);

  /** The cards opened so far, in memory: a card keeps its numbers when the person pages away and back. */
  let cards = $state<SessionCard[]>([]);
  /** Every session the person may read, newest first (the index, Prompt 26): five to a page, and a session's answers are read when its card is opened. */
  let sessionRows = $state.raw<Session[]>([]);
  let opening = $state<string[]>([]);
  let page = $state(pageOfHash(window.location.hash));
  const where = $derived(pagerState({ total: sessionRows.length, pageSize: PER_PAGE.sessions, page }));
  const visible = $derived(pageRows(sessionRows, where));
  // Prompt 34: the page's sessions are one list on the left, and the session chosen is shown on the right, one at a time (the newest opens by
  // itself). A session read once keeps its card in memory, so choosing it again reads nothing.
  const opened = $derived(visible.filter((row) => cards.some((card) => card.results.session.id === row.id)));
  /** The session the person chose in the list (null: the first one read on this page). */
  let chosenId = $state<string | null>(null);
  // (Prompt 59: while the first session of the page is still being read, nothing else takes its place: a session that was read sooner does
  // not show first and then give way.)
  const shownId = $derived(chosenId && visible.some((row) => row.id === chosenId) ? chosenId : (visible[0] && opening.includes(visible[0].id) ? null : (opened[0]?.id ?? null)));
  const shownCard = $derived(shownId ? cards.find((card) => card.results.session.id === shownId) ?? null : null);
  let updated = $state('');
  /** The sessions whose charts the person folded (Prompt 34: the charts are open, unless folded). */
  let shutResults = $state<string[]>([]);
  /** Each chart's open answer (its names) or chosen word, by session and question: a refresh keeps them. In memory only. */
  let chosen = $state<Record<string, string | null>>({});
  let restartTrack = $state<TrackRow | null>(null);
  let restartSectionId = $state<string | null | undefined>(undefined);
  /** The id of the Restart form (one is open at a time). */
  /** The card whose row holds the open Restart form: a visit is one row of one card, so the form opens under that row only. */
  let restartIn = $state<string | null>(null);
  let busy = $state(false);
  /** The session whose data the person is about to delete (Phase 16): the numbers the warning shows, and where the delete has got to. */
  let deleting = $state<Deleting | null>(null);
  let removing = $state<TrackRow | null>(null);
  let pageHeading = $state<HTMLElement>();
  let active = false;
  let refreshing = false;
  let requestVersion = 0;

  // How this screen keeps up (Phase 7; Prompt 26: only the sessions opened). A session is read in full when its card opens, on Refresh and after a restart (5 requests a session on
  // SharePoint since Phase 9b: the session, its visits and its answers, then its activities, then their questions and options in groups of 20). What changes while it is open is the session that is LIVE, so on SharePoint only that one is refreshed on the timer, with
  // the same one-request feed the Live display uses (lib/admin/live-session.js), every 15 seconds and never while the tab is hidden. The local
  // server has no throttle, so it still refreshes everything every 2.5 seconds.
  const local = !dataService.isSharePointMode();
  const LIVE_REFRESH_MS = 15_000;
  /** (Prompt 72) The structure of each live session whose card was read the lean way; the timer carries on from the shown one's. */
  let liveHeld = new Map<string, LiveStructure>();
  let namesHeld = $state.raw(new Map<string, string>());
  let tokensHeld: Token[] = [];
  /** (Prompt 72) How many joined each live session: one batched read for all of them, on the load and on the timer. */
  let joined = $state.raw<Record<string, number>>({});
  // A person is named by lib/results/participant-names.js, the rule the leader report uses, so the screen and the PDF agree. A track carries a
  // guest's QR name itself; a staff sign-in name is in the session's visit log and a roster name in its roster, which are read with
  // the session (only for a session with a track that has no name of its own) and again, for the live session, when somebody who joined in
  // the last two minutes is still unnamed (rowsToLookForAgain: twice for each person at most, because a page records a sign-in a moment
  // after its first screen).
  let sourcesHeld = $state.raw(new Map<string, NameSources>());
  const lookedFor = new Map<string, number>();
  let watcher: PageWatcher | undefined;
  let refreshAll = () => {};
  /** The next read is the timer's on SharePoint, the live sessions alone (refreshLive); else everything (refreshNow). */
  let lean = false;
  // (Prompt 51: every read goes through the one loader, lib/admin/loader.svelte.ts; the timer stays this screen's own. Each read is one of its
  // own, none shared: one asked while another is on its way waits for it and then reads, as `writes` is each read's number.)
  const loader = createLoader({
    auto: false,
    read: () => { const live = lean; lean = false; return live ? refreshLive() : refreshNow(); },
    adopt: () => {},
    words: 'Could not load results.',
    writes: () => requestVersion,
  });
  /** The skeleton waits for the first read only: a later one, after an error too, keeps what is shown until it comes back. */
  // (Prompt 59: and not once the list of sessions is in hand, from this read or from an earlier visit: the list is drawn while a session is read.)
  const face = { get loading() { return !loader.settled && sessionRows.length === 0; }, get error() { return loader.error; } };
  /** A return visit: the first read behind what was kept leaves the ended sessions as they were read. */
  let seeded = false;
  /** The writes this page had sent when Results was left: a write since then (on any tab) means everything is read again. */
  let keptWrites = -1;

  onMount(() => {
    active = true;
    const before = kept.get(keptAt());
    if (before) {
      seeded = true;
      keptWrites = before.writes;
      sessionRows = before.sessionRows;
      namesHeld = before.names;
      tokensHeld = before.tokens;
      sourcesHeld = before.sources;
      joined = before.joined;
      chosenId = before.chosenId;
      updated = before.updated;
      cards = before.results.map(cardOf);
    }

    async function refresh(manual = false) {
      if (refreshing || busy) return;
      const whole = local || manual || cards.length === 0;
      // (Not whole and nothing live: nothing changes by itself, so nothing is read; Refresh reads every session again.)
      if (!whole && !liveHeld.size && !heldLive(sessionRows).length) return;
      refreshing = true;
      const version = requestVersion + 1;
      try {
        lean = !whole;
        await loader.refresh();
      } catch (cause) {
        if (active && version === requestVersion) loader.fail(cause);
        throw cause;
      } finally {
        refreshing = false;
      }
    }

    refreshAll = () => { void refresh(true).catch(() => {}); };
    watcher = createPageWatcher({
      check: async () => { await refresh(); return { requests: 1 }; },
      local,
      wait: ({ requests, failures, retryAfterMs, local: onLocal }) => adminDelay({ sharePointMs: LIVE_REFRESH_MS, localMs: 2500, local: onLocal, requests, failures, retryAfterMs }),
    });
    refreshing = true;
    void loader.load().finally(() => { refreshing = false; watcher?.start(); });
    return () => {
      active = false; requestVersion += 1; watcher?.stop(); watcher = undefined;
      if (sessionRows.length) kept.set(keptAt(), { sessionRows, results: cards.map((card) => card.results), names: namesHeld, tokens: tokensHeld, sources: sourcesHeld, joined, chosenId: shownId, updated, writes: dataService.writesSent() });
      else kept.delete(keptAt());
    };
  });

  /** A change of page: kept in the address; the first card of a page opens by itself. Nothing already opened is read again. */
  function goToPage(next: number) {
    page = next;
    try { window.history.replaceState(window.history.state, '', hashWithPage(window.location.hash, next)); } catch { /* the page still changes */ }
    const first = pageRows(sessionRows, pagerState({ total: sessionRows.length, pageSize: PER_PAGE.sessions, page: next }))[0];
    if (first) void choose(first.id);
  }

  /** A session chosen in the list: shown at once if it was read before, otherwise read first (the page says so meanwhile). */
  async function choose(id: string) {
    chosenId = id;
    await openCard(id);
  }

  /**
   * Restart... opens its form under the iPad's own row (Phase 16: it opened at the foot of the page), one at a time; pressed again, it closes.
   * Focus goes to the first choice, and back to the row's Restart... button when the form closes.
   */
  // (Prompt 56, Phase 5, design page 50: Restart... opens a dialog of the page. ui/Modal gives the focus back to the row's button when it closes.)
  function openRestart(row: TrackRow, sessionId: string) {
    if (busy) return;
    restartTrack = row;
    restartIn = sessionId;
    restartSectionId = undefined;
  }

  function closeRestart() {
    if (busy) return;
    restartTrack = null;
    restartIn = null;
    restartSectionId = undefined;
  }

  async function focusRestartButton(trackId: string, sessionId: string) {
    await tick();
    document.querySelector<HTMLElement>(`article[data-session="${CSS.escape(sessionId)}"] [data-restart="${CSS.escape(trackId)}"]`)?.focus();
  }

  function answeredIn(trackId: string, section: SessionSection) {
    return section.questions.filter((question) => question.responses.some((response) => dataService.responseOwner(response) === trackId)).length;
  }

  /** Removes a visit that has no answers (Phase 9b, DI-9). The data service reads its answers again first and refuses, in words, if one has arrived. */
  // (Prompt 56, Phase 5, design page 51: the question is ui/ConfirmDialog, not the browser's own.)
  function openRemove(row: TrackRow) {
    if (!busy) removing = row;
  }

  function closeRemove() {
    if (!busy) removing = null;
  }

  async function confirmRemove() {
    const row = removing;
    if (busy || !row) return;
    busy = true;
    requestVersion += 1;
    try {
      await removeEmptyVisit(row.track.id);
      if (!active) return;
      onToast(`${row.name} removed`, 'success');
    } catch (cause) {
      if (active) onToast(cause instanceof Error ? cause.message : 'Could not remove this visit.', 'error');
    } finally {
      busy = false;
      removing = null;
    }
    if (active) await loader.refresh().catch((cause) => loader.fail(cause));
  }

  function openDelete(card: SessionCard) {
    if (busy) return;
    deleting = { card, counts: cardCounts(card), working: false, status: '', error: '', failed: false };
  }

  function closeDelete() {
    if (!deleting || deleting.working) return;
    const id = deleting.card.results.session.id;
    deleting = null;
    void tick().then(() => document.querySelector<HTMLElement>(`article[data-session="${CSS.escape(id)}"] [data-delete-session]`)?.focus());
  }

  /** What the screen holds of a session that has gone: its card, its open panel, its chosen answers and its names. */
  function forgetSession(id: string) {
    cards = cards.filter((card) => card.results.session.id !== id);
    sessionRows = sessionRows.filter((session) => session.id !== id);
    shutResults = shutResults.filter((shut) => shut !== id);
    chosen = Object.fromEntries(Object.entries(chosen).filter(([key]) => !key.startsWith(`${id}/`)));
    sourcesHeld = new Map([...sourcesHeld].filter(([sessionId]) => sessionId !== id));
    forgetNameSources(id);
  }

  /**
   * Deletes the session's data for good (Phase 16), once, from the confirming button only: lib/admin/session-delete.js reads it all again first and
   * refuses the live session and numbers that changed while the dialog was open. A delete that stops part way keeps the card, says what is left, and
   * the button becomes Try again, which removes only what is left.
   */
  async function confirmDelete() {
    const held = deleting;
    if (!held || held.working || busy) return;
    const session = held.card.results.session;
    const label = { clientName: held.card.clientName || held.card.owner, date: session.date };
    const at = visible.findIndex((row) => row.id === session.id);
    deleting = { ...held, working: true, error: '', status: '' };
    busy = true;
    requestVersion += 1;
    let refresh = false;
    let gone = false;
    try {
      // (Try again, after a delete that stopped part way, removes what is left: the person has confirmed, and the numbers are smaller now.)
      const result = await deleteSessionData(session.id, { expected: held.failed ? null : held.counts, onProgress: (step) => { if (deleting) deleting = { ...deleting, status: progressText(step) }; } });
      if (!active) return;
      if (result.left > 0) {
        deleting = { ...held, working: false, failed: true, status: '', error: result.refused ? refusedText(result.refused) : stoppedText(result.left) };
        refresh = true;
      } else gone = true;
    } catch (cause) {
      if (!active) return;
      const failure = cause as { code?: string; counts?: Deleting['counts']; message?: string };
      // Numbers that changed while the dialog was open: the new ones are shown, and the person presses again.
      deleting = { ...held, ...(failure.code === 'session-changed' && failure.counts ? { counts: failure.counts } : {}), working: false, status: '', failed: failure.code !== 'session-changed' && failure.code !== 'session-live', error: failure.message || 'Could not delete this session.' };
      refresh = failure.code !== 'session-changed' && failure.code !== 'session-live';
    } finally {
      busy = false;
    }
    if (gone && active) {
      for (const track of held.card.results.tracks) lookedFor.delete(track.id);
      forgetSession(session.id);
      deleting = null;
      onToast(deletedText(label), 'success');
      await tick();
      // (Prompt 34: the session that took its place in the list is shown, and its title takes the focus.)
      const nextRow = visible[Math.min(at, visible.length - 1)];
      if (nextRow) await choose(nextRow.id);
      await tick();
      const next = nextRow ? document.querySelector<HTMLElement>(`article[data-session="${CSS.escape(nextRow.id)}"] [data-card-title]`) ?? undefined : undefined;
      focusHeading(next ?? pageHeading);
    }
    // What is there now, after a delete that stopped: the card stays, with what is left.
    if (refresh && active) await loader.refresh().catch(() => {});
  }

  async function confirmRestart() {
    if (!restartTrack || restartSectionId === undefined || busy) return;
    const targetName = restartTrack.name;
    const targetId = restartTrack.track.id;
    const targetIn = restartIn;
    busy = true;
    requestVersion += 1;
    try {
      const result = await restartClientTrack(restartTrack.track.id, { sectionId: restartSectionId });
      if (!active) return;
      restartTrack = null;
      restartIn = null;
      restartSectionId = undefined;
      onToast(`${targetName} restarted · ${result.removed} answers removed`, 'success');
      await loader.refresh();
      if (targetIn) void focusRestartButton(targetId, targetIn);
    } catch (cause) {
      if (active) onToast(cause instanceof Error ? cause.message : 'Could not restart this track.', 'error');
    } finally {
      busy = false;
    }
  }

  // The Hide names switch turned: every card is named again from what it already holds (no request).
  let namedHidden: boolean | null = null;
  $effect(() => {
    const hide = hideNames;
    untrack(() => {
      if (namedHidden !== null && namedHidden !== hide) cards = cards.map((card) => cardOf(card.results));
      namedHidden = hide;
    });
  });

  /**
   * The Live results of a session opened (Prompt 23): a guest's picture and group are on the session's roster, which Results otherwise reads only for a track with no name of its own. It is read
   * here, once, only for someone who may see names with Hide names off, and only when a guest has joined. One request more, and only for this; a session of staff is not asked.
   */
  async function readRosterForFaces(id: string) {
    if (!mayName || hideNames || sourcesHeld.has(id)) return;
    const card = cards.find((each) => each.results.session.id === id);
    if (!card?.results.tracks.some((track: { visitorId?: string | null }) => track.visitorId)) return;
    const found = await readNameSources([id]).catch(() => null);
    if (!active || !found) return;
    sourcesHeld = new Map(sourcesHeld).set(id, found.get(id) ?? { visits: [], roster: [] });
    cards = cards.map((each) => (each.results.session.id === id ? cardOf(each.results) : each));
  }

  /** One session's card, from its results: each iPad's row, its status, and the codes. */
  function cardOf(result: SessionResults): SessionCard {
    const sources = sourcesHeld.get(result.session.id);
    // (Phase 16: the newest joiner first, lib/admin/admin-results.js ROW_ORDER; the names are the report's, worked out in the order they joined.)
    const tracks = rowsInOrder(resultRows(result, sources, { hide: hideNames }));
    // The charts of the session's live activities (Phase 11a), with each answer's names: the same rule as the rows, over what was read for them.
    const charts = chartsOf({ tracks: result.tracks, sections: result.sections.filter((section) => section.enabled) }, { pictures: picturesFor({ tracks: result.tracks, ...(sources ?? {}) }, { hide: hideNames }), groups: guestGroups(result, sources), names: namesFor({ tracks: result.tracks, answers: answersOf(result), ...(sources ?? {}) }, { hide: hideNames }) });
    // What could not be read (Phase 9b, DI-6), said beside the export buttons, with each person's name the way their row has it.
    return { results: result, owner: namesHeld.get(result.session.clientId) ?? result.session.clientId, clientName: namesHeld.get(result.session.clientId) ?? '', codes: codeStates(tokensHeld, result.session.id), tracks, unreadable: unreadableNotice(result.unreadable, namesByVisit(tracks)), charts };
  }

  /** The sessions and clients the person may read: the index for a global role, the places held for a scoped one (lib/access/scope.js). */
  async function readBasics(): Promise<[Session[], Client[]]> {
    const reach = access ? reachOf(access) : null;
    // (Prompt 76: a client's Session results reads that client's sessions only, the index's columns, in one list: no read of the clients, whose
    // name the workspace knows; then Results' own rule, sessionsFor, and the client. lib/access/scope.js clientSessionReads.)
    if (clientId) {
      const [index] = RESULTS_INDEX;
      const reads = clientSessionReads(reach, clientId).map((query) => ({ ...query, columns: index.columns }));
      const answers = reads.length ? await dataService.readLists(reads as never) as unknown as Session[][] : [];
      return [clientSessionsFrom(access, clientId, answers.flat()), [{ id: clientId, name: props.clientName ?? '' }]];
    }
    if (!reach || reach.all) return await dataService.readLists(RESULTS_INDEX as never) as unknown as [Session[], Client[]];
    const wantedSessions = readQueries(reach, 'sessions');
    const wantedClients = readQueries(reach, 'clients');
    const answers = await dataService.readLists([...wantedSessions, ...wantedClients]) as unknown as unknown[][];
    return [sessionsFor(access, answers.slice(0, wantedSessions.length).flat() as Session[]), answers.slice(wantedSessions.length).flat() as Client[]];
  }

  /** The sessions marked live, asked of the places the person holds (the same plain read for a global role). */
  function liveQueries() {
    const reach = access ? reachOf(access) : null;
    // (Prompt 76: for a client's Session results, that client's live sessions only.)
    if (clientId) return clientSessionReads(reach, clientId).map((query) => ({ ...query, where: { ...query.where, isLive: true } }));
    if (!reach || reach.all) return [{ list: 'sessions', where: { isLive: true } }];
    return readQueries(reach, 'sessions').map((query) => ({ ...query, where: { ...(query.where ?? {}), isLive: true } }));
  }

  /**
   * (Prompt 72) How many joined each live session the list holds: ONE batched read for all of them (their tracks' SessionId alone, fifteen
   * sessions to a read inside the one batch), never a request per session. With `rows`, the sessions marked live are read in the same batch:
   * resolves false when they are not the ones the list holds (one went live, stopped or ended), and the caller reads everything again.
   */
  async function readJoined(ids: string[], rows = false) {
    const sessionReads = rows ? liveQueries() : [];
    const answers = await dataService.readLists([...sessionReads, ...liveTrackQueries(ids)] as never) as unknown as { id?: string; sessionId?: string }[][];
    const counts = countsBySession(answers.slice(sessionReads.length).flat());
    joined = Object.fromEntries(ids.map((id) => [id, counts[id] ?? 0]));
    if (!rows) return true;
    // (Prompt 76: a client's view holds that client's sessions only: another client's live session is not one it misses.)
    const now = new Set(answers.slice(0, sessionReads.length).flat().filter((row) => !clientId || (row as Session).clientId === clientId).map((row) => row.id));
    return now.size === ids.length && ids.every((id) => now.has(id));
  }

  /** Whether this role may do an action to a session (a role with no access, before there were roles, may do all). */
  const may = (action: string, session: Session) => !access || can(access, action, { clientId: session.clientId, sessionId: session.id, date: session.date });
  /** (Prompt 65) Whether Download is offered before a session is chosen: the role may export somewhere. */
  const mayExport = $derived(!access || can(access, 'results.export', {}));

  /** A card is opened: its session is read in full, with its codes and any names not on a track. */
  async function openCard(id: string) {
    if (opening.includes(id) || cards.some((card) => card.results.session.id === id)) return;
    opening = [...opening, id];
    try {
      const version = requestVersion;
      await readCards(sessionRows.filter((session) => session.id === id), version);
    } catch (cause) {
      if (active) loader.fail(cause);
    } finally {
      opening = opening.filter((each) => each !== id);
    }
  }

  /** (Prompt 72) Of the sessions on the page, the one live now that went live last: its card opens by itself, the lean way. The others are a click away. */
  const liveOnPage = (shown: Session[]) => heldLive(shown).filter((session) => isLiveNow(session, dataService.serverNow())).slice(0, 1).map((session) => session.id);

  /** Everything, from the start: the list of sessions, and in full the cards already open and the first card of the page (and the live session, when it is on the page). */
  async function refreshNow() {
    const version = ++requestVersion;
    const [sessions, clients] = await readBasics();
    if (!active || version !== requestVersion) return;
    namesHeld = new Map(clients.map((client) => [client.id, client.name]));
    // Newest first (Phase 16), and a session already on the screen keeps its place: a refresh never moves one under the person's hands.
    const wrapped = sessions.map((session) => ({ results: { session } }));
    sessionRows = keepShownOrder(sessionRows.map((session) => session.id), newestFirst(wrapped, (each) => each.results), (each) => each.results).map((each) => each.results.session) as Session[];
    const shown = pageRows(sessionRows, pagerState({ total: sessionRows.length, pageSize: PER_PAGE.sessions, page }));
    const wanted = new Set([...cards.map((card) => card.results.session.id), ...shown.slice(0, 1).map((session) => session.id), ...liveOnPage(shown)]);
    cards = cards.filter((card) => sessions.some((session) => session.id === card.results.session.id));
    // (Prompt 59: behind a return visit, a session kept that has ended is not read again; see `kept`.)
    const fromKept = seeded;
    seeded = false;
    // Only a card that was itself read after its session ended: one kept while live and ended since is read again, and so is everything
    // when this page has sent a write since.
    const ended = (id: string) => sessions.find((session) => session.id === id)?.status === 'completed' && cards.some((card) => card.results.session.id === id && card.results.session.status === 'completed');
    const toRead = sessionRows.filter((session) => wanted.has(session.id) && !(fromKept && keptWrites === dataService.writesSent() && ended(session.id)));
    const waiting = toRead.map((session) => session.id).filter((id) => !cards.some((card) => card.results.session.id === id));
    opening = [...new Set([...opening, ...waiting])];
    // (Prompt 72: who joined every live session, in one read beside the cards'; a failure leaves the counts as they were.)
    const liveIds = heldLive(sessionRows).map((session) => session.id);
    const counted = !liveIds.length ? Promise.resolve(true) : readJoined(liveIds).catch(() => true);
    if (!liveIds.length) joined = {};
    try {
      await Promise.all([readCards(toRead, version), counted]);
    } finally {
      opening = opening.filter((id) => !waiting.includes(id));
    }
    if (!active || version !== requestVersion) return;
    updated = `Updated ${new Date().toLocaleTimeString()}`;
  }

  /**
   * `sessions` in full, as cards, over what is held. A live one is read the lean way, so the timer can carry on from it.
   * Prompt 59, Phase 3: the QR codes are asked for beside the sessions' results, not before them, and a session's card is drawn as soon as
   * its own results (and the codes) are in, without waiting for a slower session. A session with somebody whose name is not on their visit
   * waits for the one read of names, as before, so nobody is shown unnamed and then named.
   */
  async function readCards(sessions: Session[], version: number) {
    if (!sessions.length) return;
    const held = new Map<string, LiveStructure>();
    const ids = sessions.map((session) => session.id);
    const tokenReads: Promise<unknown>[] = [];
    for (let at = 0; at < ids.length; at += 15) tokenReads.push(dataService.readLists([{ list: 'qrtokens', where: { sessionId: ids.slice(at, at + 15) } }]));
    const tokensRead = (Promise.all(tokenReads) as Promise<Token[][][]>).then((found) => found.flatMap(([rows]) => rows));
    tokensRead.catch(() => {});
    let tokensIn = false;
    const adopt = (tokens: Token[], made: SessionResults[]) => {
      if (!tokensIn) { tokensIn = true; tokensHeld = [...tokensHeld.filter((token) => !ids.includes(token.sessionId)), ...tokens]; }
      const drawn = made.map(cardOf);
      cards = [...cards.filter((card) => !drawn.some((each) => each.results.session.id === card.results.session.id)), ...drawn];
    };
    const results = (await Promise.all(sessions.map(async (session) => {
      let result: SessionResults | null = null;
      if (!local && isLiveNow(session, dataService.serverNow())) {
        const read = await openLive(session.id);
        if (read && !read.gone) { held.set(session.id, read.structure); result = read.results; }
      }
      result ??= await getSessionResults(session.id);
      if (result && sessionsNeedingNames([result]).length === 0) {
        const tokens = await tokensRead;
        if (active && version === requestVersion) adopt(tokens, [result]);
      }
      return result;
    }))).filter(Boolean) as SessionResults[];
    const tokens = await tokensRead;
    if (!active || version !== requestVersion) return;
    // The names that are not on a track: one more request (two lists side by side) for every session that needs them, none otherwise.
    const needing = sessionsNeedingNames(results);
    const sources = await readNameSources(needing);
    if (!active || version !== requestVersion) return;
    sourcesHeld = new Map([...sourcesHeld, ...sources]);
    holdNameSources(sources);
    for (const result of results) if (needing.includes(result.session.id)) for (const track of result.tracks) if (!track.participantName?.trim()) lookedFor.set(track.id, Math.max(lookedFor.get(track.id) ?? 0, 1));
    for (const id of ids) { const structure = held.get(id); if (structure) liveHeld.set(id, structure); else liveHeld.delete(id); }
    adopt(tokens, results.filter((result) => needing.includes(result.session.id)));
  }

  /**
   * The timer's refresh on SharePoint (Prompt 72): the shown session's card the lean way while it is live (one request, as before), and, when
   * other sessions are live too, ONE more for the sessions marked live and how many joined each: two requests at the most, whether two sessions
   * are live or thirty, never one per session. Everything is read again when the shown one has gone or the set of live sessions changed.
   */
  async function refreshLive() {
    const version = ++requestVersion;
    const held = liveHeld.get(shownId ?? '');
    const liveIds = heldLive(sessionRows).map((session) => session.id);
    if (!held && !liveIds.length) return refreshNow();
    const others = held && liveIds.length === 1 && liveIds[0] === held.session.id ? null : readJoined(liveIds, true);
    const read = held ? await readLive(held) : null;
    const same = others ? await others : true;
    if (!active || version !== requestVersion) return;
    if (read?.gone || !same) { await refreshNow(); return; }
    if (!read || read.gone) { updated = `Updated ${new Date().toLocaleTimeString()}`; return; }
    liveHeld.set(read.structure.session.id, read.structure);
    if (!others) joined = { [read.results.session.id]: read.results.tracks.length };
    const id = read.results.session.id;
    const waiting = rowsToLookForAgain(resultRows(read.results, sourcesHeld.get(id)), lookedFor);
    if (waiting.length > 0) {
      const found = await readNameSources([id]);
      if (!active || version !== requestVersion) return;
      sourcesHeld = new Map(sourcesHeld).set(id, found.get(id) ?? { visits: [], roster: [] });
      holdNameSources(new Map([[id, sourcesHeld.get(id) ?? { visits: [], roster: [] }]]));
      for (const row of waiting) lookedFor.set(row.track.id, (lookedFor.get(row.track.id) ?? 0) + 1);
    }
    cards = cards.map((card) => (card.results.session.id === id ? cardOf(read.results) : card));
    updated = `Updated ${new Date().toLocaleTimeString()}`;
  }

  // What the markup reads (and sets), and the actions it calls.
  return {
    get cards() { return cards; }, get sessionRows() { return sessionRows; }, get opening() { return opening; }, get page() { return page; },
    get where() { return where; }, get visible() { return visible; }, get shownId() { return shownId; }, get shownCard() { return shownCard; },
    get updated() { return updated; }, get shutResults() { return shutResults; }, set shutResults(value) { shutResults = value; },
    get chosen() { return chosen; }, set chosen(value) { chosen = value; }, get restartTrack() { return restartTrack; },
    get restartSectionId() { return restartSectionId; }, set restartSectionId(value) { restartSectionId = value; },
    get restartIn() { return restartIn; }, get busy() { return busy; },
    get deleting() { return deleting; }, get pageHeading() { return pageHeading; }, set pageHeading(value) { pageHeading = value; },
    get local() { return local; }, get namesHeld() { return namesHeld; }, get sourcesHeld() { return sourcesHeld; }, get joined() { return joined; },
    get refreshAll() { return refreshAll; }, get loader() { return loader; }, get face() { return face; }, goToPage, choose, openRestart,
    closeRestart, answeredIn, openRemove, closeRemove, confirmRemove, get removing() { return removing; }, openDelete, closeDelete, confirmDelete, confirmRestart, readRosterForFaces, may, get mayExport() { return mayExport; },
    get onToast() { return onToast; }, get onLiveDisplay() { return onLiveDisplay; }, get hideNames() { return hideNames; },
    get mayName() { return mayName; }, get onHideNames() { return onHideNames; }, get viewSwitch() { return viewSwitch; },
  };
}
