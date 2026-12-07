<script lang="ts">
  import { onMount, tick } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import Icon from './Icon.svelte';
  import {
    POLL_MS, blockedReason, evaluateReadiness, goLive, isCalendarDate, liveStatus, loadReadinessInputs, heldSchemaOf, holdSchema, loadToday, localDate, makeSessionLive,
    needsSwitchConfirmation, pollToday, startPlannedSession, switchDialog,
  } from '../lib/admin/admin-today.js';
  import { daySessionPick, daySessionsOf, oneLiveWords, sessionChoiceWords } from '../lib/admin/session-plan.js';
  import { can } from '../lib/access/can.js';
  import { participantPageUrl, qrImage } from '../lib/admin/admin-links.js';
  import {
    failureText as failed, goLiveLabel, goLiveWhy, levelCounts, otherSessionsOf, pickableClients, readinessHead, sinceText, todayLines, upsertSession as upsert,
  } from '../lib/admin/today-view.js';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import TodayControls from './TodayControls.svelte';
  import Lines from './ui/Lines.svelte';
  import TodayGoLive from './TodayGoLive.svelte';
  import TodayReadiness from './TodayReadiness.svelte';
  import TodaySessions from './TodaySessions.svelte';
  import TodayShare from './TodayShare.svelte';
  import TodayStatus from './TodayStatus.svelte';
  import { stickyIfFits } from '../lib/admin/sticky-fit.js';
  import { writeSummary } from '../lib/admin/session-summaries.js';

  type Client = { id: string; name: string; status?: string; logoUrl?: string | null; theme?: { assets?: { logo?: string | null; hero?: string | null } } | null };
  type Session = { id: string; clientId: string; date?: string; status?: string; participationMode?: string; activityFlow?: string; confidenceCheck?: boolean | null };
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
  let options = $state<unknown[]>([]);
  let roster = $state<{ id: string; enabled?: boolean }[] | null>(null);

  // The picker.
  let clientId = $state('');
  let date = $state(today);
  /** The session picked among the client's sessions that day (Prompt 21, Phase 3: several may be planned); null for the day's first open one. */
  let pickedSessionId = $state<string | null>(null);
  /** The date the last pick was made for (not state: nothing draws it). */
  let pickedDate = today;
  let inputsBusy = $state(false);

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
  const dateValid = $derived(isCalendarDate(date));
  // (Prompt 21, Phase 3: an Admin plans sessions on the client's page and a Producer starts one here. With nothing planned for the client that day, a
  // person who may plan as well as run (the PIN's legacy admin, a Super admin) goes live as before: Go live makes the day's session, <slug>-<date>.)
  const legacyId = $derived(client && dateValid ? dataService.sessionIdFor(client, date) as string : '');
  const daySessions = $derived(client && dateValid ? daySessionsOf(sessions, client.id, date) : []);
  const target = $derived(client && dateValid ? daySessionPick(sessions, client.id, date, pickedSessionId) : null);
  const targetId = $derived(target?.id ?? legacyId);
  /** The day has a session planned on the client's page (not only the one Go live made): Today offers the choice. */
  const planned = $derived(daySessions.some((session) => session.id !== legacyId));
  const sessionChoices = $derived(planned ? daySessions.map((session) => ({ id: session.id, label: sessionChoiceWords(session, daySessions, settings) })) : []);
  const mayRun = $derived(!access || can(access, 'events.run', { clientId: client?.id }));
  const mayPlan = $derived(!access || can(access, 'clients.manage', { clientId: client?.id }));
  const controlSession = $derived(sessions.find((session) => session.id === settings?.activeSessionId) ?? null);
  /** The live session's client, for the Animations switch. */
  const controlClient = $derived(controlSession ? clients.find((entry) => entry.id === controlSession.clientId) ?? null : null);
  const rows = $derived(evaluateReadiness({
    client, date: dateValid ? date : today, today, sections, questions, options, sessions, clients, target, roster, schema, mayPlan,
  } as never));
  const counts = $derived(levelCounts(rows));
  const blockers = $derived(counts.blockers);
  const warnings = $derived(counts.warnings);
  const alreadyLive = $derived(status.live && status.session?.id === targetId);
  const busy = $derived(checking || goingLive || controlsBusy);
  const why = $derived(goLiveWhy({ loaded, client, dateValid, inputsBusy, blockers, reason: blockers > 0 ? blockedReason(rows) : null, alreadyLive, date, mayRun }));
  const canGo = $derived(loaded && Boolean(client) && dateValid && !inputsBusy && blockers === 0 && !alreadyLive && !busy && mayRun);
  /** The known limit, said plainly when going live would take the place of another live session. */
  const oneLive = $derived(targetId ? oneLiveWords(status, { id: targetId }) : '');
  const pickable = $derived(pickableClients(clients, clientId));
  const otherSessions = $derived(otherSessionsOf(sessions, settings?.activeSessionId, status.live));

  const nameOf = (id: string) => clients.find((entry) => entry.id === id)?.name ?? id;

  /** The wall's address in a new tab (Results' Live display as the wall), while something is live. */
  const wallUrl = $derived(status.live && status.session ? `${window.location.pathname}#live-display/${status.session.id}/wall` : '');

  /** Prompt 45 (design pages 1 and 2): the readiness card's title and line, from the rows. */
  const head = $derived(readinessHead({ inputsBusy, blockers, warnings, passed: rows.filter((row: { level: string }) => row.level === 'pass').length }));
  /** The chip beside the session picker: Live (the session picked), another client's live session, or not live yet. */
  const liveChip = $derived(alreadyLive ? 'Live' : status.live ? `${status.client?.name ?? 'Another session'} is live` : 'Not live yet');
  /** The live session that End session ends (it sits in the readiness card's head while something is live). */
  const endable = $derived(status.live && controlSession && controlSession.status !== 'completed' ? controlSession : null);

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
    try {
      const data = await loadToday(dataService, { heldSchema: heldSchemaOf(dataService), clientId: keepPicker ? clientId : null, date: dateValid ? date : today, keepClient: keepPicker, sessionId: keepPicker ? pickedSessionId : null, access });
      holdSchema(dataService, data.schema);
      if (!alive) return;
      clients = data.clients as Client[];
      sessions = data.sessions as Session[];
      sections = data.sections as Section[];
      settings = data.settings as Settings | null;
      schema = data.schema as typeof schema;
      status = data.status;
      participants = data.participants;
      questions = data.questions;
      options = data.options;
      roster = data.roster as typeof roster;
      clientId = data.pickedClientId ?? '';
      loadError = '';
    } catch (cause) {
      if (alive) loadError = failed(cause, 'Could not load Today.');
    } finally {
      if (alive) loaded = true;
    }
  }

  /** Reads what readiness needs for the picked client and date (the questions and answers of its live activities). */
  async function recheckInputs({ everything = false } = {}) {
    if (!client) return;
    const version = ++inputsVersion;
    inputsBusy = true;
    try {
      if (everything) {
        await reload({ keepPicker: true });
        return;
      }
      const inputs = await loadReadinessInputs(dataService, { client, date: dateValid ? date : today, sections, sessions, sessionId: target?.id ?? null, access });
      if (!alive || version !== inputsVersion) return;
      questions = inputs.questions;
      options = inputs.options;
      roster = inputs.roster as typeof roster;
    } catch (cause) {
      if (alive && version === inputsVersion) problem = failed(cause, 'Could not check readiness.');
    } finally {
      if (alive && version === inputsVersion) inputsBusy = false;
    }
  }

  async function pickClient(event: Event) {
    clientId = (event.currentTarget as HTMLSelectElement).value;
    pickedSessionId = null;
    verified = '';
    problem = '';
    await recheckInputs();
  }

  /** A session picked among the client's sessions that day: its roster may differ. */
  async function pickSession(event: Event) {
    pickedSessionId = (event.currentTarget as HTMLSelectElement).value || null;
    verified = '';
    problem = '';
    await recheckInputs();
  }

  async function pickDate() {
    // (Safari sends a date field's change again when it loses the focus, as when Go live is pressed: the same date is not a new pick, and must not
    // re-check readiness under the press, which would land on a button that is off for that moment.)
    if (date === pickedDate) return;
    pickedDate = date;
    pickedSessionId = null;
    verified = '';
    problem = '';
    if (!dateValid) return;
    if (planned) { await recheckInputs(); return; }
    // The date decides which session the client would go live with, and so which roster counts.
    if (target?.participationMode === 'client-visit' || roster !== null) await recheckInputs();
  }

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

  function goLiveWanted(): Wanted | null {
    if (!client || !targetId) return null;
    const chosen = client;
    // A planned session: the Producer's Start. The day's session Go live made (or will make), as before.
    if (target && target.id !== legacyId) {
      const id = target.id;
      return { sessionId: id, client: chosen, date, run: () => startPlannedSession(dataService, id) as ReturnType<Wanted['run']> };
    }
    return { sessionId: targetId, client: chosen, date, run: () => goLive(dataService, { clientId: chosen.id, date }) as ReturnType<Wanted['run']> };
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
      {#if loaded && !loadError}<TodayStatus {status} {participants} since={sinceText(status.since, today)} {pollError} />{/if}
    </div>
    {#if loaded && !loadError}
      <section class="today__session">
        <div class="session__top">
          <h3 id="golive-heading" class="adm-label">Session</h3>
          <span class="chip" class:chip--live={alreadyLive} class:chip--amber={!alreadyLive} data-testid="live-chip">{liveChip}</span>
        </div>
        <TodayGoLive
          {pickable} {clientId} bind:date {busy} {why} {verified} {problem}
          onPickClient={pickClient} onPickDate={() => void pickDate()} {onNavigate}
          {sessionChoices} sessionId={target?.id ?? ''} onPickSession={(event) => void pickSession(event)} {oneLive}
        />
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
              onReopen={(session) => void reopenIt(session as Session)} onMakeLive={(session) => void attempt(sessionWanted(session as Session))} onShowAll={() => { allSessions = true; }}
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

  .session__top .chip:not(.chip--live) {
    text-transform: none;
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

    .today__title,
    .today__main {
      grid-column: span 7;
    }

    .today__session,
    .today__side {
      grid-column: span 5;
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
