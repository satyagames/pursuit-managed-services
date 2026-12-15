<script lang="ts">
  // Setup's Access management (Prompt 65; Manage, first): the site owner's grid of what each role may do on the admin page, every action of
  // lib/access/access-matrix.js against every role, Yes, View, Option or No. The code's matrix is the default; what the owner changes is stored as the
  // cells that differ, in PMSAppSettings.AccessOverrides, and the admin page applies it before it draws anything (lib/access/resolve.js). The Super
  // admin column and the locked rows never change here. A change is reviewed in sentences and saved by a second press; every save and Reset to
  // defaults writes one line to the audit list. Preview as a role shows the tabs and "What you can do" of the draft by the admin page's own rules.
  // Nothing is read until Read the grid. A site owner's only (the same gate as the other Manage cards). The rules are lib/setup/access-grid.js.
  import * as dataService from '../lib/data/dataService.js';
  import { MATRIX } from '../lib/access/access-matrix.js';
  import { EDITABLE_ROLES, applyOverrides, diffOverrides } from '../lib/access/access-overrides.js';
  import { RECHECK_AFTER_MS, resolveAccess } from '../lib/access/resolve.js';
  import {
    CELL_WORDS, accessGridState, accessHistory, changeSentence, dependencyProblem, gridRows, historyEntry, ignoredLines, lastChangedLine, previewRole,
    readAccessGrid, resetAccessGrid, resetLead, saveAccessGrid, takesEffectNote,
  } from '../lib/setup/access-grid.js';
  import { manageGate } from '../lib/setup/destructive.js';
  import { ensureOwner, message, page, record } from '../lib/setup/setup-state.svelte.js';
  import Icon from '../admin/Icon.svelte';
  import InfoPopover from '../admin/ui/InfoPopover.svelte';
  import ConfirmDialog from '../admin/ui/ConfirmDialog.svelte';
  import Select from '../admin/ui/Select.svelte';
  import SetupCard from './SetupCard.svelte';
  import SetupStatus from './SetupStatus.svelte';

  type Grid = Record<string, Record<string, string>>;
  type Read = Awaited<ReturnType<typeof readAccessGrid>>;

  let { local, blocked }: { local: boolean; blocked: boolean } = $props();

  const gateNow = $derived(manageGate({ local, owner: page.owner }));
  const allowed = $derived(!blocked && gateNow.allowed);
  const copy = (grid: Grid): Grid => JSON.parse(JSON.stringify(grid));

  let read = $state<Read | null>(null);
  let draft = $state<Grid>(copy(MATRIX));
  let reviewing = $state(false);
  let refusal = $state<{ action: string; role: string; words: string } | null>(null);
  let confirmReset = $state(false);
  let previewing = $state('');
  let history = $state<string[] | null>(null);
  let status = $state('');
  let kind = $state<'info' | 'success' | 'error'>('info');
  let conflict = $state(false);
  let access: any = null;

  const groups = $derived(gridRows(MATRIX, draft));
  const differing = $derived(diffOverrides(MATRIX, draft).length);
  const pending = $derived(read ? diffOverrides(read.matrix, draft) : []);
  const preview = $derived(previewing ? previewRole(draft, previewing) : null);

  function show(words: string, how: 'info' | 'success' | 'error' = 'info') { status = words; kind = how; }

  function took(next: Read) {
    read = next;
    draft = copy(next.matrix);
    reviewing = false;
    refusal = null;
    page.accessGrid = accessGridState(next);
  }

  async function load() {
    if (page.busy || blocked) return;
    page.busy = true;
    conflict = false;
    show('Reading the grid...');
    try {
      if (!(await ensureOwner(local))) { show(''); return; }
      access = await resolveAccess(dataService);
      const next = await readAccessGrid(dataService);
      took(next);
      show(next.missing ? 'This site\'s lists are of an older version: apply the lists in Lists first, then read the grid again.' : 'Read the grid. Nothing on the site was changed.', next.missing ? 'error' : 'info');
    } catch (cause) {
      show(`Could not read the grid: ${message(cause)} The admin page uses the defaults until it can read it.`, 'error');
    } finally {
      page.busy = false;
    }
  }

  /** A cell's new value, unless what it needs is off (or what needs it is on): then it keeps its value and says why beside it. */
  function choose(action: string, role: string, value: string) {
    const words = dependencyProblem(draft, action, role, value);
    refusal = words ? { action, role, words } : null;
    if (!words) draft[action][role] = value;
  }

  async function save(grid: Grid, { reset = false, what }: { reset?: boolean; what: string }) {
    if (!read || page.busy || !allowed) return;
    page.busy = true;
    conflict = false;
    show(reset ? 'Resetting to the defaults...' : 'Saving...');
    try {
      if (!(await ensureOwner(local))) { show(''); return; }
      const options = { expectedRev: read.rev };
      const done = reset ? await resetAccessGrid(dataService, access, options) : await saveAccessGrid(dataService, access, grid, options);
      const after = applyOverrides(MATRIX, done.stored);
      took({ ...after, cells: diffOverrides(MATRIX, after.matrix).length, missing: false });
      history = null;
      const words = `${what}: ${done.changes.length} cell${done.changes.length === 1 ? '' : 's'} changed, rev ${done.stored.rev}. ${takesEffectNote(RECHECK_AFTER_MS)}`;
      show(words, 'success');
      record(reset ? 'Reset the access grid' : 'Save the access grid', words, 'ok');
    } catch (cause) {
      conflict = (cause as { status?: number })?.status === 409;
      show(conflict ? 'Not saved: someone else changed this; reload. Read the grid again to see their changes, then make yours.' : `Not saved: ${message(cause)}`, 'error');
      record(reset ? 'Reset the access grid' : 'Save the access grid', `Not saved: ${message(cause)}`, 'failed');
    } finally {
      page.busy = false;
      confirmReset = false;
    }
  }

  async function showHistory() {
    if (page.busy) return;
    page.busy = true;
    try {
      history = (await accessHistory(dataService)).map(historyEntry);
    } catch (cause) {
      show(`Could not read the history: ${message(cause)}`, 'error');
    } finally {
      page.busy = false;
    }
  }
