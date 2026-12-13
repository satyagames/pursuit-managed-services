// Prompt 54, Phase 5, and Prompt 57: the starter looks (eighteen generic, twenty-five for the sectors) and their drawn backgrounds. Run: node --test scripts/test-template-starters.js (part of `npm test`).
//
// The looks are the owner's (three for each of Deloitte's six industries), with the shades this work moved so that the page's own checks pass;
// every move is listed in docs/REFACTOR-54.md and pinned here. No client's colours, logo or name is in any of them. A background is drawn in
// code from the look's own tones (no picture file, nothing fetched), the same every time.
// Prompt 57 (the owner's decision: keep the 18, add 25): one look for each sub-sector of an industry, after the 18, which do not move. The count
// this file pins went from 18 to 43 for that reason alone. Each new look's colours are the brief's, four moved as docs/REFACTOR-57.md lists.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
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

/** Prompt 57's table: the sector, the rest of the name, the key, primary, accent, plate. Where a shade was moved, the brief's is in the comment. */
const SECTORS = {
  Consumer: [['Automotive', 'Open Road', 'consumer-automotive', '#1D2B3A', '#E4572E', 'dark'], ['Retail', 'High Street', 'consumer-retail', '#A62639', '#F2B134', 'light'],
    ['Hospitality', 'Evening Lobby', 'consumer-hospitality', '#5A3E36', '#D9A441', 'dark'], ['Transport', 'Route Map', 'consumer-transport', '#0F5E7A', '#F28F3B', 'light'],
    ['Consumer products', 'Shelf Line', 'consumer-products', '#2E6D4E' /* #2F6F4F */, '#F4A45D' /* #F4A259 */, 'light']],
  'Energy, Resources & Industrials': [['Energy', 'Wind and Sun', 'eri-energy', '#0B6E6E', '#E8B923', 'light'], ['Manufacturing', 'Shop Floor', 'eri-manufacturing', '#35495E', '#F28C28', 'light'],
    ['Mining', 'Deep Seam', 'eri-mining', '#3E3A35', '#C98A2B', 'dark'], ['Utilities', 'Grid and Water', 'eri-utilities', '#1B5E8A', '#61B8B7' /* #4FB0AE */, 'light'],
    ['Chemicals', 'Lab Bench', 'eri-chemicals', '#4B2E83', '#5BC0BE', 'dark']],
  'Financial Services': [['Banking', 'Stone Columns', 'fs-banking', '#12355B', '#C9A227', 'light'], ['Insurance', 'Safe Harbour', 'fs-insurance', '#1F4D4A', '#E2A03F', 'light'],
    ['Investment management', 'Rising Line', 'fs-investment-management', '#17202E', '#3FB68B', 'dark'], ['Real estate', 'City Skyline', 'fs-real-estate', '#7A3B2E', '#E0B15C', 'light']],
  'Government & Public Services': [['Defence', 'Radar Watch', 'gps-defence', '#2B3A2F', '#B9A05A', 'dark'], ['Justice', 'Fair Scales', 'gps-justice', '#3B2F4A', '#C7A44C', 'dark'],
    ['Healthcare services', 'Steady Pulse', 'gps-healthcare-services', '#0F6B73', '#EE9FA2' /* #E56B6F */, 'light'], ['Public infrastructure', 'Long Span', 'gps-public-infrastructure', '#2D4F73', '#E9A23B', 'light']],
  'Life Sciences & Health Care': [['Pharmaceuticals', 'Helix', 'lshc-pharmaceuticals', '#5B2A86', '#3DBE9E', 'dark'], ['Medical technology', 'Clear Signal', 'lshc-medical-technology', '#0A4F8F', '#2EC4B6', 'light'],
    ['Healthcare providers', 'Care Ward', 'lshc-healthcare-providers', '#0C6E6D' /* #0E7C7B */, '#F2A75B' /* #F2A65A */, 'light']],
  'Technology, Media & Telecommunications': [['Tech', 'Circuit Board', 'tmt-tech', '#1F2A5A', '#38D5E6', 'dark'], ['Entertainment', 'Spotlight', 'tmt-entertainment', '#4A1F5E', '#F25C54', 'dark'],
    ['Telecom', 'Open Signal', 'tmt-telecom', '#0B4F9C', '#1ED0C0', 'light'], ['Digital media', 'Play Screen', 'tmt-digital-media', '#14213D', '#FCA311', 'dark']],
};
/** The eighteen of Prompt 54, first and unmoved; the twenty-five of Prompt 57 after them. */
const GENERIC = STARTERS.slice(0, 18);
const SECTOR = STARTERS.slice(18);
/** A sector look's kind of drawing: its sector's name, in lower case with hyphens. */
const kindOf = (sector) => sector.toLowerCase().replaceAll(' ', '-');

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
  for (const name of ['fillRect', 'arc', 'moveTo', 'lineTo', 'quadraticCurveTo', 'fill', 'stroke', 'rect', 'translate', 'rotate']) ctx[name] = note(name);
  for (const key of Object.keys(state)) Object.defineProperty(ctx, key, { get: () => state[key], set: (value) => { state[key] = value; } });
  return ctx;
}
const drawn = (starter, width = 1536, height = 2048) => {
  const ctx = recorder();
  paintArt(ctx, width, height, { art: starter.art, tones: tonesOf(draftFromTemplate(starterTemplate(starter, 1))), accent: starter.accent });
  return ctx.calls;
};

