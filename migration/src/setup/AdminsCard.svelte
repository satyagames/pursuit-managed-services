<script lang="ts">
  // Setup's Admins card (moved out of SetupApp.svelte by Prompt 50, its words and ids as they were): the PIN admins' names and Add an admin, then
  // People and access and, on SharePoint, the site groups and permissions. The PIN is never kept beyond the form, sent, logged or shown.
  import SetupCard from './SetupCard.svelte';
  import { addAnAdmin } from '../lib/setup/setupData.js';
  import { loadAdmins, message, page, record } from '../lib/setup/setup-state.svelte.js';
  import AccessPanel from './AccessPanel.svelte';
  import PermissionsPanel from './PermissionsPanel.svelte';
  import SetupStatus from './SetupStatus.svelte';

  let { local, blocked, folder }: { local: boolean; blocked: boolean; folder: string } = $props();

  let adminName = $state('');
  let adminPin = $state('');
  let adminAgain = $state('');

  async function addTheAdmin(event: Event) {
    event.preventDefault();
    if (page.busy || blocked) return;
    page.busy = true;
    page.adminStatus = 'Adding...';
    const input = { name: adminName, pin: adminPin, again: adminAgain };
    adminPin = '';
    adminAgain = '';
    try {
      const added = await addAnAdmin(input);
      adminName = '';
      page.adminStatus = `Added ${added.name}. They can unlock the admin page with their PIN.`;
      record('Add an admin', `Added ${added.name}.`, 'ok');
      await loadAdmins();
    } catch (cause) {
      page.adminStatus = `Not added: ${message(cause)}`;
      record('Add an admin', page.adminStatus, 'failed');
    } finally {
      page.busy = false;
    }
  }
</script>

<SetupCard id="admins-heading" title="Admins">
  <p class="setup-lead">
    The people who may unlock the admin page: a name and a PIN each (6 to 12 digits). The PIN is stored only as the hash the admin page compares, and is
    never shown here; the list shows names only. Admins are added here: a seed file's admins are left out.
  </p>
  {#if page.admins}
    <p data-testid="admin-names">{page.admins.length ? `Admins on this site: ${page.admins.join(', ')}.` : 'There is no admin on this site yet.'}</p>
  {/if}
  <form class="setup-form" onsubmit={(event) => void addTheAdmin(event)}>
    <label for="admin-name">Name</label>
    <input id="admin-name" type="text" autocomplete="off" maxlength="255" bind:value={adminName} disabled={page.busy || blocked} />
    <label for="admin-pin">PIN (6 to 12 digits)</label>
    <input id="admin-pin" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="new-password" maxlength="12" bind:value={adminPin} disabled={page.busy || blocked} />
    <label for="admin-again">The same PIN again</label>
    <input id="admin-again" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="new-password" maxlength="12" bind:value={adminAgain} disabled={page.busy || blocked} />
    <button class="btn btn--primary" type="submit" disabled={page.busy || blocked}>Add an admin</button>
  </form>
  {#if page.adminStatus}<SetupStatus text={page.adminStatus} kind={page.adminStatus.startsWith('Added') ? 'success' : page.adminStatus === 'Adding...' ? 'info' : 'error'} testid="admin-status" />{/if}
  <!-- (Prompt 21) Who may do what: on SharePoint, once the lists are this version. -->
  <AccessPanel active={!local && !blocked && page.version.state === 'ok'} />
  {#if !local}<PermissionsPanel {blocked} {folder} />{/if}
</SetupCard>
