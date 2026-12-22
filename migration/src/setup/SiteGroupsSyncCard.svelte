<script lang="ts">
  // Setup's "Site groups: add the people who are waiting" (Prompt 77; Set up, after Admins). A restore brings the people and their roles, and never the
  // site's own groups: the admin page then stays shut to everyone but the site owner. The card reads who should be in PMS staff, PMS access managers and
  // PMS leadership and is not, says what Add would do for each person, and, once SYNC GROUPS is typed, adds them one at a time. It takes nobody out of
  // anything: who has more than their role asks, and who is not in People, are lists to read. Where SharePoint refuses, Copy emails gives the people to
  // paste into the group's own Add users. The rules are lib/setup/site-groups-sync.js; nothing is read until Read is pressed.
  import SetupCard from './SetupCard.svelte';
  import SetupProgress from './SetupProgress.svelte';
  import SetupStatus from './SetupStatus.svelte';
  import { APP_NAME } from '../lib/common/app-name.js';
  import { MANAGED_GROUPS, emailsToAdd } from '../lib/access/site-access.js';
  import { SYNC_PHRASE, WORDS } from '../lib/setup/site-groups-sync.js';
  import { addWaitingPeople, readWaitingPlan, type SiteGroupsPlan, type SiteGroupsResult } from '../lib/setup/setupData.js';
  import { message, page, record } from '../lib/setup/setup-state.svelte.js';

  let { local, blocked }: { local: boolean; blocked: boolean } = $props();
  const WHAT = 'Add people to the site groups';

  let plan = $state<SiteGroupsPlan | null>(null);
  let result = $state<SiteGroupsResult | null>(null);
  let rows = $state<SiteGroupsResult['rows']>([]);
  let typed = $state('');
  let status = $state('');
  let kind = $state<'info' | 'error' | 'success'>('info');
  let copied = $state('');
  let running = $state<{ what: string; done: number; total: number } | null>(null);
  let stopping = $state(false);
  let stopper: AbortController | null = null;

  const off = $derived(blocked || local || page.busy);
  const toAdd = $derived(plan?.ready ? plan.counts.add + plan.counts.unknown : 0);
  const titleOf = (key: string) => plan?.groups?.find((group) => group.key === key)?.title ?? MANAGED_GROUPS[key as keyof typeof MANAGED_GROUPS];
  const titles = (keys: string[]) => keys.map(titleOf).join(', ');

  /** One run at a time: the bar, Stop, and what is left when it ends. */
  async function during(what: string, run: (control: { signal: AbortSignal; onProgress: (step: { done: number; total: number }) => void }) => Promise<void>) {
    page.busy = true;
    stopping = false;
    copied = '';
    stopper = new AbortController();
    running = { what, done: 0, total: 0 };
    try {
      await run({ signal: stopper.signal, onProgress: (step) => { running = { what, ...step }; } });
    } catch (cause) {
      kind = 'error';
      status = `${what} stopped: ${message(cause)}`;
    } finally { running = null; stopper = null; page.busy = false; }
  }

  async function read() {
    if (off) return;
    kind = 'info';
    status = 'Reading the people, their roles and the groups...';
    result = null;
    rows = [];
    typed = '';
    await during('Read who is waiting', async (control) => {
      plan = await readWaitingPlan(control);
      page.waiting = plan.ready ? plan.waiting : null;
      kind = plan.ready ? 'success' : 'error';
      status = plan.ready ? `Read just now. ${plan.waiting === 0 ? 'Nobody waits for site access.' : `${plan.waiting} ${plan.waiting === 1 ? 'person waits' : 'people wait'} for site access.`} Nothing on the site was changed.` : plan.words;
    });
  }

  async function add() {
    if (off || !plan?.ready || typed !== SYNC_PHRASE) return;
    const from = plan;
    kind = 'info';
    status = 'Adding people, one at a time...';
    result = null;
    rows = [];
    await during(WHAT, async (control) => {
      const done = await addWaitingPeople(from, { typed, ...control, onRow: (row) => { rows = [...rows, row]; } });
      result = done;
      if (done.after !== null) page.waiting = done.after;
      kind = done.ok ? 'success' : 'error';
      status = done.words;
      typed = '';
      record(WHAT, done.words, done.ok ? 'ok' : 'stopped');
      // (The plan on the screen is of before: read it again, without the directory, so that Copy emails names who is still missing.)
      if (done.after !== null) plan = await readWaitingPlan({ search: false });
    });
  }

  async function copy(words: string, said: string) {
    try {
      await navigator.clipboard.writeText(words);
      copied = said;
    } catch { copied = `Could not copy. Select and copy: ${words}`; }
  }
</script>

<SetupCard
  id="site-groups-heading" title="Site groups: add the people who are waiting"
  lead={`The admin page opens for people who are in the SharePoint groups their roles ask for. After a restore, or on a new site, people have their roles in ${APP_NAME} and are not in the groups yet. This card finds them, and a site owner adds them all at once. It only adds: nobody is taken out of a group.`}
