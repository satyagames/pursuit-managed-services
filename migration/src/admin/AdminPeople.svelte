<script lang="ts">
  // Users (Prompt 21, Phase 2; boards 3 and 4): the people who may use the admin page, and what each may do. Shown to a Super admin, to an Admin
  // (who may look, and give team roles) and to nobody else (the menu comes from the role matrix: AdminApp.svelte). It reads the four lists once, as an index (people, their
  // assignments, the names of clients and sessions: lib/admin/list-index.js), filters them here (lib/access/people.js: role chips, search, Client and Session, Status, pages of 5) and
  // opens one person (UserDetail.svelte) or Add user (UserAdd.svelte). A change reads the lists again. A Super admin also opens History of changes
  // (AuditReview.svelte, Prompt 21, Phase 7: the audit list, read only; a dialog over this page since Prompt 56). Prompt 32: on a laptop the person opens beside the list, in place; below
  // 1,100 px they replace it, as before. From 1,600 px a Super admin who has checked site access sees who is waiting in a third column.
  // Prompt 56 (design pages 64 to 66): the head with its eyebrow, the filters in a card over both columns, the list a card of drawn rows with its
  // heads (cards of three lines beside an open person, "Opened" on theirs), the numbered pager, and each state a card.
  import { tick } from 'svelte';
  import { showInColumn } from '../lib/admin/sticky-fit.js';
  import * as dataService from '../lib/data/dataService.js';
  import { focusHeading } from '../lib/common/focus.js';
  import { can } from '../lib/access/can.js';
  import { PAGE_SIZE, ROLE_CHIPS, filterPeople, pageOf, peopleRows, sessionsOfClient } from '../lib/access/people.js';
  import { createLoader } from '../lib/admin/loader.svelte.js';
  import { PEOPLE_INDEX } from '../lib/admin/list-index.js';
  import { hashWithPage, pageOfHash, pagerState } from '../lib/common/paging.js';
  import Pager from './ui/Pager.svelte';
  import PageHead from './ui/PageHead.svelte';
  import Icon from './Icon.svelte';
  import { APP_SHORT_NAME } from '../lib/common/app-name.js';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import { nb } from '../lib/admin/text-wrap.js';
  import UserAdd from './UserAdd.svelte';
  import UserDetail from './UserDetail.svelte';
  import AuditReview from './AuditReview.svelte';
  import SiteAccessDrift from './SiteAccessDrift.svelte';

  let { access, onToast }: {
    access: any;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  } = $props();

  let users = $state<any[]>([]);
  let assignments = $state<any[]>([]);
  let clients = $state<any[]>([]);
  let sessions = $state<any[]>([]);
  let heading = $state<HTMLElement>();
  let chip = $state('all');
  let search = $state('');
  let clientId = $state('');
  let sessionId = $state('');
  let status = $state('all');
  let page = $state(pageOfHash(window.location.hash));
  let openKey = $state<string | null>(null);
  let adding = $state(false);
  /** (Prompt 38) Add user was opened from Give access: the person's page opens with Give access open. */
  let giveNext = $state(false);
  let givingKey = $state<string | null>(null);
  let reviewing = $state(false);
  /** The drift report (Prompt 27) and whether it is checking: its button is in the title row (Prompt 39). */
  let drift = $state<{ check: () => Promise<void> }>();
  let driftBusy = $state(false);
  /** (Prompt 28) Who Check site access last found waiting for their groups; null until it was pressed on this page. */
  let waitingKeys = $state<string[] | null>(null);
  /** The groups each of them is missing, as words, and when that was read. */
  let waitingMissing = $state<Record<string, string>>({});
  let waitingAt = $state('');

  const mayAdd = $derived(can(access, 'users.manage', {}));
  const mayReview = $derived(can(access, 'audit.view', {}));
  const everyone = $derived(peopleRows(users, assignments, { clients, sessions }));
  const shown = $derived(filterPeople(everyone, { chip, search, status, clientId, sessionId, sessions }));
  const paged = $derived(pageOf(shown, page));
  const where = $derived(pagerState({ total: shown.length, pageSize: PAGE_SIZE, page }));
  const goTo = (next: number) => { page = next; };
  // The page is kept in the address, so a reload comes back to it (a filter that goes back to the first page too).
  $effect(() => {
    const hash = hashWithPage(window.location.hash, where.page);
    if (hash !== window.location.hash) try { window.history.replaceState(window.history.state, '', hash); } catch { /* the page still changes */ }
  });
  const clientChoices = $derived([...clients].sort((a, b) => String(a.name ?? a.id).localeCompare(String(b.name ?? b.id))));
  const sessionChoices = $derived(sessionsOfClient(sessions, clientId));
  const open = $derived(openKey ? everyone.find((row) => row.key === openKey) ?? null : null);
  /** (Prompt 40) The list holds under the bar while the person's page scrolls beside it; the open row is brought into its view. */
  let listBox = $state<HTMLElement>();
  $effect(() => {
    if (!openKey) return;
    void tick().then(() => showInColumn(listBox, listBox?.querySelector('[data-testid="user-row"][aria-current="true"]')));
  });
  /** (Prompt 32) Who is waiting for site access, by name, once Check site access has found them: what the page already holds, nothing read for it. */
  const waitingRows = $derived(waitingKeys ? everyone.filter((row) => waitingKeys!.includes(row.key)) : null);
  const filtering = $derived(chip !== 'all' || Boolean(search.trim()) || Boolean(clientId) || status !== 'all');

  const loader = createLoader({
    read: () => dataService.readLists(PEOPLE_INDEX as never) as unknown as Promise<any[][]>,
    adopt: ([people, rows, clientRows, sessionRows]) => {
      users = [...people].sort((a, b) => String(a.fullName || a.email || a.id).localeCompare(String(b.fullName || b.email || b.id)));
      assignments = rows;
      clients = clientRows;
      sessions = sessionRows;
    },
    isEmpty: ([people]) => people.length === 0,
    words: 'Could not load the people.',
    done: () => focusHeading(heading),
  });

  const changed = (words: string) => {
    void loader.refresh().then(() => onToast(words, 'success')).catch((cause) => loader.fail(cause, 'Could not read the people again.'));
  };
  const choose = (next: string) => { chip = next; page = 1; };
  const clear = () => { chip = 'all'; search = ''; clientId = ''; sessionId = ''; status = 'all'; page = 1; };
