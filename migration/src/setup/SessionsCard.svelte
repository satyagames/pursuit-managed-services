<script lang="ts">
  // Setup's Sessions (Prompt 50, Phase B; Manage): every session of every client, found and cleaned up. Nothing is read until Read sessions: then the
  // index (one request), and the counts of the rows on the page only (grouped reads). Search, a client, a stage, the order and a pager; quick filters that
  // count what they would pick before anything is selected; a tick box on each row, and Delete data... on a row or Delete selected... for the ticked
  // ones, both through the one safety pattern in the danger zone (lib/setup/session-tools.js runs Results' own Delete session for each). A site owner's
  // only (decision 2). The rules are lib/setup/sessions-browser.js.
  import Select from '../admin/ui/Select.svelte';
  import DatePicker from '../admin/ui/DatePicker.svelte';
  import { tick } from 'svelte';
  import Pager from '../admin/ui/Pager.svelte';
  import { PER_PAGE, pageRows, pagerState } from '../lib/common/paging.js';
  import { backupRule, deleteLabel, manageGate, sessionsPhrase } from '../lib/setup/destructive.js';
  import { QUICK, filterRows, quickCandidates, quickMatch, sessionRows, type Counts, type Row } from '../lib/setup/sessions-browser.js';
  import { previewSessionDelete, readSessionCounts, readSessionsIndex, runSessionDelete } from '../lib/setup/session-tools.js';
  import { ensureOwner, message, page } from '../lib/setup/setup-state.svelte.js';
  import DangerZone from './DangerZone.svelte';
  import DestructiveAction from './DestructiveAction.svelte';
  import LiveFixes from './LiveFixes.svelte';
  import SetupCard from './SetupCard.svelte';
  import SetupStatus from './SetupStatus.svelte';
  import SessionsTable from './SessionsTable.svelte';

  let { local, blocked, onRead }: { local: boolean; blocked: boolean; onRead: () => void } = $props();

  const gateNow = $derived(manageGate({ local, owner: page.owner }));
  const allowed = $derived(!blocked && gateNow.allowed);
  const today = new Date().toISOString().slice(0, 10);
  const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

  let rows = $state<Row[] | null>(null);
  let clients = $state<{ id: string; name?: string }[]>([]);
  let counts = $state<Record<string, Counts>>({});
  let status = $state('');
  let failed = $state(false);
  const STAGES = [{ value: '', label: 'All stages' }, { value: 'upcoming', label: 'Upcoming' }, { value: 'live', label: 'Live' }, { value: 'left', label: 'Left open' }, { value: 'ended', label: 'Ended' }, { value: 'open', label: 'Not ended' }];
  let filters = $state({ search: '', clientId: '', stage: '', order: 'newest' as 'newest' | 'oldest' });
  let at = $state(1);
  let selected = $state(new Set<string>());
  let dangerOpen = $state(false);
  /** Changes whenever the selection is handed to the delete, so its preview starts again. */
  let round = $state(0);
  let autoPreview = $state(false);
  /** True after a run, until the selection changes: its report stays on the page though the sessions it deleted have left the selection. */
  let held = $state(false);
  let quick = $state({ kind: 'ended-empty' as keyof typeof QUICK, years: 2, date: '', picked: null as string[] | null, words: '' });
  let heading = $state<HTMLElement | null>(null);

  const shown = $derived(rows ? filterRows(rows, filters) : []);
  const where = $derived(pagerState({ total: shown.length, pageSize: PER_PAGE.setupSessions, page: at }));
  const onPage = $derived(pageRows(shown, where));

  async function load() {
    if (page.busy || !allowed) return;
    page.busy = true;
    failed = false;
    status = 'Reading...';
    try {
      if (!(await ensureOwner(local))) { status = ''; return; }
      const index = await readSessionsIndex();
      clients = index.clients;
      rows = sessionRows(index.sessions, index.clients);
      counts = {};
      selected = new Set([...selected].filter((id) => rows!.some((row) => row.id === id && row.stage !== 'live' && row.stage !== 'left')));
      status = `Read ${rows.length} session${rows.length === 1 ? '' : 's'}. Nothing on the site was changed.`;
      onRead();
    } catch (cause) {
      failed = true;
      status = `Could not read the sessions: ${message(cause)}`;
    } finally {
      page.busy = false;
    }
  }

  // The counts of the rows on the page, read once each (grouped: lib/setup/session-tools.js).
  $effect(() => {
    const wanted = onPage.map((row) => row.id).filter((id) => !(id in counts));
    if (wanted.length === 0) return;
    void readSessionCounts(wanted).then((found) => { counts = { ...counts, ...found }; }).catch((cause) => { status = `Could not count the sessions: ${message(cause)}`; failed = true; });
  });

  function toggle(id: string, on: boolean) {
    const next = new Set(selected);
    if (on) next.add(id); else next.delete(id);
    selected = next;
    round += 1;
    autoPreview = false;
    held = false;
  }

  async function deleteOne(id: string) {
    selected = new Set([id]);
    round += 1;
    autoPreview = true;
    held = false;
    dangerOpen = true;
    await tick();
    document.getElementById('sessions-danger')?.scrollIntoView({ block: 'start' });
    document.getElementById('sessions-danger')?.querySelector<HTMLElement>('.fold__button')?.focus();
  }

  async function countQuick() {
    if (!rows || page.busy) return;
    page.busy = true;
    quick.picked = null;
    quick.words = 'Counting...';
    try {
      const needs = quickCandidates(rows, quick.kind, today).filter((id) => !(id in counts));
      if (QUICK[quick.kind].needsCounts && needs.length) counts = { ...counts, ...(await readSessionCounts(needs)) };
      const picked = quickMatch(rows, counts, { kind: quick.kind, years: quick.years, date: quick.date || undefined, today });
      const sum = (key: keyof Counts) => picked.reduce((total, id) => total + Number(counts[id]?.[key] ?? 0), 0);
      const counted = picked.every((id) => counts[id]);
      quick.picked = picked;
      quick.words = picked.length === 0 ? 'No session matches.'
        : `${plural(picked.length, 'session')} match${picked.length === 1 ? 'es' : ''}${counted ? `: ${plural(sum('ipads'), 'iPad')}, ${plural(sum('codes'), 'guest code')}, ${sum('answered')} with answers` : ''}. Nothing is selected yet.`;
    } catch (cause) {
      quick.words = `Could not count: ${message(cause)}`;
    } finally {
      page.busy = false;
    }
  }

  function selectQuick() {
    if (!quick.picked) return;
    selected = new Set(quick.picked);
    round += 1;
    autoPreview = false;
    held = false;
    dangerOpen = true;
    quick.words = `${quick.picked.length} selected.`;
  }

  async function finished(outcome: { state: string }) {
    if (outcome.state === 'done' || outcome.state === 'stopped' || outcome.state === 'refused') {
      const kept = selected;
      held = true;
      await load();
      selected = new Set([...kept].filter((id) => rows?.some((row) => row.id === id)));
    }
  }
