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
  // (Prompt 71: the wall's Live mark by the one rule, lib/admin/today-sessions.js: a session started today and not ended; never Left open or Ended.)
  import { isRunning, statusOf } from '../lib/admin/today-sessions.js';
  import { localDay } from '../lib/results/fiscal-period.js';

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
      wallLook={t.wallLook} onWallLook={(look) => { t.wallLook = look; }} brand={t.brand} failedLogo={t.failedLogo} clientName={t.structure ? t.brand.name : APP_NAME} wallPage={t.wallPage} meta={t.metaLine} phase={t.phase} presenting={t.presenting} live={Boolean(t.results?.session) && isRunning(statusOf(t.results!.session, localDay()))} session={t.results?.session ?? null}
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
    --live-gap: calc(0.45rem * var(--chart-scale, 1)); /* (Prompt 60: 0.9rem until the band of figures took its own row) */
    --live-pad: clamp(0.75rem, 2vw, 2rem);
    position: fixed;
    inset: 0;
    z-index: 2000;
    box-sizing: border-box;
    padding: var(--live-pad);
    overflow: hidden; /* a projector has no scroll wheel: nothing scrolls, the card is sized to the room */
    /* The wall in one of two looks, chosen before it opens (LiveSteps.svelte's Wall: Dark or Light). Each is flat (no gradient, no client colour:
       the client's logo keeps its place in the heading). The wall's own names (--wall-*) are the ground, the band, the words, the figures and the
       lines of what stands AROUND the question's card.
       DARK is the design's page 57 (Prompt 59): a deep-green ground, white words, a lighter green band for the three figures (Prompt 60: their own row under the heading), the
       small capitals and the outlines in lime. The question is on a white card, which draws its chart in the admin page's own chart colours
       (styles/admin/tokens.css, section 4): this display names none of them, so a bar here is the bar of a card on the admin page. */
    --wall-ground: var(--adm-wall-ground);
    --wall-band: var(--adm-wall-band);
    --wall-ink: var(--adm-on-deep);
    --wall-figure: var(--adm-on-primary);
    --wall-line: var(--adm-wall-accent);
    color: var(--wall-ink);
    background: var(--wall-ground);
  }

  /* LIGHT, for a bright room: the page's pale ground, the ink, the band in the primary's wash, figures and outlines in the primary. */
  .live--present.live--light {
    --wall-ground: var(--adm-bg);
    --wall-band: var(--adm-primary-wash);
    --wall-ink: var(--adm-text);
    --wall-figure: var(--adm-deep);
    --wall-line: var(--adm-primary);
  }

  /* The card, in either look: white, with the card's own hairline; its hero figure in the primary (7.4:1 on white). */
  .live--present :global(.result-card) {
    --wall-figure: var(--adm-primary);
    --wall-line: var(--adm-card-line);
  }

  /* The rating grid's four steps on the wall are the four steps of its tiles on the admin page. */
  .live--present :global(.aop) {
    --viz-ramp-4-1: var(--viz-heat-1); --viz-ramp-4-2: var(--viz-heat-2); --viz-ramp-4-3: var(--viz-heat-3); --viz-ramp-4-4: var(--viz-heat-4);
  }

  /* (Its third step is pale: ink on it, as on the admin page; white is for the deepest only.) */
  .live--present :global(.aop__heat[data-tone='2']) {
    color: var(--viz-text);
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

  /* (Design page 57: no rule under the wall's heading; the band of figures follows it.) */
  .live--present .live__head {
    padding-bottom: 0;
    border-bottom: 0;
  }

  .live--present .live__status {
    color: var(--adm-ink);
    font-size: calc(1rem * var(--chart-scale, 1));
  }
</style>