describe('the starter looks', () => {
  it('the first eighteen are three for each of the six industries, in the order of the industries, with the names and plates of the brief', () => {
    assert.equal(STARTERS.length, 43, 'eighteen generic looks and twenty-five sector looks (Prompt 57)');
    assert.deepEqual([...new Set(GENERIC.map((starter) => starter.industry))], [...INDUSTRIES]);
    for (const industry of INDUSTRIES) {
      assert.deepEqual(GENERIC.filter((starter) => starter.industry === industry).map(({ name, primary, accent, plate }) => [name, primary, accent, plate]), TABLE[industry], industry);
    }
  });

  it('Prompt 57: then one look for each sub-sector, 5, 5, 4, 4, 3 and 4, named "Sector: title", with the brief\'s colours and plates', () => {
    assert.equal(SECTOR.length, 25);
    assert.deepEqual(INDUSTRIES.map((industry) => SECTOR.filter((starter) => starter.industry === industry).length), [5, 5, 4, 4, 3, 4]);
    assert.deepEqual([...new Set(SECTOR.map((starter) => starter.industry))], [...INDUSTRIES], 'in the order of the industries');
    for (const industry of INDUSTRIES) {
      assert.deepEqual(SECTOR.filter((starter) => starter.industry === industry).map(({ name, key, primary, accent, plate }) => [name, key, primary, accent, plate]),
        SECTORS[industry].map(([sector, title, key, primary, accent, plate]) => [`${sector}: ${title}`, key, primary, accent, plate]), industry);
    }
    for (const starter of SECTOR) assert.ok(starter.name.length <= 60, `${starter.name}: a name the cards can hold`);
  });

  it('each has a key of its own, made of its industry and its name, that Setup tells it by', () => {
    const keys = STARTERS.map((starter) => starter.key);
    assert.equal(new Set(keys).size, 43);
    for (const key of keys) assert.match(key, /^[a-z]+(-[a-z]+)+$/);
    assert.equal(STARTERS[1].key, 'consumer-fresh-green');
    assert.equal(STARTERS[17].key, 'tmt-night-network');
    // (Prompt 57: a sector look's key is its industry and its sector, with no title in it, so the title can change.)
    assert.equal(STARTERS[18].key, 'consumer-automotive');
    assert.equal(STARTERS[42].key, 'tmt-digital-media');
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
      ['Midnight Drive', 'Deep Earth', 'Trust Navy', 'Slate Capital', 'Charcoal Service', 'Deep Science', 'Night Network',
        // (Prompt 57: the eleven sector looks on a dark plate.)
        'Automotive: Open Road', 'Hospitality: Evening Lobby', 'Mining: Deep Seam', 'Chemicals: Lab Bench', 'Investment management: Rising Line', 'Defence: Radar Watch',
        'Justice: Fair Scales', 'Pharmaceuticals: Helix', 'Tech: Circuit Board', 'Entertainment: Spotlight', 'Digital media: Play Screen']);
  });
});

