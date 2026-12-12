<script lang="ts">
  // A session's confidence check on Results (Phase 20): Confidence shift and Moved to confident with "N of M guests answered both", and the
  // Before and After bars of every step of the scale. Every number is lib/results/confidence-shift.js's (the session's results carry it as
  // `confidenceCheck`); nothing is counted here. No name. Before and After are told apart by their words and by lightness, never colour alone.
  import { checkSummary, type ConfidenceCheck } from '../lib/results/confidence-shift.js';

  let { check }: { check: ConfidenceCheck } = $props();
  const summary = $derived(checkSummary(check));
  const whole = (value: number) => `${Math.round(value)}%`;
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
      <table class="shift__bars">
        <caption class="muted small">Before and After: the share of guests on each step ({check.answeredBefore} Before, {check.answeredAfter} After)</caption>
        <thead><tr><th scope="col">Step</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
        <tbody>
          {#each check.distribution as row (row.value)}
            <tr>
              <th scope="row">{row.value} {check.labels[row.value - 1] ?? ''}</th>
              <td><span class="shift__bar shift__bar--before" style:width={whole(row.beforePercent)} aria-hidden="true"></span> {row.before} ({whole(row.beforePercent)})</td>
              <td><span class="shift__bar shift__bar--after" style:width={whole(row.afterPercent)} aria-hidden="true"></span> {row.after} ({whole(row.afterPercent)})</td>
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
    width: 100%;
    border-collapse: collapse;
    font-size: 0.875rem;
  }

  .shift__bars th,
  .shift__bars td {
    padding: 0.2rem 0.5rem 0.2rem 0;
    text-align: left;
    vertical-align: middle;
    border-bottom: 1px solid var(--viz-grid);
  }

  .shift__bars td {
    width: 35%;
    white-space: nowrap;
  }

  .shift__bar {
    display: inline-block;
    max-width: 60%;
    height: 0.75rem;
    vertical-align: middle;
  }

  .shift__bar--before {
    background: var(--viz-primary-tint);
  }

  .shift__bar--after {
    background: var(--viz-primary);
  }
</style>
