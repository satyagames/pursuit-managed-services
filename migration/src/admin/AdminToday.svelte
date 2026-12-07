<script lang="ts">
  import { onMount, tick } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import Icon from './Icon.svelte';
  import {
    POLL_MS, blockedReason, evaluateReadiness, goLive, liveStatus, loadReadinessInputs, heldSchemaOf, holdSchema, loadToday, localDate, makeSessionLive,
    needsSwitchConfirmation, notLiveText, pollToday, startPlannedSession, switchDialog,
  } from '../lib/admin/admin-today.js';
  import { oneLiveWords } from '../lib/admin/session-plan.js';
  import {
    NO_SESSIONS, clientGroups, clientSessionDefault, linkPick, recallPick, rememberPick, sessionOptionLabel, sessionOptions, sessionStatus, statusWords, todayParams,
  } from '../lib/admin/today-sessions.js';
  import { pageStorage, prefsKeyOf } from '../lib/admin/admin-defaults.js';
  import { clientKey } from '../lib/admin/workspace.js';
  import { can } from '../lib/access/can.js';
  import { participantPageUrl, qrImage } from '../lib/admin/admin-links.js';
  import {
    failureText as failed, goLiveLabel, goLiveWhy, levelCounts, otherSessionsOf, readinessHead, sinceText, todayLines, upsertSession as upsert,
  } from '../lib/admin/today-view.js';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import TodayControls from './TodayControls.svelte';
  import Lines from './ui/Lines.svelte';
  import TodayPicker from './TodayPicker.svelte';
  import TodayReadiness from './TodayReadiness.svelte';
  import TodaySessions from './TodaySessions.svelte';
  import TodayShare from './TodayShare.svelte';
  import { stickyIfFits } from '../lib/admin/sticky-fit.js';
  import { writeSummary } from '../lib/admin/session-summaries.js';

  type Client = { id: string; name: string; status?: string; logoUrl?: string | null; theme?: { assets?: { logo?: string | null; hero?: string | null } } | null };
  type Session = { id: string; clientId: string; date?: string; startTime?: string; title?: string; status?: string; participationMode?: string; activityFlow?: string; confidenceCheck?: boolean | null };
  type Section = { id: string; title: string; enabled?: boolean; clientId?: string | null; questionIds?: string[] };
  type Settings = { id?: string; activeSessionId?: string | null; activeClientId?: string | null; activatedAt?: string | null };
  type Status = ReturnType<typeof liveStatus>;
  type Wanted = {
    sessionId: string;
    client: Client;
    date: string;
    run: () => Promise<{ session: Session; client: Client; settings: Settings | null; verified: boolean }>;
  };

  let { access = null, onToast, onNavigate, onLiveDisplay }: {
    /** The signed-in person's access (lib/access): who may start a session, and who may also make the day's one (Prompt 21, Phase 3). */
    access?: any;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
    onNavigate: (tab: string) => void;
    /** Opens the Live display (Results) for a session. */
    onLiveDisplay: (sessionId: string) => void;
  } = $props();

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
  const prefsKey = $derived(prefsKeyOf(access?.person ?? null));

  // Actions.
  let checking = $state(false);
  let goingLive = $state(false);
  let controlsBusy = $state(false);
  let verified = $state('');
  let problem = $state('');
  let confirmation = $state<{ dialog: ReturnType<typeof switchDialog>; wanted: Wanted } | null>(null);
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
  // Bumped by every action. A refresh that began before an action and ends after it is out of date and is dropped,
  // so a slow poll can never put back what the facilitator just changed.
  let epoch = 0;

  const client = $derived(clients.find((entry) => entry.id === clientId) ?? null);
  /** The selected session (Prompt 47: one that exists, chosen in the Session field); readiness, Go live and the pill are its. */
  const target = $derived(sessions.find((session) => session.id === sessionId && session.clientId === clientId) ?? null);
  const targetId = $derived(target?.id ?? '');
  const date = $derived(target?.date ?? today);
  /** Whether the person may run a client or a session (can(), the role matrix's events.run): the lists hold only those. */
  const mayRunTarget = (place: object) => !access || can(access, 'events.run', place);
  const liveId = $derived(status.live ? status.session?.id ?? null : null);
  const pickInput = $derived({ clients, sessions, liveId, today, mayRun: mayRunTarget });
  const groups = $derived(clientGroups({ ...pickInput, keepClientId: clientId }));
  const options = $derived(client ? sessionOptions({ ...pickInput, clientId, participants, selectedId: sessionId }) : []);
  const pillKind = $derived(sessionStatus(target, liveId));
  const mayRun = $derived(!target || mayRunTarget({ clientId: target.clientId, sessionId: target.id, date: target.date }));
  const mayPlan = $derived(!access || can(access, 'clients.manage', { clientId: client?.id }));
  const controlSession = $derived(sessions.find((session) => session.id === settings?.activeSessionId) ?? null);
  /** The live session's client, for the Animations switch. */
  const controlClient = $derived(controlSession ? clients.find((entry) => entry.id === controlSession.clientId) ?? null : null);
  const rows = $derived(evaluateReadiness({
    client, date, today, sections, questions, options: answerOptions, sessions, clients, target, roster, schema, mayPlan,
  } as never));
  const counts = $derived(levelCounts(rows));
  const blockers = $derived(counts.blockers);
  const warnings = $derived(counts.warnings);
  const alreadyLive = $derived(status.live && status.session?.id === targetId);
  const busy = $derived(checking || goingLive || controlsBusy);
  const why = $derived(goLiveWhy({ loaded, client, session: target, hasClients: groups.length > 0, inputsBusy, blockers, reason: blockers > 0 ? blockedReason(rows) : null, alreadyLive, mayRun }));
  const canGo = $derived(loaded && Boolean(target) && !inputsBusy && blockers === 0 && !alreadyLive && !busy && mayRun);
  /** The known limit, said plainly when going live would take the place of another live session. */
  const oneLive = $derived(targetId ? oneLiveWords(status, { id: targetId }) : '');
  const otherSessions = $derived(otherSessionsOf(sessions, settings?.activeSessionId, status.live));

  const nameOf = (id: string) => clients.find((entry) => entry.id === id)?.name ?? id;

  /** The wall's address in a new tab (Results' Live display as the wall), while something is live. */
  const wallUrl = $derived(status.live && status.session ? `${window.location.pathname}#live-display/${status.session.id}/wall` : '');

  /** Prompt 45 (design pages 1 and 2): the readiness card's title and line, from the rows. */
  const head = $derived(readinessHead({ inputsBusy, blockers, warnings, passed: rows.filter((row: { level: string }) => row.level === 'pass').length }));
  /** The live session that End session ends (it sits in the readiness card's head while something is live). */
  // (Prompt 47, design pages 1 and 2: the ready card offers End session only while the selected session is the live one; else Go live.)
  const endable = $derived(alreadyLive && controlSession && controlSession.status !== 'completed' ? controlSession : null);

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
      const data = await loadToday(dataService, { heldSchema: heldSchemaOf(dataService), access, choose: (held) => choosePick(held, keepPicker) });
      holdSchema(dataService, data.schema);
      if (!alive) return;
      clients = data.clients as Client[];
      sessions = data.sessions as Session[];
      sections = data.sections as Section[];
      settings = data.settings as Settings | null;
      schema = data.schema as typeof schema;
      status = data.status;
      participants = data.participants;
      if (picked === pickVersion) { // (a choice made while this load was reading wins over what the load chose, and its own check reads its inputs)
        questions = data.questions;
        answerOptions = data.options;
        roster = data.roster as typeof roster;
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
    const input = { clients: held.clients, sessions: held.sessions, liveId: held.status.live ? held.status.session?.id ?? null : null, today, mayRun: mayRunTarget };
    if (keep && clientId) {
      return { clientId, sessionId: held.sessions.some((session) => session.id === sessionId) ? sessionId : clientSessionDefault({ ...input, clientId }) };
    }
    const result = linkPick({ ...input, remembered: recallPick(pageStorage(), prefsKey), params: todayParams(window.location.hash) });
    linkNotice = result.notice;
    return result.pick;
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
      const inputs = await loadReadinessInputs(dataService, { client, date: target?.date ?? '', sections, sessions, sessionId: target?.id ?? null, access });
      if (!alive || version !== inputsVersion) return;
      questions = inputs.questions;
      answerOptions = inputs.options;
      roster = inputs.roster as typeof roster;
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
    rememberPick(pageStorage(), prefsKey, { clientId, sessionId });
    await recheckInputs();
  }

  /** A client chosen: its own default session (its live one, else its soonest upcoming). */
  const pickClient = (id: string) => void select(id, clientSessionDefault({ ...pickInput, clientId: id }));

  /** A session chosen; the empty list's one row opens the client's Session and team tab, where sessions are added. */
  function pickSession(id: string) {
    if (id === ADD) onNavigate(`clients/${encodeURIComponent(client ? clientKey(client) : '')}`);
    else void select(clientId, id);
  }
  const ADD = '+add';
  let pickVersion = 0;

  async function poll() {
    if (polling || busy || !loaded || !alive || confirmation) return;
    polling = true;
    const began = epoch;
    try {
      const next = await pollToday(dataService, { settings, clients, access });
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
    epoch += 1;
    problem = '';
    verified = '';
    checking = true;
    try {
      // Decide on what is true now, not on what was true at the last refresh: who is live, and how many are in it.
      if (status.live && status.session?.id !== wanted.sessionId) await applyPoll();
      const live = status;
      if (needsSwitchConfirmation({ status: live, participants, targetSessionId: wanted.sessionId } as never)) {
        confirmation = {
          dialog: switchDialog({ from: live.client, to: wanted.client, participants, fromSession: live.session, date: wanted.date }),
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

  async function applyPoll() {
    const next = await pollToday(dataService, { settings, clients, access });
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
      status = liveStatus({ settings: result.settings, session: result.session, clients } as never);
      // A session made a moment ago has nobody in it; one that already existed may, and one read says how many.
      if (existed) await applyPoll().catch(() => { /* the next refresh brings the count */ });
      else participants = 0;
      if (result.verified) {
        verified = `Verified: participants now see ${result.client.name}`;
        onToast(`${result.client.name} is live`, 'success');
      } else {
        const now = settings?.activeClientId ? nameOf(settings.activeClientId) : 'another session';
        problem = `Not verified: ${dataService.sharePointListTitles().appsettings} now names ${now}, not ${result.client.name}. Another admin may have switched it. Check the status above.`;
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
    if (!controlSession || controlsBusy || (controlSession.participationMode ?? 'staff') === mode) return;
    if (mode === 'staff' && controlSession.participationMode === 'client-visit'
      && !window.confirm('Switch to staff sign-in? Guest QR codes that nobody has scanned yet will stop working.')) return;
    controlsBusy = true;
    epoch += 1;
    problem = '';
    saveError = '';
    try {
      const updated = await dataService.setSessionParticipationMode(controlSession.id, mode) as Session;
      sessions = upsert(sessions, { ...controlSession, ...updated });
      onToast(mode === 'client-visit' ? 'Guests now scan a personal QR code' : 'Staff now sign in', 'success');
      if (client && targetId === controlSession.id) await recheckInputs();
    } catch (cause) {
      settingFailed(cause, 'Could not change how people are identified.', () => void setMode(mode));
    } finally {
      epoch += 1;
      controlsBusy = false;
    }
  }

  async function setFlow(flow: string) {
    if (!controlSession || controlsBusy || (controlSession.activityFlow ?? 'sequential') === flow) return;
    controlsBusy = true;
    epoch += 1;
    problem = '';
    saveError = '';
    try {
      const updated = await dataService.updateSession(controlSession.id, { activityFlow: flow }) as Session;
      sessions = upsert(sessions, { ...controlSession, ...updated, activityFlow: flow });
      onToast(`Activity flow is ${flow}`, 'success');
    } catch (cause) {
      settingFailed(cause, 'Could not change the activity flow.', () => void setFlow(flow));
    } finally {
      epoch += 1;
      controlsBusy = false;
    }
  }

  /** Phase 20: the live session's confidence check, on or off. */
  async function setCheck(on: boolean) {
    if (!controlSession || controlsBusy || (controlSession.confidenceCheck === true) === on) return;
    controlsBusy = true;
    epoch += 1;
    problem = '';
    saveError = '';
    try {
      const updated = await dataService.updateSession(controlSession.id, { confidenceCheck: on }) as Session;
      sessions = upsert(sessions, { ...controlSession, ...updated, confidenceCheck: on });
      onToast(`The confidence check is ${on ? 'on' : 'off'}`, 'success');
    } catch (cause) {
      settingFailed(cause, 'Could not change the confidence check.', () => void setCheck(on));
    } finally {
      epoch += 1;
      controlsBusy = false;
    }
  }

  async function endIt(session: Session) {
    if (controlsBusy) return;
    const owner = nameOf(session.clientId);
    if (!window.confirm(`End the ${owner} session? iPads can't join or resume afterwards, and QR codes nobody has scanned stop working.`)) return;
    controlsBusy = true;
    epoch += 1;
    problem = '';
    try {
      const ended = await dataService.endSession(session.id) as Session;
      if (!alive) return;
      sessions = upsert(sessions, { ...session, ...ended, status: 'completed' });
      status = liveStatus({ settings, session: { ...session, ...ended, status: 'completed' }, clients } as never);
      verified = '';
      onToast('Session ended', 'success');
      // (Prompt 21, Phase 5) its summary for the Leadership dashboard, from its answers as they are now: one more read of the session and one write. A
      // failure ends nothing: the session has ended, and Rebuild on the dashboard writes the summary later.
      void writeSummary(session.id, { writtenBy: access?.person?.name ?? '', startMonth: (settings as { fiscalYearStartMonth?: number } | null)?.fiscalYearStartMonth ?? undefined })
        .catch(() => { if (alive) onToast('The session ended, but its summary for the dashboard could not be written. Rebuild it from Results.', 'error'); });
    } catch (cause) {
      if (alive) { problem = failed(cause, 'Could not end the session.'); onToast(problem, 'error'); }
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
      if (session.id === settings?.activeSessionId) status = liveStatus({ settings, session: next, clients } as never);
      onToast('Session reopened', 'success');
    } catch (cause) {
      if (alive) { problem = failed(cause, 'Could not reopen the session.'); onToast(problem, 'error'); }
    } finally {
      epoch += 1;
      controlsBusy = false;
    }
  }

  function sessionWanted(session: Session): Wanted | null {
    const owner = clients.find((entry) => entry.id === session.clientId);
    if (!owner) return null;
    return { sessionId: session.id, client: owner, date: session.date ?? '', run: () => makeSessionLive(dataService, session.id) as ReturnType<Wanted['run']> };
  }

  /** Prompt 46: the staff-mode box's action: Session settings open (its toggle), the chosen option of How people are identified focused. */
  async function showSettings() {
    document.querySelector<HTMLElement>('[data-testid="settings-toggle"][aria-expanded="false"]')?.click();
    await tick();
    document.querySelector<HTMLInputElement>('#today-settings [data-group="mode"] :checked')?.focus();
  }

  function rowAction(row: { go?: { tab?: string; action?: string } }) {
    if (row.go?.action === 'settings') void showSettings();
    else if (row.go?.action === 'reopen' && target) void reopenIt(target).then(() => recheckInputs());
    else if (row.go?.tab) onNavigate(row.go.tab);
  }
</script>

<section class="today" aria-busy={!loaded || busy}>
  <!-- Prompt 45 (design pages 1 and 2): the head (Today, where the day stands, and the session to go live with its chip); then the readiness card
       (Check again, Go live or End session), Previous sessions; beside them Session settings and Share. No bottom bar. -->
  <header class="today__head">
    <div class="today__title">
      <h2>Today</h2>
      <p class="muted page-desc" data-testid="today-line"><Lines lines={todayLines(status.live)} /></p>
      {#if loaded && !loadError && !status.live && status.reason !== 'no-session'}<p class="muted small">{notLiveText(status)}</p>{/if}
      {#if pollError}<p class="muted small" role="status">Could not refresh just now ({pollError}). Trying again in a few seconds.</p>{/if}
    </div>
    {#if loaded && !loadError}
      <section class="today__session" aria-labelledby="golive-heading">
        <div class="session__top">
          <h3 id="golive-heading" class="adm-label">Session</h3>
          <!-- Prompt 47: the selected session's status (Upcoming, Live | N participants, In progress, Ended); none without a selection. -->
          {#if pillKind}<span class="chip pill" data-kind={pillKind} role="status" data-testid="session-pill" title={pillKind === 'live' ? `Live since ${sinceText(status.since, today)}` : undefined}><span class="sr-only">Session status:</span> {statusWords(pillKind, participants)}</span>{/if}
        </div>
        {#if groups.length === 0}
          <p class="muted">There are no active clients yet. <button class="link" type="button" onclick={() => onNavigate('clients')}>Add one on Clients</button>.</p>
        {:else}
          <div class="pickers">
            <TodayPicker id="today-client" label="Client" value={clientId} text={client?.name ?? ''} placeholder="Choose a client" disabled={busy}
              groups={groups.map((group) => ({ label: group.label, options: group.clients.map((entry) => ({ id: entry.id, label: entry.name, chip: entry.chip, kind: entry.chip === 'Live' ? 'live' : entry.chip ? 'upcoming' : '' })) }))}
              onChoose={pickClient} />
            <TodayPicker id="today-session" label="Session" value={sessionId} text={target && client ? sessionOptionLabel(target, client.name) : ''} placeholder={NO_SESSIONS.placeholder} disabled={busy || !client}
              groups={[{ options: options.length ? options : [{ id: ADD, label: NO_SESSIONS.add }] }]} onChoose={pickSession} />
          </div>
          {#if why}<p class="why" id="go-live-why" role="status" data-testid="go-live-why">{why}</p>{/if}
          {#if oneLive}<p class="why" data-testid="one-live">{oneLive}</p>{/if}
          {#if linkNotice}<p class="why" role="status" data-testid="link-notice">{linkNotice}</p>{/if}
          {#if verified}<p class="verified" role="status">{verified}</p>{/if}
          {#if problem}<p class="error" role="alert">{problem}</p>{/if}
        {/if}
      </section>
    {/if}
  </header>

  {#if !loaded}
    <div class="today__grid" aria-hidden="true">
      <div class="today__main"><div class="adm-card adm-skeleton"><span></span><span></span><span></span></div><div class="adm-card adm-skeleton"><span></span><span></span><span></span><span></span></div></div>
      <div class="today__side"><div class="adm-card adm-skeleton"><span></span><span></span><span></span></div></div>
    </div>
    <p class="sr-only" role="status">Loading Today...</p>
  {:else if loadError}
    <div class="panel-error adm-message adm-message--error" role="alert">
      <Icon name="alert-triangle" />
      <div>
        <h2>Could not load Today</h2>
        <p>{loadError}</p>
        <button class="btn" type="button" onclick={() => { loaded = false; void reload({ keepPicker: true }); }}>Try again</button>
      </div>
    </div>
  {:else}
    <div class="today__grid">
      <div class="today__main">
        <section class="card-panel" aria-labelledby="ready-heading" data-live={status.live}>
          <div class="ready__head">
            <div data-testid="readiness-summary" data-tone={head.tone}>
              <h3 id="ready-heading">{head.title}</h3>
              <p class="muted">{head.detail}{client ? ` For ${client.name}.` : ''}</p>
            </div>
            <div class="ready__actions">
              <button class="btn" type="button" onclick={() => void recheckInputs({ everything: true })} disabled={busy || inputsBusy}>Check again</button>
              {#if endable}<button class="btn btn--danger" type="button" data-testid="end-session" onclick={() => void endIt(endable)} disabled={controlsBusy}>End session</button>{/if}
              {#if !alreadyLive}
                <button class="btn btn--primary" type="button" data-testid="go-live" onclick={() => void attempt(goLiveWanted())} disabled={!canGo} aria-describedby={why ? 'go-live-why' : undefined}>{goLiveLabel({ goingLive, checking, alreadyLive })}</button>
              {/if}
            </div>
          </div>
          <TodayReadiness {rows} {busy} onRowAction={rowAction} />
        </section>

        {#if otherSessions.length > 0}
          <details class="card-panel others" open>
            <summary>
              <span><h3>Previous sessions</h3><span class="muted">Ended sessions can be reopened to view or run again.</span></span>
              <span class="others__chevron"><Icon name="chevron-down" /></span>
            </summary>
            <TodaySessions
              sessions={otherSessions} all={allSessions} {busy} {nameOf} canMakeLive={(session) => sessionWanted(session as Session) !== null}
              onReopen={(session) => void reopenIt(session as Session).then(() => select(session.clientId, session.id))}
              onMakeLive={(session) => { void select(session.clientId, session.id); void attempt(sessionWanted(session as Session)); }} onShowAll={() => { allSessions = true; }}
            />
          </details>
        {/if}
      </div>

      <div class="today__side" use:stickyIfFits>
        <section class="card-panel controls" aria-labelledby="controls-heading">
          <TodayControls
            {controlSession} {controlClient} owner={controlSession ? nameOf(controlSession.clientId) : ''} live={status.live} {controlsBusy}
            mayChange={!access || can(access, 'events.run', { clientId: controlSession?.clientId })} {saveError} onRetry={() => retrySetting()}
            onSetMode={(mode) => void setMode(mode)} onSetFlow={(flow) => void setFlow(flow)} onSetCheck={(on) => void setCheck(on)}
            onMotionSaved={(written) => { clients = clients.map((entry) => (entry.id === written.id ? { ...entry, theme: written.theme as Client['theme'] } : entry)); }} {onToast}
          />
        </section>

        {#if status.live && status.session}
          <section class="card-panel share" aria-labelledby="share-heading">
            <h3 id="share-heading">Share</h3>
            <TodayShare {shareUrl} {shareQr} {wallUrl} onLive={() => onLiveDisplay(status.session!.id)} {onToast} />
          </section>
        {/if}
      </div>
    </div>
  {/if}
</section>

{#if confirmation}
  <ConfirmDialog
    title={confirmation.dialog.title}
    lead={confirmation.dialog.lead}
    points={confirmation.dialog.points}
    confirmLabel={confirmation.dialog.confirm}
    busy={goingLive}
    onCancel={() => { confirmation = null; }}
    onConfirm={() => { if (confirmation) void execute(confirmation.wanted); }}
  />
{/if}

<style>
  .today {
    display: grid;
    gap: var(--adm-s5);
  }

  /* The head (design page 1): the title and its line on the left, the session picker on the right. */
  .today__head {
    display: grid;
    gap: var(--adm-s4) var(--adm-gutter);
    align-items: start;
  }

  .today__title {
    display: grid;
    gap: var(--adm-s2);
    align-content: start;
  }

  .today__title h2 {
    margin: 0;
    font-size: var(--adm-fs-display);
    line-height: var(--adm-lh-display);
    font-weight: var(--fw-bold);
  }

  .today__title p {
    margin: 0;
  }

  .today__session {
    display: grid;
    gap: var(--adm-s3);
  }

  .session__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s3);
  }

  .session__top h3 {
    margin: 0;
    font-size: var(--adm-fs-label);
    line-height: var(--adm-lh-label);
    text-transform: uppercase;
  }

  .pill {
    min-height: 32px;
    font-size: 1rem;
  }

  .pickers {
    display: grid;
    gap: var(--adm-s4);
  }

  @media (min-width: 1100px) {
    .pickers {
      grid-template-columns: 1fr 1fr;
    }
  }

  .why {
    margin: 0;
    color: var(--adm-muted);
  }

  .verified,
  .error {
    margin: 0;
    padding: 0.6rem 0.9rem;
    border-radius: 0.6rem;
    color: var(--adm-ok-ink);
    background: var(--adm-ok-bg);
    font-weight: var(--fw-semibold);
  }

  .error {
    color: var(--adm-bad-ink);
    background: var(--adm-bad-bg);
    font-weight: inherit;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--adm-link);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  .today__grid {
    display: grid;
    gap: var(--adm-gutter);
    align-items: start;
  }

  .today__main,
  .today__side {
    display: grid;
    gap: var(--adm-s5);
    align-content: start;
    min-width: 0;
  }

  /* 7 + 5 of the page's 12 columns from 1,000 px (the design's two columns), one column under it. */
  @media (min-width: 1000px) {
    .today__head,
    .today__grid {
      grid-template-columns: repeat(12, minmax(0, 1fr));
    }

    .today__main {
      grid-column: span 7;
    }

    .today__side {
      grid-column: span 5;
    }

    .today__title {
      grid-column: span 5;
    }

    .today__session {
      grid-column: span 7;
    }

    /* The side column stays under the bar as the page scrolls, only while all of it fits the window (lib/admin/sticky-fit.js). */
    .today__side:global([data-sticky='true']) {
      position: sticky;
      top: calc(var(--adm-bar-h) + var(--adm-s4));
    }
  }

  .card-panel {
    display: grid;
    gap: var(--adm-s4);
    padding: var(--adm-s5);
    background: var(--adm-surface);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius);
  }

  h3 {
    margin: 0;
    font-size: var(--adm-fs-title);
    line-height: var(--adm-lh-title);
    font-weight: var(--fw-bold);
  }

  .ready__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--adm-s3);
  }

  /* (Prompt 45 recheck, design pages 1 and 2: the buttons sit at the right of the title and its line, and go under them only when the card is
     too narrow for both.) */
  .ready__head > div:first-child {
    flex: 1 1 16rem;
    min-width: 0;
  }

  .ready__head p {
    margin: var(--adm-s1) 0 0;
  }

  .ready__actions {
    flex: 0 1 auto;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  .ready__actions .btn {
    min-width: 8rem;
  }

  .others {
    display: block;
  }

  .others summary {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--adm-s3);
    list-style: none;
    cursor: pointer;
  }

  .others summary::-webkit-details-marker {
    display: none;
  }

  .others summary > span:first-child {
    display: grid;
    gap: var(--adm-s1);
  }

  .others__chevron {
    display: flex;
    transform: rotate(0deg);
  }

  .others[open] .others__chevron {
    transform: rotate(180deg);
  }

  .panel-error h2 {
    margin: 0 0 var(--adm-s1);
    font-size: var(--adm-fs-h2);
  }
</style>
