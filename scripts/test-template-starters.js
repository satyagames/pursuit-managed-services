// Prompt 54, Phase 5, and Prompt 57: the starter looks (eighteen generic, twenty-five for the sectors) and their drawn backgrounds. Run: node --test scripts/test-template-starters.js (part of `npm test`).
//
// The looks are the owner's (three for each of Deloitte's six industries), with the shades this work moved so that the page's own checks pass;
// every move is listed in docs/REFACTOR-54.md and pinned here. No client's colours, logo or name is in any of them. A background is drawn in
// code from the look's own tones (no picture file, nothing fetched), the same every time.
// Prompt 57 (the owner's decision: keep the 18, add 25): one look for each sub-sector of an industry, after the 18. The count this file pins went
// from 18 to 43 for that reason alone.
// Prompt 62 (the owner: "make the 43 templates compliant with the Deloitte brand guidelines", overriding Prompt 57's "the 18 do not move"): every
// look's colours, every sector look's name and every drawing moved; keys, kinds, plates and the order did not. docs/REFACTOR-62.md lists each
// pin that moved (old, new, why). Colours come from the closed palette only (scripts/test-deloitte-brand-rules.js checks the rules).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { ART_KINDS, STARTERS, paintArt, starterTemplate, startersToInstall } from '../migration/src/lib/brand/template-starters.js';
import { compositionOf } from '../migration/src/lib/brand/template-scenes.js';
import { brandReport, draftFromTemplate, tonesOf } from '../migration/src/lib/brand/brand-studio.js';
import { sectionsOf } from '../migration/src/lib/admin/templates-list.js';
import { INDUSTRIES } from '../migration/src/lib/schema/industries.js';

/** Prompt 62's table of the eighteen: name, primary, accent, plate (the plates are the brief's; the colours the closed palette's). */
const TABLE = {
  Consumer: [['Bold Retail', '#282728', '#86EB22', 'light'], ['Fresh Green', '#046A38', '#86EB22', 'light'], ['Midnight Drive', '#000000', '#86BC25', 'dark']],
  'Energy, Resources & Industrials': [['Industrial Steel', '#282728', '#00A3E0', 'light'], ['Clean Energy', '#046A38', '#A0DCFF', 'light'], ['Deep Earth', '#282728', '#86BC25', 'dark']],
  'Financial Services': [['Trust Navy', '#005587', '#A0DCFF', 'light'], ['Ledger Green', '#046A38', '#E6E6E6', 'light'], ['Slate Capital', '#282728', '#A0DCFF', 'dark']],
  'Government & Public Services': [['Civic Blue', '#005587', '#86BC25', 'light'], ['Public Teal', '#005587', '#A0DCFF', 'light'], ['Charcoal Service', '#282728', '#A0DCFF', 'dark']],
  'Life Sciences & Health Care': [['Care Blue', '#005587', '#A0DCFF', 'light'], ['Clinical Green', '#046A38', '#A0DCFF', 'light'], ['Deep Science', '#000000', '#00A3E0', 'dark']],
  'Technology, Media & Telecom': [['Signal Violet', '#000000', '#86EB22', 'light'], ['Electric Blue', '#005587', '#86EB22', 'light'], ['Night Network', '#000000', '#00A3E0', 'dark']],
};

