<script lang="ts">
  // Admin → the Live display (Phase 7). Its state and actions are lib/admin/live-state.svelte.ts (Prompt 51, Phase D), its rules
  // lib/admin/live-view.js; this file is its markup and its sheet.
  import { APP_NAME } from '../lib/common/app-name.js';
  import LiveHead from './LiveHead.svelte';
  import LiveNotReady from './LiveNotReady.svelte';
  import LiveNotices from './LiveNotices.svelte';
  import LiveSteps from './LiveSteps.svelte';
  import Breadcrumb from './ui/Breadcrumb.svelte';
  import LiveSections from './LiveSections.svelte';
  import LiveStage from './LiveStage.svelte';
  import { createLive, type LiveProps } from '../lib/admin/live-state.svelte.js';

  let props: LiveProps = $props();
  // (The props object itself: the state reads each prop from it when it needs it.)
  // svelte-ignore state_referenced_locally
  const t = createLive(props);
</script>

<svelte:window onkeydown={(event) => { t.wake(); t.onKeydown(event); }} onpointermove={t.wake} onpointerdown={t.wake} />
<svelte:document onfocusin={t.wake} />

<section
  class="live"
  class:live--present={t.presenting}
  class:live--light={t.wallLook === 'light'}
  class:live--spill={t.presenting && t.spill}
  data-presenting={t.presenting}
  data-idle={t.presenting && t.idle}
  data-phase={t.phase}
  aria-busy={t.phase === 'loading'}
  bind:this={t.root}
  onscroll={t.noteScroll}
  style:scroll-padding-bottom={t.presenting && t.spill ? `calc(${t.footHeight}px + 3rem)` : null}
  style:--brand-primary={t.brand.primary}
  style:--brand-secondary={t.brand.secondary}
  style:--chart-scale={t.scale}
