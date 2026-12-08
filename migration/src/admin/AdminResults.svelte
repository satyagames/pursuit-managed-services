<script lang="ts">
  // Admin → Results (Phase 7; Prompt 34: the sessions on the left, the one chosen on the right). Its state and actions are
  // lib/admin/results-state.svelte.ts (Prompt 51, Phase D), its rules lib/admin/admin-results.js; this file is its markup and its sheet.
  import * as dataService from '../lib/data/dataService.js';
  import Icon from './Icon.svelte';
  import PageHead from './ui/PageHead.svelte';
  import Fold from './ui/Fold.svelte';
  import { answersWords, canRemoveVisit, codeCounts, glanceOf, leadFigures, rowStatusClass, rowStatusText, sessionWord } from '../lib/admin/admin-results.js';
  import { answerCounts, answersFrom, downloadsFirst } from '../lib/results/results-chart-model.js';
  import { GuestAvatar } from '../preview/index.js';
  import { DELETE_SESSION, deleteSessionWarning } from '../lib/admin/session-delete.js';
  import Pager from './ui/Pager.svelte';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import ReportExports from './ReportExports.svelte';
  import ConfidenceShift from './ConfidenceShift.svelte';
  import ResultCard from './charts/ResultCard.svelte';
  import { createResults, type ResultsProps, type TrackRow, type SessionCard, type Deleting } from '../lib/admin/results-state.svelte.js';

  let props: ResultsProps = $props();
  // (The props object itself: the state reads each prop from it when it needs it.)
  // svelte-ignore state_referenced_locally
  const t = createResults(props);
</script>

