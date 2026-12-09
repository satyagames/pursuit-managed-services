// Prompt 52, Phase 3: schema version 10. Run: node --test scripts/test-schema-10.js (part of `npm test`).
//
// What this holds: the lists are version 10; PMSClientSessions has EndTime (text, like StartTime), PMSGuestList has Industry and Region (text, not
// indexed), PMSActivities has SessionId (text, indexed: the data layer filters on it), each described in pms-schema-meta.js as added by version 10;
// no new column is named like a list-item property; and Deloitte's six industries are one constant beside the schema (lib/schema/industries.js),
// which the client's tags read too. What it does not hold: what the real site answers (QA-TESTING.md).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LISTS, VERSION } from '../migration/src/lib/schema/pms-schema.js';
import { META, columnsOf } from '../migration/src/lib/schema/pms-schema-meta.js';

const NEW = [
  ['sessions', 'endTime', 'EndTime', false],
  ['visitorroster', 'industry', 'Industry', false],
  ['visitorroster', 'region', 'Region', false],
  ['sections', 'sessionId', 'SessionId', true],
];

describe('schema version 10 (Prompt 52, Phase 3)', () => {
  it('the lists are version 10', () => {
    assert.equal(VERSION, 10);
  });

  for (const [list, field, column, indexed] of NEW) {
    it(`${LISTS[list].title} has ${column}, ${indexed ? 'indexed' : 'not indexed'}, added by version 10`, () => {
      const spec = LISTS[list].fields[field];
      assert.ok(spec, `${list}.${field} is in pms-schema.js`);
      assert.equal(spec.column, column);
      assert.equal(spec.kind, 'text');
      assert.equal(Boolean(spec.indexed), indexed);
      const meta = META[list].columns[column];
      assert.ok(meta, `${column} is described in pms-schema-meta.js`);
      assert.equal(meta.type, 'Text');
      assert.equal(meta.since, 10);
      assert.equal(Boolean(columnsOf(list).find((each) => each.name === column).indexed), indexed);
    });
  }

  it('the meta lists each list\'s columns in the schema\'s order', () => {
    for (const [list] of NEW) {
      assert.deepEqual(Object.keys(META[list].columns), Object.values(LISTS[list].fields).map((spec) => spec.column));
    }
  });

  it('no new column is named like a property SharePoint gives every list item', () => {
    const taken = ['displayname', 'title', 'id', 'created', 'modified', 'author', 'editor', 'name', 'attachments', 'guid'];
    for (const [, , column] of NEW) assert.ok(!taken.includes(column.toLowerCase()), column);
  });

  it('Deloitte\'s six industries are one constant beside the schema, and the client\'s tags read the same words', async () => {
    const { INDUSTRIES } = await import('../migration/src/lib/schema/industries.js');
    assert.deepEqual([...INDUSTRIES], [
      'Consumer', 'Energy, Resources & Industrials', 'Financial Services', 'Government & Public Services', 'Life Sciences & Health Care',
      'Technology, Media & Telecommunications',
    ]);
    assert.ok(Object.isFrozen(INDUSTRIES));
    const tags = await import('../migration/src/lib/admin/client-tags.js');
    assert.equal(tags.INDUSTRIES, INDUSTRIES, 'one list, not two');
  });
});
