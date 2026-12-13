<script lang="ts">
  // Setup's Moving content card (moved out of SetupApp.svelte by Prompt 50, its words and ids as they were): a seed file made on another copy
  // (npm run export:sharepoint) puts what is missing on this site. A file's admins are left out. Switched on by a clean Check Lists.
  import SetupCard from './SetupCard.svelte';
  import { ask } from '../lib/setup/ask.svelte.js';
  import { adminsInSeed, importSharePointSeed, type SetupImportResult } from '../lib/setup/setupData.js';
  import { page, record } from '../lib/setup/setup-state.svelte.js';
  import SetupStatus from './SetupStatus.svelte';

  let { blocked }: { blocked: boolean } = $props();

  let activity = $state<SetupImportResult[]>([]);
  let selectedFile = $state<File | null>(null);
  let importStatus = $state('');
  const kindOf = (text: string) => (/stopped|failed|could not/i.test(text) ? 'error' : /^(complete|passed|done)/i.test(text) ? 'success' : 'info');

  function selectFile(event: Event) {
    selectedFile = (event.currentTarget as HTMLInputElement).files?.[0] ?? null;
  }

  async function importSeed() {
    if (page.busy || !page.ready || !selectedFile) return;
    if (!await ask({ title: 'Create missing starter records?', lead: 'It creates in SharePoint the records of the file that are not there yet. Existing records will not be overwritten.', confirm: 'Import Missing Records' })) return;

    page.busy = true;
    activity = [];
    importStatus = 'Importing...';
    try {
      if (selectedFile.size > 5 * 1024 * 1024) throw new Error('Select a seed JSON file smaller than 5 MB.');
      const seed: unknown = JSON.parse(await selectedFile.text());
      const results = await importSharePointSeed(seed, (result) => {
        activity = [...activity, result];
      });
      const imported = results.filter((result) => result.status === 'Imported').length;
      const admins = adminsInSeed(seed);
      importStatus = `Complete: ${imported} imported, ${results.length - imported} already present.${admins ? ` The file's ${admins === 1 ? 'admin was' : `${admins} admins were`} left out: admins are added with Add an admin.` : ''}`;
      record('Import a seed file', importStatus, 'ok');
    } catch (cause) {
      importStatus = `Import stopped: ${cause instanceof Error ? cause.message : 'Unknown error.'} Earlier successful records remain; a retry skips them.`;
      record('Import a seed file', importStatus, 'stopped');
    } finally {
      page.busy = false;
    }
  }
</script>

<SetupCard id="import-heading" title="Moving content made on another copy">
  <p class="setup-lead">
    Puts the clients, activities, questions, answers, sessions and brand templates of a seed file (made with <code>npm run export:sharepoint</code> on another copy of the
    app) on this site where they are missing. A new site does not need it. A file's admins are left out: add admins in Admins.
  </p>
  <label class="setup-file-label" for="seed">Private seed file</label>
  <input id="seed" type="file" accept=".json,application/json" onchange={selectFile} disabled={page.busy || blocked} />
  <p>{selectedFile?.name ?? 'No file selected'}</p>
  <button class="btn btn--primary" type="button" onclick={() => void importSeed()} disabled={page.busy || !page.ready || !selectedFile}>
    {page.busy && importStatus === 'Importing...' ? 'Importing...' : 'Import Missing Records'}
  </button>
  {#if importStatus}<SetupStatus text={importStatus} kind={kindOf(importStatus)} testid="import-status" />{/if}
  {#if activity.length > 0}
    <ul class="setup-activity" aria-label="Import progress">
      {#each activity as result, index (`${result.list}-${result.id}-${index}`)}
        <li>{result.list} / {result.id}: {result.status}</li>
      {/each}
    </ul>
  {/if}
</SetupCard>
