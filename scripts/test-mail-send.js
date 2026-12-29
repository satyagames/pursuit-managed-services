// Prompt 70: the access email's Send, straight through the site's own SharePoint Server SendEmail, logged in PMSMailOutbox. Run:
// node --test scripts/test-mail-send.js (part of `npm test`). It replaces Prompt 69's scripts/test-mail-queue.js: the queue, its polling, Queued and
// Sending, the ten-minute rule and the flow's recipe are gone, so the tests that pinned them went with them.
//
// What this holds: sendMail's checks (a known person at their stored address, one address, the sender's own copy, a one-line subject, the lengths, a
// test to the sender alone), that a press of Send sends once however often it is pressed (its RequestId, in memory and in the log), the two-minute
// rule (not after a Failed one), the log row of each outcome (Sent, Failed, Unconfirmed; "not set up" is Failed with the reason), a log that cannot be
// saved (logged: false), that the write guard lets team.assign add a log row and no one change or delete one, the panel's states and words, the audit
// line's words, the HTML of the edited text, Setup's card states, its tidy-up's choice, the farm request's words, and what a send costs on the mocked
// SharePoint. What it does not hold: what the real farm and its mail server do (QA-TESTING.md).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AccessDenied, isAccessDenied } from '../migration/src/lib/access/access-denied.js';
import { LIST_WRITES } from '../migration/src/lib/access/access-matrix.js';
import { ACCESS_EMAIL_DETAIL, accessMessage, htmlOf } from '../migration/src/lib/access/access-message.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import * as mail from '../migration/src/lib/access/mail-send.js';
import { auditWords } from '../migration/src/lib/access/people-ops.js';
import { createSharePointFake, plainTitles } from './sharepoint-fake.js';

const NOW = new Date('2026-12-17T10:00:00Z');
const at = (seconds) => new Date(NOW.getTime() + seconds * 1000);
const grant = (role) => ({ id: `x|${role}|global|`, userKey: 'admin@deloitte.com', role, scopeType: 'global', clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'owner@deloitte.com' });
const accessOf = (role) => ({
  person: { key: 'admin@deloitte.com', email: 'Admin@deloitte.com', name: 'Doe, Alex', loginName: 'i:0#.f|membership|admin@deloitte.com' }, owner: false, legacy: false,
  user: { id: 'admin@deloitte.com', status: 'Active' }, assignments: [grant(role)],
});
const ADMIN = accessOf('Admin');
const PRODUCER = accessOf('Producer');
const PERSON = { key: 'sam@deloitte.com', email: 'Sam@Deloitte.com' };
const failure = (outcome, reason = '', more = {}) => Object.assign(new Error(reason || outcome), { outcome, code: `mail-${outcome}`, reason, ...more });

/** A stand-in data service: PMSUsers rows by key, the log's rows, what was added, what was sent, and how SendEmail answers (`answer`). */
function apiWith({ users = { 'sam@deloitte.com': { id: 'sam@deloitte.com', email: 'sam@deloitte.com', status: 'Active' } }, rows = [], answer = () => ({ ok: true }), logRefused = null, readRefused = null } = {}) {
  const added = [];
  const reads = [];
  const sent = [];
  return {
    added, reads, rows, sent,
    readAccessRows: async (key) => { reads.push(['users', key]); return { user: users[key] ?? null, assignments: [] }; },
    readLists: async (queries) => {
      reads.push(['log', queries]);
      if (readRefused) throw readRefused;
      return queries.map(({ where = {} }) => rows.filter((row) => Object.entries(where).every(([field, value]) => row[field] === value)));
    },
    addAccessRecord: async (key, fields) => {
      assert.equal(key, 'mailoutbox');
      if (logRefused) throw logRefused;
      if (rows.some((row) => row.id === fields.id)) throw Object.assign(new Error('SharePoint (409): duplicate'), { status: 409 });
      added.push(fields);
      rows.push(fields);
      return fields;
    },
    sendEmail: async (message, options) => { sent.push({ message, options }); return answer(message); },
  };
}
const input = (more = {}) => ({ requestId: 'r-1', kind: 'given', person: PERSON, cc: 'admin@deloitte.com', subject: 'Your access to Pursuit Managed Services', bodyHtml: 'Hello Sam,<br>…', ...more });
const send = (api, more = {}, { who = ADMIN, now = NOW, memory = mail.newMailMemory() } = {}) => mail.sendMail(api, who, input(more), { now, memory });

