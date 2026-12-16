// Prompt 69: a Send button for the access email, through the mail outbox (PMSMailOutbox) and one Power Automate flow. Run:
// node --test scripts/test-mail-queue.js (part of `npm test`).
//
// What this holds: queueMail's checks (a known person at their stored address, the sender's own copy, the lengths, a test to the sender alone), that a
// press of Send makes one Queued row however often it is sent (its RequestId), the second net (the same message to the same person within two
// minutes), that the write guard lets team.assign create a row and no one change or delete one through the admin page, the panel's states and when
// it reads (3, 6 and 10 seconds, then every 10, for 3 minutes), when Send again is offered, the words of each state, the HTML of the edited text,
// Setup's card states, its tidy-up's choice, the flow recipe's guard, and what each call costs on the mocked SharePoint. What it does not hold: what
// the real site and the real flow do (QA-TESTING.md).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AccessDenied, isAccessDenied } from '../migration/src/lib/access/access-denied.js';
import { LIST_WRITES } from '../migration/src/lib/access/access-matrix.js';
import { htmlOf, accessMessage } from '../migration/src/lib/access/access-message.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import * as mail from '../migration/src/lib/access/mail-queue.js';
import { createSharePointFake } from './sharepoint-fake.js';

const NOW = new Date('2026-12-16T10:00:00Z');
const at = (seconds) => new Date(NOW.getTime() + seconds * 1000);
const grant = (role) => ({ id: `x|${role}|global|`, userKey: 'admin@deloitte.com', role, scopeType: 'global', clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'owner@deloitte.com' });
const accessOf = (role) => ({
  person: { key: 'admin@deloitte.com', email: 'Admin@deloitte.com', name: 'Doe, Alex', loginName: 'i:0#.f|membership|admin@deloitte.com' }, owner: false, legacy: false,
  user: { id: 'admin@deloitte.com', status: 'Active' }, assignments: [grant(role)],
});
const ADMIN = accessOf('Admin');
const PRODUCER = accessOf('Producer');
const PERSON = { key: 'sam@deloitte.com', email: 'Sam@Deloitte.com' };

/** A stand-in data service: PMSUsers rows by key, the outbox's rows, and what was added. */
function apiWith({ users = { 'sam@deloitte.com': { id: 'sam@deloitte.com', email: 'sam@deloitte.com', status: 'Active' } }, rows = [], refuse = null } = {}) {
  const added = [];
  const reads = [];
  return {
    added, reads, rows,
    readAccessRows: async (key) => { reads.push(['users', key]); return { user: users[key] ?? null, assignments: [] }; },
    readLists: async (queries) => {
      reads.push(['outbox', queries]);
      if (refuse) throw refuse;
      return queries.map(({ where = {} }) => rows.filter((row) => Object.entries(where).every(([field, value]) => row[field] === value)));
    },
    addAccessRecord: async (key, fields) => {
      if (refuse) throw refuse;
      assert.equal(key, 'mailoutbox');
      if (rows.some((row) => row.id === fields.id)) throw Object.assign(new Error('SharePoint (409): duplicate'), { status: 409 });
      added.push(fields);
      rows.push(fields);
      return fields;
    },
  };
}
const input = (more = {}) => ({ requestId: 'r-1', kind: 'given', person: PERSON, cc: 'admin@deloitte.com', subject: 'Your access to Pursuit Managed Services', bodyHtml: 'Hello Sam,<br>…', ...more });

describe('the limits and times, as Prompt 69 sets them', () => {
  it('a subject of 200 characters and a body of 8,000; a duplicate within 2 minutes; Send again after 2 (Sent) or 10 (pending); not confirmed after 3; proof for 30 days', () => {
    assert.deepEqual([mail.SUBJECT_MAX, mail.BODY_MAX], [200, 8_000]);
    assert.equal(mail.DUPLICATE_MS, 2 * 60_000);
    assert.deepEqual([mail.AGAIN_AFTER_SENT_MS, mail.AGAIN_AFTER_PENDING_MS, mail.WATCH_MS], [2 * 60_000, 10 * 60_000, 3 * 60_000]);
    assert.equal(mail.PROOF_DAYS, 30);
  });
});

