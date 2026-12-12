// The starter looks. Eighteen generic ones (Prompt 54): three for each of Deloitte's six industries, as the owner listed them, with the shades
// moved so that the page's own checks pass (docs/REFACTOR-54.md lists every move; scripts/test-template-starters.js pins them). Then twenty-five
// sector looks (Prompt 57): one for each sub-sector of an industry, named "Sector: title", after the eighteen, which do not move
// (docs/REFACTOR-57.md lists them and the four shades that moved). No client's colours, logo or name is in any of them. Each has a background that is drawn here, in code, from the look's own tones: no picture file and nothing fetched.
// `paintArt` is that drawing, on any 2D canvas context; `starterTemplate` is a starter as a brand template; `startersToInstall` is what Setup
// adds to a site (by StarterKey: one that is there, even edited, is never written over). Plain JS, no DOM and no request.

import { INDUSTRIES } from '../schema/industries.js';
import { paintScene } from './template-scenes.js';

const slug = (/** @type {string} */ words) => words.toLowerCase().replaceAll(' ', '-');
const look = (industry, short, name, primary, accent, plate, art) => ({ key: `${short}-${slug(name)}`, name, industry: INDUSTRIES[industry], primary, accent, plate, art });

// A sector look: its key is the industry and the sector ("consumer-automotive"; "consumer-products", not the word twice), so its title can change.
const sector = (industry, short, name, title, primary, accent, plate) => {
  const kind = slug(name);
  return { key: kind.startsWith(`${short}-`) ? kind : `${short}-${kind}`, name: `${name}: ${title}`, industry: INDUSTRIES[industry], primary, accent, plate, art: kind };
};

