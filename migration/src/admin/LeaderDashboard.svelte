<script lang="ts" module>
  /** The view "Save this view" keeps: in this page's memory while it is open (the repository keeps nothing in the browser between page loads). */
  let savedView: Record<string, unknown> | null = null;
</script>

<script lang="ts">
  import { onMount, tick, type Snippet } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { errorText } from '../lib/admin/session-notice.js';
  import { focusHeading } from '../lib/common/focus.js';
  import { PER_PAGE, pageRows, pagerState } from '../lib/common/paging.js';
  import Pager from './ui/Pager.svelte';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import { createLoader } from '../lib/admin/loader.svelte.js';
  import { can, canView } from '../lib/access/can.js';
  import { readDashboard, rebuildSummaries } from '../lib/admin/session-summaries.js';
  import { BASELINES } from '../lib/results/index-math.js';
  import Icon from './Icon.svelte';
  import PageHead from './ui/PageHead.svelte';
  import { SPANS, dashboardFileName, dashboardOf, defaultFilters, emptyStateOf, filterOptions, rebuildQuestion, reportCsv, shiftWords } from '../lib/results/dashboard-model.js';
  import { METRICS } from '../lib/results/metric-words.js';
  import { readQueries, reachOf, sessionsFor } from '../lib/access/scope.js';
  import ClientTagChips from './ClientTagChips.svelte';
  import MetricInfo from './MetricInfo.svelte';
  import ReportExports from './ReportExports.svelte';
  import ReportingSettings from './ReportingSettings.svelte';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';

  // The Leadership dashboard (Prompt 21, Phase 5; wireframe board 9): Results as a leader's view, from the sessions' summaries (PMSSessionSummary), never
  // every answer. The person sees only their scope: the clients they hold, or every client for their period (lib/admin/session-summaries.js); a Producer sees
  // the same, limited to their clients. Every figure is lib/results/dashboard-model.js's, its words lib/results/metric-words.js's. "Save this view" keeps the
  // filters while the page is open, across its tabs (ASSUMED: nothing is kept between page loads, scripts/test-participant-storage.js; a view kept across
  // visits needs a place of its own, docs/history/RELEASE-21E.md).
  // Hide names is Results' one switch (ResultsTab), shared with Sessions and every export; it rides in the saved view.
  // Prompt 56, Phase 5 (design pages 59 to 62): the filters are a row (a Filters button, the choices as a line, a "Names hidden" chip) over a
  // panel whose choices wait for "Apply filters" (`draft` is what the panel shows, `filters` what the figures use); the headline is drawn in a
  // green wash under the period; Comments is a card of its own; Rebuild asks in ui/ConfirmDialog; Reporting settings is a dialog.
  // Prompt 22: a Super admin opens Reporting settings from here (the fiscal-year start month and the minimum sample); the figures are read again after.
  let { access = null, onToast, hideNames = false, onHideNames = () => {}, viewSwitch }: {
    access?: any;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
    hideNames?: boolean;
    onHideNames?: (on: boolean) => void;
    /** ResultsTab's Dashboard and Sessions switch, drawn in this title row (Prompt 39). */
    viewSwitch?: Snippet;
  } = $props();

  type Filters = ReturnType<typeof defaultFilters>;
  let summaries = $state<any[]>([]);
  let clients = $state<any[]>([]);
  let startMonth = $state(6);
  let minSample = $state<number | null>(null);
  let filters = $state<Filters>(defaultFilters());
  /** What the Filters panel shows: it becomes `filters` on Apply filters. */
  let draft = $state<Filters>(defaultFilters());
  const dirty = $derived(JSON.stringify(draft) !== JSON.stringify(filters));
  /** Rebuild summaries asks first. */
  let asking = $state(false);
  /** Comments: three first, the rest on "View more comments". */
  let allQuotes = $state(false);
  const FIRST_QUOTES = 3;
  let open = $state<string[]>([]);
  let rebuilding = $state('');
  let missing = $state<string[]>([]);
  let heading = $state<HTMLElement>();
  let settingsOpen = $state(false);

  /** A role without results.names never sees a guest's name (decision B); before there were roles, the PIN's admin does. */
  const mayName = $derived(!access || canView(access, 'results.names', {}));
  /** Rebuild writes summaries: a person who may run sessions (a Producer, a Super admin, the PIN's admin). */
  const mayRebuild = $derived(!access || canView(access, 'events.run', {}));
  /** Reporting settings: a Super admin's alone (settings.manage). */
  const maySettings = $derived(Boolean(access) && can(access, 'settings.manage', {}));
  const clientById = $derived(new Map(clients.map((client) => [client.id, client])));
  const board = $derived(dashboardOf({ summaries, clients, filters: { ...filters, hideNames }, startMonth, minSample, mayName }));
  const options = $derived(filterOptions(summaries, clients));
  /** The filters' row, as a line of what is applied now: the period, the clients, the comparison, the minimum sample, and any other filter set. */
  /** No client, session or period given (nothing is read), or no summary yet: said instead of the filters and figures (Prompt 21, Phase 6). */
  const reach = $derived(access ? reachOf(access) : null);
  const empty = $derived(emptyStateOf({ reach, summaries, waiting: mayRebuild ? missing.length : 0 }));
  const shownClients = $derived([...clients].filter((client) => summaries.some((each) => each.clientId === client.id)).sort((a, b) => String(a.name).localeCompare(String(b.name))));
  const filterLine = $derived([
    board.window.words,
    filters.clientIds.length ? `${filters.clientIds.length} ${filters.clientIds.length === 1 ? 'client' : 'clients'}` : 'All clients',
    `Compare: ${filters.compare === 'client' ? (shownClients.find((each) => each.id === filters.compareClient)?.name ?? 'a client') : (BASELINES.find((each) => each.id === filters.compare)?.label ?? '').toLowerCase()}`,
    `Minimum sample: ${filters.minSample ?? board.minSample}`,
    ...(filters.industry || filters.region || filters.facilitator || filters.kind || filters.group ? ['More filters set'] : []),
  ]);
  const years = $derived([...new Set([...options.years, filters.year, draft.year])].sort());
  let clientPage = $state(1);
  let clientsHeading = $state<HTMLElement>();
  const clientPager = $derived(pagerState({ total: board.byClient.length, pageSize: PER_PAGE.dashboardClients, page: clientPage }));
  const scaleTop = $derived(Math.max(150, ...board.byClient.map((row) => Math.ceil((row.index ?? 0) / 10) * 10)));
  const tile = (id: string) => board.tiles.find((each) => each.id === id);
  const whole = (value: number | null | undefined) => (value === null || value === undefined ? '' : String(Math.round(value)));
  const quarterWords = (period: string) => period.replace('-', ' ');

  function restore(): Filters | null {
    return savedView ? { ...defaultFilters({ startMonth }), ...savedView } as Filters : null;
  }

  /** The ended sessions the person may run that have no summary yet: what Rebuild would write. */
  async function sessionsWithout(have: any[]) {
    const reach = access ? reachOf(access) : null;
    const queries = reach ? readQueries(reach, 'sessions') : [{ list: 'sessions' }];
    const rows = queries.length ? (await dataService.readLists(queries)).flat() as any[] : [];
    const mine = (access ? sessionsFor(access, rows) : rows).filter((session: any) => session.status === 'completed' && (!access || can(access, 'events.run', { clientId: session.clientId, sessionId: session.id, date: session.date })));
    const known = new Set(have.map((each) => each.id));
    return mine.map((session: any) => session.id).filter((id: string) => !known.has(id));
  }

  async function rebuild() {
    if (rebuilding || !missing.length) return;
    asking = false;
    rebuilding = 'Starting...';
    try {
      const result = await rebuildSummaries(missing, { writtenBy: access?.person?.name ?? '', startMonth, onProgress: (done, of) => { rebuilding = `Rebuilt ${done} of ${of}...`; } });
      onToast(result.failed.length ? `${result.written} summaries written; ${result.failed.length} could not be` : `${result.written} summaries written`, result.failed.length ? 'error' : 'success');
    } catch (cause) {
      onToast(errorText(cause, 'Could not rebuild the summaries.'), 'error');
    } finally {
      rebuilding = '';
    }
    await loader.load();
  }

  function saveView() {
    savedView = JSON.parse(JSON.stringify({ ...filters, hideNames }));
    onToast('This view is kept while this page is open', 'success');
  }

  function reset() {
    filters = defaultFilters({ startMonth });
    draft = { ...filters };
    onHideNames(filters.hideNames);
    savedView = null;
    void tick().then(() => focusHeading(heading));
  }

  function exportReport() {
    const blob = new Blob([`﻿${reportCsv(board)}`], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = dashboardFileName(board.window.words);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function setSpan(span: string) {
    draft = { ...draft, span, ...(span.startsWith('q') ? { period: `${draft.year}-Q${span.slice(1)}` } : {}) };
  }

  function toggleClient(id: string, on: boolean) {
    draft = { ...draft, clientIds: on ? [...draft.clientIds, id] : draft.clientIds.filter((each) => each !== id) };
  }

  /** Apply filters: the figures follow the panel's choices. */
  function apply() {
    filters = { ...draft };
    clientPage = 1;
  }

  function toggleRow(id: string) {
    open = open.includes(id) ? open.filter((each) => each !== id) : [...open, id];
  }

  function closeSettings() {
    settingsOpen = false;
    void tick().then(() => document.getElementById('dash-settings')?.focus());
  }

  // (A reload, after Rebuild or a change of the reporting settings, shows the loading face again: load(), not refresh().)
  const loader = createLoader({
    read: async () => {
      if (emptyStateOf({ reach, summaries: [] })?.kind === 'no-scope') return null;
      const settings = await dataService.getAppSettings().catch(() => null) as { fiscalYearStartMonth?: number | null; minSample?: number | null } | null;
      const month = Number(settings?.fiscalYearStartMonth);
      startMonth = Number.isInteger(month) && month >= 1 && month <= 12 ? month : 6; // (ASSUMED June until the manager confirms it)
      minSample = Number(settings?.minSample) > 0 ? Number(settings?.minSample) : null;
      const read = await readDashboard(access, { startMonth });
      return { read, missing: mayRebuild ? await sessionsWithout(read.summaries) : null };
    },
    adopt: (data) => {
      if (!data) return;
      summaries = data.read.summaries;
      clients = data.read.clients;
      if (data.missing) missing = data.missing;
    },
    isEmpty: (data) => data !== null && data.read.summaries.length === 0,
    words: 'Could not load the dashboard.',
    done: () => { const saved = restore(); filters = saved ?? defaultFilters({ startMonth }); draft = { ...filters }; if (saved) onHideNames(Boolean(saved.hideNames)); },
  });
  onMount(() => {
    void tick().then(() => focusHeading(heading));
  });
</script>

{#if settingsOpen}<ReportingSettings {access} onBack={closeSettings} onSaved={() => void loader.load()} {onToast} />{/if}
{#if asking}
  <ConfirmDialog title="Rebuild summaries?" lead={rebuildQuestion(missing.length)} confirmLabel="Rebuild summaries" onConfirm={() => void rebuild()} onCancel={() => { asking = false; }} />
{/if}
<section class="panel dash" aria-busy={loader.loading || Boolean(rebuilding)} aria-labelledby="dash-title">
  <!-- (Design page 59: the view switch on its own row; the title, its line, and the actions, Export last and primary.) -->
  <div class="dash__views">{@render viewSwitch?.()}</div>
  <PageHead id="dash-title" eyebrow="Session reporting" title="Leadership dashboard" focusable bind:heading
    description="Based on summaries from ended sessions. Saved views last only while this page is open.">
    {#snippet actions()}
    <div class="dash__actions">
      <button class="btn btn--small" type="button" onclick={saveView}>Save this view</button>
      <button class="btn btn--small" type="button" onclick={reset}>Reset</button>
      {#if maySettings}<button class="btn btn--small" id="dash-settings" type="button" aria-haspopup="dialog" onclick={() => { settingsOpen = true; }}>Reporting settings</button>{/if}
      <button class="btn btn--small btn--primary" type="button" onclick={exportReport} disabled={board.empty}>Export report (CSV)</button>
    </div>
    {/snippet}
  </PageHead>

  <AsyncPanel {loader}>
  {#snippet skeleton()}<p role="status">Loading the dashboard...</p>{/snippet}
  {#snippet content()}
    {#if mayRebuild && missing.length}
      <div class="dash__rebuild" role="status" data-testid="dash-rebuild">
        <p><strong>{missing.length} ended {missing.length === 1 ? 'session is' : 'sessions are'} missing {missing.length === 1 ? 'its summary' : 'summaries'}</strong><span>{missing.length === 1 ? 'It is' : 'They are'} not included in this dashboard yet.</span></p>
        <button class="btn btn--small" type="button" aria-haspopup="dialog" onclick={() => { asking = true; }} disabled={Boolean(rebuilding)}>{rebuilding || 'Rebuild summaries'}</button>
      </div>
    {/if}
    {#if empty}
      <div class="dash__empty" role="status"><h3>{empty.title}</h3><p>{empty.line}</p></div>
    {:else}

    <!-- (Prompt 38: the filters fold behind one Filters button, with a line of what they are now. Prompt 56: the row and the panel as drawn;
         the panel's choices wait for Apply filters.) -->
    <details class="adm-card dash__fold" data-testid="dash-filters">
      <summary><span class="dash__fold-button"><Icon name="sliders" size={16} />Filters<Icon name="chevron-down" size={16} /></span><span class="dash__line" data-testid="dash-filter-line">{#each filterLine as part (part)}<span>{part}</span>{/each}</span>{#if hideNames}<span class="chip chip--ok dash__hidden">Names hidden</span>{/if}</summary>
    <form class="dash__filters" aria-label="Filters" onsubmit={(event) => { event.preventDefault(); apply(); }}>
      <label class="dash__field"><span>Period</span>
        <select value={draft.span} onchange={(event) => setSpan((event.currentTarget as HTMLSelectElement).value)}>
          {#each SPANS as span (span.id)}<option value={span.id}>{span.label}</option>{/each}
        </select>
        <small>FY, Q1 to Q4, month, or custom dates</small>
      </label>
      <label class="dash__field"><span>Fiscal year</span>
        <select value={draft.year} onchange={(event) => { const year = (event.currentTarget as HTMLSelectElement).value; draft = { ...draft, year, period: draft.span.startsWith('q') ? `${year}-Q${draft.span.slice(1)}` : year }; }}>
          {#each years as year (year)}<option value={year}>{year}</option>{/each}
        </select>
      </label>
      {#if draft.span === 'month'}
        <label class="dash__field"><span>Month</span><input type="month" value={draft.month} onchange={(event) => { draft = { ...draft, month: (event.currentTarget as HTMLInputElement).value }; }} /></label>
      {:else if draft.span === 'custom'}
        <label class="dash__field"><span>From</span><input type="date" value={draft.from} onchange={(event) => { draft = { ...draft, from: (event.currentTarget as HTMLInputElement).value }; }} /></label>
        <label class="dash__field"><span>To</span><input type="date" value={draft.to} onchange={(event) => { draft = { ...draft, to: (event.currentTarget as HTMLInputElement).value }; }} /></label>
      {/if}
      <label class="dash__field"><span>Compare with</span>
        <select value={draft.compare} onchange={(event) => { draft = { ...draft, compare: (event.currentTarget as HTMLSelectElement).value }; }}>
          {#each BASELINES as baseline (baseline.id)}<option value={baseline.id}>{baseline.label}</option>{/each}
        </select>
      </label>
      {#if draft.compare === 'client'}
        <label class="dash__field"><span>Client to compare with</span>
          <select value={draft.compareClient} onchange={(event) => { draft = { ...draft, compareClient: (event.currentTarget as HTMLSelectElement).value }; }}>
            <option value="">Choose a client</option>
            {#each shownClients as client (client.id)}<option value={client.id}>{client.name}</option>{/each}
          </select>
        </label>
      {/if}
      <details class="dash__more dash__field">
        <summary>Clients{draft.clientIds.length ? ` (${draft.clientIds.length} chosen)` : ' (all)'}</summary>
        <fieldset class="dash__group"><legend class="dash__quiet">Clients</legend>
          {#each shownClients as client (client.id)}
            <label class="choice"><input type="checkbox" checked={draft.clientIds.includes(client.id)} onchange={(event) => toggleClient(client.id, (event.currentTarget as HTMLInputElement).checked)} /><span>{client.name}</span></label>
          {/each}
        </fieldset>
      </details>
      <label class="dash__field"><span>Industry</span>
        <select value={draft.industry} onchange={(event) => { draft = { ...draft, industry: (event.currentTarget as HTMLSelectElement).value }; }}>
          <option value="">All industries</option>
          {#each options.industries as industry (industry)}<option value={industry}>{industry}</option>{/each}
        </select>
      </label>
      <label class="dash__field"><span>Region</span>
        <select value={draft.region} onchange={(event) => { draft = { ...draft, region: (event.currentTarget as HTMLSelectElement).value }; }}>
          <option value="">All regions</option>
          {#each options.regions as region (region)}<option value={region}>{region}</option>{/each}
        </select>
      </label>
      <label class="dash__field"><span>Facilitator</span>
        <select value={draft.facilitator} onchange={(event) => { draft = { ...draft, facilitator: (event.currentTarget as HTMLSelectElement).value }; }}>
          <option value="">All facilitators</option>
          {#each options.facilitators as name (name)}<option value={name}>{name}</option>{/each}
        </select>
      </label>
      <label class="dash__field"><span>Activity type</span>
        <select value={draft.kind} onchange={(event) => { draft = { ...draft, kind: (event.currentTarget as HTMLSelectElement).value }; }}>
          <option value="">All activity types</option>
          {#each options.kinds as kind (kind.id)}<option value={kind.id}>{kind.label}</option>{/each}
        </select>
      </label>
      <label class="dash__field"><span>Guest group</span>
        <select value={draft.group} onchange={(event) => { draft = { ...draft, group: (event.currentTarget as HTMLSelectElement).value }; }}>
          <option value="">All guest groups</option>
          {#each options.groups as group (group)}<option value={group}>{group}</option>{/each}
        </select>
      </label>
      <label class="dash__field"><span>Minimum sample</span>
        <input type="number" min="1" max="1000" inputmode="numeric" value={draft.minSample ?? board.minSample} onchange={(event) => { const value = Number((event.currentTarget as HTMLInputElement).value); draft = { ...draft, minSample: value > 0 ? value : null }; }} />
      </label>
      {#if mayName}
        <div class="dash__field"><span>Privacy</span>
          <label class="choice dash__privacy"><input type="checkbox" checked={hideNames} disabled={!mayName} onchange={(event) => onHideNames((event.currentTarget as HTMLInputElement).checked)} /><span>Hide names</span></label>
        </div>
      {/if}
      <div class="dash__apply"><span class="muted">Guest aliases apply to the dashboard and its export.{dirty ? ' These choices are not applied yet.' : ''}</span><button class="btn btn--small btn--primary" type="submit" disabled={!dirty}>Apply filters</button></div>
    </form>
    </details>

    <!-- (Design page 59: the period's eyebrow over the headline, in the green wash. The sentence is lib/results/dashboard-model.js's.) -->
    <div class="dash__snapshot"><p class="page-eyebrow">{board.window.words} snapshot</p>
    <p class="dash__headline" aria-live="polite">{board.headline}</p></div>

    {#if !board.empty}
      <ul class="adm-card dash__tiles dash__tiles--strip" aria-label="Key figures">
        {#each board.tiles as each (each.id)}
          <li class="dash__tile">
            <span class="dash__tile-name">{METRICS[each.id].label}<MetricInfo id={each.id} /></span>
            <span class="dash__tile-value" class:dash__tile-value--none={'value' in each && each.value === null}>{each.text}</span>
            {#if each.low}<span class="chip chip--warn">Low sample (n = {each.n})</span>{/if}
          </li>
        {/each}
      </ul>

      <div class="dash__pair">
      <div class="dash__grid dash__charts">
        <section class="card dash__card" aria-labelledby="dash-by-client">
          <h3 id="dash-by-client">Confidence index and shift by client<MetricInfo id="client-index" /></h3>
          <p class="muted">Against {filters.compare === 'all' ? 'the all-client average' : BASELINES.find((each) => each.id === filters.compare)?.label.toLowerCase()}: the line is 100.</p>
          <p class="dash__shift-head">Under each bar: the shift<MetricInfo id="confidence-shift" /> and moved to confident<MetricInfo id="moved" />, which are not compared with the baseline.</p>
          <ul class="dash__bars">
            {#each board.byClient as row (row.clientId)}
              {@const said = shiftWords(row, row.guests)}
              <li class="dash__bar-row">
                <span class="dash__bar-label">{row.name}</span>
                <span class="dash__bar-track" class:dash__bar-track--none={row.index === null} aria-hidden="true">
                  <span class="dash__bar" style:width="{Math.min(100, ((row.index ?? 0) / scaleTop) * 100)}%"></span>
                  <span class="dash__bar-line" style:left="{(100 / scaleTop) * 100}%"></span>
                </span>
                <span class="dash__bar-value">{row.index === null ? 'Not measured' : whole(row.index)}{row.low ? ' (low sample)' : ''}</span>
                <span class="dash__shift" data-testid="client-shift">
                  <span>{said.shift}{#if row.shiftLow} <span class="chip chip--warn">Low sample (n = {row.shift.n})</span>{/if}</span>
                  {#if said.moved}<span>{said.moved}{#if row.movedLow} <span class="chip chip--warn">Low sample (n = {row.moved.started})</span>{/if}</span>{/if}
                  <span>{said.answered}</span>
                </span>
              </li>
            {/each}
          </ul>
        </section>

        <section class="card dash__card" aria-labelledby="dash-trend">
          <h3 id="dash-trend">{METRICS.trend.label}<MetricInfo id="trend" /></h3>
          <ul class="dash__bars">
            {#each board.trend as row (row.period)}
              <li class="dash__bar-row">
                <span class="dash__bar-label">{quarterWords(row.period)}</span>
                <span class="dash__bar-track" aria-hidden="true">
                  <span class="dash__bar" style:width="{Math.min(100, ((row.index ?? 0) / 150) * 100)}%"></span>
                  <span class="dash__bar-line" style:left="{(100 / 150) * 100}%"></span>
                </span>
                <span class="dash__bar-value">{row.index === null ? 'No sessions' : whole(row.index)}{row.low ? ' (low sample)' : ''}</span>
              </li>
            {/each}
          </ul>
        </section>
      </div>

      <section class="card dash__card" aria-labelledby="dash-clients">
        <h3 id="dash-clients" bind:this={clientsHeading} tabindex="-1">By client</h3>
        <div class="dash__rows" role="list">
          {#each pageRows(board.byClient, clientPager) as row (row.clientId)}
            {@const expanded = open.includes(row.clientId)}
            {@const said = shiftWords(row, row.guests)}
            <div class="dash__client" role="listitem">
              <div class="dash__client-head">
                <button class="btn btn--small dash__arrow" type="button" aria-expanded={expanded} aria-controls="dash-sessions-{row.clientId}" onclick={() => toggleRow(row.clientId)}>
                  <span aria-hidden="true">{expanded ? '▾' : '▸'}</span><span class="dash__sr">{expanded ? 'Hide' : 'Show'} the sessions of</span> {row.name}
                </button>
                {#if clientById.get(row.clientId)}<ClientTagChips client={clientById.get(row.clientId)} />{/if}
                <span>{row.sessions.length} {row.sessions.length === 1 ? 'session' : 'sessions'}, {row.guests} guests</span>
                <span>Index {row.index === null ? 'not measured' : whole(row.index)}{row.low ? ' (low sample)' : ''}</span>
                <span>Change {row.change === null ? 'none to compare' : `${row.change > 0 ? '+' : ''}${whole(row.change)}`}<MetricInfo id="change" /></span>
                <span class="dash__shift dash__shift--row">
                  <span>{said.shift}{#if row.shiftLow} <span class="chip chip--warn">Low sample (n = {row.shift.n})</span>{/if}</span>
                  {#if said.moved}<span>{said.moved}{#if row.movedLow} <span class="chip chip--warn">Low sample (n = {row.moved.started})</span>{/if}</span>{/if}
                  <span>{said.answered}</span>
                </span>
              </div>
              {#if expanded}
                <ul class="dash__sessions" id="dash-sessions-{row.clientId}" aria-label="Sessions of {row.name}">
                  {#each row.sessions as each (each.id)}
                    {@const told = shiftWords(each, each.guests)}
                    <li class="dash__session">
                      <span class="dash__session-name">{each.label}</span>
                      <span>{each.guests} guests, {each.completed} finished</span>
                      <span>Session index {each.index === null ? 'not measured' : whole(each.index)}{each.low ? ' (low sample)' : ''}<MetricInfo id="session-index" /></span>
                      <span class="dash__shift">
                        <span>{told.shift}{#if each.shiftLow} <span class="chip chip--warn">Low sample (n = {each.shift.n})</span>{/if}</span>
                        {#if told.moved}<span>{told.moved}{#if each.movedLow} <span class="chip chip--warn">Low sample (n = {each.moved.started})</span>{/if}</span>{/if}
                        <span>{told.answered}</span>
                      </span>
                      {#if !access || can(access, 'results.export', { clientId: row.clientId, sessionId: each.id, date: each.date })}<ReportExports trigger sessionId={each.id} clientName={row.name} {hideNames} {onToast} />{/if}
                    </li>
                  {/each}
                </ul>
              {/if}
            </div>
          {/each}
        </div>
        <Pager state={clientPager} label="Pages of clients" heading={clientsHeading} onPage={(next) => { clientPage = next; }} />
      </section>
      </div>

      <div class="dash__grid">
        <section class="card dash__card" aria-labelledby="dash-priority">
          <h3 id="dash-priority">{METRICS['priority-index'].label}<MetricInfo id="priority-index" /></h3>
          {#if board.priority.length === 0}<p class="muted">No poll or ranking was answered in these sessions.</p>
          {:else}
            <ul class="dash__list">
              {#each board.priority as row (row.label)}
                <li><strong>{row.label}</strong>: first for {whole(row.share)}% here, {whole(row.baseShare)}% in the baseline. Index {row.index === null ? 'none' : whole(row.index)}{row.low ? ' (low sample)' : ''}</li>
              {/each}
            </ul>
          {/if}
        </section>

        <section class="card dash__card" aria-labelledby="dash-steps">
          <h3 id="dash-steps">{METRICS.distribution.label}<MetricInfo id="distribution" /></h3>
          {#if !board.distribution}<p class="muted">The confidence check was not asked in these sessions.</p>
          {:else}
            {#each [['Before', board.distribution.before, board.distribution.beforeCount], ['After', board.distribution.after, board.distribution.afterCount]] as [side, steps, count] (side)}
              <p class="dash__steps-name">{side} ({count} answers)</p>
              <ul class="dash__bars">
                {#each steps as value, at (at)}
                  <li class="dash__bar-row">
                    <span class="dash__bar-label">Step {at + 1}</span>
                    <span class="dash__bar-track" aria-hidden="true"><span class="dash__bar dash__bar--{side === 'After' ? 'after' : 'before'}" style:width="{value}%"></span></span>
                    <span class="dash__bar-value">{whole(value)}%</span>
                  </li>
                {/each}
              </ul>
            {/each}
          {/if}
        </section>
      </div>

      {#if board.aop}
        <section class="card dash__card" aria-labelledby="dash-aop" data-testid="dash-aop">
          <h3 id="dash-aop">Art of the Possible</h3>
          <ul class="dash__tiles" aria-label="Art of the Possible figures">
            {#each board.aop.tiles as each (each.id)}
              <li class="dash__tile">
                <span class="dash__tile-name">{METRICS[each.id].label}<MetricInfo id={each.id} /></span>
                <span class="dash__tile-value">{each.text}</span>
                {#if each.low}<span class="muted small">Low sample (n = {each.n})</span>{/if}
              </li>
            {/each}
          </ul>
          <div class="dash__table">
            <table class="dash__grid">
              <caption class="dash__sr">Art of the Possible by client</caption>
              <thead><tr><th scope="col">Client</th><th scope="col">Top sub-process</th><th scope="col">People in High band<MetricInfo id="aop-people-high" /></th><th scope="col">Share<MetricInfo id="aop-share" /></th><th scope="col">Index<MetricInfo id="aop-index" /></th></tr></thead>
              <tbody>
                {#each board.aop.byClient as row (row.clientId)}
                  <tr><th scope="row">{row.name}{#if row.low} <span class="muted small">Low sample (n = {row.respondents})</span>{/if}</th><td>{row.top}</td><td>{row.fteHigh} of {row.fteInScope}</td><td>{row.shareText}</td><td>{row.indexText}</td></tr>
                {/each}
              </tbody>
            </table>
          </div>
          {#if board.aop.criteria.length > 0}
            <p class="muted small">Average rating of each criterion, out of 3: {board.aop.criteria.map((each) => `${each.label} ${each.mean === null ? 'none' : each.mean.toFixed(1)}`).join(', ')}.</p>
          {/if}
          {#if board.aop.waiting > 0}<p class="muted small" data-testid="dash-aop-waiting">{board.aop.waiting} {board.aop.waiting === 1 ? 'session' : 'sessions'} in view {board.aop.waiting === 1 ? 'has' : 'have'} no Art of the Possible figures. A session ended before this version has none until Rebuild summaries.</p>{/if}
        </section>
      {/if}

      <div class="dash__grid">
      <section class="card dash__card" aria-labelledby="dash-themes">
        <h3 id="dash-themes">{METRICS.themes.label}<MetricInfo id="themes" /></h3>
        {#if board.themes.length === 0}<p class="muted">No Survey feedback was written in these sessions.</p>
        {:else}
          <p class="muted">Frequently used words in survey comments.</p>
          <ul class="dash__themes">{#each board.themes as theme (theme.word)}<li>{theme.word} <span class="muted">({theme.count})</span></li>{/each}</ul>
        {/if}
      </section>
      <!-- (Design page 59: the comments are a card of their own; three first, the rest of what was read on "View more comments".) -->
      <section class="card dash__card" aria-labelledby="dash-comments" data-testid="dash-comments">
        <h3 id="dash-comments">Comments</h3>
        {#if board.quotes.length === 0}<p class="muted">No Survey feedback was written in these sessions.</p>
        {:else}
          <p class="muted">Survey responses · {hideNames || !mayName ? 'names hidden' : 'names shown'}</p>
          <ul class="dash__quotes" aria-label="Comments">
            {#each allQuotes ? board.quotes : board.quotes.slice(0, FIRST_QUOTES) as quote, at (at)}<li>"{quote.text}" <span class="muted">{quote.name}</span></li>{/each}
          </ul>
          {#if board.quotes.length > FIRST_QUOTES}<div><button class="btn btn--small" type="button" aria-expanded={allQuotes} onclick={() => { allQuotes = !allQuotes; }}>{allQuotes ? 'View fewer comments' : 'View more comments'}</button></div>{/if}
        {/if}
      </section>
      </div>

      <!-- (Design page 62: how each key figure is worked out, in the words behind its i mark. No worked example is added: Q11.) -->
      <section class="card dash__card" aria-labelledby="dash-how" data-testid="dash-how">
        <h3 id="dash-how">How the key figures are calculated</h3>
        <dl class="dash__how">
          {#each board.tiles as each (each.id)}<div><dt>{METRICS[each.id].label}</dt><dd>{METRICS[each.id].formula}</dd><dd class="muted">{METRICS[each.id].meaning}</dd></div>{/each}
        </dl>
      </section>
    {/if}
    {/if}
  {/snippet}
  </AsyncPanel>
</section>

<style>
  .dash__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  .dash__views {
    display: flex;
    margin-bottom: var(--adm-s4);
  }

  /* (Design page 59) The filters' row: a Filters button, what is applied now as a line with rules between, and the Names hidden chip. */
  .dash__fold {
    margin-bottom: var(--adm-s4);
    padding: var(--adm-s3) var(--adm-s4);
  }

  .dash__fold > summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--adm-s3);
    list-style: none;
    cursor: pointer;
  }

  .dash__fold > summary::-webkit-details-marker {
    display: none;
  }

  .dash__fold-button {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s2);
    min-height: var(--adm-control-h);
    padding: 0 var(--adm-s3);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
  }

  .dash__fold[open] .dash__fold-button :global(.icon:last-child) {
    transform: rotate(180deg);
  }

  .dash__line {
    display: flex;
    flex: 1 1 12rem;
    flex-wrap: wrap;
    gap: var(--adm-s1) 0;
    font-size: var(--adm-fs-body);
  }

  .dash__line span + span {
    margin-left: var(--adm-s2);
    padding-left: var(--adm-s2);
    border-left: 1px solid var(--adm-ink);
  }

  /* (Design page 60) The panel: the fields in a grid, a line and Apply filters at its foot. */
  .dash__filters {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr));
    align-items: start;
    gap: var(--adm-s3) var(--adm-s4);
    margin: var(--adm-s4) 0 0;
    padding-top: var(--adm-s4);
    border-top: 1px solid var(--adm-line-soft);
  }

  .dash__group {
    display: grid;
    gap: var(--adm-s1);
    border: 0;
    margin: 0;
    padding: 0;
  }

  .dash__field {
    display: grid;
    gap: var(--adm-s1);
    min-width: 0;
    font-size: var(--adm-fs-body);
  }

  .dash__field > span {
    font-weight: var(--fw-semibold);
  }

  .dash__field small {
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-label);
  }

  .dash__quiet {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .dash__field select,
  .dash__field input:not([type='checkbox']) {
    box-sizing: border-box;
    width: 100%;
    min-height: var(--adm-control-h);
    padding: 0 var(--adm-s3);
    border: 1px solid var(--adm-line-strong);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
    color: var(--adm-ink);
    font: inherit;
  }

  .dash__more > summary {
    display: flex;
    align-items: center;
    min-height: var(--adm-control-h);
    margin-top: calc(var(--adm-s1) + 20px);
    padding: 0 var(--adm-s3);
    border: 1px solid var(--adm-line-strong);
    border-radius: var(--adm-radius-sm);
    cursor: pointer;
  }

  .dash__privacy {
    min-height: var(--adm-control-h);
  }

  .dash__apply {
    display: flex;
    flex-wrap: wrap;
    grid-column: 1 / -1;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s3);
    padding-top: var(--adm-s3);
    border-top: 1px solid var(--adm-line-soft);
    font-size: var(--adm-fs-small);
  }

  /* The amber notice of sessions without a summary, Rebuild at its right. */
  .dash__rebuild {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s3);
    margin-bottom: var(--adm-s4);
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-warn-wash);
    color: var(--adm-warn-ink);
    font-size: var(--adm-fs-body);
  }

  .dash__rebuild p {
    display: grid;
    gap: 2px;
    margin: 0;
  }

  /* The headline, in the green wash under the period's small capitals. */
  .dash__snapshot {
    display: grid;
    gap: var(--adm-s1);
    margin-bottom: var(--adm-s4);
    padding: var(--adm-s4);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-primary-wash);
  }

  .dash__snapshot :global(.page-eyebrow) {
    margin: 0;
  }

  .dash__how {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
    gap: var(--adm-s3);
    margin: 0;
  }

  .dash__how > div {
    display: grid;
    align-content: start;
    gap: var(--adm-s1);
    padding: var(--adm-s3);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface-2);
    font-size: var(--adm-fs-body);
  }

  .dash__how dt {
    font-weight: var(--fw-semibold);
  }

  .dash__how dd {
    margin: 0;
  }

  .dash__empty {
    padding: 1.5rem;
    border: 1px dashed var(--line);
    border-radius: 12px;
  }

  .dash__empty h3 {
    margin: 0 0 0.5rem;
  }

  .dash__headline {
    margin: 0;
    font-size: var(--adm-fs-h2);
    line-height: var(--adm-lh-h2);
    font-weight: var(--fw-bold);
  }

  .dash__table {
    overflow-x: auto;
  }

  .dash__grid {
    width: 100%;
    border-collapse: collapse;
  }

  .dash__tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
    gap: var(--adm-gutter);
    margin: 0 0 var(--adm-s4);
    padding: 0;
    list-style: none;
  }

  /* (Design page 59) The six key figures: one strip, a label and its i over each figure. */
  .dash__tiles--strip {
    padding: var(--adm-s4) var(--adm-s5);
  }

  .dash__tile {
    display: grid;
    align-content: start;
    gap: var(--adm-s1);
    min-width: 0;
  }

  .dash__tile-name {
    display: flex;
    align-items: center;
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
  }

  .dash__tile-value {
    font-size: 1.75rem;
    font-weight: var(--fw-bold);
    line-height: 1.15;
  }

  /* Prompt 39: "Not measured" or "None yet" where a figure would be: muted words at the running size, so they do not shout (16 px, not the brief's
     14: CLAUDE.md rule 9). */
  .dash__tile-value--none {
    align-self: end;
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-body);
    font-weight: var(--fw-regular);
  }

  /* The six key figures on one row from 1,280 px, each a sixth. */
  @media (min-width: 1280px) {
    .dash__tiles[aria-label='Key figures'] {
      grid-template-columns: repeat(6, minmax(0, 1fr));
    }
  }

  .dash__grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 26rem), 1fr));
    gap: 1rem;
    margin-bottom: 1rem;
  }

  /* On a laptop (Prompt 32): the shift charts, one under the other, and the By client rows beside them. */
  @media (min-width: 1100px) {
    .dash__pair {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: var(--adm-gutter);
      align-items: start;
    }

    .dash__pair > .dash__charts {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
      margin-bottom: 0;
    }
  }

  .dash__card {
    margin-bottom: var(--adm-s4);
    padding: var(--adm-s5);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius);
    background: var(--adm-surface);
    box-shadow: none;
  }

  .dash__card h3 {
    display: flex;
    align-items: center;
    margin: 0 0 var(--adm-s2);
    font-size: var(--adm-fs-h2);
    line-height: var(--adm-lh-h2);
  }

  .dash__bars,
  .dash__list,
  .dash__themes,
  .dash__quotes,
  .dash__sessions {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .dash__bar-row {
    display: grid;
    grid-template-columns: minmax(6rem, 10rem) 1fr minmax(5rem, auto);
    align-items: center;
    gap: 0.75rem;
    min-height: 2.25rem;
  }

  .dash__bar-track {
    position: relative;
    height: 1.1rem;
    background: var(--viz-grid);
    border-radius: 3px;
  }

  /* Prompt 41: one colour, graph 1, 45% to full; "Not measured" is a grey track (graph 3 at 30%) with the word beside it. */
  .dash__bar {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--viz-bar, var(--viz-primary));
    border-radius: 3px;
  }

  .dash__bar-track--none {
    background: var(--viz-not-measured, var(--viz-grid));
  }

  .dash__bar--before {
    background: var(--viz-primary-tint);
  }

  .dash__bar-line {
    position: absolute;
    top: -0.3rem;
    bottom: -0.3rem;
    width: 2px;
    background: var(--viz-marker);
  }

  .dash__bar-value {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }

  .dash__shift-head {
    margin: 0 0 0.5rem;
  }

  .dash__shift--row {
    flex-basis: 100%;
    margin: 0 0 0 0.25rem;
  }

  .dash__shift {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.25rem;
    margin-bottom: 0.5rem;
    font-variant-numeric: tabular-nums;
  }

  .dash__client {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--adm-line);
  }

  .dash__client-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1.25rem;
  }

  .dash__arrow {
    min-height: 44px;
    font-weight: 700;
  }

  .dash__sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .dash__session {
    display: grid;
    gap: 0.25rem;
    margin: 0.5rem 0 0 2.5rem;
    padding: 0.5rem 0.75rem;
    border-left: 3px solid var(--viz-primary-tint);
  }

  .dash__session-name {
    font-weight: 600;
  }

  .dash__list li,
  .dash__quotes li {
    margin: 0.35rem 0;
  }

  .dash__themes {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    margin-bottom: 0.75rem;
    font-weight: 600;
  }

  .dash__steps-name {
    margin: 0.5rem 0 0.25rem;
    font-weight: 600;
  }

</style>