<section class="panel sessions-panel" aria-busy={t.face.loading || t.busy}>
  <!-- (Prompt 39: one title row: the title and its line on the left; the view switch, Hide names, Refresh and the time on the right.) -->
  <PageHead headClass="results-head" title="Results" focusable bind:heading={t.pageHeading}
    description={`How each session went: open one for its charts, the people who took part and the reports for leaders; the live session refreshes every ${t.local ? 'few seconds' : '15 seconds'}.`}>
  </PageHead>
  <!-- (Prompt 45, design page 20: the view switch, Hide names, Refresh and the time on one row under the title.) -->
  <div class="results-actions">{@render t.viewSwitch?.()}{#if t.mayName}<label class="choice"><input type="checkbox" checked={t.hideNames} onchange={(event) => t.onHideNames((event.currentTarget as HTMLInputElement).checked)} /><span>Hide names</span></label>{/if}<button class="btn btn--small" type="button" onclick={() => t.refreshAll()} disabled={t.busy}>Refresh</button><span class="muted results-updated" data-testid="results-updated">{t.updated}</span></div>
  <AsyncPanel loader={t.face} label="Loading results..." none={t.sessionRows.length === 0}>
  {#snippet empty()}<div class="adm-empty"><Icon name="bar-chart" /><p>No sessions yet. Results appear here once a session has gone live on Today.</p></div>{/snippet}
  {#snippet content()}
    <!-- (Prompt 38: three figures first, for the session shown, the newest unless another is chosen; then the sessions.) -->
    {#if t.shownCard}
      <section class="lead" aria-labelledby="lead-heading" data-testid="results-lead">
        <h3 id="lead-heading" class="adm-label">{t.shownCard.owner}{t.shownCard.results.session.date ? ` · ${t.shownCard.results.session.date}` : ''}</h3>
        <ul class="lead__figures">
          {#each leadFigures(t.shownCard.tracks, t.shownCard.results.confidenceCheck ?? null) as each (each.key)}
            <li class="adm-card lead__figure" data-lead={each.key}><span class="adm-figure">{each.figure}</span><span class="muted">{each.label}</span></li>
          {/each}
        </ul>
      </section>
    {/if}
    <div class="results-layout">
      <nav class="session-list" aria-label="Sessions">
        <ul class="session-list__items">
          {#each t.visible as row (row.id)}
            {@const held = t.cards.find((card) => card.results.session.id === row.id)}
            <li>
              <button class="session-list__item" type="button" data-open-session={row.id} aria-current={row.id === t.shownId ? 'true' : undefined} onclick={() => void t.choose(row.id)}>
                <!-- (Prompt 39: two lines in every row: the client and its answers; then the date and the status's chip.) -->
                <span class="session-list__name">{t.namesHeld.get(row.clientId) ?? row.clientId}</span>
                <span class="session-list__answers">{held ? answersWords(held) : ''}</span>
                <span class="session-list__meta"><span>{row.date ?? ''}</span><span class="chip session-list__status">{sessionWord(row.status)}</span></span>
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
    {@const warning = deleteSessionWarning({ clientName: t.deleting.card.clientName || t.deleting.card.owner, date: t.deleting.card.results.session.date, status: t.deleting.card.results.session.status }, t.deleting.counts)}
    <ConfirmDialog title={DELETE_SESSION.title} lead={warning.lead} points={warning.points} confirmLabel={t.deleting.failed ? DELETE_SESSION.retry : DELETE_SESSION.confirm} cancelLabel={DELETE_SESSION.cancel}
      tone="danger" busy={t.deleting.working} status={t.deleting.status} error={t.deleting.error} onConfirm={() => void t.confirmDelete()} onCancel={t.closeDelete}>
      <div class="delete-keep">
        <p class="muted">{DELETE_SESSION.keepFirst}</p>
        <ReportExports sessionId={t.deleting.card.results.session.id} clientName={t.deleting.card.clientName} hideNames={t.hideNames} onToast={t.onToast} />
      </div>
    </ConfirmDialog>
  {/if}

</section>

<!-- The session chosen (Prompt 34): its head and Live display; four figures; Downloads; the charts, open; the people, folded; Delete at the foot. -->
{#snippet sessionCard(card: SessionCard)}
      {@const session = card.results.session}
      {@const answered = answerCounts(card.results.sections.flatMap((section) => section.questions))}
      <article class="card" data-session={session.id} aria-busy={t.deleting?.working && t.deleting.card.results.session.id === session.id}>
        <header class="card__head">
          <strong class="session__title" data-card-title tabindex="-1">{card.owner}</strong><span class="muted">{session.date ?? ''}</span><span class="tag">{sessionWord(session.status)}</span><span class="card__spacer"></span>
          {#if t.may('results.live', session)}<button class="btn btn--small session__live" type="button" onclick={() => t.onLiveDisplay(session.id)}><Icon name="screen" size={18} />Live display</button>{/if}
        </header>
        <ul class="glance" aria-label="At a glance">
          {#each glanceOf(card.tracks, answered) as each (each.key)}<li class="glance__item" data-glance={each.key}><span class="glance__figure">{each.figure}</span><span class="glance__label">{each.label}</span></li>{/each}
        </ul>
        {#if card.unreadable}<p class="notice card__unreadable" role="status" data-testid="unreadable-notice"><strong>{card.unreadable}</strong></p>{/if}
        {#snippet downloads()}{#if t.may('results.export', session)}<ReportExports sessionId={session.id} clientName={card.clientName} hideNames={t.hideNames} onToast={t.onToast} />{/if}{/snippet}
        <!-- (Prompt 45, decision D6: Downloads first while the session has no answer, after the charts once it has.) -->
        {#if downloadsFirst(answered)}{@render downloads()}{/if}
        <!-- (Phase 12, F-08: the charts before the people. Prompt 34: open unless folded, the confidence check first.) -->
        <details class="tally" open={!t.shutResults.includes(session.id)} ontoggle={(event) => { const isOpen = (event.currentTarget as HTMLDetailsElement).open; if (isOpen) void t.readRosterForFaces(session.id); t.shutResults = isOpen ? t.shutResults.filter((id) => id !== session.id) : [...new Set([...t.shutResults, session.id])]; }}>
          <summary class="tally__summary"><Icon name="chevron-right" size={18} /><span>Charts</span><span class="muted">{answersFrom(answered)}</span></summary>
          {#if !t.shutResults.includes(session.id)}
            <div class="tally__charts">
              {#if card.results.confidenceCheck}<ConfidenceShift check={card.results.confidenceCheck} />{/if}
              {#each card.charts as section (section.id)}
                <h3 class="tally__section">{section.title}</h3>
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
        {#if !downloadsFirst(answered)}{@render downloads()}{/if}
        <!-- (Prompt 33: the people who took part are folded under the charts, closed on every visit; Prompt 34: the QR codes' count beside them.) -->
        <Fold title="People" icon="users" summary={[card.tracks.length === 1 ? '1 person' : `${card.tracks.length} people`, card.codes.length ? `QR codes: ${codeCounts(card.codes)}` : ''].filter(Boolean).join(' · ')} testid="participant-details">
          {#if card.tracks.length === 0}<p class="card__note muted">No one has joined yet: people appear here as their iPads open the session.</p>
          {:else}
            <ul class="rows rows--flat">
              {#each card.tracks as row (row.track.id)}
                {@const notes = `${row.answered} of ${row.total} questions answered · joined ${row.track.createdAt ? new Date(row.track.createdAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}) : ''} via ${row.track.joinedVia === 'qr' ? 'QR code' : 'the participant link'}${row.track.resumeCount ? ` · resumed ${row.track.resumeCount}×` : ''}${row.track.restartedAt ? ` · restarted ${new Date(row.track.restartedAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}` : ''}`}
                {@const restarting = t.restartTrack?.track.id === row.track.id && t.restartIn === session.id}
                <li class="row" class:row--open={restarting}>
                  {#if t.sourcesHeld.has(session.id)}<GuestAvatar src={row.pictureUrl ?? null} size={40} />{/if}<div class="row__main"><span class="row__title">{row.name}</span><span class="muted">{notes}</span></div>
                  <span class={rowStatusClass(row.status)}>{rowStatusText(row.status)}</span>
                  {#if canRemoveVisit(row, session)}{#if t.may('events.run', session)}<button class="btn btn--small" type="button" onclick={() => void t.removeVisit(row)} disabled={t.busy}>Remove...</button>{/if}{/if}
                  {#if t.may('events.run', session)}<button class="btn btn--small" type="button" data-restart={row.track.id} aria-expanded={restarting} aria-controls={restarting ? t.RESTART_FORM : undefined} onclick={() => t.openRestart(row, session.id)} disabled={t.busy || row.status === 'unreadable'} title={row.status === 'unreadable' ? `Its saved answers cannot be read, so they cannot be restarted. Correct or delete the damaged item in the ${dataService.sharePointListTitles().responses} list.` : undefined}>Restart...</button>{/if}
                  {#if restarting && t.restartTrack}{@render restartForm(t.restartTrack)}{/if}
                </li>
              {/each}
            </ul>
          {/if}
        </Fold>
        <!-- (Phase 16: Delete opens a warning; only its "Delete permanently" deletes. Prompt 34: at the foot of the session, away from Live display and the files.) -->
        <!-- (Prompt 38: the Danger area, last in the card and set apart; Delete opens its two-step warning.) -->
        {#if t.may('results.delete', session)}<section class="card__foot" data-danger aria-labelledby={`danger-${session.id}`}><h4 id={`danger-${session.id}`}><Icon name="alert-octagon" />Danger</h4><p>Deleting removes this session's answers, iPads and codes for good. Download what you need first.</p><div><button class="btn btn--small btn--danger btn--with-icon" type="button" data-delete-session onclick={() => t.openDelete(card)} disabled={t.busy}><Icon name="trash" />{DELETE_SESSION.button}</button></div></section>{/if}
      </article>
{/snippet}

<!-- The Restart form, under the row of the iPad it restarts (Phase 16). Escape closes it, as Cancel does. -->
{#snippet restartForm(target: TrackRow)}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions (Escape is a shortcut for Cancel; the button stays the way to do it) -->
  <section class="content-editor restart-inline" id={t.RESTART_FORM} aria-labelledby="restart-title" onkeydown={(event) => { if (event.key === 'Escape' && !t.busy) { event.preventDefault(); t.closeRestart(); } }}>
    <h3 id="restart-title">Restart {target.name}</h3>
    <p class="muted">Choose the restart point. Only this track's answers from that point are removed.</p>
    <fieldset class="field">
      <legend class="field__label">Restart from</legend>
      <label class="choice"><input type="radio" name="restart-from" checked={t.restartSectionId === null} onchange={() => { t.restartSectionId = null; }} /><span>The very beginning</span><span class="muted small">removes all of its answers</span></label>
      {#each target.track.sessionId ? t.cards.find((card) => card.results.session.id === target.track.sessionId)?.results.sections ?? [] : [] as section (section.id)}
        <label class="choice"><input type="radio" name="restart-from" checked={t.restartSectionId === section.id} onchange={() => { t.restartSectionId = section.id; }} /><span>{section.title}</span><span class="muted small">{t.answeredIn(target.track.id, section)} of {section.questions.length} answered{section.enabled ? '' : ' · not live'}</span></label>
      {/each}
    </fieldset>
    <div class="dialog__actions"><button class="btn" type="button" onclick={t.closeRestart} disabled={t.busy}>Cancel</button><button class="btn btn--danger" type="button" onclick={() => void t.confirmRestart()} disabled={t.busy || t.restartSectionId === undefined}>{t.busy ? 'Restarting...' : 'Restart'}</button></div>
  </section>
{/snippet}

<style>
  /* (Prompt 38) The three figures Results leads with: one row of cards. */
  .lead {
    display: grid;
    gap: var(--adm-s2);
    margin-bottom: var(--adm-s5);
  }

  /* (Prompt 45 recheck: an eyebrow in the label's size, as Today's "Session"; the page's h3 size had made it a 20 px heading in capitals.) */
  .lead h3 {
    margin: 0;
    font-size: var(--adm-fs-label);
    line-height: var(--adm-lh-label);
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
    gap: var(--adm-s1);
  }

  @media (max-width: 640px) {
    .lead__figures {
      grid-template-columns: 1fr;
    }
  }

  /* (Phase 6) Hide names and Refresh as one group, so the time beside them, which changes as the live session refreshes, never moves them. */
  .results-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-start;
    margin-bottom: var(--adm-s4);
    gap: var(--adm-s3);
  }

  /* (The time last: its width changes as it refreshes, and nothing after it moves.) */
  .results-updated {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  /* Each session card's "Live results" (Phase 11a): the charts of admin/charts/ResultCard.svelte, a grid of cards under each activity. Here and not in
     src/admin.css, which the Setup page loads too. */
  /* (Phase 16) The row of the iPad being restarted holds its form under it: the row wraps, and the form takes the whole width. */
  .row--open {
    flex-wrap: wrap;
  }

  .restart-inline {
    flex: 1 0 100%;
    margin-top: 0.75rem;
  }

  .delete-keep {
    display: grid;
    gap: 0.4rem;
  }

  .delete-keep p {
    margin: 0;
  }

  /* "Charts · 11 answers from 1 iPad": a section header with a chevron, on the session's edges. */
  .tally > .tally__summary {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
    min-height: var(--target-min);
    padding: 0;
    font-size: var(--adm-fs-h2);
    font-weight: var(--fw-bold);
    list-style: none;
    cursor: pointer;
  }

  .tally > .tally__summary::-webkit-details-marker {
    display: none;
  }

  .tally > .tally__summary :global(.icon) {
    flex: none;
    color: var(--adm-ink-2);
    transition: transform var(--motion-duration-cell) var(--motion-ease-standard);
  }

  .tally[open] > .tally__summary :global(.icon) {
    transform: rotate(90deg);
  }

  .tally > .tally__summary .muted {
    font-size: var(--adm-fs-body);
    font-weight: var(--fw-regular);
  }

  .tally__charts {
    display: flex;
    flex-direction: column;
    gap: var(--adm-s4);
    padding: var(--adm-s2) 0 var(--adm-s5);
  }

  /* Each activity's title: a full-width heading over a thin line, on the first card's left edge. */
  .tally__section {
    margin: var(--adm-s2) 0 0;
    padding-bottom: var(--adm-s2);
    border-bottom: 1px solid var(--adm-line);
    font-size: var(--adm-fs-h3);
    line-height: var(--adm-lh-h3);
  }

  /* Prompt 39: the cards of a row one width and one height (the open names of one card make its row taller, every card with it). Art of the
     Possibility takes the whole row. */
  .tally__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
    align-items: stretch;
    gap: var(--adm-gutter);
  }

  .tally__cell {
    display: grid;
    min-width: 0;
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
    gap: 1rem;
    align-items: start;
  }

  .session-list {
    display: grid;
    gap: 0.75rem;
    min-width: 0;
  }

  .session-list__items {
    display: grid;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* Every row two lines, one height: the client; the date, the status's chip and the answers. The chosen one a 3 px primary edge on a wash. */
  /* Prompt 45 (design page 20): each session a card, its state's chip on the right; the chosen one a thick primary edge. */
  .session-list__item {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: auto auto;
    column-gap: var(--adm-s2);
    align-content: center;
    gap: var(--adm-s1);
    width: 100%;
    min-height: 72px;
    padding: var(--adm-s3) var(--adm-s4);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
    color: var(--adm-ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .session-list__item:hover {
    background: var(--adm-primary-wash);
  }

  .session-list__item[aria-current='true'] {
    border-color: var(--adm-primary);
    box-shadow: inset 0 0 0 1px var(--adm-primary);
  }

  .session-list__name {
    overflow: hidden;
    font-weight: var(--fw-semibold);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .session-list__answers {
    color: var(--adm-ink-2);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .session-list__meta {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
    min-width: 0;
    overflow: hidden;
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-body);
    white-space: nowrap;
  }

  .session-list__status {
    flex: none;
    min-height: 0;
    padding-block: 2px;
  }

  .results-layout__session {
    min-width: 0;
  }

  .results-layout__session :global(.card) {
    margin: 0;
  }

  .results-layout__session > :global(article) {
    display: grid;
    gap: 1rem;
    padding-bottom: 1rem;
  }

  /* (One inner padding, 24, for the session's head, its figures, Downloads, the charts and the people.) */
  .results-layout__session > :global(article) {
    padding-inline: var(--adm-s5);
  }

  .results-layout__session > :global(article > .card__head) {
    padding: var(--adm-s5) 0 0;
  }

  .session__title {
    font-size: 1.25rem;
  }

  .session__live {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }

  /* The four figures: joined, answered, answers, finished every activity. */
  .glance {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .glance__item {
    display: grid;
    gap: 0.1rem;
    padding: var(--adm-s3) var(--adm-s4);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
  }

  .glance__figure {
    color: var(--adm-ink);
    font-size: 1.75rem;
    font-weight: 700;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }

  .glance__label {
    color: var(--adm-muted);
    font-size: 1rem;
  }

  /* (Prompt 38: the Danger area, set apart at the foot of the card, inside its edges.) */
  .card__foot {
    margin: var(--adm-s5) 0 var(--adm-s4);
  }

  .card__foot p {
    margin: 0;
  }

  /* Prompt 39: the sessions 3 of the page's 12 columns (at least 280 px), the session chosen 9, on one top line. */
  @media (min-width: 1100px) {
    .results-layout {
      grid-template-columns: minmax(280px, 3fr) minmax(0, 9fr);
      gap: var(--adm-gutter);
    }
  }
</style>
