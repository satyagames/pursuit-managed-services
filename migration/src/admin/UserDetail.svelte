<script lang="ts">
  // One person (Prompt 21, Phase 2; board 4): their status, their global roles (Super admin, Admin, and the extra that lets an Admin add people), the
  // access they have to clients and sessions with Give access and Remove (the confirmation says what they lose), and their history from the audit
  // list. Every change goes through lib/access/people-ops.js and grants.js, so the guards of the data layer hold here too; a refusal is shown in
  // words. The rows are the list's: after a change the screen above reads them again.
  // Prompt 56 (design pages 65 and 76 to 83): a column of cards. The head's card holds the way back, the name, the pill, Turn access off or on,
  // the email and SharePoint site access; then the email box, the roles for all clients (three switches: the third is the extra, and waits for
  // Admin), the access to clients and sessions, and the history.
  import { onMount } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { focusHeading } from '../lib/common/focus.js';
  import { can } from '../lib/access/can.js';
  import { grantRole, revokeProblem } from '../lib/access/grants.js';
  import { reachWords } from '../lib/access/people.js';
  import { historyOf, loseWords, removeRole, setExtras, setStatus } from '../lib/access/people-ops.js';
  import { errorText } from '../lib/admin/session-notice.js';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import GiveAccess from './GiveAccess.svelte';
  import SiteAccessHandoff from './SiteAccessHandoff.svelte';
  import EmailBox from './EmailBox.svelte';
  import EmailPanel from './EmailPanel.svelte';
  import { MANAGED_GROUPS, desiredGroups, groupIds } from '../lib/access/site-access.js';
  import Icon from './Icon.svelte';
  import Breadcrumb from './ui/Breadcrumb.svelte';
  import Fold from './ui/Fold.svelte';
  import RoleSwitch from './RoleSwitch.svelte';

  type Row = { key: string; name: string; email: string; status: string; assignments: any[] };
  let { access, person, users, assignments, clients, sessions, waiting = null, onBack, onChanged, startGiving = false }: {
    access: any;
    person: Row;
    users: any[];
    assignments: any[];
    clients: any[];
    sessions: any[];
    /** (Prompt 28) Whether the People page's site check found them waiting for their groups; null when it was not checked. */
    waiting?: boolean | null;
    onBack: () => void;
    /** Something changed: the screen above reads the lists again and says `words`. */
    onChanged: (words: string) => void;
    /** (Prompt 38) Opened from the list's Give access: Give access opens at once. */
    startGiving?: boolean;
  } = $props();

  let heading = $state<HTMLElement>();
  let busy = $state(false);
  let error = $state('');
  let confirm = $state<{ kind: 'remove'; assignment: any } | { kind: 'disable' } | null>(null);
  let giving = $state(false);
  $effect(() => { if (startGiving) giving = true; });
  let history = $state<{ id: string; day: string; words: string }[] | null>(null);
  let historyError = $state('');
  /** (Prompt 28) "Email them about this": the page's box, for the changes made with one press, and the confirmation's; both unticked every time. */
  let pageEmail = $state(false);
  let confirmEmail = $state(false);
  let mail = $state<any>(null);
  let settled = $state(false);
  const waitingNow = $derived(settled ? false : waiting);
  const who = $derived({ key: person.key, name: person.name, email: person.email });
  const placeOf = (row: any) => (row.scopeType === 'global' ? 'all' : [reachWords({ ...row, validUntil: null }, at).replace(/^All clients/, 'all clients')]);
  /** The message's input for a change, when its box was ticked. */
  const mailFor = (ticked: boolean, kind: string, rows: any[] = []) => (ticked && person.email
    ? { kind, person: who, roles: [...new Set(rows.map((row) => row.role))], clients: rows.some((row) => row.scopeType === 'global') ? 'all' : rows.flatMap((row) => placeOf(row)), endDate: rows.length === 1 ? rows[0].validUntil ?? '' : '' }
    : null);
  const ask = (next: typeof confirm) => { confirmEmail = false; confirm = next; };

  const at = $derived({ clients, sessions });
  const mine = $derived(assignments.filter((row) => row.userKey === person.key));
  const global = $derived(mine.filter((row) => row.scopeType === 'global' && (row.role === 'Super admin' || row.role === 'Admin')));
  const superRow = $derived(global.find((row) => row.role === 'Super admin') ?? null);
  const adminRow = $derived(global.find((row) => row.role === 'Admin') ?? null);
  const team = $derived(mine.filter((row) => !global.includes(row)));
  const own = $derived(person.key === access?.person?.key);
  const mayManage = $derived(can(access, 'users.manage', {}));
  const mayGlobal = $derived(can(access, 'roles.global', {}));
  /** (Prompt 27) Counts the changes made here, so the site access line checks again after each; and what Turn off also does to the site's groups. */
  let synced = $state(0);
  let offGroups = $state('');
  $effect(() => {
    if (confirm?.kind !== 'disable' || !mayGlobal) { offGroups = ''; return; }
    const keys = desiredGroups({ id: person.key, status: 'Active' }, assignments);
    void groupIds(dataService).then((ids: any) => { offGroups = ids?.sync && keys.length ? `This also removes them from ${keys.map((key) => ids[key]?.title ?? MANAGED_GROUPS[key]).join(' and ')}.` : ''; });
  });
  const mayGive = $derived(can(access, 'team.assign', {}));
  const today = new Date().toISOString().slice(0, 10);
  const ended = (row: any) => Boolean(row.validUntil) && String(row.validUntil).slice(0, 10) < today;
  const names = $derived(Object.fromEntries(users.map((user) => [user.id, user.fullName || user.email || user.id])));
  const mayRemove = (row: any) => revokeProblem(access, row, assignments) === null;
  /** (Prompt 33) Why a role-for-all-clients switch cannot move, in the guards' own words (lib/access/grants.js); '' when it can. */
  const switchWhy = (row: any) => (own ? 'Your own roles are read-only.'
    : !mayGlobal ? 'Only a Super admin can give or remove roles for all clients.'
    : row ? (revokeProblem(access, row, assignments) ?? '') : '');
  /** Turning a role for all clients on gives it at once; turning it off asks first, as Remove did. */
  const flip = (row: any, give: () => Promise<void>) => (row ? ask({ kind: 'remove', assignment: row }) : void give());
  /** The extra that lets an Admin add people: the third switch. It moves only while Admin is on, for a Super admin, and never on your own page. */
  const extraOn = $derived(Boolean(adminRow) && String(adminRow.extras ?? '').includes('users.manage'));
  /** What a confirmation is about, as the design's grey box says it: the role and where. */
  const whatOf = (row: any) => `${row.role} · ${reachWords({ ...row, validUntil: null }, at)}`;
  const historySummary = $derived(history === null ? (historyError ? 'could not be read' : 'reading') : history.length === 0 ? 'none yet'
    : `${history.length} ${history.length === 1 ? 'entry' : 'entries'}, latest ${history[0].day}`);

  onMount(() => {
    focusHeading(heading);
    void dataService.listAccessRecords('auditlog')
      .then((lines) => { history = historyOf(lines, person.key, { names }); })
      .catch((cause) => { historyError = errorText(cause, 'Could not read the history.'); });
  });

  /** Runs one change: busy while it goes, its refusal in words, the screen above told when it worked. */
  async function run(change: () => Promise<string | null>, mailIf: any = null) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      const words = await change();
      confirm = null;
      giving = false;
      if (words) { synced += 1; mail = mailIf; onChanged(words); }
      pageEmail = false;
    } catch (cause) {
      error = errorText(cause, 'Could not make this change.');
      confirm = null;
    } finally {
      busy = false;
    }
  }

  const makeSuperAdmin = () => run(async () => {
    const done = await grantRole(dataService, access, { userKey: person.key, role: 'Super admin', scopeType: 'global' });
    return done.already ? `${person.name} is a Super admin already.` : `${person.name} is now a Super admin.`;
  }, mailFor(pageEmail, 'given', [{ role: 'Super admin', scopeType: 'global' }]));
  const makeAdmin = () => run(async () => {
    const done = await grantRole(dataService, access, { userKey: person.key, role: 'Admin', scopeType: 'global' });
    return done.already ? `${person.name} is an Admin already.` : `${person.name} is now an Admin.`;
  }, mailFor(pageEmail, 'given', [{ role: 'Admin', scopeType: 'global' }]));
  const remove = (assignment: any) => run(async () => {
    const done = await removeRole(dataService, access, assignment, assignments);
    return done.already ? `${person.name} did not have that access any more.` : `Removed ${assignment.role} from ${person.name}.`;
  }, mailFor(confirmEmail, 'removed', [assignment]));
  const switchExtra = (assignment: any, extra: string, on: boolean) => run(async () => {
    const wanted = (String(assignment.extras ?? '').split(/[\s,]+/).filter(Boolean)).filter((entry) => entry !== extra);
    if (on) wanted.push(extra);
    await setExtras(dataService, access, assignment, wanted, assignments);
    return `Changed what ${person.name} may do.`;
  }, mailFor(pageEmail, 'changed', [assignment]));
  const turn = (status: 'Disabled' | 'Active') => run(async () => {
    await setStatus(dataService, access, person.key, status, { rows: { users, assignments } });
    return status === 'Disabled' ? `${person.name}'s access is turned off.` : `${person.name}'s access is turned on.`;
  }, status === 'Disabled' ? mailFor(confirmEmail, 'off') : mailFor(pageEmail, 'on', mine.filter((row) => !ended(row))));
