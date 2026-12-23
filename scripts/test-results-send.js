// Prompt 75, Phase 4: Send by email, as a link: one message to each recipient, one after another, each through the single-address SendEmail the guard
// demands (lib/access/mail-send.js sendToEach, over lib/data/mail.js sendResultsEmail), on the mocked SharePoint. Run: node --test
// scripts/test-results-send.js (part of npm test, group admin).
//
// What this holds: two recipients are two messages, each To one address, the sender copied on the first only (or on none), Reply-To the sender, never a
// From or a Bcc; each recipient has their own result and their own log row (kind results, the session or `dashboard` as its TargetUser); one audit line
// a press, counts only; a press is sent once (a double click is the first press); a stale write token is renewed once; Send again goes only to those
// that failed or were unconfirmed; the request counts for one and for ten recipients. What it does not hold: what a farm's mail server does (QA-TESTING.md).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { againList, newMailMemory, newRequestId, resultsAuditDetail, sendToEach } from '../migration/src/lib/access/mail-send.js';
import { createSharePointFake, plainTitles } from './sharepoint-fake.js';

const NOW = new Date('2026-12-22T10:00:00Z');
const grant = (role) => ({ id: `x|${role}`, userKey: 'pat@deloitte.com', role, scopeType: 'global', clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'owner@deloitte.com' });
const ACCESS = { person: { key: 'pat@deloitte.com', email: 'pat@deloitte.com', name: 'Roe, Pat' }, owner: false, legacy: false, user: { id: 'pat@deloitte.com', status: 'Active' }, assignments: [grant('Producer')] };
/** This site's report library: under the suite's prefix when it runs again on Test lists (scripts/test-list-namespace.js), as the app refuses any other. */
const LIBRARY = `${process.env.PMS_TEST_LIST_PREFIX ?? ''}PMSReportFiles`;
const LINK = `https://tenant.example/sites/cec/${LIBRARY}/r-0123456789-abcdef0123.pdf`;
const BODY = `Hello,<br>The files are linked below.<br><br><ul><li><a href="${LINK}">PDF pack</a> (2 KB)</li></ul>`;
const TARGET = { clientId: 'vine', sessionId: 's-vine-1', date: '2026-10-15' };
const SEND = /\/SP\.Utilities\.Utility\.SendEmail$/;
let restore = () => {};
afterEach(() => restore());

