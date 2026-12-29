<script lang="ts">
  // Admin → the Live display: the wall (Prompt 78, Figma page 57). Its state and actions are lib/admin/live-state.svelte.ts, its rules
  // lib/admin/live-view.js, its wall's colours lib/brand/wall-brand.js; this file is its markup and its sheet. The page is the wall with no name
  // on it. Above it, a toolbar of two buttons: Display options (the room's checks, Dark or Light and Show the wall full screen, and sharing it:
  // admin/LiveDisplayOptions.svelte) and Download (the one session files dialog, admin/ReportExports.svelte, which Results opens too). In full
  // screen the toolbar is not drawn and the wall covers the window.
  import { APP_NAME } from '../lib/common/app-name.js';
  import LiveHead from './LiveHead.svelte';
  import LiveNotReady from './LiveNotReady.svelte';
  import LiveNotices from './LiveNotices.svelte';
  import LiveDisplayOptions from './LiveDisplayOptions.svelte';
  import ReportExports from './ReportExports.svelte';
  import Icon from './Icon.svelte';
  import Breadcrumb from './ui/Breadcrumb.svelte';
  import LiveStage from './LiveStage.svelte';
  import { createLive, type LiveProps } from '../lib/admin/live-state.svelte.js';
  import { toolbarShown } from '../lib/admin/live-view.js';
  import { can } from '../lib/access/can.js';
  // (Prompt 71: the wall's Live mark by the one rule, lib/admin/today-sessions.js: a session started today and not ended; never Left open or Ended.)
  import { isRunning, statusOf } from '../lib/admin/today-sessions.js';
  import { localDay } from '../lib/results/fiscal-period.js';

  let props: LiveProps = $props();
  // (The props object itself: the state reads each prop from it when it needs it.)
  // svelte-ignore state_referenced_locally
  const t = createLive(props);
  /** Display options and Download are popups: their open state is the page's. */
  let options = $state(false);
  let downloading = $state(false);
  /** Download is the same permission Results asks: results.export on this session (no access: nothing is asked, as Results). */
  const mayExport = $derived(!props.access || (t.results ? can(props.access, 'results.export', { clientId: t.results.session.clientId, sessionId: t.results.session.id, date: t.results.session.date }) : false));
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
  style:--wall-ground={t.wallTokens['--wall-ground']}
  style:--wall-band={t.wallTokens['--wall-band']}
  style:--wall-ink={t.wallTokens['--wall-ink']}
  style:--wall-figure={t.wallTokens['--wall-figure']}
  style:--wall-line={t.wallTokens['--wall-line']}
