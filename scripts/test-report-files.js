// Prompt 75, Phase 3: the report library, PMSReportFiles: the results email's files. Its rule (lib/schema/report-file-rules.js), the name a file is
// stored under (lib/exports/report-store.js), the data layer's calls (lib/data/report-files.js, on the staff pages' door), the write guard's backstop
// (lib/access/guard.js), and Setup's plan and permissions for it. Run: node --test scripts/test-report-files.js (part of npm test, group data).
//
// What this holds: a file is stored only under a name made from its bytes, of the type its name says, at most 25 MB, only by a person who may send
// results mail, only into the report library (never the picture library), and never removed from the admin page; the data layer refuses the same
// before anything is sent; Setup makes the library and gives PMS staff Contribute, PMS leadership Read and the participants nothing. What it does not
// hold: what a real SharePoint does with the library's permissions and its links (QA-TESTING.md).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { isAccessDenied } from '../migration/src/lib/access/access-denied.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { REPORT_FILE_MAX, REPORT_FILE_NAME, reportFileProblem } from '../migration/src/lib/schema/report-file-rules.js';
import { reportStoredName } from '../migration/src/lib/exports/report-store.js';
import { GROUP_MATRIX, REPORT_ROW, matrixKeys, matrixTable } from '../migration/src/lib/setup/list-permissions.js';
import { makePlan } from '../migration/src/lib/setup/provision.js';
import { createSharePointFake } from './sharepoint-fake.js';

const NOW = new Date('2026-12-22T10:00:00Z');
const grant = (role, scope = { scopeType: 'global' }) => ({ id: `x|${role}`, userKey: 'pat@deloitte.com', role, clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'owner@deloitte.com', ...scope });
const accessOf = (role, scope) => ({ person: { key: 'pat@deloitte.com', email: 'pat@deloitte.com', name: 'Roe, Pat' }, owner: false, legacy: false, user: { id: 'pat@deloitte.com', status: 'Active' }, assignments: [grant(role, scope)] });
const NAME = 'r-0123456789-abcdef0123.pdf';
const pdf = (size = 1024) => new Blob([new Uint8Array(size)], { type: 'application/pdf' });
const REAL_FETCH = globalThis.fetch;
after(() => { globalThis.fetch = REAL_FETCH; });

let page = 0;
/** A fresh page on a fresh mocked SharePoint; `seen` keeps each request. */
async function pageOn(options = {}) {
  const fake = createSharePointFake(options);
  const seen = [];
  globalThis.fetch = async (url, init = {}) => { seen.push({ url: String(url), method: init.method ?? 'GET' }); return fake.fetch(url, init); };
  page += 1;
  const ds = { ...await import(`../migration/src/lib/data/dataService.js?reports=${page}`), ...await import(`../migration/src/lib/data/staffService.js?reports=${page}`) };
  ds.configure({ sharePoint: fake.settings });
  return { fake, ds, seen };
}
const failure = async (promise) => { try { await promise; } catch (error) { return error; } assert.fail('it did not throw'); };

describe('the rule: what may be stored in the report library', () => {
  it('a name r-<10 hex>-<10 hex>.<pdf|pptx|csv>, and nothing else', () => {
    for (const name of [NAME, 'r-0123456789-abcdef0123.pptx', 'r-0123456789-abcdef0123.csv']) assert.ok(REPORT_FILE_NAME.test(name), name);
    for (const name of ['r-0123456789-abcdef0123.exe', 'r-0123456789-ABCDEF0123.pdf', 'r-012345678-abcdef0123.pdf', 'leader-report.pdf', 'r-0123456789-abcdef0123.pdf/../x', '../r-0123456789-abcdef0123.pdf', 'acme-logo-0123456789.png', '']) {
      assert.equal(REPORT_FILE_NAME.test(name), false, name);
    }
  });

  it('of the type its name says, not empty, at most 25 MB; each refusal in words', () => {
    assert.equal(reportFileProblem(pdf(), NAME), '');
    assert.equal(reportFileProblem(new Blob(['a'], { type: 'text/csv;charset=utf-8' }), 'r-0123456789-abcdef0123.csv'), '', 'a CSV\'s charset may follow its type');
    assert.match(reportFileProblem(new Blob(['a'], { type: 'text/html' }), 'r-0123456789-abcdef0123.csv'), /type its name says/);
    assert.match(reportFileProblem(pdf(), 'r-0123456789-abcdef0123.csv'), /type its name says/);
    assert.match(reportFileProblem(pdf(0), NAME), /empty/);
    assert.equal(reportFileProblem({ type: 'application/pdf', size: REPORT_FILE_MAX }, NAME), '');
    assert.match(reportFileProblem({ type: 'application/pdf', size: REPORT_FILE_MAX + 1 }, NAME), /over 25 MB/);
    assert.match(reportFileProblem(pdf(), 'report.pdf'), /not a report file name/);
  });

  it('the stored name is made from the bytes: the same file, the same name; another file, another name', () => {
    const one = reportStoredName(new TextEncoder().encode('a,b\r\n1,2\r\n'), 'csv');
    assert.match(one, REPORT_FILE_NAME);
    assert.equal(reportStoredName(new TextEncoder().encode('a,b\r\n1,2\r\n'), 'csv'), one);
    assert.notEqual(reportStoredName(new TextEncoder().encode('a,b\r\n1,3\r\n'), 'csv'), one);
  });
});