let page = 0;
/** A fresh admin page (its write guard installed) on a fresh mocked SharePoint; `sends()` are the SendEmail bodies' properties, in order. */
async function pageOn(options = {}) {
  const fake = createSharePointFake(options);
  const real = globalThis.fetch;
  const bodies = [];
  globalThis.fetch = async (url, init = {}) => {
    if (SEND.test(String(url))) bodies.push(JSON.parse(String(init.body)).properties);
    return fake.fetch(url, init);
  };
  restore = () => { globalThis.fetch = real; };
  page += 1;
  const ds = { ...await import(`../migration/src/lib/data/dataService.js?rsend=${page}`), ...await import(`../migration/src/lib/data/staffService.js?rsend=${page}`) };
  ds.configure({ sharePoint: fake.settings });
  ds.setAccessGuard(writeGuard(ACCESS, { ...ds.sharePointListTitles(), reportLibrary: ds.reportLibraryTitle() }, { now: () => NOW, origin: null }));
  const audits = () => fake.requests.filter((entry) => entry.method === 'POST' && /PMSAuditLog'\)\/items$/.test(entry.path)).map((entry) => fake.item('auditlog', entry.appId));
  return { fake, ds, sends: () => bodies, audits };
}
/** One press: its recipients, a RequestId each (made once for the press), the copy, the message, the place. */
const press = (recipients, more = {}) => ({ recipients, requestIds: recipients.map(() => newRequestId()), copyMe: true, subject: 'Results: Vine Street Partners, Kick-off', bodyHtml: BODY, target: TARGET, scope: 's-vine-1', ...more });
const options = (more = {}) => ({ gapMs: 0, memory: newMailMemory(), now: NOW, ...more });
const header = (properties, key) => properties.AdditionalHeaders.results.find((entry) => entry.Key.toLowerCase() === key)?.Value;

describe('Send: one message to each recipient', () => {
  it('two recipients, two messages: each To one address, the copy on the first only, Reply-To the sender, no From or Bcc; both Sent', async () => {
    const { ds, sends, fake } = await pageOn();
    const each = await sendToEach(ds, ACCESS, press(['sam@deloitte.com', 'kim@deloitte.com']), options());
    assert.deepEqual(each.map((one) => [one.address, one.result?.status]), [['sam@deloitte.com', 'Sent'], ['kim@deloitte.com', 'Sent']]);
    const sent = sends();
    assert.deepEqual(sent.map((one) => one.To.results), [['sam@deloitte.com'], ['kim@deloitte.com']]);
    assert.deepEqual(sent.map((one) => one.CC.results), [['pat@deloitte.com'], []], 'the sender is copied once');
    assert.deepEqual(sent.map((one) => header(one, 'reply-to')), ['pat@deloitte.com', 'pat@deloitte.com']);
    assert.ok(sent.every((one) => !('From' in one) && !('BCC' in one) && !('Bcc' in one)));
    assert.equal(fake.mail.sent.length, 2);
  });

  it('Copy me off: no copy at all', async () => {
    const { ds, sends } = await pageOn();
    await sendToEach(ds, ACCESS, press(['sam@deloitte.com', 'kim@deloitte.com'], { copyMe: false }), options());
    assert.deepEqual(sends().map((one) => one.CC.results), [[], []]);
  });

  it('one log row for each recipient (kind results, the session as TargetUser) and one audit line for the press, counts only', async () => {
    const { ds, fake, audits } = await pageOn();
    const one = press(['sam@deloitte.com', 'kim@deloitte.com']);
    await sendToEach(ds, ACCESS, one, options());
    const rows = one.requestIds.map((id) => fake.item('mailoutbox', `mail-${id}`));
    assert.deepEqual(rows.map((row) => [row.ToEmail, row.Kind, row.Status, row.TargetUser]), [['sam@deloitte.com', 'results', 'Sent', 's-vine-1'], ['kim@deloitte.com', 'results', 'Sent', 's-vine-1']]);
    const audit = audits();
    assert.equal(audit.length, 1);
    assert.deepEqual([audit[0].Action, audit[0].Detail, audit[0].SessionId, audit[0].ClientId], ['results-email', '2 sent to the mail server, 0 failed, 0 unconfirmed', 's-vine-1', 'vine']);
    assert.equal(resultsAuditDetail([{ result: { status: 'Sent' } }, { result: { status: 'Failed' } }, { result: { status: 'Unconfirmed' } }, { refusal: 'x' }]), '1 sent to the mail server, 1 failed, 1 unconfirmed, 1 not sent');
  });

  it('the Dashboard\'s report: TargetUser is dashboard, and the place asked is anywhere', async () => {
    const { ds, fake } = await pageOn();
    const one = press(['sam@deloitte.com'], { target: {}, scope: 'dashboard', subject: 'Leadership dashboard report: FY27 Q2' });
    await sendToEach(ds, ACCESS, one, options());
    assert.equal(fake.item('mailoutbox', `mail-${one.requestIds[0]}`).TargetUser, 'dashboard');
  });
});

describe('each recipient has their own result; Send again goes only to those that failed or were unconfirmed', () => {
  it('one Failed, one Unconfirmed: the answers in words, and Send again\'s two lists', async () => {
    const { ds, fake } = await pageOn();
    const modes = ['refuse', 'error', 'send'];
    const each = await sendToEach(ds, ACCESS, press(['sam@deloitte.com', 'kim@deloitte.com', 'lee@deloitte.com']), options({ onEach: (_, at) => { fake.mail.mode = modes[at]; } }));
    assert.deepEqual(each.map((one) => one.result.status), ['Failed', 'Unconfirmed', 'Sent']);
    assert.deepEqual(againList(each), { failed: ['sam@deloitte.com'], unconfirmed: ['kim@deloitte.com'] });
    fake.mail.mode = 'send';
    const later = new Date(NOW.getTime() + 3 * 60_000);
    const again = await sendToEach(ds, ACCESS, press(['sam@deloitte.com']), options({ now: later }));
    assert.equal(again[0].result.status, 'Sent');
    assert.deepEqual(fake.mail.sent.map((mail) => mail.to), ['lee@deloitte.com', 'sam@deloitte.com'], 'refused and unconfirmed are not in what went; Send again went to sam alone');
    assert.deepEqual(againList([...each.slice(1), { address: 'x@deloitte.com', refusal: 'Stopped before this message was sent.', retry: true }, { address: 'y@gmail.com', refusal: 'off the domains', retry: false }]), { failed: ['x@deloitte.com'], unconfirmed: ['kim@deloitte.com'] });
  });

  it('a refusal before sending is that recipient\'s alone: an address off the allowed domains is not sent to, the others are', async () => {
    const { ds, sends } = await pageOn();
    const each = await sendToEach(ds, ACCESS, press(['sam@gmail.com', 'kim@deloitte.com']), options());
    assert.match(each[0].refusal, /not on an allowed domain/);
    assert.equal(each[1].result.status, 'Sent');
    assert.deepEqual(sends().map((one) => one.To.results[0]), ['kim@deloitte.com']);
    assert.deepEqual(sends()[0].CC.results, ['pat@deloitte.com'], 'the copy rides on the first message that is sent');
  });
});

describe('the same safety as the access email', () => {
  it('a double press sends once: the same RequestIds again are the first results', async () => {
    const { ds, sends } = await pageOn();
    const one = press(['sam@deloitte.com', 'kim@deloitte.com']);
    const memory = newMailMemory();
    const [first, second] = await Promise.all([sendToEach(ds, ACCESS, one, options({ memory })), sendToEach(ds, ACCESS, one, options({ memory }))]);
    assert.equal(sends().length, 2);
    assert.deepEqual(second.map((each) => each.result.requestId), first.map((each) => each.result.requestId));
  });

  it('a second press of the same message to the same person within two minutes is refused: "already on its way"', async () => {
    const { ds, sends } = await pageOn();
    const memory = newMailMemory();
    await sendToEach(ds, ACCESS, press(['sam@deloitte.com']), options({ memory }));
    const again = await sendToEach(ds, ACCESS, press(['sam@deloitte.com']), options({ memory, now: new Date(NOW.getTime() + 60_000) }));
    assert.equal(again[0].refusal, 'This message is already on its way.');
    assert.equal(sends().length, 1);
  });

  it('a stale write token is renewed once and the message sent once more; no other try', async () => {
    const { ds, fake } = await pageOn({ sendEmail: 'bad-digest' });
    const each = await sendToEach(ds, ACCESS, press(['sam@deloitte.com']), options());
    assert.equal(each[0].result.status, 'Sent');
    assert.equal(fake.requests.filter((entry) => SEND.test(entry.path)).length, 2, 'the refused one and the one that went');
    assert.equal(fake.mail.sent.length, 1);
  });

  it('a Designer (no results.export) sends nothing: every recipient is refused in words', async () => {
    const { ds, sends } = await pageOn();
    const designer = { ...ACCESS, assignments: [grant('Designer')] };
    const each = await sendToEach(ds, designer, press(['sam@deloitte.com']), options());
    assert.equal(each[0].refusal, 'Your access does not allow sending this.');
    assert.equal(sends().length, 0);
  });
});

describe('what a press costs', () => {
  it('requests for one recipient and for ten (the files already stored)', async () => {
    const listed = [];
    for (const size of [1, 10]) {
      const { ds, fake } = await pageOn();
      await sendToEach(ds, ACCESS, press(Array.from({ length: size }, (_, at) => `p${at}@deloitte.com`)), options());
      listed.push(fake.requests.map((entry) => `${entry.method} ${entry.path.replace(/^.*\/_api/, '')}`));
    }
    // Each recipient: one $batch of the log's two indexed reads, one SendEmail, one log row; then one audit line for the press. The write token is
    // asked once a page, and each list's columns once a page (the first write to it).
    assert.deepEqual(plainTitles(listed[0]), ['POST /contextinfo', 'POST /$batch', 'POST /SP.Utilities.Utility.SendEmail', "GET /web/lists/getbytitle('PMSMailOutbox')/fields", "POST /web/lists/getbytitle('PMSMailOutbox')/items",
      "GET /web/lists/getbytitle('PMSAuditLog')/fields", "POST /web/lists/getbytitle('PMSAuditLog')/items"]);
    assert.equal(listed[1].length, 1 + 10 * 3 + 2 + 1);
  });
});
