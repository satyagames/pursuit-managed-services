// The starter looks. Eighteen generic ones (Prompt 54): three for each of Deloitte's six industries. Then twenty-five sector looks (Prompt 57),
// one for each sub-sector look, named "Sector: title". Prompt 62 retuned all 43 to the Deloitte brand (docs/REFACTOR-62.md): every page colour,
// accent and drawing from the closed palette (lib/brand/deloitte-brand-rules.js checks each), and each sector look named for its official sector
// (language guide p. 16) with its title after the colon in sentence case. Keys and kinds did not change: Setup tells a starter by its key.
// No client's colours, logo or name is in any of them. Each has a background that is drawn here, in code: no picture file and nothing fetched.
// `paintArt` is that drawing, on any 2D canvas context; `starterTemplate` is a starter as a brand template; `startersToInstall` is what Setup
// adds to a site (by StarterKey: one that is there, even edited, is never written over). Plain JS, no DOM and no request.

import { INDUSTRIES } from '../schema/industries.js';
import { compositionOf } from './template-scenes.js';

const slug = (/** @type {string} */ words) => words.toLowerCase().replaceAll(' ', '-');
// (Prompt 62: a general look's kind names its industry too, "bands-consumer", so its drawing carries the industry's glyph: lib/brand/template-scenes.js.)
const look = (industry, short, name, primary, accent, plate, art) => ({ key: `${short}-${slug(name)}`, name, industry: INDUSTRIES[industry], primary, accent, plate, art: `${art}-${short}` });
/** A sector look: its key and kind (its first sector word, as Prompt 57 made them), the official sector's name and the look's own title. */
const sector = (industry, key, art, name, title, primary, accent, plate) => ({ key, name: `${name}: ${title}`, industry: INDUSTRIES[industry], primary, accent, plate, art });

// The palette's colours by name (visual guide p. 42): the four page colours and the six accents.
const BLACK = '#000000';
const CHARCOAL = '#282728';
const DEEP_GREEN = '#046A38';
const NAVY = '#005587';
const GREEN = '#86BC25';
const NEON = '#86EB22';
const BLUE = '#00A3E0';
const SKY = '#A0DCFF';
const GREY = '#E6E6E6';

