<script lang="ts">
  // Setup's "Who can open the participant page" (Prompt 74; Set up, after Lists). People reach the participant page as members of the site group
  // PMS participants: the firm's staff by their directory group being in it, the guests' iPads by a dedicated account. The card reads what the
  // site says and puts it in words, each with a mark and a word (never colour alone): who is in the group, whether DTTL Users is, what the site's
  // own groups would give, each list against what the page needs, and each named iPad account. A site owner can then name an iPad account, add a
  // group or a person to PMS participants (the one write to a group, behind the group's name typed out) and check what an account can do.
  // The rules are lib/setup/participant-access.js and participant-access-tools.js; nothing is read until Read is pressed.
  import { onDestroy } from 'svelte';
  import SetupCard from './SetupCard.svelte';
  import SetupStatus from './SetupStatus.svelte';
  import Icon from '../admin/Icon.svelte';
  import { createPicker, pickerWords } from '../lib/access/picker.js';
  import { MARKS, STAFF_GROUP, accessState, groupCanWords } from '../lib/setup/participant-access.js';
  import { addPhrase, ipadPrincipal, staffPrincipal, typedPrincipal } from '../lib/setup/participant-access-tools.js';
  import {
    addPrincipalToParticipants, changeIpads, checkPrincipal, findPrincipals, listTitles, readWhoCanOpen, type Principal, type WhoCanOpen,
  } from '../lib/setup/setupData.js';
  import { message, page, record } from '../lib/setup/setup-state.svelte.js';

  let { local, blocked, folder }: { local: boolean; blocked: boolean; folder: string } = $props();

  type Mark = keyof typeof MARKS;
  type Checked = Awaited<ReturnType<typeof checkPrincipal>>;
  const ICONS = { ok: 'check-circle', look: 'info', stop: 'alert-triangle' } as const;
  const titles = listTitles();
  const box = groupCanWords(titles);

  let read = $state<WhoCanOpen | null>(null);
  let status = $state('');
  let failed = $state(false);
  let chosen = $state<Principal | null>(null);
  let typed = $state('');
  let toolStatus = $state('');
  let toolFailed = $state(false);
  let undo = $state('');
  let checked = $state<Checked | null>(null);

  const found = $derived(read?.findings ?? null);
  const owner = $derived(found?.isOwner === true);
  const phrase = $derived(read ? addPhrase(read.snapshot) : '');
  const off = $derived(blocked || local || page.busy);

  // The picker: the site's people search, asked for groups too (lib/access/picker.js holds its behaviour; the admin page's Add user uses the same).
  const picker = createPicker({ search: (text) => findPrincipals(text) });
  let view = $state(picker.state);
  const stop = picker.subscribe(() => { view = picker.state; });
  onDestroy(() => { stop(); picker.close(); });
  const LIST_ID = 'principal-picker-list';
  const optionId = (index: number) => `principal-picker-option-${index}`;

  function choose(principal: Principal) { chosen = principal; checked = null; undo = ''; toolStatus = ''; typed = ''; }
  function onKeydown(event: KeyboardEvent) {
    if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(event.key)) return;
    const result = picker.key(event.key);
    if (event.key !== 'Enter' || result.chosen || view.open) event.preventDefault();
    if (result.chosen) choose(result.chosen);
    else if (event.key === 'Enter' && view.text.trim()) choose(typedPrincipal(view.text));
  }

  async function load(after = 'Nothing on the site was changed.') {
    read = await readWhoCanOpen(folder);
    page.participantAccess = accessState(read.findings);
    status = `Read with ${read.findings.reads} requests. ${after}`;
  }
  async function show() {
    if (off) return;
    page.busy = true;
    failed = false;
    status = 'Reading the groups and the permissions...';
    try { await load(); } catch (cause) { failed = true; status = `Could not read who can open the participant page: ${message(cause)}`; } finally { page.busy = false; }
  }

  /** One tool at a time: says what it is doing, runs, says what happened, and reads the card again after a change. */
  async function tool(what: string, doing: string, run: () => Promise<{ ok: boolean; words: string; undo?: string } | null>) {
    if (off || !read) return;
    page.busy = true;
    toolFailed = false;
    toolStatus = doing;
    try {
      const result = await run();
      if (!result) return;
      toolFailed = !result.ok;
      toolStatus = result.words;
      undo = result.undo ?? '';
      record(what, result.words, result.ok ? 'ok' : 'stopped');
      if (result.ok) await load(result.words);
    } catch (cause) {
      toolFailed = true;
      toolStatus = `${what} stopped: ${message(cause)}`;
      record(what, toolStatus, 'failed');
    } finally { page.busy = false; }
  }
  const nameIpad = () => tool('Add an iPad account', 'Naming the account...', async () => (read && chosen ? changeIpads(read.snapshot, { add: chosen }) : null));
  const dropIpad = (key: string) => tool('Remove an iPad account', 'Taking the name out...', async () => (read ? changeIpads(read.snapshot, { remove: key }) : null));
  const addToGroup = () => tool(`Add to ${phrase}`, `Adding to ${phrase}...`, async () => {
    if (!read || !chosen) return null;
    const done = await addPrincipalToParticipants(read.snapshot, chosen, typed);
    if (done.ok) typed = '';
    return done;
  });
  async function check(principal: Principal | null) {
    if (off || !read || !principal) return;
    page.busy = true;
    toolFailed = false;
    toolStatus = `Checking what ${principal.name} can do...`;
    try {
      checked = await checkPrincipal(read.snapshot, principal);
      toolStatus = `Checked ${checked.name} with ${checked.reads} requests. Nothing on the site was changed.`;
    } catch (cause) { toolFailed = true; toolStatus = `Could not check: ${message(cause)}`; } finally { page.busy = false; }
  }
