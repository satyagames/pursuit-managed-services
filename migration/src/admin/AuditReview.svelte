<script lang="ts">
  import Select from './ui/Select.svelte';
  import DatePicker from './ui/DatePicker.svelte';
  import Icon from './Icon.svelte';
  import Modal from './ui/Modal.svelte';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import { nb } from '../lib/admin/text-wrap.js';
  // History of changes (Prompt 21, Phase 7): a Super admin's read-only review of the audit list (decision J), opened from People. It reads PMSAuditLog once
  // (as a person's history does) and filters it here (lib/access/audit-review.js: what was done, a person, from and to, 50 lines a page). Nothing on it
  // writes: a line is never changed or removed from the page, and the list's own permissions hold the same (lib/setup/list-permissions.js).
  // Prompt 56 (design page 75): a dialog over People (admin/ui/Modal.svelte, its title focused), each change a row of four cells: the date and
  // time, who changed it, the person, the change. The filters fold and the pages are kept inside it; Done closes it.
  import * as dataService from '../lib/data/dataService.js';
  import { AUDIT_FILTERS, AUDIT_PAGE, auditView } from '../lib/access/audit-review.js';
  import { createLoader } from '../lib/admin/loader.svelte.js';

  let { users, onBack }: { users: any[]; onBack: () => void } = $props();

  let lines = $state<any[]>([]);
  let action = $state('');
  let person = $state('');
  let from = $state('');
  let to = $state('');
  let page = $state(1);

  const names = $derived(Object.fromEntries(users.map((user) => [String(user.id).toLowerCase(), user.fullName || user.email || user.id])));
  const view = $derived(auditView(lines, { names, action, person, from, to, page }));
  const filtering = $derived(Boolean(action || person.trim() || from || to));
  /** The filters fold: the person opens and shuts it (clearing the last filter used to shut it under the cursor). */
  let filtersOpen = $state(false);
  const clear = () => { action = ''; person = ''; from = ''; to = ''; page = 1; };

  const loader = createLoader({
    read: () => dataService.listAccessRecords('auditlog') as Promise<any[]>,
    adopt: (read) => { lines = read; },
    isEmpty: (read) => read.length === 0,
    words: 'Could not read the history of changes.',
  });
</script>

<Modal title="History of changes" lead="Review changes to people, roles and access across all clients. This history is read-only." width={920} focusTitle testid="audit-review" onClose={onBack}>
  <div class="audit" aria-busy={loader.loading}>
  <AsyncPanel {loader}>
    {#snippet skeleton()}<p class="muted" role="status">Reading the history of changes...</p>{/snippet}
    {#snippet content()}
    <!-- (Prompt 38: newest first; the filters folded, with a line of what they are now.) -->
    <details class="adm-fold" bind:open={filtersOpen}>
      <summary><Icon name="sliders" />Filters <span class="adm-fold__summary">{filtering ? 'Some changes are hidden' : 'Showing every change'}</span></summary>
    <div class="audit__bar">
      <div class="field"><label class="field__label" for="audit-action">What was done</label>
        <Select id="audit-action" bind:value={action} options={AUDIT_FILTERS.map((choice) => ({ value: choice.id, label: choice.label }))} onchange={() => { page = 1; }} /></div>
      <div class="field"><label class="field__label" for="audit-person">Person</label>
        <input id="audit-person" class="input" type="search" autocomplete="off" bind:value={person} oninput={() => { page = 1; }} placeholder="Who did it, or to whom" /></div>
      <div class="field"><label class="field__label" for="audit-from">From</label>
        <DatePicker id="audit-from" bind:value={from} max={to} clearable onchange={() => { page = 1; }} /></div>
      <div class="field"><label class="field__label" for="audit-to">To</label>
        <DatePicker id="audit-to" bind:value={to} min={from} clearable onchange={() => { page = 1; }} /></div>
    </div>
    </details>

    <p class="muted" role="status" data-testid="audit-count">
      {#if view.total === 0}{lines.length === 0 ? 'Nothing recorded yet.' : 'No change matches.'}{:else}{nb(`Showing ${(view.page - 1) * AUDIT_PAGE + 1} to ${(view.page - 1) * AUDIT_PAGE + view.rows.length} of ${view.total} ${view.total === 1 ? 'change' : 'changes'}.`)}{/if}
      {#if filtering}<button class="btn" type="button" onclick={clear}>Clear filters</button>{/if}
    </p>

    {#if view.rows.length}
      <div class="audit__frame">
        <table class="audit__rows">
          <caption class="sr-only">Changes, newest first</caption>
          <thead><tr><th scope="col">Date and time</th><th scope="col">Changed by</th><th scope="col">Person</th><th scope="col">Change</th></tr></thead>
          <tbody data-testid="audit-lines">
            {#each view.rows as row (row.id)}
              <tr><td>{row.day}</td><td>{row.who}</td><td>{row.target}</td><td>{row.did}{row.place ? ` · ${row.place}` : ''}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if view.pages > 1}
        <nav class="audit__pages" aria-label="Pages of changes">
          <button class="btn" type="button" onclick={() => { page = view.page - 1; }} disabled={view.page <= 1}>Previous</button>
          <span>{nb(`Page ${view.page} of ${view.pages}`)}</span>
          <button class="btn" type="button" onclick={() => { page = view.page + 1; }} disabled={view.page >= view.pages}>Next</button>
        </nav>
      {/if}
    {/if}
    {/snippet}
  </AsyncPanel>
  </div>
  {#snippet actions()}<button class="btn" type="button" onclick={onBack}>Done</button>{/snippet}
</Modal>

<style>
  .audit {
    display: grid;
    gap: var(--adm-s3);
    min-width: 0;
  }

  .audit p {
    margin: 0;
  }

  .audit__bar {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: var(--adm-s3);
    margin-block: var(--adm-s3);
  }

  .audit__frame {
    overflow-x: auto;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
  }

  .audit__rows {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--adm-fs-small);
  }

  .audit__rows th {
    padding: var(--adm-s3) var(--adm-s4);
    background: var(--adm-surface-2);
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-label);
    font-weight: var(--fw-semibold);
    text-align: start;
  }

  .audit__rows td {
    padding: var(--adm-s3) var(--adm-s4);
    border-top: 1px solid var(--adm-line-soft);
    vertical-align: top;
  }

  .audit__pages {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--adm-s4);
  }
</style>
