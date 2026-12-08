<script lang="ts">
  // Setup's Clients (Prompt 50, Phase C; Manage): every client with its counts (sessions, activities, questions, iPads that saved answers, its own
  // pictures) and its status, read on Read clients (two requests). Delete client... on a row deletes the client for good, children first, through the
  // one safety pattern in the danger zone: the client's exact name to type, and a backup always (decision 3). Remove sample clients takes the seeds'
  // Kroger and Domino's while nobody has confirmed them. The live client is refused. A site owner's only (decision 2). The rules are
  // lib/setup/clients-browser.js, the reads and writes lib/setup/client-tools.js.
  import { tick } from 'svelte';
  import { backupRule, manageGate } from '../lib/setup/destructive.js';
  import { NO_SAMPLES, SAMPLE_PHRASE, sampleTargets } from '../lib/setup/clients-browser.js';
  import { previewClientDelete, readClientsIndex, runClientDelete } from '../lib/setup/client-tools.js';
  import { ensureOwner, message, page } from '../lib/setup/setup-state.svelte.js';
  import DangerZone from './DangerZone.svelte';
  import DestructiveAction from './DestructiveAction.svelte';
  import SetupCard from './SetupCard.svelte';
  import SetupStatus from './SetupStatus.svelte';

  type ClientRow = { id: string; name: string; status: string; live: boolean; sample: boolean; sessions: number; activities: number; questions: number; answered: number; pictures: number };

  let { local, blocked, onRead }: { local: boolean; blocked: boolean; onRead: () => void } = $props();

  const gateNow = $derived(manageGate({ local, owner: page.owner }));
  const allowed = $derived(!blocked && gateNow.allowed);
  const answers = (count: number) => (count === 0 ? 'None' : `From ${count} iPad${count === 1 ? '' : 's'}`);

  let rows = $state<ClientRow[] | null>(null);
  let status = $state('');
  let failed = $state(false);
  let chosen = $state<{ id: string; name: string } | null>(null);
  let dangerOpen = $state(false);
  let samplesOpen = $state(false);
  /** Changes whenever another client is handed to the delete, so its preview starts again. */
  let round = $state(0);

  async function load() {
    if (page.busy || !allowed) return;
    page.busy = true;
    failed = false;
    status = 'Reading...';
    try {
      if (!(await ensureOwner(local))) { status = ''; return; }
      rows = (await readClientsIndex()).rows as ClientRow[];
      status = `Read ${rows.length} client${rows.length === 1 ? '' : 's'}. Nothing on the site was changed.`;
      onRead();
    } catch (cause) {
      failed = true;
      status = `Could not read the clients: ${message(cause)}`;
    } finally {
      page.busy = false;
    }
  }

  async function choose(row: ClientRow) {
    chosen = { id: row.id, name: row.name };
    round += 1;
    dangerOpen = true;
    await tick();
    document.getElementById('clients-danger')?.scrollIntoView({ block: 'start' });
    document.getElementById('clients-danger')?.querySelector<HTMLElement>('.fold__button')?.focus();
  }

  /** Remove sample clients' preview: the seeds' two, read now, or the words that there are none. */
  async function previewSamples() {
    const ids = sampleTargets((await readClientsIndex()).clients).map((client: { id: string }) => client.id);
    if (ids.length === 0) return { plans: [], count: 0, words: NO_SAMPLES, refused: '', totals: null };
    return previewClientDelete(ids);
  }

  async function finished(outcome: { state: string }) {
    if (outcome.state === 'done' || outcome.state === 'stopped' || outcome.state === 'refused') await load();
  }
</script>

<SetupCard id="manage-clients-heading" title="Clients" lead="Every client with what it holds: delete a client and everything of it for good.">
  {#if gateNow.words}
    <p class="setup-status setup-status--error" data-testid="manage-refused">{gateNow.words}</p>
  {/if}
  <div class="setup-actions">
    <button class="btn btn--primary" type="button" onclick={() => void load()} disabled={!allowed || page.busy} data-testid="clients-read">{rows ? 'Read again' : 'Read clients'}</button>
  </div>
  <SetupStatus kind={failed ? 'error' : 'info'} text={status} testid="clients-status" />

  {#if rows}
    {#if rows.length}
      <table class="setup-sessions setup-clients" data-testid="clients-table">
        <caption class="sr-only">Clients, by name, each with its status</caption>
        <thead>
          <tr>
            <th scope="col">Client</th>
            <th scope="col">Sessions</th>
            <th scope="col">Activities</th>
            <th scope="col">Answers</th>
            <th scope="col">Pictures</th>
            <th scope="col"><span class="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.id)}
            <tr data-client={row.id}>
              <th scope="row" class="setup-sessions__name">
                <span class="setup-sessions__client">{row.name}</span>
                <span class="setup-sessions__title">{#if row.live}<strong class="setup-stage setup-stage--live">Live</strong>{:else}{row.status}{/if}{row.sample ? ', sample' : ''}</span>
              </th>
              <td>{row.sessions}</td>
              <td>{row.activities} ({row.questions} question{row.questions === 1 ? '' : 's'})</td>
              <td>{answers(row.answered)}</td>
              <td>{row.pictures}</td>
              <td>
                {#if row.live}
                  <span class="setup-sessions__note">Live: end its session in Today first</span>
                {:else}
                  <button class="btn btn--danger setup-sessions__delete" type="button" onclick={() => void choose(row)} disabled={!allowed} aria-label="Delete {row.name}...">Delete client...</button>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {:else}
      <p>There are no clients yet.</p>
    {/if}

    <div id="clients-danger">
      <DangerZone bind:open={dangerOpen} summary={chosen ? chosen.name : ''} testid="clients-danger">
        {#if !chosen}
          <p>Press Delete client... on a client to delete it.</p>
        {:else}
          {#key round}
            <DestructiveAction
              what="Delete client" testid="client-delete" {allowed} auto
              label={() => `Delete ${chosen!.name}`} phrase={() => chosen!.name}
              backup={() => backupRule({ kind: 'client', count: 1 })}
              preview={() => previewClientDelete([chosen!.id])} run={(found, control) => runClientDelete(found, control)}
              onFinished={(outcome) => void finished(outcome)}
            />
          {/key}
        {/if}
      </DangerZone>
    </div>
  {/if}

  <h3 class="setup-sessions__heading">Remove sample clients</h3>
  <p>Deletes the sample clients the seed made, Kroger and Domino's, with everything of them, while nobody has confirmed them for real use. Any other client stays.</p>
  <DangerZone bind:open={samplesOpen} testid="samples-danger">
    <DestructiveAction
      what="Remove sample clients" testid="samples-remove" {allowed} previewLabel="Find the sample clients"
      label={(found) => `Remove ${found.count} sample client${found.count === 1 ? '' : 's'}`} phrase={() => SAMPLE_PHRASE}
      backup={() => backupRule({ kind: 'client', count: 1 })}
      preview={previewSamples} run={(found, control) => runClientDelete(found as Awaited<ReturnType<typeof previewClientDelete>>, control)}
      onFinished={(outcome) => void finished(outcome)}
    />
  </DangerZone>
</SetupCard>
