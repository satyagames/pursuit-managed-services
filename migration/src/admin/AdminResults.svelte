<script lang="ts">
  // Admin → Results (Phase 7; Prompt 34: the sessions on the left, the one chosen on the right; Prompt 56, Phase 5: the Dec 11 design, pages
  // 47 to 57: Refresh in the head, Download in the row under it, the three figures in one strip, the chosen session's card, and Charts and
  // People as panels on the warm ground; Restart, Remove and the files are dialogs). Its state and actions are
  // lib/admin/results-state.svelte.ts (Prompt 51, Phase D), its rules lib/admin/admin-results.js; this file is its markup and its sheet.
  // Prompt 76: the one Sessions view in two places: Results → Sessions (ResultsTab.svelte, no client) and a client's Session results
  // (ClientResults.svelte, `clientId`: that client's sessions only, the head titled as the item, and the empty state's way to Sessions & team).
  import Select from './ui/Select.svelte';
  import { isRunning, statusOf } from '../lib/admin/today-sessions.js';
  import { localDay } from '../lib/results/fiscal-period.js';
  import * as dataService from '../lib/data/dataService.js';
  import Icon from './Icon.svelte';
  import ResultsHead from './ResultsHead.svelte';
  import Fold from './ui/Fold.svelte';
  import { REMOVE_VISIT, answersWords, canRemoveVisit, codeCounts, glanceOf, leadFigures, longDay, rowStatusClass, rowStatusText, liveWord, visitHistory } from '../lib/admin/admin-results.js';
  import { dayWords, sessionTitle } from '../lib/access/people.js';
  import Modal from './ui/Modal.svelte';
  import { answerCounts, answersFrom } from '../lib/results/results-chart-model.js';
  import { GuestAvatar } from '../preview/index.js';
  import { DELETE_SESSION, deleteSessionWarning } from '../lib/admin/session-delete.js';
  import Pager from './ui/Pager.svelte';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import ReportExports from './ReportExports.svelte';
  import { wallLink } from '../lib/admin/live-wall.js';
  import ConfidenceShift from './ConfidenceShift.svelte';
  import ResultCard from './charts/ResultCard.svelte';
  import { createResults, type ResultsProps, type TrackRow, type SessionCard, type Deleting } from '../lib/admin/results-state.svelte.js';

  let props: ResultsProps = $props();
  // (The props object itself: the state reads each prop from it when it needs it.)
  // svelte-ignore state_referenced_locally
  const t = createResults(props);
  /** The Download dialog of the session shown. */
  let downloading = $state(false);
  /** Restart's choice: the very beginning, or the start of the activity chosen in the select. */
  let from = $state<'' | 'beginning' | 'activity'>('');
  let activityId = $state('');
  const restartSections = $derived(t.restartTrack ? t.cards.find((card) => card.results.session.id === t.restartIn)?.results.sections ?? [] : []);
  function chooseFrom(next: 'beginning' | 'activity') {
    from = next;
    if (next === 'activity' && !activityId) activityId = restartSections[0]?.id ?? '';
    t.restartSectionId = next === 'beginning' ? null : activityId || undefined;
  }
  function openRestart(row: TrackRow, sessionId: string) {
    from = '';
    activityId = '';
    t.openRestart(row, sessionId);
  }
  const time = (value?: string | null) => (value ? new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  const twoDigits = (index: number) => String(index + 1).padStart(2, '0');
  // (Prompt 71: a session's word, its chip's look and the refresh note come from the one rule, lib/admin/today-sessions.js, given the live session
  // as this screen already reads it and the local day: Live and In progress run; Left open and Ended do not.)
  const today = localDay();
</script>

<section class="panel sessions-panel" aria-busy={t.face.loading || t.busy}>
  <!-- (Design pages 47 and 49: the eyebrow, the title and its line; Refresh at the top right with the time under it. ResultsHead.svelte.) -->
  <ResultsHead focusable bind:heading={t.pageHeading} updated={t.updated} busy={t.busy} onRefresh={() => t.refreshAll()}
    title={props.clientId ? 'Session results' : undefined} eyebrow={props.clientId ? '' : undefined} id={props.clientId ? 'client-results-heading' : undefined} />
  <!-- (The view switch on the left; Hide names and Download, the chosen session's files, on the right.) -->
  <div class="results-actions">{@render t.viewSwitch?.()}<span class="results-actions__gap"></span><label class="choice" title={t.mayName ? undefined : 'Your role does not show guests\' names'}><input type="checkbox" checked={t.hideNames} disabled={!t.mayName} onchange={(event) => t.onHideNames((event.currentTarget as HTMLInputElement).checked)} /><span>Hide names</span></label>{#if t.shownCard ? t.may('results.export', t.shownCard.results.session) : t.mayExport}<button class="btn btn--primary btn--small btn--with-icon" type="button" data-testid="results-download" aria-haspopup="dialog" disabled={!t.shownCard} onclick={() => { downloading = true; }}>Download<Icon name="chevron-down" size={16} /></button>{/if}</div>
  {#if t.shownCard && t.may('results.export', t.shownCard.results.session)}
    {#key t.shownCard.results.session.id}<ReportExports bind:open={downloading} banner sessionId={t.shownCard.results.session.id} clientName={t.shownCard.clientName} hideNames={t.hideNames} access={props.access ?? null} session={t.shownCard.results.session} onToast={t.onToast} />{/key}
  {/if}
  <AsyncPanel loader={t.face} label="Loading results..." none={t.sessionRows.length === 0}>
  {#snippet empty()}<div class="adm-empty"><Icon name="bar-chart" /><p>No sessions yet. Results appear here once a session has gone live on Today.</p>{#if props.onPlan}<button class="link" type="button" data-testid="results-plan" onclick={props.onPlan}>Plan a session in Sessions &amp; team</button>{/if}</div>{/snippet}
  {#snippet content()}
    <!-- (Prompt 38: three figures first, for the session shown, the newest unless another is chosen; then the sessions. Design: one strip.) -->
    {#if t.shownCard}
      <section class="adm-card lead" aria-labelledby="lead-heading" data-testid="results-lead">
        <h3 id="lead-heading" class="sr-only">{t.shownCard.owner}{t.shownCard.results.session.date ? ` · ${t.shownCard.results.session.date}` : ''}</h3>
        <ul class="lead__figures">
          {#each leadFigures(t.shownCard.tracks, t.shownCard.results.confidenceCheck ?? null) as each (each.key)}
            <li class="lead__figure" data-lead={each.key}><span class="lead__label">{each.label}</span><span class="adm-figure lead__number">{each.figure}</span>{#if each.note}<span class="lead__note">{each.note}</span>{/if}</li>
          {/each}
        </ul>
      </section>
    {/if}
    <div class="results-layout">
      <nav class="session-list adm-card" aria-labelledby="sessions-heading">
        <div class="session-list__head"><h3 id="sessions-heading">Sessions</h3><p class="muted">Open a session to see its results.</p></div>
        <ul class="session-list__items">
          {#each t.visible as row (row.id)}
            {@const held = t.cards.find((card) => card.results.session.id === row.id)}
            {@const running = isRunning(statusOf(row, today))}
            <li>
              <button class="session-list__item" type="button" data-open-session={row.id} aria-current={row.id === t.shownId ? 'true' : undefined} onclick={() => void t.choose(row.id)}>
                <!-- (The client and the status's chip; the session's title; then its day and, once read, its answers.) -->
                <span class="session-list__name">{t.namesHeld.get(row.clientId) ?? row.clientId}</span>
                <span class="chip session-list__status" class:chip--ok={running} class:chip--idle={!running}>{liveWord(row, today, t.joined[row.id])}</span>
                {#if sessionTitle(row)}<span class="session-list__title">{sessionTitle(row)}</span>{/if}
                <span class="session-list__meta"><span>{dayWords(row.date)}</span>{#if held}<span class="session-list__answers">· {answersWords(held)}</span>{/if}</span>
              </button>
            </li>
          {/each}
        </ul>
        <Pager state={t.where} label="Pages of sessions" heading={t.pageHeading} onPage={t.goToPage} />
      </nav>
      <div class="results-layout__session">
        {#if t.shownCard}{@render sessionCard(t.shownCard)}
        {:else if t.shownId || t.opening.length}<div class="adm-card adm-skeleton" aria-hidden="true"><span></span><span></span><span></span><span></span></div><p class="sr-only" role="status">Loading this session...</p>{/if}
      </div>
    </div>
  {/snippet}
  </AsyncPanel>

  {#if t.deleting}
    {@const warning = deleteSessionWarning({ clientName: t.deleting.card.clientName || t.deleting.card.owner, title: sessionTitle(t.deleting.card.results.session), date: t.deleting.card.results.session.date, status: t.deleting.card.results.session.status }, t.deleting.counts)}
    <ConfirmDialog eyebrow="Danger" title={warning.title} lead={warning.lead} confirmLabel={t.deleting.failed ? DELETE_SESSION.retry : DELETE_SESSION.confirm} cancelLabel={DELETE_SESSION.cancel}
      tone="danger" busy={t.deleting.working} status={t.deleting.status} error={t.deleting.error} onConfirm={() => void t.confirmDelete()} onCancel={t.closeDelete}>
      <div class="delete-goes" data-testid="delete-goes"><strong>{warning.heading}</strong><ul>{#each warning.items as item (item)}<li>{item}</li>{/each}</ul></div>
      <ul class="delete-notes">{#each warning.points as point (point)}<li>{point}</li>{/each}</ul>
      {#if t.may('results.export', t.deleting.card.results.session)}
        <div class="delete-keep">
          <strong>{DELETE_SESSION.keepFirst}</strong>
          <ReportExports trigger sessionId={t.deleting.card.results.session.id} clientName={t.deleting.card.clientName} hideNames={t.hideNames} onToast={t.onToast} />
        </div>
      {/if}
    </ConfirmDialog>
  {/if}

  {#if t.removing}
    <ConfirmDialog eyebrow="People" title={REMOVE_VISIT.title(t.removing.name)} lead={REMOVE_VISIT.lead} points={[REMOVE_VISIT.code]} confirmLabel={REMOVE_VISIT.confirm} tone="danger" busy={t.busy}
      onConfirm={() => void t.confirmRemove()} onCancel={t.closeRemove} />
  {/if}

  {#if t.restartTrack}{@render restartDialog(t.restartTrack)}{/if}
</section>

<!-- The session chosen (design pages 47 to 52): its card (the head, Live display, At a glance); the charts, open unless folded; the people, folded; Danger last. -->
{#snippet sessionCard(card: SessionCard)}
      {@const session = card.results.session}
      {@const answered = answerCounts(card.results.sections.flatMap((section) => section.questions))}
      {@const running = isRunning(statusOf(session, today))}
      <article class="card" data-session={session.id} aria-busy={t.deleting?.working && t.deleting.card.results.session.id === session.id}>
        <section class="adm-card chosen">
          <header class="card__head chosen__head">
            <div class="chosen__words">
              <p class="page-eyebrow">Selected session</p>
              <strong class="session__title" data-card-title tabindex="-1">{card.owner}</strong>
              <span class="muted chosen__day">{[sessionTitle(session), longDay(session.date) || (session.date ?? '')].filter(Boolean).join(' · ')}</span>
            </div>
            <span class="chip chosen__status" class:chip--ok={running} class:chip--idle={!running}>{#if running}<span class="chosen__dot" aria-hidden="true"></span>{/if}{liveWord(session, today, t.joined[session.id])}</span>
            {#if t.may('results.live', session)}<a class="btn btn--small session__live" href={wallLink(window.location.href, session.id)} target="_blank" rel="noopener">Live display<span class="sr-only"> (opens in a new tab)</span><Icon name="external" size={16} /></a>{/if}
          </header>
          <h3 class="chosen__glance" id={`glance-${session.id}`}>At a glance</h3>
          <ul class="glance" aria-labelledby={`glance-${session.id}`}>
            {#each glanceOf(card.tracks, answered) as each (each.key)}<li class="glance__item" data-glance={each.key}><span class="glance__label">{each.label}</span><span class="glance__figure">{each.figure}</span></li>{/each}
          </ul>
          {#if running}<p class="chosen__live" data-testid="live-refresh-note"><span class="chosen__dot" aria-hidden="true"></span>Live results refresh every 15 seconds on SharePoint, and every few seconds locally.</p>{/if}
          {#if card.unreadable}<p class="chosen__unreadable" role="status" data-testid="unreadable-notice"><Icon name="alert-triangle" size={18} /><strong>{card.unreadable}</strong></p>{/if}
        </section>
        <!-- (Phase 12, F-08: the charts before the people. Prompt 34: open unless folded, the confidence check first.) -->
        <details class="tally" open={!t.shutResults.includes(session.id)} ontoggle={(event) => { const isOpen = (event.currentTarget as HTMLDetailsElement).open; if (isOpen) void t.readRosterForFaces(session.id); t.shutResults = isOpen ? t.shutResults.filter((id) => id !== session.id) : [...new Set([...t.shutResults, session.id])]; }}>
          <summary class="tally__summary"><span class="tally__words"><span class="tally__title">Charts</span><span class="muted">{answered.answers ? 'One card per question, grouped by activity.' : 'No answers yet. Charts appear as guests respond.'} {answersFrom(answered)}</span></span><span class="tally__mark"><Icon name="chevron-right" size={16} /></span></summary>
          {#if !t.shutResults.includes(session.id)}
            <div class="tally__charts">
              {#if card.results.confidenceCheck}<ConfidenceShift check={card.results.confidenceCheck} />{/if}
              {#each card.charts as section, at (section.id)}
                <h3 class="tally__section"><span class="tally__number">{twoDigits(at)} ·&nbsp;</span>{section.title}</h3>
                <!-- (Prompt 39: cards of one width and one height in a row; Art of the Possibility the whole row.) -->
                <div class="tally__grid">
                  {#each section.charts as chart (chart.id)}
                    <div class="tally__cell" class:tally__cell--wide={chart.kind === 'matrix'}>
                      <ResultCard {chart} withNames marked selected={t.chosen[`${session.id}/${chart.id}`] ?? null} onSelect={(id) => { t.chosen = { ...t.chosen, [`${session.id}/${chart.id}`]: id }; }} level={4} />
                    </div>
                  {/each}
                </div>
              {/each}
            </div>
          {/if}
        </details>
        <!-- (Prompt 33: the people who took part are folded under the charts, closed on every visit; Prompt 34: the QR codes' count beside them.) -->
        <Fold title="People" drawn summary={[card.tracks.length === 1 ? '1 person' : `${card.tracks.length} people`, card.codes.length ? `QR codes: ${codeCounts(card.codes)}` : ''].filter(Boolean).join(' · ')} testid="participant-details">
          {#if card.tracks.length === 0}<p class="card__note muted">No one has joined yet: people appear here as their iPads open the session.</p>
          {:else}
            <!-- (Design page 49: one row a guest under six heads. The heads are for the eye; each row says its own facts in words.) -->
            <div class="guests">
              <div class="guests__heads" aria-hidden="true" data-testid="guest-heads"><span>Guest</span><span>Answers</span><span>Joined / method</span><span>Visit history</span><span>Status</span><span>Actions</span></div>
              <ul class="rows rows--flat guests__rows">
                {#each card.tracks as row (row.track.id)}
                  {@const history = [visitHistory(row.track), row.track.restartedAt ? `Restarted ${time(row.track.restartedAt)}` : ''].filter(Boolean).join(' · ')}
                  <li class="row guest">
                    <span class="guest__who">{#if t.sourcesHeld.has(session.id)}<GuestAvatar src={row.pictureUrl ?? null} size={32} />{/if}<span class="row__title">{row.name}</span></span>
                    <span class="guest__answers" data-cell="answers">{row.answered} of {row.total}<span class="sr-only"> questions answered</span></span>
                    <span class="guest__joined" data-cell="joined"><span class="sr-only">joined </span>{time(row.track.createdAt)} · {row.track.joinedVia === 'qr' ? 'QR code' : 'Participant link'}</span>
                    <span class="guest__history" data-cell="history">{history || '—'}</span>
                    <span class="guest__state"><span class={rowStatusClass(row.status)}>{rowStatusText(row.status)}</span></span>
                    <span class="guest__actions">
                      {#if canRemoveVisit(row, session)}{#if t.may('events.run', session)}<button class="btn btn--small" type="button" onclick={() => t.openRemove(row)} disabled={t.busy}>Remove...</button>{/if}{/if}
                      {#if t.may('events.run', session)}<button class="btn btn--small" type="button" data-restart={row.track.id} aria-haspopup="dialog" onclick={() => openRestart(row, session.id)} disabled={t.busy || row.status === 'unreadable'} title={row.status === 'unreadable' ? `Its saved answers cannot be read, so they cannot be restarted. Correct or delete the damaged item in the ${dataService.sharePointListTitles().responses} list.` : undefined}>Restart...</button>{/if}
                    </span>
                  </li>
                {/each}
              </ul>
            </div>
          {/if}
        </Fold>
        <!-- (Phase 16: Delete opens a warning; only its confirming button deletes. Prompt 38: the Danger area, last and set apart.) -->
        {#if t.may('results.delete', session)}<section class="adm-card card__foot danger" data-danger aria-labelledby={`danger-${session.id}`}><div><h4 id={`danger-${session.id}`}>Danger</h4><p>Deleting removes this session's answers, iPads and codes for good. Download what you need first.</p></div><button class="btn btn--small btn--danger-solid" type="button" data-delete-session onclick={() => t.openDelete(card)} disabled={t.busy}>{DELETE_SESSION.button}</button></section>{/if}
      </article>
{/snippet}

<!-- Restart (design page 50): a dialog; the very beginning, or the start of an activity chosen in the select. Nothing is chosen at first. -->
{#snippet restartDialog(target: TrackRow)}
  <Modal eyebrow="People" title={`Restart ${target.name}`} lead="Choose where this guest should start again. Only their answers from that point onward will be removed." busy={t.busy} width={440} testid="restart-dialog" onClose={t.closeRestart}>
    <fieldset class="restart" role="radiogroup" aria-labelledby="restart-point">
      <legend class="field__label" id="restart-point">Restart point</legend>
      <label class="choice"><input type="radio" name="restart-from" data-autofocus checked={from === 'beginning'} onchange={() => chooseFrom('beginning')} disabled={t.busy} /><span>Very beginning</span><span class="muted small">removes all of their answers</span></label>
      <label class="choice"><input type="radio" name="restart-from" checked={from === 'activity'} onchange={() => chooseFrom('activity')} disabled={t.busy || restartSections.length === 0} /><span>Start of an activity</span></label>
    </fieldset>
    {#if from === 'activity'}
      <label class="field"><span class="field__label">Activity</span>
        <Select value={activityId} options={restartSections.map((section, at) => ({ value: section.id, label: `${twoDigits(at)} · ${section.title} (${t.answeredIn(target.track.id, section)} of ${section.questions.length} answered${section.enabled ? '' : ', not live'})` }))}
          onchange={(value) => { activityId = value; t.restartSectionId = activityId; }} disabled={t.busy} />
      </label>
    {/if}
    {#snippet actions()}
      <button class="btn" type="button" onclick={t.closeRestart} disabled={t.busy}>Cancel</button>
      <button class="btn btn--primary" type="button" onclick={() => void t.confirmRestart()} disabled={t.busy || t.restartSectionId === undefined}>{t.busy ? 'Restarting...' : 'Restart guest'}</button>
    {/snippet}
  </Modal>
{/snippet}

<style>
  /* The view switch on the left; Hide names and Download on the right. */
  .results-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: var(--adm-s4);
    gap: var(--adm-s3);
  }

  .results-actions__gap {
    flex: 1 1 0;
  }

  /* (Prompt 38; design page 47) The three figures Results leads with: one strip, a label over each figure and a line under it. */
  .lead {
    margin-bottom: var(--adm-s5);
  }

  .lead__figures {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--adm-gutter);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .lead__figure {
    display: grid;
    align-content: start;
    gap: var(--adm-s1);
    min-width: 0;
  }

  .lead__label {
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
  }

  .lead__number {
    color: var(--adm-ink);
    font-size: 1.75rem;
    line-height: 1.15;
  }

  /* (Hide names is a plain checkbox and its words in this row, as drawn: the box and the words on one line, level with Download.) */
  .results-actions :global(.choice) {
    align-items: center;
    min-height: var(--adm-control-h);
    padding: 0;
    border: 0;
    background: transparent;
    font-size: var(--adm-fs-body);
  }

  .results-actions :global(.choice span) {
    font-weight: var(--fw-regular);
  }

  .lead__note {
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-label);
  }

  .lead__figure[data-lead='shift'] .lead__number {
    color: var(--adm-primary);
  }

  @media (max-width: 640px) {
    .lead__figures {
      grid-template-columns: 1fr;
    }
  }

  /* The Delete warning (design page 52): what goes, in the danger wash; what is kept, under it; then the files. */
  .delete-goes {
    display: grid;
    gap: var(--adm-s1);
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-danger-wash);
    color: var(--adm-danger);
    font-size: var(--adm-fs-body);
  }

  .delete-goes ul,
  .delete-notes {
    margin: 0;
    padding-left: var(--adm-s5);
  }

  .delete-notes {
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-small);
  }

  .delete-keep {
    display: grid;
    gap: var(--adm-s2);
    font-size: var(--adm-fs-body);
  }

  .restart {
    display: grid;
    gap: var(--adm-s2);
    margin: 0;
    padding: 0;
    border: 0;
  }

  /* Charts (design pages 47 and 48): a panel on the warm ground; its head is the summary: the title over a line, the chevron in a square. */
  .tally {
    border: 1px solid var(--adm-line-soft);
    border-radius: var(--adm-radius);
    background: var(--adm-warm);
  }

  .tally > .tally__summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s4);
    padding: var(--adm-s4) var(--adm-s5);
    border-radius: var(--adm-radius);
    list-style: none;
    cursor: pointer;
  }

  .tally > .tally__summary::-webkit-details-marker {
    display: none;
  }

  .tally__words {
    display: grid;
    gap: var(--adm-s1);
    min-width: 0;
    font-size: var(--adm-fs-body);
  }

  .tally__title {
    font-size: var(--adm-fs-h2);
    font-weight: var(--fw-bold);
    line-height: var(--adm-lh-h2);
  }

  .tally__mark {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--adm-control-h);
    height: var(--adm-control-h);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
  }

  .tally__mark :global(.icon) {
    color: var(--adm-ink-2);
    transition: transform var(--motion-duration-cell) var(--motion-ease-standard);
  }

  /* (Prompt 59, design pages 49 and 55: the chevron points down when shut and up when open.) */
  .tally__mark :global(.icon) {
    transform: rotate(90deg);
  }

  .tally[open] .tally__mark :global(.icon) {
    transform: rotate(-90deg);
  }

  .tally__charts {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 0 var(--adm-s4) var(--adm-s4);
  }

  /* Each activity's title: "01 · Knowledge check", in the primary, over its cards. */
  .tally__section {
    margin: var(--adm-s2) 0 0;
    color: var(--adm-primary);
    font-size: var(--adm-fs-small);
    line-height: var(--adm-lh-small);
  }

  /* Prompt 39: the cards of a row one width and one height (the open names of one card make its row taller, every card with it). Art of the
     Possibility takes the whole row. */
  .tally__grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr); /* Prompt 59 (design page 49): one card to a row, the whole width */
    gap: 10px;
  }

  /* (Prompt 59, Phase 3) A card far below the fold is laid out and painted when it comes near the window, not before: a long session is ready
     sooner. Every card stays in the page (the reader, Tab, find-in-page and print reach it); `auto` remembers a drawn card's real height. */
  .tally__cell {
    display: grid;
    min-width: 0;
    content-visibility: auto;
    contain-intrinsic-size: auto 180px;
  }

  /* A card with a chart's tooltip open: `auto` makes the cell the box its fixed tooltip is placed in and cut off by, so the tooltip was hardly seen. */
  .tally__cell:has(:global(.chart-tip)) {
    content-visibility: visible;
  }

  /* On paper every card is drawn, whatever was near the window. */
  @media print {
    .tally__cell {
      content-visibility: visible;
    }
  }

  .tally__cell > :global(*) {
    min-width: 0;
  }

  .tally__cell--wide {
    grid-column: 1 / -1;
  }

  /* Prompt 34: the sessions of the page one list, and the session chosen beside it on a laptop (above it, narrower than 1,100 px). */
  .results-layout {
    display: grid;
    gap: var(--adm-s4);
    align-items: start;
  }

  .session-list {
    display: grid;
    gap: var(--adm-s3);
    min-width: 0;
  }

  .session-list__head {
    display: grid;
    gap: var(--adm-s2);
    padding-bottom: var(--adm-s3);
    border-bottom: 1px solid var(--adm-line-soft);
  }

  .session-list__head h3,
  .session-list__head p {
    margin: 0;
  }

  .session-list__head h3 {
    font-size: var(--adm-fs-h2);
    line-height: var(--adm-lh-h2);
  }

  .session-list__head p {
    font-size: var(--adm-fs-body);
  }

  .session-list__items {
    display: grid;
    gap: var(--adm-s2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* (Design page 47) Each session a card: the client and its state's chip; its title; its day and answers. The chosen one on the wash,
     with the primary's edge (and aria-current). */
  .session-list__item {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: var(--adm-s2);
    align-content: center;
    gap: var(--adm-s1);
    width: 100%;
    min-height: 72px;
    padding: var(--adm-s3);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
    color: var(--adm-ink);
    font: inherit;
    font-size: var(--adm-fs-body);
    text-align: left;
    cursor: pointer;
  }

  .session-list__item:hover {
    background: var(--adm-primary-wash);
  }

  .session-list__item[aria-current='true'] {
    border-color: var(--adm-primary);
    background: var(--adm-primary-wash);
    box-shadow: inset 0 0 0 1px var(--adm-primary);
  }

  .session-list__name {
    overflow: hidden;
    font-weight: var(--fw-bold);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .session-list__title {
    grid-column: 1 / -1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .session-list__meta {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: var(--adm-s1);
    min-width: 0;
    overflow: hidden;
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-label);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .session-list__status {
    flex: none;
    min-height: 0;
    padding-block: 2px;
  }

  .results-layout__session {
    min-width: 0;
  }

  /* The chosen session is a stack: its card, Charts, People, Danger. The article that holds them has no frame of its own. */
  .results-layout__session > :global(article.card) {
    display: grid;
    gap: var(--adm-s4);
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }

  .chosen {
    display: grid;
    gap: var(--adm-s3);
  }

  .chosen__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--adm-s3);
    padding: 0 0 var(--adm-s4);
    border-bottom: 1px solid var(--adm-line-soft);
  }

  .chosen__words {
    display: grid;
    flex: 1 1 12rem;
    gap: 2px;
    min-width: 0;
  }

  .chosen__words :global(.page-eyebrow) {
    margin: 0;
  }

  .session__title {
    font-size: var(--adm-fs-title);
    line-height: var(--adm-lh-title);
  }

  .chosen__day {
    font-size: var(--adm-fs-body);
  }

  .chosen__status {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s2);
  }

  .chosen__dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--adm-primary);
  }

  .session__live {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s2);
  }

  .chosen__glance {
    margin: 0;
    font-size: var(--adm-fs-body);
    font-weight: var(--fw-bold);
  }

  /* The four figures: a label over each. */
  .glance {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
    gap: var(--adm-s3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .glance__item {
    display: grid;
    gap: var(--adm-s1);
  }

  .glance__figure {
    color: var(--adm-ink);
    font-size: 1.75rem;
    font-weight: var(--fw-bold);
    line-height: 1.15;
    font-variant-numeric: tabular-nums;
  }

  .glance__label {
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
  }

  .chosen__live,
  .chosen__unreadable {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
    margin: 0;
    padding: var(--adm-s2) var(--adm-s3);
    border-radius: var(--adm-radius-bar);
    font-size: var(--adm-fs-label);
  }

  /* (Design page 50: the live note is the whole width of its card, a little clear of the four figures.) */
  .chosen > .chosen__live {
    max-width: none;
    margin-top: var(--adm-s3);
    background: var(--adm-primary-wash);
    color: var(--adm-primary-hover);
    font-weight: var(--fw-semibold);
  }

  .chosen__unreadable {
    align-items: flex-start;
    background: var(--adm-warn-wash);
    color: var(--adm-warn-ink);
    font-size: var(--adm-fs-body);
  }

  /* People (design page 49): six columns under small heads; a guest a row. Narrower than 900 px each row stacks, its facts in words. */
  .guests {
    --guest-cols: minmax(8rem, 2.4fr) minmax(4rem, 0.7fr) minmax(8rem, 1.3fr) minmax(7rem, 1.3fr) minmax(7rem, 1.1fr) 13.5rem;

    display: grid;
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
  }

  .guests__heads {
    display: grid;
    grid-template-columns: var(--guest-cols);
    gap: var(--adm-s3);
    padding: var(--adm-s2) var(--adm-s3);
    border-radius: var(--adm-radius-sm) var(--adm-radius-sm) 0 0;
    background: var(--adm-surface-2);
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .guests__rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .guests .guests__rows > .guest {
    display: grid;
    padding-inline: var(--adm-s3);
    grid-template-columns: var(--guest-cols);
    align-items: center;
    gap: var(--adm-s3);
    min-height: 56px;
    padding: var(--adm-s2) var(--adm-s3);
    border: 0;
    border-top: 1px solid var(--adm-line-soft);
    border-radius: 0;
    background: transparent;
    font-size: var(--adm-fs-body);
  }

  .guest__who {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
    min-width: 0;
  }

  .guest__who :global(.row__title) {
    overflow-wrap: anywhere;
    font-weight: var(--fw-semibold);
  }

  .guest__answers,
  .guest__joined,
  .guest__history {
    color: var(--adm-ink-2);
    font-variant-numeric: tabular-nums;
  }

  .guest__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  /* (The design's status colours: finished on the green wash, unreadable answers in amber, the rest quiet. Each also says its word.) */
  .guest__state :global(.pill--in-progress),
  .guest__state :global(.pill--not-started) {
    background: var(--adm-surface-2);
    color: var(--adm-ink-2);
  }

  .guest__state :global(.pill--unreadable) {
    background: var(--adm-warn-wash);
    color: var(--adm-warn-ink);
  }

  @media (max-width: 900px) {
    .guests__heads {
      display: none;
    }

    .guests__rows > .guest {
      grid-template-columns: minmax(0, 1fr) auto;
    }

    .guest__who,
    .guest__actions {
      grid-column: 1 / -1;
    }

  }

  /* (Design page 52) Danger: its own card, last; the words on the left, Delete session... on the right. */
  .danger[data-danger] {
    display: flex;
    padding: var(--adm-s4) var(--adm-s5);
    border-radius: var(--adm-radius);
    background: var(--adm-surface);
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s3);
    margin: 0;
  }

  .danger[data-danger] h4 {
    margin: 0 0 var(--adm-s1);
    color: var(--adm-danger);
    font-size: var(--adm-fs-h3);
  }

  .danger :global(.btn--danger-solid) {
    border-color: var(--adm-danger);
    background: var(--adm-danger);
    color: var(--adm-on-primary);
  }

  .danger :global(.btn--danger-solid:hover:not(:disabled)) {
    filter: brightness(0.93);
  }

  .danger p {
    margin: 0;
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-body);
  }

  /* Prompt 39: the sessions 3 of the page's 12 columns (at least 280 px), the session chosen 9, on one top line. */
  @media (min-width: 1100px) {
    .results-layout {
      grid-template-columns: minmax(280px, 3fr) minmax(0, 9fr);
      gap: var(--adm-gutter);
    }
  }
</style>
