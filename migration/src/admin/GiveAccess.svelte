<script lang="ts">
  // Give access (Prompt 21, Phase 2; board 4): an existing person gets a role on one client or one session, with an optional end date. It is not
  // "Add user": the person is already in the list. A Super admin may also give Leadership for all clients in a period (decision F). The rules are
  // lib/access/grants.js's (grantProblem says what is wrong in words, before anything is sent; grantRole writes the row and its audit line).
  // Prompt 56 (design pages 73 and 74): the shared dialog (admin/ui/Modal.svelte); the role and where it applies are segments of real radios.
  // All clients is always drawn, and can be chosen only when a Super admin gives Leadership (the rule is unchanged); its two days are then
  // Start date and End date. Anywhere else the one date is End date (optional): the last day the access can be used. (Prompt 68) It starts at
  // today, the browser's day: an end date in the past would end the access at once (grants.js refuses it too); a period's own days may be past.
  import Select from './ui/Select.svelte';
  import DatePicker from './ui/DatePicker.svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { can, changedRoles } from '../lib/access/can.js';
  import { ROLE_SUMMARY } from '../lib/access/access-matrix.js';
  import { grantProblem, grantRole } from '../lib/access/grants.js';
  import { reachWords, sessionsOfClient } from '../lib/access/people.js';
  import { siteAccessNote } from '../lib/access/access-words.js';
  import { errorText } from '../lib/admin/session-notice.js';
  import { localDate } from '../lib/admin/admin-today.js';
  import EmailBox from './EmailBox.svelte';
  import Modal from './ui/Modal.svelte';

  type Client = { id: string; name?: string };
  type Session = { id: string; clientId?: string; date?: string; title?: string; startTime?: string };
  let { access, person, clients, sessions, onDone, onCancel }: {
    access: any;
    person: { key: string; name: string; email?: string };
    clients: Client[];
    sessions: Session[];
    /** `mail` (Prompt 28): what the message says, when "Email them about this" was ticked; otherwise null. */
    onDone: (words: string, mail: any) => void;
    onCancel: () => void;
  } = $props();

  const ROLE_CHOICES = ['Producer', 'Designer', 'Leadership'];
  const PLACE_CHOICES = [{ id: 'client', label: 'Client' }, { id: 'session', label: 'One session' }, { id: 'period', label: 'All clients' }] as const;
  let role = $state('Producer');
  let place = $state<'client' | 'session' | 'period'>('client');
  let clientId = $state('');
  let sessionId = $state('');
  let periodFrom = $state('');
  let periodTo = $state('');
  let validUntil = $state('');
  let editsActivities = $state(false);
  let submitted = $state(false);
  let busy = $state(false);
  let error = $state('');
  /** (Prompt 28) Unticked every time this opens; nothing remembers it. */
  let emailed = $state(false);

  const mayPeriod = $derived(can(access, 'roles.global', {}));
  const periodOffered = $derived(role === 'Leadership' && mayPeriod);
  const clientChoices = $derived([...clients].sort((a, b) => String(a.name ?? a.id).localeCompare(String(b.name ?? b.id))));
  const sessionChoices = $derived(sessionsOfClient(sessions, clientId));
  const wanted = $derived({
    userKey: person.key, role, scopeType: place, clientId: place === 'client' ? clientId : undefined, sessionId: place === 'session' ? sessionId : undefined,
    periodFrom: place === 'period' ? periodFrom : undefined, periodTo: place === 'period' ? periodTo : undefined,
    validUntil: validUntil || undefined, extras: role === 'Designer' && editsActivities ? 'content.edit' : '',
  });
  const problem = $derived(grantProblem(access, wanted));
  const siteNote = $derived(siteAccessNote(role, { person, me: access?.person }));

  $effect(() => { if (place === 'period' && !periodOffered) place = 'client'; });
  $effect(() => { if (role !== 'Designer') editsActivities = false; });

  async function give(event: SubmitEvent) {
    event.preventDefault();
    submitted = true;
    if (problem || busy) return;
    busy = true;
    error = '';
    try {
      const done = await grantRole(dataService, access, wanted);
      if (done.already) { error = `${person.name} already has this access.`; busy = false; return; }
      const place = reachWords({ ...wanted, validUntil: null }, { clients, sessions }).replace(/^All clients/, 'all clients');
      const mail = emailed && person.email ? { kind: 'given', person, roles: [role], clients: [place], endDate: validUntil } : null;
      onDone(`${person.name} now has ${role} access.${siteNote ? ` ${siteNote}` : ''}`, mail);
    } catch (cause) {
      error = errorText(cause, 'Could not give this access.');
      busy = false;
    }
  }
</script>

