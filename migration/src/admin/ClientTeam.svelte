<script lang="ts">
  // The Client team part of a client's page (Prompt 21, Phase 3; board 6): who has a Producer's, a Designer's or Leadership's role on the client or
  // on some of its sessions, Add (a role, a person registered in People, the whole client or selected sessions, a Designer's "may also edit
  // activities") and Remove, with a confirmation that says what they lose. Rules in lib/access/team.js (addToTeam, through grants.js grantRole) and
  // people-ops.js (removeRole, loseWords); each change writes its audit line. Only a person who may pick the team (team.assign: an Admin, a Super
  // admin) sees Add and Remove; the data layer's guard asks again.
  // Prompt 52, Phase 4 (design pages 17 and 19): Team access, the design's card of rows (team member, role chip, scope, Edit access and Remove),
  // and Add team member and Edit access as its drawer (admin/ui/Drawer.svelte). Edit access is new: team.js changeTeamAccess gives the new role or
  // place before it removes the old.
  import { tick } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { focusHeading } from '../lib/common/focus.js';
  import { can } from '../lib/access/can.js';
  import { reachWords, sessionLabel } from '../lib/access/people.js';
  import { loseWords, removeRole } from '../lib/access/people-ops.js';
  import { ROLE_NOTES, TEAM_ROLES, accessForm, addToTeam, changeTeamAccess, teamCandidates, teamProblems, teamRows } from '../lib/access/team.js';
  import { errorText } from '../lib/admin/session-notice.js';
  import SiteAccessHandoff from './SiteAccessHandoff.svelte';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import Drawer from './ui/Drawer.svelte';
  import Icon from './Icon.svelte';
  import EmailBox from './EmailBox.svelte';
  import EmailPanel from './EmailPanel.svelte';

  let { open = $bindable(false), client, access = null, sessions, users, assignments, preset = null, onChanged, onToast }: {
    client: { id: string; name: string };
    access?: any;
    /** The client's sessions. */
    sessions: any[];
    users: any[];
    assignments: any[];
    /** A session just planned with its own team: the form opens on it. */
    preset?: string | null;
    onChanged: (words: string) => void;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
    /** (Prompt 33) Whether Add team member is open: the client's breadcrumb names it. */
    open?: boolean;
  } = $props();

  const mayAssign = $derived(Boolean(access) && can(access, 'team.assign', { clientId: client.id }));
  const team = $derived(teamRows(assignments, users, { clientId: client.id, sessions }));
  const choices = $derived([...sessions].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')) || String(a.startTime ?? '').localeCompare(String(b.startTime ?? ''))));

  let role = $state('Producer');
  let search = $state('');
  let userKey = $state('');
  let scope = $state<'client' | 'sessions'>('client');
  let sessionIds = $state<string[]>([]);
  let editActivities = $state(false);
  let submitted = $state(false);
  let busy = $state(false);
  let formError = $state('');
  let confirm = $state<any>(null);
  /** (Prompt 52, Phase 4) The row Edit access is open on, or null for Add team member. */
  let editingRow = $state<any>(null);
  let lastPreset: string | null = null;
  /** The person just added or taken off the team, for their site access (Prompt 27): checked again after each change. */
  let lastAdded = $state('');
  let teamChanges = $state(0);
  const added = $derived(users.find((user) => user.id === lastAdded) ?? null);
  let heading = $state<HTMLElement>();
  /** (Prompt 28) "Email them about this", unticked each time the form or a confirmation opens; the message once a ticked change has saved. */
  let emailed = $state(false);
  let mail = $state<any>(null);
  const personOf = (key: string) => {
    const user = users.find((each) => each.id === key);
    return { key, name: user?.fullName ?? '', email: user?.email || (key.includes('@') ? key : '') };
  };
  const chosenEmail = $derived(personOf(userKey).email);

  const candidates = $derived(teamCandidates(users, search));
  const problems = $derived(teamProblems({ userKey: editingRow ? editingRow.userKey : userKey, role, scope, sessionIds, editActivities }));
  /** The role chip's tone: the design's Designer blue and Leadership violet; a Producer on the green. */
  const TONE: Record<string, string> = { Designer: 'role-1', Leadership: 'role-2', Producer: 'role-0' };

  function openForm(sessionId: string | null = null) {
    editingRow = null;
    open = true;
    role = 'Producer';
    search = '';
    userKey = '';
    scope = sessionId ? 'sessions' : 'client';
    sessionIds = sessionId ? [sessionId] : [];
    editActivities = false;
    submitted = false;
    formError = '';
    emailed = false;
  }

  // A session planned with a team of its own opens the form on it, once.
  $effect(() => {
    if (preset && preset !== lastPreset && mayAssign) { lastPreset = preset; openForm(preset); void tick().then(() => focusHeading(heading)); }
  });

  const toggle = (id: string, on: boolean) => { sessionIds = on ? [...new Set([...sessionIds, id])] : sessionIds.filter((each) => each !== id); };

  function openEdit(row: any) {
    editingRow = row;
    ({ role, scope, sessionIds, editActivities } = accessForm(row.assignment));
    userKey = row.userKey;
    search = '';
    submitted = false;
    formError = '';
    emailed = false;
    open = true;
  }

  function close() {
    if (busy) return;
    open = false;
    editingRow = null;
  }

  async function saveEdit() {
    const row = editingRow;
    busy = true;
    formError = '';
    try {
      const done = await changeTeamAccess(dataService, access, { assignment: row.assignment, clientId: client.id, role, scope, sessionIds, editActivities }, assignments);
      open = false;
      editingRow = null;
      lastAdded = row.userKey;
      teamChanges += 1;
      onChanged(done.added || done.removed ? `${row.name}'s access is changed` : `${row.name}'s access is saved`);
    } catch (cause) {
      formError = errorText(cause, 'Could not change this access.');
    } finally {
      busy = false;
    }
  }

  async function add(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    submitted = true;
    if (editingRow) {
      const first = Object.values(problems)[0];
      if (first) { formError = first; return; }
      await saveEdit();
      return;
    }
    const first = Object.values(problems)[0];
    if (first) { formError = first; return; }
    busy = true;
    formError = '';
    try {
      const done = await addToTeam(dataService, access, { clientId: client.id, userKey, role, scope, sessionIds, editActivities });
      open = false;
      lastAdded = userKey;
      teamChanges += 1;
      const name = users.find((user) => user.id === userKey)?.fullName || userKey;
      const places = scope === 'client' ? [client.name] : choices.filter((session) => sessionIds.includes(session.id)).map((session) => `${client.name}, ${sessionLabel(session)}`);
      mail = emailed && done.added && chosenEmail ? { kind: 'team-added', person: personOf(userKey), roles: [role], clients: places } : null;
      onChanged(done.added ? `${name} is on the team as ${role}` : `${name} already had that role`);
    } catch (cause) {
      formError = errorText(cause, 'Could not add this person.');
    } finally {
      busy = false;
    }
  }

  async function remove() {
    if (!confirm || busy) return;
    busy = true;
    try {
      const done = await removeRole(dataService, access, confirm.assignment, assignments);
      lastAdded = confirm.assignment.userKey;
      teamChanges += 1;
      const words = done.removed ? `${confirm.name} removed from the team` : `${confirm.name} was already off the team`;
      const gone = confirm.assignment;
      mail = emailed && done.removed && personOf(gone.userKey).email ? { kind: 'removed', person: personOf(gone.userKey), roles: [gone.role], clients: [reachWords({ ...gone, validUntil: null }, { clients: [client], sessions })] } : null;
      confirm = null;
      onChanged(words);
    } catch (cause) {
      onToast(errorText(cause, 'Could not remove this role.'), 'error');
    } finally {
      busy = false;
    }
  }
</script>

<section class="part" aria-labelledby="team-heading">
  <div class="part__head">
    <div class="part__words">
      <h3 id="team-heading" bind:this={heading} tabindex="-1">Team access</h3>
      <p class="part__intro">Assign access for the whole client or specific sessions.</p>
    </div>
    {#if mayAssign}<button class="btn btn--primary btn--with-icon" type="button" onclick={() => openForm()} disabled={busy || open}><Icon name="plus" /> Add team member</button>{/if}
  </div>
  {#if !mayAssign}<p class="muted small part__note">A Producer runs the sessions, a Designer edits the brand, Leadership sees the results. An Admin chooses the team.</p>{/if}
  {#if (added && access) || (mail && access)}
    <div class="part__note">
      {#if added && access}<SiteAccessHandoff {access} person={added} {assignments} changed={teamChanges} />{/if}
      {#if mail && access}<EmailPanel {access} {mail} onClose={() => { mail = null; }} />{/if}
    </div>
  {/if}

  {#if team.length === 0}
    <p class="muted part__note">Nobody is on this client's team yet. Until someone is, only Super admins and Admins see this client.</p>
  {:else}
    <!-- (Prompt 52: on a phone the team's rows scroll sideways, so the keyboard can reach the box and scroll it; axe's
         scrollable-region-focusable. A named region, focusable as PageHead's heading is.) -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="team__scroll" role="region" aria-label="Team of {client.name}" tabindex="0">
      <table class="team" data-testid="client-team">
        <caption class="sr-only">Team of {client.name}</caption>
        <thead><tr><th scope="col">Team member</th><th scope="col">Role</th><th scope="col">Scope</th>{#if mayAssign}<th scope="col">Actions</th>{/if}</tr></thead>
        <tbody>
          {#each team as row (row.id)}
            <tr>
              <td>{row.name}</td>
              <td><span class="chip team__role" data-tone={TONE[row.role]}>{row.role}</span>{#if row.extras}<span class="muted small team__extras">{row.extras}</span>{/if}</td>
              <td>{row.reach}</td>
              {#if mayAssign}
                <td class="team__actions">
                  <button class="btn" type="button" aria-label="Edit access: {row.role} for {client.name}{row.reach === 'Whole client' ? '' : `, ${row.reach}`}, {row.name}" disabled={busy} onclick={() => openEdit(row)}>Edit access</button>
                  <button class="btn team__remove" type="button" aria-label="Remove {row.role} for {client.name}{row.reach === 'Whole client' ? '' : `, ${row.reach}`} from {row.name}" disabled={busy} onclick={() => { emailed = false; confirm = row; }}>Remove</button>
                </td>
              {/if}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

{#if open}
  <Drawer eyebrow="{client.name} / Sessions &amp; team" title={editingRow ? 'Edit access' : 'Add team member'} {busy} testid="team-drawer" onClose={close}
    lead={editingRow ? `Change ${editingRow.name}'s role, and where it applies.` : 'Choose a person, their portal role, and where it applies.'}>
    <form id="team-form" class="editor-form drawer-form team-form" onsubmit={add} novalidate aria-labelledby="team-form-heading">
      <h3 id="team-form-heading" class="sr-only">{editingRow ? `Edit access for ${editingRow.name}` : `Add a team member to ${client.name}`}</h3>
      {#if editingRow}
        <div class="field"><span class="field__label">Team member</span><span class="team__value">{editingRow.name}</span></div>
      {:else}
        <div class="field"><label class="field__label" for="team-search">Team member <span class="field__star" aria-hidden="true">*</span><span class="sr-only">(required)</span></label>
          <input id="team-search" class="input" type="search" bind:value={search} disabled={busy} autocomplete="off" placeholder="Search people by name" aria-describedby="team-search-help" />
          <span id="team-search-help" class="muted small">Only people added under People can be chosen. {candidates.length} match{candidates.length === 1 ? '' : 'es'}.</span>
          <select id="team-person" class="select select--block" aria-label="Person" aria-required="true" bind:value={userKey} disabled={busy} aria-invalid={submitted && Boolean(problems.userKey)} aria-describedby={submitted && problems.userKey ? 'team-person-problem' : undefined}>
            <option value="">Choose a person</option>
            {#each candidates as user (user.id)}<option value={user.id}>{user.fullName || user.email || user.id} ({user.email || user.id})</option>{/each}
          </select>
          {#if submitted && problems.userKey}<span id="team-person-problem" class="error small">{problems.userKey}</span>{/if}
        </div>
      {/if}
      <div class="field"><label class="field__label" for="team-role">Role <span class="field__star" aria-hidden="true">*</span><span class="sr-only">(required)</span></label>
        <select id="team-role" class="select select--block" aria-required="true" bind:value={role} disabled={busy} onchange={() => { if (role !== 'Designer') editActivities = false; }} aria-describedby="team-roles">
          {#each TEAM_ROLES as each (each)}<option value={each}>{each}</option>{/each}
        </select>
      </div>
      <ul class="team__notes" id="team-roles">
        {#each TEAM_ROLES as each (each)}<li>{each} · {ROLE_NOTES[each]}</li>{/each}
        <li>Admin · Manage client setup (given under People)</li>
      </ul>
      {#if role === 'Designer'}
        <label class="check"><input type="checkbox" bind:checked={editActivities} disabled={busy} /> May also edit activities</label>
      {/if}
      <div class="field"><label class="field__label" for="team-scope">Access scope <span class="field__star" aria-hidden="true">*</span><span class="sr-only">(required)</span></label>
        <select id="team-scope" class="select select--block" bind:value={scope} disabled={busy} aria-describedby="team-scope-help">
          <option value="client">Whole client</option>
          <option value="sessions" disabled={sessions.length === 0}>Selected sessions</option>
        </select>
        <span id="team-scope-help" class="muted small">Choose specific sessions to limit where this role applies.</span>
      </div>
      {#if scope === 'sessions'}
        <div class="team-sessions" role="group" aria-label="Sessions" aria-describedby={submitted && problems.sessionIds ? 'team-sessions-problem' : undefined}>
          {#each choices as session (session.id)}
            <label class="check"><input type="checkbox" checked={sessionIds.includes(session.id)} onchange={(event) => toggle(session.id, (event.currentTarget as HTMLInputElement).checked)} disabled={busy} /> {sessionLabel(session)}</label>
          {/each}
        </div>
        {#if submitted && problems.sessionIds}<span id="team-sessions-problem" class="error small">{problems.sessionIds}</span>{/if}
      {/if}
      {#if !editingRow}<EmailBox {access} email={chosenEmail} bind:checked={emailed} disabled={busy} />{/if}
      {#if formError}<p class="error" role="alert">{formError}</p>{/if}
    </form>
    {#snippet footer()}
      <button class="btn" type="button" onclick={close} disabled={busy}>Cancel</button>
      <button class="btn btn--primary" type="submit" form="team-form" disabled={busy}>{busy ? 'Saving...' : editingRow ? 'Save access' : 'Add team member'}</button>
    {/snippet}
  </Drawer>
{/if}

{#if confirm}
  <ConfirmDialog title="Remove {confirm.name} from the team?" lead={loseWords(confirm.assignment, confirm.name, { clients: [client], sessions })} confirmLabel="Remove" tone="danger" {busy}
    onCancel={() => { confirm = null; }} onConfirm={() => void remove()}>
    <EmailBox {access} email={personOf(confirm.assignment.userKey).email} bind:checked={emailed} disabled={busy} />
  </ConfirmDialog>
{/if}

<style>
  /* (Prompt 52, Phase 4; design page 17) The card as Sessions': its head, then the rows to the card's edges. */
  .part {
    display: grid;
    padding: 0;
    overflow: hidden;
  }

  .part__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--adm-s3);
    padding: var(--adm-s5) var(--adm-s5) var(--adm-s4);
  }

  .part__words {
    display: grid;
    gap: 0.25rem;
  }

  .part__words h3 {
    margin: 0;
    font-size: var(--adm-fs-h2);
    font-weight: var(--fw-semibold);
  }

  .part__intro {
    margin: 0;
    color: var(--adm-text-2);
  }

  .part__note {
    margin: 0;
    padding: 0 var(--adm-s5) var(--adm-s4);
  }

  .btn--with-icon {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  .team__scroll {
  /* (Its own containing block, so a hidden header word stays inside the scrolled box and never widens the page.) */
  position: relative;
  overflow-x: auto;
  }

  .team {
    width: 100%;
    border-collapse: collapse;
  }

  .team th,
  .team td {
    padding: var(--adm-s3) var(--adm-s5);
    border-top: 1px solid var(--adm-line);
    text-align: left;
    vertical-align: middle;
  }

  .team th {
    background: var(--adm-surface-2);
    color: var(--adm-text-2);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-semibold);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .team td {
    height: 3.75rem;
  }

  .team__role[data-tone='role-1'] {
    background: var(--adm-role-1-bg);
    color: var(--adm-role-1-ink);
  }

  .team__role[data-tone='role-2'] {
    background: var(--adm-role-2-bg);
    color: var(--adm-role-2-ink);
  }

  .team__role[data-tone='role-0'] {
    background: var(--adm-primary-wash);
    color: var(--adm-primary);
  }

  .team__extras {
    display: block;
    margin-top: 0.15rem;
  }

  .team__actions {
    width: 1%;
    white-space: nowrap;
  }

  .team__actions .btn + .btn {
    margin-inline-start: var(--adm-s2);
  }

  .team__remove {
    border-color: var(--adm-danger);
    color: var(--adm-danger);
  }

  /* The drawer's form. */
  .team-form {
    display: grid;
    gap: var(--adm-s4);
  }

  .team-form p {
    margin: 0;
  }

  .team__value {
    display: flex;
    align-items: center;
    min-height: 2.75rem;
    padding: 0 0.8rem;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface-2);
  }

  .team__notes {
    display: grid;
    gap: 0.35rem;
    margin: 0;
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface-2);
    color: var(--adm-text-2);
    font-size: var(--adm-fs-small);
    list-style: none;
  }

  .team-sessions {
    display: grid;
    gap: 0.25rem;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 2.25rem;
  }

  .check input {
    width: 1.1rem;
    height: 1.1rem;
  }

  .error {
    color: var(--adm-bad-ink);
  }

  .field__star {
    color: var(--adm-danger);
  }
</style>