describe('the write guard: a report file is stored only by those who may send results, only as the rule says, only in the report library', () => {
  const titles = { reportLibrary: 'PMSReportFiles', users: 'PMSUsers' };
  const add = (folder, name) => `/web/GetFolderByServerRelativeUrl('${encodeURIComponent(folder)}')/Files/add(url='${name}',overwrite=true)`;
  const guardOf = (role, scope, more = titles) => writeGuard(accessOf(role, scope), more, { now: () => NOW });

  it('a Producer, a Super admin and Leadership (results.export) may store one; a Designer may not', () => {
    for (const [role, scope] of [['Producer'], ['Super admin'], ['Leadership', { scopeType: 'client', clientId: 'vine' }]]) {
      assert.doesNotThrow(() => guardOf(role, scope)('POST', add('/sites/cec/PMSReportFiles', NAME), {}, pdf()), role);
    }
    assert.throws(() => guardOf('Designer')('POST', add('/sites/cec/PMSReportFiles', NAME), {}, pdf()), (error) => isAccessDenied(error));
  });

  it('refuses a wrong type, an empty or too big file, and a name not of the rule', () => {
    const guard = guardOf('Producer');
    const refused = (name, body) => assert.throws(() => guard('POST', add('/sites/cec/PMSReportFiles', name), {}, body), (error) => error.code === 'invalid-value' || isAccessDenied(error), name);
    refused(NAME, new Blob(['<html>'], { type: 'text/html' }));
    refused(NAME, pdf(0));
    refused(NAME, { type: 'application/pdf', size: 10 }); // (not a Blob: what is sent must be the file)
    refused('r-0123456789-abcdef0123.exe', pdf());
    refused('r-nothex0000-abcdef0123.pdf', pdf());
    assert.throws(() => guard('POST', add('/sites/cec/PMSReportFiles', NAME), {}, new Blob([new Uint8Array(REPORT_FILE_MAX + 1)], { type: 'application/pdf' })), /over 25 MB/);
  });

  it('only into the report library\'s folder: the picture library, another folder, or a guard that was not told the library, is refused', () => {
    assert.throws(() => guardOf('Producer')('POST', add('/sites/cec/PMSClientImages', NAME), {}, pdf()), (error) => isAccessDenied(error));
    assert.throws(() => guardOf('Producer')('POST', add('/sites/cec/Shared Documents', NAME), {}, pdf()), (error) => isAccessDenied(error));
    assert.throws(() => guardOf('Producer', undefined, { users: 'PMSUsers' })('POST', add('/sites/cec/PMSReportFiles', NAME), {}, pdf()), (error) => isAccessDenied(error));
    assert.doesNotThrow(() => guardOf('Producer', undefined, { reportLibrary: 'Test PMSReportFiles' })('POST', add('/sites/cec/Test PMSReportFiles', NAME), {}, pdf()), 'a prefixed copy\'s own library');
  });

  it('the admin page never removes one (Setup\'s tidy-up does, and Setup has no guard); a picture is still the picture library\'s', () => {
    assert.throws(() => guardOf('Super admin')('POST', `/web/GetFileByServerRelativeUrl('${encodeURIComponent(`/sites/cec/PMSReportFiles/${NAME}`)}')/recycle()`, {}, undefined), (error) => isAccessDenied(error));
    assert.throws(() => guardOf('Super admin')('DELETE', `/uploads/report/${NAME}`, {}, undefined), (error) => isAccessDenied(error));
    assert.doesNotThrow(() => guardOf('Designer')('POST', add('/sites/cec/PMSClientImages', 'acme-logo-0123456789.png'), {}, new Blob([new Uint8Array(4)], { type: 'image/png' })), 'a picture is the picture library\'s, under its own rule (a Designer adds one)');
    assert.throws(() => guardOf('Leadership', { scopeType: 'client', clientId: 'vine' })('POST', add('/sites/cec/PMSClientImages', 'acme-logo-0123456789.png'), {}, new Blob([new Uint8Array(4)], { type: 'image/png' })), (error) => isAccessDenied(error), 'and refused as it was to one who may not');
  });

  it('the local server\'s path: the same rule, with the name in the query', () => {
    const guard = guardOf('Producer', undefined, {});
    assert.doesNotThrow(() => guard('POST', `/uploads/report?name=${NAME}`, {}, pdf()));
    assert.throws(() => guard('POST', '/uploads/report?name=evil.pdf', {}, pdf()), /not a report file name/);
    assert.throws(() => guardOf('Designer', undefined, {})('POST', `/uploads/report?name=${NAME}`, {}, pdf()), (error) => isAccessDenied(error));
  });
});

