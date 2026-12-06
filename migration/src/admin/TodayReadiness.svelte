<script lang="ts">
  // The body of Today's readiness card, inside AdminToday.svelte's section and under its head (Prompt 45, design pages 1 and 2). What needs doing
  // comes first, each in its own box: a blocker ("To fix", the danger wash) or a warning ("Decision needed", the amber wash), with its words, its
  // fix in bold and where to go. Then "Passed checks", each a row on the green wash with a tick. Each level has its own word and icon as well as
  // its wash, never colour alone. The checks are lib/admin/admin-today.js's evaluateReadiness; what a row's button does is AdminToday's.
  import Icon, { type IconName } from './Icon.svelte';

  type Row = { id: string; level: string; title: string; detail: string; fix?: string; go?: { href?: string; label?: string; tab?: string; action?: string } };

  let { rows, busy, onRowAction }: {
    rows: Row[];
    busy: boolean;
    onRowAction: (row: Row) => void;
  } = $props();

  const open = $derived([...rows.filter((row) => row.level === 'blocker'), ...rows.filter((row) => row.level === 'warning')]);
  const ready = $derived(rows.filter((row) => row.level === 'pass'));
  const LEVEL: Record<string, { icon: IconName; word: string }> = {
    blocker: { icon: 'alert-octagon', word: 'To fix' }, warning: { icon: 'alert-triangle', word: 'Decision needed' },
  };
</script>

{#each open as row (row.id)}
  <div class="adm-decision" class:adm-decision--danger={row.level === 'blocker'} data-level={row.level} data-check={row.id}>
    <p class="adm-decision__label"><Icon name={LEVEL[row.level]?.icon ?? 'info'} size={16} />{LEVEL[row.level]?.word ?? row.level}</p>
    <strong class="decision__title">{row.title}</strong>
    <p>{row.detail}</p>
    {#if row.fix}<p class="decision__fix">{row.fix}</p>{/if}
    {#if row.go}
      {#if row.go.href}<a class="btn btn--small" href={row.go.href}>{row.go.label}</a>
      {:else}<button class="btn btn--small" type="button" onclick={() => onRowAction(row)} disabled={busy}>{row.go.label}</button>{/if}
    {/if}
  </div>
{/each}
{#if ready.length}
  <h4 class="passed__head">Passed checks</h4>
  <ul class="passed">
    {#each ready as row (row.id)}
      <li class="passed__row" data-level="pass" data-check={row.id}>
        <Icon name="check" size={16} />
        <div><strong>{row.title}</strong><p>{row.detail}</p></div>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .decision__title {
    font-size: 1.125rem;
  }

  .adm-decision p {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .decision__fix {
    font-weight: var(--fw-semibold);
  }

  .adm-decision .btn {
    justify-self: start;
    margin-top: var(--adm-s1);
  }

  .passed__head {
    margin: var(--adm-s2) 0 0;
    font-size: 1rem;
    font-weight: var(--fw-semibold);
  }

  .passed {
    display: grid;
    gap: var(--adm-s4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .passed__row {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: var(--adm-s3);
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-primary-wash);
  }

  .passed__row > :global(.icon) {
    margin-top: 4px;
    color: var(--adm-primary);
  }

  .passed__row p {
    margin: 0;
    overflow-wrap: anywhere;
  }
</style>