/** @type {readonly { key: string, name: string, industry: string, primary: string, accent: string, plate: 'light' | 'dark', art: string }[]} */
export const STARTERS = Object.freeze([
  look(0, 'consumer', 'Bold Retail', CHARCOAL, NEON, 'light', 'bands'),
  look(0, 'consumer', 'Fresh Green', DEEP_GREEN, NEON, 'light', 'dunes'),
  look(0, 'consumer', 'Midnight Drive', BLACK, GREEN, 'dark', 'arcs'),
  look(1, 'eri', 'Industrial Steel', CHARCOAL, BLUE, 'light', 'lattice'),
  look(1, 'eri', 'Clean Energy', DEEP_GREEN, SKY, 'light', 'rings'),
  look(1, 'eri', 'Deep Earth', CHARCOAL, GREEN, 'dark', 'dunes'),
  look(2, 'fs', 'Trust Navy', NAVY, SKY, 'light', 'arcs'),
  look(2, 'fs', 'Ledger Green', DEEP_GREEN, GREY, 'light', 'lattice'),
  look(2, 'fs', 'Slate Capital', CHARCOAL, SKY, 'dark', 'bands'),
  look(3, 'gps', 'Civic Blue', NAVY, GREEN, 'light', 'rings'),
  look(3, 'gps', 'Public Teal', NAVY, SKY, 'light', 'bands'),
  look(3, 'gps', 'Charcoal Service', CHARCOAL, SKY, 'dark', 'dots'),
  look(4, 'lshc', 'Care Blue', NAVY, SKY, 'light', 'dots'),
  look(4, 'lshc', 'Clinical Green', DEEP_GREEN, SKY, 'light', 'arcs'),
  look(4, 'lshc', 'Deep Science', BLACK, BLUE, 'dark', 'rings'),
  look(5, 'tmt', 'Signal Violet', BLACK, NEON, 'light', 'dots'),
  look(5, 'tmt', 'Electric Blue', NAVY, NEON, 'light', 'lattice'),
  look(5, 'tmt', 'Night Network', BLACK, BLUE, 'dark', 'arcs'),
  // Prompt 57: the sector looks, each drawn for its sector; Prompt 62: named for the official sectors (language guide p. 16).
  sector(0, 'consumer-automotive', 'automotive', 'Automotive', 'Open road', BLACK, NEON, 'dark'),
  sector(0, 'consumer-retail', 'retail', 'Retail, Wholesale & Distribution', 'High street', CHARCOAL, GREEN, 'light'),
  sector(0, 'consumer-hospitality', 'hospitality', 'Transportation, Hospitality & Services', 'Evening lobby', BLACK, SKY, 'dark'),
  sector(0, 'consumer-transport', 'transport', 'Transportation, Hospitality & Services', 'Route map', NAVY, NEON, 'light'),
  sector(0, 'consumer-products', 'consumer-products', 'Consumer Products', 'Shelf line', DEEP_GREEN, SKY, 'light'),
  sector(1, 'eri-energy', 'energy', 'Power, Utilities & Renewables', 'Wind and sun', DEEP_GREEN, NEON, 'light'),
  sector(1, 'eri-manufacturing', 'manufacturing', 'Industrial Products & Construction', 'Shop floor', CHARCOAL, GREEN, 'light'),
  sector(1, 'eri-mining', 'mining', 'Mining & Metals', 'Deep seam', BLACK, GREEN, 'dark'),
  sector(1, 'eri-utilities', 'utilities', 'Power, Utilities & Renewables', 'Grid and water', NAVY, SKY, 'light'),
  sector(1, 'eri-chemicals', 'chemicals', 'Energy & Chemicals', 'Lab bench', CHARCOAL, BLUE, 'dark'),
  sector(2, 'fs-banking', 'banking', 'Banking & Capital Markets', 'Stone columns', NAVY, GREY, 'light'),
  sector(2, 'fs-insurance', 'insurance', 'Insurance', 'Safe harbour', NAVY, GREEN, 'light'),
  sector(2, 'fs-investment-management', 'investment-management', 'Investment Management', 'Rising line', BLACK, NEON, 'dark'),
  sector(2, 'fs-real-estate', 'real-estate', 'Real Estate', 'City skyline', BLACK, SKY, 'light'),
  sector(3, 'gps-defence', 'defence', 'Defense, Security & Justice', 'Radar watch', BLACK, GREEN, 'dark'),
  sector(3, 'gps-justice', 'justice', 'Defense, Security & Justice', 'Fair scales', CHARCOAL, GREY, 'dark'),
  sector(3, 'gps-healthcare-services', 'healthcare-services', 'Health & Human Services', 'Steady pulse', DEEP_GREEN, SKY, 'light'),
  sector(3, 'gps-public-infrastructure', 'public-infrastructure', 'Infrastructure, Transport & Regional Government', 'Long span', NAVY, GREY, 'light'),
  sector(4, 'lshc-pharmaceuticals', 'pharmaceuticals', 'Life Sciences', 'Helix', CHARCOAL, BLUE, 'dark'),
  sector(4, 'lshc-medical-technology', 'medical-technology', 'Life Sciences', 'Clear signal', NAVY, GREEN, 'light'),
  sector(4, 'lshc-healthcare-providers', 'healthcare-providers', 'Health Care', 'Care ward', DEEP_GREEN, GREY, 'light'),
  sector(5, 'tmt-tech', 'tech', 'Technology', 'Circuit board', BLACK, NEON, 'dark'),
  sector(5, 'tmt-entertainment', 'entertainment', 'Telecom, Media & Entertainment', 'Spotlight', CHARCOAL, NEON, 'dark'),
  sector(5, 'tmt-telecom', 'telecom', 'Telecom, Media & Entertainment', 'Open signal', BLACK, SKY, 'light'),
  sector(5, 'tmt-digital-media', 'digital-media', 'Telecom, Media & Entertainment', 'Play screen', CHARCOAL, BLUE, 'dark'),
]);

/** The kinds of drawn background: the six generic ones (drawn without a glyph, as an older copy may name them), the general looks' (a generic kind
 * and its industry, Prompt 62), then one for each sector look (its sector's kind). */
export const ART_KINDS = Object.freeze(['bands', 'rings', 'lattice', 'dunes', 'arcs', 'dots', ...STARTERS.map((starter) => starter.art)]);

