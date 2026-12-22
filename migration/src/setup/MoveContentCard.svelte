<script lang="ts">
  // Setup's Restore a backup card (Prompt 73, Phase 4; until then "Moving content made on another copy", whose id, import-heading, and whose
  // version 1 import it keeps as they were). Choose the backup file, or all the parts of one backup (250 MB a part). The file is read at once and
  // the card says what it is. A version 2 file: Check the file plans and writes nothing (what will be created, what is here, what is left out and
  // why, the pictures this site lacks, the columns the old site lacked); Restore asks once, then creates what is missing with a count and Stop;
  // Compare reads the site again and names every difference; then the card lists what to do by hand. A version 1 file (a seed file, or an older
  // backup) is imported as before by Import Missing Records, switched on by a clean Check Lists. For a version 2 file the card runs Check Lists
  // itself when it has not run in this visit (so it works after a reload), and says why and which card to open when the lists are not ready.
  // The rules are lib/setup/restore-plan.js and setup-restore.js; the words lib/setup/restore-card.js.
  import SetupCard from './SetupCard.svelte';
  import SetupProgress from './SetupProgress.svelte';
  import AfterRestoreSteps from './AfterRestoreSteps.svelte';
  import * as dataService from '../lib/data/dataService.js';
  import * as setupService from '../lib/data/setupService.js';
  import { resolveAccess } from '../lib/access/resolve.js';
  import { ask } from '../lib/setup/ask.svelte.js';
  import { namedMany } from '../lib/setup/backup.js';
  import { FILE_LABEL, NO_FILE, RESTORE_LEAD, RESTORE_TITLE, V1_NOTE, comparedWords, missingColumnWords, notReadyWords, pictureWords, restoreQuestion, skippedWords } from '../lib/setup/restore-card.js';
  import { MAX_FILE_WORDS, compareRestore, openBackup, planRestore, runRestore } from '../lib/setup/setup-restore.js';
  import { adminsInSeed, importSharePointSeed, type SetupImportResult } from '../lib/setup/setupData.js';
  import { noteRestore } from '../lib/setup/backup-note.js';
  import { mayRefresh, refreshQuestion, refreshSummaries } from '../lib/setup/summary-refresh.js';
  import { checkLists, message, page, readBackupNotes, readWaiting, record } from '../lib/setup/setup-state.svelte.js';
  import SetupStatus from './SetupStatus.svelte';

  let { blocked, local = false, siteUrl = null }: { blocked: boolean; local?: boolean; siteUrl?: string | null } = $props();

  type Source = Awaited<ReturnType<typeof openBackup>>;
  type Plan = Awaited<ReturnType<typeof planRestore>>;
  type Compared = Awaited<ReturnType<typeof compareRestore>>;

  let activity = $state<SetupImportResult[]>([]);
  let files = $state<File[]>([]);
  let source = $state<Source | null>(null);
  let fileWords = $state('');
  let fileKind = $state<'info' | 'success' | 'error'>('info');
  let importStatus = $state('');
  let plan = $state<Plan | null>(null);
  let compared = $state<Compared | null>(null);
  let restored = $state(false);
  let running = $state<'' | 'check' | 'restore' | 'compare' | 'refresh'>('');
  let progress = $state({ what: '', done: 0, total: 1 });
  let stopper: AbortController | null = null;
  let stopping = $state(false);
  const kindOf = (text: string) => (/stopped|failed|could not|cannot|differs|nothing can be restored/i.test(text) ? 'error' : /^(complete|passed|done|restore complete|no difference)/i.test(text) ? 'success' : 'info');
  const v1 = $derived(source?.ok === true && source.version === 1);
  const v2 = $derived(source?.ok === true && source.version === 2);
  const site = $derived({ data: dataService, staff: setupService, siteUrl });
  const titles = $derived(Object.fromEntries((plan?.rows ?? []).map((row) => [row.list, row.title])));

  async function selectFile(event: Event) {
    files = [...((event.currentTarget as HTMLInputElement).files ?? [])];
    source = null;
    plan = null;
    compared = null;
    restored = false;
    importStatus = '';
    fileWords = '';
    if (!files.length) return;
    fileKind = 'info';
    fileWords = 'Reading the file...';
    try {
      const opened = await openBackup(files);
      source = opened;
      fileKind = opened.ok ? 'info' : 'error';
      fileWords = opened.ok && opened.version === 1 ? `${opened.words} ${V1_NOTE}` : opened.words;
    } catch (cause) {
      fileKind = 'error';
      fileWords = `The file could not be read: ${message(cause)} ${MAX_FILE_WORDS}`;
    }
  }

  // The version 1 file, as it always was.
  async function importSeed() {
    if (page.busy || !page.ready || !files.length) return;
    if (!await ask({ title: 'Create missing starter records?', lead: 'It creates in SharePoint the records of the file that are not there yet. Existing records will not be overwritten.', confirm: 'Import Missing Records' })) return;

    page.busy = true;
    activity = [];
    importStatus = 'Importing...';
    try {
      if (files[0].size > 5 * 1024 * 1024) throw new Error('Select a seed JSON file smaller than 5 MB.');
      const seed: unknown = JSON.parse(await files[0].text());
      const results = await importSharePointSeed(seed, (result) => {
        activity = [...activity, result];
      });
      const imported = results.filter((result) => result.status === 'Imported').length;
      const admins = adminsInSeed(seed);
      importStatus = `Complete: ${imported} imported, ${results.length - imported} already present.${admins ? ` The file's ${admins === 1 ? 'admin was' : `${admins} admins were`} left out: admins are added with Add an admin.` : ''}`;
      record('Import a seed file', importStatus, 'ok');
    } catch (cause) {
      importStatus = `Import stopped: ${cause instanceof Error ? cause.message : 'Unknown error.'} Earlier successful records remain; a retry skips them.`;
      record('Import a seed file', importStatus, 'stopped');
    } finally {
      page.busy = false;
    }
  }

  /** The lists of this site, checked by the card itself when they were not in this visit (after a reload). False, with why, when they are not ready. */
  async function listsReady() {
    if (local) return true; // (the local server's lists are always there)
    if (!page.ready && !page.checked) await checkLists();
    const why = notReadyWords({ ready: page.ready, checked: page.checked, status: page.status, version: page.version });
    if (why) importStatus = why;
    return !why;
  }

  async function run(step: 'check' | 'restore' | 'compare') {
    if (page.busy || blocked || !source?.ok || source.version !== 2) return;
    importStatus = step === 'check' ? 'Checking the file against this site...' : step === 'restore' ? 'Reading this site...' : 'Comparing...';
    if (!(await listsReady())) return;
    page.busy = true;
    stopping = false;
    try {
      if (step === 'check') {
        plan = await planRestore(source, site);
        compared = null;
        importStatus = plan.ok ? `Checked: ${plan.words}` : `Nothing can be restored yet: ${plan.words}`;
        record('Check a backup file', importStatus, plan.ok ? 'ok' : 'stopped');
        return;
      }
      if (step === 'compare') {
        running = 'compare';
        progress = { what: 'Comparing', done: 0, total: 1 };
        compared = await compareRestore(source, site, { onProgress: (at) => { progress = { what: `Comparing ${namedMany(at.list)}`, done: at.lists, total: at.of }; } });
        importStatus = compared.words;
        record('Compare a backup with the site', compared.words, compared.same ? 'ok' : 'stopped');
        return;
      }
      const planned = await planRestore(source, site);
      plan = planned;
      if (!planned.ok) { importStatus = `Nothing can be restored yet: ${planned.words}`; return; }
      if (!planned.totals.create) { importStatus = 'Nothing to restore: everything the file holds that can be restored is here already. Press Compare to see that it is the same.'; restored = true; return; }
      if (!await ask(restoreQuestion(planned, source.meta))) { importStatus = ''; return; }
      running = 'restore';
      stopper = new AbortController();
      progress = { what: 'Restoring', done: 0, total: planned.totals.create };
      let before = 0;
      let list = '';
      let own = 0;
      const actor = await resolveAccess(dataService).then((access: any) => access?.person?.key ?? null, () => null);
      const done = await runRestore(source, site, {
        signal: stopper.signal, actor,
        onProgress: (at) => {
          if (at.list !== list) { before += own; list = at.list; }
          own = at.done;
          progress = { what: `Restoring ${namedMany(at.list)}`, done: Math.min(before + own, planned.totals.create), total: planned.totals.create };
        },
      });
      importStatus = done.words;
      compared = null;
      restored = done.state === 'done';
      if (done.state === 'done') {
        page.restoredAt = new Date().toISOString();
        // (Phase 6) The to-dos stay on the Overview after a reload, until they are put away.
        if (source.counts.users) await readWaiting();
        if (done.created) await noteRestore(dataService, { takenAt: source.meta.takenAt, site: source.meta.site, created: done.created }).then(readBackupNotes, () => {});
      }
      record('Restore a backup', done.words, done.state === 'done' ? 'ok' : done.state);
    } catch (cause) {
      importStatus = `${step === 'restore' ? 'Restore stopped' : step === 'compare' ? 'Could not compare' : 'The file could not be checked'}: ${message(cause)}${step === 'restore' ? ' What was created stays; press Restore again to carry on.' : ''}`;
      record(step === 'restore' ? 'Restore a backup' : step === 'compare' ? 'Compare a backup with the site' : 'Check a backup file', importStatus, 'failed');
    } finally {
      running = '';
      stopper = null;
      page.busy = false;
    }
  }

  // (Prompt 77) Refresh summaries: rebuilt from the answers that are here, with no file needed (lib/setup/summary-refresh.js).
  let refreshWords = $state('');
  let refreshed = $state(false);
  async function refresh() {
    if (page.busy || blocked) return;
    page.busy = true;
    refreshed = false;
    refreshWords = 'Checking who is signed in...';
    try {
      const access = await resolveAccess(dataService);
      if (!mayRefresh(access)) { refreshWords = 'Only a site owner or a Super admin refreshes the summaries. Nothing was read or changed.'; return; }
      if (!await ask(refreshQuestion())) { refreshWords = ''; return; }
      stopping = false;
      stopper = new AbortController();
      running = 'refresh';
      progress = { what: 'Refreshing summaries', done: 0, total: 1 };
      refreshWords = 'Reading the ended sessions and their answers...';
      const done = await refreshSummaries({ data: dataService, staff: setupService, access }, { signal: stopper.signal, onProgress: (step) => { progress = { what: 'Refreshing summaries', ...step }; } });
      refreshed = done.ok;
      refreshWords = done.words;
      record('Refresh summaries', done.words, done.ok ? 'ok' : 'stopped');
    } catch (cause) {
      refreshWords = `Could not refresh the summaries: ${message(cause)}`;
      record('Refresh summaries', refreshWords, 'failed');
    } finally {
      running = '';
      stopper = null;
      page.busy = false;
    }
  }
