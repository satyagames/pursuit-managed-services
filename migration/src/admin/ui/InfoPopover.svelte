<script lang="ts">
  // The one card every info popover and hover or focus bubble of the admin page draws (Prompt 63, A6; the 15 Dec design, page 62; the owner: one
  // popover style everywhere): a small white card, its title, its lines (the first in the ink, the rest quieter) and, where a number in context
  // helps, a green-washed row with a small-caps "Example" and the value in bold green (the primary on its wash is 6.4:1). It owns the look only:
  // where it goes and when it opens stay its host's (MetricInfo, ChartTip and the rest keep their placement and their keys). The host passes its
  // own id, role, data attributes and style through; `layer` "fixed" is the window's layer the placed popovers use (lib/results/tip-place.js), and
  // "anchor" sits over its host (.info-pop-host) and shows while the host is hovered or holds the focus. `scale` grows the type with a chart in
  // full screen. Tokens only (scripts/test-info-popover.js).
  import type { Snippet } from 'svelte';

  let { title = '', lines = [], example = '', exampleLabel = 'Example', role = 'tooltip', layer = 'fixed', open = true, scale = '', class: extra = '', ref = $bindable(), children, ...rest }: {
    title?: string;
    lines?: string[];
    example?: string;
    exampleLabel?: string;
    /** A tooltip unless the host says otherwise. */
    role?: string;
    layer?: 'fixed' | 'anchor';
    /** Drawn, or kept in the page with display none (a popover a button describes must stay in the page). */
    open?: boolean;
    /** A multiplier for the type (a chart's --chart-scale in full screen). */
    scale?: string;
    class?: string;
    ref?: HTMLElement;
    children?: Snippet;
    [attribute: string]: unknown;
  } = $props();
</script>

<span bind:this={ref} class={["info-pop", extra]} {role} data-layer={layer} data-open={open} style:--info-scale={scale || undefined} {...rest}>
  {#if title}<strong class="info-pop__title">{title}</strong>{/if}
  {#each lines as line, index (index)}<span class="info-pop__line" data-quiet={index > 0 || undefined}>{line}</span>{/each}
  {@render children?.()}
  {#if example}<span class="info-pop__example"><span class="info-pop__example-label">{exampleLabel}</span><span class="info-pop__example-value">{example}</span></span>{/if}
</span>

<style>
  .info-pop {
    z-index: 50;
    display: grid;
    gap: var(--adm-s1);
    box-sizing: border-box;
    width: max-content;
    max-width: min(calc(19rem * var(--info-scale, 1)), calc(100vw - 16px));
    padding: var(--adm-s4);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius);
    background: var(--adm-surface);
    box-shadow: var(--adm-shadow-pop);
    color: var(--adm-ink);
    font-size: calc(var(--adm-fs-small) * var(--info-scale, 1));
    font-style: normal;
    font-weight: var(--fw-regular);
    line-height: 1.4;
    text-align: left;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .info-pop[data-open='false'] { display: none; }

  .info-pop[data-layer='fixed'] {
    position: fixed;
    pointer-events: auto;
  }

  .info-pop[data-layer='anchor'] {
    position: absolute;
    inset-block-end: calc(100% + var(--adm-s2));
    inset-inline-start: 50%;
    transform: translateX(-50%);
    pointer-events: none;
    visibility: hidden;
  }

  :global(.info-pop-host) { position: relative; }
  :global(.info-pop-host:hover) > .info-pop[data-layer='anchor'],
  :global(.info-pop-host:focus-within) > .info-pop[data-layer='anchor'] { visibility: visible; }

  .info-pop__title {
    font-size: calc(var(--adm-fs-body) * var(--info-scale, 1));
    font-weight: var(--fw-bold);
    line-height: 1.3;
  }

  .info-pop__line[data-quiet] { color: var(--adm-neutral-strong); }

  .info-pop__example {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--adm-s1) var(--adm-s3);
    margin-top: var(--adm-s2);
    padding: var(--adm-s2) var(--adm-s3);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-primary-wash);
    color: var(--adm-primary);
  }

  .info-pop__example-label {
    font-size: var(--adm-fs-label);
    font-weight: var(--fw-bold);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .info-pop__example-value {
    color: var(--adm-primary);
    font-weight: var(--fw-bold);
    text-align: right;
  }
</style>
