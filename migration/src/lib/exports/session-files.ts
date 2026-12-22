// The files of one session that Results offers (Prompt 75, Phase 1; moved out of admin/ReportExports.svelte, where Prompt 56 made them): each kind
// is made here and returned as files, { name, mime, blob, names }, unsaved. The Download dialog saves what it gets; the email step
// (admin/ResultsEmail.svelte) sends the same files, as a link or attached to an Outlook draft. Nothing is stored by making a file.
//
// The kinds: the leader report (a PDF made here from the session's saved answers; it names guests, so `names`); the session pack, PDF or PowerPoint,
// as the Live display makes it (lib/exports/pack-download.js; no names, rule 7); the summary by activity (CSV, no names); and all answers (the
// participant CSV, and with Art of the Possible its long file; both name guests). Hide names (Results' switch) makes every name Guest 1, Guest 2 in the
// files that have them. The libraries (jsPDF, PptxGenJS) are import()ed, in the admin page only. The numbers are lib/exports/leader-report.js's and
// the chart model's.
import { embeddedAssetUrl } from '../brand/assets.js';
import { APP_NAME } from '../common/app-name.js';
import { buildLeaderReport, participantFiles, reportFileName } from './leader-report.js';
import { readLeaderReportRecords } from './leader-report-data.js';
import { layoutLeaderReport } from './leader-report-layout.js';
import { writeLeaderReportPdf, type Wordmark } from './leader-report-pdf.js';
import { createMeasure, loadReportFonts } from './report-fonts.js';
import { RESULTS_PALETTE } from '../results/results-palette-source.js';
import { getSessionResults } from '../admin/adminData.js';
import { summaryFile } from './resultsExport.js';
import { packFile } from './pack-download.js';

/** A file made in the page: its name, its type, its bytes, and whether it holds guests' names. */
export type MadeFile = { name: string; mime: string; blob: Blob; names: boolean };
/** The five kinds of the Download dialog, in its order. */
export type SessionKind = 'pdf' | 'pack-pdf' | 'pack-pptx' | 'summary' | 'csv';

const cancelled = () => new DOMException('The report was cancelled.', 'AbortError');

/**
 * The client's logo as a PNG a PDF can hold (a logo may be a WebP or an SVG). One that cannot be loaded, or that another site will not let the page
 * read, is left out: the cover has the client's name in type either way, and nothing is drawn in its place.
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

export type MakeOptions = {
  sessionId: string;
  clientName?: string;
  /** Results' Hide names switch: the files that name guests call them Guest 1, Guest 2 ... */
  hideNames?: boolean;
  /** The packs' look. */
  look?: 'light' | 'dark';
  signal?: AbortSignal;
  /** What is happening, in words, as it happens. */
  onStatus?: (words: string) => void;
  /** How far the leader report is, 0 to 1, or null when it cannot be told. */
  onPart?: (part: number | null) => void;
  /** The Deloitte wordmark for the leader report's pages, handed in by the admin page (admin/wordmark.ts: this layer may not reach preview/). */
  wordmark?: () => Wordmark | null;
};

/**
 * Makes one kind's files, unsaved: { files, detail } (detail: "12 pages", "8 participants", or ''). Throws an AbortError when `signal` is aborted,
 * and in words when the session no longer exists.
 */
export async function makeSessionFiles(kind: SessionKind, { sessionId, clientName = '', hideNames = false, look = 'light', signal, onStatus = () => {}, onPart = () => {}, wordmark = () => null }: MakeOptions): Promise<{ files: MadeFile[]; detail: string }> {
  if (kind === 'pack-pdf' || kind === 'pack-pptx') {
    // The session pack, as the Live display makes it: the room's charts, no names, in the look chosen.
    const results = await getSessionResults(sessionId);
    if (signal?.aborted) throw cancelled();
    if (!results) throw new Error('That session no longer exists.');
    onStatus('Getting the pack ready...');
    return { files: [await packFile(kind === 'pack-pdf' ? 'pdf' : 'pptx', results, look)], detail: '' };
  }
  if (kind === 'summary') {
    // The summary by activity: the same file as the Live display's Export CSV, read through the one reader of answers.
    const results = await getSessionResults(sessionId);
    if (signal?.aborted) throw cancelled();
    if (!results) throw new Error('That session no longer exists.');
    return { files: [summaryFile(results, { name: clientName }, reportFileName('summary-by-activity', sessionId, 'csv'))], detail: '' };
  }
  const records = await readLeaderReportRecords(sessionId);
  if (signal?.aborted) throw cancelled();
  if (!records) throw new Error('That session no longer exists.');
  const report = buildLeaderReport(records, { hideNames });
  if (kind === 'csv') {
    // (Prompt 23: a session with Art of the Possible gets its long file as well: one line for each guest, sub-process and criterion.)
    return { files: participantFiles(report, sessionId), detail: `${report.participants.length} participants` };
  }
  onStatus('Getting the report ready...');
  const [fonts, pdf, logo] = await Promise.all([loadReportFonts(), import('jspdf'), loadLogo(report.brand.logoUrl)]);
  if (signal?.aborted) throw cancelled();
  const { pages } = layoutLeaderReport(report, createMeasure(fonts), { logo, palette: RESULTS_PALETTE });
  const bytes = await writeLeaderReportPdf({
    jsPDF: pdf.jsPDF, pages, fonts, wordmark: wordmark(), signal,
    properties: { title: `${report.meta.clientName} leader report`, subject: `${report.meta.eventTitle || 'Session'}, ${report.meta.dateText}`, creator: APP_NAME },
    onProgress: ({ page, pages: total }: { page: number; pages: number }) => { onStatus(`Preparing page ${page} of ${total}`); onPart(total ? page / total : null); },
  });
  const file = { name: reportFileName('leader-report', sessionId, 'pdf'), mime: 'application/pdf', blob: new Blob([bytes], { type: 'application/pdf' }), names: true };
  return { files: [file], detail: `${pages.length} pages` };
}