describe('a starter\'s background, drawn in code', () => {
  it('every look names one of the kinds, and the three generic looks of an industry are three different kinds', () => {
    for (const starter of STARTERS) assert.ok(ART_KINDS.includes(starter.art), starter.name);
    for (const industry of INDUSTRIES) assert.equal(new Set(GENERIC.filter((starter) => starter.industry === industry).map((starter) => starter.art)).size, 3, industry);
  });

  it('Prompt 57: each sector look has a kind of its own, named for its sector, after the six generic kinds', () => {
    assert.deepEqual(ART_KINDS.slice(0, 6), ['bands', 'rings', 'lattice', 'dunes', 'arcs', 'dots']);
    assert.deepEqual(SECTOR.map((starter) => starter.art), INDUSTRIES.flatMap((industry) => SECTORS[industry].map(([sector]) => kindOf(sector))));
    assert.deepEqual(ART_KINDS.slice(6), SECTOR.map((starter) => starter.art));
    assert.equal(new Set(ART_KINDS).size, 31);
  });

  it('fills the whole picture with the page\'s own three tones first, then draws shapes over it: never an empty picture', () => {
    for (const starter of STARTERS) {
      const calls = drawn(starter);
      assert.deepEqual(calls[0].slice(0, 5), ['fillRect', 0, 0, 1536, 2048], starter.name);
      assert.match(calls[0][5], /^fill=gradient\(0,0,0,2048\)$/, starter.name);
    }
    for (const starter of STARTERS) assert.ok(drawn(starter).length >= 12, `${starter.name}: ${drawn(starter).length} strokes`);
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
        // (A generic look's marks stay at 16% or less. A sector look's are three times as strong since the owner asked for it: see its own test below.)
        assert.ok(alpha > 0 && alpha <= (SECTOR.includes(starter) ? 0.48 : 0.16), `${starter.name}: ${call}`);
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

// Prompt 57, Phase 2: a sector look's background is a scene of things from its sector (lib/brand/template-scenes.js), over the same three tones.
describe('a sector look\'s scene (Prompt 57)', () => {
  /** The sizes a guest's screen takes, and the size the picture is saved at (the background's own, 3:4). */
  const SIZES = [[390, 844], [820, 1180], [1180, 820], [1920, 1080], [1536, 2048]];
  const shape = (calls) => JSON.stringify(calls.map((call) => call.slice(0, -3)));

  it('draws a real scene at every size: far more than the page\'s tones, with filled shapes, outlines and both inks', () => {
    for (const starter of SECTOR) {
      for (const [width, height] of SIZES) {
        const calls = drawn(starter, width, height);
        assert.ok(calls.filter((call) => call[0] === 'stroke').length >= 12, `${starter.name} at ${width}x${height}: outlines and fine lines`);
        assert.ok(calls.filter((call) => call[0] === 'fill').length >= 3, `${starter.name} at ${width}x${height}: filled shapes`);
        const inks = new Set(calls.slice(1).filter((call) => call[0] === 'stroke' || call[0] === 'fill').map((call) => call.at(-2)));
        assert.deepEqual([...inks].sort(), [`stroke=${starter.accent}`, 'stroke=#FFFFFF'].sort(), `${starter.name}: white and its accent`);
      }
    }
  });

  it('is the same picture every time, and no two sectors draw the same thing', () => {
    const seen = new Map();
    for (const starter of SECTOR) {
      const once = shape(drawn(starter));
      assert.equal(shape(drawn(starter)), once, starter.name);
      assert.equal(seen.get(once), undefined, `${starter.name} and ${seen.get(once)}`);
      seen.set(once, starter.name);
    }
    const source = readFileSync(new URL('../migration/src/lib/brand/template-scenes.js', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /Math\.random|Date\b|performance\b/, 'nothing in a scene depends on chance or the clock');
    assert.doesNotMatch(source, /fetch\(|import\(|new Image|\.src\b|fillText|strokeText|font\b/, 'no picture, no font, no words and nothing fetched');
  });

  // (4% to 16% in Phase 2. The owner, on the contact sheets: "yes stronger on guest page". Three times that, 12% to 48%; the page's dark layer
  // over the picture is what keeps the words readable, and the browser test checks them over each picture's brightest point.)
  it('every mark is between 12% and 48%: strong enough to show under the page\'s dark layer, and never solid', () => {
    for (const starter of SECTOR) {
      for (const call of drawn(starter).slice(1)) {
        const alpha = Number(call.at(-1).slice('alpha='.length));
        assert.ok(alpha >= 0.12 - 1e-9 && alpha <= 0.48 + 1e-9, `${starter.name}: ${call}`);
      }
    }
  });

  it('leaves the middle calm: no filled shape has a corner in the box where the welcome words and the button are', () => {
    const [width, height] = [1536, 2048];
    const inside = ([x, y]) => x > width * 0.25 && x < width * 0.75 && y > height * 0.4 && y < height * 0.56;
    for (const starter of SECTOR) {
      const ctx = recorder();
      let corners = [];
      const found = [];
      const wrap = (name, points) => { const was = ctx[name]; ctx[name] = (...args) => { corners.push(...points(args)); return was(...args); }; };
      wrap('moveTo', ([x, y]) => [[x, y]]);
      wrap('lineTo', ([x, y]) => [[x, y]]);
      wrap('quadraticCurveTo', ([, , x, y]) => [[x, y]]);
      wrap('arc', ([x, y]) => [[x, y]]);
      ctx.beginPath = () => { corners = []; };
      const fill = ctx.fill;
      ctx.fill = (...args) => { if (corners.some(inside)) found.push(corners.find(inside).map(Math.round).join(',')); return fill(...args); };
      const fillRect = ctx.fillRect;
      ctx.fillRect = (x, y, w, h) => { if (ctx.calls.length && [[x, y], [x + w, y + h], [x + w / 2, y + h / 2]].some(inside)) found.push(`rect ${x},${y}`); return fillRect(x, y, w, h); };
      paintArt(ctx, width, height, { art: starter.art, tones: tonesOf(draftFromTemplate(starterTemplate(starter, 1))), accent: starter.accent });
      assert.deepEqual(found, [], `${starter.name}: a filled shape in the middle`);
    }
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

  it('a site with none gets all forty-three: in each industry the three generic looks, then its sector looks, in the order of the briefs', () => {
    const { add, present } = startersToInstall([]);
    assert.equal(present, 0);
    assert.equal(add.length, 43);
    assert.deepEqual(sectionsOf(add).map((section) => section.options.map((option) => option.name)),
      INDUSTRIES.map((industry) => [...TABLE[industry].map(([name]) => name), ...SECTORS[industry].map(([sector, title]) => `${sector}: ${title}`)]));
    assert.deepEqual(add.slice(0, 4).map((record) => record.order), [1, 2, 3, 1]);
    assert.deepEqual(add.filter((record) => record.industry === 'Consumer').map((record) => record.order), [1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('Prompt 57: a site that has the eighteen gets the twenty-five, each after what its industry has; the eighteen are not written again', () => {
    const had = startersToInstall([]).add.slice(0, 18);
    const { add, present } = startersToInstall(had);
    assert.equal(present, 18);
    assert.deepEqual(add.map((record) => record.starterKey), SECTOR.map((starter) => starter.key));
    assert.deepEqual(add.filter((record) => record.industry === 'Life Sciences & Health Care').map((record) => [record.name, record.order]),
      [['Pharmaceuticals: Helix', 4], ['Medical technology: Clear Signal', 5], ['Healthcare providers: Care Ward', 6]]);
    assert.deepEqual(add[0], {
      id: 'tpl-consumer-automotive', name: 'Automotive: Open Road', industry: 'Consumer', status: 'Active', order: 4, kind: 'Starter', starterKey: 'consumer-automotive', themeVersion: 1,
      theme: { primary: '#1D2B3A', accent: '#E4572E', plate: 'dark', assets: { background: null }, art: 'automotive' },
    });
  });

  it('installing again adds none; a starter that was edited, renamed, moved or hidden is told by its key and never written over', () => {
    const { add } = startersToInstall([]);
    assert.deepEqual(startersToInstall(add), { add: [], present: 43 });
    const edited = add.map((record, at) => (at === 0 ? { ...record, name: 'Our retail', status: 'Hidden', industry: 'Financial Services', theme: { primary: '#000000' } } : record));
    assert.deepEqual(startersToInstall(edited), { add: [], present: 43 });
  });

  it('a starter that was deleted is installed again, after the options its industry already has; a Custom copy of one does not count as it', () => {
    const { add } = startersToInstall([]);
    const custom = { id: 'tpl-x', name: 'Mine', industry: 'Consumer', status: 'Active', order: 7, kind: 'Custom', starterKey: '' };
    const copy = { ...add[1], id: 'tpl-y', kind: 'Custom', starterKey: '' };
    const again = startersToInstall([...add.filter((record) => record.starterKey !== 'consumer-fresh-green'), custom, copy]);
    assert.equal(again.present, 42);
    // (Consumer's last place is 8 since Prompt 57: three generic looks and five sector looks.)
    assert.deepEqual(again.add.map((record) => [record.id, record.order]), [['tpl-consumer-fresh-green', 9]]);
  });
});
