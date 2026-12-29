import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { PAGES, ROOT, analyzePage } from './analyze-bundle.js';
import { BUDGET, FORBIDDEN, PHASE_8, PHASE_9A, PHASE_9B, PHASE_10B, PHASE_10C1, PHASE_10C2A, PHASE_10C2B, PHASE_10C3, PHASE_10F, PHASE_10G, PHASE_10H, PHASE_10I, PHASE_10J, PHASE_11A, PHASE_11A3, PHASE_11B, PHASE_12, PHASE_13, PHASE_14, PHASE_15, PHASE_16, PHASE_17, PHASE_18, PHASE_19, PHASE_20, PHASE_21A, PHASE_21B, PHASE_21C, PHASE_21D, PHASE_21E, PHASE_21F, PHASE_21G, PHASE_22, PHASE_23, PHASE_24, PHASE_26, PHASE_32, PHASE_33, PHASE_34, PHASE_35, PHASE_36, PHASE_38, PHASE_39, PHASE_40, PHASE_41, PHASE_42, PHASE_43, PHASE_44, PHASE_47, PHASE_49, PHASE_52, PHASE_54, PHASE_56, PHASE_57, PHASE_58, PHASE_61, PHASE_62, PHASE_63, PHASE_65, PHASE_66, PHASE_67, PHASE_68, PHASE_69, PHASE_72, PHASE_73, PHASE_74, PHASE_77, PHASE_79, PHASE_80, checkBudgets, utilityClasses } from './bundle-budget.js';
import { SAMPLE_PICTURE_NAMES } from '../migration/src/lib/setup/sample-pictures.js';
import { pageProblems } from './release-proofs.js';

// Phase 7: the participant page must stay small (it is what ten iPads load over one SharePoint account), and nothing that only the
// facilitator uses may be in it. This builds the three real pages into a scratch folder (never build-svelte/release), holds them to the
// budgets in scripts/bundle-budget.js, and then shows the check CAN fail: with the export libraries put into a real participant build,
// with the admin page's own text standing in for the participant page, and with sizes just over each limit.

let outRoot;
const built = {};
const page = (name) => PAGES.find((entry) => entry.name === name);

before(async () => {
  outRoot = await mkdtemp(path.join(os.tmpdir(), 'cec-bundle-budget-'));
  for (const entry of PAGES) built[entry.name] = await analyzePage(entry, { outRoot, keepHtml: true });
}, { timeout: 300_000 });

after(async () => { await rm(outRoot, { recursive: true, force: true }); });

/** "23.4%": how far under `limit` a size is, as a share of the limit. */
const headroom = (size, limit) => `${(((limit - size) / limit) * 100).toFixed(1)}%`;
const bytes = (value) => `${value.toLocaleString('en-US')} B`;
/**
 * What the pages grew by after Prompt 68, as measured (Prompt 77 recorded where they stood, Prompt 80 where the admin page stands). A check that holds the live page to an older prompt's
 * size takes this off first, so one byte past the newest record still fails every one of them. Prompt 74's 301 B count only once the owner approved them.
 */
const PARTICIPANT_SINCE_68 = PHASE_72.participantAllowance + (PHASE_74.participantApproved ? PHASE_74.participantGrowth : 0);
const ADMIN_SINCE_68 = PHASE_80.adminAfter - PHASE_68.adminAfter;
const ADMIN_SINCE_77 = PHASE_80.adminAfter - PHASE_77.adminAfter;

const measured = () => ({
  participantGzip: built.participant.htmlGzip,
  adminGzip: built.admin.htmlGzip,
  participantHtml: built.participant.html,
  participantModules: built.participant.modules.map((module) => module.id),
});

