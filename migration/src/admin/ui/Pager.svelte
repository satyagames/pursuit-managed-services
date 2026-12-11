<script lang="ts">
  // One long list's page controls (Prompt 26): Previous, Next and where the person is. It says the new range politely, and moves focus to the list's heading after a
  // change (never to the button, which may have gone disabled). A control at an end stays in the tab order with aria-disabled, so focus is never lost.
  // Prompt 56 (People, design page 64): `numbered` draws the same controls as arrows with a button a page between them and the line after; the
  // range is then the screen's own line above its list, and is only read aloud here.
  // It draws nothing with one page. The sums are lib/common/paging.js's; the screen owns the page and reads nothing for a change of page.
  import { tick } from 'svelte';
  import { focusHeading } from '../../lib/common/focus.js';
  import { pageNumbers } from '../../lib/common/paging.js';
  import Icon from '../Icon.svelte';

  let { state: where, label = 'Pages', heading = null, numbered = false, onPage }: {
    state: { page: number; pages: number; line: string; range: string; hasPrevious: boolean; hasNext: boolean };
    label?: string;
    heading?: HTMLElement | null;
    numbered?: boolean;
    onPage: (page: number) => void;
  } = $props();

  async function go(page: number, allowed: boolean) {
    if (!allowed) return;
    onPage(page);
    await tick();
    if (heading) focusHeading(heading);
  }
</script>

{#if where.pages > 1 && numbered}
  <div class="pager-row pager-row--numbered">
    <nav class="pager" aria-label={label}>
      <button class="btn pager__button pager__step" type="button" aria-label="Previous" aria-disabled={!where.hasPrevious} onclick={() => void go(where.page - 1, where.hasPrevious)}><Icon name="chevron-left" size={16} /></button>
      {#each pageNumbers(where.page, where.pages) as each, at (at)}
        {#if each}<button class="btn pager__button pager__number" type="button" aria-label="Page {each}" aria-current={each === where.page ? 'page' : undefined} onclick={() => void go(each, each !== where.page)}>{each}</button>
        {:else}<span class="pager__gap" aria-hidden="true">…</span>{/if}
      {/each}
      <button class="btn pager__button pager__step" type="button" aria-label="Next" aria-disabled={!where.hasNext} onclick={() => void go(where.page + 1, where.hasNext)}><Icon name="chevron-right" size={16} /></button>
      <span class="pager__line pager__line--after">{where.line}</span>
    </nav>
    <p class="sr-only" role="status" aria-live="polite" data-testid="pager-range">{where.range}</p>
  </div>
{:else if where.pages > 1}
  <!-- (Prompt 39: Previous, the page and Next never wrap; "Showing 1 to 5 of 8" shares their row whenever there is room, else sits under it.) -->
  <div class="pager-row">
    <nav class="pager" aria-label={label}>
      <button class="btn pager__button" type="button" aria-disabled={!where.hasPrevious} onclick={() => void go(where.page - 1, where.hasPrevious)}>Previous</button>
      <span class="pager__line">{where.line}</span>
      <button class="btn pager__button" type="button" aria-disabled={!where.hasNext} onclick={() => void go(where.page + 1, where.hasNext)}>Next</button>
    </nav>
    <p class="pager__say" role="status" aria-live="polite" data-testid="pager-range">{where.range}</p>
  </div>
{/if}

<style>
  .pager-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s2) var(--adm-s4);
    margin-top: var(--adm-s4);
  }

  .pager {
    display: flex;
    flex: none;
    flex-wrap: nowrap;
    align-items: center;
    gap: var(--adm-s2);
  }

  .pager__line {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .pager__button {
    min-height: var(--adm-control-h);
    padding-inline: var(--adm-s3);
    white-space: nowrap;
  }

  /* (Prompt 45 recheck, design page 18: an end of the pages is drawn as every disabled button is, grey on grey.) */
  .pager__button[aria-disabled='true'] {
    border-color: var(--adm-disabled-bg);
    background: var(--adm-disabled-bg);
    color: var(--adm-disabled-text);
    cursor: not-allowed;
  }

  .pager-row--numbered {
    margin-top: 0;
  }

  .pager__step,
  .pager__number {
    width: var(--adm-control-h);
    min-width: var(--adm-control-h);
    padding-inline: 0;
    justify-content: center;
  }

  .pager__number[aria-current='page'] {
    border-color: var(--adm-primary);
    background: var(--adm-primary-wash);
    color: var(--adm-primary-hover);
  }

  .pager__line--after {
    margin-inline-start: var(--adm-s2);
    color: var(--adm-ink-2);
  }

  .pager__gap {
    color: var(--adm-ink-2);
  }

  .pager__say {
    margin: 0;
    color: var(--adm-ink-2);
    white-space: nowrap;
  }
</style>