>
  {#if local}
    <p class="muted">The local server has no groups: this card works on SharePoint.</p>
  {:else}
    <div class="setup-actions">
      <button class="btn" class:btn--primary={!plan?.ready} type="button" onclick={() => void read()} disabled={off} data-testid="groups-sync-read">{plan?.ready ? 'Read again' : 'Read who is waiting'}</button>
    </div>
    {#if status}<SetupStatus text={status} {kind} testid="groups-sync-status" />{/if}

    {#if rows.length}
      <h3 id="groups-sync-result-heading">What was done</h3>
      <div class="gs-scroll">
        <table aria-labelledby="groups-sync-result-heading" data-testid="groups-sync-result">
          <thead><tr><th scope="col">Person</th><th scope="col">Email</th><th scope="col">Result</th></tr></thead>
          <tbody>
            {#each rows as row (row.key)}<tr><th scope="row">{row.name}</th><td>{row.email}</td><td><strong>{row.word}</strong>{row.words ? `. ${row.words}` : ''}</td></tr>{/each}
          </tbody>
        </table>
      </div>
    {/if}
    {#if result?.undo.length}
      <h3>To undo by hand</h3>
      <p class="muted">Exactly who was added to which group. Nothing here removes them: a site owner does that on the group's page.</p>
      <pre class="gs-undo" data-testid="groups-sync-undo">{result.undo.join('\n')}</pre>
      <div class="setup-actions"><button class="btn" type="button" onclick={() => void copy(result!.undo.join('\n'), 'The list is copied.')}>Copy the list</button></div>
    {/if}

    {#if plan?.ready}
      {@const waitingRows = plan.waitingRows}
      <h3 id="groups-sync-groups-heading">The groups</h3>
      <ul class="gs-groups" aria-labelledby="groups-sync-groups-heading" data-testid="groups-sync-groups">
        {#each plan.groups as group (group.key)}
          <li>
            <span><strong>{group.title}</strong>: {group.members} in it, {group.missing} missing.{#if !group.may}{' '}<strong>Your account cannot add to it.</strong> {group.words}{/if}</span>
            {#if group.missing}<button class="btn" type="button" onclick={() => void copy(emailsToAdd(waitingRows, group.key), `The emails of ${group.missing} missing from ${group.title} are copied. Paste them into the group's Add users in SharePoint.`)}>Copy emails: {group.title}</button>{/if}
          </li>
        {/each}
      </ul>
      {#if copied}<SetupStatus text={copied} testid="groups-sync-copied" />{/if}

      <h3 id="groups-sync-people-heading">The people</h3>
      <p data-testid="groups-sync-counts">{plan.counts.add} {WORDS.add.toLowerCase()}, {plan.counts.there} {WORDS.there.toLowerCase()}, {plan.counts.unknown} {WORDS.unknown.toLowerCase()}{plan.counts.hand ? `, ${plan.counts.hand} to add by hand` : ''}.</p>
      {#if plan.searchWords}<p class="muted">{plan.searchWords}</p>{/if}
      {#if plan.rows.length}
        <div class="gs-scroll">
          <table aria-labelledby="groups-sync-people-heading" data-testid="groups-sync-people">
            <thead><tr><th scope="col">Person</th><th scope="col">Email</th><th scope="col">Roles</th><th scope="col">Missing groups</th><th scope="col">Status</th></tr></thead>
            <tbody>
              {#each plan.rows as row (row.key)}
                <tr><th scope="row">{row.name}</th><td>{row.email}</td><td>{row.roles.join(', ')}</td><td>{row.missing.length ? titles(row.missing) : 'None'}</td><td>{WORDS[row.status as keyof typeof WORDS]}</td></tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}<p>Nobody in People has a current role that asks for a group.</p>{/if}

      <h3>In a group, and their role does not ask for it</h3>
      {#if plan.more.length}<ul data-testid="groups-sync-more">{#each plan.more as each (each.key)}<li>{each.name} ({each.email}): in {titles(each.extra)}</li>{/each}</ul>{:else}<p class="muted">No one.</p>{/if}
      <h3>In a group, and not in People</h3>
      {#if plan.strangers.length}<ul data-testid="groups-sync-strangers">{#each plan.strangers as each, index (index)}<li>{each.name}: in {titles(each.groups)}</li>{/each}</ul>{:else}<p class="muted">No one.</p>{/if}
      <p class="muted">These two lists are to read only: this card takes nobody out of a group.</p>

      {#if toAdd}
        <label class="setup-phrase" for="gs-phrase">To add {toAdd === 1 ? 'this person' : `these ${toAdd} people`}, type <strong class="setup-phrase__words">{SYNC_PHRASE}</strong> to confirm.</label>
        <input id="gs-phrase" class="setup-phrase__input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={typed} disabled={off || !plan.owner} data-testid="groups-sync-phrase" />
        <div class="setup-actions">
          <button class="btn btn--primary" type="button" onclick={() => void add()} disabled={off || !plan.owner || typed !== SYNC_PHRASE} aria-describedby="gs-why" data-testid="groups-sync-add">Add {toAdd === 1 ? '1 person' : `${toAdd} people`} to the site groups</button>
        </div>
        <p id="gs-why" class="setup-why">{!plan.owner ? 'Your account is not a site owner. A site owner does this.' : typed !== SYNC_PHRASE ? `Type ${SYNC_PHRASE} to go on. It adds to the three groups above only, and removes no one.` : 'It adds to the three groups above only, and removes no one.'}</p>
      {/if}
    {/if}
  {/if}
  {#if running && running.total}<SetupProgress what={running.what} done={running.done} total={running.total} {stopping} onStop={() => { stopping = true; stopper?.abort(); }} />{/if}
</SetupCard>

<style>
  .gs-scroll { overflow-x: auto; }
  .gs-groups { display: grid; gap: var(--adm-s2); margin: var(--adm-s3) 0; padding: 0; list-style: none; overflow-wrap: anywhere; }
  .gs-groups > li { display: flex; flex-wrap: wrap; gap: var(--adm-s2) var(--adm-s4); align-items: center; justify-content: space-between; }
  .gs-groups > li > span { flex: 1 1 18rem; }
  .gs-undo { max-height: 240px; margin: var(--adm-s2) 0; padding: var(--adm-s3); overflow: auto; border: 1px solid var(--adm-line); border-radius: var(--adm-radius); background: var(--adm-surface-2); font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