describe('queueMail: one Queued row for a known person (Prompt 69)', () => {
  it('makes one row, Queued, to the stored address in lower case, the sender copied, keyed by the press', async () => {
    const api = apiWith();
    const row = await mail.queueMail(api, ADMIN, input(), { now: NOW });
    assert.equal(api.added.length, 1);
    assert.deepEqual({ ...row }, {
      id: 'mail-r-1', requestId: 'r-1', toEmail: 'sam@deloitte.com', ccEmail: 'admin@deloitte.com', subject: 'Your access to Pursuit Managed Services',
      bodyHtml: 'Hello Sam,<br>…', kind: 'given', targetUser: 'sam@deloitte.com', requestedBy: 'admin@deloitte.com', requestedAt: NOW.toISOString(), status: 'Queued',
    });
  });

  it('refuses a person with no PMSUsers row, or whose stored address is another, and writes nothing', async () => {
    const api = apiWith();
    await assert.rejects(mail.queueMail(api, ADMIN, input({ person: { key: 'nobody@deloitte.com', email: 'nobody@deloitte.com' } }), { now: NOW }), (error) => error.code === 'unknown-person' && error.message === mail.MAIL_WORDS.unknown);
    await assert.rejects(mail.queueMail(api, ADMIN, input({ person: { key: 'sam@deloitte.com', email: 'someone.else@gmail.com' } }), { now: NOW }), { code: 'unknown-person' });
    assert.equal(api.added.length, 0);
  });

  it('a removal or turn-off still goes: a person is turned off, never deleted from PMSUsers (Phase 0), so the same check holds', async () => {
    const api = apiWith({ users: { 'sam@deloitte.com': { id: 'sam@deloitte.com', email: 'sam@deloitte.com', status: 'Disabled' } } });
    for (const [index, kind] of ['removed', 'off'].entries()) await mail.queueMail(api, ADMIN, input({ kind, requestId: `r-${kind}`, subject: `s${index}` }), { now: NOW });
    assert.equal(api.added.length, 2);
  });

  it('refuses a long subject or body, a Cc that is not the sender, and a kind it does not know', async () => {
    const api = apiWith();
    await assert.rejects(mail.queueMail(api, ADMIN, input({ subject: 'x'.repeat(201) }), { now: NOW }), { code: 'too-long' });
    await assert.rejects(mail.queueMail(api, ADMIN, input({ bodyHtml: 'x'.repeat(8001) }), { now: NOW }), { code: 'too-long' });
    await assert.rejects(mail.queueMail(api, ADMIN, input({ cc: 'boss@deloitte.com' }), { now: NOW }), { code: 'cc' });
    await assert.rejects(mail.queueMail(api, ADMIN, input({ kind: 'party' }), { now: NOW }), { code: 'kind' });
    await mail.queueMail(api, ADMIN, input({ subject: 'x'.repeat(200), bodyHtml: 'x'.repeat(8000), cc: '' }), { now: NOW });
    assert.equal(api.added.length, 1, 'at the limits, and with no copy, it goes');
  });

  it('a role without team.assign is refused before anything is read (the guard says the same, below)', async () => {
    const api = apiWith();
    await assert.rejects(mail.queueMail(api, PRODUCER, input(), { now: NOW }), (error) => isAccessDenied(error));
    assert.deepEqual([api.reads.length, api.added.length], [0, 0]);
  });

  it('the same press twice is one row: the second returns the first (its RequestId), and a 409 on AppId is read back, never doubled', async () => {
    const api = apiWith();
    const first = await mail.queueMail(api, ADMIN, input(), { now: NOW });
    const again = await mail.queueMail(api, ADMIN, input(), { now: at(1) });
    assert.equal(again.id, first.id);
    assert.equal(api.added.length, 1);
  });

  it('the second net: the same kind and subject to the same person, Queued or Sending, within two minutes, is "already on its way"', async () => {
    const api = apiWith();
    await mail.queueMail(api, ADMIN, input(), { now: NOW });
    await assert.rejects(mail.queueMail(api, ADMIN, input({ requestId: 'r-2' }), { now: at(119) }), (error) => error.code === 'duplicate' && error.message === 'This message is already on its way.');
    api.rows[0].status = 'Sent';
    await mail.queueMail(api, ADMIN, input({ requestId: 'r-3' }), { now: at(30) });
    await assert.rejects(mail.queueMail(api, ADMIN, input({ requestId: 'r-4' }), { now: at(60) }), { code: 'duplicate' }, 'r-3 is Queued');
    await mail.queueMail(api, ADMIN, input({ requestId: 'r-5' }), { now: at(151) });
    assert.deepEqual(api.added.map((row) => row.requestId), ['r-1', 'r-3', 'r-5']);
  });

  it('a test goes only to the sender\'s own address, needs no PMSUsers row, and is refused to anyone else', async () => {
    const api = apiWith({ users: {} });
    const row = await mail.queueMail(api, ADMIN, mail.testMail(ADMIN, { requestId: 't-1' }), { now: NOW });
    assert.deepEqual([row.kind, row.toEmail, row.ccEmail], ['test', 'admin@deloitte.com', '']);
    await assert.rejects(mail.queueMail(api, ADMIN, input({ kind: 'test', requestId: 't-2', person: PERSON }), { now: NOW }), { code: 'unknown-person' });
    assert.deepEqual(api.reads.filter(([what]) => what === 'users'), [], 'a test reads no PMSUsers row');
  });

  it('a missing list or a version case is "not set up"; an AccessDenied is "your access"', () => {
    assert.equal(mail.refusalWords(Object.assign(new Error('SharePoint (404): List does not exist'), { status: 404 })), 'Email sending is not set up on this site yet.');
    assert.equal(mail.refusalWords(Object.assign(new Error('x'), { code: 'PMS-LST-011' })), 'Email sending is not set up on this site yet.');
    assert.equal(mail.refusalWords(Object.assign(new Error('SharePoint (403): Access denied'), { status: 403 })), 'Email sending is not set up on this site yet.');
    assert.equal(mail.refusalWords(new AccessDenied('team.assign')), 'Your access does not allow sending this.');
  });
});