/** Prompt 62's table of the twenty-five: the official sector (language guide p. 16), the title, the key and kind (Prompt 57's), primary, accent, plate. */
const SECTORS = {
  Consumer: [['Automotive', 'Open road', 'consumer-automotive', 'automotive', '#000000', '#86EB22', 'dark'], ['Retail, Wholesale & Distribution', 'High street', 'consumer-retail', 'retail', '#282728', '#86BC25', 'light'],
    ['Transportation, Hospitality & Services', 'Evening lobby', 'consumer-hospitality', 'hospitality', '#000000', '#A0DCFF', 'dark'], ['Transportation, Hospitality & Services', 'Route map', 'consumer-transport', 'transport', '#005587', '#86EB22', 'light'],
    ['Consumer Products', 'Shelf line', 'consumer-products', 'consumer-products', '#046A38', '#A0DCFF', 'light']],
  'Energy, Resources & Industrials': [['Power, Utilities & Renewables', 'Wind and sun', 'eri-energy', 'energy', '#046A38', '#86EB22', 'light'], ['Industrial Products & Construction', 'Shop floor', 'eri-manufacturing', 'manufacturing', '#282728', '#86BC25', 'light'],
    ['Mining & Metals', 'Deep seam', 'eri-mining', 'mining', '#000000', '#86BC25', 'dark'], ['Power, Utilities & Renewables', 'Grid and water', 'eri-utilities', 'utilities', '#005587', '#A0DCFF', 'light'],
    ['Energy & Chemicals', 'Lab bench', 'eri-chemicals', 'chemicals', '#282728', '#00A3E0', 'dark']],
  'Financial Services': [['Banking & Capital Markets', 'Stone columns', 'fs-banking', 'banking', '#005587', '#E6E6E6', 'light'], ['Insurance', 'Safe harbour', 'fs-insurance', 'insurance', '#005587', '#86BC25', 'light'],
    ['Investment Management', 'Rising line', 'fs-investment-management', 'investment-management', '#000000', '#86EB22', 'dark'], ['Real Estate', 'City skyline', 'fs-real-estate', 'real-estate', '#000000', '#A0DCFF', 'light']],
  'Government & Public Services': [['Defense, Security & Justice', 'Radar watch', 'gps-defence', 'defence', '#000000', '#86BC25', 'dark'], ['Defense, Security & Justice', 'Fair scales', 'gps-justice', 'justice', '#282728', '#E6E6E6', 'dark'],
    ['Health & Human Services', 'Steady pulse', 'gps-healthcare-services', 'healthcare-services', '#046A38', '#A0DCFF', 'light'], ['Infrastructure, Transport & Regional Government', 'Long span', 'gps-public-infrastructure', 'public-infrastructure', '#005587', '#E6E6E6', 'light']],
  'Life Sciences & Health Care': [['Life Sciences', 'Helix', 'lshc-pharmaceuticals', 'pharmaceuticals', '#282728', '#00A3E0', 'dark'], ['Life Sciences', 'Clear signal', 'lshc-medical-technology', 'medical-technology', '#005587', '#86BC25', 'light'],
    ['Health Care', 'Care ward', 'lshc-healthcare-providers', 'healthcare-providers', '#046A38', '#E6E6E6', 'light']],
  'Technology, Media & Telecom': [['Technology', 'Circuit board', 'tmt-tech', 'tech', '#000000', '#86EB22', 'dark'], ['Telecom, Media & Entertainment', 'Spotlight', 'tmt-entertainment', 'entertainment', '#282728', '#86EB22', 'dark'],
    ['Telecom, Media & Entertainment', 'Open signal', 'tmt-telecom', 'telecom', '#000000', '#A0DCFF', 'light'], ['Telecom, Media & Entertainment', 'Play screen', 'tmt-digital-media', 'digital-media', '#282728', '#00A3E0', 'dark']],
};
/** The eighteen of Prompt 54, first and unmoved; the twenty-five of Prompt 57 after them. */
const GENERIC = STARTERS.slice(0, 18);
const SECTOR = STARTERS.slice(18);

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
  ctx.createRadialGradient = (...at) => { const stops = []; return { id: `radial(${at.map(Math.round).join(',')})`, stops, addColorStop: (offset, colour) => stops.push([offset, colour]) }; };
  for (const name of ['fillRect', 'arc', 'moveTo', 'lineTo', 'quadraticCurveTo', 'fill', 'stroke', 'translate', 'rotate']) ctx[name] = note(name);
  ctx.rect = () => {}; // (Prompt 62: the grain's specks, thousands of them, are not written down one by one; the fill that paints them is.)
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

  it('Prompt 57: then one look for each sub-sector, 5, 5, 4, 4, 3 and 4; Prompt 62: named "Official sector: title", with the palette\'s colours', () => {
    assert.equal(SECTOR.length, 25);
    assert.deepEqual(INDUSTRIES.map((industry) => SECTOR.filter((starter) => starter.industry === industry).length), [5, 5, 4, 4, 3, 4]);
    assert.deepEqual([...new Set(SECTOR.map((starter) => starter.industry))], [...INDUSTRIES], 'in the order of the industries');
    for (const industry of INDUSTRIES) {
      assert.deepEqual(SECTOR.filter((starter) => starter.industry === industry).map(({ name, key, primary, accent, plate }) => [name, key, primary, accent, plate]),
        SECTORS[industry].map(([sector, title, key, , primary, accent, plate]) => [`${sector}: ${title}`, key, primary, accent, plate]), industry);
    }
    // (60: the Title column's limit. The longest, "Infrastructure, Transport & Regional Government: Long span", is 58.)
    for (const starter of SECTOR) assert.ok(starter.name.length <= 60, `${starter.name}: a name the cards can hold`);
    assert.equal(Math.max(...SECTOR.map((starter) => starter.name.length)), 58);
    // (Language guide p. 16: the six industries' 21 sectors, by their exact names; Central Government has no look.)
    const OFFICIAL = ['Telecom, Media & Entertainment', 'Technology', 'Consumer Products', 'Retail, Wholesale & Distribution', 'Automotive', 'Transportation, Hospitality & Services',
      'Industrial Products & Construction', 'Mining & Metals', 'Energy & Chemicals', 'Power, Utilities & Renewables', 'Banking & Capital Markets', 'Insurance', 'Investment Management',
      'Real Estate', 'Health Care', 'Life Sciences', 'Central Government', 'Defense, Security & Justice', 'Health & Human Services', 'Infrastructure, Transport & Regional Government'];
    for (const starter of SECTOR) assert.ok(OFFICIAL.includes(starter.name.split(': ')[0]), starter.name);
    assert.deepEqual(OFFICIAL.filter((name) => !SECTOR.some((starter) => starter.name.startsWith(`${name}: `))), ['Central Government']);
    for (const starter of SECTOR) assert.match(starter.name.split(': ')[1], /^[A-Z][a-z]+( [a-z]+)*$/, `${starter.name}: the title in sentence case`);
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
      // (Prompt 62: every look on the dark plate, whose accents all show on it, and no look on the light plate: no palette accent shows on white
      // at 3:1 and on these dark pages too. Trust Navy left this list: its accent is a light blue now.)
      STARTERS.filter((starter) => starter.plate === 'dark').map((starter) => starter.name));
    assert.equal(STARTERS.filter((starter) => starter.plate === 'dark').length, 17, 'six generic looks and eleven sector looks, as the briefs set the plates');
  });
});