</script>

{#snippet openButton(row: any)}
  <button class="btn person__open" class:person__open--on={row.key === openKey} type="button" onclick={() => { openKey = row.key; }} aria-label="{row.key === openKey ? 'Opened' : 'Open'} {row.name}">{row.key === openKey ? 'Opened' : 'Open'}</button>
{/snippet}

<!-- Prompt 39: the title row above both columns, Check site access in it. Prompt 56: the filters over both too; with a person open, the list is 4
     of the 12 columns and the person 8, both on one top line. -->
<div class="people" class:people--open={open} class:people--waiting={waitingRows !== null && can(access, 'roles.global', {})} aria-busy={loader.loading}>
  <PageHead id="users-heading" eyebrow="Access management" title="People" description={`Manage who can use ${APP_SHORT_NAME} Admin and what they can do.`} focusable bind:heading headClass="people__head">
    {#snippet actions()}
      <div class="panel__actions">
        {#if can(access, 'roles.global', {}) && !loader.loading && !loader.error}<button class="btn" type="button" onclick={() => void drift?.check()} disabled={driftBusy}>{driftBusy ? 'Checking...' : 'Check site access'}</button>{/if}
        {#if mayReview}<button class="btn" type="button" onclick={() => { reviewing = true; }}>History of changes</button>{/if}
        {#if mayAdd}<button class="btn" type="button" onclick={() => { adding = true; giveNext = false; }}>Add user</button>
          <button class="btn btn--primary" type="button" onclick={() => { adding = true; giveNext = true; }}>Give access</button>{/if}
      </div>
    {/snippet}
  </PageHead>
  <AsyncPanel {loader}>
    {#snippet skeleton()}
      <div class="adm-card people__state" data-testid="people-loading">
        <strong role="status">Loading people...</strong>
        <p class="muted">Getting people, role assignments, clients and sessions.</p>
        <div class="adm-skeleton" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
      </div>
    {/snippet}
    {#snippet failed(words: string)}
      <div class="adm-card adm-empty people__state" data-testid="people-failed">
        <strong>Could not load people</strong>
        <p class="error" role="alert">{words}</p>
        <button class="btn" type="button" onclick={() => void loader.load()}>Try again</button>
      </div>
    {/snippet}
    {#snippet content()}
      {#if can(access, 'roles.global', {})}<div class="people__drift"><SiteAccessDrift bind:this={drift} bind:busy={driftBusy} button={false} {users} {assignments}
        onRead={(keys, missing) => { waitingKeys = keys; waitingMissing = missing ?? {}; waitingAt = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }} /></div>{/if}
      {#if everyone.length === 0}
        <div class="adm-card adm-empty people__state" data-testid="people-empty">
          <strong>No one has been added yet</strong>
          <p>Add a person, then give them access to all clients, one client or one session.</p>
          {#if mayAdd}<button class="btn btn--primary" type="button" onclick={() => { adding = true; giveNext = false; }}>Add user</button>{/if}
        </div>
      {:else}
      <div class="adm-card people__filters" data-testid="people-filters">
        <div class="users__bar">
          <div class="field"><label class="field__label" for="users-search">Search</label>
            <div class="people__search"><Icon name="search" size={16} /><input id="users-search" class="input" type="search" autocomplete="off" bind:value={search} oninput={() => { page = 1; }} placeholder="Name or email" /></div></div>
          <div class="field"><label class="field__label" for="users-client">Client</label>
            <select id="users-client" class="select select--block" bind:value={clientId} onchange={() => { sessionId = ''; page = 1; }}>
              <option value="">All clients</option>
              {#each clientChoices as client}<option value={client.id}>{client.name ?? client.id}</option>{/each}
            </select></div>
          <div class="field"><label class="field__label" for="users-session">Session</label>
            <select id="users-session" class="select select--block" bind:value={sessionId} onchange={() => { page = 1; }} disabled={!clientId}>
              <option value="">{clientId ? 'All sessions' : 'Select a client first'}</option>
              {#each sessionChoices as session}<option value={session.id}>{session.label}</option>{/each}
            </select></div>
          <div class="field"><label class="field__label" for="users-status">Status</label>
            <select id="users-status" class="select select--block" bind:value={status} onchange={() => { page = 1; }}>
              <option value="all">All</option><option value="Active">Active</option><option value="Disabled">Turned off</option>
            </select></div>
        </div>
        <div class="users__chips" role="group" aria-label="Show people by role">
          {#each ROLE_CHIPS as each (each.id)}
            <button class="btn users__chip" type="button" aria-pressed={chip === each.id} onclick={() => choose(each.id)}>{each.label}</button>
          {/each}
        </div>
      </div>

      <section class="adm-card people__list" class:adm-sticky-col={open !== null} bind:this={listBox} aria-labelledby="users-heading">
        <div class="people__count">
          <p class="muted" role="status" data-testid="users-count">
            {#if shown.length === 0}No people match.{:else}{nb(`Showing ${(paged.page - 1) * PAGE_SIZE + 1} to ${(paged.page - 1) * PAGE_SIZE + paged.items.length} of ${shown.length} ${shown.length === 1 ? 'person' : 'people'}`)}{/if}
          </p>
          {#if shown.length > 0}<button class="people__clear" type="button" onclick={clear} disabled={!filtering}>Clear filters</button>{/if}
        </div>
        {#if shown.length === 0}
          <!-- (Prompt 45, design page 19) Nobody matches the filters: say so, and the one way back. -->
          <div class="adm-empty people__none" data-testid="people-none"><strong>No people match</strong><p>Try another name or email, or clear the filters to see everyone.</p>{#if filtering}<button class="btn" type="button" onclick={clear}>Clear filters</button>{/if}</div>
        {:else}
          <div class="people__heads" data-testid="people-heads" aria-hidden="true"><span>Person</span><span>Roles and scope</span><span>Action</span></div>
          <ul class="people__rows" aria-label="People">
            {#each paged.items as row (row.key)}
              <li class="person" class:adm-selected={row.key === openKey} data-testid="user-row" aria-current={row.key === openKey ? 'true' : undefined}>
                <span class="person__name">{row.name}
                  {#if row.status === 'Disabled'}<span class="chip chip--idle">Turned off</span>{:else}<span class="chip chip--ok">Active</span>{/if}
                </span>
                <span class="person__email">{row.email}</span>
                <span class="person__roles">{row.roles.length ? row.roles.join(', ') : 'No access yet'}{row.reach.length ? `: ${row.reach.join('; ')}` : ''}</span>
                {@render openButton(row)}
              </li>
            {/each}
          </ul>
          {#if where.pages > 1}<div class="people__pager"><Pager state={where} label="Pages of people" numbered {heading} onPage={goTo} /></div>{/if}
        {/if}
      </section>
      {#if open}
        <div class="people__detail">
          {#key open.key}
            <UserDetail {access} person={open} {users} {assignments} {clients} {sessions} startGiving={givingKey === open.key} waiting={waitingKeys ? waitingKeys.includes(open.key) : null}
              onBack={() => { openKey = null; void tick().then(() => focusHeading(heading)); }} onChanged={changed} />
          {/key}
        </div>
      {/if}
      {#if waitingRows !== null && can(access, 'roles.global', {})}
        <aside class="people__waiting adm-card" aria-labelledby="people-waiting-heading" data-testid="people-waiting">
          <h3 id="people-waiting-heading">Waiting for site access</h3>
          <p class="people__waiting-line"><span class="chip {waitingRows.length ? 'chip--warn' : 'chip--ok'}">{waitingRows.length} waiting</span>{#if waitingAt}<span class="muted">Checked at {waitingAt}</span>{/if}</p>
          {#if waitingRows.length === 0}<p class="muted">No one.</p>
          {:else}
            <p class="muted">These people are missing SharePoint site-group membership for their assigned roles.</p>
            <ul>
              {#each waitingRows as row (row.key)}
                <li class="waiter">
                  <span class="person__name">{row.name}</span>
                  <span class="person__email">{row.email}</span>
                  {#if waitingMissing[row.key]}<span class="waiter__missing">Missing: {waitingMissing[row.key]}</span>{/if}
                  {@render openButton(row)}
                </li>
              {/each}
            </ul>
          {/if}
        </aside>
      {/if}
      {/if}
    {/snippet}
  </AsyncPanel>
</div>

{#if reviewing}<AuditReview {users} onBack={() => { reviewing = false; }} />{/if}

{#if adding}
  <UserAdd {access} giving={giveNext} onCancel={() => { adding = false; }}
    onDone={(key, already) => { adding = false; givingKey = giveNext ? key : null; void loader.refresh().then(() => { openKey = key; onToast(already ? 'That person is in the list already.' : 'Added. Now give them access.', 'success'); }); }} />
{/if}

<style>
  .people {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--adm-s5) var(--adm-gutter);
    align-items: start;
  }

  .people > :global(*) {
    min-width: 0;
  }

  .people > :global(.people__head),
  .people__state,
  .people__drift,
  .people__filters {
    grid-column: 1 / -1;
  }

  .people > :global(.people__head) {
    margin-bottom: 0;
  }

  .people__drift:empty,
  .people__drift:not(:has(:global(.drift--said))) {
    display: none;
  }

  .people__state {
    display: grid;
    gap: var(--adm-s3);
  }

  .people__state > strong {
    font-size: var(--adm-fs-h2);
    color: var(--adm-ink);
  }

  .people__state p {
    margin: 0;
  }

  /* The filters: one row from 1,100 px, Search, Client, Session and Status as the design's four equal fields. */
  .users__bar {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: var(--adm-s3);
    margin-bottom: var(--adm-s4);
  }

  @media (min-width: 1100px) {
    .users__bar {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }

  .people__search {
    position: relative;
  }

  .people__search > :global(.icon) {
    position: absolute;
    inset-block-start: 50%;
    inset-inline-start: var(--adm-s3);
    translate: 0 -50%;
    color: var(--adm-ink-2);
    pointer-events: none;
  }

  .people__search > .input {
    width: 100%;
    padding-inline-start: calc(var(--adm-s3) * 2 + 16px);
  }

  .users__chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  /* Design page 64: the role filters are pills, the chosen one the green wash with a green edge; it is also aria-pressed. */
  .users__chip {
    min-height: 32px; /* (D7: no control of the admin page under 32 px; the design draws 28) */
    padding-inline: var(--adm-s3);
    border-radius: 999px;
    font-size: var(--adm-fs-label);
  }

  .users__chip[aria-pressed='true'] {
    border-color: var(--adm-primary);
    background: var(--adm-primary-wash);
    color: var(--adm-primary-hover);
  }

  /* The list: one card, its count line, its heads, a rule between people, its pager. */
  .people__list {
    padding: 0;
    overflow: hidden;
  }

  .people__count {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s3);
    padding: var(--adm-s4) var(--adm-s5);
  }

  .people__count p {
    margin: 0;
    font-size: var(--adm-fs-body);
  }

  .people__clear {
    min-height: 32px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--adm-link);
    font: inherit;
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
    cursor: pointer;
  }

  .people__clear:hover:not(:disabled) {
    text-decoration: underline;
  }

  .people__clear:disabled {
    color: var(--adm-disabled-text);
    cursor: default;
  }

  .people__heads {
    display: none;
    padding: var(--adm-s3) var(--adm-s5);
    border-block: 1px solid var(--adm-line-soft);
    background: var(--adm-surface-2);
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-label);
    font-weight: var(--fw-semibold);
  }

  .people__rows,
  .people__waiting ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* A person: the drawn card of three lines (the name and pill, the email, the roles) with Open beside them. */
  .person,
  .waiter {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: var(--adm-s4);
    row-gap: var(--adm-s1);
    padding: var(--adm-s4) var(--adm-s5);
    border-top: 1px solid var(--adm-line-soft);
  }

  .person > :not(.person__open),
  .waiter > :not(.person__open) {
    grid-column: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .person__open {
    grid-column: 2;
    grid-row: 1 / span 3;
  }

  .person__open--on {
    border-color: var(--adm-primary);
    background: var(--adm-primary-wash);
    color: var(--adm-primary-hover);
  }

  .person__name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--adm-s1) var(--adm-s2);
    color: var(--adm-ink);
    font-size: var(--adm-fs-row);
    font-weight: var(--fw-semibold);
  }

  .person__email {
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-small);
  }

  .person__roles {
    color: var(--adm-ink);
    font-size: var(--adm-fs-small);
  }

  .waiter__missing {
    color: var(--adm-warn-ink);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
  }

  .people__pager {
    padding: var(--adm-s3) var(--adm-s5);
    border-top: 1px solid var(--adm-line-soft);
  }

  /* Below 1,100 px the person replaces the list and its filters, as before; the third column is a laptop's only. */
  @media (max-width: 1099px) {
    .people--open .people__list,
    .people--open .people__filters,
    .people--open .people__drift,
    .people__waiting {
      display: none;
    }
  }

  @media (min-width: 1100px) {
    .people--open {
      grid-template-columns: minmax(0, 4fr) minmax(0, 8fr);
    }

    /* With nobody open the list is the drawn rows: the person, their roles and scope, the action, under their heads. */
    .people:not(.people--open) .people__heads,
    .people:not(.people--open) .person {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(0, 8fr) 5rem;
      column-gap: var(--adm-s4);
    }

    .people__heads > :last-child {
      text-align: center;
    }

    .people:not(.people--open) .person > .person__roles {
      grid-column: 2;
      grid-row: 1 / span 2;
      font-size: var(--adm-fs-body);
    }

    .people:not(.people--open) .person > .person__open {
      grid-column: 3;
      grid-row: 1 / span 2;
      justify-self: center;
    }
  }

  .people__waiting {
    display: none;
  }

  @media (min-width: 1600px) {
    .people--waiting {
      grid-template-columns: minmax(0, 9fr) minmax(0, 3fr);
    }

    .people--open.people--waiting {
      grid-template-columns: minmax(0, 3fr) minmax(0, 6fr) minmax(0, 3fr);
    }

    .people--waiting .people__waiting {
      display: grid;
      gap: var(--adm-s3);
    }
  }

  .people__waiting h3,
  .people__waiting p {
    margin: 0;
  }

  .people__waiting-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--adm-s2);
    font-size: var(--adm-fs-small);
  }

  .waiter {
    padding-inline: 0;
  }

  .people__none {
    display: grid;
    justify-items: center;
    gap: var(--adm-s2);
    text-align: center;
  }

  .people__none strong {
    font-size: var(--adm-fs-title);
  }

  .people__none p {
    margin: 0;
  }
</style>
