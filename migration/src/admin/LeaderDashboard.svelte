<script lang="ts" module>
  /** The view "Save this view" keeps: in this page's memory while it is open (the repository keeps nothing in the browser between page loads). */
  let savedView: Record<string, unknown> | null = null;
</script>

<script lang="ts">
  import Select from './ui/Select.svelte';
  import DatePicker from './ui/DatePicker.svelte';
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
  import ResultsHead from './ResultsHead.svelte';
  import { barShare, columnShares, latestIndex } from '../lib/results/chart-geometry.js';
  import { reachKey } from '../lib/admin/results-state.svelte.js';
  import { SPANS, dashboardOf, dashboardReportFile, defaultFilters, emptyStateOf, filterOptions, rebuildQuestion, shiftWords } from '../lib/results/dashboard-model.js';
  import { METRICS } from '../lib/results/metric-words.js';
  import { readQueries, reachOf, sessionsFor } from '../lib/access/scope.js';
  import ClientTagChips from './ClientTagChips.svelte';
  import MetricInfo from './MetricInfo.svelte';
  import ReportExports from './ReportExports.svelte';
  import ReportingSettings from './ReportingSettings.svelte';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import Modal from './ui/Modal.svelte';
  import ResultsEmail from './ResultsEmail.svelte';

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
  /** (Prompt 75) The email step for the dashboard's report, offered to who may export results (results.export, anywhere: R3), and whether it is busy. */
  let emailing = $state(false);
  let emailBusy = $state(false);
  const mayEmail = $derived(Boolean(access) && can(access, 'results.export', {}));
  /** When the figures were last read (Prompt 60: the Results head's time, as on Sessions). */
  let updated = $state('');
  const stamp = () => { if (!loader.error) updated = `Updated ${new Date().toLocaleTimeString()}`; };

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
  const latestQuarter = $derived(latestIndex(board.trend, (row) => row.index));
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
    checkMissing();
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
    // (Prompt 75, Phase 1: the file is lib/results/dashboard-model.js dashboardReportFile's, which the email step sends too.)
    const file = dashboardReportFile(board);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file.blob);
    link.download = file.name;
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
  // (Prompt 59, Phase 3: the figures are drawn on the summaries and the clients. The check for ended sessions with no summary, which reads the
  // whole list of sessions, is asked for after them and never holds them back. What was read is held for the page's life under the person's
  // reach (lib/admin/list-cache.js through the loader's `key`): a return draws it at once and reads behind it; a write since makes it stale.)
  type Read = { read: Awaited<ReturnType<typeof readDashboard>>; startMonth: number; minSample: number | null } | null;
  let begun = false;
  let checked = 0;
  const loader = createLoader<Read>({
    // svelte-ignore state_referenced_locally
    key: `dashboard:${reachKey(access)}`,
    writes: () => dataService.writesSent(),
    read: async () => {
      if (emptyStateOf({ reach, summaries: [] })?.kind === 'no-scope') return null;
      const settings = await dataService.getAppSettings().catch(() => null) as { fiscalYearStartMonth?: number | null; minSample?: number | null } | null;
      const month = Number(settings?.fiscalYearStartMonth);
      const start = Number.isInteger(month) && month >= 1 && month <= 12 ? month : 6;
      // (June: Deloitte's fiscal year runs 1 June to 31 May and is named by the year it ends in (FY27 = June 2026 to May 2027); confirmed from Deloitte's
      // published FY2026 results (year ended 31 May 2026), 16 Dec 2026.)
      const read = await readDashboard(access, { startMonth: start });
      return { read, startMonth: start, minSample: Number(settings?.minSample) > 0 ? Number(settings?.minSample) : null };
    },
    adopt: (data) => {
      if (!data) return;
      startMonth = data.startMonth;
      minSample = data.minSample;
      summaries = data.read.summaries;
      clients = data.read.clients;
      if (!begun) { begun = true; const saved = restore(); filters = saved ?? defaultFilters({ startMonth }); draft = { ...filters }; if (saved) onHideNames(Boolean(saved.hideNames)); }
    },
    isEmpty: (data) => data !== null && data.read.summaries.length === 0,
    words: 'Could not load the dashboard.',
    done: () => {
      stamp();
      if (!begun) { begun = true; const saved = restore(); filters = saved ?? defaultFilters({ startMonth }); draft = { ...filters }; if (saved) onHideNames(Boolean(saved.hideNames)); }
      checkMissing();
    },
  });
  /** Refresh (the Results head): the figures read again behind those shown, then the check for sessions with no summary. */
  function refresh() {
    void loader.refresh().then(() => { stamp(); checkMissing(); });
  }
  /** The ended sessions with no summary, for those who may rebuild them: asked for once the figures are drawn, and again after a reload. */
  function checkMissing() {
    if (!mayRebuild) return;
    const mine = (checked += 1);
    void sessionsWithout(summaries).then((found) => { if (mine === checked) missing = found; }).catch(() => {});
  }
  onMount(() => {
    void tick().then(() => focusHeading(heading));
  });
