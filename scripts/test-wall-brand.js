// Prompt 78, Phase 2: the wall's brand. The client's colours become the wall's custom properties (one place: wallTokens), and each text pair on the
// wall passes 4.5:1 (WCAG AA), or the nearest tint that does is used and said. Run: node --test scripts/test-wall-brand.js (also part of npm test).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { wallTokens, WALL_TOKEN_NAMES } from '../migration/src/lib/brand/wall-brand.js';
import { contrastRatio } from '../migration/src/lib/brand/theme.js';

const HEX = /^#[0-9A-F]{6}$/;
const DEEP_GREEN = { primary: '#0B2B26', secondary: '#86BC25' };

describe('the wall\'s brand becomes its custom properties (Phase 2)', () => {
  it('gives every wall token a six-digit colour, under the names the wall\'s stylesheet reads', () => {
    const { tokens } = wallTokens(DEEP_GREEN, 'dark');
    assert.deepEqual(Object.keys(tokens).sort(), [...WALL_TOKEN_NAMES].sort());
    for (const name of WALL_TOKEN_NAMES) assert.match(tokens[name], HEX, name);
    assert.deepEqual([...WALL_TOKEN_NAMES], ['--wall-ground', '--wall-band', '--wall-ink', '--wall-figure', '--wall-line']);
  });

  it('a dark brand is the wall\'s ground and its accent is the figures and the outlines, with nothing adjusted', () => {
    const { tokens, adjustments } = wallTokens(DEEP_GREEN, 'dark');
    assert.equal(tokens['--wall-ground'], '#0B2B26');
    assert.equal(tokens['--wall-figure'], '#86BC25');
    assert.equal(tokens['--wall-line'], '#86BC25');
    assert.equal(tokens['--wall-ink'], '#FFFFFF');
    assert.deepEqual(adjustments, []);
  });

  it('the same brand, with the look Light, is a pale ground with the brand\'s accent darkened until it reads', () => {
    const { tokens } = wallTokens({ primary: '#0B2B26', secondary: '#86BC25' }, 'light');
    assert.ok(contrastRatio(tokens['--wall-ink'], tokens['--wall-ground']) >= 4.5, 'ink on the ground');
    assert.ok(contrastRatio(tokens['--wall-figure'], tokens['--wall-ground']) >= 4.5, 'figures on the ground');
    assert.ok(contrastRatio(tokens['--wall-ground'], '#FFFFFF') > 1.1 && contrastRatio(tokens['--wall-ground'], '#000000') > 10, 'a light ground');
  });
});

describe('the contrast guard (WCAG AA, 4.5:1 for words and numbers on the wall)', () => {
  it('a pale brand falls back to the nearest ground that carries white words, and says so', () => {
    const { tokens, adjustments } = wallTokens({ primary: '#F5F1E6', secondary: '#86BC25' }, 'dark');
    assert.ok(contrastRatio('#FFFFFF', tokens['--wall-ground']) >= 4.5, `white on ${tokens['--wall-ground']}`);
    const ground = adjustments.find((each) => each.token === '--wall-ground');
    assert.ok(ground, 'the ground was adjusted');
    assert.equal(ground.from, '#F5F1E6');
    assert.notEqual(ground.to, ground.from);
    assert.match(ground.reason, /4\.5/, 'the reason names the rule');
  });

  it('a dark accent that is too low on a dark ground is lightened, and the change is said', () => {
    const { tokens, adjustments } = wallTokens({ primary: '#0B2B26', secondary: '#1E3A3A' }, 'dark');
    assert.ok(contrastRatio(tokens['--wall-figure'], tokens['--wall-ground']) >= 4.5, `figures ${tokens['--wall-figure']}`);
    const figure = adjustments.find((each) => each.token === '--wall-figure');
    assert.ok(figure && figure.from === '#1E3A3A' && figure.to !== '#1E3A3A', 'the figures\' change is recorded');
  });

  it('a dark brand is not changed at all, even for a very dark accent it can read', () => {
    const { adjustments } = wallTokens({ primary: '#101820', secondary: '#FFFFFF' }, 'dark');
    assert.deepEqual(adjustments, []);
  });

  it('every token it returns is a plain colour the stylesheet can take', () => {
    for (const brand of [DEEP_GREEN, { primary: '#F5F1E6', secondary: '#1E3A3A' }, { primary: '#FFFFFF', secondary: '#000000' }]) {
      for (const look of ['dark', 'light']) {
        for (const value of Object.values(wallTokens(brand, look).tokens)) assert.match(value, HEX);
      }
    }
  });

  it('a colour that is not one is refused, as the theme helpers refuse it', () => {
    assert.throws(() => wallTokens({ primary: 'blue', secondary: '#86BC25' }, 'dark'), TypeError);
  });
});