describe('a starter\'s background, drawn in code', () => {
  it('every look names one of the kinds, and the three generic looks of an industry are three different kinds', () => {
    for (const starter of STARTERS) assert.ok(ART_KINDS.includes(starter.art), starter.name);
    for (const industry of INDUSTRIES) assert.equal(new Set(GENERIC.filter((starter) => starter.industry === industry).map((starter) => starter.art)).size, 3, industry);
  });

  it('Prompt 57: each sector look has a kind of its own, named for its sector, after the six generic kinds', () => {
    assert.deepEqual(ART_KINDS.slice(0, 6), ['bands', 'rings', 'lattice', 'dunes', 'arcs', 'dots']);
    assert.deepEqual(SECTOR.map((starter) => starter.art), INDUSTRIES.flatMap((industry) => SECTORS[industry].map((row) => row[3])));
    // (Prompt 62: then the general looks' kinds, a generic kind and the industry, so each draws its industry's glyph; then the sector looks'.)
    assert.deepEqual(ART_KINDS.slice(6, 24), GENERIC.map((starter) => starter.art));
    for (const starter of GENERIC) assert.match(starter.art, /^(bands|rings|lattice|dunes|arcs|dots)-(consumer|eri|fs|gps|lshc|tmt)$/, starter.name);
    assert.deepEqual(ART_KINDS.slice(24), SECTOR.map((starter) => starter.art));
    assert.equal(new Set(ART_KINDS).size, 49);
  });

  it('fills the whole picture with the page\'s own three tones first, then the official gradient\'s glow and grain, then the drawing', () => {
    for (const starter of STARTERS) {
      const calls = drawn(starter);
      assert.deepEqual(calls[0].slice(0, 5), ['fillRect', 0, 0, 1536, 2048], starter.name);
      assert.match(calls[0][5], /^fill=gradient\(0,0,0,2048\)$/, starter.name);
      // (Prompt 62: the glow, a radial gradient over the whole picture, then the grain: light specks and dark ones, two fills.)
      assert.deepEqual(calls[1].slice(0, 5), ['fillRect', 0, 0, 1536, 2048], starter.name);
      assert.match(calls[1][5], /^fill=radial\(/, starter.name);
      assert.deepEqual(calls.slice(2, 4).map((call) => [call[0], call.at(-3), call.at(-1)]), [['fill', 'fill=#FFFFFF', 'alpha=0.07'], ['fill', 'fill=#000000', 'alpha=0.1']], starter.name);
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

  // (Prompt 62: Deloitte Green, white, the look's accent and the official gradients, where until then only white and the accent, faintly. The page's
  // dark layer over a background is what keeps the words readable: lib/brand/scrim.js works it out over a pure white picture.)
  it('draws only in Deloitte Green, white, the accent and the official gradient, over grain in black and white', () => {
    for (const starter of STARTERS) {
      for (const call of drawn(starter).slice(2)) {
        const alpha = Number(call.at(-1).slice('alpha='.length));
        assert.ok(alpha > 0 && alpha <= 1, `${starter.name}: ${call}`);
        for (const ink of [call.at(-3).slice(5), call.at(-2).slice(7)]) assert.ok(['', '#FFFFFF', '#000000', '#86BC25', starter.accent].includes(ink) || ink.startsWith('gradient'), `${starter.name}: ${ink}`);
      }
    }
  });

  // (Prompt 62, the owner: "add more industry-relevant vector elements to the backgrounds".)
  it('every look carries a glyph of its industry (a general look) or its sector (a sector look), upper left, clear of the words, in one ink', () => {
    const glyphs = (starter, width = 1536, height = 2048) => compositionOf(starter.art, width, height).elements.filter((each) => each.glyph);
    const shapeOf = (starter) => JSON.stringify(glyphs(starter).map(({ type, points, x, y, r }) => [type, points?.length, Math.round(x ?? 0), Math.round(y ?? 0), Math.round(r ?? 0)]));
    for (const starter of STARTERS) {
      for (const [width, height] of [[1536, 2048], [640, 360], [780, 200]]) {
        const marks = glyphs(starter, width, height);
        assert.ok(marks.length >= 2, `${starter.name} at ${width}x${height}`);
        assert.equal(new Set(marks.flatMap((each) => [each.fill, each.stroke]).filter(Boolean)).size, 1, `${starter.name}: one ink`);
        for (const each of marks) for (let at = 0; at < (each.points?.length ?? 0); at += 2) assert.ok(each.points[at] < width * 0.3 && each.points[at + 1] < height * 0.5, `${starter.name}: ${each.points[at]},${each.points[at + 1]}`);
      }
    }
    // The three general looks of an industry share its glyph; the industries' six differ, and so do the sectors'.
    for (const industry of INDUSTRIES) assert.equal(new Set(GENERIC.filter((starter) => starter.industry === industry).map(shapeOf)).size, 1, industry);
    assert.equal(new Set(INDUSTRIES.map((industry) => shapeOf(GENERIC.find((starter) => starter.industry === industry)))).size, 6);
    assert.equal(new Set(SECTOR.map(shapeOf)).size, 25);
    assert.equal(compositionOf('bands', 1536, 2048).elements.filter((each) => each.glyph).length, 0, 'a kind without its industry, as an older copy names it, has none');
  });

  it('an unknown kind draws the plain page and nothing else', () => {
    const ctx = recorder();
    paintArt(ctx, 100, 100, { art: 'nothing-such', tones: ['#000000', '#111111', '#222222'], accent: null });
    assert.equal(ctx.calls.length, 1);
  });
});

// Prompt 57, Phase 2: a sector look's background is a scene of things from its sector (lib/brand/template-scenes.js), over the same three tones.
// Prompt 62: the scene is one expression of the Deloitte circle system, with its sector's cue in the same inks.
describe('a sector look\'s scene (Prompt 57)', () => {
  /** The sizes a guest's screen takes, and the size the picture is saved at (the background's own, 3:4). */
  const SIZES = [[390, 844], [820, 1180], [1180, 820], [1920, 1080], [1536, 2048]];
  const shape = (calls) => JSON.stringify(calls.map((call) => call.slice(0, -3)));

  it('draws a real scene at every size: far more than the page\'s tones, with outlines, a filled or gradient full circle, and Deloitte Green', () => {
    for (const starter of SECTOR) {
      for (const [width, height] of SIZES) {
        const calls = drawn(starter, width, height);
        assert.ok(calls.filter((call) => call[0] === 'stroke').length >= 2, `${starter.name} at ${width}x${height}: outlines and fine lines`);
        assert.ok(calls.filter((call) => call[0] === 'fill').length >= 3, `${starter.name} at ${width}x${height}: filled shapes`);
        const inks = new Set(calls.slice(4).filter((call) => call[0] === 'stroke' || call[0] === 'fill').flatMap((call) => [call.at(-3), call.at(-2)]));
        assert.ok(inks.has('fill=#86BC25') || inks.has('stroke=#86BC25'), `${starter.name}: Deloitte Green`);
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

  // (4% to 16% in Phase 2; 12% to 48% after the owner's "yes stronger on guest page". Prompt 62: the Deloitte Green circle at full strength,
  // since green "should never be low contrast or dull" (visual guide p. 42), and the rest from 12%; the page's dark layer over the picture is what
  // keeps the words readable, and the browser test checks them over each picture's brightest point.)
  it('every mark is at least 12%, and the Deloitte Green circle is at full strength', () => {
    for (const starter of SECTOR) {
      const calls = drawn(starter).slice(4);
      for (const call of calls) assert.ok(Number(call.at(-1).slice('alpha='.length)) >= 0.12 - 1e-9, `${starter.name}: ${call}`);
      const green = calls.filter((call) => (call[0] === 'stroke' && call.at(-2) === 'stroke=#86BC25') || (call[0] === 'fill' && call.at(-3) === 'fill=#86BC25'));
      // (A look whose accent is Deloitte Green draws its accent marks lighter; the full circle is the one at full strength.)
      assert.ok(green.some((call) => call.at(-1) === 'alpha=1') && (starter.accent === '#86BC25' || green.every((call) => call.at(-1) === 'alpha=1')), starter.name);
    }
  });

  it('leaves the middle calm: no filled shape has a corner in the box where the welcome words and the button are', () => {
    const [width, height] = [1536, 2048];
    const inside = ([x, y]) => x > width * 0.25 && x < width * 0.75 && y > height * 0.4 && y < height * 0.56;
    for (const starter of STARTERS) {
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
      // (The page's tones and the gradient's glow cover the whole picture: they are the ground, not a shape.)
      ctx.fillRect = (x, y, w, h) => { if (!(x === 0 && y === 0 && w === width && h === height) && [[x, y], [x + w, y + h], [x + w / 2, y + h / 2]].some(inside)) found.push(`rect ${x},${y}`); return fillRect(x, y, w, h); };
      paintArt(ctx, width, height, { art: starter.art, tones: tonesOf(draftFromTemplate(starterTemplate(starter, 1))), accent: starter.accent });
      assert.deepEqual(found, [], `${starter.name}: a filled shape in the middle`);
    }
  });
});

describe('a starter as a template, and what Setup installs', () => {
  it('is an Active Starter option with its key, its look and the key of its drawing; no picture, logo, welcome picture or words', () => {
    assert.deepEqual(starterTemplate(STARTERS[1], 2), {
      id: 'tpl-consumer-fresh-green', name: 'Fresh Green', industry: 'Consumer', status: 'Active', order: 2, kind: 'Starter', starterKey: 'consumer-fresh-green', themeVersion: 1,
      theme: { primary: '#046A38', accent: '#86EB22', assets: { background: null }, art: 'dunes-consumer' },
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
      [['Life Sciences: Helix', 4], ['Life Sciences: Clear signal', 5], ['Health Care: Care ward', 6]]);
    assert.deepEqual(add[0], {
      id: 'tpl-consumer-automotive', name: 'Automotive: Open road', industry: 'Consumer', status: 'Active', order: 4, kind: 'Starter', starterKey: 'consumer-automotive', themeVersion: 1,
      theme: { primary: '#000000', accent: '#86EB22', plate: 'dark', assets: { background: null }, art: 'automotive' },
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