/** @type {readonly { key: string, name: string, industry: string, primary: string, accent: string, plate: 'light' | 'dark', art: string }[]} */
export const STARTERS = Object.freeze([
  look(0, 'consumer', 'Bold Retail', '#B4232C', '#F2A900', 'light', 'bands'),
  look(0, 'consumer', 'Fresh Green', '#1B6F47', '#F5C242', 'light', 'dunes'),
  look(0, 'consumer', 'Midnight Drive', '#1F2A44', '#E85D2F', 'dark', 'arcs'),
  look(1, 'eri', 'Industrial Steel', '#2F4B63', '#F59E0B', 'light', 'lattice'),
  look(1, 'eri', 'Clean Energy', '#0B6D7C', '#92C755', 'light', 'rings'),
  look(1, 'eri', 'Deep Earth', '#3B3A36', '#D98E04', 'dark', 'dunes'),
  look(2, 'fs', 'Trust Navy', '#0B3A6F', '#2E9E8F', 'light', 'arcs'),
  look(2, 'fs', 'Ledger Green', '#14634A', '#CBA427', 'light', 'lattice'),
  look(2, 'fs', 'Slate Capital', '#1E2430', '#4FA3E0', 'dark', 'bands'),
  look(3, 'gps', 'Civic Blue', '#1F4E8C', '#D6A31B', 'light', 'rings'),
  look(3, 'gps', 'Public Teal', '#136D71', '#EBA97D', 'light', 'bands'),
  look(3, 'gps', 'Charcoal Service', '#2B323B', '#6BA3D6', 'dark', 'dots'),
  look(4, 'lshc', 'Care Blue', '#0A67A3', '#31CCB9', 'light', 'dots'),
  look(4, 'lshc', 'Clinical Green', '#176E50', '#85C652', 'light', 'arcs'),
  look(4, 'lshc', 'Deep Science', '#2A2F6B', '#9B7BE0', 'dark', 'rings'),
  look(5, 'tmt', 'Signal Violet', '#5B3FD0', '#1ABDD2', 'light', 'dots'),
  look(5, 'tmt', 'Electric Blue', '#1457E0', '#F69BC6', 'light', 'lattice'),
  look(5, 'tmt', 'Night Network', '#12182B', '#2ED3B7', 'dark', 'arcs'),
  // Prompt 57: the sector looks. Each one's drawing is of its own kind, named for the sector.
  sector(0, 'consumer', 'Automotive', 'Open Road', '#1D2B3A', '#E4572E', 'dark'),
  sector(0, 'consumer', 'Retail', 'High Street', '#A62639', '#F2B134', 'light'),
  sector(0, 'consumer', 'Hospitality', 'Evening Lobby', '#5A3E36', '#D9A441', 'dark'),
  sector(0, 'consumer', 'Transport', 'Route Map', '#0F5E7A', '#F28F3B', 'light'),
  sector(0, 'consumer', 'Consumer products', 'Shelf Line', '#2E6D4E', '#F4A45D', 'light'),
  sector(1, 'eri', 'Energy', 'Wind and Sun', '#0B6E6E', '#E8B923', 'light'),
  sector(1, 'eri', 'Manufacturing', 'Shop Floor', '#35495E', '#F28C28', 'light'),
  sector(1, 'eri', 'Mining', 'Deep Seam', '#3E3A35', '#C98A2B', 'dark'),
  sector(1, 'eri', 'Utilities', 'Grid and Water', '#1B5E8A', '#61B8B7', 'light'),
  sector(1, 'eri', 'Chemicals', 'Lab Bench', '#4B2E83', '#5BC0BE', 'dark'),
  sector(2, 'fs', 'Banking', 'Stone Columns', '#12355B', '#C9A227', 'light'),
  sector(2, 'fs', 'Insurance', 'Safe Harbour', '#1F4D4A', '#E2A03F', 'light'),
  sector(2, 'fs', 'Investment management', 'Rising Line', '#17202E', '#3FB68B', 'dark'),
  sector(2, 'fs', 'Real estate', 'City Skyline', '#7A3B2E', '#E0B15C', 'light'),
  sector(3, 'gps', 'Defence', 'Radar Watch', '#2B3A2F', '#B9A05A', 'dark'),
  sector(3, 'gps', 'Justice', 'Fair Scales', '#3B2F4A', '#C7A44C', 'dark'),
  sector(3, 'gps', 'Healthcare services', 'Steady Pulse', '#0F6B73', '#EE9FA2', 'light'),
  sector(3, 'gps', 'Public infrastructure', 'Long Span', '#2D4F73', '#E9A23B', 'light'),
  sector(4, 'lshc', 'Pharmaceuticals', 'Helix', '#5B2A86', '#3DBE9E', 'dark'),
  sector(4, 'lshc', 'Medical technology', 'Clear Signal', '#0A4F8F', '#2EC4B6', 'light'),
  sector(4, 'lshc', 'Healthcare providers', 'Care Ward', '#0C6E6D', '#F2A75B', 'light'),
  sector(5, 'tmt', 'Tech', 'Circuit Board', '#1F2A5A', '#38D5E6', 'dark'),
  sector(5, 'tmt', 'Entertainment', 'Spotlight', '#4A1F5E', '#F25C54', 'dark'),
  sector(5, 'tmt', 'Telecom', 'Open Signal', '#0B4F9C', '#1ED0C0', 'light'),
  sector(5, 'tmt', 'Digital media', 'Play Screen', '#14213D', '#FCA311', 'dark'),
]);

/** The kinds of drawn background: the six generic ones, then one for each sector look (its sector's name). */
export const ART_KINDS = Object.freeze(['bands', 'rings', 'lattice', 'dunes', 'arcs', 'dots', ...STARTERS.slice(18).map((starter) => starter.art)]);

const WHITE = '#FFFFFF';

/**
 * Draws a background: the page's three tones, top to bottom, over the whole picture, then the shapes of its kind in white and the accent,
 * faint enough that words over it read as on the plain page. The same picture every time; sizes follow the picture's.
 * @param {any} ctx A 2D canvas context. @param {number} width @param {number} height
 * @param {{ art: string | null, tones: string[], accent?: string | null }} look
 */