describe('the write guard: team.assign creates an outbox row; no one changes or deletes one through the admin page', () => {
  const titles = { mailoutbox: 'PMSMailOutbox' };
  const items = "/web/lists/getbytitle('PMSMailOutbox')/items";
  it('the list\'s row of the matrix: create for team.assign, update and delete for nobody', () => {
    assert.deepEqual(LIST_WRITES.mailoutbox, { create: ['team.assign'], update: [], delete: [] });
  });
  it('an Admin may create (a Queued row, Cc their own); a Producer may not; nobody may update or delete, a Super admin included', () => {
    const body = { AppId: 'mail-r', Status: 'Queued', CcEmail: 'admin@deloitte.com', ToEmail: 'sam@deloitte.com', Subject: 's', BodyHtml: 'b' };
    writeGuard(ADMIN, titles)('POST', items, {}, body);
    assert.throws(() => writeGuard(PRODUCER, titles)('POST', items, {}, body), isAccessDenied);
    for (const role of ['Admin', 'Super admin']) {
      assert.throws(() => writeGuard(accessOf(role), titles)('POST', `${items}(3)`, { 'X-HTTP-Method': 'MERGE' }, { Status: 'Sent' }), isAccessDenied, role);
      assert.throws(() => writeGuard(accessOf(role), titles)('POST', `${items}(3)`, { 'X-HTTP-Method': 'DELETE' }), isAccessDenied, role);
    }
    assert.throws(() => writeGuard(ADMIN, {})('PATCH', '/mailoutbox/mail-r', {}, { status: 'Sent' }), isAccessDenied, 'the local server\'s path too');
  });
  it('the backstop: a row the app makes is Queued, its copy is the sender\'s, its subject and body within the limits', () => {
    const guard = writeGuard(ADMIN, titles);
    const ok = { AppId: 'mail-r', Status: 'Queued', CcEmail: '', ToEmail: 'sam@deloitte.com', Subject: 's', BodyHtml: 'b' };
    assert.throws(() => guard('POST', items, {}, { ...ok, Status: 'Sent' }), /Queued/);
    assert.throws(() => guard('POST', items, {}, { ...ok, CcEmail: 'boss@deloitte.com' }), /copy/);
    assert.throws(() => guard('POST', items, {}, { ...ok, Subject: 'x'.repeat(201) }), /long/);
    assert.throws(() => guard('POST', items, {}, { ...ok, BodyHtml: 'x'.repeat(8001) }), /long/);
    guard('POST', items, {}, ok);
  });
});

