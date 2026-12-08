<script lang="ts">
  // Today (Prompt 45, design pages 1 and 2): where the day stands, the client and session to go live with, readiness, Previous sessions, Session
  // settings and Share. Its state and actions are lib/admin/today-state.svelte.ts (Prompt 51, Phase D), its rules lib/admin/today-view.js,
  // today-sessions.js and admin-today.js; this file is its markup and its sheet.
  import Icon from './Icon.svelte';
  import { notLiveText } from '../lib/admin/admin-today.js';
  import { NO_SESSIONS, sessionOptionLabel, statusWords } from '../lib/admin/today-sessions.js';
  import { goLiveLabel, sinceText, todayLines } from '../lib/admin/today-view.js';
  import { ADD, createToday, type Client, type Session, type TodayProps } from '../lib/admin/today-state.svelte.js';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import TodayControls from './TodayControls.svelte';
  import Lines from './ui/Lines.svelte';
  import TodayPicker from './TodayPicker.svelte';
  import TodayReadiness from './TodayReadiness.svelte';
  import TodaySessions from './TodaySessions.svelte';
  import TodayShare from './TodayShare.svelte';
  import { stickyIfFits } from '../lib/admin/sticky-fit.js';

  let props: TodayProps & {
    /** Opens the Live display (Results) for a session. */
    onLiveDisplay: (sessionId: string) => void;
  } = $props();
  // (The props object itself, not a value read from it: the state reads access and the callbacks from it when it needs them.)
  // svelte-ignore state_referenced_locally
  const t = createToday(props);
</script>

