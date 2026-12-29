// Prompt 80: the compact "Send by email" dialog and the two buttons it left in "Download session results". The rules are read from
// lib/admin/results-email.js and lib/admin/results-draft.js; the layout is read from the components' source (one Send email button in the bottom row,
// the way back and the X at the top, one component for every opener). The sizes, the focus and the fit at 1366 x 768 are a browser's to show:
// scripts/migration-tests/results-email.spec.ts and leader-dashboard.spec.ts. Run: node --test scripts/test-results-email-dialog.js (group admin).
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { RESULTS_WORDS } from '../migration/src/lib/access/results-mail.js';
import { chooseAll, groupsOf, mayEmailResults } from '../migration/src/lib/admin/results-email.js';
import { downloadDraft } from '../migration/src/lib/admin/results-draft.js';

const SRC = fileURLToPath(new URL('../migration/src/', import.meta.url));
const read = (file) => readFile(path.join(SRC, file), 'utf8');
/** A component's markup: its script and style taken out. */
const markup = (source) => source.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style>[\s\S]*<\/style>/, '');
const between = (text, from, to) => { const at = text.indexOf(from); assert.ok(at >= 0, `${from} is there`); return text.slice(at, text.indexOf(to, at)); };
const FILES = [
  { key: 'pdf', group: 'For leaders', label: 'Leader report (PDF)', names: true, on: false },
  { key: 'pack-pdf', group: 'For the room', label: 'PDF pack', names: false, on: true },
  { key: 'pack-pptx', group: 'For the room', label: 'PowerPoint pack', names: false, on: false },
  { key: 'summary', group: 'Data', label: 'Summary by activity (CSV)', names: false, on: true },
  { key: 'csv', group: 'Data', label: 'All answers (CSV)', names: true, on: false },
];