export function paintArt(ctx, width, height, { art, tones, accent = null }) {
  const page = ctx.createLinearGradient(0, 0, 0, height);
  tones.forEach((tone, at) => page.addColorStop(at / Math.max(1, tones.length - 1), tone));
  ctx.globalAlpha = 1;
  ctx.fillStyle = page;
  ctx.fillRect(0, 0, width, height);
  const unit = Math.max(width, height);
  const ink = (at) => (accent && at % 3 === 1 ? accent : WHITE);
  const line = (at, alpha, thick) => { ctx.strokeStyle = ink(at); ctx.fillStyle = ''; ctx.globalAlpha = alpha; ctx.lineWidth = Math.max(1, unit * thick); };
  const wash = (at, alpha) => { ctx.fillStyle = ink(at); ctx.strokeStyle = ''; ctx.globalAlpha = alpha; };
  if (art === 'bands') {
    for (let at = 0; at < 6; at += 1) {
      const x = width * (at * 0.3 - 0.4);
      wash(at, 0.05 + (at % 2) * 0.03);
      ctx.beginPath(); ctx.moveTo(x, height); ctx.lineTo(x + unit * 0.12, height); ctx.lineTo(x + unit * 0.12 + height * 0.6, 0); ctx.lineTo(x + height * 0.6, 0); ctx.closePath(); ctx.fill();
    }
    for (let at = 0; at < 6; at += 1) { line(at + 1, 0.1, 0.002); ctx.beginPath(); ctx.moveTo(width * (at * 0.3 - 0.25), height); ctx.lineTo(width * (at * 0.3 - 0.25) + height * 0.6, 0); ctx.stroke(); }
  } else if (art === 'rings') {
    for (let at = 0; at < 9; at += 1) { line(at, 0.06 + (at % 3) * 0.02, 0.003 + (at % 2) * 0.004); ctx.beginPath(); ctx.arc(width * 0.92, height * 0.08, unit * (0.1 + at * 0.11), 0, Math.PI * 2); ctx.stroke(); }
    for (let at = 0; at < 4; at += 1) { wash(at + 1, 0.05); ctx.beginPath(); ctx.arc(width * 0.08, height * 0.96, unit * (0.05 + at * 0.07), 0, Math.PI * 2); ctx.fill(); }
  } else if (art === 'lattice') {
    const step = unit / 12;
    for (let at = 1; at < 12; at += 1) {
      line(0, 0.05, 0.0015);
      ctx.beginPath(); ctx.moveTo(at * step, 0); ctx.lineTo(at * step, height); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, at * step); ctx.lineTo(width, at * step); ctx.stroke();
    }
    for (let at = 0; at < 9; at += 1) { wash(at, 0.06 + (at % 2) * 0.05); ctx.fillRect(((at * 5) % 12) * step, ((at * 7 + 1) % 12) * step, step, step); }
  } else if (art === 'dunes') {
    for (let at = 0; at < 6; at += 1) {
      const base = height * (0.5 + at * 0.09);
      wash(at, 0.05 + (at % 2) * 0.02);
      ctx.beginPath(); ctx.moveTo(0, height);
      for (let x = 0; x <= 24; x += 1) ctx.lineTo((width * x) / 24, base + Math.sin(x / 3.2 + at * 1.7) * height * 0.035);
      ctx.lineTo(width, height); ctx.closePath(); ctx.fill();
    }
    line(1, 0.12, 0.003); ctx.beginPath(); ctx.arc(width * 0.78, height * 0.16, unit * 0.07, 0, Math.PI * 2); ctx.stroke();
  } else if (art === 'arcs') {
    for (let at = 0; at < 8; at += 1) { line(at, 0.06 + (at % 2) * 0.04, 0.004 + (at % 3) * 0.006); ctx.beginPath(); ctx.arc(width * (at % 2 ? 1.1 : -0.1), height * (0.15 + at * 0.11), unit * (0.35 + at * 0.04), 0, Math.PI * 2); ctx.stroke(); }
    for (let at = 0; at < 4; at += 1) { wash(at + 1, 0.04); ctx.beginPath(); ctx.arc(width * 0.5, height * 1.25, unit * (0.3 + at * 0.09), 0, Math.PI * 2); ctx.fill(); }
  } else if (art === 'dots') {
    const step = unit / 16;
    for (let row = 0; row < 16; row += 1) {
      for (let column = (row % 2) * 2; column < 16; column += 4) {
        wash(row + column, 0.04 + ((row * 3 + column) % 5) * 0.025);
        ctx.beginPath(); ctx.arc(column * step + step / 2, row * step + step / 2, step * (0.12 + ((row + column) % 4) * 0.07), 0, Math.PI * 2); ctx.fill();
      }
    }
  } else paintScene(ctx, width, height, art, accent);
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
