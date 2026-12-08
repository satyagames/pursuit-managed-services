<script lang="ts">
  // Setup's Cleanup (Prompt 50, Phase C; Manage): the orphans scan, items that point to a session, client, activity or question that no longer exists.
  // Scan for orphans reads only and shows the count of each list and a few ids of each; Delete orphans... removes exactly what a scan finds, through
  // the one safety pattern in the danger zone, with the site's list prefix as the phrase (it is the widest tool). A site owner's only (decision 2).
  // The rules are lib/setup/orphans.js, the reads and writes lib/setup/cleanup-tools.js.
  import { tick } from 'svelte';
  import { backupRule, manageGate } from '../lib/setup/destructive.js';
  import { ORPHAN_RULES, orphanPhrase } from '../lib/setup/orphans.js';
  import { runOrphanDelete, scanOrphans } from '../lib/setup/cleanup-tools.js';
  import { ensureOwner, message, page } from '../lib/setup/setup-state.svelte.js';
  import DangerZone from './DangerZone.svelte';
  import DestructiveAction from './DestructiveAction.svelte';
  import SetupCard from './SetupCard.svelte';
  import SetupStatus from './SetupStatus.svelte';

  type Scan = Awaited<ReturnType<typeof scanOrphans>>;

  let { local, blocked, prefix = '', onScanned }: { local: boolean; blocked: boolean; prefix?: string; onScanned: (count: number) => void } = $props();

  const gateNow = $derived(manageGate({ local, owner: page.owner }));
  const allowed = $derived(!blocked && gateNow.allowed);

  let scan = $state<Scan | null>(null);
  let status = $state('');
  let failed = $state(false);
  let dangerOpen = $state(false);
  let round = $state(0);

  async function look() {
    if (page.busy || !allowed) return;
    page.busy = true;
    failed = false;
    status = 'Scanning...';
    try {
      if (!(await ensureOwner(local))) { status = ''; return; }
      scan = await scanOrphans();
      status = `${scan.words.replace(/\.$/, '')}. Nothing on the site was changed.`;
      onScanned(scan.count);
    } catch (cause) {
      failed = true;
      status = `Could not scan for orphans: ${message(cause)}`;
    } finally {
      page.busy = false;
    }
  }

  async function openDelete() {
    round += 1;
    dangerOpen = true;
    await tick();
    document.getElementById('cleanup-danger')?.querySelector<HTMLElement>('.fold__button')?.focus();
  }

  async function finished(outcome: { state: string }) {
    if (outcome.state === 'done' || outcome.state === 'stopped' || outcome.state === 'refused') await look();
  }
</script>

<SetupCard id="cleanup-heading" title="Cleanup" lead="Find items that point to a session, client, activity or question that is gone, and delete them.">
  {#if gateNow.words}
    <p class="setup-status setup-status--error" data-testid="manage-refused">{gateNow.words}</p>
  {/if}
  <div class="setup-actions">
    <button class="btn btn--primary" type="button" onclick={() => void look()} disabled={!allowed || page.busy} data-testid="cleanup-scan">{scan ? 'Scan again' : 'Scan for orphans'}</button>
  </div>
  <SetupStatus kind={failed ? 'error' : 'info'} text={status} testid="cleanup-status" />

  {#if scan && scan.shown.length}
    <table class="setup-sessions setup-clients" data-testid="cleanup-table">
      <caption class="sr-only">Orphans, by list, in the order they are deleted</caption>
      <thead>
        <tr><th scope="col">List</th><th scope="col">Orphans</th><th scope="col">Some of their ids</th></tr>
      </thead>
      <tbody>
        {#each scan.shown as entry (entry.list)}
          <tr data-list={entry.list}>
            <th scope="row" class="setup-sessions__name">{ORPHAN_RULES.find((rule) => rule.list === entry.list)?.heading ?? entry.list}</th>
            <td>{entry.count}</td>
            <td class="setup-cleanup__ids">{entry.sample.join(', ')}{entry.count > entry.sample.length ? ', ...' : ''}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <div class="setup-actions">
      <button class="btn btn--danger" type="button" onclick={() => void openDelete()} disabled={!allowed}>Delete orphans...</button>
    </div>
  {/if}

  <div id="cleanup-danger">
    <DangerZone bind:open={dangerOpen} summary={scan?.count ? `${scan.count} found` : ''} testid="cleanup-danger">
      {#key round}
        <DestructiveAction
          what="Delete orphans" testid="orphans-delete" {allowed} auto={round > 0} previewLabel="Scan for orphans"
          label={(found) => `Delete ${found.count} orphan${found.count === 1 ? '' : 's'}`} phrase={() => orphanPhrase(prefix)}
          backup={(found) => backupRule({ kind: 'orphans', count: found.count })}
          preview={() => scanOrphans()} run={(found, control) => runOrphanDelete(found, control)}
          onFinished={(outcome) => void finished(outcome)}
        />
      {/key}
    </DangerZone>
  </div>
</SetupCard>