describe('the Send by email dialog', () => {
  it('the bottom row holds Send email (or Send again) and nothing else: no Back, no Close, no Stop, no draft', async () => {
    const step = markup(await read('admin/ResultsEmail.svelte'));
    const row = between(step, '<div class="results-email__actions">', '</div>');
    assert.match(row, /Send email/);
    assert.doesNotMatch(row, /Back|Close|Stop|draft/i);
    assert.doesNotMatch(step, /Back to the files/);
    for (const file of ['admin/ReportExports.svelte', 'admin/LeaderDashboard.svelte']) {
      const source = markup(await read(file));
      if (file.includes('Leader')) assert.doesNotMatch(between(source, 'testid="dash-email"', '</Modal>'), /snippet actions/, 'the dashboard adds no row of its own');
      else assert.match(source, /\{#snippet footer\(\)\}/, 'the Download dialog keeps its own footer');
    }
    assert.match(await read('admin/ReportExports.svelte'), /actions=\{emailing \? undefined : /, 'the Download dialog\'s footer is not drawn under the Send dialog');
  });

  it('"Back to downloads" is at the top, only where there is a Download dialog to go back to; the X has a name', async () => {
    const exportsBox = await read('admin/ReportExports.svelte');
    assert.equal(RESULTS_WORDS.back, 'Back to downloads');
    assert.match(exportsBox, /back=\{emailing \? \{ label: RESULTS_WORDS\.back, onBack: /);
    assert.doesNotMatch(between(markup(await read('admin/LeaderDashboard.svelte')), 'testid="dash-email"', '</Modal>'), /back=/);
    const modal = markup(await read('admin/ui/Modal.svelte'));
    const named = between(modal, '{#if closeName}', '{/if}');
    assert.match(named, /aria-label=\{closeName\}/);
    assert.doesNotMatch(named, /aria-hidden="true" disabled|tabindex="-1"/, 'it is the dialog\'s only Close, so the keyboard and a screen reader reach it');
    assert.ok(modal.indexOf('class="modal__back"') < modal.indexOf('modal__body'), 'above the body');
  });

  it('one component, one description of its dialog: every opener uses both', async () => {
    const openers = [];
    for (const name of await readdir(path.join(SRC, 'admin'), { recursive: true })) {
      if (!name.endsWith('.svelte') || name.endsWith('ResultsEmail.svelte')) continue;
      const source = await read(path.join('admin', name));
      if (!/<ResultsEmail\b/.test(source)) continue;
      openers.push(name);
      assert.match(source, /SEND_DIALOG/, `${name} draws the dialog as ResultsEmail says`);
    }
    assert.deepEqual(openers.sort(), ['LeaderDashboard.svelte', 'ReportExports.svelte']);
  });

  it('the fields\' words are the design\'s, and Hide names, Reset text and the notes stay', async () => {
    const step = markup(await read('admin/ResultsEmail.svelte'));
    for (const words of ['To email', '(Required)', 'Copy me in CC', 'Subject', 'Message', '(Auto-generated · editable)', 'Reports to attach', 'Select all', 'Reset text', 'One address each, on']) assert.ok(step.includes(words), words);
    assert.match(step, /RESULTS_WORDS\.linksWho/);
    assert.match(step, /RESULTS_WORDS\.draftInstead/);
  });
});

describe('the reports to choose', () => {
  it('are in the Download dialog\'s groups, in its order; one file with no group is one unnamed group', () => {
    assert.deepEqual(groupsOf(FILES).map((group) => [group.name, group.choices.length]), [['For leaders', 1], ['For the room', 2], ['Data', 2]]);
    assert.deepEqual(groupsOf([{ key: 'report' }]).map((group) => [group.name, group.choices.length]), [['', 1]]);
  });

  it('Select all ticks what names no guest at once, and asks before the files that do (R4)', () => {
    assert.deepEqual(chooseAll(FILES, { namesAsked: false }), { chosen: ['pack-pdf', 'pack-pptx', 'summary'], ask: ['pdf', 'csv'] });
    assert.deepEqual(chooseAll(FILES, { namesAsked: true }), { chosen: FILES.map((file) => file.key), ask: [] });
    assert.deepEqual(chooseAll(FILES.map((file) => ({ ...file, names: false })), { namesAsked: false }).ask, [], 'with Hide names on nothing is asked');
    assert.match(RESULTS_WORDS.namesAskAll, /^These files include guests' names\./);
  });
});

describe('the two buttons in Download session results', () => {
  it('Send by email opens the step; Open as Outlook draft makes the draft here, with every available file; both under the files, over the footer', async () => {
    const source = await read('admin/ReportExports.svelte');
    const box = markup(source);
    const row = between(box, '{#if mayEmail}', '{/if}');
    assert.match(row, /onclick=\{openEmail\}[\s\S]*Send by email/);
    assert.match(row, /RESULTS_WORDS\.draftHelp\(FILES\.length\)/, 'the line follows the real count');
    assert.ok(box.indexOf('{#if mayEmail}') < box.indexOf('report-exports__count'), 'over the footer');
    const footer = box.slice(box.indexOf('report-exports__count'));
    assert.doesNotMatch(footer, /Send by email|Outlook/, 'the footer stays: the count, Close, Download all');
  });

  it('the draft asks before it takes the files that name guests (the owner, 28 Dec 2026); with Hide names on no file does, and it does not ask', async () => {
    const source = await read('admin/ReportExports.svelte');
    const box = markup(source);
    assert.match(between(box, '{#if mayEmail}', '{/if}'), /onclick=\{\(\) => \{ if \(hideNames\) void draftAll\(\); else asking = true; \}\}[^\n]*>Open as Outlook draft/);
    const ask = between(box, '{#if asking}', '{/if}');
    assert.match(ask, /role="alertdialog" aria-label="Include names"/);
    assert.match(ask, /RESULTS_WORDS\.namesAskDraft/);
    assert.match(ask, /draftAll\(FILES\.filter\(\(file\) => !file\.names\)\)\}[^\n]*>Leave them out/, 'left out: the files that name nobody');
    assert.match(ask, /draftAll\(\)\}[^\n]*>Include them/, 'included: every available file');
    assert.match(source, /async function draftAll\(chosen = FILES\)/);
    assert.match(source, /makeFor\(chosen\.map\(\(file\) => file\.kind\), /);
    // The question names the files that FILES marks, so another one cannot be left unsaid.
    const naming = [...source.matchAll(/name: '([^']+)'[^\n]*names: true/g)].map(([, name]) => name.replace(/ \(.*\)$/, ''));
    assert.deepEqual(naming, ['Leader report', 'All answers']);
    assert.equal(RESULTS_WORDS.namesAskDraft, 'Leader report and All answers include guests\' names. Attach them?');
  });

  it('the helper line says the real count', () => {
    assert.equal(RESULTS_WORDS.draftHelp(5), 'Downloads an .eml draft with all 5 reports attached.');
    assert.equal(RESULTS_WORDS.draftHelp(3), 'Downloads an .eml draft with all 3 reports attached.');
    assert.equal(RESULTS_WORDS.draftHelp(1), 'Downloads an .eml draft with the report attached.');
  });

  it('are for a signed-in person who may export these results; without that they are not drawn', async () => {
    const target = { clientId: 'vine', sessionId: 's-vine-1', date: '2026-10-15' };
    const person = { key: 'pat@deloitte.com', email: 'pat@deloitte.com' };
    const has = (role, scopeType, place) => ({ person, owner: false, legacy: false, user: { id: person.key, status: 'Active' }, assignments: [{ userKey: person.key, role, scopeType, ...place }] });
    assert.equal(mayEmailResults(null, target), false, 'no access: the Delete warning\'s Download');
    assert.equal(mayEmailResults(has('Producer', 'client', { clientId: 'vine' }), target), true);
    assert.equal(mayEmailResults(has('Producer', 'client', { clientId: 'acme' }), target), false, 'another client\'s Producer');
    assert.match(await read('admin/ReportExports.svelte'), /const mayEmail = \$derived\(mayEmailResults\(access, /);
    assert.match(await read('admin/LeaderDashboard.svelte'), /const mayEmail = \$derived\(mayEmailResults\(access, \{\}\)\)/);
  });
});

describe('the draft, made by one function for both places', () => {
  const file = (name, size = 3) => ({ name, mime: 'text/csv', blob: new Blob(['x'.repeat(size)]), names: false });
  const step = { recipients: [], copyMe: true, sender: 'pat@deloitte.com', subject: 'Results: Vine', text: 'Hello,\n\nThe files are linked below.', client: 'Vine', date: '2026-10-15' };

  it('makes the chosen files, saves one .eml with them all, and logs one audit line with counts only', async () => {
    const saved = [];
    const logged = [];
    const name = await downloadDraft(step, { make: async () => [file('a.csv'), file('b.csv')], save: (blob, as) => saved.push({ blob, as }), log: (detail) => logged.push(detail) });
    assert.equal(name, 'results-draft-vine-2026-10-15.eml');
    assert.deepEqual(saved.map((each) => each.as), [name]);
    const eml = await saved[0].blob.text();
    assert.match(eml, /^X-Unsent: 1\r\n/);
    assert.equal(eml.match(/Content-Disposition: attachment;/g).length, 2);
    assert.deepEqual(logged, ['2 files, 0 recipients']);
  });

  it('files too big, or a press that was stopped, save nothing and log nothing', async () => {
    const never = { save: () => assert.fail('saved'), log: () => assert.fail('logged') };
    const big = { ...file('big.pdf'), blob: { size: 26 * 1024 * 1024, arrayBuffer: async () => new ArrayBuffer(1) } };
    await assert.rejects(downloadDraft(step, { make: async () => [big], ...never }), /over 25 MB/);
    await assert.rejects(downloadDraft(step, { make: async () => { throw new DOMException('stopped', 'AbortError'); }, ...never }), { name: 'AbortError' });
  });
});