describe('the data layer: storeReportFiles, listReportFiles, recycleReportFile (the staff pages\' door)', () => {
  it('stores each file in the report library under its name and gives its link: one folder read, one write each', async () => {
    const { ds, fake, seen } = await pageOn();
    ds.setAccessGuard(writeGuard(accessOf('Producer'), { ...ds.sharePointListTitles(), reportLibrary: ds.reportLibraryTitle() }, { now: () => NOW }));
    const csv = new Blob(['a,b\r\n'], { type: 'text/csv;charset=utf-8' });
    const stored = await ds.storeReportFiles([{ blob: pdf(), name: NAME }, { blob: csv, name: 'r-0123456789-abcdef0123.csv' }]);
    assert.deepEqual(stored.map((file) => file.url), [`https://tenant.example${fake.reportFolder}/${NAME}`, `https://tenant.example${fake.reportFolder}/r-0123456789-abcdef0123.csv`]);
    assert.equal(fake.file(`${fake.reportFolder}/${NAME}`).bytes.length, 1024);
    assert.equal(seen.filter((one) => /RootFolder/.test(one.url)).length, 1, 'the folder is read once for the batch');
    assert.equal(seen.filter((one) => /Files\/add/.test(one.url)).length, 2);
    assert.equal(ds.reportLibraryTitle(), fake.reportTitle);
  });

  it('refuses a file against the rule before anything is sent', async () => {
    const { ds, seen } = await pageOn();
    const error = await failure(ds.storeReportFiles([{ blob: pdf(), name: NAME }, { blob: new Blob(['x'], { type: 'text/html' }), name: 'r-0123456789-abcdef0123.csv' }]));
    assert.equal(error.code, 'invalid-value');
    assert.equal(seen.length, 0, 'nothing was asked of the site');
  });

  it('a site without the library is told so in words, and nothing is stored', async () => {
    const { ds } = await pageOn({ without: ['reportLibrary'] });
    const error = await failure(ds.storeReportFiles([{ blob: pdf(), name: NAME }]));
    assert.equal(error.code, 'report-library-missing');
    assert.match(error.message, /Setup → Lists/);
    assert.equal(await ds.listReportFiles(), null);
  });

  it('Setup lists the library\'s report files (with when each was made) and moves one to the recycle bin by its name', async () => {
    const { ds, fake } = await pageOn();
    await ds.storeReportFiles([{ blob: pdf(), name: NAME }]);
    const listed = await ds.listReportFiles();
    assert.deepEqual(listed.map((file) => file.name), [NAME]);
    assert.ok(Date.parse(listed[0].created) > 0);
    assert.equal(await ds.recycleReportFile('acme-logo-0123456789.png'), false, 'a name not of the rule is never touched');
    assert.equal(await ds.recycleReportFile(NAME), true);
    assert.deepEqual(fake.recycled.map((file) => file.path), [`${fake.reportFolder}/${NAME}`]);
    assert.equal(await ds.recycleReportFile(NAME), false, 'gone already');
  });
});

describe('Setup makes the library and gives it its permissions', () => {
  it('PMS staff contribute, PMS leadership read, the participants and the access managers nothing', () => {
    assert.deepEqual(REPORT_ROW.reportLibrary, { staff: 'contribute', leadership: 'read' });
    assert.equal(GROUP_MATRIX.reportLibrary, undefined, 'kept apart: a caller that does not name the library plans as before');
    assert.deepEqual(matrixKeys({ users: 'PMSUsers' }), Object.keys(GROUP_MATRIX));
    assert.deepEqual(matrixKeys({ reportLibrary: 'PMSReportFiles' }), [...Object.keys(GROUP_MATRIX), 'reportLibrary']);
    const table = matrixTable({ users: 'PMSUsers', reportLibrary: 'PMSReportFiles' });
    assert.deepEqual(table.rows.find((row) => row[0] === 'PMSReportFiles'), ['PMSReportFiles', 'None', 'Contribute', 'None', 'Read']);
  });

  it('the plan creates the report library when the site lacks it, as a document library, and leaves it when it is there', () => {
    const titles = { reportLibrary: 'PMSReportFiles', logoLibrary: 'PMSClientImages' };
    const empty = makePlan({ lists: new Map([['pmsclientimages', { Title: 'PMSClientImages', BaseTemplate: 101 }]]), fields: new Map() }, titles);
    const made = empty.lists.find((item) => item.key === 'reportLibrary');
    assert.deepEqual({ title: made.title, template: made.template, words: made.words }, { title: 'PMSReportFiles', template: 101, words: 'Create the report library PMSReportFiles.' });
    const there = makePlan({ lists: new Map([['pmsclientimages', { Title: 'PMSClientImages', BaseTemplate: 101 }], ['pmsreportfiles', { Title: 'PMSReportFiles', BaseTemplate: 101 }]]), fields: new Map() }, titles);
    assert.equal(there.lists.some((item) => item.key === 'reportLibrary'), false);
    const wrong = makePlan({ lists: new Map([['pmsclientimages', { Title: 'PMSClientImages', BaseTemplate: 101 }], ['pmsreportfiles', { Title: 'PMSReportFiles', BaseTemplate: 100 }]]), fields: new Map() }, titles);
    assert.match(wrong.untouched.map((item) => item.words ?? item.problem ?? JSON.stringify(item)).join(' '), /is a list, not a document library/);
  });
});
