// Prompt 75, Phase 7: Setup's half of the results email (lib/setup/mail-domains-setting.js, setup/EmailSendingCard.svelte): the allowed email
// domains read from and saved to their settings item (PMSAppSettings, AppId mail-domains, JSON in its Title; one row, made once, then changed), the
// report files the tidy-up moves to the recycle bin (older than 30 days), and the report library in Setup's one size read (lib/setup/setup-checks.js
// readListSizes: present or not, and how many files). Run: node --test scripts/test-mail-domains-setting.js (group setup).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readDomainsSetting, reportFilesToRecycle, saveDomainsSetting } from '../migration/src/lib/setup/mail-domains-setting.js';
import { readListSizes } from '../migration/src/lib/setup/setup-checks.js';

const TITLES = { appsettings: 'PMSAppSettings' };
/** A stand-in of siteApi(dataService): the rows the read finds, and every write. */
function apiWith(rows) {
  const writes = [];
  const reads = [];
  return {
    writes, reads,
    read: async (resource) => { reads.push(resource); return { results: rows }; },
    write: async (method, resource, body) => { writes.push({ method, resource, body }); return {}; },
  };
}

describe('the allowed domains\' settings item', () => {
  it('read: one filtered read naming its columns; no row is the default, deloitte.com', async () => {
    const api = apiWith([]);
    assert.deepEqual(await readDomainsSetting(api, TITLES), { domains: ['deloitte.com'], row: null });
    assert.equal(api.reads.length, 1);
    assert.match(api.reads[0], /getbytitle\('PMSAppSettings'\)\/items\?\$filter=AppId eq 'mail-domains'&\$top=2&\$select=Id,AppId/);
    const stored = apiWith([{ Id: 9, AppId: 'mail-domains', Title: '{"domains":["deloitte.com","us.deloitte.com"]}' }]);
    assert.deepEqual((await readDomainsSetting(stored, TITLES)).domains, ['deloitte.com', 'us.deloitte.com']);
  });

  it('save: the first time adds the row; later the same row is changed; the text is checked first', async () => {
    const api = apiWith([]);
    assert.deepEqual(await saveDomainsSetting(api, TITLES, ' Deloitte.com, us.deloitte.com deloitte.com ', null), ['deloitte.com', 'us.deloitte.com']);
    assert.deepEqual(api.writes, [{ method: 'POST', resource: "/web/lists/getbytitle('PMSAppSettings')/items", body: { Title: '{"domains":["deloitte.com","us.deloitte.com"]}', AppId: 'mail-domains' } }]);
    await saveDomainsSetting(api, TITLES, 'deloitte.com', { Id: 9 });
    assert.deepEqual(api.writes[1], { method: 'MERGE', resource: "/web/lists/getbytitle('PMSAppSettings')/items(9)", body: { Title: '{"domains":["deloitte.com"]}' } });
    await assert.rejects(saveDomainsSetting(api, TITLES, '', null), /List at least one domain/);
    await assert.rejects(saveDomainsSetting(api, TITLES, 'deloitte.com, @evil', null), /is not a domain/);
    await assert.rejects(saveDomainsSetting(api, TITLES, 'deloitte.com.', null), /is not a domain/);
    assert.equal(api.writes.length, 2, 'nothing written for a refusal');
  });
});

describe('the tidy-up of the report library', () => {
  it('the files made more than 30 days ago, by name; a file with no time is kept', () => {
    const now = new Date('2026-12-22T10:00:00Z');
    const files = [
      { name: 'r-0000000000-0000000001.pdf', created: '2026-11-21T09:00:00Z' }, { name: 'r-0000000000-0000000002.csv', created: '2026-11-23T09:00:00Z' },
      { name: 'r-0000000000-0000000003.pptx', created: '' }, { name: 'r-0000000000-0000000004.pdf', created: '2025-01-01T00:00:00Z' },
    ];
    assert.deepEqual(reportFilesToRecycle(files, now), ['r-0000000000-0000000001.pdf', 'r-0000000000-0000000004.pdf']);
  });
});

describe('Setup\'s size read counts the report library', () => {
  it('present with its file count, or missing in words; the lists are as they were', async () => {
    const probe = async (_, address) => {
      if (address.includes('PMSReportFiles')) return { ok: true, data: { ItemCount: 12 } };
      return { ok: true, data: { ItemCount: 3 } };
    };
    const read = await readListSizes(probe, { clients: 'PMSClients', reportLibrary: 'PMSReportFiles' });
    assert.deepEqual(read.lists, [{ key: 'clients', title: 'PMSClients', count: 3 }]);
    assert.deepEqual(read.reports, { title: 'PMSReportFiles', present: true, count: 12, words: '12 files' });
    const gone = await readListSizes(async (_, address) => (address.includes('PMSReportFiles') ? { ok: false, status: 404, message: 'List does not exist.' } : { ok: true, data: { ItemCount: 1 } }), { reportLibrary: 'PMSReportFiles' });
    assert.deepEqual(gone.reports, { title: 'PMSReportFiles', present: false, count: null, words: 'Missing (404: List does not exist.)' });
    assert.equal((await readListSizes(probe, { clients: 'PMSClients' })).reports, null);
  });
});