</script>

<SetupCard id="access-heading" title="Access management" lead="What each role may do on the admin page. The defaults come with the app; change a cell, review, then save. The Super admin column and the locked rows stay as they are.">
  {#if gateNow.words}
    <SetupStatus text={gateNow.words} kind="error" role="none" testid="manage-refused" />
  {/if}
  <div class="setup-actions">
    <button class="btn btn--primary" type="button" onclick={() => void load()} disabled={!allowed || page.busy} data-testid="access-read">{read ? 'Read again' : 'Read the grid'}</button>
  </div>
  <SetupStatus {kind} text={status} role={kind === 'error' ? 'alert' : 'status'} testid="access-grid-status" />

  {#if read && !read.missing}
    <p class="access-grid__line" data-testid="access-last-changed">
      {lastChangedLine(read)}
      <button class="btn" type="button" onclick={() => void showHistory()} disabled={page.busy} data-testid="access-history-show">Show history</button>
    </p>
    {#if history}
      <ol class="setup-log" aria-label="Changes to the grid, newest first" data-testid="access-history">
        {#each history as line, index (index)}<li class="setup-log__entry">{line}</li>{:else}<li class="setup-log__entry">No change to the grid is in the history yet.</li>{/each}
      </ol>
    {/if}

    {#if read.ignored.length}
      <div class="setup-backup" role="group" aria-labelledby="access-ignored-title" data-testid="access-ignored">
        <p id="access-ignored-title" class="setup-danger__line">Part of what is stored is ignored; the admin page uses the defaults for it:</p>
        <ul>{#each ignoredLines(read.ignored) as line, index (index)}<li>{line}</li>{/each}</ul>
        <button class="btn" type="button" onclick={() => void save(read!.matrix, { what: 'Removed the ignored values' })} disabled={!allowed || page.busy} data-testid="access-ignored-remove">Remove these</button>
      </div>
    {/if}

    <p class="access-grid__count" data-testid="access-differ">{differing === 0 ? 'Every cell has its default.' : `${differing} cell${differing === 1 ? ' differs' : 's differ'} from the defaults.`}</p>

    <div class="access-grid__scroll">
      <table class="setup-sessions access-grid" data-testid="access-grid">
        <caption class="sr-only">What each role may do on the admin page</caption>
        <thead>
          <tr><th scope="col">Action</th>{#each groups[0].rows[0].cells as cell (cell.role)}<th scope="col">{cell.role}</th>{/each}</tr>
        </thead>
        {#each groups as group (group.module)}
          <tbody>
            <tr class="access-grid__group"><th scope="colgroup" colspan={groups[0].rows[0].cells.length + 1}>{group.title}</th></tr>
            {#each group.rows as row (row.action)}
              <tr data-action={row.action}>
                <th scope="row" class="access-grid__what">
                  <span>{row.what}</span>
                  {#if row.why}
                    <span class="info-pop-host access-grid__locked">
                      <button class="btn btn--with-icon access-grid__why" type="button" aria-describedby="access-why-{row.action.replace('.', '-')}"><Icon name="lock" size={14} />Locked</button>
                      <InfoPopover layer="anchor" id="access-why-{row.action.replace('.', '-')}" lines={[row.why]} />
                    </span>
                  {/if}
                  {#if row.note}<span class="access-grid__note">{row.note}</span>{/if}
                </th>
                {#each row.cells as cell (cell.role)}
                  <td data-role={cell.role}>
                    {#if cell.locked}
                      <span class="access-grid__fixed"><Icon name="lock" size={14} /><span class="sr-only">Locked:</span> {CELL_WORDS[cell.value as keyof typeof CELL_WORDS]}</span>
                    {:else}
                      {@const refused = refusal && refusal.action === row.action && refusal.role === cell.role}
                      {@const id = `access-${row.action.replace('.', '-')}-${cell.role.replace(' ', '-')}`}
                      <Select label={cell.label} bind:value={() => cell.value, (next) => choose(row.action, cell.role, next)} options={cell.options} size={36} wide={false} disabled={!allowed || page.busy || reviewing}
                        describedby={[cell.changed ? `${id}-default` : '', refused ? `${id}-refused` : ''].filter(Boolean).join(' ') || undefined} testid="cell-{row.action}-{cell.role}" />
                      {#if cell.changed}
                        <span class="chip chip--amber access-grid__chip">Changed</span>
                        <span class="access-grid__note" id="{id}-default">{cell.defaultWords}</span>
                      {/if}
                      {#if refused}<span class="access-grid__refused" id="{id}-refused" role="alert">{refusal?.words}</span>{/if}
                    {/if}
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        {/each}
      </table>
    </div>

    {#if reviewing}
      <div class="setup-subcard" role="group" aria-labelledby="access-review-title" data-testid="access-review">
        <h3 id="access-review-title">Review changes</h3>
        <ul>{#each pending as change (`${change.action}-${change.role}`)}<li>{changeSentence(change)}</li>{/each}</ul>
        <p class="setup-why">{takesEffectNote(RECHECK_AFTER_MS)}</p>
        <div class="setup-actions">
          <button class="btn btn--primary" type="button" onclick={() => void save(draft, { what: 'Saved the access grid' })} disabled={!allowed || page.busy} data-testid="access-save">Save</button>
          <button class="btn" type="button" onclick={() => { reviewing = false; }} disabled={page.busy}>Cancel</button>
        </div>
      </div>
    {:else}
      <div class="setup-actions">
        <button class="btn btn--primary" type="button" onclick={() => { reviewing = true; refusal = null; }} disabled={!allowed || page.busy || pending.length === 0} data-testid="access-review-open">Review changes{pending.length ? ` (${pending.length})` : ''}</button>
        <button class="btn" type="button" onclick={() => { draft = copy(read!.matrix); refusal = null; }} disabled={page.busy || pending.length === 0} data-testid="access-revert">Revert</button>
        <button class="btn btn--danger" type="button" onclick={() => { confirmReset = true; }} disabled={!allowed || page.busy || read.cells === 0} data-testid="access-reset">Reset to defaults...</button>
      </div>
    {/if}

    <div class="setup-subcard">
      <h3 id="access-preview-title">Preview as a role</h3>
      <div class="access-grid__pick">
        <Select label="Preview as a role" bind:value={previewing} options={[{ value: '', label: 'Choose a role', hint: true }, ...EDITABLE_ROLES.map((role) => ({ value: role, label: role }))]} size={36} testid="access-preview-role" />
      </div>
      {#if preview}
        <dl class="setup-facts" data-testid="access-preview">
          <div><dt>Tabs</dt><dd>{preview.tabs.join(', ') || 'None: this role cannot open the admin page.'}</dd></div>
          <div><dt>What you can do</dt><dd><ul>{#each preview.canDo as line (line)}<li><Icon name="check" size={14} /> {line}</li>{:else}<li>Nothing more than look.</li>{/each}</ul></dd></div>
          <div><dt>View only</dt><dd>{preview.viewOnly.join(', ') || 'None'}</dd></div>
          <div><dt>Buttons that stay off</dt><dd>{preview.off.join(', ') || 'None'}</dd></div>
        </dl>
        <p class="setup-why">From the draft above, saved or not. A person's extras (Option cells) are left out.</p>
      {/if}
    </div>
  {/if}
</SetupCard>

{#if confirmReset && read}
  <ConfirmDialog eyebrow="Access management" title="Reset to defaults?" lead={resetLead(read.cells)} confirmLabel="Reset to defaults" tone="danger" busy={page.busy}
    onConfirm={() => void save(MATRIX, { reset: true, what: 'Reset the grid to the defaults' })} onCancel={() => { confirmReset = false; }} />
{/if}

<style>
  .access-grid__scroll { overflow-x: auto; margin-top: var(--adm-s3); }
  .access-grid { min-width: 44rem; }
  .access-grid__group th { padding-top: var(--adm-s4); background: var(--adm-surface-2, transparent); font-weight: 700; text-align: start; }
  .access-grid__what { min-width: 14rem; font-weight: 600; }
  .access-grid__what > span,
  .access-grid__note,
  .access-grid__refused { display: block; }
  .access-grid__note { color: var(--adm-text-2); font-weight: 400; font-size: var(--adm-fs-small); }
  .access-grid__refused { margin-top: 4px; color: var(--adm-danger-ink); font-size: var(--adm-fs-small); font-weight: 600; }
  .access-grid__fixed { display: inline-flex; align-items: center; gap: 4px; color: var(--adm-text-2); }
  .access-grid__locked { display: inline-flex; margin-top: 2px; }
  .access-grid__chip { margin-top: 4px; }
  .access-grid__count,
  .access-grid__line { font-weight: 600; }
  .access-grid__pick { display: grid; gap: 4px; width: 16rem; font-weight: 600; }
  .access-grid td :global(.fld) { min-width: 7.5rem; }
</style>