</script>

{#if emailing}
  <Modal title="Email the dashboard report" width={560} testid="dash-email" busy={emailBusy} onClose={() => { emailing = false; }}>
    <ResultsEmail {access} kind="dashboard" what={board.window.words} date={new Date().toISOString().slice(0, 10)} target={{}} scope="dashboard" {onToast} onBusy={(next) => { emailBusy = next; }}
      choices={[{ key: 'report', label: 'Dashboard report (CSV)', line: 'Clients and sessions in this view. No guest names.', names: false, on: true }]} make={async () => [dashboardReportFile(board)]} />
    {#snippet actions()}<button class="btn" type="button" onclick={() => { emailing = false; }} disabled={emailBusy}>Close</button>{/snippet}
  </Modal>
{/if}
{#if settingsOpen}<ReportingSettings {access} onBack={closeSettings} onSaved={() => void loader.load().then(checkMissing)} {onToast} />{/if}
{#if asking}
  <ConfirmDialog title="Rebuild summaries?" lead={rebuildQuestion(missing.length)} confirmLabel="Rebuild summaries" onConfirm={() => void rebuild()} onCancel={() => { asking = false; }} />
{/if}
<!-- (Prompt 60, design pages 61 and 62: the head of Results over the dashboard, as over Sessions; then the view switch on its own row; then the
     dashboard's own title, its line, and its actions at the right, Export last and primary.) -->
<ResultsHead {updated} busy={loader.loading || Boolean(rebuilding)} onRefresh={refresh} />
<section class="panel dash" aria-busy={loader.loading || Boolean(rebuilding)} aria-labelledby="dash-title">
  <div class="dash__views">{@render viewSwitch?.()}</div>
  <PageHead id="dash-title" headClass="dash__head" title="Leadership dashboard" focusable bind:heading
    description="Based on summaries from ended sessions. Saved views last only while this page is open.">
    {#snippet actions()}
    <div class="dash__actions">
      <button class="btn btn--small" type="button" onclick={saveView}>Save this view</button>
      <button class="btn btn--small" type="button" onclick={reset}>Reset</button>
      {#if maySettings}<button class="btn btn--small" id="dash-settings" type="button" aria-haspopup="dialog" onclick={() => { settingsOpen = true; }}>Reporting settings</button>{/if}
      {#if mayEmail}<button class="btn btn--small" type="button" aria-haspopup="dialog" onclick={() => { emailing = true; }} disabled={board.empty} data-testid="dash-send-by-email">Send by email</button>{/if}
      <button class="btn btn--small btn--primary" type="button" onclick={exportReport} disabled={board.empty}>Export report (CSV)</button>
    </div>
    {/snippet}
  </PageHead>

  <AsyncPanel {loader}>
  {#snippet skeleton()}<p role="status">Loading the dashboard...</p>{/snippet}
  {#snippet content()}
    {#if empty}
      {@render rebuildNotice()}
      <div class="dash__empty" role="status"><h3>{empty.title}</h3><p>{empty.line}</p></div>
    {:else}

    <!-- (Prompt 38: the filters fold behind one Filters button, with a line of what they are now. Prompt 56: the row and the panel as drawn;
         the panel's choices wait for Apply filters.) -->
    <details class="adm-card dash__fold" data-testid="dash-filters">
      <summary><span class="dash__fold-button"><Icon name="sliders" size={16} />Filters<Icon name="chevron-down" size={16} /></span><span class="dash__line" data-testid="dash-filter-line">{#each filterLine as part (part)}<span>{part}</span>{/each}</span>{#if hideNames}<span class="chip chip--ok dash__hidden">Names hidden</span>{/if}</summary>
    <form class="dash__filters" aria-label="Filters" onsubmit={(event) => { event.preventDefault(); apply(); }}>
      <label class="dash__field"><span>Period</span>
        <Select size={36} value={draft.span} options={SPANS.map((span) => ({ value: span.id, label: span.label }))} onchange={(value) => setSpan(value)} />
        <small>FY, Q1 to Q4, month, or custom dates</small>
      </label>
      <label class="dash__field"><span>Fiscal year</span>
        <Select size={36} value={draft.year} options={years.map((year) => ({ value: year, label: String(year) }))} onchange={(year) => { draft = { ...draft, year, period: draft.span.startsWith('q') ? `${year}-Q${draft.span.slice(1)}` : year }; }} />
      </label>
      {#if draft.span === 'month'}
        <label class="dash__field"><span>Month</span><input type="month" value={draft.month} onchange={(event) => { draft = { ...draft, month: (event.currentTarget as HTMLInputElement).value }; }} /></label>
      {:else if draft.span === 'custom'}
        <label class="dash__field"><span>From</span><DatePicker size={36} value={draft.from} max={draft.to} clearable onchange={(from) => { draft = { ...draft, from }; }} /></label>
        <label class="dash__field"><span>To</span><DatePicker size={36} value={draft.to} min={draft.from} clearable onchange={(to) => { draft = { ...draft, to }; }} /></label>
      {/if}
      <label class="dash__field"><span>Compare with</span>
        <Select size={36} value={draft.compare} options={BASELINES.map((baseline) => ({ value: baseline.id, label: baseline.label }))} onchange={(compare) => { draft = { ...draft, compare }; }} />
      </label>
      {#if draft.compare === 'client'}
        <label class="dash__field"><span>Client to compare with</span>
          <Select size={36} value={draft.compareClient} options={[{ value: '', label: 'Choose a client', hint: true }, ...shownClients.map((client) => ({ value: client.id, label: client.name }))]} onchange={(compareClient) => { draft = { ...draft, compareClient }; }} />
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
        <Select size={36} value={draft.industry} options={[{ value: '', label: 'All industries' }, ...options.industries.map((industry) => ({ value: industry, label: industry }))]} onchange={(industry) => { draft = { ...draft, industry }; }} />
      </label>
      <label class="dash__field"><span>Region</span>
        <Select size={36} value={draft.region} options={[{ value: '', label: 'All regions' }, ...options.regions.map((region) => ({ value: region, label: region }))]} onchange={(region) => { draft = { ...draft, region }; }} />
      </label>
      <label class="dash__field"><span>Facilitator</span>
        <Select size={36} value={draft.facilitator} options={[{ value: '', label: 'All facilitators' }, ...options.facilitators.map((name) => ({ value: name, label: name }))]} onchange={(facilitator) => { draft = { ...draft, facilitator }; }} />
      </label>
      <label class="dash__field"><span>Activity type</span>
        <Select size={36} value={draft.kind} options={[{ value: '', label: 'All activity types' }, ...options.kinds.map((kind) => ({ value: kind.id, label: kind.label }))]} onchange={(kind) => { draft = { ...draft, kind }; }} />
      </label>
      <label class="dash__field"><span>Guest group</span>
        <Select size={36} value={draft.group} options={[{ value: '', label: 'All guest groups' }, ...options.groups.map((group) => ({ value: group, label: group }))]} onchange={(group) => { draft = { ...draft, group }; }} />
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
    <!-- (Design page 62: the notice of sessions with no summary under the filters, over the snapshot.) -->
    {@render rebuildNotice()}

    <!-- (Design page 59: the period's eyebrow over the headline, in the green wash. The sentence is lib/results/dashboard-model.js's.) -->
    <div class="dash__snapshot"><p class="page-eyebrow">{board.window.words} snapshot</p>
    <p class="dash__headline" aria-live="polite">{board.headline}</p></div>

    {#if !board.empty}
      <ul class="adm-card dash__tiles dash__tiles--strip" aria-label="Key figures">
        {#each board.tiles as each (each.id)}
          <li class="dash__tile" data-tile={each.id}>
            <span class="dash__tile-name">{METRICS[each.id].label}<MetricInfo id={each.id} /></span>
            <span class="dash__tile-value" class:dash__tile-value--none={'value' in each && each.value === null}>{each.text}</span>
            {#if each.caption}<span class="dash__tile-caption">{each.caption}</span>{/if}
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
                  <span class="dash__bar" style:width="{barShare(row.index, scaleTop)}%"></span>
                  <span class="dash__bar-line" style:left="{barShare(100, scaleTop)}%"></span>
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
          <!-- (Prompt 59, design page 61: upright columns, the figure above each and the quarter below; earlier quarters in the muted green
               and the latest in the dark, which also says "latest" to a screen reader. The tick is the baseline of 100.) -->
          <ul class="dash__cols" data-testid="dash-trend">
            {#each board.trend as row, at (row.period)}
              <li class="dash__col">
                <span class="dash__bar-value">{row.index === null ? 'No sessions' : whole(row.index)}{row.low ? ' (low sample)' : ''}{#if at === latestQuarter}<span class="dash__sr"> (latest)</span>{/if}</span>
                <span class="dash__plot" aria-hidden="true"><span class="dash__column" class:dash__column--latest={at === latestQuarter} style:height="{barShare(row.index, 150)}%"></span><span class="dash__plot-line" style:bottom="{barShare(100, 150)}%"></span></span>
                <span class="dash__bar-label">{quarterWords(row.period)}</span>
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
                      {#if !access || can(access, 'results.export', { clientId: row.clientId, sessionId: each.id, date: each.date })}<ReportExports trigger sessionId={each.id} clientName={row.name} {hideNames} {access} session={{ clientId: row.clientId, label: each.label, date: each.date }} {onToast} />{/if}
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
                <li><span><strong>{row.label}</strong>: first for {whole(row.share)}% here, {whole(row.baseShare)}% in the baseline. Index {row.index === null ? 'none' : whole(row.index)}{row.low ? ' (low sample)' : ''}</span>
                  <span class="dash__bar-track" aria-hidden="true"><span class="dash__bar" style:width="{barShare(row.share, 100)}%"></span><span class="dash__bar-line" style:left="{barShare(row.baseShare, 100)}%"></span></span></li>
              {/each}
            </ul>
          {/if}
        </section>

        <section class="card dash__card" aria-labelledby="dash-steps">
          <h3 id="dash-steps">{METRICS.distribution.label}<MetricInfo id="distribution" /></h3>
          {#if !board.distribution}<p class="muted">The confidence check was not asked in these sessions.</p>
          {:else}
            <!-- (Prompt 59, design page 61: paired upright columns for each step, Before muted and After dark, each with its share above it
                 and the legend in words; a screen reader hears "Before" and "After" with each figure.) -->
            {@const steps = board.distribution}
            {@const peak = Math.max(1, ...steps.before, ...steps.after)}
            <p class="dash__legend"><span class="dash__key dash__key--before">Before ({steps.beforeCount} answers)</span><span class="dash__key">After ({steps.afterCount} answers)</span></p>
            <ul class="dash__cols" data-testid="dash-steps">
              {#each steps.before as value, at (at)}
                <li class="dash__col">
                  <span class="dash__twin">
                    <span class="dash__col"><span class="dash__bar-value"><span class="dash__sr">Before </span>{whole(value)}%</span><span class="dash__plot" aria-hidden="true"><span class="dash__column dash__bar--before" style:height="{columnShares([value], peak)[0]}%"></span></span></span>
                    <span class="dash__col"><span class="dash__bar-value"><span class="dash__sr">After </span>{whole(steps.after[at])}%</span><span class="dash__plot" aria-hidden="true"><span class="dash__column dash__column--latest dash__bar--after" style:height="{columnShares([steps.after[at]], peak)[0]}%"></span></span></span>
                  </span>
                  <span class="dash__bar-label">Step {at + 1}</span>
                </li>
              {/each}
            </ul>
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
            <table class="dash__rows">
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
          <ul class="dash__themes">{#each board.themes as theme (theme.word)}<li><span>{theme.word} <span class="muted">({theme.count})</span></span><span class="dash__bar-track" aria-hidden="true"><span class="dash__bar" style:width="{barShare(theme.count, board.themes[0].count)}%"></span></span></li>{/each}</ul>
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

{#snippet rebuildNotice()}
  {#if mayRebuild && missing.length}
    <div class="dash__rebuild" role="status" data-testid="dash-rebuild">
      <p><strong>{missing.length} ended {missing.length === 1 ? 'session is' : 'sessions are'} missing {missing.length === 1 ? 'its summary' : 'summaries'}</strong><span>{missing.length === 1 ? 'It is' : 'They are'} not included in this dashboard yet.</span></p>
      <button class="btn btn--small" type="button" aria-haspopup="dialog" onclick={() => { asking = true; }} disabled={Boolean(rebuilding)}>{rebuilding || 'Rebuild summaries'}</button>
    </div>
  {/if}
{/snippet}

<style>
  /* (Design pages 61 and 62: the dashboard's title is a section's, under the page's own "Results".) */
  :global(.panel__head.dash__head h2) {
    font-size: var(--adm-fs-title);
    line-height: var(--adm-lh-title);
  }

  /* (Its line of words on one line, as drawn. Five buttons leave it too little room beside them: it goes below them, as layout.css says.) */
  @media (min-width: 768px) {
    :global(.admin .dash__head .page-desc) {
      white-space: nowrap;
    }
  }

  .dash__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  .dash__views {
    display: flex;
    margin-bottom: var(--adm-s5);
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

  .dash__field input:not([type='checkbox']) {
    box-sizing: border-box;
    width: 100%;
    min-height: var(--adm-control-h);
    padding: 0 var(--adm-s3);
    border: 1px solid var(--adm-line);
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
    border: 1px solid var(--adm-line);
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

  /* The Art of the Possible list by client (design page 61): a washed band of heads, then one line a client, each cell under its head. (It had
     the name of the cards' two-column layout below, and was laid out as one: the heads at the left, the rows adrift.) */
  .dash__rows {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--adm-fs-body);
  }

  .dash__rows :is(th, td) {
    padding: var(--adm-s3);
    text-align: start;
    vertical-align: middle;
  }

  .dash__rows thead th {
    color: var(--adm-muted);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    background: var(--adm-wash);
  }

  .dash__rows thead th:first-child { border-radius: var(--adm-radius-sm) 0 0 var(--adm-radius-sm); }
  .dash__rows thead th:last-child { border-radius: 0 var(--adm-radius-sm) var(--adm-radius-sm) 0; }

  .dash__rows tbody tr + tr :is(th, td) {
    border-top: 1px solid var(--adm-line);
  }

  .dash__rows td {
    font-variant-numeric: tabular-nums;
  }

  /* (The low-sample note stands clear of the client's name.) */
  .dash__rows tbody th .muted {
    margin-inline-start: var(--adm-s2);
    font-weight: var(--fw-regular, 400);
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
  /* (Design pages 61 and 64) Under each figure, what it is made of. The shift in the primary, as on Sessions' strip. */
  .dash__tile-caption {
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-label);
  }

  .dash__tile[data-tile='confidence-shift'] .dash__tile-value:not(.dash__tile-value--none) {
    color: var(--adm-primary);
  }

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
    /* (Prompt 59, design page 61: the index card and Trend by quarter side by side; By client under them, the whole width.) */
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

  /* Prompt 59 (design page 61): an 8 px bar with round ends, the one dark green, on a pale track; the baseline is a tick of ink taller than
     the bar. "Not measured" is a grey track with the word beside it. */
  .dash__bar-track {
    position: relative;
    height: 8px;
    background: var(--viz-track);
    border-radius: 999px;
  }

  .dash__bar {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--viz-primary);
    border-radius: 999px;
  }

  /* Upright columns: the figure above, the column in a plot of one height, the label below. */
  .dash__cols {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    gap: var(--adm-s2);
    margin: var(--adm-s3) 0 0;
    padding: 0;
    list-style: none;
  }

  .dash__col {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-width: 0;
    font-size: var(--adm-fs-label);
    text-align: center;
  }

  .dash__plot {
    position: relative;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    width: 100%;
    height: 6rem;
  }

  .dash__column {
    width: min(100%, 54px);
    min-height: 2px;
    background: var(--viz-primary-tint);
    border-radius: 3px 3px 0 0;
  }

  .dash__column--latest {
    background: var(--viz-primary);
  }

  .dash__plot-line {
    position: absolute;
    right: 20%;
    left: 20%;
    height: 2px;
    background: var(--viz-marker);
  }

  .dash__twin {
    display: flex;
    gap: 4px;
    justify-content: center;
    width: 100%;
  }

  .dash__twin .dash__column {
    width: min(100%, 22px);
  }

  .dash__legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2) var(--adm-s4);
    margin: 0;
    font-size: var(--adm-fs-label);
    font-weight: 600;
  }

  .dash__key {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .dash__key::before {
    width: 10px;
    height: 10px;
    background: var(--viz-primary);
    border-radius: 2px;
    content: '';
  }

  .dash__key--before::before {
    background: var(--viz-primary-tint);
  }

  .dash__bar-track--none {
    background: var(--viz-not-measured, var(--viz-grid));
  }

  .dash__bar--before {
    background: var(--viz-primary-tint);
  }

  .dash__bar-line {
    position: absolute;
    top: -4px;
    bottom: -4px;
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
  .dash__themes li {
    display: grid;
    gap: 4px;
    margin: 0 0 var(--adm-s3);
  }

  /* (Prompt 59, design page 61: each comment a block with a line between.) */
  .dash__quotes li {
    padding: var(--adm-s3) 0;
    border-top: 1px solid var(--adm-line-soft);
  }

  .dash__quotes li > .muted {
    display: block;
    margin-top: 2px;
    font-size: var(--adm-fs-label);
  }

  .dash__themes {
    font-weight: 600;
  }

  /* (Prompt 60, design page 61: a theme is one row, its word and count at the left of its bar.) */
  .dash__themes li {
    grid-template-columns: minmax(6rem, 10rem) 1fr;
    align-items: center;
    column-gap: 0.75rem;
  }

</style>