describe('the panel: its states, when it reads, and when Send again is offered', () => {
  const row = (more = {}) => ({ id: 'mail-r-1', toEmail: 'sam@deloitte.com', status: 'Queued', requestedAt: NOW.toISOString(), ...more });
  it('reads after 3, 6 and 10 seconds, then every 10, and stops at 3 minutes', () => {
    const reads = [];
    for (let elapsed = 0, wait = mail.nextMailWait(0); wait !== null; wait = mail.nextMailWait(elapsed)) { elapsed += wait; reads.push(elapsed / 1000); }
    assert.deepEqual(reads, [3, 6, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180]);
    assert.equal(mail.nextMailWait(180_000), null);
  });
  it('Queued, then Sent with the address and time; Send again only after two minutes, with its line', () => {
    const queued = mail.mailView(row(), { now: at(5), timeZone: 'UTC' });
    assert.deepEqual([queued.state, queued.words, queued.sendAgain], ['pending', 'Queued. It should arrive within a minute.', false]);
    const sent = mail.mailView(row({ status: 'Sent', sentAt: at(40).toISOString() }), { now: at(41), timeZone: 'UTC' });
    assert.deepEqual([sent.state, sent.words, sent.sendAgain], ['sent', 'Sent to sam@deloitte.com at 10:00.', false]);
    const later = mail.mailView(row({ status: 'Sent', sentAt: at(40).toISOString() }), { now: at(161), timeZone: 'UTC' });
    assert.deepEqual([later.sendAgain, later.note], [true, 'Send again sends a second copy.']);
  });
  it('Failed says the flow\'s error in plain words, and offers Send again at once', () => {
    const failed = mail.mailView(row({ status: 'Failed', error: 'Not a known person.' }), { now: at(20) });
    assert.deepEqual([failed.state, failed.words, failed.sendAgain], ['failed', 'Not sent: Not a known person.', true]);
    assert.equal(mail.mailView(row({ status: 'Failed', error: '' }), { now: at(20) }).words, 'Not sent: the mail flow gave no reason.');
  });
  it('still Queued or Sending after 3 minutes is "not confirmed yet"; Send again waits until 10 minutes', () => {
    for (const status of ['Queued', 'Sending']) {
      const late = mail.mailView(row({ status }), { now: at(181) });
      assert.deepEqual([late.state, late.words, late.sendAgain], ['late', 'Not confirmed yet. The mail flow may be slow or off, and the message may still arrive. Check before you send it again. Open email draft is the fallback.', false], status);
      assert.equal(mail.mailView(row({ status }), { now: at(599) }).sendAgain, false);
      assert.equal(mail.mailView(row({ status }), { now: at(600) }).sendAgain, true);
    }
  });
  it('the words of the panel, each new one', () => {
    assert.equal(mail.MAIL_WORDS.sending, 'Sending...');
    assert.equal(mail.MAIL_WORDS.explain, 'Send puts the message in the mail queue; it normally arrives within a minute, and you are copied. Open email draft sends it from your own mail program instead.');
    assert.equal(mail.MAIL_WORDS.notSetUp, 'Email sending is not set up on this site yet.');
    assert.equal(mail.MAIL_WORDS.denied, 'Your access does not allow sending this.');
    assert.equal(mail.MAIL_WORDS.duplicate, 'This message is already on its way.');
    assert.equal(mail.ACCESS_EMAIL_QUEUED, 'Queued to send');
  });
  it('Send sends the edited text as HTML: every character escaped, newlines as <br>, the link as an <a>', () => {
    const link = 'https://site/sites/pms/admin.html';
    assert.equal(htmlOf('Hi <b>Sam</b> & co\nOpen it here: https://site/sites/pms/admin.html', link),
      'Hi &lt;b&gt;Sam&lt;/b&gt; &amp; co<br>Open it here: <a href="https://site/sites/pms/admin.html">https://site/sites/pms/admin.html</a>');
    const made = accessMessage({ kind: 'given', appName: 'PMS', person: { name: 'Sam', email: 'sam@deloitte.com' }, roles: ['Producer'], adminUrl: link });
    assert.equal(made.html, htmlOf(made.text, link), 'the message as made is the same function\'s');
    assert.doesNotMatch(made.text, /PIN|qr|index\.html/i, 'no PIN, no QR code, no participant link');
  });
});

