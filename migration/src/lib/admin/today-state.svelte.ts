// The admin's Today screen, its state and actions (Prompt 51, Phase D: moved unchanged out of admin/AdminToday.svelte, which keeps its markup and
// sheet). What the page holds, all of it read fresh as the screen opens (nothing is kept between page loads): the clients, sessions and activities,
// the settings item, who is live, readiness's inputs for the session chosen, and the actions: pick a client and session (remembered per person),
// Check again, Go live (asking first when it takes another live session's place), the live session's settings, End session and Reopen. The refresh
// every POLL_MS (a timer of its own, as before, and on the tab shown again) brings who is live and how many joined. The rules are plain JS in
// lib/admin/today-view.js, today-sessions.js and admin-today.js. Only the admin page imports it.

import { onMount, tick } from 'svelte';
import * as dataService from '../data/dataService.js';
import {
  POLL_MS, blockedReason, evaluateReadiness, goLive, liveStatus, loadReadinessInputs, heldSchemaOf, holdSchema, loadToday, localDate, makeSessionLive,
  needsSwitchConfirmation, pollToday, startPlannedSession, switchDialog,
} from './admin-today.js';
import { oneLiveWords, otherDayDialog } from './session-plan.js';
import { saveSessionEdit } from './session-edit.js';
import { sessionTitle } from '../access/people.js';
import { clientGroups, clientSessionDefault, linkPick, recallPick, rememberPick, sessionOptions, sessionStatus, todayParams } from './today-sessions.js';
import { pageStorage, prefsKeyOf } from './admin-defaults.js';
import { clientKey } from './workspace.js';
import { can, canView } from '../access/can.js';
import { participantPageUrl, qrImage } from './admin-links.js';
import {
  END_SESSION_CONFIRM, QR_SWITCH_CONFIRM, STAFF_SWITCH_CONFIRM, canGoLive, failureText as failed, goLiveWhy, keptPick, levelCounts, modeToast, notVerifiedText, otherSessionsOf,
  readinessHead, rowGoal, settingUnchanged, upsertSession as upsert, verifiedText, wallAddress,
} from './today-view.js';
import { writeSummary } from './session-summaries.js';
import { countSessionsByDate, daySchedule, firstOfDay, landing, pageLines, readinessChip, readyWords, selectedPhase, settingsState } from './today-day.js';

export type Client = { id: string; name: string; status?: string; logoUrl?: string | null; theme?: { assets?: { logo?: string | null; hero?: string | null } } | null };
export type Session = { id: string; clientId: string; date?: string; startTime?: string; endTime?: string; sequence?: number; title?: string; status?: string; participationMode?: string; activityFlow?: string; confidenceCheck?: boolean | null };
type Section = { id: string; title: string; enabled?: boolean; clientId?: string | null; questionIds?: string[] };
type Settings = { id?: string; activeSessionId?: string | null; activeClientId?: string | null; activatedAt?: string | null };
type Status = ReturnType<typeof liveStatus>;
type Wanted = {
  sessionId: string;
  client: Client;
  date: string;
  /** (Prompt 68) The question of a session planned for another day has been answered. */
  dayAsked?: boolean;
  run: () => Promise<{ session: Session; client: Client; settings: Settings | null; verified: boolean }>;
};

export type TodayProps = {
  /** The signed-in person's access (lib/access): who may start a session, and who may also make the day's one (Prompt 21, Phase 3). */
  access?: any;
  onToast: (message: string, kind?: 'info' | 'success' | 'error', detail?: string) => void;
  onNavigate: (tab: string) => void;
};

/** The empty Session list's one row: it opens the client's Session and team tab, where sessions are added. */
export const ADD = '+add';