</script>

<SetupCard id="sessions-heading" title="Sessions" lead="Every session of every client: find the ones to clean up, and delete their data.">
  {#if gateNow.words}
    <SetupStatus text={gateNow.words} kind="error" role="none" testid="manage-refused" />
  {/if}
  <div class="setup-actions">
    <button class="btn btn--primary" type="button" onclick={() => void load()} disabled={!allowed || page.busy} data-testid="sessions-read">{rows ? 'Read again' : 'Read sessions'}</button>
  </div>
  <SetupStatus kind={failed ? 'error' : 'info'} text={status} testid="sessions-status" />

  {#if rows}
    <div class="setup-filters" role="search" aria-label="Find sessions">
      <label>Search <input class="setup-filters__search" type="search" bind:value={filters.search} oninput={() => { at = 1; }} placeholder="Client, title or day" /></label>
      <label>Client
        <Select size={36} wide={false} bind:value={filters.clientId} options={[{ value: '', label: 'All clients' }, ...clients.map((client) => ({ value: client.id, label: client.name || client.id }))]} onchange={() => { at = 1; }} />
      </label>
      <label>Stage
        <Select size={36} wide={false} bind:value={filters.stage} options={STAGES} onchange={() => { at = 1; }} />
      </label>
      <label>Order
        <Select size={36} wide={false} bind:value={filters.order} options={[{ value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }]} />
      </label>
    </div>

    <fieldset class="setup-quick" data-testid="sessions-quick">
      <legend>Quick filters</legend>
      <label>Pick
        <Select size={36} wide={false} bind:value={quick.kind} options={Object.entries(QUICK).map(([kind, entry]) => ({ value: kind, label: entry.label }))} onchange={() => { quick.picked = null; quick.words = ''; }} />
      </label>
      {#if quick.kind === 'older'}
        <label>Years <Select size={36} wide={false} bind:value={quick.years} options={[{ value: 1, label: '1 year' }, { value: 2, label: '2 years' }, { value: 3, label: '3 years' }]} /></label>
        <label>or before <DatePicker size={36} wide={false} bind:value={quick.date} clearable /></label>
      {/if}
      <div class="setup-actions">
        <button class="btn" type="button" onclick={() => void countQuick()} disabled={!allowed || page.busy}>Count them</button>
        {#if quick.picked?.length}<button class="btn" type="button" onclick={selectQuick} disabled={!allowed}>Select these {quick.picked.length}</button>{/if}
      </div>
      {#if quick.words}<SetupStatus text={quick.words} testid="sessions-quick-words" />{/if}
    </fieldset>

    <h3 bind:this={heading} class="setup-sessions__heading">{shown.length} of {rows.length} sessions</h3>
    {#if shown.length}
      <SessionsTable rows={onPage} {counts} {selected} {allowed} onToggle={toggle} onDelete={(id) => void deleteOne(id)} />
    {:else}
      <p>No session matches.</p>
    {/if}
    <Pager state={where} label="Pages of sessions" {heading} onPage={(next) => { at = next; }} />

    <div class="setup-actions">
      <p class="setup-selected" data-testid="sessions-selected">{selected.size} selected</p>
      {#if selected.size}<button class="btn" type="button" onclick={() => { selected = new Set(); round += 1; held = false; }}>Clear the selection</button>{/if}
      <button class="btn btn--danger" type="button" onclick={() => { dangerOpen = true; autoPreview = false; }} disabled={!allowed || selected.size === 0}>Delete selected...</button>
    </div>

    <div id="sessions-danger">
      <DangerZone bind:open={dangerOpen} summary={selected.size ? `${selected.size} selected` : ''} testid="sessions-danger">
        {#if selected.size === 0 && !held}
          <p>Tick the sessions to delete, or press Delete data... on one.</p>
        {:else}
          {#key round}
            <DestructiveAction
              what="Delete sessions" testid="sessions-delete" {allowed} auto={autoPreview}
              label={(found) => deleteLabel(found.count)} phrase={(found) => sessionsPhrase(found.count)}
              backup={(found) => backupRule({ kind: 'sessions', count: found.count })}
              preview={() => previewSessionDelete([...selected])} run={(found, control) => runSessionDelete(found, control)}
              onFinished={(outcome) => void finished(outcome)}
            />
          {/key}
        {/if}
      </DangerZone>
    </div>
  {/if}

  <LiveFixes {local} {allowed} />
</SetupCard>
