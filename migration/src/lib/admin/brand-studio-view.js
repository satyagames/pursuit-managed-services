// What Brand Studio works out for itself before it draws: the look its preview is given, a picture's address as the page shows it, the page
// gradient of its colour strip, whether a typed colour is wrong, the word for each pairing of the contrast check, what each picture slot says,
// the address that previews the saved look on a device, and what a save says; and (Prompt 52, Phase 6, design pages 33 to 36) whether the
// draft has pictures and a look of its own, each picture row's lines, the line under the buttons, the preview's caption and the save bar's
// words (scripts/test-brand-view.js). Plain JS with JSDoc and no DOM or Svelte
// (scripts/test-brand-studio-view.js). Phase 17 moved these out of BrandStudio.svelte unchanged; the rules of a look stay in
// lib/brand/brand-studio.js, the saving in BrandStudio.svelte. Reads nothing and writes nothing.

import { embeddedAssetUrl } from '../brand/assets.js';
import { PRESETS, parseColour } from '../brand/brand-studio.js';
import { describeSpec } from '../brand/asset-specs.js';
import { DEFAULT_PRIMARY } from '../brand/theme.js';

/** A picture's address as the page shows it: the copy the page carries inline, if any, else the address; null for none. @param {string | null} url */
export const displayUrl = (url) => (url ? embeddedAssetUrl(url) ?? url : null);

/**
 * The look the preview draws, from the unsaved draft: the scene, the client's name and words, the pictures, the plate, the background's focus
 * (the middle when it has none, nothing without a background) and the Animations switch.
 * @param {{ scene: string, clientName: string, words: { eventTitle: string, eventSubtitle: string, welcomeLine: string, logoText: string },
 *   draft: { plate: string, focus: { x: number, y: number } | null, assets: { hero: string | null, logo: string | null, background: string | null } },
 *   motion: boolean }} input
 */
export const lookOf = ({ scene, clientName, words, draft, motion }) => ({
  scene,
  clientName,
  eventTitle: words.eventTitle,
  eventSubtitle: words.eventSubtitle,
  welcomeLine: words.welcomeLine,
  logoText: words.logoText,
  heroUrl: displayUrl(draft.assets.hero),
  logoUrl: displayUrl(draft.assets.logo),
  plate: draft.plate,
  backgroundUrl: displayUrl(draft.assets.background),
  backgroundFocus: draft.assets.background ? draft.focus ?? { x: 50, y: 50 } : null,
  motion,
});

/** The page's gradient, from the theme's three page tokens. @param {Record<string, string>} tokens */
export const pageGradient = (tokens) => `linear-gradient(to bottom, ${tokens['--bg-top']} 0%, ${tokens['--bg-mid']} 58%, ${tokens['--bg-bottom']} 100%)`;

/**
 * A typed colour is wrong: something is typed (null is nothing) and it is not a colour. With `blankIsNone` (the accent) a blank is "none".
 * @param {string | null} typed @param {{ blankIsNone?: boolean }} [options]
 */
export const colourInvalid = (typed, { blankIsNone = false } = {}) => typed !== null && !(blankIsNone && typed.trim() === '') && parseColour(typed) === null;

/** A pairing's result in the contrast check: a mark and a word. An accent that fails is not drawn. @param {{ id: string, pass: boolean }} row */
export const contrastResult = (row) => (row.pass ? '✓ Pass' : row.id.startsWith('accent') ? '✕ Not drawn' : '✕ Fails');

/**
 * What a picture slot says: a picture chosen and not saved, one that is set (saved, or not yet), or none.
 * @param {{ pending: unknown, current: string | null, saved: string | null }} slot
 */
export const slotStatus = ({ pending, current, saved }) => (pending ? 'Not saved yet' : current ? (saved ? 'Saved' : 'Not saved yet') : 'Not set');

/** The address that shows the client's saved look on a device: the participant page with `?preview=<id>`. @param {string} base @param {string} clientId */
export function previewAddress(base, clientId) {
  const url = new URL(base);
  url.searchParams.set('preview', clientId);
  return url.href;
}

/** What a save says, and how: Saved, or how many old pictures could not be removed. @param {number} kept */
export const savedMessage = (kept) => ({
  message: kept > 0 ? `Saved. ${kept === 1 ? 'An old picture' : `${kept} old pictures`} could not be removed and can be deleted from the library by hand.` : 'Saved',
  kind: kept > 0 ? 'info' : 'success',
});

// ---- Prompt 52, Phase 6: the v2 design's words ---------------------------------------------------------

/** Whether any picture slot holds a picture. @param {{ assets: Record<string, string | null> }} draft */
export const hasAssets = (draft) => Object.values(draft.assets).some(Boolean);


/** A picture row's two lines: "1200 × 1200 px · 1:1 square" and "Up to 300 KB". @param {any} spec */
export function assetLines(spec) {
  const lines = describeSpec(spec);
  return { spec: `${lines.size} · ${lines.ratio.replace(/ \((\w+)\)$/, ' $1')}`, limit: lines.max };
}

/** The line under Reset and Copy. @param {{ custom: boolean }} state */
export const footNote = ({ custom }) => (custom
  ? `Standard blue is ${DEFAULT_PRIMARY}. Resetting changes colors and the logo plate, not images.`
  : 'Copy an existing brand instead of uploading assets one at a time.');

/**
 * Prompt 63, A3 (the 15 Dec design, pages 34 to 37): what each of the three buttons does, in the line under them while it is hovered or focused.
 * Reset's and Copy's are the design's; the template's is written in the same voice (the owner may change it).
 */
export const HEAD_HELP = Object.freeze({
  reset: footNote({ custom: true }),
  copy: 'Copy saved branding from another client.',
  use: 'Start from an industry look; you can still edit every color.',
});

/** A preset's name, else the colour itself. @param {string} hex */
export const colourName = (hex) => PRESETS.find((preset) => preset.hex === hex.toUpperCase())?.name ?? hex;

/** "iPhone · 390 × 844 px · Welcome · Standard blue". */
export const previewCaption = ({ device, scene, primary }) => `${device.label} · ${device.width} × ${device.height} px · ${scene.label} · ${colourName(primary)}`;

/** The save bar's words. @param {{ busy: boolean, dirty: boolean, saved: boolean }} state */
export const barWords = ({ busy, dirty, saved }) => (busy ? 'Saving...' : dirty ? 'Unsaved changes' : saved ? 'All changes saved' : 'No changes to save');
