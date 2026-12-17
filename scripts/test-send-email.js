// Prompt 70: the access email goes through SharePoint Server's own SendEmail (POST /_api/SP.Utilities.Utility.SendEmail), the data layer's one
// mail call (lib/data/mail.js sendEmail, over core.js's spHttp). Run: node --test scripts/test-send-email.js (part of `npm test`).
//
// What this holds: the request's shape (the write token, verbose JSON, To.results with one address, CC.results, the HTML content-type header, Reply-To,
// never a From); each answer and what it means (the farm's real 200 {"d":{"SendEmail":null}} is accepted; false is a refusal; a 4xx is a refusal; a 5xx,
// a dropped connection or an unreadable reply is unconfirmed; the farm's "outgoing e-mail" words and a 404 are "not set up"); one renewal of a stale
// write token and no other try (a second could mail twice); the write guard (only those who may give access, and the body's backstop); and the local
// server's stand-in (server/send-email.js), which answers the same, through the local path. What it does not hold: what a real farm and its mail server
// do (QA-TESTING.md).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import express from 'express';
import { isAccessDenied } from '../migration/src/lib/access/access-denied.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { createSharePointFake } from './sharepoint-fake.js';
import { NOT_CONFIGURED_WORDS, mountSendEmail, sendEmailMode } from '../server/send-email.js';

const NOW = new Date('2026-12-17T10:00:00Z');
const grant = (role) => ({ id: `x|${role}|global|`, userKey: 'admin@deloitte.com', role, scopeType: 'global', clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'owner@deloitte.com' });
const accessOf = (role) => ({
  person: { key: 'admin@deloitte.com', email: 'admin@deloitte.com', name: 'Doe, Alex', loginName: 'i:0#.f|membership|admin@deloitte.com' }, owner: false, legacy: false,
  user: { id: 'admin@deloitte.com', status: 'Active' }, assignments: [grant(role)],
});
const MESSAGE = Object.freeze({ to: 'sam@deloitte.com', cc: 'admin@deloitte.com', replyTo: 'admin@deloitte.com', subject: 'Your access to Pursuit Managed Services', bodyHtml: 'Hello Sam,<br>You can now open the admin page.' });
const SEND = /\/_api\/SP\.Utilities\.Utility\.SendEmail$/;
const REAL_FETCH = globalThis.fetch;
after(() => { globalThis.fetch = REAL_FETCH; });

let page = 0;
/** A fresh page on a fresh mocked SharePoint, every request's headers and body kept in `seen`. */
async function pageOn(options = {}) {
  const fake = createSharePointFake(options);
  const seen = [];
  globalThis.fetch = async (url, init = {}) => {
    seen.push({ url: String(url), method: init.method ?? 'GET', headers: init.headers ?? {}, body: typeof init.body === 'string' ? init.body : null });
    return fake.fetch(url, init);
  };
  page += 1;
  // (The staff door, lib/data/staffService.js, has sendEmail; dataService.js the rest. The same tag: one page, one core.js.)
  const ds = { ...await import(`../migration/src/lib/data/dataService.js?send=${page}`), ...await import(`../migration/src/lib/data/staffService.js?send=${page}`) };
  ds.configure({ sharePoint: fake.settings });
  const sends = () => seen.filter((entry) => SEND.test(entry.url));
  return { fake, ds, seen, sends };
}
const failure = async (promise) => { try { await promise; } catch (error) { return error; } assert.fail('it did not throw'); };