describe('the limits and words, as Prompt 70 sets them', () => {
  it('a subject of 200 characters, a body of 8,000, an error of 500; the same message within 2 minutes; Send again after 2; proof for 30 days', () => {
    assert.deepEqual([mail.SUBJECT_MAX, mail.BODY_MAX, mail.ERROR_MAX], [200, 8_000, 500]);
    assert.deepEqual([mail.DUPLICATE_MS, mail.AGAIN_AFTER_MS], [2 * 60_000, 2 * 60_000]);
    assert.equal(mail.PROOF_DAYS, 30);
    assert.deepEqual(mail.MAIL_STATUS, ['Sent', 'Failed', 'Unconfirmed']);
    assert.deepEqual(mail.SEND_ACTIONS, ['team.assign', 'users.manage']);
  });
});

describe('sendMail: checks first, then one message, then one log row', () => {
  it('sends to the stored address in lower case, the sender copied and replied to, and logs it Sent: "sent to the mail server", never "delivered"', async () => {
    const api = apiWith();
    const result = await send(api);
    assert.deepEqual(api.sent.map(({ message }) => message), [{ to: 'sam@deloitte.com', cc: 'admin@deloitte.com', replyTo: 'admin@deloitte.com', subject: 'Your access to Pursuit Managed Services', bodyHtml: 'Hello Sam,<br>…' }]);
    assert.deepEqual(api.added, [{
      id: 'mail-r-1', requestId: 'r-1', toEmail: 'sam@deloitte.com', ccEmail: 'admin@deloitte.com', subject: 'Your access to Pursuit Managed Services', bodyHtml: 'Hello Sam,<br>…',
      kind: 'given', targetUser: 'sam@deloitte.com', requestedBy: 'admin@deloitte.com', requestedAt: NOW.toISOString(), status: 'Sent', sentAt: NOW.toISOString(),
    }]);
    assert.deepEqual([result.status, result.outcome, result.logged, result.toEmail, result.at], ['Sent', 'sent', true, 'sam@deloitte.com', NOW.toISOString()]);
  });

  it('a refusal is logged Failed with its reason; an unclear answer Unconfirmed; outgoing e-mail off is Failed with the farm\'s words', async () => {
    const refused = apiWith({ answer: () => { throw failure('refused', 'SharePoint did not accept the notification email'); } });
    assert.deepEqual((({ status, outcome, reason }) => ({ status, outcome, reason }))(await send(refused)), { status: 'Failed', outcome: 'refused', reason: 'SharePoint did not accept the notification email' });
    assert.deepEqual([refused.added[0].status, refused.added[0].error, refused.added[0].sentAt], ['Failed', 'SharePoint did not accept the notification email', undefined]);
    const unsure = apiWith({ answer: () => { throw failure('unconfirmed'); } });
    assert.equal((await send(unsure)).status, 'Unconfirmed');
    assert.deepEqual([unsure.added[0].status, unsure.added[0].error], ['Unconfirmed', 'SharePoint gave no answer that could be read']);
    const off = apiWith({ answer: () => { throw failure('not-set-up', 'The e-mail message cannot be sent. Make sure the outgoing e-mail settings for the server are configured correctly.', { moved: false }); } });
    const result = await send(off);
    assert.deepEqual([result.status, result.outcome, result.moved], ['Failed', 'not-set-up', false]);
    assert.match(off.added[0].error, /outgoing e-mail settings/);
    const long = apiWith({ answer: () => { throw failure('refused', 'x'.repeat(900)); } });
    await send(long);
    assert.equal(long.added[0].error.length, 500, 'the Error column\'s limit');
  });

  it('SharePoint\'s 403 "Access denied" (PCOE, 4 Nov 2026, QA 329: an Admin who is not a site owner) says, in plain words, that only the site\'s owners may send', async () => {
    const api = apiWith({ answer: () => { throw failure('refused', 'Access denied. You do not have permission to perform this action or access this resource.', { status: 403 }); } });
    const result = await send(api);
    assert.deepEqual([result.status, result.outcome, result.reason], ['Failed', 'refused', 'SharePoint on this site lets only its owners send mail. Ask a site owner to send it, or use Open email draft']);
    assert.equal(mail.mailView(result, { now: NOW }).words, 'Not sent: SharePoint on this site lets only its owners send mail. Ask a site owner to send it, or use Open email draft.');
    assert.match(api.added[0].error, /^Access denied\./, 'the log keeps SharePoint\'s own words');
  });

  it('a log row that cannot be saved after a send: still Sent, with logged false (a 409 is its row already there)', async () => {
    const api = apiWith({ logRefused: Object.assign(new Error('SharePoint (500): oops'), { status: 500 }) });
    const result = await send(api);
    assert.deepEqual([result.status, result.logged], ['Sent', false]);
  });

  it('refuses, sending nothing: no PMSUsers row or another address; a list or a line break in an address; a copy to anyone else; a long or two-line subject; a long body; an unknown kind', async () => {
    const cases = [
      [{ person: { key: 'nobody@deloitte.com', email: 'nobody@deloitte.com' } }, 'unknown-person'],
      [{ person: { key: 'sam@deloitte.com', email: 'someone.else@gmail.com' } }, 'unknown-person'],
      [{ person: { key: 'sam@deloitte.com', email: 'sam@deloitte.com;eve@x.com' } }, 'address'],
      [{ person: { key: 'sam@deloitte.com', email: 'sam@deloitte.com, eve@x.com' } }, 'address'],
      [{ person: { key: 'sam@deloitte.com', email: 'sam@deloitte.com\nBcc: eve@x.com' } }, 'address'],
      [{ cc: 'boss@deloitte.com' }, 'cc'],
      [{ subject: 'x'.repeat(201) }, 'too-long'],
      [{ subject: 'Hello\r\nBcc: eve@x.com' }, 'too-long'],
      [{ bodyHtml: 'x'.repeat(8_001) }, 'too-long'],
      [{ kind: 'party' }, 'kind'],
    ];
    for (const [more, code] of cases) {
      const api = apiWith();
      await assert.rejects(send(api, more), (error) => error.code === code, JSON.stringify(more).slice(0, 60));
      assert.deepEqual([api.sent.length, api.added.length], [0, 0]);
    }
    const api = apiWith();
    await send(api, { subject: 'x'.repeat(200), bodyHtml: 'x'.repeat(8_000), cc: '' });
    assert.equal(api.sent.length, 1, 'at the limits, and with no copy, it goes');
  });

  it('a removal or turn-off still goes: a person is turned off, never deleted from PMSUsers, so the same check holds', async () => {
    const api = apiWith({ users: { 'sam@deloitte.com': { id: 'sam@deloitte.com', email: 'sam@deloitte.com', status: 'Disabled' } } });
    const memory = mail.newMailMemory();
    for (const kind of ['removed', 'off']) await send(api, { kind, requestId: `r-${kind}`, subject: kind }, { memory });
    assert.equal(api.sent.length, 2);
  });

  it('only those who may give access: a Producer is refused before anything is read (the guard says the same at the request)', async () => {
    const api = apiWith();
    await assert.rejects(send(api, {}, { who: PRODUCER }), (error) => isAccessDenied(error));
    assert.deepEqual([api.reads.length, api.sent.length], [0, 0]);
  });

  it('the write guard\'s refusal at the request is passed on as it is, and nothing is logged', async () => {
    const api = apiWith({ answer: () => { throw new AccessDenied('team.assign'); } });
    await assert.rejects(send(api), (error) => isAccessDenied(error));
    assert.equal(api.added.length, 0);
  });

  it('a test goes only to the sender\'s own address, needs no PMSUsers row, asks for the farm\'s version, and is refused to anyone else', async () => {
    const api = apiWith({ users: {}, answer: () => ({ ok: true, farmVersion: '16.0.10417.20018' }) });
    const result = await mail.sendMail(api, ADMIN, mail.testMail(ADMIN, { requestId: 't-1', appName: 'PMS' }), { now: NOW, memory: mail.newMailMemory(), farm: true });
    assert.deepEqual([result.kind, result.toEmail, result.farmVersion], ['test', 'admin@deloitte.com', '16.0.10417.20018']);
    assert.deepEqual(api.sent[0].options, { farm: true });
    assert.deepEqual([api.sent[0].message.cc, api.sent[0].message.subject], ['', 'A test email from PMS']);
    await assert.rejects(send(api, { kind: 'test', requestId: 't-2' }), { code: 'unknown-person' });
    assert.deepEqual(api.reads.filter(([what]) => what === 'users'), [], 'a test reads no PMSUsers row');
  });
});

