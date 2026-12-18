<script lang="ts">
  // One page of Setup's Sessions (Prompt 50, Phase B): a row for each session with a tick box to select it, its client, day, time and title, its stage in
  // a word, its iPads, answers (how many iPads saved any: the exact count is in the preview of a delete), guest codes and when an iPad was last there,
  // and Delete data... The live session cannot be ticked or deleted: Today ends it. The counts arrive after the rows (grouped reads of the page).
  import type { Row, Counts } from '../lib/setup/sessions-browser.js';

  let { rows, counts, selected, onToggle, onDelete, allowed }: {
    rows: Row[];
    counts: Record<string, Counts>;
    selected: Set<string>;
    onToggle: (id: string, on: boolean) => void;
    onDelete: (id: string) => void;
    allowed: boolean;
  } = $props();

  const time = (value: string | null) => {
    if (!value) return 'None';
    const at = new Date(value);
    return Number.isNaN(at.getTime()) ? value : `${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  };
  const answers = (count: Counts) => (count.answered === 0 ? 'None' : `From ${count.answered} iPad${count.answered === 1 ? '' : 's'}`);
  const codes = (count: Counts) => `${count.codes}${count.unused ? ` (${count.unused} unused)` : ''}`;
</script>

<table class="setup-sessions" data-testid="sessions-table">
  <caption class="sr-only">Sessions, newest first unless the order says otherwise</caption>
  <thead>
    <tr>
      <th scope="col" class="setup-sessions__tick"><span class="sr-only">Selected</span></th>
      <th scope="col">Session</th>
      <th scope="col">Stage</th>
      <th scope="col">iPads</th>
      <th scope="col">Answers</th>
      <th scope="col">Guest codes</th>
      <th scope="col">Last visit</th>
      <th scope="col"><span class="sr-only">Action</span></th>
    </tr>
  </thead>
  <tbody>
    {#each rows as row (row.id)}
      {@const count = counts[row.id]}
      {@const name = `${row.clientName}, ${row.when || row.id}`}
      <tr data-session={row.id}>
        <td class="setup-sessions__tick">
          <input
            type="checkbox" checked={selected.has(row.id)} disabled={!allowed || row.stage === 'live' || row.stage === 'left'} aria-label="Select {name}"
            onchange={(event) => onToggle(row.id, (event.currentTarget as HTMLInputElement).checked)}
          />
        </td>
        <th scope="row" class="setup-sessions__name">
          <span class="setup-sessions__client">{row.clientName}</span>
          <span>{row.when || row.id}</span>
          {#if row.title}<span class="setup-sessions__title">{row.title}</span>{/if}
        </th>
        <td><span class="setup-stage setup-stage--{row.stage}">{row.stageWord}</span></td>
        {#if count}
          <td>{count.ipads}</td>
          <td>{answers(count)}</td>
          <td>{codes(count)}</td>
          <td>{time(count.lastVisit)}</td>
        {:else}
          <td colspan="4" class="setup-sessions__reading">Reading...</td>
        {/if}
        <td>
          {#if row.stage === 'live'}
            <span class="setup-sessions__note">Live: end it in Today first</span>
          {:else if row.stage === 'left'}
            <span class="setup-sessions__note">Left open: end or stop it first</span>
          {:else}
            <button class="btn btn--danger setup-sessions__delete" type="button" onclick={() => onDelete(row.id)} disabled={!allowed} aria-label="Delete data of {name}...">Delete data...</button>
          {/if}
        </td>
      </tr>
    {/each}
  </tbody>
</table>
