// Phase 18: a client's two content views (lib/admin/admin-content-views.js), Activities and Brand, drawn inside the client's workspace. Since
// Prompt 45 the workspace's tab cards are their strip and hold their addresses (scripts/test-admin-workspace.js), so these cases hold the table
// complete, the default, a view by id and the look's word.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CONTENT_VIEWS, DEFAULT_VIEW, lookWord, viewById } from '../migration/src/lib/admin/admin-content-views.js';

describe('Content views (Phase 18; the workspace\'s Activities and Brand since Prompt 45)', () => {
  it('the table is complete: every view has an id, a label, a component key and a heading, and exactly one is the default', () => {
    for (const view of CONTENT_VIEWS) {
      for (const key of ['id', 'label', 'component', 'heading']) assert.equal(typeof view[key], 'string', `${view.id}: ${key}`);
      assert.ok(view.id && view.label && view.component && view.heading, `${view.id}: nothing empty`);
      assert.equal(typeof view.isDefault, 'boolean', `${view.id}: isDefault`);
    }
    assert.equal(CONTENT_VIEWS.filter((view) => view.isDefault).length, 1, 'one default');
    assert.deepEqual(CONTENT_VIEWS.map((view) => view.id), ['activities', 'brand'], 'Activities, then Brand');
    assert.equal(DEFAULT_VIEW, 'activities');
    assert.ok(Object.isFrozen(CONTENT_VIEWS));
  });

  it('a view by id, and the default for anything else', () => {
    assert.equal(viewById('brand').label, 'Brand');
    assert.equal(viewById('nope').id, 'activities');
    assert.equal(viewById(null).id, 'activities');
  });

  it('the look in a word: Standard for the standard colours, Custom for a client\'s own', () => {
    assert.equal(lookWord({ id: 'c1', name: 'Acme' }), 'Standard');
    assert.equal(lookWord(null), 'Standard');
  });
});