>
  {#if !t.presenting}<Breadcrumb parts={[{ label: 'Results', onclick: t.onBack }, { label: t.crumbLabel }, { label: 'Live' }]} />{/if}
  {#snippet head()}
    <header class="live__head">
      <LiveHead
        brand={t.brand} failedLogo={t.failedLogo} clientName={t.structure ? t.brand.name : APP_NAME} meta={t.metaLine} presenting={t.presenting}
        live={Boolean(t.results?.session) && isRunning(statusOf(t.results!.session, localDay()))} session={t.results?.session ?? null}
        onLogoFailed={() => { t.failedLogo = t.brand.logoUrl ?? ''; }} onLeave={() => t.leave()}
      />
    </header>
  {/snippet}

  {#if t.phase === 'display'}
    {#if toolbarShown(t.presenting) && t.structure}
      <div class="live__toolbar" role="toolbar" aria-label="Live display" data-testid="live-toolbar">
        <button class="btn live__option" type="button" aria-haspopup="dialog" onclick={() => { options = true; }}><Icon name="sliders" />Display options</button>
        {#if mayExport}<ReportExports bind:open={downloading} trigger banner sessionId={t.structure.session.id} clientName={t.structure.client?.name ?? ''} hideNames access={props.access ?? null} session={t.results?.session ?? null} onToast={props.onToast} />{/if}
      </div>
    {/if}
    <!-- (Prompt 79: the wall is one surface, its heading, notices, figures, question and controls, in the client's brand; the toolbar is not on it.) -->
    <div class="live__wall" data-testid="live-wall">
      {@render head()}
      <LiveNotices message={t.message} unreadableText={t.unreadableText} />
      <LiveStage
        figures={t.figures} bind:stage={t.stage} bind:footHeight={t.footHeight} current={t.current} currentChart={t.currentChart} currentTitle={t.currentTitle} at={t.at} count={t.count} revealed={t.revealed} selected={t.selected} scale={t.scale} spill={t.spill} atEnd={t.atEnd} autoAdvance={t.autoAdvance} updated={t.updated} presenting={t.presenting}
        onToggleAnswer={t.toggleAnswer} onSelect={t.select} onGo={t.go} onToggleAuto={() => { t.autoAdvance = !t.autoAdvance; }}
      />
    </div>
    {#if options && t.structure}
      <LiveDisplayOptions
        meta={t.metaLine} answers={t.answered.answers} check={t.results?.confidenceCheck} newTabAddress={t.newTabAddress} wallLook={t.wallLook} contrastNote={t.contrastNote}
        onWallLook={(look) => { t.wallLook = look; }} onRefresh={t.refreshStructure}
        onEnter={() => { options = false; void t.enter(); }} onClose={() => { options = false; }}
      />
    {/if}
  {:else}
    {@render head()}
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


  /* The wall on the page (Prompt 79): one full-width surface in the client's brand (the wall's ground and words, lib/brand/wall-brand.js), at least
     the window's height under the toolbar. It grows with its content: nothing in it has a height of its own, so no control or figure can be drawn
     over another (LiveStage.svelte's stage and foot are in its column, one after the other). */
  .live__wall {
    display: flex;
    flex-direction: column;
    gap: var(--live-gap);
    box-sizing: border-box;
    min-width: 0;
    min-height: 100vh;
    padding: 1.25rem;
    color: var(--wall-ink);
    background: var(--wall-ground);
    border-radius: 12px;
  }

  /* On the wall the heading is the wall's own: no box of its own, and the wall's ground under it (Prompt 78: the page shows the client's brand). */
  .live__wall > .live__head {
    padding: 0;
    background: none;
    border-radius: 0;
  }

  /* On the page the wall's heading is drawn in the wall's own ground and words, so the page shows the client's brand as the room does (Prompt 78). */
  .live__head {
    display: flex; /* (Prompt 79: lost in Prompt 78, so the logo and the Live chip fell under the title, over its last line) */
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem 1.5rem;
    padding: 1rem 1.25rem;
    border-bottom: 0;
    border-radius: 0.75rem;
    background: var(--wall-ground);
    color: var(--wall-ink);
  }

  /* The toolbar above the wall: Display options and Download, two buttons only (Prompt 78, Phase 3). */
  .live__toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 0.5rem;
  }

  .live__option {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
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
    /* The wall in one of two looks, Dark or Light (lib/brand/wall-brand.js): its colours are the client's brand, set inline on this element with the
       contrast guard applied. Until a brand is read these are the look's own (the admin page's tokens): the ground, the band, the words, the figures and
       the lines of what stands AROUND the question's card. The question is on a white card, which draws its chart in the admin page's own chart
       colours (styles/admin/tokens.css, section 4): this display names none of them, so a bar here is the bar of a card on the admin page. */
    --wall-ground: var(--adm-wall-ground);
    --wall-band: var(--adm-wall-band);
    --wall-ink: var(--adm-on-deep);
    --wall-figure: var(--adm-on-primary);
    --wall-line: var(--adm-wall-accent);
    color: var(--wall-ink);
    background: var(--wall-ground);
  }

  /* A short screen (a 720p projector, a laptop): the wall's edge gives its room to the chart. The figures and the labels keep their sizes (P79-2). */
  @media (max-height: 800px) {
    .live--present { --live-pad: clamp(0.75rem, 2vw, 1rem); }
  }

  /* LIGHT, for a bright room: the page's pale ground, the ink, the band in the primary's wash, figures and outlines in the primary. */
  .live--present.live--light {
    --wall-ground: var(--adm-bg);
    --wall-band: var(--adm-primary-wash);
    --wall-ink: var(--adm-text);
    --wall-figure: var(--adm-deep);
    --wall-line: var(--adm-primary);
  }

  /* (Prompt 79: these four are the wall's on the page and in full screen alike.) The card, in either look: white, with the card's own hairline; its hero figure in the primary (7.4:1 on white). */
  .live__wall :global(.result-card) {
    --wall-figure: var(--adm-primary);
    --wall-line: var(--adm-card-line);
  }

  /* The rating grid's four steps on the wall are the four steps of its tiles on the admin page. */
  .live__wall :global(.aop) {
    --viz-ramp-4-1: var(--viz-heat-1); --viz-ramp-4-2: var(--viz-heat-2); --viz-ramp-4-3: var(--viz-heat-3); --viz-ramp-4-4: var(--viz-heat-4);
  }

  /* (Its third step is pale: ink on it, as on the admin page; white is for the deepest only.) */
  .live__wall :global(.aop__heat[data-tone='2']) {
    color: var(--viz-text);
  }

  /* The wall's buttons: outlined, in the wall's words on its ground, with its hairline. */
  .live__wall :global(.btn) {
    color: var(--wall-ink);
    background: var(--wall-ground);
    border: 1.5px solid var(--wall-line);
    border-radius: 12px;
    font-size: calc(0.95rem * var(--chart-scale, 1));
  }

  .live--present .live__head {
    flex: 0 0 auto;
  }

  /* Full screen: the wall is the cover's whole height, its padding is the cover's (the section's own). */
  .live--present .live__wall {
    flex: 1 1 0;
    min-height: 0;
    padding: 0;
    border-radius: 0;
  }

  /* A question too long for the screen: the wall grows with it, and the screen scrolls as one page (LiveStage's foot stays at its end). */
  .live--present.live--spill .live__wall {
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

</style>