describe('a press is sent once', () => {
  it('the same RequestId again, even while the first is sending, is the first result: one message', async () => {
    let release;
    const api = apiWith({ answer: () => new Promise((resolve) => { release = () => resolve({ ok: true }); }) });
    const memory = mail.newMailMemory();
    const first = send(api, {}, { memory });
    const second = send(api, {}, { memory, now: at(1) });
    await new Promise((resolve) => { setImmediate(resolve); });
    release();
    assert.equal(await first, await second);
    assert.equal(api.sent.length, 1);
    assert.equal(await send(api, {}, { memory, now: at(500) }), await first, 'later too');
  });

  it('a RequestId the log already holds (another tab, a reload) returns its row and sends nothing; the read names its columns, by RequestId and ToEmail', async () => {
    const api = apiWith({ rows: [{ id: 'mail-r-1', requestId: 'r-1', toEmail: 'sam@deloitte.com', kind: 'given', subject: 's', status: 'Sent', requestedAt: NOW.toISOString(), sentAt: NOW.toISOString() }] });
    const result = await send(api, {}, { now: at(600) });
    assert.deepEqual([result.status, result.outcome, api.sent.length], ['Sent', 'sent', 0]);
    const [, queries] = api.reads.find(([what]) => what === 'log');
    assert.deepEqual(queries.map(({ where, columns, top }) => ({ where, columns, top })), [
      { where: { requestId: 'r-1' }, columns: ['id', 'requestId', 'toEmail', 'kind', 'subject', 'status', 'requestedAt', 'sentAt', 'error'], top: 1 },
      { where: { toEmail: 'sam@deloitte.com' }, columns: ['id', 'requestId', 'toEmail', 'kind', 'subject', 'status', 'requestedAt', 'sentAt', 'error'], top: undefined },
    ]);
  });

  it('the same kind and subject to the same person within two minutes is "already on its way", unless it Failed; from memory and from the log', async () => {
    const memory = mail.newMailMemory();
    const api = apiWith();
    await send(api, {}, { memory });
    await assert.rejects(send(api, { requestId: 'r-2' }, { memory, now: at(119) }), (error) => error.code === 'duplicate' && error.message === 'This message is already on its way.');
    await send(api, { requestId: 'r-3' }, { memory, now: at(121) });
    assert.equal(api.sent.length, 2);
    const failed = apiWith({ answer: () => { throw failure('refused', 'no'); } });
    const memory2 = mail.newMailMemory();
    await send(failed, {}, { memory: memory2 });
    await send(failed, { requestId: 'r-2' }, { memory: memory2, now: at(10) });
    assert.equal(failed.sent.length, 2, 'after a Failed one, Send again goes at once');
    const logged = apiWith({ rows: [{ id: 'mail-x', requestId: 'x', toEmail: 'sam@deloitte.com', kind: 'given', subject: 'Your access to Pursuit Managed Services', status: 'Unconfirmed', requestedAt: NOW.toISOString() }] });
    await assert.rejects(send(logged, {}, { now: at(60) }), { code: 'duplicate' }, 'another tab\'s message, from the log');
  });

  it('a log that cannot be read does not stop the message: the memory still holds', async () => {
    const api = apiWith({ readRefused: Object.assign(new Error('SharePoint (404): List does not exist'), { status: 404 }) });
    assert.equal((await send(api)).status, 'Sent');
  });
});