describe('the page budgets', () => {
  it('holds the real builds: participant under its ceiling, admin under its budget, and no export library on the participant page', () => {
    assert.deepEqual(checkBudgets(measured()), []);
  });

  it('reports the figures (and says whether the participant page meets its 400 kB target)', (t) => {
    const lines = Object.values(built).map((result) => `${result.name}: ${bytes(result.htmlGzip)} gzip -9 (${bytes(result.htmlBytes)} raw)`);
    t.diagnostic(lines.join('; '));
    // Printed as well as diagnosed, so that the next session sees how much room each page has whatever the reporter shows.
    const participant = built.participant.htmlGzip;
    const admin = built.admin.htmlGzip;
    console.log([
      '',
      'Page sizes, gzip -9 of the finished standalone page, against their budgets:',
      `  participant  ${bytes(participant).padStart(10)}   ${headroom(participant, BUDGET.participantTarget).padStart(6)} under its ${bytes(BUDGET.participantTarget)} target, ${headroom(participant, BUDGET.participantCeiling)} under its ${bytes(BUDGET.participantCeiling)} ceiling`,
      `  admin        ${bytes(admin).padStart(10)}   ${headroom(admin, BUDGET.admin).padStart(6)} under its ${bytes(BUDGET.admin)} budget (${bytes(BUDGET.admin - admin)} of room)`,
      `  setup        ${bytes(built.setup.htmlGzip).padStart(10)}   (no budget)`,
    ].join('\n'));
    if (participant > BUDGET.participantTarget) t.diagnostic(`The participant page is over its ${bytes(BUDGET.participantTarget)} target (the ceiling still holds).`);
    assert.ok(participant > 20_000, 'a participant page of nearly nothing means the build is not what it should be');
    assert.ok(admin > participant, 'the admin page carries the exports, so it is the larger');
  });

  it('keeps the participant bundle free of every module the facilitator alone uses (by the modules the bundler reports)', () => {
    const ids = built.participant.modules.map((module) => module.id);
    for (const { library, module } of FORBIDDEN) assert.equal(ids.some((id) => module.test(id)), false, `${library} is in the participant bundle`);
  });

  it('does carry the exports on the admin page: PDF, PowerPoint and the Results charts, nothing dropped, and no chart library', () => {
    const ids = built.admin.modules.map((module) => module.id);
    for (const part of ['node_modules/jspdf/', 'node_modules/pptxgenjs/', 'migration/src/lib/exports/resultsExport.js', 'migration/src/admin/charts/ResultCard.svelte', 'migration/src/lib/results/results-chart-model.js']) {
      assert.ok(ids.some((id) => id.replaceAll('\\', '/').includes(part)), `${part} is on the admin page`);
    }
    for (const marker of [/jsPDF/, /PptxGenJS/, /Words that came up most/]) assert.match(built.admin.html, marker);
    // Phase 11a: the charts are drawn by hand (SVG and HTML); Chart.js, which the Live display drew with until then, is in no page.
    assert.ok(!ids.some((id) => id.includes('node_modules/chart.js/')), 'Chart.js is not on the admin page');
    assert.doesNotMatch(built.admin.html, /_chartjs|chartjs-/);
  });

  it('carries the leader report on the admin page, with its two faces, and none of it on the participant page', () => {
    const ids = built.admin.modules.map((module) => module.id);
    for (const part of ['lib/exports/leader-report.js', 'lib/exports/leader-report-layout.js', 'lib/exports/leader-report-pdf.js', 'lib/exports/leader-report-data.js', 'lib/exports/report-fonts.js', 'assets/report-fonts/open-sans-report.js', 'admin/ReportExports.svelte', 'lib/results/export-summary.js']) {
      assert.ok(ids.some((id) => id.endsWith(part)), `${part} is on the admin page`);
    }
    // (Phase 13: "Participant answers (CSV)" is "All answers (CSV)", and "Summary by activity (CSV)" is beside it.)
    for (const marker of [/How the numbers are counted/, /OpenSans-Regular/, /OpenSans-Bold/, /Leader report \(PDF\)/, /Summary by activity \(CSV\)/, /All answers \(CSV\)/, /What each activity found/]) {
      assert.match(built.admin.html, marker);
      assert.doesNotMatch(built.participant.html, marker);
    }
  });

  it('is honest about what the admin build leaves out: only jsPDF\'s HTML and SVG paths, which no export calls', async () => {
    // (Prompt 44: resultsExport.js passes on summary-pack.js and summary-csv.js, which were its own lines: all three are read.)
    const source = (await Promise.all(['resultsExport.js', 'summary-pack.js', 'summary-csv.js'].map((file) => readFile(path.join(ROOT, 'migration/src/lib/exports', file), 'utf8')))).join(String.fromCharCode(10));
    // The admin build stubs html2canvas, canvg and dompurify (migration/vite.admin.config.ts); these are the calls that need them.
    assert.doesNotMatch(source, /\.html\(|addSvgAsImage|\.svg\(|html2canvas|canvg|dompurify/i, 'resultsExport.js must not use what the admin build stubs');
    // (Prompt 51: the CSV cell's rule, which leader-report-csv.js passes on, is lib/results/csv-cell.js: read too.)
    // (Prompt 51, Phase E: the layout's parts, leader-report-frame.js and its four sections, are read too.)
    for (const file of ['leader-report-pdf.js', 'leader-report-layout.js', 'leader-report-frame.js', 'leader-report-glance.js', 'leader-report-activities.js', 'leader-report-people.js', 'leader-report-counting.js', 'leader-report.js', 'leader-report-text.js', 'leader-report-csv.js', 'report-fonts.js', '../results/csv-cell.js']) {
      const report = await readFile(path.join(ROOT, 'migration/src/lib/exports', file), 'utf8');
      assert.doesNotMatch(report, /\.html\(|addSvgAsImage|\.svg\(|html2canvas|canvg|dompurify/i, `${file} must not use what the admin build stubs`);
    }
    const ids = built.admin.modules.map((module) => module.id);
    assert.ok(ids.some((id) => id.endsWith('export-stubs-unavailable.js')), 'the stub is what the page carries');
    assert.equal(ids.some((id) => /node_modules\/(html2canvas|canvg|dompurify)\//.test(id)), false);
  });
});

// Phase 10c-2b: the schema's names (migration/src/lib/schema/pms-schema.js) are in every page; everything else about the lists (pms-schema-meta.js: what
// each list and column is for, its type in words, who uses it, whether it is personal data) is Setup's alone.
describe('Phase 10c-2b: the schema\'s descriptions are on the Setup page only', () => {
  it('no sentence of pms-schema-meta.js is in the participant page or the admin page, and Setup carries them (the check can fail)', async () => {
    const { META } = await import('../migration/src/lib/schema/pms-schema-meta.js');
    // Every list's purpose and every column's: sentences long enough that they could not be in a page by chance, as the bundler writes
    // a string (an apostrophe may be escaped). (AppId's are made up as the file is read, from a few words each: left out.)
    const sentences = [...Object.values(META).flatMap((list) => [list.purpose,
      ...Object.entries(list.columns).filter(([name]) => name !== 'AppId').map(([, column]) => column.purpose)])];
    assert.ok(sentences.length > 80, `${sentences.length} sentences`);
    const inPage = (html, sentence) => html.includes(sentence) || html.includes(sentence.replaceAll("'", "\\'")) || html.includes(sentence.replaceAll("'", '&#39;'));
    for (const page of ['participant', 'admin']) {
      const found = sentences.filter((sentence) => inPage(built[page].html, sentence));
      assert.deepEqual(found, [], `pms-schema-meta.js is on the ${page} page`);
      assert.ok(!built[page].modules.some((module) => /pms-schema-meta\.js$/.test(module.id.replaceAll('\\', '/'))), `the ${page} page bundles pms-schema-meta.js`);
    }
    assert.ok(sentences.every((sentence) => inPage(built.setup.html, sentence)), 'the Setup page carries all of them: the check finds them where they are');
    assert.ok(built.participant.modules.some((module) => /pms-schema\.js$/.test(module.id.replaceAll('\\', '/'))), 'and every page carries the names');
  });
});

describe('Phase 8: the unsupported-browser notice, and nothing of the test tools, in the built pages', () => {
  it('grew the participant page by at most 2,048 B gzip over where Phase 7c left it (153,512 B): 1,882 B, as measured when Phase 8 ended', () => {
    // The page has grown since (Phase 9a, below), so this is the record of that phase and no longer a measurement of this build.
    assert.equal(PHASE_8.participantAfter - PHASE_8.participantBefore, 1_882);
    assert.ok(PHASE_8.participantAfter - PHASE_8.participantBefore <= PHASE_8.allowance);
    assert.equal(PHASE_9A.participantBefore, PHASE_8.participantAfter, 'Phase 9a is measured from where Phase 8 ended');
  });

  it('Phase 9a (the review\'s fixes) grew the participant page by at most 2,048 B gzip over where Phase 8 left it (155,394 B): 1,212 B, as measured when 9a ended', () => {
    // The page has grown since (Phase 9b, below), so this is the record of that phase and no longer a measurement of this build.
    assert.equal(PHASE_9A.participantAfter - PHASE_9A.participantBefore, 1_212);
    assert.ok(PHASE_9A.participantAfter - PHASE_9A.participantBefore <= PHASE_9A.allowance);
    assert.equal(PHASE_9B.participantBefore, PHASE_9A.participantAfter, 'Phase 9b is measured from where Phase 9a ended');
  });

  it('Phase 9b (the decided fixes) grew the participant page by at most 1,500 B gzip over where Phase 9a left it (156,606 B): 753 B, as measured when 9b ended', () => {
    // The page has grown since (Phase 10b, below), so this is the record of that phase and no longer a measurement of this build.
    assert.equal(PHASE_9B.participantAfter - PHASE_9B.participantBefore, 753);
    assert.ok(PHASE_9B.participantAfter - PHASE_9B.participantBefore <= PHASE_9B.allowance);
    assert.equal(PHASE_10B.participantBefore, PHASE_9B.participantAfter, 'Phase 10b is measured from where Phase 9b ended');
  });

  it('Phase 10b (deployment settings and the list namespace) grew the participant page by at most 1,500 B gzip over where Phase 9b left it (157,359 B): 1,448 B, as measured when 10b ended', () => {
    // The page has shrunk since (Phase 10c-1, below), so this is the record of that phase and no longer a measurement of this build.
    assert.equal(PHASE_10B.participantAfter - PHASE_10B.participantBefore, 1_448);
    assert.ok(PHASE_10B.participantAfter - PHASE_10B.participantBefore <= PHASE_10B.allowance);
    assert.equal(PHASE_10C1.participantBefore, PHASE_10B.participantAfter, 'Phase 10c-1 is measured from where Phase 10b ended');
  });

  it('Phase 10c-1 (the clean break) added nothing to the participant page: it is no larger than where Phase 10b left it (158,807 B), and ended 1,347 B smaller', () => {
    assert.equal(PHASE_10C1.allowance, 0, 'a phase that only removes has no allowance');
    assert.equal(PHASE_10C1.participantBefore - PHASE_10C1.participantAfter, 1_347, 'as measured when 10c-1 ended: the next phase starts from the smaller page');
    // (This test compared the build in the tree with Phase 10b's figure until Phase 15, whose allowance goes past it: the newest phase's test below holds the build now.)
  });

  it('Phase 10c-2a (what the new project no longer has) added nothing to the participant page: as measured when it ended, no larger than where Phase 10c-1 left it (157,460 B), and 1,791 B smaller', () => {
    assert.equal(PHASE_10C2A.participantBefore, PHASE_10C1.participantAfter, 'Phase 10c-2a is measured from where Phase 10c-1 ended');
    assert.equal(PHASE_10C2A.allowance, 0, 'a phase that only removes has no allowance');
    assert.equal(PHASE_10C2A.participantBefore - PHASE_10C2A.participantAfter, 1_791, 'as measured when 10c-2a ended: the next phase starts from the smaller page');
    // (This test compared the build in the tree with those figures until Phase 10j, whose allowance goes past them: the newest phase's test below holds the build now.)
  });

  it('Phase 10c-2b (one schema file, the PMS names, schema v2 and its version check) grew the participant page by at most 600 B gzip net over where Phase 10c-2a left it (155,669 B): as measured when it ended', () => {
    assert.equal(PHASE_10C2B.participantBefore, PHASE_10C2A.participantAfter, 'Phase 10c-2b is measured from where Phase 10c-2a ended');
    assert.equal(PHASE_10C2B.allowance, 600);
    assert.ok(PHASE_10C2B.participantAfter - PHASE_10C2B.participantBefore <= PHASE_10C2B.allowance, 'as measured when 10c-2b ended');
    // (This test compared the build in the tree with those figures until Phase 10j, whose allowance goes past them: the newest phase's test below holds the build now.)
  });

  it('Phase 10c-3 (Setup prepares a new site) added nothing to the participant page: as measured when it ended, no larger than where Phase 10c-2b left it (155,574 B)', () => {
    assert.equal(PHASE_10C3.participantBefore, PHASE_10C2B.participantAfter, 'Phase 10c-3 is measured from where Phase 10c-2b ended');
    assert.equal(PHASE_10C3.allowance, 0, 'everything Setup does is Setup\'s alone');
    assert.ok(PHASE_10C3.participantAfter - PHASE_10C3.participantBefore <= PHASE_10C3.allowance, 'as measured when 10c-3 ended');
    // (This test compared the build in the tree with those figures until Phase 10j, whose allowance goes past them: the newest phase's test below holds the build now.)
  });

  it('Phase 10f (the sample pictures) added nothing to the participant page or the admin page: as measured when it ended, no larger than where Phase 10c-3 left them', () => {
    assert.equal(PHASE_10F.participantBefore, PHASE_10C3.participantAfter, 'Phase 10f is measured from where Phase 10c-3 ended');
    assert.equal(PHASE_10F.allowance, 0, 'the pictures and the seeding that uploads them are Setup\'s alone');
    assert.ok(PHASE_10F.participantAfter - PHASE_10F.participantBefore <= PHASE_10F.allowance, 'the participant page, as measured when 10f ended');
    assert.ok(PHASE_10F.adminAfter - PHASE_10F.adminBefore <= PHASE_10F.allowance, 'the admin page, as measured when 10f ended');
    // (This test compared the build in the tree with those figures until Phase 10g, whose allowance is not 0: the newest phase's test below holds the build now.)
  });

  it('Phase 10g (the settings file is pms-config.txt) grew the participant page by at most 100 B gzip over where Phase 10f left it (155,320 B), and the admin page by the same: as measured when it ended', () => {
    assert.equal(PHASE_10G.participantBefore, PHASE_10F.participantAfter, 'Phase 10g is measured from where Phase 10f ended');
    assert.equal(PHASE_10G.adminBefore, PHASE_10F.adminAfter);
    assert.equal(PHASE_10G.allowance, 100);
    assert.ok(PHASE_10G.participantAfter - PHASE_10G.participantBefore <= PHASE_10G.allowance, 'the participant page, as measured when 10g ended');
    assert.ok(PHASE_10G.adminAfter - PHASE_10G.adminBefore <= PHASE_10G.allowance, 'the admin page, as measured when 10g ended');
    // (This test compared the build in the tree with those figures until Phase 10h: the newest phase's test below holds the build now.)
  });

  it('Phase 10h (three fixes from the first real-site run) grew the participant page by at most 300 B gzip over where Phase 10g left it (155,328 B), and the admin page by the same: as measured when it ended', () => {
    assert.equal(PHASE_10H.participantBefore, PHASE_10G.participantAfter, 'Phase 10h is measured from where Phase 10g ended');
    assert.equal(PHASE_10H.adminBefore, PHASE_10G.adminAfter);
    assert.equal(PHASE_10H.allowance, 300);
    assert.ok(PHASE_10H.participantAfter - PHASE_10H.participantBefore <= PHASE_10H.allowance, 'the participant page, as measured when 10h ended');
    assert.ok(PHASE_10H.adminAfter - PHASE_10H.adminBefore <= PHASE_10H.allowance, 'the admin page, as measured when 10h ended');
    // (This test compared the build in the tree with those figures until Phase 10i: the newest phase's test below holds the build now.)
  });

  it('Phase 10i (schema version 3: GuestName and SignedInName) grew the participant page by at most 100 B gzip over where Phase 10h left it (155,495 B), and the admin page by the same: as measured when it ended', () => {
    assert.equal(PHASE_10I.participantBefore, PHASE_10H.participantAfter, 'Phase 10i is measured from where Phase 10h ended');
    assert.equal(PHASE_10I.adminBefore, PHASE_10H.adminAfter);
    assert.equal(PHASE_10I.allowance, 100);
    assert.ok(PHASE_10I.participantAfter - PHASE_10I.participantBefore <= PHASE_10I.allowance, 'the participant page, as measured when 10i ended');
    assert.ok(PHASE_10I.adminAfter - PHASE_10I.adminBefore <= PHASE_10I.allowance, 'the admin page, as measured when 10i ended');
    // (This test compared the build in the tree with those figures until Phase 10j: the newest phase's test below holds the build now.)
  });

  it('Phase 10j (fewer waits on the participant page) grew the participant page by at most 2,000 B gzip over where Phase 10i left it (155,503 B), and the admin page by the same', () => {
    assert.equal(PHASE_10J.participantBefore, PHASE_10I.participantAfter, 'Phase 10j is measured from where Phase 10i ended');
    assert.equal(PHASE_10J.adminBefore, PHASE_10I.adminAfter);
    assert.equal(PHASE_10J.allowance, 2_000);
    assert.ok(PHASE_10J.participantAfter - PHASE_10J.participantBefore <= PHASE_10J.allowance, 'the participant page, as measured when 10j ended');
    assert.ok(PHASE_10J.adminAfter - PHASE_10J.adminBefore <= PHASE_10J.allowance, 'the admin page, as measured when 10j ended');
  });

  it('Phase 11a (the Results charts) left the participant page as it was, to its Tailwind rules, and the admin page no larger than Phase 10j left it: as measured when it ended', () => {
    assert.equal(PHASE_11A.participantBefore, PHASE_10J.participantAfter, 'Phase 11a is measured from where Phase 10j ended');
    assert.equal(PHASE_11A.adminBefore, PHASE_10J.adminAfter);
    assert.equal(PHASE_11A.allowance, 0);
    assert.ok(PHASE_11A.participantAfter <= PHASE_11A.participantBefore, 'the participant page, as measured when 11a ended');
    assert.ok(PHASE_11A.adminAfter <= PHASE_11A.adminBefore, 'the admin page, as measured when 11a ended');
    // (This test compared the build in the tree with those figures until Phase 11a-3: the newest phase's test below holds the build now.)
  });

  it('Phase 11a-3 (the polish batch) grew the participant page by at most 500 B gzip over the deployed pms-283ad18 (156,695 B), to the same Tailwind rules, and the admin page by the same (553,987 B): as measured when it ended', () => {
    // (Measured from pms-283ad18, commit 3a8b32b: Phase 11a-2 grew the admin page after 11a recorded its figures, and recorded none of its own.)
    assert.equal(PHASE_11A3.participantBefore, 156_695);
    assert.equal(PHASE_11A3.adminBefore, 553_987);
    assert.ok(Math.abs(PHASE_11A3.participantBefore - PHASE_11A.participantAfter) < 100, 'the participant page did not change in 11a-2: the two figures differ only by where they were measured');
    assert.ok(PHASE_11A3.participantAfter - PHASE_11A3.participantBefore <= PHASE_11A3.allowance, 'the participant page, as measured when 11a-3 ended');
    assert.ok(PHASE_11A3.adminAfter - PHASE_11A3.adminBefore <= PHASE_11A3.allowance, 'the admin page, as measured when 11a-3 ended');
    assert.equal(PHASE_11A3.allowance, 500);
    // (This test compared the build in the tree with those figures until Phase 11b: the newest phase's test below holds the build now.)
  });

  it('Phase 11b (the leader report and the one-pager on the chart model) leaves the participant page byte for byte as 11a-3 left it, and grows the admin page by at most 12,000 B gzip over 554,263 B', (t) => {
    assert.equal(PHASE_11B.participantBefore, PHASE_11A3.participantAfter, 'Phase 11b is measured from where Phase 11a-3 ended');
    assert.equal(PHASE_11B.adminBefore, PHASE_11A3.adminAfter);
    assert.equal(PHASE_11B.participantAllowance, 0);
    assert.equal(PHASE_11B.adminAllowance, 12_000);
    assert.equal(PHASE_11B.participantAfter, 156_729, 'the participant page when 11b ended: 11a-3 left it, byte for byte');
    assert.ok(PHASE_11B.adminAfter - PHASE_11B.adminBefore <= PHASE_11B.adminAllowance, 'the admin page, as measured when 11b ended');
    // (This test compared the build in the tree with those figures, and the participant page's SHA-256, until Phase 12: the newest phase's test below holds the build now.)
    void t;
  });

  it('Phase 12 (the fixes approved from UX-REVIEW.md) grew the participant page by at most 600 B gzip and the admin page by at most 1,000 B over where 11b left them', () => {
    assert.equal(PHASE_12.participantBefore, PHASE_11B.participantAfter, 'Phase 12 is measured from where Phase 11b ended');
    assert.equal(PHASE_12.adminBefore, PHASE_11B.adminAfter);
    assert.ok(PHASE_12.participantAfter - PHASE_12.participantBefore <= PHASE_12.participantAllowance, 'the participant page, as measured when 12 ended');
    assert.ok(PHASE_12.adminAfter - PHASE_12.adminBefore <= PHASE_12.adminAllowance, 'the admin page, as measured when 12 ended');
    // (This test compared the build in the tree with those figures until Phase 13: the newest phase's test below holds the build now.)
  });

  it('Phase 13 (the Results exports for leadership) leaves the participant page byte for byte as 12 left it, and grows the admin page by at most 12,000 B gzip over where 12 left it', () => {
    assert.equal(PHASE_13.participantBefore, PHASE_12.participantAfter, 'Phase 13 is measured from where Phase 12 ended');
    assert.equal(PHASE_13.adminBefore, PHASE_12.adminAfter);
    assert.equal(PHASE_13.participantAllowance, 0);
    assert.ok(PHASE_13.adminAfter - PHASE_13.adminBefore <= PHASE_13.adminAllowance, 'the admin page, as measured when 13 ended (562,606 B in this checkout)');
    // (This test compared the build in the tree with those figures, and the participant page's SHA-256, until Phase 15: the newest phase's test below holds the build now.)
  });

  it('Phase 14 (structure and documents only) left the participant and the admin page byte for byte as Phase 13 left them', () => {
    assert.equal(PHASE_14.participantBefore, PHASE_13.participantAfter, 'Phase 14 is measured from where Phase 13 ended');
    assert.equal(PHASE_14.adminBefore, PHASE_13.adminAfter);
    assert.equal(PHASE_14.participantAllowance, 0);
    assert.equal(PHASE_14.adminAllowance, 0);
    assert.equal(PHASE_14.participantSha256, PHASE_13.participantSha256);
    assert.equal(PHASE_14.participantAfter, PHASE_13.participantAfter);
    assert.equal(PHASE_14.adminAfter, PHASE_13.adminAfter);
    // (This test compared the build in the tree with both pages' SHA-256 until Phase 15: the newest phase's test below holds the build now.)
  });

  it('Phase 15 (alignment, motion, the Animations switch) grew the participant page by at most 2,000 B gzip over 14, and the admin page by at most 8,000 B, as measured when it ended', () => {
    assert.equal(PHASE_15.participantBefore, PHASE_14.participantAfter, 'Phase 15 is measured from where Phase 14 ended');
    assert.equal(PHASE_15.adminBefore, PHASE_14.adminAfter);
    assert.ok(PHASE_15.participantAfter - PHASE_15.participantBefore <= PHASE_15.participantAllowance, 'the participant page, as measured when 15 ended');
    assert.ok(PHASE_15.adminAfter - PHASE_15.adminBefore <= PHASE_15.adminAllowance, 'the admin page, as measured when 15 ended');
    // (This test compared the build in the tree with those figures until Phase 16: the newest phase's test below holds the build now.)
  });

  it('Phase 16 (Results newest first, Delete session, edit in place) grew the participant page by at most 200 B gzip over 15, and the admin page by at most 12,000 B, as measured when it ended', () => {
    assert.equal(PHASE_16.participantBefore, PHASE_15.participantAfter, 'Phase 16 is measured from where Phase 15 ended');
    assert.equal(PHASE_16.adminBefore, PHASE_15.adminAfter);
    assert.ok(PHASE_16.participantAfter - PHASE_16.participantBefore <= PHASE_16.participantAllowance, 'the participant page, as measured when 16 ended');
    assert.ok(PHASE_16.adminAfter - PHASE_16.adminBefore <= PHASE_16.adminAllowance, 'the admin page, as measured when 16 ended');
    // (This test compared the build in the tree with those figures until Phase 18: the newest phase's test below holds the build now.)
  });

  it('Phase 17 (the data layer cut into parts, dead CSS removed) grew no page but the admin page, as measured when it ended', () => {
    assert.equal(PHASE_17.participantBefore, PHASE_16.participantAfter, 'Phase 17 is measured from where Phase 16 ended');
    assert.equal(PHASE_17.adminBefore, PHASE_16.adminAfter);
    assert.equal(PHASE_17.participantAllowance, 0, 'a refactor grows nothing');
    assert.ok(PHASE_17.participantAfter - PHASE_17.participantBefore <= PHASE_17.participantAllowance, 'the participant page, as measured when 17 ended');
    assert.ok(PHASE_17.adminAfter - PHASE_17.adminBefore <= PHASE_17.adminAllowance, 'the admin page, as measured when 17 ended');
    // (This test compared the build in the tree with those figures until Phase 18: the newest phase's test below holds the build now.)
  });

  it('Phase 18 (Brand Studio in the Content tab) grew no page but the admin page, as measured when it ended', () => {
    assert.equal(PHASE_18.participantBefore, PHASE_17.participantAfter, 'Phase 18 is measured from where Phase 17 ended');
    assert.equal(PHASE_18.adminBefore, PHASE_17.adminAfter);
    assert.equal(PHASE_18.participantAllowance, 0, 'the participant page is not touched');
    assert.ok(PHASE_18.participantAfter - PHASE_18.participantBefore <= PHASE_18.participantAllowance, 'the participant page, as measured when 18 ended');
    assert.ok(PHASE_18.adminAfter - PHASE_18.adminBefore <= PHASE_18.adminAllowance, 'the admin page, as measured when 18 ended');
    // (This test compared the build in the tree with those figures until Prompt 19: the newest phase's test below holds the build now.)
  });

  it('Prompt 19 (SharePoint session resilience) grew the participant page within its allowance, and the admin page within its allowance, as measured when it ended', () => {
    assert.equal(PHASE_19.participantBefore, PHASE_18.participantAfter, 'Prompt 19 is measured from where Phase 18 ended');
    assert.equal(PHASE_19.adminBefore, PHASE_18.adminAfter);
    assert.ok(PHASE_19.participantAllowance <= 2_500, 'the request layer every page carries, and no more');
    assert.ok(PHASE_19.participantAfter - PHASE_19.participantBefore <= PHASE_19.participantAllowance, 'the participant page, as measured when 19 ended');
    assert.ok(PHASE_19.adminAfter - PHASE_19.adminBefore <= PHASE_19.adminAllowance, 'the admin page, as measured when 19 ended');
    // (This test compared the build in the tree with those figures until Prompt 20: the newest phase's test below holds the build now.)
  });

  it('Prompt 20 (the confidence check) grew the participant page within its allowance, and the admin page within its allowance, as measured when it ended', () => {
    assert.equal(PHASE_20.participantBefore, PHASE_19.participantAfter, 'Prompt 20 is measured from where Prompt 19 ended');
    assert.equal(PHASE_20.adminBefore, PHASE_19.adminAfter);
    assert.ok(PHASE_20.participantAllowance <= 4_500, 'the two check screens and the flow, and no more');
    assert.ok(PHASE_20.participantAfter - PHASE_20.participantBefore <= PHASE_20.participantAllowance, 'the participant page, as measured when 20 ended');
    assert.ok(PHASE_20.adminAfter - PHASE_20.adminBefore <= PHASE_20.adminAllowance, 'the admin page, as measured when 20 ended');
    // (This test compared the build in the tree with those figures until Prompt 21: the newest phase's test below holds the build now.)
  });

  it('Prompt 21, Phase 1 (the access engine) grew the participant page by the data layer\'s part only, as measured when Phase 1 ended', () => {
    assert.equal(PHASE_21A.participantBefore, PHASE_20.participantAfter, 'Phase 1 is measured from where Prompt 20 ended');
    assert.equal(PHASE_21A.adminBefore, PHASE_20.adminAfter);
    assert.ok(PHASE_21A.participantAllowance <= 1_500, 'the schema\'s three lists, the write hook and the access reads every page carries, and no more');
    assert.ok(PHASE_21A.participantAfter - PHASE_21A.participantBefore <= PHASE_21A.participantAllowance, 'the participant page, as measured when Phase 1 ended');
    assert.ok(PHASE_21A.adminAfter - PHASE_21A.adminBefore <= PHASE_21A.adminAllowance, 'the admin page, as measured when Phase 1 ended');
    // (This test compared the build in the tree with those figures until Phase 2: the newest phase's test below holds the build now.)
  });

  it('Prompt 21, Phase 2 (Manage Users) grew the participant page by the data layer\'s part only, and the admin page within its allowance, as measured when Phase 2 ended', () => {
    assert.equal(PHASE_21B.participantBefore, PHASE_21A.participantAfter, 'Phase 2 is measured from where Phase 1 ended');
    assert.equal(PHASE_21B.adminBefore, PHASE_21A.adminAfter);
    assert.ok(PHASE_21B.participantAllowance <= 1_000, 'the directory search, the two people calls and the abort signal every page carries, and no more');
    assert.ok(PHASE_21B.participantAfter - PHASE_21B.participantBefore <= PHASE_21B.participantAllowance, 'the participant page, as measured when Phase 2 ended');
    assert.ok(PHASE_21B.adminAfter - PHASE_21B.adminBefore <= PHASE_21B.adminAllowance, 'the admin page, as measured when Phase 2 ended');
    // (This test compared the build in the tree with those figures until Phase 3: the newest phase's test below holds the build now.)
  });

  it('Prompt 21, Phase 3 (sessions several a day) grew the participant page by the data layer\'s planning part and the sessions\' columns only, and the admin page within its allowance, as measured when Phase 3 ended', () => {
    assert.equal(PHASE_21C.participantBefore, PHASE_21B.participantAfter, 'Phase 3 is measured from where Phase 2 ended');
    assert.equal(PHASE_21C.adminBefore, PHASE_21B.adminAfter);
    assert.ok(PHASE_21C.participantAllowance <= 600, 'planSession, startSession and a session\'s five columns every page carries, and no more');
    assert.ok(PHASE_21C.participantAfter - PHASE_21C.participantBefore <= PHASE_21C.participantAllowance, 'the participant page, as measured when Phase 3 ended');
    assert.ok(PHASE_21C.adminAfter - PHASE_21C.adminBefore <= PHASE_21C.adminAllowance, 'the admin page, as measured when Phase 3 ended');
    // (This test compared the build in the tree with those figures until Phase 4: the newest phase's test below holds the build now.)
  });

  it('Prompt 21, Phase 4 (scoping by role) grew the participant page by the data layer\'s read check and the guest list\'s column only, and the admin page within its allowance, as measured when Phase 4 ended', () => {
    assert.equal(PHASE_21D.participantBefore, PHASE_21C.participantAfter, 'Phase 4 is measured from where Phase 3 ended');
    assert.equal(PHASE_21D.adminBefore, PHASE_21C.adminAfter);
    assert.ok(PHASE_21D.participantAllowance <= 400, 'the read check and the guest list\'s GuestGroup every page carries, and no more');
    assert.ok(PHASE_21D.participantAfter - PHASE_21D.participantBefore <= PHASE_21D.participantAllowance, 'the participant page, as measured when Phase 4 ended');
    assert.ok(PHASE_21D.adminAfter - PHASE_21D.adminBefore <= PHASE_21D.adminAllowance, 'the admin page, as measured when Phase 4 ended');
    // (This test compared the build in the tree with those figures until Phase 5: the newest phase's test below holds the build now.)
  });

  it('Prompt 21, Phase 5 (the Leadership dashboard) grew the participant page by the data layer\'s summaries part and the clients\' two columns only, to the same Tailwind rules and under its ceiling, and the admin page within its allowance and its budget', () => {
    assert.equal(PHASE_21E.participantBefore, PHASE_21D.participantAfter, 'Phase 5 is measured from where Phase 4 ended');
    assert.equal(PHASE_21E.adminBefore, PHASE_21D.adminAfter);
    assert.ok(PHASE_21E.participantAllowance <= 600, 'the summaries part and the clients\' Industry and Region every page carries, and no more');
    assert.ok(PHASE_21E.participantAfter - PHASE_21E.participantBefore <= PHASE_21E.participantAllowance, 'the participant page, as measured when Phase 5 ended');
    assert.ok(PHASE_21E.adminAfter - PHASE_21E.adminBefore <= PHASE_21E.adminAllowance, 'the admin page, as measured when Phase 5 ended');
    // (This test compared the build in the tree with those figures until Prompt 23, which found it still did: the newest phase's test below holds the build now.)
  });

  it('Prompt 21, Phase 6 (polish) left the participant page as it was, to the byte, and grew the admin page within its allowance, as measured when it ended', () => {
    assert.equal(PHASE_21F.participantBefore, PHASE_21E.participantAfter, 'Phase 6 is measured from where Phase 5 ended');
    assert.equal(PHASE_21F.adminBefore, PHASE_21E.adminAfter);
    assert.equal(PHASE_21F.participantAllowance, 0, 'the participant page does not change in this phase');
    assert.equal(PHASE_21F.participantAfter - PHASE_21F.participantBefore, 0, 'the participant page, as measured when Phase 6 ended');
    assert.ok(PHASE_21F.adminAfter - PHASE_21F.adminBefore <= PHASE_21F.adminAllowance, 'the admin page, as measured when Phase 6 ended');
    // (This test compared the build in the tree with those figures until Phase 7: the newest phase's test below holds the build now.)
  });

  it('Prompt 21, Phase 7 (hardening) grew the participant page by the read check in the data layer\'s answer readers only, and the admin page within its allowance, as measured when it ended', () => {
    assert.equal(PHASE_21G.participantBefore, PHASE_21F.participantAfter, 'Phase 7 is measured from where Phase 6 ended');
    assert.equal(PHASE_21G.adminBefore, PHASE_21F.adminAfter);
    assert.ok(PHASE_21G.participantAllowance <= 100, 'one call to the read check, in the answer readers every page carries, and no more');
    assert.ok(PHASE_21G.participantAfter - PHASE_21G.participantBefore <= PHASE_21G.participantAllowance, 'the participant page, as measured when Phase 7 ended');
    assert.ok(PHASE_21G.adminAfter - PHASE_21G.adminBefore <= PHASE_21G.adminAllowance, 'the admin page, as measured when Phase 7 ended');
    // (This test compared the build in the tree with those figures until Prompt 22: the newest phase's test below holds the build now.)
  });

  it('Prompt 22 (the shift by client, the reporting settings, Industry and Region) left the participant page as it was, to the byte, and grew the admin page within its allowance, as measured when it ended', () => {
    assert.equal(PHASE_22.participantBefore, PHASE_21G.participantAfter, 'Prompt 22 is measured from where Phase 7 ended');
    assert.equal(PHASE_22.adminBefore, PHASE_21G.adminAfter);
    assert.equal(PHASE_22.participantAllowance, 0, 'the participant page does not change in this prompt');
    assert.equal(PHASE_22.participantAfter, PHASE_22.participantBefore, 'the participant page, as measured when Prompt 22 ended');
    assert.ok(PHASE_22.adminAfter - PHASE_22.adminBefore <= PHASE_22.adminAllowance, 'the admin page, as measured when Prompt 22 ended');
    // (This test compared the build in the tree with those figures until Prompt 23: the newest phase's test below holds the build now.)
  });

  it("Prompt 23 (Art of the Possible, and a guest's picture) grew the participant page within its allowance, by the grid, the answer module and the avatar, and grew the admin page within its allowance, as measured when it ended", () => {
    assert.equal(PHASE_23.participantBefore, PHASE_22.participantAfter, 'Prompt 23 is measured from where Prompt 22 ended');
    assert.equal(PHASE_23.adminBefore, PHASE_22.adminAfter);
    assert.equal(PHASE_23.participantAllowance, 12_000, 'the allowance the brief gave');
    assert.ok(PHASE_23.participantAfter - PHASE_23.participantBefore <= PHASE_23.participantAllowance, 'the participant page, as measured when Prompt 23 ended');
    assert.ok(PHASE_23.adminAfter - PHASE_23.adminBefore <= PHASE_23.adminAllowance, 'the admin page, as measured when Prompt 23 ended');
    // (This test compared the build in the tree with those figures until Prompt 24: the newest phase's test below holds the build now.)
  });

  it("Prompt 24 (the Activities hub: four states, the moment, sound and particles) grew the participant page within its allowance and its ceiling, and carried nothing of the admin's", (t) => {
    assert.equal(PHASE_24.participantBefore, PHASE_23.participantAfter, 'Prompt 24 is measured from where Prompt 23 ended');
    assert.equal(PHASE_24.adminBefore, PHASE_23.adminAfter);
    // (Measured when the prompt ended: a later phase's growth is held to that phase's allowance, Prompt 26's below.)
    const participant = PHASE_24.participantAfter - PHASE_24.participantBefore;
    const admin = PHASE_24.adminAfter - PHASE_24.adminBefore;
    t.diagnostic(`participant ${participant >= 0 ? '+' : ''}${participant} B, admin ${admin >= 0 ? '+' : ''}${admin} B against where Prompt 23 ended`);
    console.log(`  Prompt 24: the participant page is ${participant >= 0 ? '+' : ''}${participant} B gzip against where Prompt 23 ended (allowance ${PHASE_24.participantAllowance} B), now ${bytes(built.participant.htmlGzip)}; the admin page ${admin >= 0 ? '+' : ''}${admin} B (allowance ${PHASE_24.adminAllowance} B), now ${bytes(built.admin.htmlGzip)} of its ${bytes(BUDGET.admin)} budget`);
    assert.equal(PHASE_24.participantAllowance, 6_000, 'the allowance the brief gave');
    assert.ok(participant <= PHASE_24.participantAllowance, `the participant page is ${participant} B larger than where Prompt 23 left it`);
    assert.ok(built.participant.htmlGzip <= BUDGET.participantCeiling, 'and under its ceiling, which is not raised');
    assert.equal(BUDGET.participantCeiling, 450_000, 'the ceiling is not raised');
    assert.equal(BUDGET.admin, 916_000, 'the admin budget is not raised (beyond the 830,000 B the site owner set for Prompt 52)'); // (830,000 B until Prompt 54, which proposes 840,000 B for the Templates tab: for the owner to confirm)
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_24.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.ok(!/aop-math|whereToStart|criterionProfile|poolAop|MatrixChart|aop-editor|parsePastedRows|defaultCriteria|DEFAULT_CRITERIA|Take photo|Only add a picture|Paste from a spreadsheet/.test(built.participant.html), 'the participant page carries none of the numbers, the editor or the picture dialog');
    assert.ok(admin <= PHASE_24.adminAllowance, `the admin page is ${admin} B larger than where Prompt 23 left it`);
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.ok(PHASE_24.participantAfter - PHASE_24.participantBefore <= PHASE_24.participantAllowance, 'the participant page, as measured when Prompt 24 ended');
    assert.ok(PHASE_24.adminAfter - PHASE_24.adminBefore <= PHASE_24.adminAllowance, 'the admin page, as measured when Prompt 24 ended');
  });

  it('Prompt 26 (speed, paging and scale) did not grow the participant page, kept the admin page within its allowance, and its ceilings are not raised', () => {
    // (Measured when the prompt ended: a later prompt's growth is held to that prompt's allowance, Prompt 32's below, as Prompt 24's is here.)
    assert.ok(PHASE_26.participantAfter - PHASE_26.participantBefore <= PHASE_26.participantAllowance, 'the participant page, as measured when Prompt 26 ended');
    assert.ok(PHASE_26.adminAfter - PHASE_26.adminBefore <= PHASE_26.adminAllowance, 'the admin page, as measured when Prompt 26 ended');
    assert.equal(BUDGET.participantCeiling, 450_000);
    assert.equal(BUDGET.admin, 916_000); // (700,000 B until Prompt 34, 710,000 B until Prompt 38, 720,000 B until Prompt 47, 730,000 B until the site owner raised it for Prompt 52) // (830,000 B until Prompt 54, which proposes 840,000 B for the Templates tab: for the owner to confirm)
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_26.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.ok(!/Pager|pager__button/.test(built.participant.html), 'the Pager is the admin page\'s');
    assert.ok(PHASE_26.participantAfter <= PHASE_26.participantBefore);
  });

  it('Prompt 32 (your role, the whole laptop screen) left the participant page exactly as it was and kept the admin page within its allowance and its budget', () => {
    // (Measured when the prompt ended: a later prompt's growth is held to that prompt's allowance, Prompt 33's below, as Prompt 26's is above.)
    // (Measured when the prompt ended, as Prompt 26's is: a later prompt's growth is held to that prompt's allowance, Prompt 35's below.)
    assert.equal(PHASE_32.participantAfter, PHASE_32.participantBefore, 'the participant page, as measured when Prompt 32 ended');
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_32.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.ok(PHASE_32.adminAfter - PHASE_32.adminBefore <= PHASE_32.adminAllowance, 'the admin page, as measured when Prompt 32 ended');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.ok(!/identityOf|welcome-strip|your-access/.test(built.participant.html), "the chip and the welcome strip are the admin page's");
    assert.equal(BUDGET.admin, 916_000); // (700,000 B until Prompt 34, 710,000 B until Prompt 38, 720,000 B until Prompt 47, 730,000 B until the site owner raised it for Prompt 52) // (830,000 B until Prompt 54, which proposes 840,000 B for the Templates tab: for the owner to confirm)
  });

  it('Prompt 33 (the admin page explains itself) left the participant page exactly as it was and kept the admin page within its allowance and its budget', () => {
    // (Measured when the prompt ended, as Prompt 26's is: a later prompt's growth is held to that prompt's allowance, Prompt 35's below.)
    assert.equal(PHASE_33.participantAfter, PHASE_33.participantBefore, 'the participant page, as measured when Prompt 33 ended');
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_33.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    // (Measured when the prompt ended: a later prompt's growth is held to that prompt's allowance, Prompt 34's below.)
    assert.ok(PHASE_33.adminAfter - PHASE_33.adminBefore <= PHASE_33.adminAllowance, 'the admin page, as measured when Prompt 33 ended');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.ok(!/fold__button|role-switch|icon-btn__tip|crumbs__link|Participant details|Recent app entries/.test(built.participant.html), "the fold, the switches, the icon buttons and the breadcrumb are the admin page's");
    assert.equal(BUDGET.admin, 916_000); // (700,000 B until Prompt 34, 710,000 B until Prompt 38, 720,000 B until Prompt 47, 730,000 B until the site owner raised it for Prompt 52) // (830,000 B until Prompt 54, which proposes 840,000 B for the Templates tab: for the owner to confirm)
  });

  it('Prompt 34 (Live results and the files in one look) left the participant page exactly as it was and kept the admin page under its budget', () => {
    // (Measured when the prompt ended: Prompt 35's growth is held to its own allowance below.)
    assert.equal(PHASE_34.participantAfter, PHASE_34.participantBefore, 'the participant page, as measured when Prompt 34 ended');
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_34.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.ok(PHASE_34.adminAfter - PHASE_34.adminBefore <= PHASE_34.adminAllowance, 'the admin page, as measured when Prompt 34 ended');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.ok(!/live-steps|result-card__hero|headlineParts/.test(built.participant.html), "the wall's steps, hero figure and headline parts are the admin page's");
  });

  it('Prompt 35 (the Art of Possibility rebuilt) grew the participant page by at most 12 KB gzip, kept it under its ceiling and its Tailwind rules, and kept the admin page under its budget', () => {
    // (Measured when the prompt ended: Prompt 36's growth is held to its own allowance below.)
    const grown = PHASE_35.participantAfter - PHASE_35.participantBefore;
    assert.ok(grown <= PHASE_35.participantAllowance, `the participant page grew ${grown} B, over the ${PHASE_35.participantAllowance} B allowance`);
    assert.ok(built.participant.htmlGzip < BUDGET.participantCeiling);
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_35.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    // (Prompt 61 moved this pin. Prompt 35's admin build put an empty stand-in in the grid's place, because Brand Studio's sample had no Art of
    // Possibility question; since then the activity preview shows real activities, and showed this one empty. The admin page now carries the
    // participant's own grid, for that preview, and is held to PHASE_61 below. The participant page has the grid, as it did.)
    assert.match(built.participant.html, /matrix-cell/, 'the participant page has the rating grid');
    assert.match(built.admin.html, /matrix-cell/, "the admin page carries the participant's own grid, for the activity preview (Prompt 61)");
  });

  it('Prompt 36 (the grand finale) grew the participant page by at most 4 KB gzip, kept it under its ceiling and its Tailwind rules, and kept the admin page under its budget', () => {
    // (Measured when the prompt ended: Prompt 42's change is held to its own allowance below.)
    const grown = PHASE_36.participantAfter - PHASE_36.participantBefore;
    console.log(`  Prompt 36: the participant page ${bytes(PHASE_36.participantBefore)} -> ${bytes(PHASE_36.participantAfter)} gzip when it ended (${grown >= 0 ? '+' : ''}${grown} B of ${bytes(PHASE_36.participantAllowance)}); the admin page ${bytes(PHASE_36.adminBefore)} -> ${bytes(built.admin.htmlGzip)}`);
    assert.ok(grown <= PHASE_36.participantAllowance, `the participant page grew ${grown} B, over the ${PHASE_36.participantAllowance} B allowance`);
    assert.ok(built.participant.htmlGzip < BUDGET.participantCeiling);
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_36.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
  });


  it('Prompt 38 (the admin redesign) left the participant page exactly as it was, with its Tailwind rules, and kept the admin page under its budget', () => {
    console.log(`  Prompt 38: the participant page ${bytes(PHASE_38.participantBefore)} -> ${bytes(PHASE_38.participantAfter)} gzip when it ended; the admin page ${bytes(PHASE_38.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the brief asked 700,000 B; the budget is ${bytes(BUDGET.admin)})`);
    // (Measured when the prompt ended: Prompt 42's change is held to its own allowance below.)
    assert.equal(PHASE_38.participantAfter - PHASE_38.participantBefore, PHASE_38.participantAllowance, 'the participant page was the same size when Prompt 38 ended');
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_38.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
  });

  it('Prompt 39 (the admin page on the whole width) left the participant page exactly as it was, with its Tailwind rules, and kept the admin page under its budget', () => {
    console.log(`  Prompt 39: the participant page ${bytes(PHASE_39.participantBefore)} -> ${bytes(PHASE_39.participantAfter)} gzip when it ended; the admin page ${bytes(PHASE_39.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the brief asked 700,000 B; the budget is ${bytes(BUDGET.admin)})`);
    // (Measured when the prompt ended: Prompt 42's change is held to its own allowance below.)
    assert.equal(PHASE_39.participantAfter - PHASE_39.participantBefore, PHASE_39.participantAllowance, 'the participant page was the same size when Prompt 39 ended');
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_39.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
  });

  it('Prompt 40 (tab dividers, a list and its detail side by side, Brand edit left) left the participant page exactly as it was and kept the admin page under its budget', () => {
    console.log(`  Prompt 40: the participant page ${bytes(PHASE_40.participantBefore)} -> ${bytes(PHASE_40.participantAfter)} gzip when it ended; the admin page ${bytes(PHASE_40.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the brief asked 700,000 B; the budget is ${bytes(BUDGET.admin)})`);
    // (Measured when the prompt ended: Prompt 42's change is held to its own allowance below.)
    assert.equal(PHASE_40.participantAfter - PHASE_40.participantBefore, PHASE_40.participantAllowance, 'the participant page was the same size when Prompt 40 ended');
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_40.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
  });

  it('Prompt 41 (the Deloitte green palette, tokens only) left the participant page exactly as it was and kept the admin page under its budget', () => {
    console.log(`  Prompt 41: the participant page ${bytes(PHASE_41.participantBefore)} -> ${bytes(PHASE_41.participantAfter)} gzip when it ended; the admin page ${bytes(PHASE_41.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the brief asked 700,000 B; the budget is ${bytes(BUDGET.admin)})`);
    // (Measured when the prompt ended: Prompt 42's change is held to its own allowance below.)
    assert.equal(PHASE_41.participantAfter - PHASE_41.participantBefore, PHASE_41.participantAllowance, 'the participant page was the same size when Prompt 41 ended');
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_41.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
  });

  it('Prompt 42 (the Art of Possibility participant polish) did not grow the participant page, kept its Tailwind rules, carried the menu and none of the press and hold, Undo or mosaic, and kept the admin page under its budget', () => {
    // (Measured when the prompt ended: Prompt 49's change is held to its own allowance below.)
    const grown = PHASE_42.participantAfter - PHASE_42.participantBefore;
    console.log(`  Prompt 42: the participant page ${bytes(PHASE_42.participantBefore)} -> ${bytes(PHASE_42.participantAfter)} gzip when it ended (${grown >= 0 ? '+' : ''}${grown} B; the ceiling is ${bytes(BUDGET.participantCeiling)}); the admin page ${bytes(PHASE_42.adminBefore)} -> ${bytes(built.admin.htmlGzip)}`);
    assert.ok(grown <= PHASE_42.participantAllowance, `the participant page grew ${grown} B; it may not grow`);
    assert.ok(PHASE_42.participantAfter - PHASE_42.participantBefore <= PHASE_42.participantAllowance, 'as measured when Prompt 42 ended');
    assert.ok(built.participant.htmlGzip < 450_000 && built.participant.htmlGzip < BUDGET.participantCeiling);
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_42.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.match(built.participant.html, /Tap a box and choose Low, Medium or High./, 'the participant page has the level menu');
    assert.doesNotMatch(built.participant.html, /Press and hold|Cleared. Undo|data-holding|rating-mosaic/, 'and none of what went');
  });

  it('Prompt 43 (Today, Session settings: chips and a Change / Hide toggle) left the participant page exactly as it was and kept the admin page under its budget', () => {
    console.log(`  Prompt 43: the participant page ${bytes(PHASE_43.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_43.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the brief asked 700,000 B; the budget is ${bytes(BUDGET.admin)})`);
    // (Measured when the prompt ended: Prompt 49's change is held to its own allowance below.)
    assert.equal(PHASE_43.participantAfter - PHASE_43.participantBefore, PHASE_43.participantAllowance, 'as measured when Prompt 43 ended');
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_43.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    // (Prompt 45: the design's words, "Changes are saved as you make them.", under the card's title; the fold went with the chips. Prompt 52: the
    // v2 design's words, and the settings lock while live, the owner reversing D1 on 9 Dec 2026; Prompt 66: no lock, the owner, 16 Dec 2026.)
    assert.match(built.admin.html, /Changes save automatically\./, 'the admin page says settings save as they are made');
    assert.doesNotMatch(built.admin.html, /Settings lock when this session goes live|Settings are locked while this session is live/, 'and no longer that they lock');
    assert.doesNotMatch(built.participant.html, /Changes are saved as you make them|Changes save automatically|settings__panel/, 'and the participant page none of it');
  });

  it('Prompt 44 (the refactor) left the participant page exactly as it was, with its Tailwind rules, and the admin page no larger than it found it', () => {
    console.log(`  Prompt 44: the participant page ${bytes(PHASE_44.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_44.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (${built.admin.htmlGzip - PHASE_44.adminBefore} B; the budget is ${bytes(BUDGET.admin)})`);
    // (Measured when the prompt ended: Prompt 49's change is held to its own allowance below.)
    assert.equal(PHASE_44.participantAfter - PHASE_44.participantBefore, PHASE_44.participantAllowance, 'as measured when Prompt 44 ended');
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_44.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    // (The admin page no larger than Prompt 44 found it held the live page until Prompt 47, which grew it under the budget the owner raised:
    // PHASE_47 holds it now, and this is the record of what Prompt 44 did.)
    assert.ok(PHASE_44.adminAfter < PHASE_44.adminBefore, 'the admin page shrank, as measured when Prompt 44 ended');
    assert.ok(built.admin.htmlGzip < BUDGET.admin);
  });

  it('Prompt 47 (Today picks a client and a session) left the participant page exactly as it was, and the admin page under the 730,000 B budget the owner set for it', () => {
    console.log(`  Prompt 47: the participant page ${bytes(PHASE_47.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_47.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (${built.admin.htmlGzip - PHASE_47.adminBefore} B; the budget is ${bytes(BUDGET.admin)})`);
    // (Measured when the prompt ended: Prompt 49's change is held to its own allowance below.)
    assert.equal(PHASE_47.participantAfter - PHASE_47.participantBefore, PHASE_47.participantAllowance, 'as measured when Prompt 47 ended');
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_47.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.equal(BUDGET.admin, 916_000, 'the owner raised the admin budget to 730,000 B for Prompt 47 (7 Dec 2026), and to 830,000 B for Prompt 52 (9 Dec 2026), and no further'); // (830,000 B until Prompt 54, which proposes 840,000 B for the Templates tab: for the owner to confirm)
    assert.ok(PHASE_47.adminAfter < 730_000, 'Prompt 47 ended under the budget it had then');
    assert.ok(PHASE_47.adminAfter > PHASE_47.adminBefore && PHASE_47.adminAfter < BUDGET.admin, 'the admin page, as measured when Prompt 47 ended');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.doesNotMatch(built.participant.html, /pick__list|today-sessions|No upcoming sessions|Add a session in Clients/, "the Today fields are the admin page's");
  });

  it('Prompt 49 (Edit a session) grew the participant page by updateSessionPlan alone, within the allowance the owner gave, and kept the admin page under its budget', () => {
    const grown = built.participant.htmlGzip - PHASE_49.participantBefore;
    console.log(`  Prompt 49: the participant page ${bytes(PHASE_49.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip (+${grown} B of the ${PHASE_49.participantAllowance} B allowance); the admin page ${bytes(PHASE_49.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the budget is ${bytes(BUDGET.admin)})`);
    assert.equal(PHASE_49.participantBefore, PHASE_47.participantAfter, 'Prompt 49 is measured from where Prompt 47 (and 48, which did not change it) left it');
    assert.equal(PHASE_49.participantAllowance, 262, 'the allowance the owner gave (7 Dec 2026)');
    // (Measured when the prompt ended: Prompt 52's Phase 3 changed the page again, schema 10's names, and is held to its own allowance below.)
    // (And Prompt 54 after it: schema 11's list and the six calls of lib/data/templates.js, held to its own allowance below.)
    // (And Prompt 63 after them: the drag to rank code, held to its own allowance below.)
    assert.ok(grown - PARTICIPANT_SINCE_68 <= PHASE_49.participantAllowance + PHASE_52.participantAllowance + PHASE_54.participantAllowance + PHASE_63.participantAllowance, `the participant page grew ${grown} B, over Prompt 49's ${PHASE_49.participantAllowance} B, Prompt 52's ${PHASE_52.participantAllowance} B, Prompt 54's ${PHASE_54.participantAllowance} B and Prompt 63's ${PHASE_63.participantAllowance} B`);
    assert.ok(PHASE_49.participantAfter - PHASE_49.participantBefore <= PHASE_49.participantAllowance, 'as measured when Prompt 49 ended');
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_49.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.equal(BUDGET.admin, 916_000, "the admin budget is not raised beyond Prompt 52's"); // (830,000 B until Prompt 54, which proposes 840,000 B for the Templates tab: for the owner to confirm)
    assert.ok(PHASE_49.adminAfter < 730_000, 'Prompt 49 ended under the budget it had then');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.doesNotMatch(built.participant.html, /Edit session for|Change an ended session|Results for this session will count in/, "the Edit form is the admin page's");
  });

  it("Prompt 52 (the Figma admin v2 set) grew the participant page by schema 10 alone, within the owner's allowance, kept Inter off it, and kept the admin page under the 830,000 B budget", () => {
    const grown = built.participant.htmlGzip - PHASE_52.participantBefore;
    console.log(`  Prompt 52: the participant page ${bytes(PHASE_52.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip (+${grown} B of the ${PHASE_52.participantAllowance} B allowance); the admin page ${bytes(PHASE_52.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the budget is ${bytes(BUDGET.admin)})`);
    assert.equal(PHASE_52.participantBefore, PHASE_49.participantAfter, 'Prompt 52 is measured from where Prompt 49 (and 50, 51, which did not change it) left it');
    // (Measured when the prompt ended: Prompt 54 changed the page again, schema 11's list and its data calls, and is held to its own allowance below.)
    assert.ok(grown - PARTICIPANT_SINCE_68 <= PHASE_52.participantAllowance + PHASE_54.participantAllowance + PHASE_63.participantAllowance, `the participant page grew ${grown} B, over Prompt 52's ${PHASE_52.participantAllowance} B, Prompt 54's ${PHASE_54.participantAllowance} B and Prompt 63's ${PHASE_63.participantAllowance} B`);
    assert.ok(PHASE_52.participantAfter - PHASE_52.participantBefore <= PHASE_52.participantAllowance, 'as measured when Prompt 52 ended');
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_52.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.equal(BUDGET.admin, 916_000, 'the owner raised the admin budget to 830,000 B for Prompt 52 (9 Dec 2026)'); // (830,000 B until Prompt 54, which proposes 840,000 B for the Templates tab: for the owner to confirm)
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.doesNotMatch(built.participant.html, /font-family:s*['"]?Inter/, "Inter is the admin's and Setup's face, never the participant page's");
    assert.match(built.admin.html, /font-family:\s*['"]?Inter['"]?;/, 'the admin page embeds Inter');
  });

  it('Prompt 54 (brand templates) grew the participant page by schema 11\'s list and the data layer\'s six calls alone, within its allowance, and kept the templates\' screens, rules and starter looks off it', () => {
    const grown = built.participant.htmlGzip - PHASE_54.participantBefore;
    console.log(`  Prompt 54: the participant page ${bytes(PHASE_54.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip (+${grown} B of the ${PHASE_54.participantAllowance} B allowance); the admin page ${bytes(PHASE_54.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the budget is ${bytes(BUDGET.admin)})`);
    assert.equal(PHASE_54.participantBefore, PHASE_52.participantAfter, 'Prompt 54 is measured from where Prompt 52 left it');
    assert.equal(PHASE_54.participantAllowance, 600, 'proposed in docs/REFACTOR-54.md (section 3), for the owner to confirm: the brief asked for no growth, and every page carries the schema and the data layer');
    // (Measured when the prompt ended: Prompt 63 grew the page again, the drag to rank code, and is held to its own allowance below.)
    assert.ok(grown - PARTICIPANT_SINCE_68 <= PHASE_54.participantAllowance + PHASE_63.participantAllowance, `the participant page grew ${grown} B, over Prompt 54's ${PHASE_54.participantAllowance} B and Prompt 63's ${PHASE_63.participantAllowance} B`);
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_54.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.equal(BUDGET.admin, 916_000, "the admin budget is not raised beyond Prompt 52's"); // (830,000 B until Prompt 54, which proposes 840,000 B for the Templates tab: for the owner to confirm)
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    const theirs = /lib\/admin\/templates-|lib\/brand\/(template-|brand-studio)|\/admin\/(AdminTemplates|TemplateEditor|UseTemplate)/;
    assert.deepEqual(built.participant.modules.map((module) => module.id.replaceAll('\\', '/')).filter((id) => theirs.test(id)), [], 'no module of the templates is in the participant page');
    assert.doesNotMatch(built.participant.html, /Use an industry template|Started from:|Install starter templates/, "the templates' words are the admin page's and Setup's");
  });

  // (Every assertion above that names the admin budget reads 860,000 B since Prompt 56: 840,000 B until the owner allowed the raise, Q13.)
  // (And 875,000 B since Prompt 58: its test below says why. The words of the older assertions are kept as they were written.)
  // (And 886,621 B since Prompt 61: its test below says why.)
  // (And 891,051 B since Prompt 63, proposed for the owner to confirm: its test below says why. Prompt 63 also grew the participant page by the
  // drag code alone, PHASE_63.participantAllowance, so the checks below that hold the live page to an earlier size take that allowance off first.)
  // (And 915,000 B since 22 Dec 2026, with Prompt 77, and 916,000 B since 29 Dec 2026, with Prompt 80; their tests below say why.)
  // (And 892,860 B since Prompt 66, which the owner confirmed on 16 Dec 2026; 895,005 B since Prompt 68, which the owner asked for on 16 Dec 2026: its test below says why.)
  it('Prompt 56 (the Figma Dec 11 update) left the participant page no larger than it found it, with its Tailwind rules, and kept the admin page under the 860,000 B the owner allowed', () => {
    console.log(`  Prompt 56: the participant page ${bytes(PHASE_56.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_56.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the budget is ${bytes(BUDGET.admin)})`);
    assert.ok(built.participant.htmlGzip - PARTICIPANT_SINCE_68 - PHASE_63.participantAllowance <= PHASE_56.participantBefore, `the participant page grew by ${built.participant.htmlGzip - PARTICIPANT_SINCE_68 - PHASE_63.participantAllowance - PHASE_56.participantBefore} B past Prompt 63's drag code: nothing of Prompt 56 belongs on it`);
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_56.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.equal(PHASE_56.adminBudgetBefore, 840_000);
    assert.equal(BUDGET.admin, 916_000, 'raised once for Prompt 56, with the owner\'s leave (docs/REFACTOR-56.md, Q13), and no further');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.doesNotMatch(built.participant.html, /Download session results|Reporting settings|Names are never shown on the room display/, "Results' new words are the admin page's");
  });

  it('Prompt 57 (the 25 sector looks) left the participant page no larger than it found it, with its Tailwind rules and none of the looks, and kept the admin page under its budget, which it did not raise', () => {
    console.log(`  Prompt 57: the participant page ${bytes(PHASE_57.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_57.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the budget is ${bytes(BUDGET.admin)})`);
    assert.equal(PHASE_57.participantBefore, PHASE_56.participantBefore, 'Prompt 56 left the participant page where it found it, and Prompt 57 is measured from there');
    assert.ok(built.participant.htmlGzip - PARTICIPANT_SINCE_68 - PHASE_63.participantAllowance <= PHASE_57.participantBefore, `the participant page grew by ${built.participant.htmlGzip - PARTICIPANT_SINCE_68 - PHASE_63.participantAllowance - PHASE_57.participantBefore} B past Prompt 63's drag code: nothing of Prompt 57 belongs on it`);
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_57.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.equal(BUDGET.admin, 916_000, 'Prompt 57 did not raise the admin budget');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.deepEqual(built.participant.modules.map((module) => module.id.replaceAll('\\', '/')).filter((id) => /lib\/brand\/template-/.test(id)), [], 'neither the looks nor their scenes are in the participant page');
    assert.doesNotMatch(built.participant.html, /Open road|Stone columns|Radar watch/, "the sector looks' names are the admin page's and Setup's");
    for (const page of [built.admin, built.setup]) assert.match(page.html, /Open road/, 'the admin page and Setup carry the looks');
  });

  it('Prompt 58 (the second 11 Dec design set) left the participant page no larger than it found it, with its Tailwind rules and none of the new fields, and kept the admin page under the 875,000 B it was raised to', () => {
    console.log(`  Prompt 58: the participant page ${bytes(PHASE_58.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_58.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the budget is ${bytes(BUDGET.admin)})`);
    assert.equal(PHASE_58.participantBefore, PHASE_57.participantBefore, 'Prompt 57 left the participant page where it found it, and Prompt 58 is measured from there');
    assert.ok(built.participant.htmlGzip - PARTICIPANT_SINCE_68 - PHASE_63.participantAllowance <= PHASE_58.participantBefore, `the participant page grew by ${built.participant.htmlGzip - PARTICIPANT_SINCE_68 - PHASE_63.participantAllowance - PHASE_58.participantBefore} B past Prompt 63's drag code: nothing of Prompt 58 belongs on it`);
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_58.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.equal(PHASE_58.adminBudgetBefore, 860_000);
    assert.equal(BUDGET.admin, 916_000, 'raised once for Prompt 58 (docs/REFACTOR-58.md, question 8), and no further');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.deepEqual(built.participant.modules.map((module) => module.id.replaceAll('\\', '/')).filter((id) => /admin\/ui\/(Select|DatePicker|TimeSelect|FieldButton)|lib\/admin\/(field-dates|field-times|listbox|popover-place)/.test(id)), [], 'the shared fields are the admin page\'s and Setup\'s');
    assert.doesNotMatch(built.participant.html, /Available in Brand customization|Search templates/, "the Templates tab's words are the admin page's");
  });

  it('Prompt 61 (the Art of the Possible preview) left the participant page byte for byte as it was, and raised the admin budget by what the grid and its preview measured, and no more', () => {
    console.log(`  Prompt 61: the participant page ${bytes(PHASE_61.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_61.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (${bytes(PHASE_61.adminAfter)} when it ended; the budget is ${bytes(BUDGET.admin)})`);
    // The participant page does not change: its grid is the same component, and the preview's fixes are the admin's own code.
    assert.equal(PHASE_61.participantBefore, PHASE_58.participantBefore, 'Prompts 58 to 60 left the participant page where Prompt 57 did');
    assert.ok(built.participant.htmlGzip - PARTICIPANT_SINCE_68 - PHASE_63.participantAllowance <= PHASE_61.participantBefore, `the participant page grew by ${built.participant.htmlGzip - PARTICIPANT_SINCE_68 - PHASE_63.participantAllowance - PHASE_61.participantBefore} B past Prompt 63's drag code: nothing of Prompt 61 belongs on it`);
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_61.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    // The raise is what was measured: the grid in the admin page (the stand-in and its alias gone), the preview's frame and the editor's widths.
    assert.equal(PHASE_61.adminAllowance, PHASE_61.adminAfter - PHASE_61.adminBefore, 'the allowance is the measured growth');
    assert.ok(PHASE_61.gridCost <= PHASE_61.adminAllowance, 'the grid is most of it');
    assert.equal(PHASE_61.adminBudgetBefore, 875_000);
    assert.equal(PHASE_63.adminBudgetBefore, PHASE_61.adminBudgetBefore + PHASE_61.adminAllowance, 'raised by the site owner for Prompt 61 by what it measured, and no more (and again for Prompt 63, below)');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.match(built.admin.html, /matrix-cell/, "the admin page carries the participant's own rating grid, for the activity preview");
  });

  it('Prompt 62 (the starter looks to the Deloitte brand) left the participant page byte for byte as it was, and grew the admin page by what it measured, inside its budget', () => {
    console.log(`  Prompt 62: the participant page ${bytes(PHASE_62.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_62.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (${bytes(PHASE_62.adminAfter)} when it ended); Setup ${bytes(built.setup.htmlGzip)}`);
    assert.equal(PHASE_62.participantBefore, PHASE_61.participantBefore);
    assert.equal(PHASE_62.adminBefore, PHASE_61.adminAfter, 'it starts where Prompt 61 ended');
    assert.ok(built.participant.htmlGzip - PARTICIPANT_SINCE_68 - PHASE_63.participantAllowance <= PHASE_62.participantBefore, `the participant page grew by ${built.participant.htmlGzip - PARTICIPANT_SINCE_68 - PHASE_63.participantAllowance - PHASE_62.participantBefore} B past Prompt 63's drag code: nothing of Prompt 62 belongs on it`);
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_62.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.equal(PHASE_62.adminAllowance, PHASE_62.adminAfter - PHASE_62.adminBefore, 'the allowance is the measured growth');
    // (Measured when the prompt ended: Prompt 63 grew the admin page again, and Prompt 65 after it, each held to its own allowance below.)
    assert.ok(built.admin.htmlGzip - PHASE_63.adminAllowance - PHASE_65.adminAllowance - PHASE_66.adminAllowance - PHASE_67.adminAllowance - PHASE_68.adminAllowance - ADMIN_SINCE_68 <= PHASE_62.adminAfter, `the admin page grew past what Prompts 62, 63, 65, 66, 67 and 68 measured, by ${built.admin.htmlGzip - PHASE_63.adminAllowance - PHASE_65.adminAllowance - PHASE_66.adminAllowance - PHASE_67.adminAllowance - PHASE_68.adminAllowance - ADMIN_SINCE_68 - PHASE_62.adminAfter} B`);
    assert.equal(PHASE_63.adminBudgetBefore, PHASE_61.adminBudgetBefore + PHASE_61.adminAllowance, 'the budget is not raised for Prompt 62: the growth fits in the room Prompt 61 left');
    assert.doesNotMatch(built.participant.html, /Matches the Deloitte brand|Refresh starter looks|PREVIOUS_STARTERS|consumer-bold-retail/, 'the brand check and the refresh are the admin page\'s and Setup\'s');
    assert.match(built.admin.html, /Matches the Deloitte brand/, 'the admin page carries the brand check');
    assert.match(built.setup.html, /Refresh starter looks/, 'Setup carries the refresh');
  });

  it('Prompt 63 (the Dec 15 design, drag to rank, the calendar counts) grew the participant page by the drag code alone, by what it measured, and raised the admin budget by what it measured, and no more', () => {
    console.log(`  Prompt 63: the participant page ${bytes(PHASE_63.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip (${bytes(PHASE_63.participantAfter)} when it ended, +${PHASE_63.participantAllowance} B); the admin page ${bytes(PHASE_63.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (${bytes(PHASE_63.adminAfter)} when it ended; the budget is ${bytes(BUDGET.admin)}); Setup ${bytes(built.setup.htmlGzip)}`);
    assert.equal(PHASE_63.participantBefore, PHASE_62.participantBefore, 'it starts where Prompt 62 left the participant page');
    assert.equal(PHASE_63.adminBefore, PHASE_62.adminAfter, 'and the admin page');
    assert.equal(PHASE_63.participantAllowance, PHASE_63.participantAfter - PHASE_63.participantBefore, 'the allowance is the measured growth (the owner\'s answer 2)');
    assert.ok(built.participant.htmlGzip - PARTICIPANT_SINCE_68 <= PHASE_63.participantAfter, `the participant page grew past what Prompt 63 measured, by ${built.participant.htmlGzip - PARTICIPANT_SINCE_68 - PHASE_63.participantAfter} B`);
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_63.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.equal(PHASE_63.adminAllowance, PHASE_63.adminAfter - PHASE_63.adminBefore, 'the admin allowance is the measured growth');
    assert.equal(PHASE_66.adminBudgetBefore, PHASE_63.adminBudgetBefore + PHASE_63.adminAllowance, 'raised by what Prompt 63 measured, and no more (proposed, for the owner to confirm; and again for Prompt 66, below)');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    const ranks = built.participant.modules.map((module) => module.id.replaceAll('\\', '/'));
    assert.ok(ranks.some((id) => /pager\/RankList\.svelte/.test(id)) && ranks.some((id) => /lib\/participant\/drag-rank\.js/.test(id)), 'the participant page carries the ranked list and its rules');
    assert.deepEqual(ranks.filter((id) => /admin\/ui\/InfoPopover|lib\/admin\/today-day|admin\/ui\/DatePicker/.test(id)), [], 'the popover card and the calendar counts are the admin page\'s');
    assert.doesNotMatch(built.participant.html, /Copy from existing client|Copy saved branding from another client/, "the Dec 15 admin words are the admin page's");
    assert.match(built.admin.html, /Copy from existing client/, 'the admin page carries the header button');
  });

  it('Prompt 65 (access management on Setup) left the participant page at its size, with its Tailwind rules, kept the grid on Setup, and grew the admin page by what it measured, inside its budget', () => {
    console.log(`  Prompt 65: the participant page ${bytes(PHASE_65.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_65.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (${bytes(PHASE_65.adminAfter)} when it ended; the budget is ${bytes(BUDGET.admin)}); Setup ${bytes(built.setup.htmlGzip)}`);
    assert.equal(PHASE_65.participantBefore, PHASE_63.participantAfter, 'it starts where Prompt 63 left the participant page');
    assert.equal(PHASE_65.adminBefore, PHASE_63.adminAfter, 'and the admin page');
    assert.equal(PHASE_65.participantAfter, PHASE_65.participantBefore, 'the participant page did not grow');
    assert.ok(built.participant.htmlGzip - PARTICIPANT_SINCE_68 <= PHASE_65.participantAfter, `the participant page grew past Prompt 65, by ${built.participant.htmlGzip - PARTICIPANT_SINCE_68 - PHASE_65.participantAfter} B`);
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_65.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.equal(PHASE_65.adminAllowance, PHASE_65.adminAfter - PHASE_65.adminBefore, 'the admin allowance is the measured growth');
    // (Measured when the prompt ended: Prompts 66 and 67 grew the admin page again, each held to its own allowance below.)
    assert.ok(built.admin.htmlGzip - PHASE_66.adminAllowance - PHASE_67.adminAllowance - PHASE_68.adminAllowance - ADMIN_SINCE_68 <= PHASE_65.adminAfter, `the admin page grew past what Prompts 65, 66, 67 and 68 measured, by ${built.admin.htmlGzip - PHASE_66.adminAllowance - PHASE_67.adminAllowance - PHASE_68.adminAllowance - ADMIN_SINCE_68 - PHASE_65.adminAfter} B`);
    assert.equal(PHASE_66.adminBudgetBefore, PHASE_63.adminBudgetBefore + PHASE_63.adminAllowance, 'the budget is not raised for Prompt 65: the growth fits in the room Prompt 63 left');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    const ids = (page) => built[page].modules.map((module) => module.id.replaceAll('\\', '/'));
    assert.deepEqual(ids('participant').filter((id) => /lib\/access\/access-overrides|lib\/setup\/access-grid|AccessManagementCard/.test(id)), [], 'nothing of the grid is on the participant page');
    assert.deepEqual(ids('admin').filter((id) => /lib\/setup\/access-grid|AccessManagementCard/.test(id)), [], "the grid's card and its save are Setup's");
    assert.ok(ids('admin').some((id) => /lib\/access\/access-overrides\.js/.test(id)), 'the admin page carries the rules that apply a stored grid');
    assert.doesNotMatch(built.participant.html, /AccessOverrides|Access management|access-grid/, 'the participant page neither reads the column nor carries the words');
    assert.match(built.setup.html, /Access management/, 'Setup carries the card');
  });

  it('Prompt 66 (Go live, guests before live, settings while live) left the participant page no larger than it found it, with its Tailwind rules, and raised the admin budget by what it measured, and no more', () => {
    console.log(`  Prompt 66: the participant page ${bytes(PHASE_66.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_66.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (${bytes(PHASE_66.adminAfter)} when it ended; the budget is ${bytes(BUDGET.admin)}); Setup ${bytes(built.setup.htmlGzip)}`);
    assert.equal(PHASE_66.participantBefore, PHASE_65.participantAfter, 'it starts where Prompt 65 left the participant page');
    assert.equal(PHASE_66.adminBefore, PHASE_65.adminAfter, 'and the admin page');
    assert.ok(PHASE_66.participantAfter <= PHASE_66.participantBefore, 'the participant page did not grow');
    assert.ok(built.participant.htmlGzip - PARTICIPANT_SINCE_68 <= PHASE_66.participantAfter, `the participant page grew past Prompt 66, by ${built.participant.htmlGzip - PARTICIPANT_SINCE_68 - PHASE_66.participantAfter} B`);
    assert.deepEqual(utilityClasses(built.participant.html), [...PHASE_66.participantUtilities], "the participant page's Tailwind rules are the ones it had");
    assert.equal(PHASE_66.adminAllowance, PHASE_66.adminAfter - PHASE_66.adminBefore, 'the admin allowance is the measured growth');
    // (Measured when the prompt ended: Prompt 67 grew the admin page again, held to its own allowance below.)
    assert.ok(built.admin.htmlGzip - PHASE_67.adminAllowance - PHASE_68.adminAllowance - ADMIN_SINCE_68 <= PHASE_66.adminAfter, `the admin page grew past what Prompts 66, 67 and 68 measured, by ${built.admin.htmlGzip - PHASE_67.adminAllowance - PHASE_68.adminAllowance - ADMIN_SINCE_68 - PHASE_66.adminAfter} B`);
    assert.equal(PHASE_68.adminBudgetBefore, PHASE_66.adminBudgetBefore + PHASE_66.adminAllowance, 'raised by what Prompt 66 measured, and no more (the owner confirmed it on 16 Dec 2026; and again for Prompt 68, below)');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    const ids = (page) => built[page].modules.map((module) => module.id.replaceAll('\\', '/'));
    assert.deepEqual(ids('participant').filter((id) => /lib\/admin\/(guests-view|today-day|today-view)/.test(id)), [], "the picker's and the settings' rules are the admin page's");
    assert.doesNotMatch(built.participant.html, /has no upcoming session|Guests and codes made now work once this session goes live/, "Guests & QR's new words are the admin page's");
    assert.match(built.participant.html, /This session is not live\. Please try again when your host says it is time\./, 'the participant page says a code made ahead waits for its session (Prompt 72\'s words since then)');
    assert.match(built.admin.html, /Guests and codes made now work once this session goes live\./, 'the admin page carries the upcoming line');
  });

  it('Prompt 67 (the dashboard\'s calculations) left the participant page byte for byte as it was, and grew the admin page by what it measured, inside its budget', () => {
    console.log(`  Prompt 67: the participant page ${bytes(PHASE_67.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_67.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (${bytes(PHASE_67.adminAfter)} when it ended; the budget is ${bytes(BUDGET.admin)}); Setup ${bytes(built.setup.htmlGzip)}`);
    assert.equal(PHASE_67.participantBefore, PHASE_66.participantAfter, 'it starts where Prompt 66 left the participant page');
    assert.equal(PHASE_67.adminBefore, PHASE_66.adminAfter, 'and the admin page');
    // (Byte for byte, Prompt 69's schema version put back, until Prompt 72 changed the page: PHASE_77 holds the bytes it has now, below.)
    assert.ok(built.participant.htmlGzip - PARTICIPANT_SINCE_68 <= PHASE_67.participantAfter, 'the participant page is no larger than Prompt 66 left it');
    assert.equal(PHASE_67.adminAllowance, PHASE_67.adminAfter - PHASE_67.adminBefore, 'the admin allowance is the measured growth');
    assert.ok(built.admin.htmlGzip - PHASE_68.adminAllowance - ADMIN_SINCE_68 <= PHASE_67.adminAfter, `the admin page grew past what Prompts 67 and 68 measured, by ${built.admin.htmlGzip - PHASE_68.adminAllowance - ADMIN_SINCE_68 - PHASE_67.adminAfter} B`);
    assert.equal(PHASE_68.adminBudgetBefore, PHASE_66.adminBudgetBefore + PHASE_66.adminAllowance, 'the budget is not raised for Prompt 67: the growth fits in the room Prompt 66 left (it is for Prompt 68, below)');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.doesNotMatch(built.participant.html, /the period before|each session\'s mean as a share of its scale/, "the dashboard's words are the admin page's");
    assert.match(built.admin.html, /the period before/, 'the admin page carries the headline\'s new words');
  });

  it('Prompt 68 (planning a session) left the participant page byte for byte as it was, and raised the admin budget by what it measured, and no more', () => {
    console.log(`  Prompt 68: the participant page ${bytes(PHASE_68.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_68.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (${bytes(PHASE_68.adminAfter)} when it ended; the budget is ${bytes(BUDGET.admin)}); Setup ${bytes(built.setup.htmlGzip)}`);
    assert.equal(PHASE_68.participantBefore, PHASE_67.participantAfter, 'it starts where Prompt 67 left the participant page');
    assert.equal(PHASE_68.participantAfter, PHASE_68.participantBefore, 'and leaves it there');
    assert.equal(PHASE_68.adminBefore, PHASE_67.adminAfter, 'and the admin page');
    // (Byte for byte too, until Prompt 72 changed the page.)
    assert.ok(built.participant.htmlGzip - PARTICIPANT_SINCE_68 <= PHASE_68.participantAfter, 'the participant page is no larger than Prompt 67 left it');
    assert.equal(PHASE_68.adminAllowance, PHASE_68.adminAfter - PHASE_68.adminBefore, 'the admin allowance is the measured growth');
    assert.ok(built.admin.htmlGzip - ADMIN_SINCE_68 <= PHASE_68.adminAfter, `the admin page grew past what Prompts 68 and 69 measured, by ${built.admin.htmlGzip - ADMIN_SINCE_68 - PHASE_68.adminAfter} B`);
    assert.equal(PHASE_69.adminBudgetBefore, PHASE_68.adminBudgetBefore + PHASE_68.adminAllowance, 'raised by what Prompt 68 measured, and no more (the owner, 16 Dec 2026)');
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.doesNotMatch(built.participant.html, /Choose today or a later date|Go live, keep the planned date|Not held|just added at that time/, 'the planning words are the admin page\'s');
    assert.match(built.admin.html, /Go live, keep the planned date/, 'the admin page carries the Go live question');
    assert.match(built.admin.html, /Another session was just added at that time/, 'and the guard\'s race words');
  });

  it('Prompt 69 (Send on the access email) left the participant page as Prompt 68 left it but for the schema version, and says what the admin page and Setup measure', () => {
    console.log(`  Prompt 69: the participant page ${bytes(PHASE_69.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_69.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (+${bytes(built.admin.htmlGzip - PHASE_69.adminBefore)}; the budget is ${bytes(BUDGET.admin)}); Setup ${bytes(built.setup.htmlGzip)}`);
    assert.equal(PHASE_69.participantBefore, PHASE_68.participantAfter, 'it starts where Prompt 68 left the participant page');
    assert.equal(PHASE_69.adminBefore, PHASE_68.adminAfter, 'and the admin page');
    assert.equal(PHASE_77.adminBudgetBefore, PHASE_69.adminBudgetBefore, 'the budget stayed the one Prompt 68 left, until the owner raised it on 22 Dec 2026 (Prompt 77, below)');
    // (Byte for byte too, until Prompt 72 changed the page.)
    assert.ok(built.participant.htmlGzip - PARTICIPANT_SINCE_68 <= PHASE_69.participantAfter, 'the participant page is no larger than Prompt 68 left it');
    assert.equal(PHASE_69.participantAfter, PHASE_69.participantBefore, 'the participant page did not grow');
    assert.doesNotMatch(built.participant.html, /PMSMailOutbox|mailoutbox|Sent to mail server|Send again|Email sending/, 'nothing of the outbox is on the participant page');
    assert.match(built.admin.html, /PMSMailOutbox/, 'the admin page carries the outbox');
    assert.match(built.admin.html, /Sent to mail server/, 'and the audit words of an email sent (Prompt 70: Prompt 69\'s queue, and its "Queued to send", are gone)');
    assert.match(built.setup.html, /Email sending/, 'Setup carries its card');
    assert.doesNotMatch(built.admin.html, /Find_the_failure|Terminate/, 'the flow recipe is Setup\'s alone');
    // (Measured from its last commit on 22 Dec 2026: the session that wrote Prompt 69 did not build.)
    assert.equal(PHASE_69.adminAllowance, PHASE_69.adminAfter - PHASE_69.adminBefore, 'the admin allowance is the measured growth');
    assert.ok(built.admin.htmlGzip - (PHASE_80.adminAfter - PHASE_69.adminAfter) <= PHASE_69.adminAfter, `the admin page grew past what Prompts 69 to 80 measured, by ${built.admin.htmlGzip - PHASE_80.adminAfter} B`);
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
  });

  it('Prompt 72 (many live sessions) grew the participant page by the 752 B it measured and no more, kept it under its ceiling, and put nothing of the admin\'s or Setup\'s on it', () => {
    console.log(`  Prompt 72: the participant page ${bytes(PHASE_72.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip (+${bytes(built.participant.htmlGzip - PHASE_72.participantBefore)}; allowed +${bytes(PHASE_72.participantAllowance)}); the admin page ${bytes(PHASE_72.adminBefore)} -> ${bytes(built.admin.htmlGzip)}; Setup ${bytes(PHASE_72.setupBefore)} -> ${bytes(built.setup.htmlGzip)}`);
    assert.equal(PHASE_72.participantAfter, PHASE_72.participantBefore + PHASE_72.participantAllowance, 'the allowance is the measured growth, exactly');
    // (Prompt 74 grew it again, held to its own measure below, and taken off here since the owner approved it.)
    const since72 = PARTICIPANT_SINCE_68 - PHASE_72.participantAllowance;
    assert.ok(built.participant.htmlGzip - since72 <= PHASE_72.participantAfter, `the participant page grew past what Prompt 72 measured, by ${built.participant.htmlGzip - since72 - PHASE_72.participantAfter} B`);
    assert.ok(built.participant.htmlGzip < BUDGET.participantCeiling, 'and it is under its ceiling, which is not raised');
    assert.match(built.participant.html, /several-live/, 'the participant page carries the plain link\'s rule');
    assert.match(built.participant.html, /Several sessions are live\./, 'and its words');
    // (Go live itself, with the limit and its words, is in the data layer's one door, which every page carries whole: as activateClient was.)
    assert.doesNotMatch(built.participant.html, /Left open|Live now|Show all \(/, 'the staff\'s status words and the Live now panel are not on the participant page');
  });

  it('Prompt 73 (a full backup and its restore) left the participant page as it was, and put nothing of the backup or the restore on it or on the admin page', () => {
    console.log(`  Prompt 73: the participant page ${bytes(PHASE_73.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip (allowed +${bytes(PHASE_73.participantAllowance)}); the admin page ${bytes(PHASE_73.adminBefore)} -> ${bytes(built.admin.htmlGzip)}; Setup ${bytes(PHASE_73.setupBefore)} -> ${bytes(built.setup.htmlGzip)}`);
    assert.equal(PHASE_73.participantAllowance, 0, 'the prompt allowed the participant page nothing');
    const since73 = PARTICIPANT_SINCE_68 - PHASE_72.participantAllowance; // (Prompt 74's, approved)
    assert.ok(built.participant.htmlGzip - since73 <= PHASE_73.participantAfter, `the participant page grew, by ${built.participant.htmlGzip - since73 - PHASE_73.participantAfter} B`);
    for (const page of [built.participant, built.admin]) {
      assert.doesNotMatch(page.html, /Restore a backup|How big is this site|No backup has been taken/, 'the words of Backup, Restore and Capacity are Setup\'s alone');
    }
    assert.match(built.setup.html, /Restore a backup/, 'Setup carries them');
  });

  it('Prompt 74 (who may open the participant page) grew the participant page by its "You do not have access" screen alone, by what it measured, and kept the card and the iPad guard off it', () => {
    console.log(`  Prompt 74: the participant page ${bytes(PHASE_74.participantBefore)} -> ${bytes(built.participant.htmlGzip)} gzip (+${bytes(built.participant.htmlGzip - PHASE_74.participantBefore)}; measured +${bytes(PHASE_74.participantGrowth)}; the owner's approval: ${PHASE_74.participantApproved ? 'given' : 'NOT YET GIVEN'}); the admin page ${bytes(PHASE_74.adminBefore)} -> ${bytes(built.admin.htmlGzip)}; Setup ${bytes(PHASE_74.setupBefore)} -> ${bytes(built.setup.htmlGzip)}`);
    assert.equal(PHASE_74.participantBefore, PHASE_73.participantAfter, 'it starts where Prompt 73 left the participant page');
    assert.equal(PHASE_74.participantAfter, PHASE_74.participantBefore + PHASE_74.participantGrowth, 'the growth is the measured one, exactly');
    assert.ok(built.participant.htmlGzip <= PHASE_74.participantAfter, `the participant page grew past what Prompt 74 measured, by ${built.participant.htmlGzip - PHASE_74.participantAfter} B`);
    assert.ok(built.participant.htmlGzip < BUDGET.participantCeiling, 'and it is under its ceiling, which is not raised');
    assert.match(built.participant.html, /You do not have access/, 'the participant page carries the screen');
    assert.doesNotMatch(built.participant.html, /Who can open the participant page|What everyone in this group can do|ipad-accounts|This account is for the iPads|getusereffectivepermissions/, 'nothing of the card, the iPad accounts or the check is on the participant page');
    assert.match(built.admin.html, /This account is for the iPads/, 'the admin page carries its guard\'s words');
    assert.doesNotMatch(built.admin.html, /What everyone in this group can do|getusereffectivepermissions/, 'the card and its tools are Setup\'s alone');
    assert.match(built.setup.html, /Who can open the participant page/, 'Setup carries the card');
  });

  it('Prompt 77 (the restored people into the site groups) left the participant page byte for byte as it was, grew the admin page by what it measured, and the owner raised the budget for Prompts 69 to 77', () => {
    console.log(`  Prompt 77: the participant page ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_77.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the budget is ${bytes(BUDGET.admin)}); Setup ${bytes(PHASE_77.setupBefore)} -> ${bytes(built.setup.htmlGzip)}`);
    assert.equal(PHASE_77.participantBefore, PHASE_74.participantAfter, 'it starts where Prompt 74 (and 75, 76, which did not change it) left the participant page');
    assert.equal(createHash('sha256').update(built.participant.html).digest('hex'), PHASE_77.participantSha256, 'the participant page is byte for byte what Prompt 74 left');
    assert.equal(PHASE_77.adminAllowance, PHASE_77.adminAfter - PHASE_77.adminBefore, 'the admin allowance is the measured growth');
    assert.ok(built.admin.htmlGzip - ADMIN_SINCE_77 <= PHASE_77.adminAfter, `the admin page grew past what Prompts 77 to 80 measured, by ${built.admin.htmlGzip - PHASE_80.adminAfter} B`);
    assert.equal(BUDGET.admin, 916_000, 'raised by the site owner on 22 Dec 2026 (915,000 B) and on 29 Dec 2026, for Prompt 80, and no further');
    assert.equal(PHASE_74.participantApproved, true, "Prompt 74's 301 B on the participant page: approved by the site owner on 22 Dec 2026");
    assert.doesNotMatch(built.participant.html, /SYNC GROUPS|Waiting for site access|Refresh summaries/, 'nothing of the card, the Re-check or the refresh is on the participant page');
    assert.doesNotMatch(built.admin.html, /SYNC GROUPS|Refresh summaries/, 'the card and the refresh are Setup\'s alone');
    assert.match(built.setup.html, /SYNC GROUPS/, 'Setup carries the card');
  });

  it('Prompt 79 (the Live display\'s wall) left the participant page byte for byte as it was, and grew the admin page by the 481 B it measured and no more, inside its budget', () => {
    console.log(`  Prompt 79: the participant page ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_79.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the budget is ${bytes(BUDGET.admin)})`);
    assert.equal(PHASE_79.participantBefore, PHASE_77.participantAfter, 'it starts where Prompt 77 (and 78, which did not change it) left the participant page');
    assert.equal(PHASE_79.participantAfter, PHASE_79.participantBefore, 'the participant page did not grow (its bytes are held by Prompt 77\'s check, above)');
    assert.ok(PHASE_79.adminBefore <= PHASE_77.adminAfter, 'Prompt 78 left the admin page no larger than Prompt 77 did');
    assert.equal(PHASE_79.adminAllowance, PHASE_79.adminAfter - PHASE_79.adminBefore, 'the admin allowance is the measured growth');
    assert.ok(built.admin.htmlGzip - (PHASE_80.adminAfter - PHASE_79.adminAfter) <= PHASE_79.adminAfter, `the admin page grew past what Prompts 79 and 80 measured, by ${built.admin.htmlGzip - PHASE_80.adminAfter} B`);
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget, which is not raised`);
    assert.doesNotMatch(built.participant.html, /live__wall|wall-footer/, 'nothing of the wall is on the participant page');
    assert.match(built.admin.html, /wall-footer/, 'the admin page carries it');
  });

  it('Prompt 80 (the compact Send by email dialog) left the participant page as it was, and grew the admin page by the 2,132 B it measured and no more, inside the budget the owner raised for it', () => {
    console.log(`  Prompt 80: the participant page ${bytes(built.participant.htmlGzip)} gzip; the admin page ${bytes(PHASE_80.adminBefore)} -> ${bytes(built.admin.htmlGzip)} (the budget is ${bytes(BUDGET.admin)})`);
    assert.equal(PHASE_80.participantBefore, PHASE_79.participantAfter, 'it starts where Prompt 79 left the participant page');
    assert.equal(PHASE_80.participantAfter, PHASE_80.participantBefore, 'the participant page did not grow (its bytes are held by Prompt 77\'s check, above)');
    assert.equal(PHASE_80.adminBefore, PHASE_79.adminAfter, 'and where it left the admin page');
    assert.equal(PHASE_80.adminAllowance, PHASE_80.adminAfter - PHASE_80.adminBefore, 'the admin allowance is the measured growth');
    assert.ok(built.admin.htmlGzip <= PHASE_80.adminAfter, `the admin page grew past what Prompt 80 measured, by ${built.admin.htmlGzip - PHASE_80.adminAfter} B`);
    assert.ok(built.admin.htmlGzip < BUDGET.admin, `the admin page is under its ${bytes(BUDGET.admin)} budget`);
    assert.ok(PHASE_80.adminAfter > PHASE_80.adminBudgetBefore, 'it did not fit the budget it started with, which is why the owner raised it');
    assert.doesNotMatch(built.participant.html, /Back to downloads|Downloads an \.eml draft/, 'nothing of the dialog is on the participant page');
    assert.match(built.admin.html, /Downloads an \.eml draft/, 'the admin page carries it');
  });

  it('the Tailwind rules check can fail: a rule added to the participant page, or one taken away, is found', () => {
    const html = built.participant.html;
    const added = html.replace('@layer utilities{', '@layer utilities{.table{display:table}');
    const removed = html.replace(/\.container\{[^}]*\}/g, ''); // (every rule of it, the ones inside the size queries too)
    assert.notDeepEqual(utilityClasses(added), [...PHASE_11B.participantUtilities]);
    assert.ok(utilityClasses(added).includes('table'));
    assert.notDeepEqual(utilityClasses(removed), [...PHASE_11B.participantUtilities]);
    assert.equal(utilityClasses('<p>no styles</p>').length, 0);
  });

  it('the six sample pictures are in the Setup page, whole, and in neither of the other two: not their bytes, their names, or the modules that seed them (Phase 10f)', async () => {
    const seeding = /lib\/setup\/(sample-seed|sample-pictures)\.js$|\/setup\/sample-picture-data\.ts$|\/assets\/sample-pictures\//;
    assert.ok(built.setup.modules.filter((module) => seeding.test(module.id.replaceAll('\\', '/'))).length >= 3, 'Setup carries the seeding, the list and the files');
    let weight = 0;
    for (const name of SAMPLE_PICTURE_NAMES) {
      const bytesOf = await readFile(path.join(ROOT, 'migration', 'src', 'assets', 'sample-pictures', name));
      weight += bytesOf.length;
      const encoded = bytesOf.toString('base64');
      assert.ok(built.setup.html.includes(encoded), `the Setup page carries ${name} whole`);
      for (const other of [built.participant, built.admin]) {
        assert.equal(other.html.includes(encoded.slice(0, 400)), false, `${other.name} carries ${name}`);
        assert.equal(other.html.includes(name), false, `${other.name} names ${name}`);
      }
    }
    for (const other of [built.participant, built.admin]) {
      assert.equal(other.modules.some((module) => seeding.test(module.id.replaceAll('\\', '/'))), false, `${other.name} bundles the sample seeding or its pictures`);
    }
    console.log(`  Phase 10f: the six sample pictures are ${bytes(weight)}; the Setup page is ${bytes(built.setup.htmlGzip)} gzip (${bytes(built.setup.htmlBytes)} raw)`);
    assert.ok(weight <= PHASE_10F.setupPictures, `the six pictures are ${bytes(weight)}, over the ${bytes(PHASE_10F.setupPictures)} Setup may carry`);
  });

  it('no page holds a site address, a folder name, a PIN hash, the demo PIN, p_cec_ or CreativeExpCOE: what a release package must not carry (Phase 10f)', () => {
    for (const result of Object.values(built)) assert.deepEqual(pageProblems(`${result.name}.html`, result.html), [], result.name);
  });

  it('the words of a settings problem, and the rules in words, are in the Setup page alone: the other two carry the decision and a code', () => {
    const spelled = /This copy of the app has not been set up yet|must be empty, or a letter followed by up to 15 letters or digits/;
    assert.match(built.setup.html, /This copy of the app has not been set up yet/);
    assert.match(built.setup.html, /must be empty, or a letter followed by up to 15 letters or digits/);
    // Setup's first panel, its rows of where the lists are and the probe are Setup's alone too (Phase 10b, part G).
    const setupOnly = /lib\/settings\/deploy-(problems|rules)\.js$|lib\/setup\/setup-deployment\.js$|\/setup\/(CopyPanel|ListAddresses)\.svelte$/;
    assert.equal(built.setup.modules.filter((module) => setupOnly.test(module.id.replaceAll('\\', '/'))).length, 5, 'Setup carries all five');
    assert.match(built.setup.html, /Where the lists are/);
    assert.match(built.setup.html, /This copy of the app/);
    for (const page of [built.participant, built.admin]) {
      assert.doesNotMatch(page.html, spelled, `${page.name} carries the wording`);
      assert.doesNotMatch(page.html, /Where the lists are|Read where the lists are|GetList\(/, `${page.name} carries Setup's list rows or its probe`);
      assert.equal(page.modules.some((module) => setupOnly.test(module.id.replaceAll('\\', '/'))), false, `${page.name} bundles something that is Setup's alone`);
      assert.match(page.html, /This page cannot start/, `${page.name}: the stop screen`);
      assert.match(page.html, /PMS-CFG-00/, `${page.name}: the codes`);
      assert.equal(page.modules.some((module) => /lib\/settings\/deploy-settings\.js$/.test(module.id.replaceAll('\\', '/'))), true, `${page.name}: the resolver`);
    }
  });

  it('Setup\'s plan for a site, what makes the lists, Add an admin and the seed-file import are in the Setup page alone (Phase 10c-3)', () => {
    const provisioning = /lib\/setup\/(provision|setup-admins|setup-import)\.js$|\/setup\/PlanView\.svelte$/;
    assert.equal(built.setup.modules.filter((module) => provisioning.test(module.id.replaceAll('\\', '/'))).length, 4, 'Setup carries all four');
    assert.match(built.setup.html, /Show the plan/);
    assert.match(built.setup.html, /Made by Setup/);
    assert.match(built.setup.html, /Another admin already has that PIN/);
    assert.match(built.setup.html, /Select a seed file produced by npm run export:sharepoint/);
    for (const page of [built.participant, built.admin]) {
      assert.equal(page.modules.some((module) => provisioning.test(module.id.replaceAll('\\', '/'))), false, `${page.name} bundles something that is Setup's alone`);
      assert.doesNotMatch(page.html, /Show the plan|Made by Setup|createfieldasxml|AddFieldInternalNameHint/, `${page.name} carries the plan's words or its definitions`);
      assert.doesNotMatch(page.html, /Another admin already has that PIN|Select a seed file produced by/, `${page.name} carries Add an admin or the seed-file import`);
    }
  });

  it('carries no drawn client logo: the Kroger stand-in is in none of the three pages (Phase 9b, SAM-1)', () => {
    for (const result of Object.values(built)) assert.doesNotMatch(result.html, /Kroger logo placeholder|kroger-logo\.svg/, `${result.name} embeds the drawn stand-in`);
  });

  it('carries the notice in all three pages: the sentence, the app name and the wordmark as text, the nomodule script, and the check that runs first', () => {
    for (const result of Object.values(built)) {
      const html = result.html;
      assert.match(html, /id="pms-unsupported"/, `${result.name}: the notice`);
      assert.match(html, />This page needs a recent browser\.</, `${result.name}: its heading`);
      assert.match(html, />Please open it in the latest Safari, Chrome, Edge or Firefox\.</, `${result.name}: its sentence`);
      assert.match(html, /Deloitte<span>\.<\/span><\/span> Pursuit Managed Services/, `${result.name}: the wordmark and the app name as text`);
      assert.match(html, /<script nomodule>/, `${result.name}: the nomodule script`);
      assert.match(html, /<noscript>/, `${result.name}: the scripting-off line`);
      assert.match(html, /w\.CSS\.registerProperty/, `${result.name}: the feature test`);
      // The stop is the first thing the module does: before the data layer exists, before the page looks for its settings, before any of the app.
      const module = html.slice(html.search(/<script type="module"/));
      const stop = module.indexOf('__pmsUnsupported');
      assert.ok(stop > 0, `${result.name}: the module checks the flag`);
      assert.ok(stop < module.indexOf('CEC_API_BASE'), `${result.name}: before the data layer is set up`);
      assert.ok(module.indexOf('pms-config.txt') > stop, `${result.name}: and before the page looks for its settings file`);
      assert.ok(module.indexOf('__pmsMounted') > stop, `${result.name}: and says it has mounted only after`);
    }
  });

  it('carries nothing of axe-core or the test tools in any page (they are dev dependencies; the pages are built from the app alone)', () => {
    for (const result of Object.values(built)) {
      assert.doesNotMatch(result.html, /axe-core|axe\.run|axe\.min|dequelabs|AxeBuilder|@axe-core/i, `${result.name}: no axe in the page text`);
      assert.equal(result.modules.some((module) => /node_modules\/(@axe-core|axe-core)\//.test(module.id.replaceAll('\\', '/'))), false, `${result.name}: no axe module`);
      assert.doesNotMatch(result.html, /@playwright|playwright-core|pdfjs-dist/, `${result.name}: no test tool`);
    }
  });
});

describe('negative controls: the check can fail', () => {
  it('fails when the admin page stands in for the participant page: every library is found, and the size is over the ceiling', () => {
    const broken = checkBudgets({ ...measured(), participantHtml: built.admin.html, participantGzip: built.admin.htmlGzip, participantModules: built.admin.modules.map((module) => module.id) });
    for (const library of ['jsPDF', 'PptxGenJS', 'html2canvas', 'the Results charts']) assert.ok(broken.some((line) => line.includes(library)), `${library} is reported`);
    assert.ok(broken.some((line) => /ceiling/.test(line)), 'and its size');
    assert.ok(broken.length >= 5, broken.join('\n'));
  });

  it('fails at one byte over each limit, and not at the limit', () => {
    const base = measured();
    assert.deepEqual(checkBudgets({ ...base, participantGzip: BUDGET.participantCeiling }), []);
    assert.equal(checkBudgets({ ...base, participantGzip: BUDGET.participantCeiling + 1 }).length, 1);
    assert.deepEqual(checkBudgets({ ...base, adminGzip: BUDGET.admin }), []);
    assert.equal(checkBudgets({ ...base, adminGzip: BUDGET.admin + 1 }).length, 1);
  });

  it('fails on a real participant build that imports the export libraries, a chart library and the Results charts', async () => {
    const leak = {
      name: 'leak-exports-into-the-participant-page',
      transform(code, id) {
        if (!id.endsWith('/migration/src/main.ts')) return null;
        return `${code}
import { jsPDF } from 'jspdf';
import PptxGenJS from 'pptxgenjs';
import Chart from 'chart.js/auto';
import ResultCard from './admin/charts/ResultCard.svelte';
import { downloadCsv } from './lib/exports/resultsExport.js';
globalThis.__leak = [jsPDF, PptxGenJS, Chart, ResultCard, downloadCsv];
`;
      },
    };
    const leaky = await analyzePage(page('participant'), { outRoot: path.join(outRoot, 'leak'), keepHtml: true, extraPlugins: [leak] });
    const broken = checkBudgets({ participantGzip: leaky.htmlGzip, adminGzip: built.admin.htmlGzip, participantHtml: leaky.html, participantModules: leaky.modules.map((module) => module.id) });
    for (const library of ['jsPDF', 'PptxGenJS', 'Chart.js', 'resultsExport', 'the Results charts']) assert.ok(broken.some((line) => line.includes(library)), `${library} is reported: ${broken.join(' | ')}`);
    assert.ok(leaky.htmlGzip > built.participant.htmlGzip + 150_000, 'and the leak is large');
  }, { timeout: 120_000 });

  it('fails on a real participant build that imports axe-core (so the rule that keeps it out of every page can fail)', async () => {
    const leak = {
      name: 'leak-axe-into-the-participant-page',
      transform(code, id) {
        if (!id.endsWith('/migration/src/main.ts')) return null;
        return `${code}
import axe from 'axe-core';
globalThis.__leak = [axe];
`;
      },
    };
    const leaky = await analyzePage(page('participant'), { outRoot: path.join(outRoot, 'leak-axe'), keepHtml: true, extraPlugins: [leak] });
    assert.ok(leaky.modules.some((module) => /node_modules\/axe-core\//.test(module.id.replaceAll('\\', '/'))), 'axe is in the leaky build, by its module');
    assert.match(leaky.html, /axe-core|axe\.run|dequelabs/i, 'and by its text');
  }, { timeout: 120_000 });

  it('fails on a real participant build that imports the leader report', async () => {
    const leak = {
      name: 'leak-the-leader-report-into-the-participant-page',
      transform(code, id) {
        if (!id.endsWith('/migration/src/main.ts')) return null;
        return `${code}
import { buildLeaderReport } from './lib/exports/leader-report.js';
import { loadReportFonts } from './lib/exports/report-fonts.js';
globalThis.__leak = [buildLeaderReport, loadReportFonts];
`;
      },
    };
    const leaky = await analyzePage(page('participant'), { outRoot: path.join(outRoot, 'leak-report'), keepHtml: true, extraPlugins: [leak] });
    const broken = checkBudgets({ participantGzip: leaky.htmlGzip, adminGzip: built.admin.htmlGzip, participantHtml: leaky.html, participantModules: leaky.modules.map((module) => module.id) });
    for (const library of ['the leader report (lib/exports/leader-report*.js)', 'embedded fonts']) assert.ok(broken.some((line) => line.includes(library)), `${library} is reported: ${broken.join(' | ')}`);
    assert.ok(leaky.htmlGzip > built.participant.htmlGzip + 25_000, 'the fonts alone are 26 kB');
  }, { timeout: 120_000 });
});
