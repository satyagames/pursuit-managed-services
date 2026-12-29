// The Live display's wall, in a client's brand (Prompt 78, Phase 2): the wall's custom properties, worked out from the client's two colours, with the
// contrast guard (WCAG AA: 4.5:1 for the words and the figures on the wall). Plain JS with no DOM; the contrast maths is theme.js's (contrastRatio,
// normalizeHex). A colour that does not pass is moved, a step at a time, to the nearest one that does, and each such move is written down so the
// facilitator is told which colour and why (never the wall: its one line is in Display options). The wall takes these in its root's style, so the
// stylesheet's own look is the fallback only. Only lib/admin/ uses it: the participant page does not carry it.

import { contrastRatio, normalizeHex } from './theme.js';
import { masterColours } from './legacy-colours.js';

/** The wall's custom properties, the names the wall's stylesheet reads (admin/LiveDisplay.svelte). */
export const WALL_TOKEN_NAMES = Object.freeze(['--wall-ground', '--wall-band', '--wall-ink', '--wall-figure', '--wall-line']);

/** Lowest contrast for the words and the figures on the wall (WCAG 2.x AA, normal text: the same rule as theme.js). */
const WALL_MIN_CONTRAST = 4.5;

const WHITE = '#FFFFFF';
const BLACK = '#000000';
/** The Light wall's words: a deep ink on a pale ground. */
const DEEP_INK = '#14201C';

/** @param {string} hex @returns {number[]} */
const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

/**
 * The colour a share of the way from `from` to `to` (0 is `from`, 1 is `to`), as #RRGGBB.
 * @param {string} from @param {string} to @param {number} amount
 */
function mixHex(from, to, amount) {
  const start = channels(normalizeHex(from));
  const end = channels(normalizeHex(to));
  const mixed = start.map((value, at) => Math.round(value + (end[at] - value) * amount));
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/**
 * The nearest colour on the way from `colour` to `towards` that passes: `colour` itself when it already does.
 * @param {string} colour @param {string} towards @param {(candidate: string) => boolean} passes
 */
function nearestPassing(colour, towards, passes) {
  if (passes(colour)) return colour;
  for (let step = 1; step <= 100; step += 1) {
    const candidate = mixHex(colour, towards, step / 100);
    if (passes(candidate)) return candidate;
  }
  return towards;
}

/**
 * The wall's colours for a client's brand, and the moves the contrast guard made.
 * @param {{ primary: string, secondary?: string | null }} brand The client's page colour and accent (lib/admin/live-view.js liveBrand).
 * @param {'dark' | 'light'} [look] Dark: the brand's deep ground with white words. Light: a pale ground with the brand's accent.
 * @returns {{ tokens: Record<string, string>, adjustments: { token: string, from: string, to: string, reason: string }[] }}
 * @throws {TypeError} when a colour is not #rgb or #rrggbb.
 */
export function wallTokens(brand, look = 'dark') {
  const light = look === 'light';
  const primary = normalizeHex(brand.primary);
  const accent = normalizeHex(brand.secondary ?? brand.primary);
  const ink = light ? DEEP_INK : WHITE;
  /** @type {{ token: string, from: string, to: string, reason: string }[]} */
  const adjustments = [];

  // The ground: the brand's colour, darkened until white words pass on it (dark), or a pale tint of it that the ink passes (light).
  const ground = light
    ? nearestPassing(mixHex(primary, WHITE, 0.9), WHITE, (candidate) => contrastRatio(ink, candidate) >= WALL_MIN_CONTRAST)
    : nearestPassing(primary, BLACK, (candidate) => contrastRatio(WHITE, candidate) >= WALL_MIN_CONTRAST);
  if (!light && ground !== primary) {
    adjustments.push({
      token: '--wall-ground', from: primary, to: ground,
      reason: `White words need ${WALL_MIN_CONTRAST}:1 on the wall; ${primary} is too light, so the wall's ground is ${ground}.`,
    });
  }

  // The band behind the three figures: a little lighter than the ground while the ink still passes on it, else the ground itself.
  let band = ground;
  if (!light) {
    for (const amount of [0.12, 0.08, 0.04]) {
      const candidate = mixHex(ground, WHITE, amount);
      if (contrastRatio(WHITE, candidate) >= WALL_MIN_CONTRAST) {
        band = candidate;
        break;
      }
    }
  } else {
    const wash = mixHex(WHITE, primary, 0.12);
    if (contrastRatio(ink, wash) >= WALL_MIN_CONTRAST) band = wash;
  }

  // The figures, the headings and the outlines: the brand's accent, lightened (dark) or darkened (light) until it reads
  // on the ground and on the band, where the three figures are (Prompt 79: the band was not checked).
  const figure = nearestPassing(accent, light ? BLACK : WHITE, (candidate) => Math.min(contrastRatio(candidate, ground), contrastRatio(candidate, band)) >= WALL_MIN_CONTRAST);
  if (figure !== accent) {
    adjustments.push({
      token: '--wall-figure', from: accent, to: figure,
      reason: `Figures and headings need ${WALL_MIN_CONTRAST}:1 on the wall; ${accent} reads at ${contrastRatio(accent, ground).toFixed(1)}:1, so it is ${figure}.`,
    });
  }

  return {
    tokens: {
      '--wall-ground': ground,
      '--wall-band': band,
      '--wall-ink': ink,
      '--wall-figure': figure,
      '--wall-line': figure,
    },
    adjustments,
  };
}

/**
 * The wall's default colours, for a client with no primary colour of its own (Prompt 79): the Deloitte dark green of the design's wall (page 57,
 * the admin bar's #12251E) with its lime for the figures and the lines. Never the admin page's grey ground.
 */
export const WALL_DEFAULT_BRAND = Object.freeze({ primary: '#12251E', secondary: '#A9E36A' });

/**
 * The brand a client's wall is drawn in: the client's own primary colour (and its secondary, else the primary), or the Deloitte dark green when it
 * has none. The contrast guard is wallTokens', applied to whichever this returns.
 * @param {Record<string, unknown> | null} client the client's stored row, or null before a session is read
 * @returns {{ primary: string, secondary: string }}
 */
export function wallBrandOf(client) {
  const colours = masterColours(client);
  if (!colours.primaryColor) return { ...WALL_DEFAULT_BRAND };
  return { primary: colours.primaryColor, secondary: colours.secondaryColor ?? colours.primaryColor };
}
