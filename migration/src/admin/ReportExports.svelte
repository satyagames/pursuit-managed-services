<script lang="ts">
  import { mount, unmount } from 'svelte';
  import { embeddedAssetUrl } from '../lib/brand/assets.js';
  import { DeloitteWordmark } from '../preview/index.js';
  import { APP_NAME } from '../lib/common/app-name.js';
  import { buildLeaderReport, hasMatrix, matrixLongCsv, participantAnswersCsv, reportFileName } from '../lib/exports/leader-report.js';
  import { readLeaderReportRecords } from '../lib/exports/leader-report-data.js';
  import { layoutLeaderReport } from '../lib/exports/leader-report-layout.js';
  import { writeLeaderReportPdf, type Wordmark } from '../lib/exports/leader-report-pdf.js';
  import { createMeasure, loadReportFonts } from '../lib/exports/report-fonts.js';
  import { RESULTS_PALETTE } from '../lib/results/results-palette-source.js';
  import { getSessionResults } from '../lib/admin/adminData.js';
  import { summaryCsvFile } from '../lib/exports/resultsExport.js';
  import { downloadPack } from '../lib/exports/pack-download.js';
  import Icon from './Icon.svelte';
  import LookChoice, { type Look } from './LookChoice.svelte';
  import Modal from './ui/Modal.svelte';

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

  let { sessionId, clientName = '', hideNames = false, open = $bindable(false), trigger = false, banner = false, onToast }: {
    sessionId: string;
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

  type Kind = 'pdf' | 'summary' | 'csv' | 'pack-pdf' | 'pack-pptx';
  /** The five files, in the dialog's order: a group, the row's name and its line. */
  const FILES: { kind: Kind; group: string; name: string; line: string; icon: 'file' | 'slides' | 'sheet' }[] = [
    { kind: 'pdf', group: 'For leaders', name: 'Leader report (PDF)', line: 'At a glance, question charts, and counting rules.', icon: 'file' },
    { kind: 'pack-pdf', group: 'For the room', name: 'PDF pack', line: 'Live display summary. No names.', icon: 'file' },
    { kind: 'pack-pptx', group: 'For the room', name: 'PowerPoint pack', line: 'Live display slides. No names.', icon: 'slides' },
    { kind: 'summary', group: 'Data', name: 'Summary by activity (CSV)', line: 'Totals by activity.', icon: 'sheet' },
    { kind: 'csv', group: 'Data', name: 'All answers (CSV)', line: 'Individual answers.', icon: 'sheet' },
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

  /** Saves a Blob through the browser's download (Safari on an iPad shows its own download prompt). */
  function save(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: fileName });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000); // after the browser has started the download
  }

  /**
   * The client's logo as a PNG a PDF can hold (a logo may be a WebP or an SVG). One that cannot be loaded, or that another site
   * will not let the page read, is left out: the cover has the client's name in type either way, and nothing is drawn in its place.
   */
  async function loadLogo(url: string | null) {
    if (!url) return null;
    try {
      const image = new Image();
      image.src = embeddedAssetUrl(url) as string;
      await image.decode();
      const [width, height] = [image.naturalWidth, image.naturalHeight];
      if (!width || !height) return null;
      const scale = Math.min(1, 900 / Math.max(width, height)); // sharp in print, and not a megabyte
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(width * scale), height: Math.round(height * scale) });
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
      return { data: canvas.toDataURL('image/png'), width, height };
    } catch (cause) {
      console.warn('Leader report: the client logo could not be used and is left out', cause);
      return null;
    }
  }

  /** The Deloitte wordmark the app already carries, as the shapes of its component (drawn black on the white page; the dot stays green). */
  function wordmark(): Wordmark | null {
    const host = document.createElement('div');
    const component = mount(DeloitteWordmark, { target: host });
    try {
      const svg = host.querySelector('svg');
      if (!svg) return null;
      return {
        viewBox: (svg.getAttribute('viewBox') ?? '').split(/\s+/).map(Number),
        shapes: [...svg.querySelectorAll('path, rect')].map((shape) => (shape.tagName.toLowerCase() === 'path'
          /* data colour: an SVG shape with no fill is black by the SVG rule, and the PDF is given that literal */
          ? { fill: shape.getAttribute('fill') ?? '#000000', d: shape.getAttribute('d') ?? '' }
          : { fill: shape.getAttribute('fill') ?? '#000000', rect: ['x', 'y', 'width', 'height'].map((name) => Number(shape.getAttribute(name))) })),
      };
    } finally {
      void unmount(component);
    }
  }

  const cancelled = () => new DOMException('The report was cancelled.', 'AbortError');

  /** Makes one file; true when it was saved. */
  async function run(kind: Kind): Promise<boolean> {
    if (busy) return false;
    busy = kind;
    failed = false;
    took = 0;
    part = null;
    status = 'Reading the session’s answers...';
    controller = new AbortController();
    const { signal } = controller;
    const started = performance.now();
    try {
      if (kind === 'pack-pdf' || kind === 'pack-pptx') {
        // The session pack, as the Live display makes it: the room's charts, no names, in the look chosen.
        const results = await getSessionResults(sessionId);
        if (signal.aborted) throw cancelled();
        if (!results) throw new Error('That session no longer exists.');
        status = 'Getting the pack ready...';
        const fileName = await downloadPack(kind === 'pack-pdf' ? 'pdf' : 'pptx', results, look);
        took = Math.round(performance.now() - started);
        status = `Saved ${fileName}`;
        onToast(`Saved ${fileName}`, 'success');
        return true;
      }
      if (kind === 'summary') {
        // The summary by activity: the same file as the Live display's Export CSV, read through the one reader of answers.
        const results = await getSessionResults(sessionId);
        if (signal.aborted) throw cancelled();
        if (!results) throw new Error('That session no longer exists.');
        const fileName = reportFileName('summary-by-activity', sessionId, 'csv');
        save(new Blob([summaryCsvFile(results, { name: clientName })], { type: 'text/csv;charset=utf-8' }), fileName);
        took = Math.round(performance.now() - started);
        status = `Saved ${fileName}`;
        onToast(`Saved ${fileName}`, 'success');
        return true;
      }
      const records = await readLeaderReportRecords(sessionId);
      if (signal.aborted) throw cancelled();
      if (!records) throw new Error('That session no longer exists.');
      const report = buildLeaderReport(records, { hideNames });
      let fileName: string;
      let detail: string;
      if (kind === 'csv') {
        fileName = reportFileName('participant-answers', sessionId, 'csv');
        save(new Blob([participantAnswersCsv(report)], { type: 'text/csv;charset=utf-8' }), fileName);
        // (Prompt 23: a session with Art of the Possible gets its long file as well: one line for each guest, sub-process and criterion.)
        if (hasMatrix(report)) save(new Blob([matrixLongCsv(report)], { type: 'text/csv;charset=utf-8' }), reportFileName('art-of-the-possible', sessionId, 'csv'));
        detail = `${report.participants.length} participants`;
      } else {
        status = 'Getting the report ready...';
        const [fonts, pdf, logo] = await Promise.all([loadReportFonts(), import('jspdf'), loadLogo(report.brand.logoUrl)]);
        if (signal.aborted) throw cancelled();
        const { pages } = layoutLeaderReport(report, createMeasure(fonts), { logo, palette: RESULTS_PALETTE });
        const bytes = await writeLeaderReportPdf({
          jsPDF: pdf.jsPDF, pages, fonts, wordmark: wordmark(), signal,
          properties: { title: `${report.meta.clientName} leader report`, subject: `${report.meta.eventTitle || 'Session'}, ${report.meta.dateText}`, creator: APP_NAME },
          onProgress: ({ page, pages: total }) => { status = `Preparing page ${page} of ${total}`; part = total ? page / total : null; },
        });
        fileName = reportFileName('leader-report', sessionId, 'pdf');
        save(new Blob([bytes], { type: 'application/pdf' }), fileName);
        detail = `${pages.length} pages`;
      }
      took = Math.round(performance.now() - started);
      status = `Saved ${fileName} (${detail})`;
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

  /** "Download all": the five files, one after another; it stops at the first that is cancelled or cannot be made. */
  async function runAll() {
    if (busy || all) return;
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
  <Modal title="Download session results" lead="Files are prepared in your browser. Nothing is stored." width={560} testid="downloads" busy={!!busy} onClose={() => { open = false; }}>
    <section class="report-exports" data-report-session={sessionId} aria-label="Files">
      {#each GROUPS as group, at (group)}
        <div class="report-exports__group" role="group" aria-labelledby="files-{at}-{sessionId}">
          <h3 class="report-exports__label" id="files-{at}-{sessionId}">{group}</h3>
          {#if group === 'For the room'}<LookChoice label="Look" value={look} onChange={(next) => { look = next; }} />{/if}
          <div class="report-exports__buttons">
            {#each FILES.filter((file) => file.group === group) as file (file.kind)}
              <button class="report-exports__file" type="button" aria-labelledby="name-{file.kind}-{sessionId}" aria-describedby="file-{file.kind}-{sessionId}" onclick={() => void run(file.kind)} disabled={!!busy}>
                <Icon name={file.icon} size={18} />
                <span class="report-exports__words"><strong id="name-{file.kind}-{sessionId}">{busy === file.kind ? 'Preparing...' : file.name}</strong><span id="file-{file.kind}-{sessionId}">{file.line}</span></span>
                <Icon name="download" size={18} />
              </button>
            {/each}
          </div>
        </div>
      {/each}
      {#if busy === 'pdf' || all}<div><button class="btn btn--small" type="button" onclick={cancel}>Cancel</button></div>{/if}
      {#if status}<p class="report-exports__status" class:report-exports__status--failed={failed} role={failed ? 'alert' : 'status'} data-ms={took || undefined}>{status}</p>{/if}
    </section>
    {#snippet actions()}
      <span class="report-exports__count">{FILES.length} files available</span>
      <button class="btn" type="button" onclick={() => { open = false; }}>Close</button>
      <button class="btn btn--primary" type="button" onclick={() => void runAll()} disabled={!!busy}>Download all</button>
    {/snippet}
  </Modal>
{/if}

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
