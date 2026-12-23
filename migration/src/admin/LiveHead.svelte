<script lang="ts">
  // The Live display's heading (Prompt 78, Phase 2): the wall's title block, Figma page 57. "Deloitte. / Live display" in small capitals, the
  // session's title (its client's name when it has none), its client and day under it, and how many answered and when. On the right, the client's
  // logo and, while the session runs, the one "Live" chip. In full screen the way out is here too. Every press is LiveDisplay's.
  import Icon from './Icon.svelte';
  import { wallHeadingOf } from '../lib/admin/live-view.js';
  import { focusHeading } from '../lib/common/focus.js';

  let {
    brand, failedLogo, clientName, meta, presenting, live = false, session = null, onLogoFailed, onLeave,
  }: {
    /** The client's look as the display takes it: its name and its logo's address. */
    brand: { name: string; logoUrl: string | null };
    /** A logo address that could not be loaded: no empty chip is left for it. */
    failedLogo: string;
    /** The name beside the logo (the product's while nothing is loaded). */
    clientName: string;
    /** How many answered, and when it was read. */
    meta: string;
    presenting: boolean;
    /** The session is in progress: the wall says Live. */
    live?: boolean;
    /** The session on the display, once read: its title and day head the wall. */
    session?: { id?: string; title?: string; date?: string } | null;
    onLogoFailed: () => void;
    onLeave: () => void;
  } = $props();

  // Full screen focuses the heading as it opens (Prompt 34): the button that opened it has gone, and the next Tab is then the way out.
  let heading = $state<HTMLElement>();
  const wall = $derived(wallHeadingOf(session, clientName));
  $effect(() => { if (presenting) focusHeading(heading); });
</script>

<div class="live__title">
  <p class="live__wall-eyebrow">Deloitte. / Live display</p>
  <h2 bind:this={heading} tabindex="-1">{wall.title}</h2>
  <p class="live__day">{#if wall.line}<span data-testid="wall-day">{wall.line}</span>{/if}<span class="live__meta" aria-live="off">{meta}</span></p>
</div>
<div class="live__brand">
  {#if brand.logoUrl && failedLogo !== brand.logoUrl}<span class="live__logo"><img src={brand.logoUrl} alt={brand.name} onerror={onLogoFailed} /></span>{/if}
</div>
<div class="live__actions">
  {#if live}<span class="live__on" data-testid="wall-live"><span class="live__on-dot" aria-hidden="true"></span>Live</span>{/if}
  {#if presenting}<button class="btn live__exit" type="button" onclick={onLeave}>Exit full screen</button>{/if}
</div>

<style>
  .live__brand {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .live__logo {
    display: inline-flex;
    padding: 0.35rem 0.6rem;
    background: var(--adm-card);
    border: 1px solid var(--adm-line);
    border-radius: 0.6rem;
  }

  /* A definite height, so that a picture with only a viewBox (an SVG logo) still gets a width from its shape. */
  .live__logo img {
    display: block;
    width: auto;
    max-width: 12rem;
    height: 2.5rem;
    object-fit: contain;
  }


  .live__title {
    flex: 1 1 14rem;
    min-width: 0;
  }

  .live__title h2 {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    font-size: 1.4rem;
  }

  .live__title h2 > :global(.icon) {
    color: var(--adm-deep);
  }


  /* The heading is drawn in the wall's words (LiveDisplay.svelte), so its meta line takes them, not the admin page's muted grey. */
  .live__meta {
    margin: 0.15rem 0 0;
    color: inherit;
  }


  .live__actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  /* The way out is shown in full screen, and fades (and the pointer hides) after a few idle seconds; any movement, touch, key or focus brings it back.
     It stays in the page for the keyboard and the screen reader the whole time. */
  .live__exit {
    transition: opacity 160ms ease;
  }

  :global(.live--present[data-idle='true']) .live__exit:not(:focus-visible) {
    opacity: 0;
  }

  :global(.live--present) .live__logo img {
    height: calc(2.5rem * var(--chart-scale, 1));
    max-width: calc(12rem * var(--chart-scale, 1));
  }

  :global(.live--present) .live__title h2 {
    font-size: calc(1.5rem * var(--chart-scale, 1));
    font-weight: 700;
    line-height: 1.1;
  }

  /* (Design page 57) Over the heading, the small capitals in the wall's lime (the primary in Light). */
  .live__wall-eyebrow {
    margin: 0;
    color: var(--wall-line);
    font-size: calc(0.75rem * var(--chart-scale, 1));
    font-weight: 700;
    letter-spacing: 0.06em;
    line-height: 1.2;
    text-transform: uppercase;
  }

  /* Under it, the client and the day; beside them, quieter, how many answered and when. */
  .live__day {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 1.5em;
    margin: calc(0.05rem * var(--chart-scale, 1)) 0 0;
    color: var(--wall-ink);
    font-size: calc(1rem * var(--chart-scale, 1));
    line-height: 1.15;
  }

  :global(.live--present) .live__meta {
    color: var(--wall-ink);
    font-size: calc(0.75rem * var(--chart-scale, 1));
  }

  /* (Design page 55) The Live chip, beside the way out. */
  .live__on {
    display: inline-flex;
    align-items: center;
    gap: 0.4em;
    padding: 0.25em 0.75em;
    border-radius: 999px;
    background: var(--adm-primary-wash);
    color: var(--adm-primary);
    font-size: calc(0.875rem * var(--chart-scale, 1));
    font-weight: 700;
  }

  .live__on-dot {
    width: 0.55em;
    height: 0.55em;
    border-radius: 50%;
    background: var(--adm-primary);
  }

  @media (prefers-reduced-motion: reduce) {
    .live__exit { transition: none; }
  }
</style>
