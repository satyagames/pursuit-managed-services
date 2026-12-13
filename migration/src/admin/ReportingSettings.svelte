<script lang="ts">
  import Modal from './ui/Modal.svelte';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import { createLoader } from '../lib/admin/loader.svelte.js';
  import * as dataService from '../lib/data/dataService.js';
  import { fieldProblem } from '../lib/access/field-values.js';
  import { errorText } from '../lib/admin/session-notice.js';
  import { DEFAULT_FISCAL_START } from '../lib/admin/session-plan.js';
  import { MIN_SAMPLE } from '../lib/results/index-math.js';
  import {
    MONTH_NAMES, fiscalChangeWords, moveQuestion, moveStoredPeriods, periodsToMove, readReportingSettings, saveReportingSettings,
  } from '../lib/admin/reporting-settings.js';

  // Reporting settings (Prompt 22, Part 2): a Super admin's (the matrix's settings.manage) screen for the two settings the Leadership dashboard reads, the
  // month the fiscal year starts in and the minimum sample. Opened from the dashboard. A new start month first says what follows it at once and what keeps
  // the quarters it was given (lib/admin/reporting-settings.js fiscalChangeWords); once saved, the stored quarters are moved only if the person asks.
  // Prompt 56, Phase 5 (design page 61): a dialog over the dashboard (ui/Modal), and its two questions are ui/ConfirmDialog, not the browser's own.
  type Settings = { fiscalYearStartMonth: number | null; minSample: number | null };
  type Moves = ReturnType<typeof periodsToMove>;
  let { access, onBack, onSaved, onToast }: {
    access: any;
    onBack: () => void;
    onSaved: () => void;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  } = $props();

  let before = $state<Settings>({ fiscalYearStartMonth: null, minSample: null });
  let month = $state(String(DEFAULT_FISCAL_START));
  let min = $state('');
  let problem = $state('');
  let saving = $state(false);
  let pending = $state<{ moves: Moves; month: number } | null>(null);
  let moving = $state('');
  /** A question asked before something is written: its words, and what Yes does. */
  let asking = $state<{ title: string; words: string; label: string; yes: () => void } | null>(null);

  const loader = createLoader({
    read: () => readReportingSettings(dataService) as Promise<Settings>,
    adopt: (read) => {
      before = read;
      month = String(before.fiscalYearStartMonth ?? DEFAULT_FISCAL_START);
      min = before.minSample === null ? '' : String(before.minSample);
    },
    words: 'Could not read the reporting settings.',
  });

  /** What the form changes, against what is stored (an empty setting is its default: June, and 10). */
  function changesOf(): Record<string, number | null> {
    const changes: Record<string, number | null> = {};
    const wantedMonth = Number(month);
    if (wantedMonth !== (before.fiscalYearStartMonth ?? DEFAULT_FISCAL_START)) changes.fiscalYearStartMonth = wantedMonth;
    const wantedMin = min.trim() === '' ? null : Number(min.trim());
    if (wantedMin !== before.minSample) changes.minSample = wantedMin; // (NaN, from words, is never the stored value: it is refused below)
    return changes;
  }

  async function storedQuarters(newMonth: number): Promise<Moves> {
    const [[sessions], summaries] = await Promise.all([dataService.readLists([{ list: 'sessions' }]), dataService.readSessionSummaries()]);
    return periodsToMove(sessions as any[], summaries as any[], newMonth);
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    const changes = changesOf();
    problem = Object.entries(changes).map(([field, value]) => fieldProblem('appsettings', field, value)).find(Boolean) ?? '';
    if (problem) return;
    if (!Object.keys(changes).length) { onToast('Nothing changed', 'info'); return; }
    saving = true;
    try {
      if ('fiscalYearStartMonth' in changes) {
        const moves = await storedQuarters(Number(changes.fiscalYearStartMonth));
        const words = fiscalChangeWords({ from: before.fiscalYearStartMonth, to: Number(changes.fiscalYearStartMonth), sessions: moves.sessions.length, summaries: moves.summaries.length });
        asking = { title: 'Change the fiscal-year start month?', words, label: 'Save settings', yes: () => void write(changes, moves) };
        return;
      }
      await write(changes, null);
    } catch (cause) {
      problem = errorText(cause, 'Could not save the reporting settings.');
    } finally {
      saving = false;
    }
  }

  async function write(changes: Record<string, number | null>, moves: Moves | null) {
    asking = null;
    saving = true;
    try {
      await saveReportingSettings(dataService, access, before, changes);
      await loader.refresh();
      onToast('Reporting settings saved', 'success');
      onSaved();
      // (The dialog closes on a save, unless stored quarters wait to be moved: then it stays, with that notice.)
      if (moves && moves.sessions.length + moves.summaries.length) pending = { moves, month: Number(changes.fiscalYearStartMonth) };
      else onBack();
    } catch (cause) {
      problem = errorText(cause, 'Could not save the reporting settings.');
    } finally {
      saving = false;
    }
  }

  function askMove() {
    if (!pending || moving) return;
    const { moves, month: to } = pending;
    asking = { title: 'Move the stored quarters?', words: moveQuestion({ sessions: moves.sessions.length, summaries: moves.summaries.length, month: to }), label: 'Move stored quarters', yes: () => void move() };
  }

  async function move() {
    asking = null;
    if (!pending || moving) return;
    const { moves, month: to } = pending;
    moving = 'Starting...';
    try {
      const done = await moveStoredPeriods(dataService, access, moves, { month: to, onProgress: (count, of) => { moving = `Moved ${count} of ${of}...`; } });
      onToast(done.failed.length ? `${done.moved} moved; ${done.failed.length} could not be` : `${done.moved} stored quarters moved`, done.failed.length ? 'error' : 'success');
      pending = null;
      onSaved();
      onBack();
    } catch (cause) {
      onToast(errorText(cause, 'Could not move the stored quarters.'), 'error');
    } finally {
      moving = '';
    }
  }