>
  {#if !t.presenting}<Breadcrumb parts={[{ label: 'Results', onclick: t.onBack }, { label: t.crumbLabel }, { label: 'Live' }]} />{/if}
  <header class="live__head">
    <LiveHead
      wallLook={t.wallLook} onWallLook={(look) => { t.wallLook = look; }} brand={t.brand} failedLogo={t.failedLogo} clientName={t.structure ? t.brand.name : APP_NAME} wallPage={t.wallPage} meta={t.metaLine} phase={t.phase} presenting={t.presenting} live={t.results?.session.status === 'in-progress'}
      onLogoFailed={() => { t.failedLogo = t.brand.logoUrl ?? ''; }} onEnter={() => void t.enter()} onLeave={() => t.leave()}
    />
  </header>

  {#if t.phase === 'display'}
    {#if !t.wall}
      <LiveSteps
        meta={t.metaLine} answers={t.answered.answers} check={t.results?.confidenceCheck} exporting={t.exporting} newTabAddress={t.newTabAddress} wallLook={t.wallLook} fileLook={t.fileLook}
        onWallLook={(look) => { t.wallLook = look; }} onFileLook={(look) => { t.fileLook = look; }} onExport={(kind) => void t.exportCurrent(kind)} onRefresh={t.refreshStructure} onEnter={() => void t.enter()}
      />
    {/if}
    <LiveNotices message={t.message} unreadableText={t.unreadableText} wall={t.wall} exportMessage={t.exportMessage} presenting={t.presenting} namesShown={t.namesShown} onToggleNames={() => { t.namesShown = !t.namesShown; }} />
    {#if t.presenting}
      <LiveStage
        figures={t.figures} bind:stage={t.stage} bind:footHeight={t.footHeight} current={t.current} currentChart={t.currentChart} currentTitle={t.currentTitle} at={t.at} count={t.count} revealed={t.revealed} selected={t.selected} scale={t.scale} spill={t.spill} atEnd={t.atEnd} autoAdvance={t.autoAdvance}
        onToggleAnswer={t.toggleAnswer} onSelect={t.select} onGo={t.go} onToggleAuto={() => { t.autoAdvance = !t.autoAdvance; }}
      />
    {:else}
      {#if t.questions.length === 0}<p class="live__status">This session has no live questions yet.</p>{/if}
      <LiveSections chartSections={t.chartSections} wall={t.wall} withNames={t.withNames} revealed={t.revealed} selected={t.selected} scale={t.scale} onToggleAnswer={t.toggleAnswer} onSelect={t.select} />
    {/if}
  {:else}
    <LiveNotReady phase={t.phase} message={t.message} sessions={t.sessions} clients={t.clients} onOpen={t.onOpen} />
  {/if}
</section>

<style>
  .live {
    --live-gap: 1rem;
    display: flex;
    flex-direction: column;
    gap: var(--live-gap);
    min-width: 0;
    color: var(--adm-ink);
  }

  .live__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem 1.5rem;
    padding-bottom: 0.75rem;
    border-bottom: 1px solid var(--adm-line);
  }

  .live__status {
    margin: 0;
    padding: 0.75rem 1rem;
    background: var(--adm-card);
    border: 1px solid var(--adm-line);
    border-radius: 0.5rem;
  }

  /* ---- Full screen: the display covers the window; the type is large; ONE question at a time, sized to fit ----------------------- */

  .live--present {
    --live-gap: calc(0.9rem * var(--chart-scale, 1));
    --live-pad: clamp(0.75rem, 2vw, 2rem);
    position: fixed;
    inset: 0;
    z-index: 2000;
    box-sizing: border-box;
    padding: var(--live-pad);
    overflow: hidden; /* a projector has no scroll wheel: nothing scrolls, the card is sized to the room */
    /* Prompt 34: the wall in one of two looks, chosen before it opens (LiveSteps.svelte's Wall: Dark or Light). Each is flat (no gradient, no
       client colour: the client's logo keeps its place in the heading). The wall's own names (--wall-*) are the ground, the words, the figures and
       the hairlines; the charts' colour names (--viz-*) point at the admin tokens, so a chart draws on either with nothing of its own changed.
       DARK, the data look (Prompt 41): #222222, white words and figures; the accent #0DF200 for lines and dots only; the bars in the three graph
       colours (each 3:1 or better on #222222, scripts/test-admin-palette.js); the correct answer's tick in the primary, with the word. */
    --wall-ground: var(--adm-bar-black);
    --wall-ink: var(--adm-on-deep);
    --wall-figure: var(--adm-on-primary);
    --wall-line: var(--adm-accent);
    --wall-step: var(--adm-graph-1);
    color: var(--wall-ink);
    background: var(--wall-ground);
    --viz-surface: var(--wall-ground);
    --viz-text: var(--wall-ink);
    --viz-text-secondary: var(--wall-ink);
    --viz-text-muted: var(--wall-ink);
    --viz-grid: var(--adm-text-muted);
    --viz-band-shade: var(--adm-dark-2);
    --viz-primary: var(--adm-graph-1);
    --viz-primary-tint: var(--adm-graph-1-60);
    --viz-correct: var(--adm-primary);
    --viz-marker: var(--wall-ink);
    --viz-brand: var(--adm-accent);
    --viz-band-high: var(--wall-ink);
    --viz-band-medium: var(--wall-ink);
    --viz-band-low: var(--wall-ink);
    /* Prompt 59: the admin page's charts went to the design's greens; the wall keeps its own (a dark green bar is 1.9:1 on its dark ground). */
    --viz-bar: var(--adm-grad-graph-1);
    --viz-secondary: var(--adm-graph-2);
    --viz-heat-ink: var(--adm-ink);
    --viz-ramp-4-1: var(--adm-graph-1-10); --viz-ramp-4-2: var(--adm-graph-1-45); --viz-ramp-4-3: var(--adm-graph-1-65); --viz-ramp-4-4: var(--adm-graph-1);
  }

  /* LIGHT, for a bright room: white, the ink, figures in the primary's shade (6.2:1), the bars in the graph colours (each has its value
     written beside it), the correct answer's tick in the primary, lines in the card line, a scale's steps graph 1. */
  .live--present.live--light {
    --wall-ground: var(--adm-card);
    --wall-ink: var(--adm-text);
    --wall-figure: var(--adm-deep);
    --wall-line: var(--adm-card-line);
    --wall-step: var(--adm-graph-1);
    --viz-grid: var(--adm-card-line);
    --viz-band-shade: var(--adm-wash);
    --viz-primary: var(--adm-graph-1);
    --viz-primary-tint: var(--adm-graph-1-60);
    --viz-correct: var(--adm-primary);
    --viz-brand: var(--adm-accent);
    --viz-band-high: var(--adm-primary);
    --viz-band-medium: var(--adm-warn-ink);
    --viz-band-low: var(--adm-danger);
  }

  .live--present :global(.scale) {
    --viz-ramp-3-1: var(--wall-step); --viz-ramp-3-2: var(--wall-step); --viz-ramp-3-3: var(--wall-step);
    --viz-ramp-4-1: var(--wall-step); --viz-ramp-4-2: var(--wall-step); --viz-ramp-4-3: var(--wall-step); --viz-ramp-4-4: var(--wall-step);
    --viz-ramp-5-1: var(--wall-step); --viz-ramp-5-2: var(--wall-step); --viz-ramp-5-3: var(--wall-step); --viz-ramp-5-4: var(--wall-step); --viz-ramp-5-5: var(--wall-step);
  }

  /* Words on a fill the wall recolours: a chosen word is ink on graph 1 (4.55:1); every Art of the Possible step is ink (white is under 4.5:1 on each). */
  .live--present:not(.live--light) :global(.words__word[aria-pressed='true']) {
    color: var(--adm-bar-black);
  }

  .live--present :global(.aop__heat:is([data-tone='0'], [data-tone='1'])) {
    color: var(--adm-bar-black);
  }

  .live--present :global(.aop__heat:is([data-tone='2'], [data-tone='3'])) {
    color: var(--adm-bar-black);
  }

  /* The wall's buttons: outlined, in the wall's words on its ground, with its hairline. */
  .live--present :global(.btn) {
    color: var(--wall-ink);
    background: var(--wall-ground);
    border: 1.5px solid var(--wall-line);
    border-radius: 12px;
    font-size: calc(0.95rem * var(--chart-scale, 1));
  }

  .live--present .live__head {
    flex: 0 0 auto;
  }

  /* A question too long for the screen: the screen scrolls as one page (its stage and controls, LiveStage.svelte). */
  .live--present.live--spill {
    overflow-y: auto;
  }

  .live--present[data-idle='true'] {
    cursor: none;
  }

  .live--present .live__head {
    border-bottom: 1.5px solid var(--wall-line);
  }

  .live--present .live__status {
    color: var(--adm-ink);
    font-size: calc(1rem * var(--chart-scale, 1));
  }
</style>
