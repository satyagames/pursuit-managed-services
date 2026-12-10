// Prompt 54, Phase 5: the eighteen starter looks and their drawn backgrounds. Run: node --test scripts/test-template-starters.js (part of `npm test`).
//
// The looks are the owner's (three for each of Deloitte's six industries), with the shades this work moved so that the page's own checks pass;
// every move is listed in docs/REFACTOR-54.md and pinned here. No client's colours, logo or name is in any of them. A background is drawn in
// code from the look's own tones (no picture file, nothing fetched), the same every time.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ART_KINDS, STARTERS, paintArt, starterTemplate, startersToInstall } from '../migration/src/lib/brand/template-starters.js';
import { brandReport, draftFromTemplate, tonesOf } from '../migration/src/lib/brand/brand-studio.js';
import { sectionsOf } from '../migration/src/lib/admin/templates-list.js';
import { INDUSTRIES } from '../migration/src/lib/schema/industries.js';

/** The brief's table: name, primary, accent, plate. Where a shade was moved, the brief's is in the comment. */
const TABLE = {
  Consumer: [['Bold Retail', '#B4232C', '#F2A900', 'light'], ['Fresh Green', '#1B6F47' /* #1E7B4F */, '#F5C242', 'light'], ['Midnight Drive', '#1F2A44', '#E85D2F', 'dark']],
  'Energy, Resources & Industrials': [['Industrial Steel', '#2F4B63', '#F59E0B', 'light'], ['Clean Energy', '#0B6D7C' /* #0C7C8C */, '#92C755' /* #8BC34A */, 'light'], ['Deep Earth', '#3B3A36', '#D98E04', 'dark']],
  'Financial Services': [['Trust Navy', '#0B3A6F', '#2E9E8F', 'light'], ['Ledger Green', '#14634A', '#CBA427' /* #C9A227 */, 'light'], ['Slate Capital', '#1E2430', '#4FA3E0', 'dark']],
  'Government & Public Services': [['Civic Blue', '#1F4E8C', '#D6A31B', 'light'], ['Public Teal', '#136D71' /* #136F73 */, '#EBA97D' /* #E07B39 */, 'light'], ['Charcoal Service', '#2B323B', '#6BA3D6', 'dark']],
  'Life Sciences & Health Care': [['Care Blue', '#0A67A3' /* #0A6AA8 */, '#31CCB9' /* #2BB3A3 */, 'light'], ['Clinical Green', '#176E50' /* #1B7F5C */, '#85C652' /* #7AC143 */, 'light'], ['Deep Science', '#2A2F6B', '#9B7BE0', 'dark']],
  'Technology, Media & Telecommunications': [['Signal Violet', '#5B3FD0', '#1ABDD2' /* #19B5C9 */, 'light'], ['Electric Blue', '#1457E0', '#F69BC6' /* #F0529C */, 'light'], ['Night Network', '#12182B', '#2ED3B7', 'dark']],
};

/** A canvas context that only writes down what it is asked to draw. */
function recorder() {
  const calls = [];
  const state = { fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1 };
  const note = (name) => (...args) => { calls.push([name, ...args.map((arg) => (typeof arg === 'number' ? Math.round(arg * 100) / 100 : String(arg))), `fill=${state.fillStyle?.id ?? state.fillStyle}`, `stroke=${state.strokeStyle}`, `alpha=${state.globalAlpha}`]); };
  const ctx = {
    calls,
    createLinearGradient: (...at) => { const stops = []; return { id: `gradient(${at.join(',')})`, stops, addColorStop: (offset, colour) => stops.push([offset, colour]) }; },
    save() {}, restore() {}, beginPath() {}, closePath() {},
  };
  for (const name of ['fillRect', 'arc', 'moveTo', 'lineTo', 'fill', 'stroke', 'rect', 'translate', 'rotate']) ctx[name] = note(name);
  for (const key of Object.keys(state)) Object.defineProperty(ctx, key, { get: () => state[key], set: (value) => { state[key] = value; } });
  return ctx;
}
const drawn = (starter, width = 1536, height = 2048) => {
  const ctx = recorder();
  paintArt(ctx, width, height, { art: starter.art, tones: tonesOf(draftFromTemplate(starterTemplate(starter, 1))), accent: starter.accent });
  return ctx.calls;
};

describe('the eighteen starter looks', () => {
  it('are three for each of the six industries, in the order of the industries, with the names and plates of the brief', () => {
    assert.equal(STARTERS.length, 18);
    assert.deepEqual([...new Set(STARTERS.map((starter) => starter.industry))], [...INDUSTRIES]);
    for (const industry of INDUSTRIES) {
      assert.deepEqual(STARTERS.filter((starter) => starter.industry === industry).map(({ name, primary, accent, plate }) => [name, primary, accent, plate]), TABLE[industry], industry);
    }
  });

  it('each has a key of its own, made of its industry and its name, that Setup tells it by', () => {
    const keys = STARTERS.map((starter) => starter.key);
    assert.equal(new Set(keys).size, 18);
    for (const key of keys) assert.match(key, /^[a-z]+(-[a-z]+)+$/);
    assert.equal(STARTERS[1].key, 'consumer-fresh-green');
    assert.equal(STARTERS[17].key, 'tmt-night-network');
  });

  it('each passes the page\'s checks as it stands: every pairing of words, no primary moved for readability, and an accent that shows as the thin rule', () => {
    for (const starter of STARTERS) {
      const report = brandReport(draftFromTemplate(starterTemplate(starter, 1)));
      assert.equal(report.adjusted, null, `${starter.name}: the primary is stored as the page draws it`);
      // On a white plate no accent that shows on these pages reaches 3:1 as well, so there the ring is not drawn: the page's own fallback, in words.
      const failing = report.rows.filter((row) => !row.pass).map((row) => row.id);
      assert.deepEqual(failing, failing.length && starter.plate === 'light' ? ['accent-ring'] : [], starter.name);
      assert.ok(report.rows.find((row) => row.id === 'accent-rule').pass, `${starter.name}: the accent shows`);
    }
    assert.deepEqual(STARTERS.filter((starter) => brandReport(draftFromTemplate(starterTemplate(starter, 1))).rows.every((row) => row.pass)).map((starter) => starter.name),
      ['Midnight Drive', 'Deep Earth', 'Trust Navy', 'Slate Capital', 'Charcoal Service', 'Deep Science', 'Night Network']);
  });
});

