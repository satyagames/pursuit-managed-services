// The Deloitte brand rules as code (Prompt 62): the closed palette, the official gradients, the page colours and accents a look may use, and
// `brandCheck`, which reads a look (a starter, or a template's stored theme) and says in plain words where it leaves the brand. The rules are the
// US "Brand platform guidelines" (June 2025) and the "Deloitte Language and Style Guide" (May 2026); each constant names its page, and
// docs/REFACTOR-62.md lists them. The check informs (the Templates tab's chip, Brand Studio's template mode); it never blocks a save.
// What the participant page fixes for every client (its near-black top, the right and wrong colours, the dark logo plate) is not a look's choice
// and is not checked here: docs/REFACTOR-62.md lists those for the owner. Plain JS, no DOM, no request. The admin page only.

import { contrastRatio, deriveTheme, MIN_TEXT_CONTRAST, normalizeHex, PLATE_COLOURS, SURFACE_ALPHA, compositeOver } from './theme.js';
import { compositionOf } from './template-scenes.js';

/** The palette is closed (visual guide p. 40, "DO NOT use colors outside of the Deloitte brand color palette"; p. 42). */
export const PALETTE = Object.freeze({
  green: '#86BC25', black: '#000000', white: '#FFFFFF', // primary (p. 42)
  neon: '#86EB22', blue: '#00A3E0', sky: '#A0DCFF', navy: '#005587', charcoal: '#282728', grey: '#E6E6E6', midGreen: '#26890D', deepGreen: '#046A38', // secondary (p. 42)
  lightBackground: '#E2E2E2', // the light background's solid colour (p. 44)
});
/** The three gradients, "e.g., circular motifs" (p. 42), first stop to last. */
export const GRADIENTS = Object.freeze({ G1: Object.freeze(['#B7E320', '#63C631']), G2: Object.freeze(['#FCFF5D', '#6BC930']), G3: Object.freeze(['#86EB22', '#3FC3EC']) });
/**
 * The page colours a look may use: the dark background (p. 45), black, the deep green of the green family (p. 46) and navy. The participant page
 * always sets white words on its colour, so it must be dark; these four are the palette colours it shows exactly as they are (#26890D it darkens
 * for its pills, and the light background turns grey under the dark layer over a picture).
 */
export const GROUNDS = Object.freeze([PALETTE.black, PALETTE.charcoal, PALETTE.deepGreen, PALETTE.navy]);
/** The accents: the palette colours that show as the thin rule on every ground (3:1). Blue gives the cooler industries their voice. */
export const ACCENTS = Object.freeze([PALETTE.green, PALETTE.neon, PALETTE.blue, PALETTE.sky, PALETTE.midGreen, PALETTE.grey]);
/** At most this many colours in a drawing's motif ("avoid using too many colors", p. 64; "no more than 3 elements per frame", p. 67). */
const MOTIF_COLOURS = 3;
/** The Deloitte Green circle is drawn at least this strong: green "should never be low contrast or dull" (p. 42). */
const GREEN_STRENGTH = 0.85;
/** A circle cut into more pieces than this is cut up "in an extensive manner" (p. 71). */
const MOST_PIECES = 3;
/** How far a colour's hue may sit from a palette colour's and still be that colour made lighter or darker. */
const HUE_MARGIN = 8;

const SOLIDS = Object.values(PALETTE);
const NEUTRALS = [PALETTE.black, PALETTE.charcoal, PALETTE.grey, PALETTE.lightBackground, PALETTE.white];

/** @param {string} hex @returns {{ h: number, s: number, l: number }} */
function hsl(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}
const isGrey = (hex) => { const { s, l } = hsl(hex); return s < 0.1 || l < 0.04 || l > 0.96; };

/**
 * The palette colour `hex` belongs to: itself, or the palette colour of the same hue it is a lighter or darker version of (a grey belongs to the
 * nearest grey). Null when it is none: a colour outside the palette.
 * @param {string} hex @returns {string | null}
 */
export function paletteFamily(hex) {
  let colour;
  try { colour = normalizeHex(hex); } catch { return null; }
  if (SOLIDS.includes(colour)) return colour;
  if (isGrey(colour)) {
    const { l } = hsl(colour);
    return NEUTRALS.reduce((best, each) => (Math.abs(hsl(each).l - l) < Math.abs(hsl(best).l - l) ? each : best));
  }
  const { h } = hsl(colour);
  const near = SOLIDS.filter((each) => !isGrey(each)).map((each) => [each, Math.min(Math.abs(hsl(each).h - h), 360 - Math.abs(hsl(each).h - h))]).sort((a, b) => a[1] - b[1])[0];
  return near && near[1] <= HUE_MARGIN ? near[0] : null;
}