<Modal title="Give access" lead={`Assign one role to ${person.name}.`} {busy} testid="give-access" onClose={onCancel}>
  <form id="give-form" class="give" onsubmit={give} novalidate>
    <fieldset class="give__set" role="radiogroup" aria-labelledby="give-role-label" aria-describedby="give-role-does">
      <legend id="give-role-label" class="field__label">Role</legend>
      <div class="seg">
        {#each ROLE_CHOICES as choice, index (choice)}
          <!-- svelte-ignore a11y_autofocus -->
          <label class="seg__option"><input type="radio" name="give-role" value={choice} bind:group={role} disabled={busy} data-autofocus={index === 0 ? '' : undefined} />{choice}</label>
        {/each}
      </div>
      <span id="give-role-does" class="muted small" data-testid="role-does">{ROLE_SUMMARY[role as keyof typeof ROLE_SUMMARY] ?? ''}{changedRoles().includes(role) ? ' (changed on this site)' : ''}</span>
    </fieldset>
    <fieldset class="give__set" role="radiogroup" aria-labelledby="give-place-label" aria-describedby="give-place-note">
      <legend id="give-place-label" class="field__label">Applies to</legend>
      <div class="seg">
        {#each PLACE_CHOICES as choice (choice.id)}
          <label class="seg__option"><input type="radio" name="give-place" value={choice.id} bind:group={place} disabled={busy || (choice.id === 'period' && !periodOffered)} />{choice.label}</label>
        {/each}
      </div>
      <span id="give-place-note" class="muted small">All clients is available only to Super admins giving Leadership access.</span>
    </fieldset>
    {#if place !== 'period'}
      <label class="field"><span class="field__label">Client</span>
        <Select size={40} bind:value={clientId} options={[{ value: '', label: 'Choose a client', hint: true }, ...clientChoices.map((client) => ({ value: client.id, label: client.name ?? client.id }))]} onchange={() => { sessionId = ''; }} disabled={busy} />
      </label>
    {/if}
    {#if place === 'session'}
      <label class="field"><span class="field__label">Session</span>
        <Select size={40} bind:value={sessionId} options={[{ value: '', label: clientId ? 'Choose a session' : 'Select a client first', hint: true }, ...sessionChoices.map((session: { id: string; label: string }) => ({ value: session.id, label: session.label }))]} disabled={busy || !clientId} />
      </label>
    {/if}
    {#if place === 'period'}
      <div class="give__pair">
        <label class="field"><span class="field__label">Start date</span><DatePicker size={40} bind:value={periodFrom} max={periodTo} clearable disabled={busy} /></label>
        <label class="field"><span class="field__label">End date</span><DatePicker size={40} bind:value={periodTo} min={periodFrom} clearable disabled={busy} /></label>
      </div>
    {/if}
    {#if role === 'Designer'}
      <label class="give__check"><input type="checkbox" bind:checked={editsActivities} disabled={busy} /> May also edit activities (a Designer edits the brand)</label>
    {/if}
    <label class="field"><span class="field__label">{place === 'period' ? 'Access ends on (optional)' : 'End date (optional)'}</span>
      <DatePicker size={40} bind:value={validUntil} min={localDate()} clearable disabled={busy} describedby="give-ends" />
      <span id="give-ends" class="muted small">The last day they can use it. Leave empty for no end date.</span>
    </label>
    {#if submitted && problem}<p class="error" role="alert">{problem}</p>{/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if siteNote}<p class="muted small" data-testid="site-access-note">{siteNote}</p>{/if}
    <EmailBox {access} email={person.email ?? ''} bind:checked={emailed} disabled={busy} />
  </form>
  {#snippet actions()}
    <button class="btn" type="button" onclick={onCancel} disabled={busy}>Cancel</button>
    <button class="btn btn--primary" type="submit" form="give-form" disabled={busy}>{busy ? 'Giving...' : 'Give access'}</button>
  {/snippet}
</Modal>

<style>
  .give {
    display: grid;
    gap: var(--adm-s4);
  }

  .give p {
    margin: 0;
  }

  .give__set {
    display: grid;
    gap: var(--adm-s2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  .give__set legend {
    padding: 0;
    margin-bottom: var(--adm-s2);
  }

  /* A segmented control (design page 73), as Today's: equal segments inside one edge, each a real radio under its label; the chosen one is
     the green wash with a green edge. */
  .seg {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: var(--adm-s1);
    padding: var(--adm-s1);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface-2);
  }

  .seg__option {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 32px;
    padding: 0 var(--adm-s2);
    border: 1px solid transparent;
    border-radius: var(--adm-radius-bar);
    color: var(--adm-ink);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
    text-align: center;
    cursor: pointer;
  }

  .seg__option input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }

  .seg__option:has(input:checked) {
    border-color: var(--adm-primary);
    background: var(--adm-primary-wash);
    color: var(--adm-primary-hover);
  }

  .seg__option:has(input:disabled) {
    color: var(--adm-disabled-text);
    cursor: not-allowed;
  }

  .seg__option:has(input:focus-visible) {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .give__pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--adm-s3);
  }

  .give__check {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
    min-height: 24px;
  }
</style>