<section class="today" aria-busy={!t.loaded || t.busy}>
  <!-- Prompt 45 (design pages 1 and 2): the head (Today, where the day stands, and the session to go live with its chip); then the readiness card
       (Check again, Go live or End session), Previous sessions; beside them Session settings and Share. No bottom bar. -->
  <header class="today__head">
    <div class="today__title">
      <h2>Today</h2>
      <p class="muted page-desc" data-testid="today-line"><Lines lines={todayLines(t.status.live)} /></p>
      {#if t.loaded && !t.loadError && !t.status.live && t.status.reason !== 'no-session'}<p class="muted small">{notLiveText(t.status)}</p>{/if}
      {#if t.pollError}<p class="muted small" role="status">Could not refresh just now ({t.pollError}). Trying again in a few seconds.</p>{/if}
    </div>
    {#if t.loaded && !t.loadError}
      <section class="today__session" aria-labelledby="golive-heading">
        <div class="session__top">
          <h3 id="golive-heading" class="adm-label">Session</h3>
          <!-- Prompt 47: the selected session's status (Upcoming, Live | N participants, In progress, Ended); none without a selection. -->
          {#if t.pillKind}<span class="chip pill" data-kind={t.pillKind} role="status" data-testid="session-pill" title={t.pillKind === 'live' ? `Live since ${sinceText(t.status.since, t.today)}` : undefined}><span class="sr-only">Session status:</span> {statusWords(t.pillKind, t.participants)}</span>{/if}
        </div>
        {#if t.groups.length === 0}
          <p class="muted">There are no active clients yet. <button class="link" type="button" onclick={() => props.onNavigate('clients')}>Add one on Clients</button>.</p>
        {:else}
          <div class="pickers">
            <TodayPicker id="today-client" label="Client" value={t.clientId} text={t.client?.name ?? ''} placeholder="Choose a client" disabled={t.busy}
              groups={t.groups.map((group) => ({ label: group.label, options: group.clients.map((entry) => ({ id: entry.id, label: entry.name, chip: entry.chip, kind: entry.chip === 'Live' ? 'live' : entry.chip ? 'upcoming' : '' })) }))}
              onChoose={t.pickClient} />
            <TodayPicker id="today-session" label="Session" value={t.sessionId} text={t.target && t.client ? sessionOptionLabel(t.target, t.client.name) : ''} placeholder={NO_SESSIONS.placeholder} disabled={t.busy || !t.client}
              groups={[{ options: t.options.length ? t.options : [{ id: ADD, label: NO_SESSIONS.add }] }]} onChoose={t.pickSession} />
          </div>
          {#if t.why}<p class="why" id="go-live-why" role="status" data-testid="go-live-why">{t.why}</p>{/if}
          {#if t.oneLive}<p class="why" data-testid="one-live">{t.oneLive}</p>{/if}
          {#if t.linkNotice}<p class="why" role="status" data-testid="link-notice">{t.linkNotice}</p>{/if}
          {#if t.verified}<p class="verified" role="status">{t.verified}</p>{/if}
          {#if t.problem}<p class="error" role="alert">{t.problem}</p>{/if}
        {/if}
      </section>
    {/if}
  </header>

  {#if !t.loaded}
    <div class="today__grid" aria-hidden="true">
      <div class="today__main"><div class="adm-card adm-skeleton"><span></span><span></span><span></span></div><div class="adm-card adm-skeleton"><span></span><span></span><span></span><span></span></div></div>
      <div class="today__side"><div class="adm-card adm-skeleton"><span></span><span></span><span></span></div></div>
    </div>
    <p class="sr-only" role="status">Loading Today...</p>
  {:else if t.loadError}
    <div class="panel-error adm-message adm-message--error" role="alert">
      <Icon name="alert-triangle" />
      <div>
        <h2>Could not load Today</h2>
        <p>{t.loadError}</p>
        <button class="btn" type="button" onclick={() => { t.loaded = false; void t.reload({ keepPicker: true }); }}>Try again</button>
      </div>
    </div>
  {:else}
    <div class="today__grid">
      <div class="today__main">
        <section class="card-panel" aria-labelledby="ready-heading" data-live={t.status.live}>
          <div class="ready__head">
            <div data-testid="readiness-summary" data-tone={t.head.tone}>
              <h3 id="ready-heading">{t.head.title}</h3>
              <p class="muted">{t.head.detail}{t.client ? ` For ${t.client.name}.` : ''}</p>
            </div>
            <div class="ready__actions">
              <button class="btn" type="button" onclick={() => void t.recheckInputs({ everything: true })} disabled={t.busy || t.inputsBusy}>Check again</button>
              {#if t.endable}<button class="btn btn--danger" type="button" data-testid="end-session" onclick={() => void t.endIt(t.endable!)} disabled={t.controlsBusy}>End session</button>{/if}
              {#if !t.alreadyLive}
                <button class="btn btn--primary" type="button" data-testid="go-live" onclick={() => void t.attempt(t.goLiveWanted())} disabled={!t.canGo} aria-describedby={t.why ? 'go-live-why' : undefined}>{goLiveLabel({ goingLive: t.goingLive, checking: t.checking, alreadyLive: t.alreadyLive })}</button>
              {/if}
            </div>
          </div>
          <TodayReadiness rows={t.rows} busy={t.busy} onRowAction={t.rowAction} />
        </section>

        {#if t.otherSessions.length > 0}
          <details class="card-panel others" open>
            <summary>
              <span><h3>Previous sessions</h3><span class="muted">Ended sessions can be reopened to view or run again.</span></span>
              <span class="others__chevron"><Icon name="chevron-down" /></span>
            </summary>
            <TodaySessions
              sessions={t.otherSessions} all={t.allSessions} busy={t.busy} nameOf={t.nameOf} canMakeLive={(session) => t.sessionWanted(session as Session) !== null}
              onReopen={(session) => void t.reopenIt(session as Session).then(() => t.select(session.clientId, session.id))}
              onMakeLive={(session) => { void t.select(session.clientId, session.id); void t.attempt(t.sessionWanted(session as Session)); }} onShowAll={() => { t.allSessions = true; }}
            />
          </details>
        {/if}
      </div>

      <div class="today__side" use:stickyIfFits>
        <section class="card-panel controls" aria-labelledby="controls-heading">
          <TodayControls
            controlSession={t.controlSession} controlClient={t.controlClient} owner={t.controlSession ? t.nameOf(t.controlSession.clientId) : ''} live={t.status.live} controlsBusy={t.controlsBusy}
            mayChange={t.mayChange} saveError={t.saveError} onRetry={() => t.retrySetting()}
            onSetMode={(mode) => void t.setMode(mode)} onSetFlow={(flow) => void t.setFlow(flow)} onSetCheck={(on) => void t.setCheck(on)}
            onMotionSaved={(written) => { t.clients = t.clients.map((entry) => (entry.id === written.id ? { ...entry, theme: written.theme as Client['theme'] } : entry)); }} onToast={props.onToast}
          />
        </section>

        {#if t.status.live && t.status.session}
          <section class="card-panel share" aria-labelledby="share-heading">
            <h3 id="share-heading">Share</h3>
            <TodayShare shareUrl={t.shareUrl} shareQr={t.shareQr} wallUrl={t.wallUrl} onLive={() => props.onLiveDisplay(t.status.session!.id)} onToast={props.onToast} />
          </section>
        {/if}
      </div>
    </div>
  {/if}
</section>

{#if t.confirmation}
  <ConfirmDialog
    title={t.confirmation.dialog.title}
    lead={t.confirmation.dialog.lead}
    points={t.confirmation.dialog.points}
    confirmLabel={t.confirmation.dialog.confirm}
    busy={t.goingLive}
    onCancel={() => { t.confirmation = null; }}
    onConfirm={() => { if (t.confirmation) void t.execute(t.confirmation.wanted); }}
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