/** @typedef {{ rule: string, words: string }} Finding */
const finding = (rule, words) => ({ rule, words });
const ratio = (value) => `${Math.floor(value * 10) / 10}:1`;

/**
 * What a drawing (lib/brand/template-scenes.js `compositionOf`) does against the circle rules: one full circle, on the right, that the drawing ends
 * with; no cut circle to its right; no two circles overlapping; no circle cut up; at most three colours; Deloitte Green at full strength.
 * @param {{ width: number, height: number, elements: any[] }} drawing @param {{ accent?: string | null }} inks @returns {Finding[]}
 */
export function drawingFindings({ width, height, elements }, { accent = null } = {}) {
  const found = [];
  const hero = elements.find((each) => each.hero);
  const whole = hero && hero.x - hero.r >= 0 && hero.x + hero.r <= width && hero.y - hero.r >= 0 && hero.y + hero.r <= height && hero.x >= width / 2;
  if (!whole) found.push(finding('full-circle', 'Its drawing does not end with a full circle on the right.'));
  // (p. 70: the full circle to the right of the cut-out circles; p. 71: never a cut-out to its right.)
  if (hero && elements.some((each) => each.type === 'arc' && each.x > hero.x + 1)) {
    found.push(finding('cut-right', 'A cut circle sits to the right of the full circle. The drawing should end with the full circle.'));
  }
  const round = elements.filter((each) => each.type === 'circle' || each.type === 'dot' || each.type === 'arc');
  const same = (a, b) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.r - b.r) < 0.5;
  // (p. 71: two overlapping circles look like another brand's logo. Concentric and nested circles, and circles apart, do not overlap.)
  const overlap = round.some((a, at) => round.slice(at + 1).some((b) => {
    if (same(a, b)) return false;
    const apart = Math.hypot(a.x - b.x, a.y - b.y);
    return apart > Math.abs(a.r - b.r) + 0.5 && apart < a.r + b.r - 0.5;
  }));
  if (overlap) found.push(finding('overlap', 'Two circles overlap in its drawing, which can read as another brand\'s mark.'));
  const pieces = new Map();
  for (const arc of elements.filter((each) => each.type === 'arc')) {
    const key = [arc.x, arc.y, arc.r].map((value) => Math.round(value)).join();
    pieces.set(key, (pieces.get(key) ?? 0) + 1);
  }
  if ([...pieces.values()].some((count) => count > MOST_PIECES)) found.push(finding('cut-up', 'A circle in its drawing is cut into more than three pieces.'));
  const colours = new Set(elements.flatMap((each) => [each.fill, each.stroke]).filter(Boolean).map((ink) => (ink === 'accent' ? accent ?? 'accent' : ink === 'gradient' ? 'gradient' : ink === 'green' ? PALETTE.green : ink === 'white' ? PALETTE.white : ink)));
  if (colours.size > MOTIF_COLOURS) found.push(finding('motif-colours', `Its drawing uses ${['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][colours.size] ?? colours.size} colours. Keep it to three.`));
  if (hero && [hero.fill, hero.stroke].includes('green') && hero.alpha < GREEN_STRENGTH) found.push(finding('green-strength', 'Its Deloitte Green circle is faint. Draw it at full strength.'));
  return found;
}

/** The sizes a drawing is checked at: the background as it is saved (3:4), and a card's picture (16:9). */
const SIZES = [[1536, 2048], [1280, 720]];

/**
 * Where a look leaves the Deloitte brand, first finding first; none when it keeps every rule. `look` is a starter or a template's theme:
 * `{ primary, accent, plate, art }`, with `picture: true` when it has a background picture of its own (its drawing is then not checked).
 * @param {{ primary: string, accent?: string | null, plate?: string, art?: string | null, picture?: boolean }} look
 * @returns {Finding[]}
 */
