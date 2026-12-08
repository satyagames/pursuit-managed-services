<script lang="ts">
  // Setup's PIN list (Prompt 50, Phase D; Manage): the admins who unlock the admin page with a PIN, by name (the list stores no date they were added),
  // from the one read the page makes for Admins. Change PIN takes a new PIN twice, hashed as Add an admin hashes it; it is never shown, kept or logged.
  // Remove asks for the admin's exact name, through the one safety pattern, and never takes the last admin. Who may do what (Admin → People) is not
  // touched here. A site owner's only (decision 2). The rules are lib/setup/setup-admins.js.
  import { tick } from 'svelte';
  import { manageGate } from '../lib/setup/destructive.js';
  import { changePin, previewRemoval, removeAnAdmin } from '../lib/setup/setupData.js';
  import { ensureOwner, loadAdmins, message, page, record } from '../lib/setup/setup-state.svelte.js';
  import DangerZone from './DangerZone.svelte';
  import DestructiveAction from './DestructiveAction.svelte';
  import SetupCard from './SetupCard.svelte';
  import SetupStatus from './SetupStatus.svelte';

  let { local, blocked }: { local: boolean; blocked: boolean } = $props();

  const gateNow = $derived(manageGate({ local, owner: page.owner }));
  const allowed = $derived(!blocked && gateNow.allowed);

  let changing = $state<{ id: string; name: string } | null>(null);
  let pin = $state('');
  let again = $state('');
  let status = $state('');
  let failed = $state(false);
  let removing = $state<{ id: string; name: string } | null>(null);
  let dangerOpen = $state(false);
  let round = $state(0);

  async function startChange(row: { id: string; name: string }) {
    changing = row;
    pin = '';
    again = '';
    status = '';
    await tick();
    document.getElementById('pin-new')?.focus();
  }

  async function saveChange(event: Event) {
    event.preventDefault();
    if (!changing || page.busy || !allowed) return;
    page.busy = true;
    failed = false;
    status = 'Changing the PIN...';
    const input = { id: changing.id, pin, again };
    pin = '';
    again = '';
    try {
      if (!(await ensureOwner(local))) { status = ''; return; }
      const done = await changePin(input);
      status = `Changed the PIN of ${done.name}. The old PIN no longer unlocks the admin page.`;
      record('Change PIN', `Changed the PIN of ${done.name}.`, 'ok');
      changing = null;
      await loadAdmins();
    } catch (cause) {
      failed = true;
      status = `Not changed: ${message(cause)}`;
    } finally {
      page.busy = false;
    }
  }

  async function startRemove(row: { id: string; name: string }) {
    removing = row;
    round += 1;
    dangerOpen = true;
    await tick();
    document.getElementById('pins-danger')?.querySelector<HTMLElement>('.fold__button')?.focus();
  }

  async function finished(outcome: { state: string }) {
    if (outcome.state === 'done') await loadAdmins();
  }
</script>

<SetupCard id="manage-admins-heading" title="PIN list" lead="The admins who unlock the admin page with a PIN: change a PIN, or remove an admin. Roles stay in Admin, People.">
  {#if gateNow.words}
    <p class="setup-status setup-status--error" data-testid="manage-refused">{gateNow.words}</p>
  {/if}
  {#if page.adminRows === null}
    <p>The admins are not read yet.</p>
  {:else if page.adminRows.length === 0}
    <p>There is no admin on this site yet: add one in Admins.</p>
  {:else}
    <table class="setup-sessions setup-clients" data-testid="pins-table">
      <caption class="sr-only">Admins who unlock the admin page with a PIN</caption>
      <thead><tr><th scope="col">Admin</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>
        {#each page.adminRows as row (row.id)}
          <tr data-admin={row.id}>
            <th scope="row" class="setup-sessions__name">{row.name}</th>
            <td class="setup-pins__actions">
              <button class="btn" type="button" onclick={() => void startChange(row)} disabled={!allowed || page.busy} aria-label="Change the PIN of {row.name}">Change PIN</button>
              <button class="btn btn--danger" type="button" onclick={() => void startRemove(row)} disabled={!allowed || page.busy} aria-label="Remove {row.name}...">Remove...</button>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}

  {#if changing}
    <form class="setup-form" onsubmit={(event) => void saveChange(event)} data-testid="pin-change">
      <h3 class="setup-sessions__heading">A new PIN for {changing.name}</h3>
      <label for="pin-new">New PIN (6 to 12 digits)</label>
      <input id="pin-new" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="new-password" maxlength="12" bind:value={pin} disabled={!allowed || page.busy} />
      <label for="pin-again">The new PIN again</label>
      <input id="pin-again" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="new-password" maxlength="12" bind:value={again} disabled={!allowed || page.busy} />
      <div class="setup-actions">
        <button class="btn btn--primary" type="submit" disabled={!allowed || page.busy}>Save the new PIN</button>
        <button class="btn" type="button" onclick={() => { changing = null; pin = ''; again = ''; }} disabled={page.busy}>Cancel</button>
      </div>
    </form>
  {/if}
  <SetupStatus kind={failed ? 'error' : status.startsWith('Changed') ? 'success' : 'info'} text={status} testid="pins-status" />

  {#if page.adminRows?.length}
    <div id="pins-danger">
      <DangerZone bind:open={dangerOpen} summary={removing ? removing.name : ''} testid="pins-danger">
        {#if !removing}
          <p>Press Remove... beside an admin to remove them.</p>
        {:else}
          {#key round}
            <DestructiveAction
              what="Remove an admin" testid="pin-remove" {allowed} auto
              label={() => `Remove ${removing!.name}`} phrase={() => removing!.name}
              preview={() => previewRemoval(removing!.id)} run={(found) => removeAnAdmin(found)}
              onFinished={(outcome) => void finished(outcome)}
            />
          {/key}
        {/if}
      </DangerZone>
    </div>
  {/if}
</SetupCard>
