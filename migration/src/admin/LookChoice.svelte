<script lang="ts" module>
  export type Look = 'dark' | 'light';
</script>

<script lang="ts">
  // Dark or Light (Prompt 34): the look of the wall when it is shown full screen, or of the PDF and PowerPoint packs when they are downloaded.
  // Two buttons in one group, the chosen one pressed, each with its icon and its word. The choice is the page's, in memory for this visit: nothing is stored or read.
  import Icon from './Icon.svelte';

  let { label, value, onChange }: { label: string; value: Look; onChange: (look: Look) => void } = $props();
  const looks = [{ look: 'dark', word: 'Dark', icon: 'moon' }, { look: 'light', word: 'Light', icon: 'sun' }] as const;
</script>

<div class="look" role="group" aria-label={label}>
  <span class="look__label" aria-hidden="true">{label}</span>
  {#each looks as each (each.look)}
    <button type="button" class="look__option" aria-pressed={value === each.look} onclick={() => onChange(each.look)}>
      <Icon name={each.icon} size={18} />{each.word}
    </button>
  {/each}
</div>

<style>
  /* (Prompt 45 recheck, design page 20: Dark and Light are one segmented control, as Today's choices are: joined, an ink edge, the chosen one
     filled with the primary.) */
  .look {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
  }

  .look__label {
    margin-right: 0.5rem;
    color: var(--adm-muted);
  }

  .look__option {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-height: var(--target-min, 44px);
    padding: 0 0.9rem;
    color: var(--adm-text);
    font: inherit;
    font-weight: var(--fw-semibold, 600);
    background: var(--adm-card);
    border: 1px solid var(--adm-ink);
    border-radius: 0;
    cursor: pointer;
  }

  .look__option:first-of-type {
    border-radius: var(--adm-radius-sm) 0 0 var(--adm-radius-sm);
  }

  .look__option:last-of-type {
    border-radius: 0 var(--adm-radius-sm) var(--adm-radius-sm) 0;
  }

  .look__option + .look__option {
    margin-left: -1px;
  }

  .look__option:hover:not([aria-pressed='true']) {
    background: var(--adm-primary-wash);
  }

  .look__option[aria-pressed='true'] {
    color: var(--adm-on-primary);
    background: var(--adm-primary);
    border-color: var(--adm-primary);
  }

  @media (forced-colors: active) {
    .look__option[aria-pressed='true'] {
      outline: 2px solid CanvasText;
    }
  }
</style>
