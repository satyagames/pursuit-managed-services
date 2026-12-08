<script lang="ts">
  // Setup's Activity (Prompt 50, Phase E; Manage): what this page did in this visit, newest first: each entry's time, what ran, how it ended (a word,
  // never colour alone) and its counts in words; Download as text gives the same as a file. Every Set up and Manage action that writes adds an entry
  // (record() in lib/setup/setup-state.svelte.ts). In the page's memory only (decision 4): nothing is written to SharePoint, no list is made, and a
  // reload starts again. Anyone who may open Setup sees it: it shows only what they did here. The rules are lib/setup/activity.js.
  import { APP_NAME } from '../lib/common/app-name.js';
  import { activityFileName, activityText, timeOf } from '../lib/setup/activity.js';
  import { page } from '../lib/setup/setup-state.svelte.js';
  import SetupCard from './SetupCard.svelte';

  let { siteUrl = null }: { siteUrl?: string | null } = $props();

  const count = $derived(page.activity.length);

  function downloadText() {
    const text = activityText(page.activity, { title: `${APP_NAME} Setup`, siteUrl });
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = activityFileName(siteUrl);
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
</script>

<SetupCard id="activity-heading" title="Activity">
  <p class="setup-lead">
    What this page did in this visit, newest first: each action, when, its counts and how it ended. It is kept in this page only: nothing of it is written
    to SharePoint, and closing or reloading the page clears it. Download it as text to keep it.
  </p>
  <p data-testid="activity-count">{count ? `${count} ${count === 1 ? 'entry' : 'entries'} in this visit.` : 'Nothing yet: actions that change the site are listed here as they run.'}</p>
  {#if count > 0}
    <ol class="setup-log" aria-label="What this page did, newest first" data-testid="activity-list">
      {#each page.activity as entry, index (`${entry.at}-${index}`)}
        <li class="setup-log__entry" data-state={entry.state}>
          <span class="setup-log__head">
            <time datetime={entry.at}>{timeOf(entry.at)}</time>
            <strong>{entry.what}</strong>
            <span class="setup-log__outcome">{entry.outcome}</span>
          </span>
          {#if entry.words}<span class="setup-log__words">{entry.words}</span>{/if}
        </li>
      {/each}
    </ol>
  {/if}
  <button class="btn" type="button" onclick={downloadText} disabled={count === 0} data-testid="activity-download">Download as text</button>
</SetupCard>
