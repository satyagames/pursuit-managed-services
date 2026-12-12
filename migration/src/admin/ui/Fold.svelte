<script lang="ts">
  // A low-priority block, folded (Prompt 33, rule 5): one header row (chevron, icon, title, a count or one-line summary, and the word Show or
  // Hide) that is a real button with aria-expanded and aria-controls; the panel under it carries the `hidden` attribute while closed, so Tab
  // skips it. It starts closed. Open or closed lives in this component only: nothing is stored, so a reload closes it again. `open` is
  // bindable, so a screen can open it when a deep link or a search reaches something inside. What is inside loads as it did before: folding
  // reads nothing.
  // Prompt 56, Phase 5 (design pages 47 to 52): `drawn` is the Dec 11 design's panel, as Results' People: the title over its line on the
  // left and a square chevron button's look at the right, on the warm ground; the whole head is still the one button.
  import type { Snippet } from 'svelte';
  import Icon, { type IconName } from '../Icon.svelte';

  let { title, summary = '', icon, open = $bindable(false), drawn = false, testid, children }: {
    drawn?: boolean;
    title: string;
    /** The count or one line beside the title ("12 entries, latest 09:41"), read aloud with it. */
    summary?: string;
    icon?: IconName;
    open?: boolean;
    testid?: string;
    children?: Snippet;
  } = $props();

  const uid = $props.id();
</script>

<section class="fold" class:fold--open={open} class:fold--drawn={drawn} aria-labelledby="{uid}-button" data-testid={testid}>
  <h3 class="fold__heading">
    <button id="{uid}-button" class="fold__button" type="button" aria-expanded={open} aria-controls="{uid}-panel" onclick={() => { open = !open; }}>
      {#if drawn}
        <span class="fold__words"><span class="line fold__title">{title}</span>{#if summary}<span class="sr-only"> · </span><span class="line fold__summary">{summary}</span>{/if}</span>
        <span class="fold__mark"><Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} /></span><span class="sr-only">{open ? 'Hide' : 'Show'}</span>
      {:else}
        <Icon name={open ? 'chevron-down' : 'chevron-right'} />
        {#if icon}<Icon name={icon} />{/if}
        <span class="fold__title">{title}</span>{#if summary}<span class="fold__summary"> · {summary}</span>{/if}
        <span class="fold__word">{open ? 'Hide' : 'Show'}</span>
      {/if}
    </button>
  </h3>
  <div id="{uid}-panel" class="fold__panel" hidden={!open}>
    {@render children?.()}
  </div>
</section>

<style>
  .fold {
    border: 1px solid var(--adm-line);
    border-radius: 0.65rem;
    background: var(--adm-card);
    margin-top: 1.5rem;
  }

  .fold__heading {
    margin: 0;
    font-size: 1.05rem;
  }

  .fold__button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    min-height: var(--target-min);
    padding: 0.5rem 1rem;
    border: 0;
    border-radius: 0.65rem;
    background: transparent;
    color: var(--adm-ink);
    font: inherit;
    font-weight: var(--fw-semibold);
    text-align: start;
    cursor: pointer;
  }

  .fold__button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -3px;
    box-shadow: inset 0 0 0 7px var(--adm-accent-glow);
  }

  .fold__summary {
    color: var(--adm-muted);
    font-weight: var(--fw-regular);
  }

  .fold__word {
    margin-inline-start: auto;
    color: var(--adm-link);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .fold__panel {
    padding: 0 1rem 1rem;
  }

  /* The drawn panel: a warm ground, 12 px corners, the title 20 px over its line, the chevron in a white square at the right. */
  .fold--drawn {
    margin-top: 0;
    border-color: var(--adm-line-soft);
    border-radius: var(--adm-radius);
    background: var(--adm-warm);
  }

  .fold--drawn .fold__button {
    justify-content: space-between;
    gap: var(--adm-s4);
    padding: var(--adm-s4) var(--adm-s5);
    border-radius: var(--adm-radius);
  }

  .fold__words {
    display: grid;
    gap: var(--adm-s1);
    min-width: 0;
  }

  .fold--drawn .fold__title {
    font-size: 20px;
    font-weight: var(--fw-bold);
    line-height: 28px;
  }

  .fold--drawn .fold__summary {
    font-size: 14px;
    line-height: 20px;
  }

  .fold__mark {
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

  .fold--drawn .fold__panel {
    padding: 0 var(--adm-s5) var(--adm-s5);
  }

  @media (forced-colors: active) {
    .fold {
      border-color: CanvasText;
    }

    .fold__word {
      color: LinkText;
    }
  }
</style>
