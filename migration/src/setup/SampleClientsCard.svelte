<script lang="ts">
  // Setup's Sample clients card (moved out of SetupApp.svelte by Prompt 50, its words as they were): Kroger and Domino's with their activities and
  // pictures, only what is missing. Switched on by a clean Check Lists.
  import SetupCard from './SetupCard.svelte';
  import { ask } from '../lib/setup/ask.svelte.js';
  import { seedSampleClients, type SetupImportResult } from '../lib/setup/setupData.js';
  import { message, page, record } from '../lib/setup/setup-state.svelte.js';
  import SetupStatus from './SetupStatus.svelte';

  let { siteUrl }: { siteUrl: string | null } = $props();

  let seedActivity = $state<SetupImportResult[]>([]);
  let seedStatus = $state('');
  const kindOf = (text: string) => (/stopped|failed|could not/i.test(text) ? 'error' : /^(complete|passed|done)/i.test(text) ? 'success' : 'info');

  async function seedClients() {
    if (page.busy || !page.ready) return;
    if (!await ask({ title: 'Create the sample clients?', lead: "It creates Kroger and Domino's, their activities and their pictures. Records that already exist are not changed; only their empty new fields are filled in.", confirm: 'Seed sample clients' })) return;
    page.busy = true;
    seedActivity = [];
    seedStatus = 'Seeding...';
    try {
      const results = await seedSampleClients(siteUrl, (result) => { seedActivity = [...seedActivity, result]; });
      const count = (state: string) => results.filter((result) => result.status === state).length;
      const pictures = count('Uploaded') + count('Already in the library');
      seedStatus = `Complete: ${count('Created')} created, ${count('Completed')} completed, ${count('Skipped existing')} already present.`
        + (pictures ? ` Pictures: ${count('Uploaded')} uploaded, ${count('Already in the library')} already in the library.` : '');
      record('Seed sample clients', seedStatus, 'ok');
    } catch (cause) {
      seedStatus = `Seeding stopped: ${message(cause)} What was created remains; running it again continues from there.`;
      record('Seed sample clients', seedStatus, 'stopped');
    } finally {
      page.busy = false;
    }
  }
</script>

<SetupCard id="clients-heading" title="Sample clients (optional)">
  <p class="setup-lead">
    Creates Kroger and Domino's with their sample activities and their pictures (a logo, a hero and a background each, put in the picture library
    first), to try the app before a real client's content is made. It only creates what is missing: a record that exists is never changed, except that
    its empty new fields (client, description, layout, theme) are filled in, and a client that exists gets no pictures. Safe to run again.
  </p>
  <button class="btn btn--primary" type="button" onclick={() => void seedClients()} disabled={page.busy || !page.ready}>
    {page.busy && seedStatus === 'Seeding...' ? 'Seeding...' : 'Seed sample clients'}
  </button>
  {#if seedStatus}<SetupStatus text={seedStatus} kind={kindOf(seedStatus)} />{/if}
  {#if seedActivity.length > 0}
    <ul class="setup-activity" aria-label="Seeding progress">
      {#each seedActivity.filter((result) => result.status !== 'Skipped existing') as result, index (`${result.list}-${result.id}-${index}`)}
        <li>{result.list} / {result.id}: {result.status}</li>
      {/each}
    </ul>
  {/if}
</SetupCard>
