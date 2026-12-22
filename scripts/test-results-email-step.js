// Prompt 75, Phase 6: the email step's own rules (lib/admin/results-email.js), which admin/ResultsEmail.svelte draws: the files stored and linked,
// the Outlook draft made from what the step holds, each recipient's line in words, and the checks a press makes before anything is made. Run:
// node --test scripts/test-results-email-step.js (group admin). The screen itself is scripts/migration-tests/results-email.spec.ts.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { draftOf, linksOf, pressProblem, recipientLine } from '../migration/src/lib/admin/results-email.js';
import { REPORT_FILE_NAME } from '../migration/src/lib/schema/report-file-rules.js';

const NOW = new Date('2026-12-22T10:00:00Z');
const file = (name, text, names = false) => ({ name, mime: name.endsWith('.pdf') ? 'application/pdf' : 'text/csv;charset=utf-8', blob: new Blob([text]), names });

describe('the files are stored under names made from their bytes, and linked by the names they were made with', () => {
  it('one store call for all the files; the links keep the made name as their title and its size', async () => {
    const asked = [];
    const api = { storeReportFiles: async (files, options) => { asked.push({ files, options }); return files.map(({ name }) => ({ name, url: `https://tenant.example/sites/cec/PMSReportFiles/${name}` })); } };
    const files = [file('Vine - pack - 2026-10-15.pdf', '%PDF-1.7 a'), file('Vine - summary.csv', 'a,b\r\n')];
    const signal = new AbortController().signal;
    const links = await linksOf(api, files, { signal });
    assert.equal(asked.length, 1);
    assert.equal(asked[0].options.signal, signal);
    assert.ok(asked[0].files.every(({ name }) => REPORT_FILE_NAME.test(name)));
    assert.deepEqual(asked[0].files.map(({ name }) => name.split('.').pop()), ['pdf', 'csv']);
    assert.deepEqual(links.map((link) => [link.title, link.size]), [['Vine - pack - 2026-10-15.pdf', 10], ['Vine - summary.csv', 5]]);
    assert.match(links[0].url, /^https:\/\/tenant\.example\/sites\/cec\/PMSReportFiles\/r-[0-9a-f]{10}-[0-9a-f]{10}\.pdf$/);
  });
});

describe('the draft', () => {
  it('the recipients, the copy, the subject, the text saying the files are attached, the files themselves, and its name', async () => {
    const { blob, name } = await draftOf({ recipients: ['sam@deloitte.com'], copyMe: true, sender: 'pat@deloitte.com', subject: 'Results: Vine, Kick-off', text: 'Hello,\n\nThe files are linked below.\n\nPat', files: [file('a.csv', 'x,y')], client: 'Vine Street', date: '2026-10-15', boundary: 'B-1' });
    assert.equal(name, 'results-draft-vine-street-2026-10-15.eml');
    assert.equal(blob.type, 'message/rfc822');
    const eml = await blob.text();
    assert.match(eml, /^X-Unsent: 1\r\nTo: sam@deloitte\.com\r\nCc: pat@deloitte\.com\r\nSubject: Results: Vine, Kick-off\r\n/);
    const textPart = eml.split('--B-1')[1];
    assert.equal(Buffer.from(textPart.split('\r\n\r\n')[1].replace(/\r\n/g, ''), 'base64').toString('utf8'), 'Hello,\r\n\r\nThe files are attached.\r\n\r\nPat');
    assert.match(eml, /filename="a\.csv"/);
  });

  it('Copy me off: no Cc; no recipients: no To', async () => {
    const { blob } = await draftOf({ recipients: [], copyMe: false, sender: 'pat@deloitte.com', subject: 'S', text: 'T', files: [file('a.csv', 'x')], client: 'Vine', date: '2026-10-15' });
    const head = (await blob.text()).split('\r\n\r\n')[0];
    assert.ok(!/^To:|^Cc:/m.test(head));
  });
});

describe('a press is checked before anything is made', () => {
  const ok = { recipients: ['sam@deloitte.com'], subject: 'Results', text: 'Hello', files: 1 };
  it('Send needs a recipient, a subject, a body within the limit and one to six files; a draft needs no recipient', () => {
    assert.equal(pressProblem('send', ok), '');
    assert.equal(pressProblem('send', { ...ok, recipients: [] }), 'Add at least one recipient.');
    assert.equal(pressProblem('draft', { ...ok, recipients: [] }), '');
    assert.equal(pressProblem('send', { ...ok, subject: ' ' }), 'Write a subject.');
    assert.equal(pressProblem('send', { ...ok, files: 0 }), 'Choose at least one file.');
    assert.equal(pressProblem('send', { ...ok, files: 7 }), 'Choose at most 6 files.');
    assert.equal(pressProblem('send', { ...ok, text: 'a'.repeat(9_000) }), 'This message is too long to send. Shorten it.');
  });
  it('a web address typed into the message is caught here, before the guard refuses it', () => {
    assert.match(pressProblem('send', { ...ok, text: 'See https://example.com' }), /links only to the report library/);
    assert.match(pressProblem('send', { ...ok, text: 'See www.example.com' }), /links only to the report library/);
    assert.equal(pressProblem('draft', { ...ok, text: 'See https://example.com' }), '', 'a draft is the person\'s own to send');
  });
});

describe('each recipient\'s line, in the access email\'s words (never "delivered")', () => {
  it('Sent, Failed, Unconfirmed, and refused before sending', () => {
    const at = NOW.toISOString();
    const sent = recipientLine({ address: 'sam@deloitte.com', result: { outcome: 'sent', status: 'Sent', toEmail: 'sam@deloitte.com', at } }, { now: NOW, timeZone: 'UTC' });
    assert.equal(sent.state, 'sent');
    assert.match(sent.words, /^Sent to the mail server for sam@deloitte\.com at 10:00\./);
    assert.doesNotMatch(sent.words, /deliver/i);
    const failed = recipientLine({ address: 'kim@deloitte.com', result: { outcome: 'refused', status: 'Failed', toEmail: 'kim@deloitte.com', at, reason: 'SharePoint did not accept the notification email' } }, { now: NOW });
    assert.deepEqual([failed.state, failed.words], ['refused', 'Not sent: SharePoint did not accept the notification email.']);
    const unsure = recipientLine({ address: 'lee@deloitte.com', result: { outcome: 'unconfirmed', status: 'Unconfirmed', toEmail: 'lee@deloitte.com', at } }, { now: NOW });
    assert.deepEqual([unsure.state, unsure.words], ['unconfirmed', 'Could not confirm that it was sent. Check with lee@deloitte.com before you send it again.']);
    const stopped = recipientLine({ address: 'ann@deloitte.com', refusal: 'Stopped before this message was sent.', retry: true }, { now: NOW });
    assert.deepEqual([stopped.state, stopped.words], ['refused', 'Stopped before this message was sent.']);
  });
});