export function brandCheck({ primary, accent = null, plate = 'light', art = null, picture = false }) {
  const found = [];
  let ground;
  try { ground = normalizeHex(primary); } catch { return [finding('ground', 'Its page colour is not a colour.')]; }
  let tone = null;
  try { tone = accent ? normalizeHex(accent) : null; } catch { found.push(finding('accent', 'Its accent is not a colour.')); }
  if (!SOLIDS.includes(ground)) found.push(finding('ground', `Its page colour, ${ground}, is not a Deloitte brand colour.`));
  if (tone && !SOLIDS.includes(tone)) found.push(finding('accent', `Its accent, ${tone}, is not a Deloitte brand colour.`));
  // White words sit on the page, and on its pills (white at 14% over it): both need 4.5:1 (CLAUDE.md rule 9; visual guide p. 40, ADA).
  const words = Math.min(contrastRatio('#FFFFFF', ground), contrastRatio('#FFFFFF', compositeOver('#FFFFFF', SURFACE_ALPHA, ground)));
  if (ground === PALETTE.green) found.push(finding('green-text', `Deloitte Green cannot carry white words (${ratio(contrastRatio('#FFFFFF', ground))}). Use it for the circle or the accent.`));
  else if (words < MIN_TEXT_CONTRAST) found.push(finding('text', `White words on ${ground} read at ${ratio(words)} and need ${MIN_TEXT_CONTRAST}:1, so the page would darken it.`));
  // On a dark page the Deloitte logo is white with its green dot (p. 42); a page too light for it is the wrong ground for the page's logo.
  if (contrastRatio('#FFFFFF', ground) < 3) {
    if (tone === PALETTE.neon) found.push(finding('neon', 'Neon green is for dark pages only.'));
    if (ground !== PALETTE.green) found.push(finding('logo', 'The page is too light for the white Deloitte logo with its green dot.'));
  }
  if (!Object.hasOwn(PLATE_COLOURS, plate)) found.push(finding('plate', 'Choose the light or the dark plate for the logo.'));
  // The page colours the participant page works out from this one (its gradient, its buttons) stay in the same colour family.
  if (found.every((each) => each.rule !== 'ground')) {
    try {
      const { tokens } = deriveTheme(ground, tone ?? undefined, { plate: plate === 'dark' ? 'dark' : 'light' });
      const drift = ['--bg-mid', '--bg-bottom', '--action', '--disabled'].map((name) => tokens[name]).find((value) => paletteFamily(value) !== paletteFamily(ground));
      if (drift) found.push(finding('shade', `The page's own shade of it, ${drift}, moves away from the brand colour.`));
    } catch { /* a colour that is not one is said above */ }
  }
  const drawing = !picture && art ? SIZES.map(([width, height]) => compositionOf(art, width, height)).filter(Boolean) : [];
  const drawn = drawing.flatMap((each) => drawingFindings(each, { accent: tone }));
  for (const each of drawn) if (!found.some((one) => one.rule === each.rule)) found.push(each);
  // Deloitte Green, prominent (p. 42): the drawing's full circle in it, or the accent (the rule under the heading) Deloitte Green or neon green.
  const greenCircle = drawing.some((each) => each.elements.some((element) => element.hero && [element.fill, element.stroke].includes('green')));
  if (!greenCircle && tone !== PALETTE.green && tone !== PALETTE.neon) found.push(finding('green', 'Deloitte Green is missing. Draw the circle in it, or make it the accent.'));
  return found;
}

/**
 * The chip's words for a check: "Matches the Deloitte brand", or "Needs a look:" and the first finding. It informs; it never blocks a save.
 * For a client's own look (`client`; the owner's answer to decision 5, 15 Dec 2026) a look outside the palette is a mixed brand, the client's and
 * Deloitte's, which changes with each session's deal: "Mixed brand:" and the first finding, as information.
 * @param {Finding[]} findings @param {{ client?: boolean }} [options] @returns {{ ok: boolean, mixed?: boolean, words: string }}
 */
export const brandVerdict = (findings, { client = false } = {}) => {
  if (!findings.length) return { ok: true, words: 'Matches the Deloitte brand' };
  return client ? { ok: false, mixed: true, words: `Mixed brand: ${findings[0].words}` } : { ok: false, words: `Needs a look: ${findings[0].words}` };
};

/**
 * The check of a brand template as stored (a starter, or one a person made): its theme's colours, plate and drawing.
 * @param {{ theme?: any }} template @returns {Finding[]}
 */
export function templateBrandCheck(template) {
  const theme = template?.theme && typeof template.theme === 'object' ? template.theme : {};
  const picture = Boolean(theme.assets?.background);
  return brandCheck({ primary: theme.primary ?? '', accent: theme.accent ?? null, plate: theme.plate === 'dark' ? 'dark' : 'light', art: picture ? null : theme.art ?? null, picture });
}

/**
 * (Phase 4) The check of a look being edited in Brand Studio's template mode: the draft as it is now, with `picture` when a picture is chosen and
 * not saved yet. For the same look it says what templateBrandCheck says of the stored template. It informs and never stops a save.
 * @param {{ primary: string, accent?: string | null, plate?: string, art?: string | null, assets?: { background?: string | null } }} draft
 * @param {{ picture?: boolean }} [options]
 */
export function draftBrandCheck(draft, { picture = false } = {}) {
  const pictured = picture || Boolean(draft.assets?.background);
  return brandCheck({ primary: draft.primary ?? '', accent: draft.accent ?? null, plate: draft.plate === 'dark' ? 'dark' : 'light', art: pictured ? null : draft.art ?? null, picture: pictured });
}