describe('a starter\'s background, drawn in code', () => {
  it('every look names one of the kinds, and the three of an industry are three different kinds', () => {
    for (const starter of STARTERS) assert.ok(ART_KINDS.includes(starter.art), starter.name);
    for (const industry of INDUSTRIES) assert.equal(new Set(STARTERS.filter((starter) => starter.industry === industry).map((starter) => starter.art)).size, 3, industry);
  });

  it('fills the whole picture with the page\'s own three tones first, then draws shapes over it: never an empty picture', () => {
    for (const starter of STARTERS) {
      const calls = drawn(starter);
      assert.deepEqual(calls[0].slice(0, 5), ['fillRect', 0, 0, 1536, 2048], starter.name);
      assert.match(calls[0][5], /^fill=gradient\(0,0,0,2048\)$/, starter.name);
      assert.ok(calls.length >= 12, `${starter.name}: ${calls.length} strokes`);
    }
  });

  it('is the same every time, differs from one kind to another, and fits a picture of any size', () => {
    const [first, second] = [STARTERS[0], STARTERS[1]];
    assert.deepEqual(drawn(first), drawn(first));
    assert.notDeepEqual(drawn(first).map((call) => call[0]), drawn(second).map((call) => call[0]));
    for (const starter of STARTERS) {
      for (const call of drawn(starter, 320, 180)) for (const value of call) if (typeof value === 'number') assert.ok(Number.isFinite(value) && Math.abs(value) <= 4000, `${starter.name}: ${call}`);
    }
  });

  it('draws only in white and the look\'s accent, faintly, so the words over it stay as readable as on the plain page', () => {
    for (const starter of STARTERS) {
      for (const call of drawn(starter).slice(1)) {
        const alpha = Number(call.at(-1).slice('alpha='.length));
        assert.ok(alpha > 0 && alpha <= 0.16, `${starter.name}: ${call}`);
        for (const ink of [call.at(-3).slice(5), call.at(-2).slice(7)]) assert.ok(['', '#FFFFFF', starter.accent].includes(ink) || ink.startsWith('gradient'), `${starter.name}: ${ink}`);
      }
    }
  });

  it('an unknown kind draws the plain page and nothing else', () => {
    const ctx = recorder();
    paintArt(ctx, 100, 100, { art: 'nothing-such', tones: ['#000000', '#111111', '#222222'], accent: null });
    assert.equal(ctx.calls.length, 1);
  });
});

describe('a starter as a template, and what Setup installs', () => {
  it('is an Active Starter option with its key, its look and the key of its drawing; no picture, logo, welcome picture or words', () => {
    assert.deepEqual(starterTemplate(STARTERS[1], 2), {
      id: 'tpl-consumer-fresh-green', name: 'Fresh Green', industry: 'Consumer', status: 'Active', order: 2, kind: 'Starter', starterKey: 'consumer-fresh-green', themeVersion: 1,
      theme: { primary: '#1B6F47', accent: '#F5C242', assets: { background: null }, art: STARTERS[1].art },
    });
    assert.equal(starterTemplate(STARTERS[2], 3).theme.plate, 'dark');
    assert.equal(draftFromTemplate(starterTemplate(STARTERS[1], 2)).art, STARTERS[1].art);
  });

  it('a site with none gets all eighteen, in the order of the brief within each industry', () => {
    const { add, present } = startersToInstall([]);
    assert.equal(present, 0);
    assert.equal(add.length, 18);
    assert.deepEqual(sectionsOf(add).map((section) => section.options.map((option) => option.name)), INDUSTRIES.map((industry) => TABLE[industry].map(([name]) => name)));
    assert.deepEqual(add.slice(0, 4).map((record) => record.order), [1, 2, 3, 1]);
  });

  it('installing again adds none; a starter that was edited, renamed, moved or hidden is told by its key and never written over', () => {
    const { add } = startersToInstall([]);
    assert.deepEqual(startersToInstall(add), { add: [], present: 18 });
    const edited = add.map((record, at) => (at === 0 ? { ...record, name: 'Our retail', status: 'Hidden', industry: 'Financial Services', theme: { primary: '#000000' } } : record));
    assert.deepEqual(startersToInstall(edited), { add: [], present: 18 });
  });

  it('a starter that was deleted is installed again, after the options its industry already has; a Custom copy of one does not count as it', () => {
    const { add } = startersToInstall([]);
    const custom = { id: 'tpl-x', name: 'Mine', industry: 'Consumer', status: 'Active', order: 7, kind: 'Custom', starterKey: '' };
    const copy = { ...add[1], id: 'tpl-y', kind: 'Custom', starterKey: '' };
    const again = startersToInstall([...add.filter((record) => record.starterKey !== 'consumer-fresh-green'), custom, copy]);
    assert.equal(again.present, 17);
    assert.deepEqual(again.add.map((record) => [record.id, record.order]), [['tpl-consumer-fresh-green', 8]]);
  });
});