describe('the participant page carries none of it (Prompt 70, the owner\'s choice: it does not grow)', () => {
  it('dataService.js passes on no sendEmail; the staff door does; core.js\'s spHttp is as at Prompt 69 but for two statements its build drops', async () => {
    const door = await import('../migration/src/lib/data/dataService.js?out=1');
    const staff = await import('../migration/src/lib/data/staffService.js?out=1');
    assert.equal('sendEmail' in door, false, 'every page carries every name dataService.js passes on');
    assert.equal(typeof staff.sendEmail, 'function');
    const core = (await readFile(new URL('../migration/src/lib/data/core.js', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
    assert.ok(core.includes('async function spHttp(method, resource, { body, headers = {}, digest = true, idempotent = false, ladder = true, signal = undefined } = {}) {'), 'the signature of Prompt 69');
    assert.ok(core.includes("    if (response.status === 429 || ((method === 'GET' || idempotent) && [503, 504].includes(response.status))) {"), 'the retry of Prompt 69');
    assert.ok(core.includes("        ? spError(response.ok ? 401 : response.status, 'SharePoint returned a sign-in page or non-JSON response. Open the site, sign in, then reload this app.')"), 'the error of Prompt 69');
    // Each line of core.js that serves sending is a statement the participant build (which defines __PMS_PARTICIPANT__) folds away whole.
    const staffLines = core.split('\n').filter((line) => /SendEmail|unreadable/.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line));
    assert.equal(staffLines.length, 2, staffLines.join('\n'));
    for (const line of staffLines) assert.match(line, /^\s+if \(typeof __PMS_PARTICIPANT__ === 'undefined' && /);
  });
});

describe('the request SharePoint Server\'s SendEmail takes (the colleague\'s reference, adapted)', () => {
  it('one POST with the write token, verbose JSON, one To, the copy, the subject, the body, the HTML content-type header and Reply-To; never a From', async () => {
    const { fake, ds, sends } = await pageOn();
    assert.deepEqual(await ds.sendEmail(MESSAGE), { ok: true });
    const [sent] = sends();
    assert.equal(sends().length, 1);
    assert.equal(sent.method, 'POST');
    assert.equal(sent.url, 'https://tenant.example/sites/cec/_api/SP.Utilities.Utility.SendEmail');
    assert.equal(sent.headers['X-RequestDigest'], 'digest-token');
    assert.equal(sent.headers.Accept, 'application/json;odata=verbose');
    assert.equal(sent.headers['Content-Type'], 'application/json;odata=verbose');
    const { properties } = JSON.parse(sent.body);
    assert.deepEqual(properties.__metadata, { type: 'SP.Utilities.EmailProperties' });
    assert.deepEqual(properties.To, { results: ['sam@deloitte.com'] });
    assert.deepEqual(properties.CC, { results: ['admin@deloitte.com'] });
    assert.equal(properties.Subject, MESSAGE.subject);
    assert.equal(properties.Body, MESSAGE.bodyHtml);
    assert.equal('From' in properties, false, 'the farm\'s own From address: the app never sets one');
    assert.deepEqual(properties.AdditionalHeaders, {
      __metadata: { type: 'Collection(SP.KeyValue)' },
      results: [
        { __metadata: { type: 'SP.KeyValue' }, Key: 'content-type', Value: 'text/html', ValueType: 'Edm.String' },
        { __metadata: { type: 'SP.KeyValue' }, Key: 'Reply-To', Value: 'admin@deloitte.com', ValueType: 'Edm.String' },
      ],
    });
    assert.equal(fake.mail.sent.length, 1);
  });

  it('no copy: CC is an empty list and there is no Reply-To header', async () => {
    const { ds, sends } = await pageOn();
    await ds.sendEmail({ ...MESSAGE, cc: '', replyTo: '' });
    const { properties } = JSON.parse(sends()[0].body);
    assert.deepEqual(properties.CC, { results: [] });
    assert.deepEqual(properties.AdditionalHeaders.results.map((entry) => entry.Key), ['content-type']);
  });
});

describe('what each answer means', () => {
  it('the farm\'s own 200, {"d":{"SendEmail":null}} (PCOE, 17 Dec 2026), is accepted: only false is a refusal', async () => {
    const { ds, fake } = await pageOn();
    const raw = await fake.fetch('https://tenant.example/sites/cec/_api/SP.Utilities.Utility.SendEmail', {
      method: 'POST', headers: { 'X-RequestDigest': 'digest-token', Accept: 'application/json;odata=verbose' }, body: JSON.stringify({ properties: { __metadata: { type: 'SP.Utilities.EmailProperties' }, To: { results: ['a@x.com'] }, Subject: 'S', Body: 'B', AdditionalHeaders: { results: [{ Key: 'content-type', Value: 'text/html' }] } } }),
    });
    assert.equal(await raw.text(), '{"d":{"SendEmail":null}}', 'the stand-in answers exactly what the real farm did');
    assert.deepEqual(await ds.sendEmail(MESSAGE), { ok: true });
  });

  it('{"d":{"SendEmail":false}} and {"value":false} are refusals: "SharePoint did not accept the notification email"', async () => {
    const { ds, fake } = await pageOn({ sendEmail: 'refuse' });
    const refused = await failure(ds.sendEmail(MESSAGE));
    assert.deepEqual([refused.outcome, refused.code, refused.reason], ['refused', 'mail-refused', 'SharePoint did not accept the notification email']);
    fake.mail.mode = 'send';
    const original = globalThis.fetch;
    globalThis.fetch = async (url, init) => (SEND.test(String(url)) ? new Response('{"value":false}', { status: 200, headers: { 'Content-Type': 'application/json' } }) : original(url, init));
    try {
      assert.equal((await failure(ds.sendEmail(MESSAGE))).outcome, 'refused');
    } finally { globalThis.fetch = original; }
  });

  it('a 4xx is a refusal, in SharePoint\'s words; a 429 too, and it is not sent again', async () => {
    const { ds, fake, sends } = await pageOn();
    fake.failNext({ status: 400, message: 'The e-mail address is not valid.', when: (entry) => SEND.test(entry.path) });
    const refused = await failure(ds.sendEmail(MESSAGE));
    assert.deepEqual([refused.outcome, refused.reason, refused.status], ['refused', 'The e-mail address is not valid.', 400]);
    fake.failNext({ status: 429, retryAfter: 0, when: (entry) => SEND.test(entry.path) });
    assert.equal((await failure(ds.sendEmail(MESSAGE))).outcome, 'refused');
    assert.equal(sends().length, 2, 'one request for each message: a throttled send is not tried again by the page');
    assert.equal(fake.mail.sent.length, 0);
  });

  it('a 5xx, a dropped connection and an unreadable reply are unconfirmed: the farm may have sent it; a 503 is not tried again', async () => {
    for (const mode of ['error', 'drop', 'unreadable']) {
      const { ds, sends } = await pageOn({ sendEmail: mode });
      const unsure = await failure(ds.sendEmail(MESSAGE));
      assert.deepEqual([mode, unsure.outcome, unsure.code], [mode, 'unconfirmed', 'mail-unconfirmed']);
      assert.equal(sends().length, 1, mode);
    }
    const { ds, fake, sends } = await pageOn();
    fake.failNext({ status: 503, retryAfter: 0, when: (entry) => SEND.test(entry.path) });
    assert.equal((await failure(ds.sendEmail(MESSAGE))).outcome, 'unconfirmed');
    assert.equal(sends().length, 1);
  });

  it('the farm\'s words for outgoing e-mail that is off (a 500 about e-mail or SMTP) and a 404 or 410 are "not set up"; the 404 says the endpoint is gone', async () => {
    const off = await failure((await pageOn({ sendEmail: 'not-configured' })).ds.sendEmail(MESSAGE));
    assert.deepEqual([off.outcome, off.code, off.moved, off.reason], ['not-set-up', 'mail-not-set-up', false, NOT_CONFIGURED_WORDS]);
    const { ds, fake } = await pageOn();
    fake.failNext({ status: 500, message: 'Failure sending mail: the SMTP server refused the connection.', when: (entry) => SEND.test(entry.path) });
    assert.equal((await failure(ds.sendEmail(MESSAGE))).outcome, 'not-set-up');
    const gone = await failure((await pageOn({ sendEmail: 'gone' })).ds.sendEmail(MESSAGE));
    assert.deepEqual([gone.outcome, gone.moved], ['not-set-up', true]);
    const page2 = await pageOn();
    page2.fake.failNext({ status: 410, when: (entry) => SEND.test(entry.path) });
    assert.deepEqual([(await failure(page2.ds.sendEmail(MESSAGE))).moved], [true]);
  });

  it('a slow answer is waited for, and accepted', async () => {
    const { fake, ds } = await pageOn({ sendEmail: 'slow' });
    const started = Date.now();
    const sent = ds.sendEmail(MESSAGE);
    assert.equal(fake.mail.sent.length, 0);
    assert.deepEqual(await sent, { ok: true });
    assert.ok(Date.now() - started >= 2_500);
  });
});

describe('the write token: renewed once, never a third try', () => {
  it('a 403 "security validation" asks for a fresh token and sends once more: one message', async () => {
    const { ds, fake, seen, sends } = await pageOn({ sendEmail: 'bad-digest' });
    assert.deepEqual(await ds.sendEmail(MESSAGE), { ok: true });
    assert.equal(sends().length, 2);
    assert.equal(seen.filter((entry) => entry.url.endsWith('/contextinfo')).length, 2, 'the first token, then the fresh one');
    assert.equal(fake.mail.sent.length, 1);
  });

  it('refused again after the renewal: it stops there (a refusal), two requests in all', async () => {
    const { ds, fake, sends } = await pageOn();
    fake.failNext({ status: 403, times: 3, message: 'The security validation for this page is invalid.', when: (entry) => SEND.test(entry.path) });
    assert.equal((await failure(ds.sendEmail(MESSAGE))).outcome, 'refused');
    assert.equal(sends().length, 2);
    assert.equal(fake.mail.sent.length, 0);
  });
});

describe('the farm\'s version, for Setup', () => {
  it('asked for, it is read from /contextinfo (LibraryVersion) before the send, and carried on success and on failure', async () => {
    const { ds, fake } = await pageOn();
    assert.deepEqual(await ds.sendEmail(MESSAGE, { farm: true }), { ok: true, farmVersion: '16.0.0.0' });
    fake.mail.mode = 'not-configured';
    assert.equal((await failure(ds.sendEmail(MESSAGE, { farm: true }))).farmVersion, '16.0.0.0');
  });
});

describe('the write guard: only those who may give access send mail', () => {
  const titles = (ds) => ds.sharePointListTitles();
  it('an Admin and a Super admin send; a Producer, a Designer and Leadership get AccessDenied and nothing is sent', async () => {
    for (const role of ['Admin', 'Super admin']) {
      const { ds } = await pageOn();
      ds.setAccessGuard(writeGuard(accessOf(role), titles(ds), { now: () => NOW }));
      assert.deepEqual(await ds.sendEmail(MESSAGE), { ok: true }, role);
    }
    for (const role of ['Producer', 'Designer', 'Leadership']) {
      const { ds, sends } = await pageOn();
      ds.setAccessGuard(writeGuard(accessOf(role), titles(ds), { now: () => NOW }));
      const error = await failure(ds.sendEmail(MESSAGE));
      assert.ok(isAccessDenied(error), role);
      assert.equal(sends().length, 0, role);
    }
  });

  it('the backstop: one address in To, a copy to the sender alone, no From, a one-line subject, the lengths', async () => {
    const { ds, sends } = await pageOn();
    ds.setAccessGuard(writeGuard(accessOf('Admin'), titles(ds), { now: () => NOW }));
    const bad = [
      { ...MESSAGE, to: 'sam@deloitte.com;eve@x.com' },
      { ...MESSAGE, to: 'sam@deloitte.com\r\nBcc: eve@x.com' },
      { ...MESSAGE, cc: 'eve@x.com' },
      { ...MESSAGE, replyTo: 'eve@x.com' },
      { ...MESSAGE, subject: 'Hello\r\nBcc: eve@x.com' },
      { ...MESSAGE, subject: 'x'.repeat(201) },
      { ...MESSAGE, bodyHtml: 'x'.repeat(8_001) },
    ];
    for (const message of bad) {
      const error = await failure(ds.sendEmail(message));
      assert.ok(error.code && error.outcome === undefined, `${JSON.stringify(message).slice(0, 80)}: ${error.message}`);
    }
    assert.equal(sends().length, 0);
  });
});

describe('the local server\'s stand-in (server/send-email.js through server/index.js\'s /api)', () => {
  /** The local server's route on a free port, the data service pointed at it. */
  async function local(mode) {
    const sentFile = path.join(os.tmpdir(), `pms-mail-sent-${process.pid}-${page += 1}.jsonl`);
    const app = express();
    app.use(express.json());
    const standIn = mountSendEmail(app, { mode, sentFile });
    globalThis.fetch = REAL_FETCH;
    const server = app.listen(0);
    await once(server, 'listening');
    after(async () => { server.close(); await rm(sentFile, { force: true }); });
    const ds = { ...await import(`../migration/src/lib/data/dataService.js?local=${page}`), ...await import(`../migration/src/lib/data/staffService.js?local=${page}`) };
    ds.configure({ baseUrl: `http://127.0.0.1:${server.address().port}/api` });
    return { ds, standIn, sentFile };
  }

  it('PMS_SEND_EMAIL chooses the answer; send when it names none', () => {
    assert.equal(sendEmailMode({}), 'send');
    assert.equal(sendEmailMode({ PMS_SEND_EMAIL: 'Not-Configured' }), 'not-configured');
    assert.equal(sendEmailMode({ PMS_SEND_EMAIL: 'sideways' }), 'send');
  });

  it('checks the write token, writes each message to mail-sent.jsonl, and the page says it went', async () => {
    const { ds, sentFile } = await local('send');
    assert.deepEqual(await ds.sendEmail(MESSAGE), { ok: true });
    const lines = (await readFile(sentFile, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
    assert.deepEqual(lines.map(({ to, cc, replyTo, subject }) => ({ to, cc, replyTo, subject })), [{ to: 'sam@deloitte.com', cc: 'admin@deloitte.com', replyTo: 'admin@deloitte.com', subject: MESSAGE.subject }]);
  });

  it('the same outcomes as the farm: refused, unconfirmed, not set up; a stale token once is renewed', async () => {
    for (const [mode, outcome] of [['refuse', 'refused'], ['error', 'unconfirmed'], ['unreadable', 'unconfirmed'], ['drop', 'unconfirmed'], ['not-configured', 'not-set-up'], ['gone', 'not-set-up']]) {
      const { ds } = await local(mode);
      assert.equal((await failure(ds.sendEmail(MESSAGE))).outcome, outcome, mode);
    }
    const { ds, standIn } = await local('bad-digest');
    assert.deepEqual(await ds.sendEmail(MESSAGE), { ok: true });
    assert.equal(standIn.sent.length, 1);
  });
});
