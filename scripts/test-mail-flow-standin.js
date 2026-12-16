// Prompt 69: the local server's stand-in for the Power Automate mail flow. Run: node --test scripts/test-mail-flow-standin.js (part of `npm test`).
//
// What this holds: the stand-in does what the flow's recipe says, with no real mail: it claims a Queued row (Sending), checks the recipient (a known
// person, or the sender for a test; the copy empty or the sender's), then marks it Sent and appends the message to mail-sent.jsonl, or Failed with
// the reason; a row it has claimed is never sent twice; PMS_MAIL_FLOW=fail fails every row, and PMS_MAIL_FLOW=off leaves rows Queued (the panel's
// "not confirmed yet"). A row is answered two seconds after it was asked for. What it does not hold: the real flow (QA-TESTING.md).
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const NOW = new Date('2026-12-16T10:00:00Z');
let dir;
let flow;

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'pms-mail-'));
  process.env.DATA_DIR = dir;
  flow = await import('../server/mail-flow.js');
});
after(async () => { await rm(dir, { recursive: true, force: true }); });

const row = (id, more = {}) => ({ id, requestId: id, toEmail: 'sam@deloitte.com', ccEmail: 'admin@deloitte.com', subject: 'S', bodyHtml: 'B', kind: 'given', targetUser: 'sam@deloitte.com', requestedBy: 'admin@deloitte.com', requestedAt: NOW.toISOString(), status: 'Queued', ...more });
async function seed(rows) {
  await writeFile(path.join(dir, 'mailoutbox.json'), JSON.stringify(rows));
  await writeFile(path.join(dir, 'users.json'), JSON.stringify([{ id: 'sam@deloitte.com', email: 'sam@deloitte.com', status: 'Active' }]));
  await rm(path.join(dir, 'mail-sent.jsonl'), { force: true });
}
const stored = async () => JSON.parse(await readFile(path.join(dir, 'mailoutbox.json'), 'utf8'));
const sent = async () => (await readFile(path.join(dir, 'mail-sent.jsonl'), 'utf8').catch(() => '')).split('\n').filter(Boolean).map((line) => JSON.parse(line));

describe('the mail flow stand-in', () => {
  it('waits two seconds, then sends a known person\'s message once and marks it Sent', async () => {
    await seed([row('a')]);
    await flow.runMailFlowOnce({ mode: 'send', now: new Date(NOW.getTime() + 1_999), sentFile: path.join(dir, 'mail-sent.jsonl') });
    assert.equal((await stored())[0].status, 'Queued');
    await flow.runMailFlowOnce({ mode: 'send', now: new Date(NOW.getTime() + 2_000), sentFile: path.join(dir, 'mail-sent.jsonl') });
    const [done] = await stored();
    assert.deepEqual([done.status, done.sentAt], ['Sent', new Date(NOW.getTime() + 2_000).toISOString()]);
    await flow.runMailFlowOnce({ mode: 'send', now: new Date(NOW.getTime() + 9_000), sentFile: path.join(dir, 'mail-sent.jsonl') });
    const mails = await sent();
    assert.equal(mails.length, 1);
    assert.deepEqual([mails[0].to, mails[0].cc, mails[0].replyTo, mails[0].subject], ['sam@deloitte.com', 'admin@deloitte.com', 'admin@deloitte.com', 'S']);
    assert.match(mails[0].body, /^B<hr>Sent by the Pursuit Managed Services app for admin@deloitte\.com\.$/);
  });

  it('refuses an unknown person, a copy to someone else, and a test to anyone but its sender: Failed, "Not a known person.", nothing sent', async () => {
    await seed([row('u', { toEmail: 'x@gmail.com' }), row('c', { ccEmail: 'boss@deloitte.com' }), row('t', { kind: 'test', toEmail: 'sam@deloitte.com' }), row('ok', { kind: 'test', toEmail: 'admin@deloitte.com', ccEmail: '' })]);
    await flow.runMailFlowOnce({ mode: 'send', now: new Date(NOW.getTime() + 5_000), sentFile: path.join(dir, 'mail-sent.jsonl') });
    assert.deepEqual((await stored()).map((each) => [each.id, each.status, each.error ?? '']), [['u', 'Failed', 'Not a known person.'], ['c', 'Failed', 'Not a known person.'], ['t', 'Failed', 'Not a known person.'], ['ok', 'Sent', '']]);
    assert.deepEqual((await sent()).map((mail) => mail.to), ['admin@deloitte.com']);
  });

  it('never sends a row it did not find Queued (a claimed or finished row is left alone)', async () => {
    await seed([row('s', { status: 'Sending' }), row('d', { status: 'Sent' })]);
    await flow.runMailFlowOnce({ mode: 'send', now: new Date(NOW.getTime() + 5_000), sentFile: path.join(dir, 'mail-sent.jsonl') });
    assert.deepEqual((await stored()).map((each) => each.status), ['Sending', 'Sent']);
    assert.deepEqual(await sent(), []);
  });

  it('the footer names the product as APP_NAME does', async () => {
    const source = await readFile(path.join(import.meta.dirname, '..', 'migration/src/lib/common/app-name.ts'), 'utf8');
    assert.ok(source.includes(`export const APP_NAME = '${flow.APP_NAME_HERE}';`));
  });

  it('PMS_MAIL_FLOW=fail fails every row with an error; off leaves them Queued', async () => {
    assert.equal(flow.mailFlowMode({ PMS_MAIL_FLOW: 'fail' }), 'fail');
    assert.equal(flow.mailFlowMode({ PMS_MAIL_FLOW: 'off' }), 'off');
    assert.equal(flow.mailFlowMode({}), 'send');
    await seed([row('f')]);
    await flow.runMailFlowOnce({ mode: 'fail', now: new Date(NOW.getTime() + 5_000), sentFile: path.join(dir, 'mail-sent.jsonl') });
    assert.deepEqual([(await stored())[0].status, (await stored())[0].error], ['Failed', 'The mail flow stand-in was told to fail (PMS_MAIL_FLOW=fail).']);
    await seed([row('o')]);
    await flow.runMailFlowOnce({ mode: 'off', now: new Date(NOW.getTime() + 500_000), sentFile: path.join(dir, 'mail-sent.jsonl') });
    assert.equal((await stored())[0].status, 'Queued');
  });
});
