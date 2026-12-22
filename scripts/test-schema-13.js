// Prompt 69: schema version 13, the mail outbox. Run: node --test scripts/test-schema-13.js (part of `npm test`).
//
// What this holds: the lists are version 13; there is an eighteenth list, PMSMailOutbox (the log of the access emails the admin page sends, Prompt 70; Prompt 69 had one Power
// Automate flow send them), with the columns of the prompt, each described in pms-schema-meta.js in the schema's order as added by version 13; exactly
// RequestId and ToEmail are indexed besides AppId (sendMail filters on them); the words Status and Kind may hold; the participant page's build leaves
// the list out; Setup makes it with "people read only their own items" (ReadSecurity 2) and the access managers add-only on it; and no participant
// account may read it. What it does not hold: what the real site answers (QA-TESTING.md).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { LISTS, VERSION } from '../migration/src/lib/schema/pms-schema.js';
import { META, columnsOf } from '../migration/src/lib/schema/pms-schema-meta.js';
import { KINDS } from '../migration/src/lib/access/access-message.js';
import { MAIL_KINDS, MAIL_STATUS } from '../migration/src/lib/access/mail-send.js';
import { GROUP_MATRIX, PERMISSION_LISTS, SECRET_LISTS } from '../migration/src/lib/setup/list-permissions.js';
import { listSettings } from '../migration/src/lib/setup/provision-plan.js';

const ROOT = path.join(import.meta.dirname, '..');
const COLUMNS = [
  ['id', 'AppId', 'text', 'Text'],
  ['requestId', 'RequestId', 'text', 'Text'],
  ['toEmail', 'ToEmail', 'text', 'Text'],
  ['ccEmail', 'CcEmail', 'text', 'Text'],
  ['subject', 'Subject', 'text', 'Text'],
  ['bodyHtml', 'BodyHtml', 'text', 'Note'],
  ['kind', 'Kind', 'text', 'Text'],
  ['targetUser', 'TargetUser', 'text', 'Text'],
  ['requestedBy', 'RequestedBy', 'text', 'Text'],
  ['requestedAt', 'RequestedAt', 'date', 'DateTime'],
  ['status', 'Status', 'text', 'Text'],
  ['sentAt', 'SentAt', 'date', 'DateTime'],
  ['error', 'Error', 'text', 'Note'],
];

describe('schema version 13 (Prompt 69)', () => {
  it('the lists are version 13, and there are eighteen', () => {
    assert.equal(VERSION, 14); // (13 until Prompt 72, which added a session's own live columns: scripts/test-multi-live.js)
    assert.equal(Object.keys(LISTS).length, 18);
    assert.equal(LISTS.mailoutbox.title, 'PMSMailOutbox');
    assert.equal(Object.keys(LISTS).at(-1), 'mailoutbox', 'after the lists it always had');
  });

  it('PMSMailOutbox holds exactly the columns of the prompt, in order, each described as the schema names it', () => {
    const fields = LISTS.mailoutbox.fields;
    assert.deepEqual(Object.keys(fields), COLUMNS.map(([field]) => field));
    for (const [field, column, kind, type] of COLUMNS) {
      assert.equal(fields[field].column, column, field);
      assert.equal(fields[field].kind, kind, field);
      assert.equal(META.mailoutbox.columns[column].type, type, column);
    }
    assert.deepEqual(Object.keys(META.mailoutbox.columns), COLUMNS.map(([, column]) => column));
    assert.equal(META.mailoutbox.since, 13);
    assert.deepEqual(META.mailoutbox.reads, ['admin', 'setup']);
    assert.deepEqual(META.mailoutbox.writes, ['admin', 'setup']);
  });

  it('indexed: AppId, RequestId and ToEmail (what sendMail filters on), and nothing else', () => {
    assert.deepEqual(columnsOf('mailoutbox').filter((column) => column.indexed).map((column) => column.name), ['AppId', 'RequestId', 'ToEmail']);
  });

  it('Status is Sent, Failed or Unconfirmed (Prompt 70: what SharePoint\'s SendEmail answered; Queued and Sending went with the flow); Kind is an access message\'s kind or test', () => {
    assert.deepEqual(META.mailoutbox.columns.Status.values, ['Sent', 'Failed', 'Unconfirmed']);
    assert.deepEqual(META.mailoutbox.columns.Kind.values, [...KINDS, 'test', 'results'], '(Prompt 75: a results email\'s rows are kind results)');
    assert.deepEqual(META.mailoutbox.columns.Status.values, [...MAIL_STATUS], 'the words Send logs are the list\'s');
    assert.deepEqual(META.mailoutbox.columns.Kind.values, [...MAIL_KINDS]);
  });

  it('the participant page\'s build leaves the list out (it never reads or writes it), as it does Prompt 65\'s column', async () => {
    const source = await readFile(path.join(ROOT, 'migration/src/lib/schema/pms-schema.js'), 'utf8');
    assert.match(source, /\.\.\.\(STAFF && \{\s*\/\/[^\n]*\n\s*mailoutbox: list\('PMSMailOutbox'/);
    const reads = await readFile(path.join(ROOT, 'migration/src/lib/data/access-reads.js'), 'utf8');
    assert.match(reads, /typeof __PMS_PARTICIPANT__ === 'undefined' \? \['users', 'roleassignments', 'auditlog', 'mailoutbox'\] : \['users', 'roleassignments', 'auditlog'\]/, 'the data layer\'s access lists gain it on the staff pages alone, as a choice of two whole arrays');
  });

  it('Setup makes it so that each person reads only the rows they made (ReadSecurity 2, ASSUMED); the other lists are as they were', () => {
    assert.deepEqual(listSettings('mailoutbox'), { EnableAttachments: false, EnableModeration: false, ReadSecurity: 2 });
    assert.deepEqual(listSettings('auditlog'), { EnableAttachments: false, EnableModeration: false });
  });

  it('permissions: the access managers (exactly team.assign\'s Super admins and Admins) add, only the owners change or delete; no participant reads it', () => {
    assert.deepEqual(GROUP_MATRIX.mailoutbox, { managers: 'add-only' });
    assert.equal(PERMISSION_LISTS.mailoutbox, 'add-only');
    assert.ok(SECRET_LISTS.includes('mailoutbox'));
  });
});
