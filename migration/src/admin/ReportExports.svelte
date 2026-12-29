<script lang="ts">
  import { tick } from 'svelte';
  import { makeSessionFiles, type SessionKind } from '../lib/exports/session-files.js';
  import { wordmark } from './wordmark.js';
  import Icon from './Icon.svelte';
  import LookChoice, { type Look } from './LookChoice.svelte';
  import Modal from './ui/Modal.svelte';
  import ResultsEmail, { SEND_DIALOG } from './ResultsEmail.svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { APP_NAME } from '../lib/common/app-name.js';
  import { writeAudit } from '../lib/access/audit.js';
  import { RESULTS_WORDS, defaultBody, defaultSubject } from '../lib/access/results-mail.js';
  import { mayEmailResults } from '../lib/admin/results-email.js';
  import { saveBlob } from '../lib/exports/summary-csv.js';
  import { downloadDraft } from '../lib/admin/results-draft.js';
  import { sessionTitle } from '../lib/access/people.js';

  // The exports for leaders, for one session of the Results screen (Phase 7b): the leader report, a PDF made here in the page
  // from the session's saved answers (nothing is stored anywhere: it is made again each time); the summary by activity (Phase 13), the
  // Live display's CSV, one row per answer option; and all answers, the participant CSV, one row for each person and question. The numbers
  // are lib/exports/leader-report.js's and the chart model's; this component only reads, shows progress and saves the file.
  // Prompt 34: three groups: For leaders (the leader report), For the room (the session pack, PDF or PowerPoint, Light
  // or Dark: the Live display's files, made by lib/exports/pack-download.js) and Data (the two CSVs).
  // Prompt 56, Phase 5 (design pages 53 and 54): the files are a dialog, "Download session results", opened by Results' Download button
  // (`open`, bindable) or, with `trigger`, by a Download button of its own (the Delete warning's "Save results first"). Each file is a row
  // that makes it; "Download all" makes the five in turn. While a file is being made a green banner says which, with a bar and Cancel
  // (`banner`: drawn in the page, where this component is placed, so it stays when the dialog is closed).
  // Prompt 75, Phase 6: "Send by email" turns the dialog to the email step (admin/ResultsEmail.svelte), with "Back to downloads" at its top.
  // Prompt 80 (the 28 Dec design): it stands under the files with "Open as Outlook draft", which makes the draft here with every available file, as
  // the step would with its own first words; both only for a signed-in person who may export these results (R3), else neither is drawn. The draft asks
  // first, as the step does, whether to take the files that name guests (`asking`); with Hide names on no file does, and it does not ask.

  let { sessionId, clientName = '', hideNames = false, open = $bindable(false), trigger = false, banner = false, access = null, session = null, onToast }: {
    sessionId: string;
    /** (Prompt 75) The signed-in person's access: with it, "Send by email" is offered. */
    access?: any;
    /** (Prompt 75) The session's client, title and day, for the email's subject and its place. */
    session?: { clientId?: string; title?: string; label?: string; date?: string } | null;
    /** The dialog is open. */
    open?: boolean;
    /** Draw a Download button that opens the dialog. */
    trigger?: boolean;
    /** Draw the preparing banner here, in the page. */
    banner?: boolean;
    clientName?: string;
    /** Results' Hide names switch (Prompt 21, decision B): the leader report and the participant CSV name everyone Guest 1, Guest 2 ... */
    hideNames?: boolean;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  } = $props();

  type Kind = SessionKind;
  /** The five files, in the dialog's order: a group, the row's name and its line, and (Prompt 75, R4) whether it names guests. */
  const FILES: { kind: Kind; group: string; name: string; line: string; icon: 'file' | 'slides' | 'sheet'; names: boolean }[] = [
    { kind: 'pdf', group: 'For leaders', name: 'Leader report (PDF)', line: 'At a glance, question charts, and counting rules.', icon: 'file', names: true },
    { kind: 'pack-pdf', group: 'For the room', name: 'PDF pack', line: 'Live display summary. No names.', icon: 'file', names: false },
    { kind: 'pack-pptx', group: 'For the room', name: 'PowerPoint pack', line: 'Live display slides. No names.', icon: 'slides', names: false },
    { kind: 'summary', group: 'Data', name: 'Summary by activity (CSV)', line: 'Totals by activity.', icon: 'sheet', names: false },
    { kind: 'csv', group: 'Data', name: 'All answers (CSV)', line: 'Individual answers.', icon: 'sheet', names: true },
  ];
  const GROUPS = ['For leaders', 'For the room', 'Data'];
  const nameOf = (kind: Kind | '') => FILES.find((file) => file.kind === kind)?.name ?? '';
  let busy = $state<'' | Kind>('');
  /** "Download all": which of the five is being made (1 to 5), or 0. */
  let all = $state(0);
  /** How far the file being made is, 0 to 1, or null when it cannot be told. */
  let part = $state<number | null>(null);
  const progress = $derived(all ? (all - 1 + (part ?? 0)) / FILES.length : part);
  /** The packs' look, for this visit only (Light prints well). */
  let look = $state<Look>('light');
  let status = $state('');
  let failed = $state(false);
  let took = $state(0);
  let controller: AbortController | null = null;
  /** (Prompt 75) The dialog shows the email step, and whether that step is busy. */
  let emailing = $state(false);
  let emailBusy = $state(false);
  let drafting = $state(false);
  let asking = $state(false);
  let emailButton = $state<HTMLButtonElement>();
  let leaveOut = $state<HTMLButtonElement>();
  const day = $derived(String(session?.date ?? '').slice(0, 10));
  const target = $derived({ clientId: session?.clientId, sessionId, date: day || undefined });
  const mayEmail = $derived(mayEmailResults(access, target));
  /** The session in the email's words, and the day in the draft's file name. */
  const what = $derived(session?.label || [session ? sessionTitle(session) : '', day].filter(Boolean).join(', ') || sessionId);
  const fileDay = $derived(day || new Date().toISOString().slice(0, 10));
  // The question goes when the dialog closes or something else is done; it is asked at each press, and the keyboard starts on Leave them out.
  $effect(() => { if (!open || emailing || busy || drafting) asking = false; });
  $effect(() => leaveOut?.focus());
  function openEmail() { emailing = true; }
  /** Back to downloads: the focus goes to the button that opened the step. */
  function backToFiles() {
    emailing = false;
    void tick().then(() => emailButton?.focus());
  }
  /** The email step makes the chosen files the way the rows do, one kind after another. */
  async function makeFor(keys: string[], { signal, onStatus }: { signal: AbortSignal; onStatus: (words: string) => void }) {
    const made = [];
    for (const [at, kind] of keys.entries()) {
      onStatus(RESULTS_WORDS.making(at + 1, keys.length, nameOf(kind as Kind)));
      const { files } = await makeSessionFiles(kind as Kind, { sessionId, clientName, hideNames, look, signal, wordmark });
      made.push(...files);
    }
    return made;
  }

  /** Makes one file; true when it was saved. */
  async function run(kind: Kind): Promise<boolean> {
    if (busy || drafting) return false;
    busy = kind;
    failed = false;
    took = 0;
    part = null;
    status = 'Reading the session’s answers...';
    controller = new AbortController();
    const { signal } = controller;
    const started = performance.now();
    try {
      // (Prompt 75, Phase 1: the files are made by lib/exports/session-files.ts, which the email step uses too; this saves what it returns.)
      const { files, detail } = await makeSessionFiles(kind, {
        sessionId, clientName, hideNames, look, signal, wordmark,
        onStatus: (words) => { status = words; }, onPart: (next) => { part = next; },
      });
      for (const file of files) saveBlob(file.blob, file.name);
      const [{ name: fileName }] = files;
      took = Math.round(performance.now() - started);
      status = `Saved ${fileName}${detail ? ` (${detail})` : ''}`;
      onToast(`Saved ${fileName}`, 'success');
      return true;
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') status = 'Cancelled. Nothing was saved.';
      else {
        console.error(cause);
        failed = true;
        status = `The ${kind === 'pdf' ? 'report' : 'file'} could not be made: ${cause instanceof Error ? cause.message : 'unknown error'}`;
      }
      return false;
    } finally {
      busy = '';
      part = null;
      controller = null;
    }
  }

  /** (Prompt 80) "Open as Outlook draft": Prompt 75's draft with every available file (or those the answer left), the step's own first subject and text, and no recipient yet. */
  async function draftAll(chosen = FILES) {
    if (busy || all || drafting) return;
    drafting = true;
    failed = false;
    took = 0;
    status = '';
    controller = new AbortController();
    const { signal } = controller;
    const sender = String(access?.person?.email ?? '');
    try {
      const name = await downloadDraft({
        recipients: [], copyMe: true, sender, client: clientName, date: fileDay,
        subject: defaultSubject('session', clientName, what),
        text: defaultBody({ kind: 'session', client: clientName, session: what, sender: access?.person?.name || sender, appName: APP_NAME }),
      }, {
        make: () => makeFor(chosen.map((file) => file.kind), { signal, onStatus: (words) => { status = words; } }),
        log: (detail) => { void writeAudit(dataService, access, { action: 'results-email-draft', clientId: target.clientId ?? '', sessionId, detail }).catch(() => {}); },
      });
      status = RESULTS_WORDS.draftSaid(name, 0);
    } catch (cause) {
      failed = true;
      status = cause instanceof DOMException && cause.name === 'AbortError' ? RESULTS_WORDS.draftStopped : cause instanceof Error ? cause.message : String(cause);
    } finally {
      drafting = false;
      controller = null;
    }
  }

  /** "Download all": the five files, one after another; it stops at the first that is cancelled or cannot be made. */
  async function runAll() {
    if (busy || all || drafting) return;
    const saved: string[] = [];
    try {
      for (const [index, file] of FILES.entries()) {
        all = index + 1;
        if (!(await run(file.kind))) return;
        saved.push(file.name);
      }
      status = `Saved all ${saved.length} files`;
    } finally {
      all = 0;
    }
  }

  /** Cancel: the report stops where it is; of "Download all", the files not yet made are not made. */
  function cancel() {
    controller?.abort();
  }