</script>

<section class="person-page" aria-labelledby="user-heading" aria-busy={busy}>
  <div class="adm-card person-card">
    <div class="person-card__top">
      <Breadcrumb parts={[{ label: 'People', onclick: onBack }, { label: person.name }]} />
      <button class="btn btn--back" type="button" onclick={onBack}><Icon name="chevron-left" size={16} /> Back</button>
    </div>
    <header class="person-card__head">
      <div>
        <h2 id="user-heading" bind:this={heading} tabindex="-1">{person.name}</h2>
        <p class="muted" data-testid="person-email">{person.email}</p>
      </div>
      <div class="panel__actions">
        <span class="chip {person.status === 'Disabled' ? 'chip--idle' : 'chip--ok'}">{person.status === 'Disabled' ? 'Turned off' : 'Active'}</span>
        {#if mayManage && !own}
          {#if person.status === 'Disabled'}
            <button class="btn btn--primary" type="button" onclick={() => void turn('Active')} disabled={busy}>Turn access on</button>
          {:else}
            <button class="btn btn--danger" type="button" onclick={() => ask({ kind: 'disable' })} disabled={busy}>Turn access off</button>
          {/if}
        {/if}
      </div>
    </header>
    {#if own}<p class="muted" data-testid="own-note">This is you: you cannot change your own roles or turn off your own access.</p>{/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <SiteAccessHandoff drawn {access} person={{ id: person.key, email: person.email, status: person.status }} {assignments} changed={synced} bind:settled />
  </div>
  {#if mail}<EmailPanel {access} mail={{ ...mail, waiting: waitingNow }} onClose={() => { mail = null; }} />{/if}
  {#if !own && (mayGlobal || mayManage) && can(access, 'team.assign', {})}<div class="adm-card person-card person-card--box"><EmailBox {access} email={person.email} bind:checked={pageEmail} disabled={busy} /></div>{/if}

  <section class="adm-card person-card" aria-labelledby="global-heading">
    <div>
      <h3 id="global-heading">Roles for all clients</h3>
      <p class="muted">All-client admin roles apply across every client and session.</p>
    </div>
    <ul class="person-rows">
      <li class="person-row">
        <div class="person-row__main"><span class="person-row__title">Super admin</span><span class="muted">Everything, including access, settings and deleting results.</span></div>
        <RoleSwitch role="Super admin" on={Boolean(superRow)} {busy} disabled={Boolean(switchWhy(superRow))} reason={switchWhy(superRow)} onflip={() => flip(superRow, makeSuperAdmin)} />
      </li>
      <li class="person-row">
        <div class="person-row__main"><span class="person-row__title">Admin</span><span class="muted">Manage clients, sessions and their teams.</span></div>
        <RoleSwitch role="Admin" on={Boolean(adminRow)} {busy} disabled={Boolean(switchWhy(adminRow))} reason={switchWhy(adminRow)} onflip={() => flip(adminRow, makeAdmin)} />
      </li>
      <li class="person-row">
        <div class="person-row__main"><span class="person-row__title">Admin can add people</span><span class="muted">Available when the Admin role is on.</span></div>
        <RoleSwitch role="Admin can add people" label="Admin can add people" on={extraOn} {busy} disabled={!adminRow || !mayGlobal || own}
          onflip={(next) => { if (adminRow) void switchExtra(adminRow, 'users.manage', next); }} />
      </li>
    </ul>
  </section>

  <section class="adm-card person-card" aria-labelledby="access-heading">
    <div class="detail__line">
      <h3 id="access-heading">Access to clients and sessions</h3>
      {#if mayGive && !own}<button class="btn btn--primary" type="button" onclick={() => { giving = true; }} disabled={busy}>Give access</button>{/if}
    </div>
    {#if team.length === 0}
      <p class="muted" data-testid="no-access-rows">{person.name} has no access to any client or session yet.</p>
    {:else}
      <ul class="person-rows">
        {#each team as row (row.id)}
          <li class="person-row" data-testid="access-row">
            <div class="person-row__main">
              <span class="person-row__title">{row.role}</span>
              <span class="muted">{reachWords(row, at)}{ended(row) ? ' (ended)' : ''}</span>
              {#if row.role === 'Designer'}
                <label class="detail__check">
                  <input type="checkbox" checked={String(row.extras ?? '').includes('content.edit')} disabled={busy || own || !mayRemove(row)}
                    onchange={(event) => void switchExtra(row, 'content.edit', event.currentTarget.checked)} />
                  May also edit activities
                </label>
              {/if}
            </div>
            {#if !own && mayRemove(row)}
              <button class="btn btn--danger" type="button" aria-label="Remove {row.role} for {reachWords(row, at)} from {person.name}" disabled={busy} onclick={() => ask({ kind: 'remove', assignment: row })}><Icon name="minus-circle" size={16} /> Remove</button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <Fold title="History of changes" icon="clock" summary={historySummary} testid="person-history">
    {#if historyError}<p class="error" role="alert">{historyError}</p>
    {:else if history === null}<p class="muted" role="status">Reading the history...</p>
    {:else if history.length === 0}<p class="muted">Nothing recorded yet.</p>
    {:else}
      <ul class="rows rows--flat" data-testid="history">
        {#each history as entry (entry.id)}<li class="row"><span class="muted small detail__day">{entry.day}</span><span>{entry.words}</span></li>{/each}
      </ul>
    {/if}
  </Fold>
</section>

{#if confirm?.kind === 'disable'}
  <ConfirmDialog title="Turn off access for {person.name}?" lead={`${person.name} will not be able to use the admin page.`} confirmLabel="Turn access off" tone="danger" {busy}
    onConfirm={() => void turn('Disabled')} onCancel={() => { confirm = null; }}>
    {#if offGroups}<p class="confirm-note" data-testid="confirm-sync">{offGroups}</p>{/if}
    <p class="confirm-line">Their roles are kept. Turning access back on restores them. Nothing is deleted.</p>
    <EmailBox {access} email={person.email} bind:checked={confirmEmail} disabled={busy} />
  </ConfirmDialog>
{:else if confirm?.kind === 'remove'}
  <ConfirmDialog title="Remove {confirm.assignment.role} access?" lead={loseWords(confirm.assignment, person.name, at)} confirmLabel="Remove access" tone="danger" {busy}
    onConfirm={() => { if (confirm?.kind === 'remove') void remove(confirm.assignment); }} onCancel={() => { confirm = null; }}>
    <p class="confirm-what" data-testid="confirm-what">{whatOf(confirm.assignment)}</p>
    <p class="confirm-line">Their other roles won't change. You can give this role again later.</p>
    <EmailBox {access} email={person.email} bind:checked={confirmEmail} disabled={busy} />
  </ConfirmDialog>
{/if}
{#if giving}
  <GiveAccess {access} person={{ key: person.key, name: person.name, email: person.email }} {clients} {sessions} onCancel={() => { giving = false; }} onDone={(words, given) => { giving = false; synced += 1; mail = given; onChanged(words); }} />
{/if}

<style>
  .person-page {
    display: grid;
    gap: var(--adm-s4);
  }

  .person-page > :global(*) {
    min-width: 0;
    margin-block: 0;
  }

  .person-page > :global(.fold) {
    margin: 0;
  }

  .person-card {
    display: grid;
    gap: var(--adm-s3);
  }

  .person-card--box {
    padding-block: var(--adm-s3);
  }

  .person-card :is(h2, h3, p) {
    margin: 0;
  }

  .person-card__top,
  .person-card__head,
  .detail__line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s3);
  }

  .person-card__top :global(.crumbs__list) {
    margin: 0;
  }

  .person-card__head h2 {
    font-size: var(--adm-fs-heading);
  }

  .person-card h3 {
    font-size: var(--adm-fs-h2);
  }

  .person-rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .person-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s4);
    padding-block: var(--adm-s3);
    border-top: 1px solid var(--adm-line-soft);
  }

  .person-row:last-child {
    padding-bottom: 0;
  }

  .person-row__main {
    display: grid;
    gap: var(--adm-s1);
    min-width: 0;
  }

  .person-row__title {
    color: var(--adm-ink);
    font-size: var(--adm-fs-row);
    font-weight: var(--fw-semibold);
  }

  .detail__check {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
    min-height: 24px;
  }

  .detail__check input {
    width: 1.125rem;
    height: 1.125rem;
    accent-color: var(--adm-primary);
  }

  .detail__day {
    min-width: 7rem;
  }

  .btn--back,
  .person-row .btn {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: var(--adm-s1);
  }

  /* The confirmations' boxes (design pages 77 and 78): what else happens on the amber wash, what is removed on the inset grey. */
  .confirm-note,
  .confirm-what {
    margin: 0;
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius-sm);
  }

  .confirm-note {
    background: var(--adm-warn-wash);
    color: var(--adm-warn-ink);
  }

  .confirm-what {
    background: var(--adm-surface-2);
    color: var(--adm-ink);
    font-weight: var(--fw-semibold);
  }

  .confirm-line {
    margin: 0;
  }
</style>