export function createToday(props: TodayProps) {
  const today = localDate();

  // What the page holds (all of it read fresh on load; nothing is kept between page loads).
  let loaded = $state(false);
  let loadError = $state('');
  let clients = $state<Client[]>([]);
  let sessions = $state<Session[]>([]);
  let sections = $state<Section[]>([]);
  let settings = $state<Settings | null>(null);
  let schema = $state<{ report?: unknown[]; error?: string } | null>(null);
  let status = $state<Status>({ live: false, reason: 'no-session', client: null, session: null, since: null });
  let participants = $state(0);
  let questions = $state<unknown[]>([]);
  let answerOptions = $state<unknown[]>([]);
  let roster = $state<{ id: string; enabled?: boolean }[] | null>(null);

  // The pickers (Prompt 47): a client and one of its sessions that exist; Today never makes a session.
  let clientId = $state('');
  let sessionId = $state('');
  /** What an address asked for that could not be given (lib/admin/today-sessions.js linkPick), or ''. */
  let linkNotice = $state('');
  let inputsBusy = $state(false);
  // Prompt 52 (v2 design pages 3 to 10): the day shown, and the client the schedule keeps to ('' for all clients).
  let day = $state(today);
  let clientFilter = $state('');

  // Actions.
  let checking = $state(false);
  let goingLive = $state(false);
  let controlsBusy = $state(false);
  let verified = $state('');
  let problem = $state('');
  let confirmation = $state<{ dialog: ReturnType<typeof switchDialog> & { keep?: string; move?: boolean }; wanted: Wanted; otherDay?: boolean } | null>(null);
  let pollError = $state('');
  let shareUrl = $state('');
  let shareQr = $state('');
  let allSessions = $state(false);
  /** Prompt 43: the last session setting that could not be written, and how to write it again. */
  let saveError = $state('');
  let retrySetting = () => {};

  let alive = true;
  let polling = false;
  let inputsVersion = 0;
  let pickVersion = 0;
  // Bumped by every action. A refresh that began before an action and ends after it is out of date and is dropped,
  // so a slow poll can never put back what the facilitator just changed.
  let epoch = 0;

  const access = () => props.access ?? null;
  const prefsKey = $derived(prefsKeyOf(access()?.person ?? null));
  const client = $derived(clients.find((entry) => entry.id === clientId) ?? null);
  /** The selected session (Prompt 47: one that exists, chosen in the Session field); readiness, Go live and the pill are its. */
  const target = $derived(sessions.find((session) => session.id === sessionId && session.clientId === clientId) ?? null);
  const targetId = $derived(target?.id ?? '');
  const date = $derived(target?.date ?? today);
  /** Whether the person may run a client or a session (can(), the role matrix's events.run): Go live, End, Reopen and the settings ask it. */
  const mayRunTarget = (place: object) => !access() || can(access(), 'events.run', place);
  /** (Prompt 65) Whether they may at least look at it (a View cell): the lists hold those, so a role given Today to look at sees the day. */
  const maySee = (place: object) => !access() || canView(access(), 'events.run', place);
  /** Whether Today is only to look at: the person may run no session anywhere. */
  const viewOnly = $derived(!mayRunTarget({}));
  const liveId = $derived(status.live ? status.session?.id ?? null : null);
  const pickInput = $derived({ clients: clients, sessions: sessions, liveId: liveId, today: today, mayRun: maySee });
  const groups = $derived(clientGroups({ ...pickInput, keepClientId: clientId }));
  const options = $derived(client ? sessionOptions({ ...pickInput, clientId: clientId, participants: participants, selectedId: sessionId }) : []);
  const pillKind = $derived(sessionStatus(target, liveId, today));
  const mayRun = $derived(!target || mayRunTarget({ clientId: target.clientId, sessionId: target.id, date: target.date }));
  const mayPlan = $derived(!access() || can(access(), 'clients.manage', { clientId: client?.id }));
  const controlSession = $derived(sessions.find((session) => session.id === settings?.activeSessionId) ?? null);
  /** The live session's client, for the Animations switch. */
  const controlClient = $derived(controlSession ? clients.find((entry) => entry.id === controlSession!.clientId) ?? null : null);
  /** Whether the person may change the live session's settings (Prompt 43): without events.run for it, they are plain chips. */
  // (Prompt 52: the settings are the selected session's, so it is that session's client the person must be able to run.)
  const mayChange = $derived(!access() || can(access(), 'events.run', { clientId: target?.clientId }));
  const rows = $derived(evaluateReadiness({
    client: client, date: date, today: today, sections: sections, questions: questions, options: answerOptions,
    sessions: sessions, clients: clients, target: target, roster: roster, schema: schema, mayPlan: mayPlan,
  } as never));
  const counts = $derived(levelCounts(rows));
  const alreadyLive = $derived(status.live && status.session?.id === targetId);
  const busy = $derived(checking || goingLive || controlsBusy);
  const why = $derived(goLiveWhy({
    loaded: loaded, client: client, session: target, hasClients: groups.length > 0, inputsBusy: inputsBusy, blockers: counts.blockers,
    reason: counts.blockers > 0 ? blockedReason(rows) : null, alreadyLive: alreadyLive, mayRun: mayRun,
  }));
  const canGo = $derived(canGoLive({
    loaded: loaded, target: target, inputsBusy: inputsBusy, blockers: counts.blockers, alreadyLive: alreadyLive, busy: busy, mayRun: mayRun,
  }));
  /** The known limit, said plainly when going live would take the place of another live session. */
  const oneLive = $derived(targetId ? oneLiveWords(status, { id: targetId }) : '');
  const otherSessions = $derived(otherSessionsOf(sessions, settings?.activeSessionId, status.live));
  /** The wall's address in a new tab (Results' Live display as the wall), while something is live. */
  const wallUrl = $derived(wallAddress(window.location.pathname, status));
  /** Prompt 45 (design pages 1 and 2): the readiness card's title and line, from the rows. */
  const head = $derived(readinessHead({
    inputsBusy: inputsBusy, blockers: counts.blockers, warnings: counts.warnings, passed: rows.filter((row: { level: string }) => row.level === 'pass').length,
  }));
  /** The live session that End session ends (it sits in the readiness card's head while something is live). */
  // (Prompt 47, design pages 1 and 2: the ready card offers End session only while the selected session is the live one; else Go live. Prompt 71:
  // and on a Left open session, started on an earlier day and never ended; nothing ends it by itself.)
  const endable = $derived(alreadyLive && controlSession && controlSession.status !== 'completed' ? controlSession : pillKind === 'left-open' ? target : null);

  const nameOf = (id: string) => clients.find((entry) => entry.id === id)?.name ?? id;
  const isArchived = (id: string) => clients.find((entry) => entry.id === id)?.status === 'archived';
  /** Prompt 52: the day's schedule (its groups, Previous sessions and the strip's counts), the selected session's phase, the settings' lock. */
  const schedule = $derived(daySchedule({ sessions: sessions, nameOf: nameOf, day: day, today: today, liveId: liveId, clientId: clientFilter, mayRun: maySee, archived: isArchived }));
  /** Prompt 63, Part C: each day's sessions, as the schedule would list them, for the date picker's badges: from what Today read, no request. */
  const dayCounts = $derived(countSessionsByDate(sessions, { clientId: clientFilter, liveId: liveId, mayRun: maySee, archived: isArchived }));
  const phase = $derived(selectedPhase({ session: target, liveId: liveId, today: today }));
  const pageView = $derived(pageLines(day, today, schedule.counts.total));
  /** The readiness head before today's session goes live (design pages 4 and 5). */
  const ready = $derived(readyWords({ inputsBusy: inputsBusy, blockers: counts.blockers, warnings: counts.warnings }));
  const settingsView = $derived(settingsState(phase, mayChange));
  /** The selected row's readiness chip (only the selected row shows one: the owner, 9 Dec 2026). */
  const chip = $derived(phase === 'prepare' ? readinessChip({ inputsBusy: inputsBusy, blockers: counts.blockers, warnings: counts.warnings }) : null);
  /** The clients the schedule's filter offers, by name: those not archived with a session the person may run (Prompt 52, Phase 8). */
  const filterClients = $derived(clients.filter((entry) => entry.status !== 'archived' && sessions.some((session) => session.clientId === entry.id && maySee({ clientId: session.clientId, sessionId: session.id, date: session.date })))
    .sort((a, b) => a.name.localeCompare(b.name)));

  onMount(() => {
    void reload();
    const tick = () => { if (!document.hidden) void poll(); };
    const timer = window.setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      alive = false;
      inputsVersion += 1;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  });

  // The participant link and its QR image exist only while something is live.
  $effect(() => {
    const sessionId = status.live ? status.session?.id : null;
    if (!sessionId) { shareUrl = ''; shareQr = ''; return; }
    let current = true;
    void participantPageUrl().then(async (url) => {
      if (!current) return;
      shareUrl = url;
      try { const image = await qrImage(url); if (current) shareQr = image; } catch { if (current) shareQr = ''; }
    });
    return () => { current = false; };
  });

  async function reload({ keepPicker = false } = {}) {
    const picked = pickVersion;
    try {
      const data = await loadToday(dataService, { heldSchema: heldSchemaOf(dataService), access: access(), choose: (held) => choosePick(held, keepPicker) });
      holdSchema(dataService, data.schema);
      if (!alive) return;
      clients = data.clients as Client[];
      sessions = data.sessions as Session[];
      sections = data.sections as Section[];
      settings = data.settings as Settings | null;
      schema = data.schema as { report?: unknown[]; error?: string } | null;
      status = data.status;
      participants = data.participants;
      if (picked === pickVersion) { // (a choice made while this load was reading wins over what the load chose, and its own check reads its inputs)
        questions = data.questions;
        answerOptions = data.options;
        roster = data.roster as { id: string; enabled?: boolean }[] | null;
        clientId = data.pickedClientId ?? '';
        sessionId = data.pickedSessionId ?? '';
      }
      loadError = '';
    } catch (cause) {
      if (alive) loadError = failed(cause, 'Could not load Today.');
    } finally {
      if (alive) loaded = true;
    }
  }


  /**
   * The selection a load lands on (Prompt 47): on a re-check the one held, while its session still exists (else its client's default); on opening,
   * what the address asks for (#today?session=, or the old ?client= and ?date=), else the live session, the next upcoming, the remembered choice.
   */
  function choosePick(held: { clients: Client[]; sessions: Session[]; status: Status }, keep: boolean) {
    const input = { clients: held.clients, sessions: held.sessions, liveId: held.status.live ? held.status.session?.id ?? null : null, today: today, mayRun: maySee };
    if (keep && clientId) {
      return keptPick({ clientId: clientId, sessionId: sessionId, sessions: held.sessions }, () => clientSessionDefault({ ...input, clientId: clientId }));
    }
    const params = todayParams(window.location.hash);
    const result = linkPick({ ...input, remembered: recallPick(pageStorage(), prefsKey), params: params });
    linkNotice = result.notice;
    // (Prompt 52: an address that names a session or a client opens on its session's day. Prompt 55: else the page opens on today, and a re-check
    // keeps the day the person chose; lib/admin/today-day.js landing.)
    const landed = landing({ sessions: held.sessions, nameOf: (id) => held.clients.find((entry) => entry.id === id)?.name ?? id, today: today, liveId: input.liveId, mayRun: maySee,
      shown: day, keep: keep, linked: Boolean(params.session || params.client), pick: result.pick });
    day = landed.day;
    return landed.pick;
  }

  /** Reads what readiness needs for the selected client and session (the questions and answers of its live activities). */
  async function recheckInputs({ everything = false } = {}) {
    if (!client) return;
    const version = ++inputsVersion;
    inputsBusy = true;
    try {
      if (everything) {
        await reload({ keepPicker: true });
        return;
      }
      const inputs = await loadReadinessInputs(dataService, { client, date: target?.date ?? '', sections, sessions, sessionId: target?.id ?? null, access: access() });
      if (!alive || version !== inputsVersion) return;
      questions = inputs.questions;
      answerOptions = inputs.options;
      roster = inputs.roster as { id: string; enabled?: boolean }[] | null;
    } catch (cause) {
      if (alive && version === inputsVersion) problem = failed(cause, 'Could not check readiness.');
    } finally {
      if (alive && version === inputsVersion) inputsBusy = false;
    }
  }

  /** Keeps a selection, per signed-in person (lib/admin/today-sessions.js rememberPick), and checks it again. */
  async function select(nextClient: string, nextSession: string) {
    pickVersion += 1;
    clientId = nextClient;
    sessionId = nextSession;
    linkNotice = '';
    verified = '';
    problem = '';
    rememberPick(pageStorage(), prefsKey, { clientId: clientId, sessionId: sessionId });
    // (Prompt 52: readiness is read for today's session before it goes live, the one phase that shows it: another day's session costs no request.)
    if (phase === 'prepare') await recheckInputs();
  }

  /** Prompt 52: another day shown; its live session is selected, else its first upcoming, else its first; an empty day selects nothing. */
  function showDay(next: string) {
    day = next;
    const first = firstOfDay(daySchedule({ sessions: sessions, nameOf: nameOf, day: next, today: today, liveId: liveId, clientId: clientFilter, mayRun: maySee, archived: isArchived }));
    if (first) void select(first.clientId, first.id);
    else { pickVersion += 1; clientId = ''; sessionId = ''; verified = ''; problem = ''; }
  }

  /** Prompt 52: the schedule kept to one client ('' for all); a selection it hides moves to the first it shows. */
  function filterClient(id: string) {
    clientFilter = id;
    if (!id || target?.clientId === id) return;
    const first = firstOfDay(daySchedule({ sessions: sessions, nameOf: nameOf, day: day, today: today, liveId: liveId, clientId: id, mayRun: maySee, archived: isArchived }));
    if (first) void select(first.clientId, first.id);
  }

  /** A client chosen: its own default session (its live one, else its soonest upcoming). */
  const pickClient = (id: string) => void select(id, clientSessionDefault({ ...pickInput, clientId: id }));

  /** A session chosen; the empty list's one row opens the client's Session and team tab, where sessions are added. */
  const pickSession = (id: string) => {
    if (id === ADD) props.onNavigate(`clients/${encodeURIComponent(client ? clientKey(client) : '')}`);
    else void select(clientId, id);
  };

  async function poll() {
    if (polling || busy || !loaded || !alive || confirmation) return;
    polling = true;
    const began = epoch;
    try {
      const next = await pollToday(dataService, { settings: settings, clients: clients, access: access() });
      if (!alive || began !== epoch) return;
      pollError = '';
      if (next.changed && next.settings?.activeSessionId !== settings?.activeSessionId) {
        await reload({ keepPicker: true }); // something else became live: the sessions list is out of date too
        return;
      }
      settings = next.settings as Settings | null;
      clients = next.clients as Client[];
      status = next.status;
      participants = next.participants;
      if (next.session) sessions = upsert(sessions, next.session as Session);
    } catch (cause) {
      if (alive) pollError = failed(cause, 'Could not refresh.');
    } finally {
      polling = false;
    }
  }

  // ---- Going live ---------------------------------------------------------------------------------

  /**
   * Go live starts exactly the selected session (Prompt 47), with the writes it always had: a session whose id is <slug>-<date> through goLive
   * (activateClient finds it, so nothing is made), a planned one through the Producer's Start.
   */
  function goLiveWanted(): Wanted | null {
    if (!client || !target) return null;
    const chosen = client;
    const { id, date: day = '' } = target;
    if (id !== dataService.sessionIdFor(chosen, day)) return { sessionId: id, client: chosen, date: day, run: () => startPlannedSession(dataService, id) as ReturnType<Wanted['run']> };
    return { sessionId: id, client: chosen, date: day, run: () => goLive(dataService, { clientId: chosen.id, date: day }) as ReturnType<Wanted['run']> };
  }

  async function attempt(wanted: Wanted | null) {
    if (!wanted || busy) return;
    // (Prompt 68: results, the period and the day's counts go by the planned date, so going live on another day asks first: move it to today, or keep it.)
    const planned = wanted.dayAsked ? null : sessions.find((session) => session.id === wanted.sessionId);
    const asked = planned && otherDayDialog({
      session: planned, sessions: sessions.filter((session) => session.clientId === planned.clientId), today,
      fiscalStartMonth: (settings as { fiscalYearStartMonth?: number } | null)?.fiscalYearStartMonth, mayPlan: !access() || can(access(), 'clients.manage', { clientId: planned.clientId, sessionId: planned.id }),
    });
    if (asked) { confirmation = { dialog: asked, wanted, otherDay: true }; return; }
    epoch += 1;
    problem = '';
    verified = '';
    checking = true;
    try {
      // Decide on what is true now, not on what was true at the last refresh: who is live, and how many are in it.
      if (status.live && status.session?.id !== wanted.sessionId) await applyPoll();
      const live = status;
      if (needsSwitchConfirmation({ status: live, participants: participants, targetSessionId: wanted.sessionId } as never)) {
        confirmation = {
          dialog: switchDialog({ from: live.client, to: wanted.client, participants: participants, fromSession: live.session, date: wanted.date }),
          wanted,
        };
        return;
      }
    } catch (cause) {
      problem = failed(cause, 'Could not check who is live.');
      return;
    } finally {
      checking = false;
    }
    await execute(wanted);
  }

  /**
   * (Prompt 68) The answer to a session planned for another day: `move` sets its date to today first, as Edit session would (its period and the
   * order of both days; a running session's date is fixed, so before it goes live), then goes live as asked; else it goes live on its planned date.
   */
  async function goLiveOnDay(move: boolean) {
    const asked = confirmation;
    if (!asked?.otherDay || busy) return;
    confirmation = null;
    let wanted: Wanted = { ...asked.wanted, dayAsked: true };
    const session = sessions.find((each) => each.id === wanted.sessionId);
    if (move && session) {
      goingLive = true;
      problem = '';
      try {
        const own = sessions.filter((each) => each.clientId === session.clientId);
        const form = { date: today, startTime: session.startTime ?? '', endTime: session.endTime ?? '', title: sessionTitle(session) };
        const saved = await saveSessionEdit(dataService, { session, stage: 'Upcoming', form, sessions: own, fiscalStartMonth: (settings as { fiscalYearStartMonth?: number } | null)?.fiscalYearStartMonth });
        sessions = upsert(sessions, saved.session as Session);
        wanted = { ...wanted, date: today, run: () => startPlannedSession(dataService, session.id) as ReturnType<Wanted['run']> };
      } catch (cause) {
        problem = failed(cause, 'Could not set the session\'s date to today.');
        return;
      } finally {
        goingLive = false;
      }
    }
    await attempt(wanted);
  }

  async function applyPoll() {
    const next = await pollToday(dataService, { settings: settings, clients: clients, access: access() });
    if (!alive) return;
    settings = next.settings as Settings | null;
    clients = next.clients as Client[];
    status = next.status;
    participants = next.participants;
    if (next.session) sessions = upsert(sessions, next.session as Session);
  }

  async function execute(wanted: Wanted) {
    epoch += 1;
    goingLive = true;
    problem = '';
    verified = '';
    const existed = sessions.some((session) => session.id === wanted.sessionId);
    try {
      const result = await wanted.run();
      if (!alive) return;
      settings = result.settings;
      sessions = upsert(sessions, result.session);
      if (!clients.some((entry) => entry.id === result.client.id)) clients = [...clients, result.client];
      status = liveStatus({ settings: result.settings, session: result.session, clients: clients } as never);
      // A session made a moment ago has nobody in it; one that already existed may, and one read says how many.
      if (existed) await applyPoll().catch(() => { /* the next refresh brings the count */ });
      else participants = 0;
      if (result.verified) {
        verified = verifiedText(result.client.name);
        props.onToast(`${result.client.name} is live`, 'success');
      } else {
        const now = settings?.activeClientId ? nameOf(settings.activeClientId) : 'another session';
        problem = notVerifiedText({ list: dataService.sharePointListTitles().appsettings, now, name: result.client.name });
      }
    } catch (cause) {
      problem = failed(cause, 'Could not go live.');
    } finally {
      epoch += 1;
      goingLive = false;
      confirmation = null;
    }
  }

  // ---- Controls on the live session ----------------------------------------------------------------

  /** Prompt 43: a setting that could not be written says so in the panel's footer, with Retry (which writes it again). */
  function settingFailed(cause: unknown, fallback: string, again: () => void) {
    saveError = failed(cause, fallback);
    retrySetting = again;
  }

  async function setMode(mode: 'client-visit' | 'staff') {
    const session = target;
    if (!session || !settingsView.editable || controlsBusy || settingUnchanged(session, 'participationMode', mode)) return;
    if (mode === 'staff' && session.participationMode === 'client-visit' && !window.confirm(STAFF_SWITCH_CONFIRM)) return;
    if (mode === 'client-visit' && phase === 'live' && !window.confirm(QR_SWITCH_CONFIRM)) return;
    controlsBusy = true;
    epoch += 1;
    problem = '';
    saveError = '';
    try {
      const updated = await dataService.setSessionParticipationMode(session.id, mode) as Session;
      // (the live session as it is now, as the screen always read it after the write)
      sessions = upsert(sessions, { ...session, ...updated } as Session);
      props.onToast(modeToast(mode), 'success');
      if (client) await recheckInputs();
    } catch (cause) {
      settingFailed(cause, 'Could not change how people are identified.', () => void setMode(mode));
    } finally {
      epoch += 1;
      controlsBusy = false;
    }
  }

  async function setFlow(flow: string) {
    const session = target;
    if (!session || !settingsView.editable || controlsBusy || settingUnchanged(session, 'activityFlow', flow)) return;
    controlsBusy = true;
    epoch += 1;
    problem = '';
    saveError = '';
    try {
      const updated = await dataService.updateSession(session.id, { activityFlow: flow }) as Session;
      sessions = upsert(sessions, { ...session, ...updated, activityFlow: flow } as Session);
      props.onToast(`Activity flow is ${flow}`, 'success');
    } catch (cause) {
      settingFailed(cause, 'Could not change the activity flow.', () => void setFlow(flow));
    } finally {
      epoch += 1;
      controlsBusy = false;
    }
  }

  /** Phase 20: the live session's confidence check, on or off. */
  async function setCheck(on: boolean) {
    const session = target;
    if (!session || !settingsView.editable || controlsBusy || settingUnchanged(session, 'confidenceCheck', on)) return;
    controlsBusy = true;
    epoch += 1;
    problem = '';
    saveError = '';
    try {
      const updated = await dataService.updateSession(session.id, { confidenceCheck: on }) as Session;
      sessions = upsert(sessions, { ...session, ...updated, confidenceCheck: on } as Session);
      props.onToast(`The confidence check is ${on ? 'on' : 'off'}`, 'success');
    } catch (cause) {
      settingFailed(cause, 'Could not change the confidence check.', () => void setCheck(on));
    } finally {
      epoch += 1;
      controlsBusy = false;
    }
  }

  async function endIt(session: Session) {
    if (controlsBusy) return;
    if (!window.confirm(END_SESSION_CONFIRM(nameOf(session.clientId)))) return;
    controlsBusy = true;
    epoch += 1;
    problem = '';
    try {
      const ended = await dataService.endSession(session.id) as Session;
      if (!alive) return;
      const next = { ...session, ...ended, status: 'completed' };
      sessions = upsert(sessions, next);
      // (Prompt 71: a Left open session is not the live one; ending it leaves what is live as it is.)
      if (session.id === settings?.activeSessionId) status = liveStatus({ settings: settings, session: next, clients: clients } as never);
      verified = '';
      props.onToast('Session ended', 'success');
      // (Prompt 21, Phase 5) its summary for the Leadership dashboard, from its answers as they are now: one more read of the session and one write. A
      // failure ends nothing: the session has ended, and Rebuild on the dashboard writes the summary later.
      void writeSummary(session.id, { writtenBy: access()?.person?.name ?? '', startMonth: (settings as { fiscalYearStartMonth?: number } | null)?.fiscalYearStartMonth ?? undefined })
        .catch(() => { if (alive) props.onToast('The session ended, but its summary for the dashboard could not be written. Rebuild it from Results.', 'error'); });
    } catch (cause) {
      if (alive) { problem = failed(cause, 'Could not end the session.'); props.onToast(problem, 'error'); }
    } finally {
      epoch += 1;
      controlsBusy = false;
    }
  }

  async function reopenIt(session: Session) {
    if (controlsBusy) return;
    controlsBusy = true;
    epoch += 1;
    problem = '';
    try {
      const reopened = await dataService.reopenSession(session.id) as Session;
      if (!alive) return;
      const next = { ...session, ...reopened };
      sessions = upsert(sessions, next);
      if (session.id === settings?.activeSessionId) status = liveStatus({ settings: settings, session: next, clients: clients } as never);
      props.onToast('Session reopened', 'success');
    } catch (cause) {
      if (alive) { problem = failed(cause, 'Could not reopen the session.'); props.onToast(problem, 'error'); }
    } finally {
      epoch += 1;
      controlsBusy = false;
    }
  }

  function sessionWanted(session: Session): Wanted | null {
    const owner = clients.find((entry) => entry.id === session.clientId);
    if (!owner || !mayRunTarget({ clientId: session.clientId, sessionId: session.id, date: session.date })) return null;
    return { sessionId: session.id, client: owner, date: session.date ?? '', run: () => makeSessionLive(dataService, session.id) as ReturnType<Wanted['run']> };
  }

  /** Prompt 46: the staff-mode box's action: Session settings open (its toggle), the chosen option of How people are identified focused. */
  async function showSettings() {
    document.querySelector<HTMLElement>('[data-testid="settings-toggle"][aria-expanded="false"]')?.click();
    await tick();
    document.querySelector<HTMLInputElement>('#today-settings [data-group="mode"] :checked')?.focus();
  }

  const rowAction = (row: { go?: { tab?: string; action?: string } }) => {
    const goal = rowGoal(row, Boolean(target));
    if (!goal) return;
    if ('tab' in goal) props.onNavigate(goal.tab);
    else if (goal.action === 'settings') void showSettings();
    else void reopenIt(target!).then(() => recheckInputs());
  };


  // What the markup reads (and the four it sets), and the actions it calls. A factory, not a class: the minifier shortens these locals, so the
  // admin page carries 452 B less than with the same state as class fields (measured).
  return {
    get loaded() { return loaded; }, set loaded(value) { loaded = value; }, get loadError() { return loadError; },
    get clients() { return clients; }, set clients(value) { clients = value; }, get status() { return status; },
    get participants() { return participants; }, get clientId() { return clientId; }, get sessionId() { return sessionId; },
    get linkNotice() { return linkNotice; }, get inputsBusy() { return inputsBusy; }, get checking() { return checking; },
    get goingLive() { return goingLive; }, get controlsBusy() { return controlsBusy; }, get verified() { return verified; },
    get problem() { return problem; }, get confirmation() { return confirmation; }, set confirmation(value) { confirmation = value; },
    get pollError() { return pollError; }, get shareUrl() { return shareUrl; }, get shareQr() { return shareQr; },
    get allSessions() { return allSessions; }, set allSessions(value) { allSessions = value; }, get saveError() { return saveError; },
    get retrySetting() { return retrySetting; }, get today() { return today; }, get client() { return client; }, get target() { return target; },
    get groups() { return groups; }, get options() { return options; }, get pillKind() { return pillKind; },
    get controlSession() { return controlSession; }, get controlClient() { return controlClient; }, get mayChange() { return mayChange; }, get viewOnly() { return viewOnly; }, get mayRun() { return mayRun; },
    get rows() { return rows; }, get alreadyLive() { return alreadyLive; }, get busy() { return busy; }, get why() { return why; },
    get canGo() { return canGo; }, get oneLive() { return oneLive; }, get otherSessions() { return otherSessions; },
    get wallUrl() { return wallUrl; }, get head() { return head; }, get endable() { return endable; }, nameOf, reload, recheckInputs, select,
    get day() { return day; }, get clientFilter() { return clientFilter; }, get schedule() { return schedule; }, get dayCounts() { return dayCounts; }, get phase() { return phase; },
    get settingsView() { return settingsView; }, get chip() { return chip; }, get filterClients() { return filterClients; }, showDay, filterClient,
    get pageView() { return pageView; }, get ready() { return ready; }, get liveId() { return liveId; }, get counts() { return counts; },
    pickClient, pickSession, goLiveWanted, attempt, goLiveOnDay, execute, setMode, setFlow, setCheck, endIt, reopenIt, sessionWanted, rowAction,
  };
}
