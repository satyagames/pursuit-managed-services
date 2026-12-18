// Prompt 54, Phase 1: schema version 11. Run: node --test scripts/test-schema-11.js (part of `npm test`).
//
// What this holds: the lists are version 11; there is a seventeenth list, PMSBrandTemplates (the industry looks a Producer can copy), with the columns
// of docs/REFACTOR-54.md, each described in pms-schema-meta.js in the schema's order as added by version 11; only AppId is indexed (the templates are
// read whole, and exactly the columns a request filters on are indexed); the words Status and Kind may hold; the industries are the one list beside
// the schema; and a template's own picture has a name of its own that no client's picture and no guest's can have. What it does not hold: what the
// real site answers (QA-TESTING.md).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LISTS, VERSION } from '../migration/src/lib/schema/pms-schema.js';
import { META, columnsOf } from '../migration/src/lib/schema/pms-schema-meta.js';
import { INDUSTRIES } from '../migration/src/lib/schema/industries.js';

const COLUMNS = [
  ['id', 'AppId', 'text', 'Text'],
  ['name', 'Title', 'text', 'Text'],
  ['industry', 'Industry', 'text', 'Text'],
  ['order', 'SortOrder', 'number', 'Number'],
  ['status', 'Status', 'text', 'Text'],
  ['theme', 'ThemeJson', 'object', 'Note'],
  ['themeVersion', 'ThemeVersion', 'number', 'Number'],
  ['kind', 'Kind', 'text', 'Text'],
  ['starterKey', 'StarterKey', 'text', 'Text'],
];

describe('schema version 11 (Prompt 54, Phase 1)', () => {
  it('the lists are version 11 or later (12 since Prompt 65: a column, no list), and there were seventeen until Prompt 69 (13: the mail outbox, the eighteenth, scripts/test-schema-13.js)', () => {
    assert.equal(VERSION, 14); // (14 since Prompt 72: scripts/test-multi-live.js)
    assert.equal(Object.keys(LISTS).length, 18);
    assert.equal(LISTS.brandtemplates.title, 'PMSBrandTemplates');
  });

  it('PMSBrandTemplates holds exactly the columns of the plan, in order, each described as the schema names it', () => {
    const fields = LISTS.brandtemplates.fields;
    assert.deepEqual(Object.keys(fields), COLUMNS.map(([field]) => field));
    for (const [field, column, kind, type] of COLUMNS) {
      assert.equal(fields[field].column, column, field);
      assert.equal(fields[field].kind, kind, field);
      assert.equal(META.brandtemplates.columns[column].type, type, column);
    }
    assert.deepEqual(Object.keys(META.brandtemplates.columns), COLUMNS.map(([, column]) => column), 'the meta lists the columns in the schema\'s order');
    assert.equal(META.brandtemplates.since, 11, 'the whole list came with version 11');
  });

  it('only AppId is indexed: the templates are read whole, so nothing filters on Industry', () => {
    assert.deepEqual(columnsOf('brandtemplates').filter((column) => column.indexed).map((column) => column.name), ['AppId']);
  });

  it('Status and Kind hold chosen words, and the admin page and Setup are its only readers and writers', () => {
    assert.deepEqual(META.brandtemplates.columns.Status.values, ['Active', 'Hidden']);
    assert.deepEqual(META.brandtemplates.columns.Kind.values, ['Starter', 'Custom']);
    assert.deepEqual(META.brandtemplates.reads, ['admin', 'setup']);
    assert.deepEqual(META.brandtemplates.writes, ['admin', 'setup']);
  });

  it('no new column is named like a property SharePoint gives every list item (Title is the built-in, as a session\'s and an activity\'s title are)', () => {
    const taken = ['displayname', 'id', 'created', 'modified', 'author', 'editor', 'name', 'attachments', 'guid'];
    for (const [, column] of COLUMNS) assert.ok(!taken.includes(column.toLowerCase()), column);
  });

  it('the industries a template is filed under are the one list beside the schema, reused and not copied', async () => {
    assert.equal(INDUSTRIES.length, 6);
    const starters = await import('../migration/src/lib/admin/templates-list.js');
    assert.equal(starters.INDUSTRIES, INDUSTRIES, 'one list, not two');
  });
});

describe('a template\'s own picture has a name of its own (Prompt 54)', () => {
  it('t-<template id without tpl->-bg-<10 hex of the bytes>.<ext>, which is no client\'s picture and no guest\'s', async () => {
    const names = await import('../migration/src/lib/brand/asset-names.js');
    const { GUEST_PICTURE_NAME } = await import('../migration/src/lib/schema/aop-rules.js');
    const bytes = new TextEncoder().encode('a picture');
    const name = names.templatePictureName('tpl-consumer-fresh-green', bytes, 'image/webp');
    assert.equal(name, `t-consumer-fresh-green-bg-${names.sha256Hex(bytes).slice(0, 10)}.webp`);
    assert.ok(names.TEMPLATE_PICTURE_NAME.test(name));
    assert.ok(!GUEST_PICTURE_NAME.test(name));
    assert.equal(names.isOwnUpload(`/x/${name}`, 't-consumer-fresh-green'), false, 'a client whose slug is t-... does not own it');
    assert.equal(names.isOwnUpload(`/x/${name}`, 't'), false);
    assert.equal(names.isTemplatePicture(`https://site/lib/${name}?v=1`, 'tpl-consumer-fresh-green'), true);
    assert.equal(names.isTemplatePicture(`https://site/lib/${name}`, 'tpl-consumer-fresh'), false, 'another template\'s file is not this one\'s');
    assert.equal(names.isTemplatePicture('/x/kroger-background-0123456789.webp', 'tpl-kroger'), false, 'a client\'s picture is never a template\'s');
    assert.throws(() => names.templatePictureName('consumer-fresh-green', bytes, 'image/webp'), TypeError, 'not a template id');
    assert.throws(() => names.templatePictureName('tpl-Bad Id', bytes, 'image/webp'), TypeError);
  });

  it('the local server and the data layer take the same template picture names', async () => {
    const { TEMPLATE_PICTURE_NAME } = await import('../migration/src/lib/brand/asset-names.js');
    const server = await import('../server/api.js');
    assert.equal(String(server.TEMPLATE_PICTURE_NAME), String(TEMPLATE_PICTURE_NAME));
  });
});
