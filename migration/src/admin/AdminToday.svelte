<script lang="ts">
  // Today (Prompt 52, v2 design pages 3 to 10): a day at a time. The head (Session management, the day's title and line, the date navigator and
  // the place's time zone), the stats strip (Total sessions, Live now, Upcoming, Ended), the Live now panel (Prompt 72: every live session, whatever the day), then the Day schedule (Live now, Upcoming, and on another
  // day Ended; its rows select a session; only the selected one shows its readiness, the owner, 9 Dec 2026) with Previous sessions under it, and
  // beside them the selected session (live, ready to prepare with its checks, scheduled, or ended), its Session settings (changed while upcoming or live) and
  // Share session. Prompt 47's choosing is kept: the client picker is the "All clients" filter and the session picker the schedule's rows, the same
  // default selection and remembered pick (lib/admin/today-day.js openingPick); the date navigator filters what Today already read, so moving a day
  // costs no request. Its state and actions are lib/admin/today-state.svelte.ts, its rules lib/admin/today-day.js, today-view.js,
  // today-sessions.js and admin-today.js; this file is its markup and its sheet.
  import DatePicker from './ui/DatePicker.svelte';
  import Icon from './Icon.svelte';
  import { NO_SESSIONS, sessionName } from '../lib/admin/today-sessions.js';
  import { goLiveLabel, sinceText } from '../lib/admin/today-view.js';
  import {
    dayKind, fullDay, leftOpenWords, navDay, passedWords, phaseChip, scheduleLine, scheduledWords, sessionsWords, shiftDay, stageChip, startWords, timeRange, toLine, zoneShort, zoneWords,
  } from '../lib/admin/today-day.js';
  import { createToday, type Client, type Session, type TodayProps } from '../lib/admin/today-state.svelte.js';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import TodayControls from './TodayControls.svelte';
  import TodayLive from './TodayLive.svelte';
  import TodayPicker from './TodayPicker.svelte';
  import TodayReadiness from './TodayReadiness.svelte';
  import TodaySessions from './TodaySessions.svelte';
  import TodayShare from './TodayShare.svelte';
  import ViewOnly from './ViewOnly.svelte';
  import { stickyIfFits } from '../lib/admin/sticky-fit.js';

  let props: TodayProps & {
    /** Opens the Live display (Results) for a session. */
    onLiveDisplay: (sessionId: string) => void;
  } = $props();
  // (The props object itself, not a value read from it: the state reads access and the callbacks from it when it needs them.)
  // svelte-ignore state_referenced_locally
  const t = createToday(props);

  const zone = zoneShort();
  const zoneName = zoneWords();
  // (Prompt 68: Not held in the Ended group with the ended look. Prompt 71: every row's and the card's word is the one rule's, lib/admin/today-day.js
  // stageChip and phaseChip; Left open, started on an earlier day and never ended, in the Ended group with the warning look.)
  const kind = $derived(dayKind(t.day, t.today));
  const cardChip = $derived(phaseChip(t.phase));
  const scheduleItems = $derived(t.schedule.groups.flatMap((group) => group.items));
  /** In the schedule the arrows move between its rows (each a button; Enter or a click selects). */
  function onRowsKey(event: KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const rows = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button.slot')];
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    event.preventDefault();
    rows[(at + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus();
  }
</script>

<section class="today" aria-busy={!t.loaded || t.busy}>
  <header class="today__head">
    <div class="today__title">
      <p class="today__eyebrow">Session management</p>
      <h2 data-testid="today-title">{t.pageView.title}</h2>
      <p class="muted page-desc" data-testid="today-line">{t.pageView.line}</p>
      {#if t.pollError}<p class="muted small" role="status">Could not refresh just now ({t.pollError}). Trying again in a few seconds.</p>{/if}
    </div>
    <div class="today__when">
      <nav class="datenav" aria-label="Date">
        <button class="btn datenav__step" type="button" aria-label="Previous day" title="Previous day" onclick={() => t.showDay(shiftDay(t.day, -1))} disabled={!t.loaded}><Icon name="chevron-left" size={16} /></button>
        <DatePicker bare class="btn datenav__day" testid="today-date" label={`Date: ${fullDay(t.day)}. Choose another date`} value={t.day} today={t.today} counts={t.dayCounts} countLabel={sessionsWords} onchange={(value) => { if (value) t.showDay(value); }} disabled={!t.loaded}><Icon name="calendar" size={16} />{navDay(t.day)}</DatePicker>
        <button class="btn datenav__step" type="button" aria-label="Next day" title="Next day" onclick={() => t.showDay(shiftDay(t.day, 1))} disabled={!t.loaded}><Icon name="chevron-right" size={16} /></button>
        <button class="btn" type="button" data-testid="today-today" onclick={() => t.showDay(t.today)} disabled={!t.loaded} aria-pressed={kind === 'today'}>Today</button>
      </nav>
      {#if zoneName}<p class="muted small today__zone"><Icon name="clock" size={16} />{zoneName}</p>{/if}
    </div>
  </header>
  <!-- (Prompt 65: a role given Today to look at, a View cell of events.run, sees the day; Go live, End, Reopen and the settings ask can() themselves.) -->
  <ViewOnly readOnly={t.viewOnly} lock={false} words="Your role can look at today's sessions and their settings but not start or end them. Ask an admin if you need to." />

  {#if !t.loaded}
    <div class="today__grid" aria-hidden="true">
      <div class="today__main"><div class="adm-card adm-skeleton"><span></span><span></span><span></span><span></span></div></div>
      <div class="today__side" use:stickyIfFits><div class="adm-card adm-skeleton"><span></span><span></span><span></span></div></div>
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
    <dl class="stats" data-testid="today-stats">
      <div><dt>Total sessions</dt><dd>{t.schedule.counts.total}</dd></div>
      <div class="stats__live"><dt>Live now</dt><dd>{t.liveCount}</dd></div>
      <div><dt>Upcoming</dt><dd>{t.schedule.counts.upcoming}</dd></div>
      <div><dt>Ended</dt><dd>{t.schedule.counts.ended}</dd></div>
    </dl>

    <!-- (Prompt 72: every session that is live, whatever day is shown; the strip's Live now counts them all.) -->
    {#if t.liveNow.length > 0}
      <TodayLive cards={t.liveNow as never} all={t.allLive} selectedId={t.sessionId} busy={t.controlsBusy} onAll={() => { t.allLive = true; }}
        onOpen={(card) => t.openLive(card.session as Session)} onDisplay={(card) => props.onLiveDisplay(card.id)} onEnd={(card) => void t.endIt(card.session as Session)} />
    {/if}

    <div class="today__grid">
      <div class="today__main">
        <section class="card-panel schedule" aria-labelledby="schedule-heading">
          <div class="tcard__head">
            <div>
              <h3 id="schedule-heading">Day schedule</h3>
              {#if t.groups.length > 0 && (t.schedule.counts.total > 0 || t.clientFilter)}<p class="muted card-sub" data-testid="schedule-line">{scheduleLine(kind, t.schedule.counts)}</p>{/if}
            </div>
            {#if t.filterClients.length > 1 && (t.schedule.counts.total > 0 || t.clientFilter)}
              <div class="schedule__filter">
                <TodayPicker id="today-client" label="Client" value={t.clientFilter} text={t.clientFilter ? t.nameOf(t.clientFilter) : 'All clients'} placeholder="All clients" disabled={t.busy}
                  groups={[{ options: [{ id: '', label: 'All clients' }, ...t.filterClients.map((entry) => ({ id: entry.id, label: entry.name }))] }]}
                  onChoose={t.filterClient} />
              </div>
            {/if}
          </div>
          {#if t.groups.length === 0}
            <p class="muted">There are no active clients yet. <button class="link" type="button" onclick={() => props.onNavigate('clients')}>Add one on Clients</button>.</p>
          {:else if scheduleItems.length === 0}
            <div class="empty" data-testid="schedule-empty">
              <span class="empty__mark"><Icon name="calendar" /></span>
              <strong>{t.clientFilter ? `No sessions for ${t.nameOf(t.clientFilter)}` : kind === 'today' && t.schedule.previous.length ? 'Every session today has ended' : 'No sessions scheduled'}</strong>
              <p class="muted small">Use the date controls above to view another day.</p>
              {#if kind !== 'past'}<button class="link" type="button" onclick={() => props.onNavigate('clients')}>{NO_SESSIONS.add}</button>{/if}
            </div>
          {:else}
            <div class="slots__head" aria-hidden="true"><span>Time{zone ? ` (${zone})` : ''}</span><span>Session / client</span><span>Status</span></div>
            <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
            <div class="slots" role="group" aria-labelledby="schedule-heading" onkeydown={onRowsKey}>
              {#each t.schedule.groups as group (group.id)}
                <h4 class="slots__group" class:slots__group--live={group.id === 'live'} id="slots-{group.id}">{group.label}</h4>
                <ul class="slots__list" aria-labelledby="slots-{group.id}">
                  {#each group.items as item (item.session.id)}
                    {@const selected = item.session.id === t.sessionId}
                    {@const chip = selected && t.chip ? t.chip : stageChip(item.stage)}
                    <li>
                      <button class="slot" class:slot--selected={selected} type="button" aria-current={selected ? 'true' : undefined} data-session={item.session.id} data-stage={item.stage}
                        onclick={() => { if (!selected) void t.select(item.session.clientId, item.session.id); }}>
                        <span class="slot__time"><strong>{timeRange({ startTime: item.session.startTime }) || 'Any time'}</strong>{#if toLine(item.session)}<span class="small">{toLine(item.session)}</span>{/if}</span>
                        <span class="slot__what"><strong>{sessionName(item.session, item.clientName)}</strong><span class="small">{item.clientName}</span></span>
                        <span class="chip slot__chip" data-kind={chip.kind} data-testid={selected ? 'row-readiness' : undefined}>{chip.word}</span>
                        <span class="slot__go" aria-hidden="true"><Icon name="chevron-right" size={16} /></span>
                      </button>
                    </li>
                  {/each}
                </ul>
              {/each}
            </div>
          {/if}
        </section>

        {#if t.schedule.previous.length > 0}
          <section class="card-panel" aria-labelledby="previous-heading">
            <div class="tcard__head">
              <div>
                <h3 id="previous-heading">Previous sessions</h3>
                <p class="muted card-sub">Ended on {fullDay(t.day)}</p>
              </div>
              <span class="chip" data-kind="ended">{t.schedule.previous.length} ended</span>
            </div>
            <TodaySessions
              items={t.schedule.previous} busy={t.busy} mayReopen={(session) => t.sessionWanted(session as Session) !== null}
              onView={(session) => props.onLiveDisplay(session.id)} onToast={props.onToast}
              onReopen={(session) => void t.reopenIt(session as Session).then(() => t.select(session.clientId, session.id))}
            />
          </section>
        {/if}
      </div>

      <div class="today__side" use:stickyIfFits>
        {#if !t.target}
          <section class="card-panel side__empty" aria-labelledby="details-heading">
            <h3 id="details-heading">Session details</h3>
            <div class="empty">
              <strong>No session selected</strong>
              <p class="muted small">Session details appear here when you select a session.</p>
            </div>
            {#if t.linkNotice}<p class="why" role="status" data-testid="link-notice">{t.linkNotice}</p>{/if}
          </section>
        {:else}
          <section class="card-panel selected" aria-labelledby="golive-heading" data-live={t.alreadyLive} data-phase={t.phase}>
            <div class="tcard__head">
              <div>
                <p class="today__eyebrow">Selected session</p>
                <h3 id="golive-heading" class="selected__title">{sessionName(t.target, t.client?.name ?? '')}</h3>
                <p class="muted card-sub">{[t.client?.name, [timeRange(t.target), zone].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}</p>
              </div>
              <div class="selected__actions">
                {#if t.phase === 'prepare'}
                  <button class="btn" type="button" onclick={() => void t.recheckInputs({ everything: true })} disabled={t.busy || t.inputsBusy}><Icon name="refresh" size={16} />Check again</button>
                  {#if t.mayRun}<button class="btn btn--primary" type="button" data-testid="go-live" onclick={() => void t.attempt(t.goLiveWanted())} disabled={!t.canGo} aria-describedby={t.why ? 'go-live-why' : undefined}>{goLiveLabel({ goingLive: t.goingLive, checking: t.checking, alreadyLive: t.alreadyLive })}</button>{/if}
                {:else if cardChip}
                  <span class="chip pill" data-kind={cardChip.kind} role="status" data-testid="session-pill"><span class="sr-only">Session status:</span> {cardChip.word}</span>
                {/if}
                <!-- (End session: the live session, or a Left open one (Prompt 71); for a person who may run sessions, events.run, never an Admin.) -->
                {#if t.endable && t.mayRun}<button class="btn btn--danger" type="button" data-testid="end-session" onclick={() => void t.endIt(t.endable!)} disabled={t.controlsBusy}>End session</button>{/if}
                {#if t.phase === 'ended' && t.sessionWanted(t.target) !== null}<button class="btn" type="button" onclick={() => void t.reopenIt(t.target!)} disabled={t.busy}><Icon name="refresh" size={16} />Reopen</button>{/if}
              </div>
            </div>

            {#if t.phase === 'live'}
              <div class="state state--live" data-testid="readiness-summary" data-tone="live">
                <Icon name="check" size={18} />
                <div><p class="state__label">In progress</p><strong>This session is live</strong>
                  <p>Started at {sinceText(t.target.liveSince ?? null, t.today)}{zone ? ` ${zone}` : ''} · {t.participants} participant{t.participants === 1 ? '' : 's'}. Share the participant link or open the room display below.</p></div>
              </div>
            {:else if t.phase === 'prepare'}
              <div class="ready__head" data-testid="readiness-summary" data-tone={t.ready.tone}>
                <div>
                  <h4 id="ready-heading">{t.ready.title}</h4>
                  <p class="muted small">{t.ready.detail}</p>
                </div>
                {#if !t.inputsBusy && t.rows.length}<span class="chip" data-kind="ready"><Icon name="check" size={16} />{passedWords(t.rows.filter((row) => row.level === 'pass').length, t.rows.length)}</span>{/if}
              </div>
              <TodayReadiness rows={t.rows} busy={t.busy} onRowAction={t.rowAction} />
            {:else if t.phase === 'future'}
              <div class="state">
                <Icon name="clock" size={18} />
                <div><p class="state__label">Scheduled start</p><strong>{startWords(t.target, zone)}</strong>
                  <p>This session hasn’t started. Find the participant link in Share session below.</p></div>
              </div>
            {:else}
              <div class="state">
                <Icon name="clock" size={18} />
                <div><p class="state__label">Session status</p><strong>{t.phase === 'ended' ? 'This session has ended' : t.phase === 'left-open' ? 'This session was started but not ended' : 'This session did not go live'}</strong>
                  <p>{t.phase === 'left-open' ? leftOpenWords(t.target, zone) : scheduledWords(t.target, zone)}</p></div>
              </div>
            {/if}
            {#if t.why && t.phase === 'prepare' && t.mayRun}<p class="why" id="go-live-why" role="status" data-testid="go-live-why">{t.why}</p>{/if}
            {#if t.linkNotice}<p class="why" role="status" data-testid="link-notice">{t.linkNotice}</p>{/if}
            {#if t.verified}<p class="verified" role="status">{t.verified}</p>{/if}
            {#if t.problem}<p class="error" role="alert">{t.problem}</p>{/if}
          </section>

          <section class="card-panel controls" aria-labelledby="controls-heading">
            <TodayControls
              session={t.target} client={t.client} editable={t.settingsView.editable} line={t.settingsView.line} controlsBusy={t.controlsBusy}
              saveError={t.saveError} onRetry={() => t.retrySetting()}
              onSetMode={(mode) => void t.setMode(mode)} onSetFlow={(flow) => void t.setFlow(flow)} onSetCheck={(on) => void t.setCheck(on)}
              onMotionSaved={(written) => { t.clients = t.clients.map((entry) => (entry.id === written.id ? { ...entry, theme: written.theme as Client['theme'] } : entry)); }} onToast={props.onToast}
            />
          </section>

          <section class="card-panel share" aria-labelledby="share-heading">
            <div>
              <h3 id="share-heading">Share session</h3>
              <p class="muted card-sub">These links are for {sessionName(t.target, t.client?.name ?? '')} only.</p>
            </div>
            <TodayShare sessionId={t.target.id} name={sessionName(t.target, t.client?.name ?? '')} live={t.phase === 'live'} onLive={() => props.onLiveDisplay(t.target!.id)} onToast={props.onToast} />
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
    otherLabel={t.confirmation.otherDay && t.confirmation.dialog.move ? t.confirmation.dialog.keep : ''}
    onOther={() => void t.goLiveOnDay(false)}
    busy={t.goingLive}
    onCancel={() => { t.confirmation = null; }}
    onConfirm={() => { if (t.confirmation?.otherDay) void t.goLiveOnDay(Boolean(t.confirmation.dialog.move)); else if (t.confirmation) void t.execute(t.confirmation.wanted); }}
  />
{/if}

<style>
  .today {
    display: grid;
    gap: var(--adm-s5);
  }

  /* The head (design pages 3, 8 to 10): the eyebrow, the day's title and its line on the left; the date navigator and the time zone on the right. */
  .today__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--adm-s4) var(--adm-gutter);
  }

  .today__title {
    display: grid;
    gap: var(--adm-s2);
    align-content: start;
    min-width: 0;
  }

  .today__title h2 {
    margin: 0;
    font-size: var(--adm-fs-display);
    line-height: var(--adm-lh-display);
    font-weight: var(--fw-bold);
    letter-spacing: -0.02em;
  }

  .today__title p {
    margin: 0;
  }

  .today__eyebrow {
    margin: 0;
    color: var(--adm-primary);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-bold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .today__when {
    display: grid;
    gap: var(--adm-s2);
    justify-items: end;
  }

  .datenav {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  .datenav .datenav__step {
    width: var(--adm-control-h);
    padding: 0;
  }

  /* (One width for every date, so the arrows do not move under the pointer.) */
  .datenav :global(.datenav__day) {
    min-width: 13.5rem;
  }

  .today__zone {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s1);
    margin: 0;
  }

  /* The stats strip (design page 3): four figures in one card, a rule between them. */
  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    margin: 0;
    padding: var(--adm-s3) 0;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius);
    background: var(--adm-surface);
  }

  .stats > div {
    display: flex;
    flex-direction: row-reverse;
    justify-content: flex-end;
    align-items: baseline;
    gap: var(--adm-s3);
    padding: 0 var(--adm-s4);
  }

  .stats > div + div {
    border-left: 1px solid var(--adm-line);
  }

  .stats dt {
    color: var(--adm-text-2);
    font-size: var(--adm-fs-body);
    font-weight: var(--fw-semibold);
  }

  .stats dd {
    margin: 0;
    font-size: var(--adm-fs-figure);
    line-height: var(--adm-lh-figure);
    font-weight: var(--fw-bold);
  }

  .stats__live dd {
    color: var(--adm-primary);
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

  /* The design's two columns, 548 + 708 of 1,280 (about 3 : 4), from 1,000 px; one column under it. */
  @media (min-width: 1000px) {
    .today__grid {
      grid-template-columns: minmax(0, 3fr) minmax(0, 4fr);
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
    font-size: var(--adm-fs-h2);
    line-height: 1.75rem;
    font-weight: var(--fw-bold);
  }

  .tcard__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--adm-s3);
  }

  .tcard__head > div:first-child {
    flex: 1 1 14rem;
    display: grid;
    gap: var(--adm-s1);
    min-width: 0;
  }

  .tcard__head p,
  .card-sub {
    margin: 0;
  }

  .schedule__filter :global(.field__label) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  /* The schedule (design pages 3 to 5, 8, 10): its head row, the groups' labels, and a row per session: its time, its title and client, its chip
     and a chevron. The selected row has the primary's edge on its wash. */
  .slots__head {
    display: grid;
    grid-template-columns: 6.5rem minmax(0, 1fr) auto;
    gap: var(--adm-s3);
    padding: var(--adm-s2) var(--adm-s3);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface-2);
    color: var(--adm-text-2);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-bold);
    text-transform: uppercase;
  }

  .slots {
    display: grid;
    gap: var(--adm-s2);
  }

  .slots__group {
    margin: var(--adm-s2) 0 0;
    color: var(--adm-text-2);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-bold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .slots__group--live {
    color: var(--adm-primary);
  }

  .slots__list {
    display: grid;
    gap: var(--adm-s2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .slot {
    display: grid;
    grid-template-columns: 6.5rem minmax(0, 1fr) auto auto;
    align-items: center;
    gap: var(--adm-s3);
    width: 100%;
    padding: var(--adm-s3);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
    color: var(--adm-ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .slot:hover {
    border-color: var(--adm-line-strong);
  }

  .slot[data-stage='live'] {
    background: var(--adm-primary-wash);
  }

  .slot--selected,
  .slot--selected:hover {
    border: 2px solid var(--adm-primary);
    padding: calc(var(--adm-s3) - 1px);
    background: var(--adm-primary-wash);
  }

  .slot__time,
  .slot__what {
    display: grid;
    min-width: 0;
  }

  .slot__time .small,
  .slot__what .small {
    color: var(--adm-text-2);
  }

  .slot__what strong {
    overflow-wrap: anywhere;
  }

  .slot__go {
    display: flex;
    color: var(--adm-text-2);
  }

  /* An empty day or panel (design page 9): a mark on the wash, then its words, in the middle. */
  .empty {
    display: grid;
    justify-items: center;
    gap: var(--adm-s1);
    padding: var(--adm-s7) var(--adm-s4);
    text-align: center;
  }

  .empty p {
    margin: 0;
  }

  /* (D7's least target, 32 px, as the Previous links: the link stands on its own line, not inside a sentence.) */
  .empty .link {
    min-height: 32px;
  }

  .empty strong {
    font-size: var(--adm-fs-h2);
  }

  .empty__mark {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 56px;
    height: 56px;
    margin-bottom: var(--adm-s3);
    border-radius: var(--adm-radius);
    background: var(--adm-primary-wash);
    color: var(--adm-primary);
  }

  .side__empty h3 {
    padding-bottom: var(--adm-s4);
    border-bottom: 1px solid var(--adm-line);
  }

  /* The selected session (design pages 3 to 5, 8, 10): its eyebrow, title and when, its buttons or chip; a rule; then its state. */
  .selected__title {
    font-size: var(--adm-fs-title);
    line-height: 2rem;
  }

  .selected > .tcard__head {
    padding-bottom: var(--adm-s4);
    border-bottom: 1px solid var(--adm-line);
  }

  .selected__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--adm-s2);
  }

  .pill {
    min-height: 24px;
  }

  .state {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: var(--adm-s3);
    padding: var(--adm-s3) var(--adm-s4);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface-2);
  }

  .state > :global(.icon) {
    margin-top: 20px;
    color: var(--adm-text-2);
  }

  .state--live {
    border-color: var(--adm-primary-wash-2);
    background: var(--adm-primary-wash);
  }

  .state--live > :global(.icon) {
    color: var(--adm-primary);
  }

  .state p {
    margin: 0;
    font-size: var(--adm-fs-small);
  }

  .state__label {
    color: var(--adm-primary);
    font-weight: var(--fw-bold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .state strong {
    display: block;
    font-size: var(--adm-fs-h3);
  }

  .state--live strong {
    color: var(--adm-primary);
  }

  .ready__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--adm-s3);
  }

  .ready__head h4 {
    margin: 0;
    font-size: var(--adm-fs-h2);
    font-weight: var(--fw-bold);
  }

  .ready__head p {
    margin: var(--adm-s1) 0 0;
  }

  .ready__head .chip {
    gap: var(--adm-s1);
  }

  .why {
    margin: 0;
    color: var(--adm-text-2);
  }

  .verified,
  .error {
    margin: 0;
    padding: var(--adm-s2) var(--adm-s3);
    border-radius: var(--adm-radius-sm);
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
    font-weight: var(--fw-semibold);
    cursor: pointer;
  }

  .panel-error h2 {
    margin: 0 0 var(--adm-s1);
    font-size: var(--adm-fs-h2);
  }
</style>