</script>

<SetupCard id="import-heading" title={RESTORE_TITLE}>
  <p class="setup-lead">{RESTORE_LEAD}</p>
  <p data-testid="restore-never">
    A backup never holds an admin or a PIN, the pictures themselves, or SharePoint's own groups: after a restore the card lists what to set again.
    A seed file made with <code>npm run export:sharepoint</code>, or a backup made before the full backup, is a version 1 file: it is imported as
    before (its admins are left out: add admins in Admins).
  </p>
  <label class="setup-file-label" for="seed">{FILE_LABEL}</label>
  <input id="seed" type="file" accept=".json,application/json" multiple onchange={(event) => void selectFile(event)} disabled={page.busy || blocked} />
  <p>{files.length ? files.map((file) => file.name).join(', ') : NO_FILE}</p>
  <SetupStatus text={fileWords} kind={fileKind} testid="restore-file" />
  <div class="setup-actions">
    {#if v2}
      <button class="btn btn--primary" type="button" onclick={() => void run('check')} disabled={page.busy || blocked} data-testid="restore-check">Check the file</button>
      <button class="btn" type="button" onclick={() => void run('restore')} disabled={page.busy || blocked} data-testid="restore-run">Restore</button>
      <button class="btn" type="button" onclick={() => void run('compare')} disabled={page.busy || blocked} data-testid="restore-compare">Compare</button>
    {:else}
      <button class="btn btn--primary" type="button" onclick={() => void importSeed()} disabled={page.busy || !page.ready || !files.length}>
        {page.busy && importStatus === 'Importing...' ? 'Importing...' : 'Import Missing Records'}
      </button>
    {/if}
  </div>
  {#if files.length && !v2 && !page.ready}<p class="setup-why" data-testid="restore-v1-why">Import Missing Records is switched on by a clean Check Lists (Lists).</p>{/if}
  {#if importStatus}<SetupStatus text={importStatus} kind={kindOf(importStatus)} testid="import-status" />{/if}
  {#if running}
    <SetupProgress what={progress.what} done={progress.done} total={progress.total} {stopping} onStop={() => { stopping = true; stopper?.abort(); }} />
  {/if}
  {#if plan && v2}
    <table class="setup-sessions setup-clients" data-testid="restore-plan">
      <caption>What Restore would do on this site. Nothing was written.</caption>
      <thead><tr><th scope="col">List</th><th scope="col">In the file</th><th scope="col">Here already</th><th scope="col">Will be created</th><th scope="col">Left out, and why</th></tr></thead>
      <tbody>
        {#each plan.rows as row (row.list)}
          <tr>
            <th scope="row">{row.title}</th>
            <td>{row.inFile.toLocaleString('en-US')}</td>
            <td>{row.here.toLocaleString('en-US')}</td>
            <td>{(row.list === 'appsettings' ? row.settings?.fill.length ?? 0 : row.create).toLocaleString('en-US')}</td>
            <td>{row.problem ?? skippedWords(row)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p data-testid="restore-pictures">{pictureWords(plan.pictures)}{plan.move ? ` The pictures' addresses in the records are written as this site's library's (${plan.move.toPath}).` : ''}</p>
    {#if missingColumnWords(plan.missingColumns, titles)}<p data-testid="restore-columns">{missingColumnWords(plan.missingColumns, titles)}</p>{/if}
  {/if}
  {#if compared}
    <table class="setup-sessions setup-clients" data-testid="restore-compared">
      <caption>The file beside this site, list by list.</caption>
      <thead><tr><th scope="col">List</th><th scope="col">In the file</th><th scope="col">On this site</th><th scope="col">Result</th></tr></thead>
      <tbody>
        {#each compared.rows as row (row.list)}
          <tr class:restore-differs={!row.same}>
            <th scope="row">{row.title}</th>
            <td>{row.inFile.toLocaleString('en-US')}</td>
            <td>{row.onSite.toLocaleString('en-US')}</td>
            <td>{#if row.same}{comparedWords(row)}{:else}<strong>Different:</strong> {row.words}{/if}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
  {#if restored}
    <div data-testid="restore-next">
      <p><strong>What a restore cannot do: do these by hand, in this order.</strong></p>
      <AfterRestoreSteps />
    </div>
  {/if}
  <h3>Refresh summaries</h3>
  <p class="muted">The dashboard reads one summary for each ended session. A summary made here before the answers were restored keeps its old numbers: Restore never overwrites it. This counts the answers again.</p>
  <div class="setup-actions">
    <button class="btn" type="button" onclick={() => void refresh()} disabled={page.busy || blocked} data-testid="refresh-summaries">Refresh summaries</button>
  </div>
  {#if refreshWords}<SetupStatus text={refreshWords} kind={running === 'refresh' ? 'info' : refreshed ? 'success' : 'info'} testid="refresh-status" />{/if}
  {#if activity.length > 0}
    <ul class="setup-activity" aria-label="Import progress">
      {#each activity as result, index (`${result.list}-${result.id}-${index}`)}
        <li>{result.list} / {result.id}: {result.status}</li>
      {/each}
    </ul>
  {/if}
</SetupCard>

<style>
  /* A list that differs: the word "Different" says so; the red only adds to it. */
  .restore-differs td, .restore-differs th { color: var(--adm-danger-ink); }
</style>