/** The official gradients' stops (visual guide p. 42; lib/brand/deloitte-brand-rules.js GRADIENTS names them too). */
const STOPS = { G1: ['#B7E320', '#63C631'], G2: ['#FCFF5D', '#6BC930'], G3: ['#86EB22', '#3FC3EC'] };
const INKS = { green: '#86BC25', white: '#FFFFFF' };
const rgba = (hex, alpha) => `rgba(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(',')},${alpha})`;
/** A number from 0 to 1 that only `n` decides: the grain's places, the same every time. */
const grain = (n) => { const v = sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
const { sin } = Math;

/**
 * Draws a background in three layers, as the official backgrounds are built (visual guide pp. 43 to 46): the page's own three tones, top to
 * bottom; a soft glow of the drawing's official gradient behind its full circle, and grain; then the circle-system drawing of its kind
 * (lib/brand/template-scenes.js), in Deloitte Green, the accent, white and the gradient. The same picture every time; sizes follow the picture's.
 * @param {any} ctx A 2D canvas context. @param {number} width @param {number} height
 * @param {{ art: string | null, tones: string[], accent?: string | null }} look
 */
export function paintArt(ctx, width, height, { art, tones, accent = null }) {
  const page = ctx.createLinearGradient(0, 0, 0, height);
  tones.forEach((tone, at) => page.addColorStop(at / Math.max(1, tones.length - 1), tone));
  ctx.globalAlpha = 1;
  ctx.fillStyle = page;
  ctx.fillRect(0, 0, width, height);
  const drawing = compositionOf(art, width, height);
  if (!drawing) return;
  const [first, last] = STOPS[drawing.gradient];
  const glow = ctx.createRadialGradient(drawing.glow.x, drawing.glow.y, 0, drawing.glow.x, drawing.glow.y, drawing.glow.r);
  glow.addColorStop(0, rgba(first, 0.3));
  glow.addColorStop(0.45, rgba(last, 0.14));
  glow.addColorStop(1, rgba(last, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  // Grain: fine specks, light and dark, "a tactile, human touch" (p. 43).
  const speck = Math.max(1, Math.min(width, height) / 600);
  const count = Math.round((width * height) / 2600);
  for (const [ink, alpha, from] of [['#FFFFFF', 0.07, 0], ['#000000', 0.1, count]]) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (let at = from; at < from + count; at += 1) ctx.rect(grain(at + 1) * width, grain(at + 7919) * height, speck, speck);
    ctx.fill();
  }
  const paint = (/** @type {string} */ ink, element) => {
    if (ink !== 'gradient') return ink === 'accent' ? accent ?? INKS.white : INKS[ink];
    const r = element.r ?? Math.max(width, height) / 2;
    const [x, y] = element.r ? [element.x, element.y] : [width / 2, height / 2];
    const fill = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    fill.addColorStop(0, first);
    fill.addColorStop(1, last);
    return fill;
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const element of drawing.elements) {
    ctx.globalAlpha = element.alpha;
    ctx.beginPath();
    if (element.type === 'circle' || element.type === 'dot') ctx.arc(element.x, element.y, element.r, 0, Math.PI * 2);
    else if (element.type === 'arc') ctx.arc(element.x, element.y, element.r, element.from, element.to);
    else {
      const p = element.points;
      ctx.moveTo(p[0], p[1]);
      if (element.smooth) {
        for (let at = 2; at < p.length - 2; at += 2) ctx.quadraticCurveTo(p[at], p[at + 1], (p[at] + p[at + 2]) / 2, (p[at + 1] + p[at + 3]) / 2);
        ctx.lineTo(p.at(-2), p.at(-1));
      } else for (let at = 2; at < p.length; at += 2) ctx.lineTo(p[at], p[at + 1]);
      if (element.type === 'shape') ctx.closePath();
    }
    if (element.fill) { ctx.fillStyle = paint(element.fill, element); ctx.fill(); }
    if (element.stroke) { ctx.strokeStyle = paint(element.stroke, element); ctx.lineWidth = Math.max(1, element.width); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
}

/** A starter as a brand template, at its place within its industry. @param {typeof STARTERS[number]} starter @param {number} order */
export const starterTemplate = ({ key, name, industry, primary, accent, plate, art }, order) => ({
  id: `tpl-${key}`, name, industry, status: 'Active', order, kind: 'Starter', starterKey: key, themeVersion: 1,
  theme: { primary, accent, ...(plate === 'dark' ? { plate: 'dark' } : {}), assets: { background: null }, art },
});

/**
 * What installing the starter looks adds to a site that has `existing` templates: each starter whose key no template carries, placed after the
 * options its industry already has. One that is there is left exactly as it is, however it was edited. `present` counts those.
 * @param {any[]} existing @returns {{ add: ReturnType<typeof starterTemplate>[], present: number }}
 */
export function startersToInstall(existing) {
  const keys = new Set(existing.filter((template) => template.kind === 'Starter').map((template) => template.starterKey));
  const last = new Map();
  for (const template of existing) last.set(template.industry, Math.max(last.get(template.industry) ?? 0, Number.isFinite(template.order) ? template.order : 0));
  const add = [];
  for (const starter of STARTERS) {
    if (keys.has(starter.key)) continue;
    const order = (last.get(starter.industry) ?? 0) + 1;
    last.set(starter.industry, order);
    add.push(starterTemplate(starter, order));
  }
  return { add, present: STARTERS.length - add.length };
}