describe('the write guard: team.assign adds a log row; no one changes or deletes one through the admin page', () => {
  const titles = { mailoutbox: 'PMSMailOutbox' };
  const items = "/web/lists/getbytitle('PMSMailOutbox')/items";
  it('the list\'s row of the matrix is unchanged: create for team.assign, update and delete for nobody', () => {
    assert.deepEqual(LIST_WRITES.mailoutbox, { create: ['team.assign'], update: [], delete: [] });
  });
  it('an Admin may add a Sent, Failed or Unconfirmed row (Cc their own); a Producer may not; nobody may update or delete', () => {
    for (const status of ['Sent', 'Failed', 'Unconfirmed']) writeGuard(ADMIN, titles)('POST', items, {}, { AppId: 'mail-r', Status: status, CcEmail: 'admin@deloitte.com', ToEmail: 'sam@deloitte.com', Subject: 's', BodyHtml: 'b' });
    assert.throws(() => writeGuard(PRODUCER, titles)('POST', items, {}, { AppId: 'mail-r', Status: 'Sent' }), isAccessDenied);
    for (const role of ['Admin', 'Super admin']) {
      assert.throws(() => writeGuard(accessOf(role), titles)('POST', `${items}(3)`, { 'X-HTTP-Method': 'MERGE' }, { Status: 'Sent' }), isAccessDenied, role);
      assert.throws(() => writeGuard(accessOf(role), titles)('POST', `${items}(3)`, { 'X-HTTP-Method': 'DELETE' }), isAccessDenied, role);
    }
  });
  it('the backstop: a row is Sent, Failed or Unconfirmed (never Queued), its copy the sender\'s, its subject and body within the limits', () => {
    const guard = writeGuard(ADMIN, titles);
    const ok = { AppId: 'mail-r', Status: 'Sent', CcEmail: '', ToEmail: 'sam@deloitte.com', Subject: 's', BodyHtml: 'b' };
    for (const status of ['Queued', 'Sending', 'Delivered']) assert.throws(() => guard('POST', items, {}, { ...ok, Status: status }), /logged Sent, Failed, Unconfirmed/, status);
    assert.throws(() => guard('POST', items, {}, { ...ok, CcEmail: 'boss@deloitte.com' }), /copy/);
    assert.throws(() => guard('POST', items, {}, { ...ok, Subject: 'x'.repeat(201) }), /long/);
    guard('POST', items, {}, ok);
  });
  it('SendEmail: for Super admins and Admins (team.assign, users.manage), on SharePoint\'s address and the local server\'s; a header but the content type and Reply-To is refused', () => {
    const body = { properties: { To: { results: ['sam@deloitte.com'] }, CC: { results: ['admin@deloitte.com'] }, Subject: 's', Body: 'b', AdditionalHeaders: { results: [{ Key: 'content-type', Value: 'text/html' }, { Key: 'Reply-To', Value: 'admin@deloitte.com' }] } } };
    writeGuard(ADMIN, titles)('POST', '/SP.Utilities.Utility.SendEmail', {}, body);
    assert.throws(() => writeGuard(PRODUCER, titles)('POST', '/SP.Utilities.Utility.SendEmail', {}, body), isAccessDenied);
    const bcc = { properties: { ...body.properties, AdditionalHeaders: { results: [{ Key: 'content-type', Value: 'text/html' }, { Key: 'Bcc', Value: 'eve@x.com' }] } } };
    assert.throws(() => writeGuard(ADMIN, titles)('POST', '/SP.Utilities.Utility.SendEmail', {}, bcc), /no header but/);
    assert.throws(() => writeGuard(ADMIN, titles)('POST', '/SP.Utilities.Utility.SendEmail', {}, { properties: { ...body.properties, From: 'admin@deloitte.com' } }), /no From/);
  });
});

