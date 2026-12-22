// Prompt 75, Phase 4: the write guard's second kind of email, `results` (lib/access/guard.js). The data layer opens it for one message with
// guard.results(target) (lib/data/mail.js sendResultsEmail), as applyClientLook opens guard.look: only for a person who may send results mail
// (results.export, for that session's client and session, or anywhere for the Dashboard's report). While it is open the guard holds SendEmail to the
// results email's rules; when it is closed, to the access email's, exactly as before. Run: node --test scripts/test-results-guard.js (group admin).
//
// The access email's own tests (scripts/test-send-email.js, scripts/test-mail-send.js) are unchanged and still pass; this file copies their refusals
// for the results kind and adds what differs: the allowed domains (R2), links only into the report library, and who.
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { isAccessDenied } from '../migration/src/lib/access/access-denied.js';
import { writeGuard } from '../migration/src/lib/access/guard.js';
import { forgetDomains, knownDomains, learnDomains } from '../migration/src/lib/access/mail-domains.js';

const NOW = new Date('2026-12-22T10:00:00Z');
const grant = (role, scope = { scopeType: 'global' }) => ({ id: `x|${role}`, userKey: 'pat@deloitte.com', role, clientId: null, sessionId: null, periodFrom: null, periodTo: null, validUntil: null, extras: '', grantedBy: 'owner@deloitte.com', ...scope });
const accessOf = (role, scope) => ({ person: { key: 'pat@deloitte.com', email: 'pat@deloitte.com', name: 'Roe, Pat' }, owner: false, legacy: false, user: { id: 'pat@deloitte.com', status: 'Active' }, assignments: [grant(role, scope)] });
const TITLES = { users: 'PMSUsers', reportLibrary: 'PMSReportFiles' };
const LINK = 'https://tenant.example/sites/cec/PMSReportFiles/r-0123456789-abcdef0123.pdf';
const SEND = '/SP.Utilities.Utility.SendEmail';
const keyValue = (Key, Value) => ({ __metadata: { type: 'SP.KeyValue' }, Key, Value, ValueType: 'Edm.String' });
/** A SendEmail body as lib/data/mail.js shapes it; `more` changes its properties. */
const body = (more = {}) => ({ properties: {
  __metadata: { type: 'SP.Utilities.EmailProperties' }, To: { results: ['sam@deloitte.com'] }, CC: { results: ['pat@deloitte.com'] }, Subject: 'Results: Vine Street Partners, Kick-off',
  Body: `Hello,<br>The files are linked below.<br><br><ul><li><a href="${LINK}">Leader report (PDF)</a> (2 KB)</li></ul>`,
  AdditionalHeaders: { __metadata: { type: 'Collection(SP.KeyValue)' }, results: [keyValue('content-type', 'text/html'), keyValue('Reply-To', 'pat@deloitte.com')] }, ...more,
} });
const SESSION = { clientId: 'vine', sessionId: 's-vine-1', date: '2026-10-15' };
/** The guard of `role`, with the results window open for `target` while `send` runs. */
function withWindow(role, scope, target, send, titles = TITLES) {
  const guard = writeGuard(accessOf(role, scope), titles, { now: () => NOW });
  const close = guard.results(target);
  try { return send(guard); } finally { close(); }
}
const refusedFor = (more, words) => assert.throws(() => withWindow('Producer', undefined, SESSION, (guard) => guard('POST', SEND, {}, body(more))), words);
afterEach(() => forgetDomains());

describe('who: a person who may send results mail opens the window, for the place they hold', () => {
  it('a Producer, Leadership for that client, and a Super admin send; a Designer cannot open the window', () => {
    for (const [role, scope] of [['Producer'], ['Leadership', { scopeType: 'client', clientId: 'vine' }], ['Super admin']]) {
      assert.doesNotThrow(() => withWindow(role, scope, SESSION, (guard) => guard('POST', SEND, {}, body())), role);
    }
    const guard = writeGuard(accessOf('Designer'), TITLES, { now: () => NOW });
    assert.throws(() => guard.results(SESSION), (error) => isAccessDenied(error));
  });

  it('a role held for another client or session is refused that session; the Dashboard\'s report is asked anywhere', () => {
    const guard = writeGuard(accessOf('Producer', { scopeType: 'client', clientId: 'kroger' }), TITLES, { now: () => NOW });
    assert.throws(() => guard.results(SESSION), (error) => isAccessDenied(error));
    assert.doesNotThrow(() => guard.results({})());
    const leader = writeGuard(accessOf('Leadership', { scopeType: 'session', sessionId: 's-other' }), TITLES, { now: () => NOW });
    assert.throws(() => leader.results(SESSION), (error) => isAccessDenied(error));
  });

  it('with the window closed, SendEmail is the access email\'s again: a Producer is refused, as before', () => {
    const guard = writeGuard(accessOf('Producer'), TITLES, { now: () => NOW });
    guard.results(SESSION)();
    assert.throws(() => guard('POST', SEND, {}, body()), (error) => isAccessDenied(error));
  });
});