</script>

<Modal eyebrow="Super admin" title="Reporting settings" lead="Choose the reporting defaults for this dashboard. Only a Super admin changes them; each change is kept in the history of changes." focusTitle busy={saving || Boolean(moving)} testid="reporting-settings" onClose={onBack}>
  <AsyncPanel {loader}>
    {#snippet skeleton()}<p role="status">Loading the settings...</p>{/snippet}
    {#snippet content()}
    <form id="reporting-form" class="reporting__form" onsubmit={(event) => void save(event)} novalidate>
      <div class="field">
        <label class="field__label" for="reporting-month">Fiscal-year start month</label>
        <select id="reporting-month" class="select select--block" bind:value={month} disabled={saving}>
          {#each MONTH_NAMES as name, at (name)}<option value={String(at + 1)}>{name}</option>{/each}
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="reporting-min">Minimum sample</label>
        <input id="reporting-min" class="input" type="text" inputmode="numeric" autocomplete="off" bind:value={min} disabled={saving}
          aria-describedby="reporting-min-hint" aria-invalid={Boolean(problem)} />
        <p id="reporting-min-hint" class="muted">A whole number, 1 or more. Empty means {MIN_SAMPLE}. Figures below this threshold still appear with a Low sample tag.</p>
      </div>
      {#if problem}<p class="error reporting__problem" role="alert">{problem}</p>{/if}
    </form>
    {#if pending}
      <div class="reporting__move" role="status">
        <p>{pending.moves.sessions.length + pending.moves.summaries.length} stored {pending.moves.sessions.length + pending.moves.summaries.length === 1 ? 'quarter keeps' : 'quarters keep'} the old start month. The trend and the quarter-before comparisons use them until they are moved.</p>
        <button class="btn btn--small" type="button" onclick={askMove} disabled={Boolean(moving)}>{moving || 'Move stored quarters'}</button>
      </div>
    {/if}
    {/snippet}
  </AsyncPanel>
  {#snippet actions()}
    <button class="btn" type="button" onclick={onBack} disabled={saving || Boolean(moving)}>{pending ? 'Close' : 'Cancel'}</button>
    <button class="btn btn--primary" type="submit" form="reporting-form" disabled={saving || loader.loading}>{saving ? 'Saving...' : 'Save settings'}</button>
  {/snippet}
</Modal>
{#if asking}
  <ConfirmDialog title={asking.title} lead={asking.words} confirmLabel={asking.label} onConfirm={asking.yes} onCancel={() => { asking = null; }} />
{/if}

<style>
  .reporting__form {
    display: grid;
    gap: var(--adm-s4);
  }

  .reporting__form :global(.field) {
    margin: 0;
  }

  .reporting__problem {
    margin: 0;
  }

  .reporting__move {
    display: grid;
    justify-items: start;
    gap: var(--adm-s2);
    margin-top: var(--adm-s4);
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-warn-wash);
    color: var(--adm-warn-ink);
    font-size: var(--adm-fs-body);
  }

  .reporting__move p {
    margin: 0;
  }
</style>
