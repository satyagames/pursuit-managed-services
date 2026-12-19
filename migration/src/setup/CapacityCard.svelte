<script lang="ts">
  // Setup's Capacity card, "How big is this site" (Prompt 73, Phase 6; Manage). Read-only: one small read of each list's item count (the same
  // read as the Overview's Read sizes, and shared with it), then each list against SharePoint's list view threshold (5,000 by default): Room,
  // Watch or Act, in a word beside the dot; which lists gain items with every session; and, from Watch on, what to do. The rules are
  // lib/setup/backup-note.js (capacityRows, capacityLine).
  import SetupCard from './SetupCard.svelte';
  import SetupStatus from './SetupStatus.svelte';
  import { THRESHOLD, THRESHOLD_NOTE, capacityLine, capacityRows, lastBackupLine } from '../lib/setup/backup-note.js';
  import { message, page, readTheSizes } from '../lib/setup/setup-state.svelte.js';

  let { local, blocked }: { local: boolean; blocked: boolean } = $props();

  let status = $state('');
  let reading = $state(false);
  const rows = $derived(page.sizes ? capacityRows(page.sizes.lists) : []);
  const backup = $derived(lastBackupLine(page.notes?.backup ?? null, { sizes: page.sizes?.lists ?? null }));

  async function read() {
    if (page.busy || local || blocked) return;
    page.busy = true;
    reading = true;
    status = 'Reading how many items each list holds...';
    try {
      await readTheSizes();
      status = 'Read just now. Nothing on the site was changed.';
    } catch (cause) {
      status = `Could not read the sizes: ${message(cause)}`;
    } finally {
      reading = false;
      page.busy = false;
    }
  }
</script>

<SetupCard id="capacity-heading" title="Capacity" lead="How big is this site: each list against SharePoint's list view threshold of {THRESHOLD.toLocaleString('en-US')} items, which lists gain items with every session, and what to do before one is full.">
  <p data-testid="capacity-note">{THRESHOLD_NOTE}</p>
  {#if local}
    <p data-testid="capacity-line">Not available on the local server.</p>
  {:else if !page.sizes}
    <p data-testid="capacity-line">Not read yet: one small read of each list.</p>
  {:else}
    <p data-testid="capacity-line"><strong>{capacityLine(rows)}</strong> {backup.words}</p>
    <table class="setup-sessions setup-clients" data-testid="capacity-rows">
      <caption>How big this site is, the fullest list first.</caption>
      <thead><tr><th scope="col">List</th><th scope="col">Items</th><th scope="col">Of {THRESHOLD.toLocaleString('en-US')}</th><th scope="col">State</th><th scope="col">Grows with every session</th><th scope="col">What to do</th></tr></thead>
      <tbody>
        {#each rows as row (row.key)}
          <tr data-state={row.state}>
            <th scope="row">{row.title}</th>
            <td>{row.items}</td>
            <td>{row.share}</td>
            <td><span class="setup-size setup-size--{row.tone}"><span class="setup-dot setup-dot--{row.tone}" aria-hidden="true"></span>{row.word}</span></td>
            <td>{row.growing ? 'Yes' : 'No'}</td>
            <td>{row.pointer}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
  <div class="setup-actions">
    <button class="btn" type="button" onclick={() => void read()} disabled={page.busy || blocked || local} data-testid="capacity-read">{reading ? 'Reading...' : 'Read how big this site is'}</button>
  </div>
  <SetupStatus text={status} kind={/^Could not/.test(status) ? 'error' : /^Reading/.test(status) ? 'info' : 'success'} testid="capacity-status" />
</SetupCard>