describe('every refusal of the access email, for the results kind', () => {
  it('not one address in To: none, two, a list in one, a display name', () => {
    for (const to of [[], ['sam@deloitte.com', 'kim@deloitte.com'], ['sam@deloitte.com;kim@deloitte.com'], ['"Sam" <sam@deloitte.com>'], ['sam@deloitte.com\r\nBcc: e@evil.test']]) refusedFor({ To: { results: to } }, /not one email address|allowed domain/);
  });
  it('a copy to anyone but the sender; two copies', () => {
    refusedFor({ CC: { results: ['kim@deloitte.com'] } }, /The copy goes to you or to no one/);
    refusedFor({ CC: { results: ['pat@deloitte.com', 'pat@deloitte.com'] } }, /The copy goes to you or to no one/);
  });
  it('a From, a Bcc, or any header but the content type and a Reply-To to the sender', () => {
    refusedFor({ From: 'boss@deloitte.com' }, /no From and no Bcc/);
    refusedFor({ BCC: { results: ['e@evil.test'] } }, /no From and no Bcc/);
    refusedFor({ AdditionalHeaders: { results: [keyValue('content-type', 'text/html'), keyValue('Reply-To', 'kim@deloitte.com')] } }, /no header but/);
    refusedFor({ AdditionalHeaders: { results: [keyValue('content-type', 'text/html'), keyValue('X-Mailer', 'x')] } }, /no header but/);
  });
  it('a subject empty, of two lines or over 200 characters; a body over 8,000', () => {
    for (const Subject of ['', 'one\r\nBcc: e@evil.test', 'a'.repeat(201)]) refusedFor({ Subject }, /too long/);
    refusedFor({ Body: `${'a'.repeat(8_001)}` }, /too long/);
  });
  it('not a message the app sends at all', () => {
    assert.throws(() => withWindow('Producer', undefined, SESSION, (guard) => guard('POST', SEND, {}, { nothing: true })), /not a message the app sends/);
  });
});

describe('what the results kind adds: the allowed domains (R2) and links only into the report library', () => {
  it('To must be on an allowed domain: deloitte.com unless the settings item lists more', () => {
    assert.deepEqual(knownDomains(), ['deloitte.com']);
    for (const to of ['sam@gmail.com', 'sam@deloitte.com.evil.test', 'sam@evil-deloitte.com', 'sam@us.deloitte.com', 'sam@deloitte.com.']) refusedFor({ To: { results: [to] } }, /allowed domain|not one email address/);
    learnDomains(['deloitte.com', 'us.deloitte.com']);
    assert.doesNotThrow(() => withWindow('Producer', undefined, SESSION, (guard) => guard('POST', SEND, {}, body({ To: { results: ['sam@us.deloitte.com'] } }))));
  });

  it('a link may point only to a report file in the report library', () => {
    const linking = (href) => ({ Body: `See <a href="${href}">this</a>` });
    for (const href of ['https://evil.test/r-0123456789-abcdef0123.pdf', 'https://tenant.example/sites/cec/PMSClientImages/r-0123456789-abcdef0123.pdf', 'https://tenant.example/sites/cec/PMSReportFiles/report.pdf',
      'https://tenant.example/sites/cec/PMSReportFiles/r-0123456789-abcdef0123.exe', 'javascript:alert(1)', 'https://tenant.example/sites/cec/PMSReportFiles/x/r-0123456789-abcdef0123.pdf']) {
      refusedFor(linking(href), /links only to the report library/);
    }
    refusedFor({ Body: 'See <a href=https://evil.test>this</a>' }, /links only to the report library/);
    assert.doesNotThrow(() => withWindow('Producer', undefined, SESSION, (guard) => guard('POST', SEND, {}, body(linking(LINK)))));
    assert.doesNotThrow(() => withWindow('Producer', undefined, SESSION, (guard) => guard('POST', SEND, {}, body(linking('https://tenant.example/sites/cec/Test%20PMSReportFiles/r-0123456789-abcdef0123.csv'))), { ...TITLES, reportLibrary: 'Test PMSReportFiles' }));
  });

  it('on the local server (no titles), a link to its report folder is the report library', () => {
    assert.doesNotThrow(() => withWindow('Producer', undefined, SESSION, (guard) => guard('POST', SEND, {}, body({ Body: '<a href="http://localhost:5175/api/uploads/report/r-0123456789-abcdef0123.pdf">x</a>' })), {}));
    assert.throws(() => withWindow('Producer', undefined, SESSION, (guard) => guard('POST', SEND, {}, body({ Body: '<a href="http://localhost:5175/elsewhere/r-0123456789-abcdef0123.pdf">x</a>' })), {}), /links only to the report library/);
  });
});

describe('the access email is unchanged', () => {
  it('an Admin\'s access email with its admin link still passes, and still needs no domain or library', () => {
    const guard = writeGuard(accessOf('Admin'), TITLES, { now: () => NOW });
    assert.doesNotThrow(() => guard('POST', SEND, {}, body({ To: { results: ['someone@client.example'] }, Body: 'Hello<br><a href="https://tenant.example/sites/cec/admin.html">https://tenant.example/sites/cec/admin.html</a>' })));
  });
});
