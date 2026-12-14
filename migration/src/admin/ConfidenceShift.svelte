<script lang="ts">
  // A session's confidence check on Results (Phase 20): Confidence shift and Moved to confident with "N of M guests answered both", and the
  // Before and After bars of every step of the scale. Every number is lib/results/confidence-shift.js's (the session's results carry it as
  // `confidenceCheck`); nothing is counted here. No name. Before and After are told apart by their words and by lightness, never colour alone.
  import { checkSummary, type ConfidenceCheck } from '../lib/results/confidence-shift.js';
  import { columnShares } from '../lib/results/chart-geometry.js';

  let { check }: { check: ConfidenceCheck } = $props();
  const summary = $derived(checkSummary(check));
  const whole = (value: number) => `${Math.round(value)}%`;
  // The grid is laid out as columns, which takes its meaning away in some browsers: each part says its role. (The first is spelt in two parts:
  // Tailwind reads every file under migration/, and that one word would add a rule to the participant page.)
  const roles = { grid: `ta${''}ble`, group: 'rowgroup', row: 'row', head: 'columnheader', side: 'rowheader', cell: 'cell' };
  /** The columns' heights, Before and After on one scale (lib/results/chart-geometry.js); every figure is the check's own. */
  const heights = $derived.by(() => {
    const peak = Math.max(1, ...check.distribution.flatMap((row) => [row.before, row.after]));
    return { before: columnShares(check.distribution.map((row) => row.before), peak), after: columnShares(check.distribution.map((row) => row.after), peak) };
  });
</script>

<section class="shift" aria-labelledby={`shift-${check.sectionId}`} data-testid="confidence-shift">
  <!-- (Prompt 56, design page 47: the title over "N of M guests answered both", the Low sample chip at the right; a label over each figure.) -->
  <header class="shift__head">
    <div><h3 class="shift__title" id={`shift-${check.sectionId}`}>Confidence check</h3>{#if summary.measured}<p class="muted shift__answered">{summary.answered}</p>{/if}</div>
    {#if summary.measured && summary.lowSample}<span class="chip chip--warn">Low sample (n = {check.answeredBoth})</span>{/if}
  </header>
  {#if !summary.measured}
    <p class="shift__line"><strong>Confidence shift:</strong> not measured <span class="muted small">(the check is switched off for this session)</span></p>
  {:else}
    <dl class="shift__figures">
      <div><dt>Confidence shift</dt><dd><strong class="shift__number">{summary.shift}</strong>{#if summary.from} <span class="muted small">({summary.from})</span>{/if}</dd></div>
      <div><dt>Moved to confident</dt><dd>{summary.moved || '-'}</dd></div>
    </dl>
    {#if check.distribution.length}
      <!-- (Prompt 59, design page 49: paired upright columns for each step, Before in the muted green and After in the dark, each with its
           count written above it and the legend in words: the two are never told apart by colour alone. The same grid of figures as before,
           so a screen reader still reads Step, Before, After.) -->
      <table class="shift__bars" role={roles.grid}>
        <caption class="muted small">Before and After: the share of guests on each step ({check.answeredBefore} Before, {check.answeredAfter} After)</caption>
        <thead role={roles.group}><tr role={roles.row}><th scope="col" role={roles.head} class="sr-only">Step</th><th scope="col" role={roles.head} class="shift__key shift__key--before">Before</th><th scope="col" role={roles.head} class="shift__key shift__key--after">After</th></tr></thead>
        <tbody role={roles.group}>
          {#each check.distribution as row, at (row.value)}
            <tr role={roles.row}>
              <th scope="row" role={roles.side}>{row.value} {check.labels[row.value - 1] ?? ''}</th>
              <td role={roles.cell}><span class="shift__value">{row.before} ({whole(row.beforePercent)})</span><span class="shift__bar shift__bar--before" style:--h={heights.before[at] / 100} aria-hidden="true"></span></td>
              <td role={roles.cell}><span class="shift__value">{row.after} ({whole(row.afterPercent)})</span><span class="shift__bar shift__bar--after" style:--h={heights.after[at] / 100} aria-hidden="true"></span></td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {/if}
</section>

<style>
  .shift {
    display: grid;
    gap: var(--adm-s3);
    padding: var(--adm-s4) var(--adm-s5);
    color: var(--viz-text);
    background: var(--viz-surface);
    border: 1px solid var(--adm-line-soft);
    border-radius: var(--adm-radius);
  }

  .shift__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--adm-s2);
  }

  .shift__title,
  .shift__line,
  .shift__answered {
    margin: 0;
  }

  .shift__title {
    font-size: var(--adm-fs-h3);
    line-height: var(--adm-lh-h3);
  }

  .shift__answered {
    font-size: var(--adm-fs-small);
  }

  .shift__figures {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2) var(--adm-s6);
    margin: 0;
  }

  .shift__figures dt {
    color: var(--viz-text-secondary);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
  }

  .shift__figures dd {
    margin: 0;
    font-size: var(--adm-fs-h3);
  }

  .shift__number {
    color: var(--adm-primary);
    font-size: var(--adm-fs-title);
    line-height: var(--adm-lh-title);
  }

  .shift__bars {
    display: block;
    width: 100%;
    font-size: var(--adm-fs-label);
  }

  .shift__bars caption {
    display: block;
    text-align: left;
  }

  .shift__bars thead,
  .shift__bars thead tr {
    display: flex;
    gap: var(--adm-s4);
    margin: var(--adm-s2) 0;
  }

  .shift__key {
    text-transform: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: var(--fw-semibold);
  }

  .shift__key::before {
    width: 10px;
    height: 10px;
    background: var(--viz-primary-tint);
    border-radius: 2px;
    content: '';
  }

  .shift__key--after::before {
    background: var(--viz-primary);
  }

  .shift__bars tbody {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    gap: var(--adm-s2);
  }

  .shift__bars tbody tr {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, auto));
    justify-content: center;
    gap: 4px 6px;
  }

  .shift__bars tbody th {
    grid-row: 2;
    grid-column: 1 / -1;
    font-weight: var(--fw-semibold);
    text-align: center;
  }

  .shift__bars td {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 3px;
    height: 5.5rem;
    padding: 0;
    color: var(--viz-text-secondary);
    white-space: nowrap;
  }

  .shift__bar {
    display: block;
    flex: none;
    width: 24px;
    height: calc(var(--h) * (100% - 1.4rem));
    min-height: 2px;
    border-radius: 3px 3px 0 0;
  }

  .shift__bar--before {
    background: var(--viz-primary-tint);
  }

  .shift__bar--after {
    background: var(--viz-primary);
  }
</style>