describe('the panel: its states, in words and an icon, and when Send again is offered', () => {
  const result = (more = {}) => ({ outcome: 'sent', toEmail: 'sam@deloitte.com', at: NOW.toISOString(), reason: '', logged: true, ...more });
  it('Sent: to the mail server, the address and time, Junk; the button says Sent; Send again after two minutes, with its line', () => {
    const sent = mail.mailView(result(), { now: at(5), timeZone: 'UTC' });
    assert.deepEqual([sent.state, sent.icon, sent.words, sent.sendAgain, sent.button, sent.record], ['sent', 'check-circle', 'Sent to the mail server for sam@deloitte.com at 10:00. It should arrive within a few minutes; check Junk if it does not.', false, 'Sent', '']);
    const later = mail.mailView(result(), { now: at(120), timeZone: 'UTC' });
    assert.deepEqual([later.sendAgain, later.note], [true, 'Send again sends a second copy.']);
    assert.equal(mail.mailView(result({ logged: false }), { now: at(5) }).record, 'Sent, but the record could not be saved.');
  });
  it('Not sent: the refusal in plain words, and Send again at once', () => {
    const refused = mail.mailView(result({ outcome: 'refused', reason: 'SharePoint did not accept the notification email' }), { now: at(5) });
    assert.deepEqual([refused.state, refused.icon, refused.words, refused.sendAgain], ['refused', 'alert-triangle', 'Not sent: SharePoint did not accept the notification email.', true]);
    assert.equal(mail.mailView(result({ outcome: 'refused', reason: '' }), { now: at(5) }).words, 'Not sent: SharePoint gave no reason.');
  });
  it('Could not confirm: check with the person first; Send again only after two minutes', () => {
    const unsure = mail.mailView(result({ outcome: 'unconfirmed' }), { now: at(119) });
    assert.deepEqual([unsure.state, unsure.words, unsure.sendAgain, unsure.button], ['unconfirmed', 'Could not confirm that it was sent. Check with sam@deloitte.com before you send it again.', false, 'Send again']);
    assert.equal(mail.mailView(result({ outcome: 'unconfirmed' }), { now: at(120) }).sendAgain, true);
  });
  it('not set up: ask the farm administrator, or use the draft', () => {
    const off = mail.mailView(result({ outcome: 'not-set-up', reason: 'The e-mail message cannot be sent.' }), { now: at(5) });
    assert.deepEqual([off.state, off.words], ['not-set-up', 'Email sending is not set up on this server yet. Ask the farm administrator to turn on outgoing e-mail, or use Open email draft.']);
  });
  it('the words of the panel, each new or changed one, and none says delivered or arrived', () => {
    assert.equal(mail.MAIL_WORDS.explain('sam@deloitte.com'), 'Send asks SharePoint\'s mail server to send this message to sam@deloitte.com. You are copied. Open email draft sends it from your own mail program instead.');
    assert.equal(mail.MAIL_WORDS.sending, 'Sending...');
    assert.equal(mail.MAIL_WORDS.denied, 'Your access does not allow sending this.');
    assert.equal(mail.MAIL_WORDS.duplicate, 'This message is already on its way.');
    assert.equal(mail.refusalWords(new AccessDenied('team.assign')), 'Your access does not allow sending this.');
    assert.equal(mail.refusalWords(Object.assign(new Error('This message is already on its way.'), { code: 'duplicate' })), 'This message is already on its way.');
    const every = Object.values(mail.MAIL_WORDS).map((words) => (typeof words === 'function' ? words('a@x.com', '10:00') : words)).join(' ');
    assert.doesNotMatch(every, /deliver|arriv(ed|al)/i, '"should arrive" is a promise of when, never a claim that it did');
  });
  it('the audit line says "sent to the mail server", "send failed" or "send unconfirmed", never "delivered"', () => {
    assert.deepEqual(Object.values(ACCESS_EMAIL_DETAIL), ['Draft opened', 'Message copied', 'Sent to mail server', 'Send failed', 'Send unconfirmed']);
    assert.equal(auditWords({ action: 'access-email', detail: ACCESS_EMAIL_DETAIL.sent }), 'Email sent to mail server');
    assert.equal(auditWords({ action: 'access-email', detail: ACCESS_EMAIL_DETAIL.unconfirmed }), 'Email send unconfirmed');
  });
  it('Send sends the edited text as HTML: every character escaped, newlines as <br>, the link as an <a>; never a PIN, QR code or participant link', () => {
    const link = 'https://site/sites/pms/admin.html';
    assert.equal(htmlOf('Hi <b>Sam</b> & co\nOpen it here: https://site/sites/pms/admin.html', link),
      'Hi &lt;b&gt;Sam&lt;/b&gt; &amp; co<br>Open it here: <a href="https://site/sites/pms/admin.html">https://site/sites/pms/admin.html</a>');
    const made = accessMessage({ kind: 'given', appName: 'PMS', person: { name: 'Sam', email: 'sam@deloitte.com' }, roles: ['Producer'], adminUrl: link });
    assert.doesNotMatch(made.text, /PIN|qr|index\.html/i);
  });
});

