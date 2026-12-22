<script lang="ts">
  // The head of Results (Prompt 60; design pages 49 and 61): the eyebrow, "Results" and its line of words on one line under it, and at the
  // right Refresh with the time of the last read under it, the time level with the line of words and Refresh level with the title. Both views
  // draw it, Sessions (AdminResults.svelte) and the Leadership dashboard (LeaderDashboard.svelte), each with its own Refresh and its own time.
  // Prompt 76: a client's Session results draws it too, titled as its menu item, without the eyebrow (as the workspace's other items), its heading
  // the one the item's press focuses.
  import Icon from './Icon.svelte';
  import PageHead from './ui/PageHead.svelte';

  let { updated = '', busy = false, onRefresh, focusable = false, heading = $bindable(), title = 'Results', eyebrow = 'Session reporting', id }: {
    /** "Updated 6:30:00 AM", or '' before the first read. */
    updated?: string;
    busy?: boolean;
    onRefresh: () => void;
    focusable?: boolean;
    heading?: HTMLElement;
    title?: string;
    eyebrow?: string;
    id?: string;
  } = $props();
</script>

<PageHead headClass="results-head" {eyebrow} {title} {id} {focusable} bind:heading
  description="How each session went: open one for its charts, the people who took part and the reports for leaders.">
  {#snippet actions()}
    <div class="panel__actions results-refresh"><button class="btn btn--small btn--with-icon" type="button" onclick={onRefresh} disabled={busy}><Icon name="refresh" size={16} />Refresh</button><span class="muted results-updated" data-testid="results-updated">{updated}</span></div>
  {/snippet}
</PageHead>

<style>
  /* (The row under it, the view switch, comes a little closer than under another tab's head, as drawn.) */
  :global(.panel__head.results-head) {
    margin-bottom: var(--adm-s5);
  }

  /* The line of words on one line, as drawn (the page's measure of 60 characters is for longer lines; this one fits beside Refresh from
     1,024 px). Narrower, it wraps in two even lines. */
  :global(.shell__body .panel__head.results-head > div:first-child > p.page-desc) {
    max-width: none;
  }

  /* Refresh at the head's right, its time under it: the time on the line of words, Refresh beside the title. */
  .results-refresh {
    display: grid;
    align-self: flex-end;
    justify-items: end;
    gap: var(--adm-s1);
  }

  /* (The time's width changes as it refreshes: it is alone on its line, so nothing moves.) */
  .results-updated {
    min-height: 16px;
    white-space: nowrap;
    font-size: var(--adm-fs-label);
    font-variant-numeric: tabular-nums;
  }
</style>