describe('Setup\'s Email sending card', () => {
  const day = 86_400_000;
  const row = (status, ago, more = {}) => ({ id: `mail-${status}-${ago}`, status, kind: 'given', requestedAt: new Date(NOW.getTime() - ago * day).toISOString(), sentAt: status === 'Sent' ? new Date(NOW.getTime() - ago * day).toISOString() : undefined, ...more });
  it('Not set up, Waiting for the flow, Ready and Failing, with the rail\'s words', () => {
    assert.deepEqual(mail.emailSendingState(null, NOW), { state: 'not-set-up', word: 'Not set up', area: 'optional', words: 'Apply the lists first.' });
    assert.equal(mail.emailSendingState([], NOW).state, 'waiting');
    assert.equal(mail.emailSendingState([row('Queued', 0, { kind: 'test' })], NOW).state, 'waiting');
    assert.equal(mail.emailSendingState([row('Sent', 31, { kind: 'test' })], NOW).state, 'waiting', 'a Sent test older than 30 days is not proof');
    assert.deepEqual(mail.emailSendingState([row('Sent', 2, { kind: 'test' })], NOW).area, 'ready');
    assert.equal(mail.emailSendingState([row('Sent', 5)], NOW).state, 'ready');
    const failing = mail.emailSendingState([row('Failed', 0, { error: 'The connection expired.' }), row('Sent', 5)], NOW);
    assert.deepEqual([failing.state, failing.area, failing.words], ['failing', 'attention', 'The newest message was not sent: The connection expired.']);
  });
  it('the tidy-up picks Sent rows older than 30 days, never Queued, Sending or Failed ones, and always keeps the newest Sent', () => {
    const rows = [row('Sent', 40), row('Sent', 35), row('Sent', 10), row('Queued', 50), row('Sending', 45), row('Failed', 60)];
    assert.deepEqual(mail.sentToDelete(rows, NOW), ['mail-Sent-40', 'mail-Sent-35']);
    assert.deepEqual(mail.sentToDelete([row('Sent', 40), row('Sent', 35)], NOW), ['mail-Sent-40'], 'the newest Sent stays, so the card does not fall back to Waiting');
  });
  it('the recipe names the list, guards the recipient (lower case, the apostrophe doubled), claims the row, and reads the error from result(\'Try\')', () => {
    const text = mail.flowRecipe({ siteUrl: 'https://tenant.sharepoint.com/sites/pms', titles: { mailoutbox: 'Test PMSMailOutbox', users: 'Test PMSUsers', auditlog: 'Test PMSAuditLog' }, domain: 'deloitte.com' }).map((step) => step.words).join('\n');
    for (const needed of ['https://tenant.sharepoint.com/sites/pms', 'Test PMSMailOutbox', 'Test PMSUsers', 'Concurrency control', 'Sending', "replace(toLower(triggerOutputs()?['body/ToEmail']), '''', '''''')",
      "result('Try')", 'take(', 'Not a known person.', 'Reply To', 'deloitte.com', 'co-owner', 'Send a test email']) assert.ok(text.includes(needed), needed);
    assert.doesNotMatch(text, /body\('Send_an_email_\(V2\)'\)/, 'never the send action\'s body');
  });
});

describe('what it costs on the mocked SharePoint', () => {
  it('queueMail: one $batch for the person, one for the outbox\'s two indexed reads, one create (and, before a page\'s first write to the list, its columns once); a status read is one request naming its columns', async () => {
    const fake = createSharePointFake();
    fake.install();
    const ds = await import('../migration/src/lib/data/dataService.js?mail=1');
    ds.configure({ sharePoint: fake.settings });
    await ds.addAccessRecord('users', { id: 'sam@deloitte.com', email: 'sam@deloitte.com', fullName: 'Sam', status: 'Active' });
    fake.reset();
    const row = await mail.queueMail(ds, ADMIN, input(), { now: NOW });
    const listed = () => fake.requests.filter((entry) => !entry.path.endsWith('/contextinfo')).map((entry) => `${entry.method} ${entry.path.replace(/^.*\/_api/, '')}`);
    assert.deepEqual(listed(), ['POST /$batch', 'POST /$batch', "GET /web/lists/getbytitle('PMSMailOutbox')/fields", "POST /web/lists/getbytitle('PMSMailOutbox')/items"]);
    fake.reset();
    await mail.queueMail(ds, ADMIN, input({ requestId: 'r-9', subject: 'Another' }), { now: NOW });
    const sent = fake.requests.filter((entry) => !entry.path.endsWith('/contextinfo'));
    assert.equal(sent.length, 3, listed().join('\n'));
    assert.equal(sent.filter((entry) => entry.method === 'POST' && entry.list === 'mailoutbox' && !entry.path.endsWith('$batch')).length, 1);
    fake.reset();
    const status = await mail.readMailStatus(ds, row.id);
    assert.deepEqual(status, { id: 'mail-r-1', status: 'Queued', sentAt: '', error: '' });
    assert.equal(fake.requests.length, 1);
    assert.match(fake.requests[0].query, /\$select=Id,AppId,Status,SentAt,Error/);
  });
});