describe('Setup\'s Email sending card', () => {
  const day = 86_400_000;
  const row = (status, ago, more = {}) => ({ id: `mail-${status}-${ago}`, status, kind: 'test', requestedAt: new Date(NOW.getTime() - ago * day).toISOString(), sentAt: status === 'Sent' ? new Date(NOW.getTime() - ago * day).toISOString() : undefined, ...more });
  it('Not set up, Not tested, Ready and Not working, from the newest test row, with the rail\'s words', () => {
    assert.deepEqual(mail.emailSendingState(null, NOW), { state: 'not-set-up', word: 'Not set up', area: 'optional', words: 'Apply the lists first.' });
    assert.deepEqual(mail.emailSendingState([row('Sent', 1, { kind: 'given' })], NOW), { state: 'not-tested', word: 'Not tested', area: 'optional', words: 'No test email has been sent yet. Press Send a test email.' });
    assert.deepEqual(mail.emailSendingState([row('Sent', 2)], NOW), { state: 'ready', word: 'Ready', area: 'ready', words: 'A test email went to the mail server on 15 Dec 2026.' });
    assert.equal(mail.emailSendingState([row('Sent', 31)], NOW).state, 'not-tested', 'a test older than 30 days is not proof');
    assert.deepEqual(mail.emailSendingState([row('Failed', 0, { error: 'The e-mail message cannot be sent.' }), row('Sent', 5)], NOW), { state: 'not-working', word: 'Not working', area: 'attention', words: 'The newest test email was not sent: The e-mail message cannot be sent.' });
    assert.equal(mail.emailSendingState([row('Unconfirmed', 0)], NOW).words, 'The newest test email could not be confirmed: SharePoint gave no answer that could be read.');
  });
  it('the tidy-up picks log rows older than 30 days, whatever they say, and keeps the newest Sent', () => {
    const rows = [row('Sent', 40), row('Sent', 35), row('Sent', 10), row('Failed', 50), row('Unconfirmed', 45), row('Failed', 3)];
    assert.deepEqual(mail.logToDelete(rows, NOW), ['mail-Sent-40', 'mail-Sent-35', 'mail-Failed-50', 'mail-Unconfirmed-45']);
    assert.deepEqual(mail.logToDelete([row('Sent', 40), row('Sent', 35)], NOW), ['mail-Sent-40'], 'the newest Sent stays');
  });
  it('the farm administrator\'s request, word for word', () => {
    assert.equal(mail.FARM_REQUEST, 'Please configure Outgoing E-mail Settings for the web application that hosts this site (Central Administration > Application Management > Manage web applications > Outgoing E-Mail), with a From address, and allow the SharePoint front-end servers to relay through the SMTP server.');
  });
});