</script>

{#if banner && busy}
  <div class="preparing" data-testid="preparing">
    <div class="preparing__words" role="status">
      <strong>Preparing {nameOf(busy)}...</strong>
      <span>{all ? `File ${all} of ${FILES.length}. ` : ''}{status}</span>
    </div>
    {#if busy === 'pdf' || all}<button class="btn btn--small" type="button" onclick={cancel}>Cancel</button>{/if}
    <progress class="preparing__bar" max="1" value={progress ?? undefined} aria-label="Preparing {nameOf(busy)}"></progress>
  </div>
{/if}
{#if trigger}<button class="btn btn--primary btn--small report-exports__open" type="button" onclick={() => { open = true; }}>Download<Icon name="chevron-down" size={16} /></button>{/if}
{#if open}
  <Modal {...(emailing ? { ...SEND_DIALOG, lead: RESULTS_WORDS.linkMode } : { title: 'Download session results', lead: 'Files are prepared in your browser. Nothing is stored.', width: 560 })} testid="downloads" busy={!!busy || emailBusy || drafting}
    back={emailing ? { label: RESULTS_WORDS.back, onBack: backToFiles } : undefined} actions={emailing ? undefined : footer} onClose={() => { open = false; emailing = false; }}>
    {#if emailing}
      <ResultsEmail {access} kind="session" client={clientName} {what} date={fileDay} {target} scope={sessionId} make={makeFor} {onToast} onBusy={(next) => { emailBusy = next; }}
        choices={FILES.map((file) => ({ key: file.kind, label: file.name, line: file.line, group: file.group, names: file.names && !hideNames, on: file.kind === 'pack-pdf' || file.kind === 'summary' }))} />
    {:else}
    <section class="report-exports" data-report-session={sessionId} aria-label="Files">
      {#each GROUPS as group, at (group)}
        <div class="report-exports__group" role="group" aria-labelledby="files-{at}-{sessionId}">
          <h3 class="report-exports__label" id="files-{at}-{sessionId}">{group}</h3>
          {#if group === 'For the room'}<LookChoice label="Look" value={look} onChange={(next) => { look = next; }} />{/if}
          <div class="report-exports__buttons">
            {#each FILES.filter((file) => file.group === group) as file (file.kind)}
              <button class="report-exports__file" type="button" aria-labelledby="name-{file.kind}-{sessionId}" aria-describedby="file-{file.kind}-{sessionId}" onclick={() => void run(file.kind)} disabled={!!busy || drafting}>
                <Icon name={file.icon} size={18} />
                <span class="report-exports__words"><strong id="name-{file.kind}-{sessionId}">{busy === file.kind ? 'Preparing...' : file.name}</strong><span id="file-{file.kind}-{sessionId}">{file.line}</span></span>
                <Icon name="download" size={18} />
              </button>
            {/each}
          </div>
        </div>
      {/each}
      {#if mayEmail}
        <div class="report-exports__mail">
          <button class="btn" type="button" bind:this={emailButton} onclick={openEmail} disabled={!!busy || drafting}>Send by email</button>
          <button class="btn" type="button" onclick={() => { if (hideNames) void draftAll(); else asking = true; }} disabled={!!busy || drafting} aria-describedby="draft-{sessionId}">Open as Outlook draft</button>
          <p id="draft-{sessionId}">{RESULTS_WORDS.draftHelp(FILES.length)}</p>
        </div>
      {/if}
      {#if asking}
        <div class="report-exports__mail" role="alertdialog" aria-label="Include names">
          <strong>{RESULTS_WORDS.namesAskDraft}</strong>
          <button class="btn" type="button" bind:this={leaveOut} onclick={() => void draftAll(FILES.filter((file) => !file.names))}>Leave them out</button>
          <button class="btn btn--primary" type="button" onclick={() => void draftAll()}>Include them</button>
        </div>
      {/if}
      {#if drafting}<div class="report-exports__mail"><button class="btn" type="button" onclick={cancel}>Stop</button><progress max="1" aria-label="Preparing the draft"></progress></div>{/if}
      {#if busy === 'pdf' || all}<div><button class="btn btn--small" type="button" onclick={cancel}>Cancel</button></div>{/if}
      {#if status}<p class="report-exports__status" class:report-exports__status--failed={failed} role={failed ? 'alert' : 'status'} data-ms={took || undefined}>{status}</p>{/if}
    </section>
    {/if}
  </Modal>
{/if}
{#snippet footer()}
  <span class="report-exports__count">{FILES.length} files available</span>
  <button class="btn" type="button" onclick={() => { open = false; }} disabled={drafting}>Close</button>
  <button class="btn btn--primary" type="button" onclick={() => void runAll()} disabled={!!busy || drafting}>Download all</button>
{/snippet}

<style>
  /* (Design page 53) The file being made: a green wash across the page, its name, what is happening, a bar and Cancel. */
  .preparing {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--adm-s2) var(--adm-s4);
    margin-bottom: var(--adm-s4);
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-primary-wash);
    color: var(--adm-ink);
  }

  .preparing__words {
    display: grid;
    gap: 2px;
    min-width: 0;
    font-size: var(--adm-fs-body);
    overflow-wrap: anywhere;
  }

  .preparing__words span {
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-small);
    font-variant-numeric: tabular-nums;
  }

  .preparing__bar {
    grid-column: 1 / -1;
    width: 100%;
    height: 6px;
    border: 0;
    border-radius: 3px;
    background: var(--adm-surface);
    accent-color: var(--adm-primary);
    appearance: none;
    overflow: hidden;
  }

  .preparing__bar::-webkit-progress-bar {
    background: var(--adm-surface);
  }

  .preparing__bar::-webkit-progress-value {
    background: var(--adm-primary);
  }

  .preparing__bar::-moz-progress-bar {
    background: var(--adm-primary);
  }

  .report-exports__open {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s2);
    justify-self: start;
  }

  .report-exports {
    display: grid;
    gap: var(--adm-s4);
  }

  .report-exports__group {
    display: grid;
    gap: var(--adm-s2);
  }

  .report-exports__label {
    margin: 0;
    color: var(--adm-ink);
    font-size: var(--adm-fs-body);
    font-weight: var(--fw-semibold);
    line-height: 1.4;
  }

  .report-exports__buttons {
    display: grid;
    gap: var(--adm-s2);
  }

  /* One file: its mark, its name over its line, and the download mark at the right; the whole row is the button. */
  .report-exports__file {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--adm-s3);
    width: 100%;
    min-height: 52px;
    padding: var(--adm-s2) var(--adm-s3);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
    color: var(--adm-ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .report-exports__file:hover:not(:disabled) {
    border-color: var(--adm-primary);
    background: var(--adm-primary-wash);
  }

  .report-exports__file:disabled {
    color: var(--adm-disabled-text);
    cursor: default;
  }

  .report-exports__words {
    display: grid;
    gap: 2px;
    min-width: 0;
    font-size: var(--adm-fs-body);
  }

  .report-exports__words span {
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-small);
  }

  .report-exports__file:disabled .report-exports__words span {
    color: inherit;
  }

  /* (Prompt 80) The two email ways side by side, their line under them; the names question's answers and the draft's Stop are laid out the same.
     (Stop stands over its bar, clear of where Include them was, so that a second click there does not stop the draft.) */
  .report-exports__mail {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  .report-exports__mail > .btn {
    flex: 1 1 12rem;
    min-height: var(--target-min);
  }

  .report-exports__mail > p {
    flex: 1 1 100%;
    margin: 0;
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-small);
  }

  .report-exports__mail > progress {
    flex: 1 1 100%;
    accent-color: var(--adm-primary);
  }

  .report-exports__count {
    margin-right: auto;
    align-self: center;
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-small);
  }

  .report-exports__status {
    min-width: 0;
    margin: 0;
    color: var(--adm-ink);
    font-size: var(--adm-fs-body);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }

  .report-exports__status--failed {
    color: var(--adm-bad-ink);
  }
</style>
