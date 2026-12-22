// Prompt 75, Phase 1: each file Results offers is made by a function that returns it, { name, mime, blob }, and Download saves what it returns. The
// email step (admin/ResultsEmail.svelte) sends the same files, so they are made by the same functions. Nothing is stored by making a file.
// Run: node --test scripts/test-results-files.js (part of npm test, group exports).
//
// What this holds: the CSV makers return the very text the downloads saved before (byte for byte), under the same names; the packs and the leader
// report keep one maker each, which Download and the email both call; the libraries stay import()ed. What it does not hold: a PDF or a PowerPoint
// drawn in a browser (npm run look:exports, the browser specs).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { matrixLongCsv, participantAnswersCsv, participantFiles, reportFileName } from '../migration/src/lib/exports/leader-report.js';
import { summaryCsvFile, summaryFile } from '../migration/src/lib/exports/resultsExport.js';
import { dashboardFileName, dashboardReportFile, reportCsv } from '../migration/src/lib/results/dashboard-model.js';
import { vineResults } from './results-export-fixtures.js';

const source = (file) => readFile(new URL(`../migration/src/${file}`, import.meta.url), 'utf8');
/** A file's bytes, and a text's as UTF-8 (Blob.text() would drop the byte-order mark, so bytes are compared). */
const text = async (blob) => [...new Uint8Array(await blob.arrayBuffer())];
const utf8 = (words) => [...new TextEncoder().encode(words)];
const NOW = new Date('2026-12-22T10:00:00Z');

/** The least of a leader report the participant files read: one person, one answer, and (with `matrix`) an Art of the Possible question. */
function reportOf({ matrix = false } = {}) {
  return {
    meta: { clientName: 'Vine Street Partners', date: '2026-10-15' },
    summary: { confidence: null },
    at: { sortable: (at) => at ?? '' },
    participants: [{ name: 'Ada Lee', activities: [{ title: 'Getting to know us', rows: [{ prompt: 'Where?', first: 'Vine', final: 'Vine', answered: true, finalRight: true, firstRight: true, attempts: 1, at: '2026-10-15T10:00:00Z' }] }] }],
    strays: [],
    activities: matrix ? [{ title: 'Possible', questions: [{ kind: 'matrix', matrixCells: [{ name: 'Ada Lee', row: 'Billing', people: 3, criterion: 'Value', rating: 4, at: '2026-10-15T10:01:00Z' }] }] }] : [],
  };
}

describe('the CSV makers return the file Download saved before', () => {
  it('All answers: one file, the same text and name; with Art of the Possible its long file as well; both hold names', async () => {
    const plain = participantFiles(reportOf(), 's-vine-2026-10-15', NOW);
    assert.equal(plain.length, 1);
    assert.deepEqual({ name: plain[0].name, mime: plain[0].mime, names: plain[0].names }, { name: reportFileName('participant-answers', 's-vine-2026-10-15', 'csv', NOW), mime: 'text/csv;charset=utf-8', names: true });
    assert.deepEqual(await text(plain[0].blob), utf8(participantAnswersCsv(reportOf())), 'byte for byte');
    const both = participantFiles(reportOf({ matrix: true }), 's-vine-2026-10-15', NOW);
    assert.deepEqual(both.map((file) => file.name), [reportFileName('participant-answers', 's-vine-2026-10-15', 'csv', NOW), reportFileName('art-of-the-possible', 's-vine-2026-10-15', 'csv', NOW)]);
    assert.deepEqual(await text(both[1].blob), utf8(matrixLongCsv(reportOf({ matrix: true }))));
    assert.ok(both.every((file) => file.names), 'the long file names each guest as well');
  });

  it('Summary by activity: the same text, under the name the dialog gave it; it holds no names (rule 7)', async () => {
    const results = vineResults();
    const file = summaryFile(results, { name: 'Vine Street Partners' }, reportFileName('summary-by-activity', results.session.id, 'csv', NOW));
    assert.equal(file.name, reportFileName('summary-by-activity', results.session.id, 'csv', NOW));
    assert.equal(file.mime, 'text/csv;charset=utf-8');
    assert.equal(file.names, false);
    assert.deepEqual(await text(file.blob), utf8(summaryCsvFile(results, { name: 'Vine Street Partners' })));
  });

  it('the Dashboard\'s report: the same text with its byte-order mark, under dashboardFileName; no guest names', async () => {
    const board = { byClient: [{ clientId: 'vine', name: 'Vine Street Partners', index: 62, shift: { percent: 10, n: 4 }, moved: { percent: 25 }, sessions: [{ label: 'Kick-off', date: '2026-10-15', guests: 5, completed: 4, index: 62, low: false, shift: { percent: 10, n: 4 }, moved: { percent: 25 } }] }], aop: null, window: { words: 'FY27 Q2' } };
    const file = dashboardReportFile(board, NOW);
    assert.equal(file.name, dashboardFileName('FY27 Q2', NOW));
    assert.equal(file.names, false);
    assert.deepEqual(await text(file.blob), utf8(`${String.fromCharCode(0xFEFF)}${reportCsv(board)}`));
  });
});

describe('one maker for each file, which Download and the email both call', () => {
  it('the packs: packFile returns the file; downloadPack saves what it returns; the libraries stay import()ed', async () => {
    const pack = await source('lib/exports/pack-download.js');
    assert.match(pack, /export async function packFile\(kind, results, look\)/);
    assert.match(pack, /export async function downloadPack\(kind, results, look\) \{\n\s+const file = await packFile\(kind, results, look\);\n\s+saveBlob\(file\.blob, file\.name\);\n\s+return file\.name;/);
    assert.match(pack, /import\('jspdf'\), import\('pptxgenjs'\)/);
    const results = await source('lib/exports/resultsExport.js');
    assert.match(results, /export async function pdfPackFile\(results, brand = \{\}\)/);
    assert.match(results, /export async function pptxPackFile\(results, brand = \{\}\)/);
  });

  it('the Download dialog and the Dashboard make their files through the shared makers, and save what they return', async () => {
    const dialog = await source('admin/ReportExports.svelte');
    assert.match(dialog, /from '\.\.\/lib\/exports\/session-files\.js'/, 'the dialog\'s files are made in lib/exports/session-files.ts');
    const files = await source('lib/exports/session-files.ts');
    for (const name of ['packFile', 'summaryFile', 'participantFiles', 'writeLeaderReportPdf']) assert.ok(files.includes(name), name);
    assert.doesNotMatch(files, /from 'jspdf'|from 'pptxgenjs'/, 'no library is imported statically');
    const dashboard = await source('admin/LeaderDashboard.svelte');
    assert.match(dashboard, /dashboardReportFile\(board\)/);
  });
});
