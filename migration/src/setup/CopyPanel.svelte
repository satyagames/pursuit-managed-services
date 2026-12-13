<script lang="ts">
  import SetupCard from './SetupCard.svelte';
  import SetupStatus from './SetupStatus.svelte';
  import type { Problem } from '../lib/settings/deploy-problems.js';

  // "This copy of the app": the first thing on Setup, read-only (Phase 10b). The rows are lib/setup/setup-deployment.js copyRows(), made
  // from what the page really worked out as it started, each with where it came from. When the page could not tell which lists are
  // its own, the problem is here in full, with the two ways to put it right. Only Setup loads this. (Prompt 50, Phase D) Copy as pms-config.txt
  // shows and copies the settings in use as the file's text (lib/setup/setup-deployment.js configText); the file itself is never written from here.
  let { rows, trouble = null, ways = [], config = null }: {
    rows: { label: string; value: string; source: string }[];
    /** The problem in its six parts, when there is one. */
    trouble?: Problem | null;
    /** The two ways to name this copy's lists: shown with a problem. */
    ways?: string[];
    /** The settings in use as pms-config.txt's text; null on the local server, which has no settings file. */
    config?: string | null;
  } = $props();

  let shown = $state(false);
  let copied = $state('');

  async function copyConfig() {
    if (config === null) return;
    shown = true;
    try {
      await navigator.clipboard.writeText(config);
      copied = 'Copied. Paste it into pms-config.txt beside the pages to keep these settings.';
    } catch {
      copied = 'Could not copy: select the text below and copy it.';
    }
  }
</script>

<SetupCard id="copy-heading" title="This copy of the app" extra="copy">
  {#if trouble}
    <div class="copy-problem" role="alert" data-problem={trouble.id}>
      <h3>{trouble.title}</h3>
      <p>{trouble.what}</p>
      <p>{trouble.next}</p>
      {#if ways.length}
        <p>There are two ways to say which lists are this copy's:</p>
        <ol>
          {#each ways as way (way)}<li>{way}</li>{/each}
        </ol>
      {/if}
      <p>Everything below is switched off until this is put right, so that nothing is read from or written to the wrong lists.</p>
      <p class="copy-small">Who to ask: {trouble.who}</p>
      <p class="copy-small">Details: {trouble.technical}</p>
    </div>
  {:else}
    <p class="copy-small">What these pages are using, and where each value came from. Nothing here can be changed on this screen.</p>
  {/if}
  <dl class="copy-rows">
    {#each rows as row (row.label)}
      <div class="copy-row">
        <dt>{row.label}</dt>
        <dd><span class="copy-value">{row.value}</span>{#if row.source}{' '}<span class="copy-source">({row.source})</span>{/if}</dd>
      </div>
    {/each}
  </dl>
  <div class="setup-actions">
    <button class="btn" type="button" onclick={() => void copyConfig()} disabled={config === null} data-testid="copy-config">Copy as pms-config.txt</button>
  </div>
  {#if config === null}<p class="copy-small">Not available on the local server: it has no settings file.</p>{/if}
  {#if copied}<SetupStatus text={copied} kind={copied.startsWith('Copied') ? 'success' : 'error'} testid="copy-config-status" />{/if}
  {#if shown && config !== null}<pre class="copy-config" data-testid="copy-config-text">{config}</pre>{/if}
</SetupCard>

<style>
  /* (Addresses and file names are long words: they break wherever they must, so that a phone never scrolls sideways.) */
  :global(.setup-card.copy) { overflow-wrap: anywhere; }

  .copy-problem {
    margin: 0 0 1rem;
    padding: 0.75rem 1rem;
    border: 2px solid var(--adm-bad-line, currentColor);
    border-radius: 8px;
    color: var(--adm-bad-ink, inherit);
    background: var(--adm-bad-bg, transparent);
  }

  .copy-problem h3 { margin: 0 0 0.5rem; font-size: 1.1rem; }
  .copy-problem p,
  .copy-problem ol { margin: 0 0 0.5rem; }
  .copy-problem li { margin-bottom: 0.35rem; }
  .copy-small { font-size: inherit; }

  .copy-rows { margin: 0; }
  .copy-config { margin: 0.75rem 0 0; padding: 0.75rem 1rem; background: var(--adm-surface-2); border-radius: 8px; white-space: pre-wrap; font-size: var(--adm-fs-small); }

  .copy-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    padding: 0.6rem 0;
    /* (styles/admin/content.css has a .copy-row of its own, a boxed row of Content: this one is a plain ruled line.) */
    border: 0;
    border-bottom: 1px solid var(--adm-line-soft);
    border-radius: 0;
    background: none;
  }

  dt {
    flex: 0 0 9.5rem;
    font-weight: 600;
  }

  dd {
    flex: 1 1 16rem;
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
  }

  .copy-source { color: var(--adm-text-2); }
</style>
