<script lang="ts">
  // The readiness of today's session before it goes live, inside AdminToday.svelte's Selected session card and under its readiness head (Prompt 52,
  // v2 design pages 4 and 5). What needs doing comes first, each in its own panel: a blocking issue (the red wash, "Blocking issue") or a warning
  // (the amber wash, "Warning · can still go live"), with its icon, its title, its words and its fix, and its button on the right. Then the passed
  // checks in one strip, each a tick and its title (its words as the tooltip). Each level has its own word and icon as well as its wash, never
  // colour alone. The checks are lib/admin/admin-today.js's evaluateReadiness; what a panel's button does is AdminToday's.
  import Icon, { type IconName } from './Icon.svelte';
  import InfoPopover from './ui/InfoPopover.svelte';

  type Row = { id: string; level: string; title: string; detail: string; fix?: string; go?: { href?: string; label?: string; tab?: string; action?: string } };

  let { rows, busy, onRowAction }: {
    rows: Row[];
    busy: boolean;
    onRowAction: (row: Row) => void;
  } = $props();

  const open = $derived([...rows.filter((row) => row.level === 'blocker'), ...rows.filter((row) => row.level === 'warning')]);
  const ready = $derived(rows.filter((row) => row.level === 'pass'));
  const LEVEL: Record<string, { icon: IconName; word: string }> = {
    blocker: { icon: 'alert-octagon', word: 'Blocking issue' }, warning: { icon: 'alert-triangle', word: 'Warning · can still go live' },
  };
</script>

{#each open as row (row.id)}
  <div class="adm-decision issue" class:adm-decision--danger={row.level === 'blocker'} data-level={row.level} data-check={row.id}>
    <span class="issue__icon"><Icon name={LEVEL[row.level]?.icon ?? 'info'} size={18} /></span>
    <div class="issue__text">
      <p class="adm-decision__label">{LEVEL[row.level]?.word ?? row.level}</p>
      <strong class="issue__title">{row.title}</strong>
      <p>{row.detail}{#if row.fix}{' '}<span class="issue__fix">{row.fix}</span>{/if}</p>
    </div>
    {#if row.go}
      {#if row.go.href}<a class="btn btn--small issue__go" href={row.go.href}><Icon name="external" size={16} />{row.go.label}</a>
      {:else}<button class="btn btn--small issue__go" type="button" onclick={() => onRowAction(row)} disabled={busy}>{row.go.label}</button>{/if}
    {/if}
  </div>
{/each}
{#if ready.length}
  <h4 class="sr-only">Passed checks</h4>
  <ul class="passed" data-testid="passed-checks">
    {#each ready as row (row.id)}
      <!-- (Prompt 63, A6: the check's detail is the shared card on hover and on focus, where the browser's title tip was.) -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <li class="passed__row info-pop-host" data-level="pass" data-check={row.id} tabindex="0" aria-describedby="passed-tip-{row.id}"><Icon name="check" size={16} /><span>{row.title}</span><InfoPopover layer="anchor" id="passed-tip-{row.id}" title={row.title} lines={[row.detail]} /></li>
    {/each}
  </ul>
{/if}

<style>
  .issue {
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    column-gap: var(--adm-s3);
    padding: var(--adm-s3) var(--adm-s4);
  }

  .issue__icon {
    display: flex;
    align-self: start;
    margin-top: 18px;
    color: var(--adm-warn-ink);
  }

  .adm-decision--danger .issue__icon,
  .adm-decision--danger .issue__title {
    color: var(--adm-danger);
  }

  .issue__text {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .issue__text p {
    margin: 0;
    font-size: var(--adm-fs-small);
    line-height: var(--adm-lh-small);
  }

  .issue__title {
    color: var(--adm-warn-ink);
    font-size: var(--adm-fs-h3);
  }

  .issue__fix {
    font-weight: var(--fw-semibold);
  }

  .issue__go {
    gap: var(--adm-s1);
    background: var(--adm-surface);
  }

  /* The passed checks (design pages 4 and 5): one strip on the green wash, a tick and the check's name each. */
  .passed {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2) var(--adm-s5);
    margin: 0;
    padding: var(--adm-s2) var(--adm-s3);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-primary-wash);
    list-style: none;
  }

  .passed__row {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s1);
    color: var(--adm-primary);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
  }
</style>