describe('what a send costs on the mocked SharePoint', () => {
  it('one $batch for the person, one for the log\'s two indexed reads (naming their columns), the message, one log row (and the list\'s columns once)', async () => {
    const fake = createSharePointFake();
    fake.install();
    // (Both doors with one tag: dataService.js and the staff door, staffService.js, whose sendEmail the participant page does not carry.)
    const ds = { ...await import('../migration/src/lib/data/dataService.js?mail=1'), ...await import('../migration/src/lib/data/staffService.js?mail=1') };
    ds.configure({ sharePoint: fake.settings });
    await ds.addAccessRecord('users', { id: 'sam@deloitte.com', email: 'sam@deloitte.com', fullName: 'Sam', status: 'Active' });
    fake.reset();
    const memory = mail.newMailMemory();
    const result = await mail.sendMail(ds, ADMIN, input(), { now: NOW, memory });
    assert.deepEqual([result.status, result.logged], ['Sent', true]);
    const listed = () => fake.requests.filter((entry) => !entry.path.endsWith('/contextinfo')).map((entry) => `${entry.method} ${entry.path.replace(/^.*\/_api/, '')}`);
    // (The titles without the prefix: this suite also runs on Test lists, scripts/test-list-namespace.js.)
    assert.deepEqual(plainTitles(listed()), ['POST /$batch', 'POST /$batch', 'POST /SP.Utilities.Utility.SendEmail', "GET /web/lists/getbytitle('PMSMailOutbox')/fields", "POST /web/lists/getbytitle('PMSMailOutbox')/items"]);
    assert.match(fake.requests[1].parts[0].query, /\$select=Id,AppId,RequestId,ToEmail,Kind,Subject,Status,RequestedAt,SentAt,Error/);
    assert.equal(fake.mail.sent.length, 1);
    assert.equal(fake.item('mailoutbox', 'mail-r-1').Status, 'Sent');
    fake.reset();
    await mail.sendMail(ds, ADMIN, input(), { now: at(5), memory });
    assert.equal(fake.requests.length, 0, 'the same press again sends nothing at all');
  });
});