</script>

{#snippet mark(kind: Mark)}
  <strong class="pa-mark pa-mark--{kind}"><Icon name={ICONS[kind]} size={16} /> {MARKS[kind]}</strong>
{/snippet}

<SetupCard
  id="participant-access-heading" title="Who can open the participant page"
  lead="People open the participant page as members of the site group PMS participants: the firm's staff by their own group being in it, the guests' iPads by a dedicated account. It reads the site's groups and the lists' permissions and says what it found. Reading changes nothing."
>
  {#if local}
    <p class="muted">The local server has no groups and no permissions: this card works on SharePoint.</p>
  {:else}
    <div class="setup-actions">
      <button class="btn btn--primary" type="button" onclick={() => void show()} disabled={off}>{read ? 'Read again' : 'Read who can open it'}</button>
    </div>
    {#if status}<SetupStatus text={status} kind={failed ? 'error' : 'info'} testid="participant-access-status" />{/if}

    {#if found && read}
      <ul class="pa-findings" data-testid="participant-access-findings">
        <li data-testid="participant-access-staff">{@render mark(found.staff.mark as Mark)} <span><strong>Is {STAFF_GROUP} in it?</strong> {found.staff.words}</span></li>
        <li>{@render mark(found.group.mark as Mark)} <span>{found.group.words}</span></li>
        {#each found.site as each (each.words)}<li>{@render mark(each.mark as Mark)} <span>{each.words}</span></li>{/each}
      </ul>

      <h3 id="pa-lists-heading">What PMS participants can do, list by list</h3>
      <p class="muted">{found.mismatches ? `${found.mismatches} of ${found.lists.length} differ from what the page needs.` : `All ${found.lists.length} are as the page needs.`}</p>
      <div class="pa-scroll">
        <table aria-labelledby="pa-lists-heading" data-testid="participant-access-lists">
          <thead><tr><th scope="col">List</th><th scope="col">The page needs</th><th scope="col">The group holds</th><th scope="col">Finding</th></tr></thead>
          <tbody>
            {#each found.lists as row (row.key)}
              <tr><th scope="row">{row.title}</th><td>{row.needs}</td><td>{row.holds}</td><td>{@render mark(row.mark as Mark)}{row.ok ? '' : ` ${row.words}`}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>

      <h3>The iPad accounts</h3>
      <p class="muted">
        The accounts the guests' iPads are signed in with. Each is in {phrase} and nothing else: no role in People, no other PMS group, never a
        Super admin or a site owner. The admin page shows No access to an account named here.
      </p>
      {#if found.ipads.length}
        <ul class="pa-findings" data-testid="participant-access-ipads">
          {#each found.ipads as ipad (ipad.key)}
            <li class="pa-ipad">
              <span><strong>{ipad.name}</strong>{ipad.name === ipad.key ? '' : ` (${ipad.key})`}</span>
              <ul class="pa-findings">
                {#each ipad.problems as problem (problem.words)}<li>{@render mark(problem.mark as Mark)} <span>{problem.words}</span></li>{/each}
              </ul>
              <span class="setup-actions">
                <button class="btn" type="button" onclick={() => void check(read ? ipadPrincipal(read.snapshot, ipad.key) : null)} disabled={off}>Check what this account can do</button>
                <button class="btn" type="button" onclick={() => void dropIpad(ipad.key)} disabled={off || !owner}>Remove {ipad.name} from the iPad accounts</button>
              </span>
            </li>
          {/each}
        </ul>
      {:else}
        <p>No iPad account is named yet. Choose the account below, then Add an iPad account.</p>
      {/if}
      {#each found.notes as note (note)}<p class="muted">{note}</p>{/each}

      <section class="pa-box" aria-labelledby="pa-box-heading" data-testid="participant-access-box">
        <h3 id="pa-box-heading">{box.title}</h3>
        <p class="muted">Read this with your security contact before you add {STAFF_GROUP}.</p>
        <ul>{#each box.lines as line (line)}<li>{line}</li>{/each}</ul>
        <h4>{box.optionsTitle}</h4>
        <ul>{#each box.options as line (line)}<li>{line}</li>{/each}</ul>
      </section>

      <h3>Choose an account or a group</h3>
      {#if !owner}<SetupStatus text="Your account is not a site owner: you can check an account, and a site owner names an iPad account or adds to the group." role="none" />{/if}
      <div class="pa-picker">
        <label for="principal-picker-input">Name or email</label>
        <input
          id="principal-picker-input" data-testid="principal-picker-input" class="input" type="text" role="combobox" autocomplete="off" autocapitalize="off" spellcheck="false" disabled={off}
          aria-expanded={view.open} aria-controls={LIST_ID} aria-autocomplete="list" aria-describedby="principal-picker-words"
          aria-activedescendant={view.active >= 0 ? optionId(view.active) : undefined}
          value={view.text} oninput={(event) => picker.type(event.currentTarget.value)} onkeydown={onKeydown}
        />
        <p id="principal-picker-words" class="muted" role="status">{view.status === 'unavailable' || view.status === 'none' ? 'Not found by the search. Type the whole name or email, then press Enter: the site resolves it when it is used.' : pickerWords(view).replace('person', 'name').replace('people', 'names')}</p>
        {#if view.open}
          <ul id={LIST_ID} class="pa-picker__list" role="listbox" aria-label="Accounts and groups found">
            {#each view.suggestions as each, index (each.key)}
              <!-- (The keyboard acts on the field, whose active suggestion this is: the option itself is for a pointer.) -->
              <!-- svelte-ignore a11y_click_events_have_key_events -->
              <li id={optionId(index)} class="pa-picker__option" class:pa-picker__option--active={index === view.active} role="option" aria-selected={index === view.active}
                onmousedown={(event) => event.preventDefault()} onclick={() => { const picked = picker.choose(index); if (picked.chosen) choose(picked.chosen); }}>
                <strong>{each.name || each.login}</strong> <span class="muted">{each.group ? 'A group' : each.email || 'An account'}</span>
              </li>
            {/each}
          </ul>
        {/if}
        <div class="setup-actions">
          <button class="btn" type="button" onclick={() => choose(staffPrincipal(read!.snapshot))} disabled={off}>Choose {STAFF_GROUP}</button>
        </div>
      </div>

      {#if chosen}
        <p data-testid="participant-access-chosen"><strong>Chosen:</strong> {chosen.name}{chosen.group ? ' (a group)' : chosen.email ? ` (${chosen.email})` : ''}</p>
        <div class="setup-actions">
          <button class="btn" type="button" onclick={() => void check(chosen)} disabled={off}>Check what this account can do</button>
          <button class="btn" type="button" onclick={() => void nameIpad()} disabled={off || !owner || chosen.group === true}>Add an iPad account</button>
        </div>
        <label class="setup-phrase" for="pa-phrase">To add {chosen.name} to the group, type <strong class="setup-phrase__words">{phrase}</strong> to confirm.</label>
        <input id="pa-phrase" class="setup-phrase__input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={typed} disabled={off || !owner} data-testid="participant-access-phrase" />
        <div class="setup-actions">
          <button class="btn btn--primary" type="button" onclick={() => void addToGroup()} disabled={off || !owner || typed !== phrase} aria-describedby="pa-box-heading pa-add-why" data-testid="participant-access-add">Add {chosen.name} to {phrase}</button>
        </div>
        <p id="pa-add-why" class="setup-why">{!owner ? 'A site owner does this.' : typed !== phrase ? `Type ${phrase} to go on. It adds to this group only, and removes no one.` : 'It adds to this group only, and removes no one.'}</p>
      {/if}
      {#if toolStatus}<SetupStatus text={toolStatus} kind={toolFailed ? 'error' : 'info'} testid="participant-access-tool" />{/if}
      {#if undo}<p data-testid="participant-access-undo">To take it back: <code>{undo}</code></p>{/if}

      {#if checked}
        <h3 id="pa-check-heading">What {checked.name} can do</h3>
        {#if checked.note}<p class="muted">{checked.note}</p>{/if}
        <ul class="pa-findings" data-testid="participant-access-check">
          {#each checked.lines as line (line)}<li>{line}</li>{/each}
          <li>{@render mark(checked.asParticipant ? 'ok' : 'look')} <span>{checked.asParticipant ? 'Exactly what the participant page needs, and no more.' : 'Not exactly what the participant page needs: see the lists below.'}</span></li>
        </ul>
        <div class="pa-scroll">
          <table aria-labelledby="pa-check-heading">
            <thead><tr><th scope="col">List</th><th scope="col">The page needs</th><th scope="col">This account can</th></tr></thead>
            <tbody>
              {#each checked.rows as row (row.key)}
                <tr><th scope="row">{row.title}</th><td>{row.needs}</td><td>{row.can}{row.can === row.needs ? '' : row.secret && row.can !== 'None' ? ' (a secret list)' : ' (differs)'}</td></tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    {/if}
  {/if}
</SetupCard>

<style>
  .pa-findings { margin: var(--adm-s3) 0; padding: 0; list-style: none; display: grid; gap: var(--adm-s2); overflow-wrap: anywhere; }
  .pa-findings > li { display: flex; gap: var(--adm-s2); align-items: baseline; flex-wrap: wrap; }
  .pa-ipad { padding: var(--adm-s3); border: 1px solid var(--adm-line); border-radius: var(--adm-radius); }
  .pa-ipad > .pa-findings { flex-basis: 100%; }
  .pa-mark { display: inline-flex; gap: 4px; align-items: center; white-space: nowrap; }
  .pa-mark--ok { color: var(--adm-primary); }
  .pa-mark--look { color: var(--adm-warn-ink); }
  .pa-mark--stop { color: var(--adm-danger); }
  .pa-scroll { overflow-x: auto; }
  .pa-box { margin: var(--adm-s4) 0; padding: var(--adm-s4); border: 1px solid var(--adm-line); border-left: 4px solid var(--adm-warn); border-radius: var(--adm-radius); background: var(--adm-warn-wash); }
  .pa-box ul { margin: var(--adm-s2) 0; padding-left: 20px; }
  .pa-picker { display: grid; gap: 6px; max-width: 420px; margin: var(--adm-s3) 0; }
  .pa-picker label { font-weight: 600; }
  .pa-picker__list { margin: 0; padding: 4px; list-style: none; border: 1px solid var(--adm-line); border-radius: var(--adm-radius); background: var(--adm-surface); }
  .pa-picker__option { min-height: var(--adm-control-h); padding: 6px 10px; border-radius: 6px; cursor: pointer; }
  .pa-picker__option--active, .pa-picker__option:hover { background: var(--adm-primary-wash); outline: 2px solid var(--adm-ink); outline-offset: -2px; }
</style>
