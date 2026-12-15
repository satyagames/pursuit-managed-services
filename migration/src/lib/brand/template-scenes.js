// The starter looks' drawings (Prompt 57; redrawn for the Deloitte brand in Prompt 62): for each kind, one expression of the Deloitte circle
// system (visual guide pp. 62 to 71), laid out as data by `compositionOf` and painted by lib/brand/template-starters.js `paintArt`. Every drawing
// resolves with one full circle in Deloitte Green, placed to the right; the rest of it continues the circle's story to its left and below: strokes,
// concentric rings, dotted orbits, arcs cut from the circle (each in at most three pieces), and a sector's cue (a road, a skyline, a helix) in the
// same few inks. No two circles overlap (p. 71). Inks are roles, not colours: 'green' (Deloitte Green), 'accent' (the look's accent), 'white', and
// 'gradient' (the drawing's official gradient, p. 42); at most three in one drawing (p. 64). lib/brand/deloitte-brand-rules.js reads the same data,
// so the rules are checked without a pixel.
// The same picture every time: places are arithmetic on the picture's own width and height, never chance. Generic shapes only: no brand, logo,
// model, insignia, flag or person; no photo and no generated picture, music or sound (language guide pp. 10, 11). Plain JS; no DOM, no request.

const TAU = Math.PI * 2;
const PI = Math.PI;
const { sin, cos } = Math;

/** The full circle and its place: right of the middle; in a tall picture below the welcome words, in a wide one at mid height. */
function frame(w, h, size) {
  const portrait = h >= w;
  const r = (portrait ? 0.17 * w : 0.3 * h) * size;
  return { w, h, m: Math.min(w, h), r, portrait, x: portrait ? w - 1.25 * r - 0.03 * w : w - 1.45 * r, y: portrait ? 0.62 * h : 0.5 * h };
}

const circle = (x, y, r, ink, alpha, width = 0) => ({ type: 'circle', x, y, r, ...(width ? { stroke: ink, width } : { fill: ink }), alpha });
const dot = (x, y, r, ink, alpha) => ({ type: 'dot', x, y, r, fill: ink, alpha });
const arc = (x, y, r, from, to, ink, alpha, width) => ({ type: 'arc', x, y, r, from, to, stroke: ink, alpha, width });
const line = (points, ink, alpha, width, smooth = false) => ({ type: 'line', points, stroke: ink, alpha, width, ...(smooth ? { smooth } : {}) });
const shape = (points, ink, alpha) => ({ type: 'shape', points, fill: ink, alpha });
const box = (x, y, w, h, ink, alpha) => shape([x, y, x + w, y, x + w, y + h, x, y + h], ink, alpha);

/** The full circle, in Deloitte Green at full strength: a disc of it ('disc', and 'soft', the same with the white core its kind adds), a ring of it
 * ('ring', or 'fine' for a thin one), or a disc of the gradient inside a ring of it ('gradient'). */
const HERO = { disc: { fill: 'green' }, soft: { fill: 'green' }, ring: { stroke: 'green', width: 0.09 }, fine: { stroke: 'green', width: 0.04 }, gradient: { fill: 'gradient', stroke: 'green', width: 0.05 } };
const hero = (f, style) => ({ type: 'circle', x: f.x, y: f.y, r: f.r, alpha: 1, hero: true, ...HERO[style], ...(HERO[style].width ? { width: f.r * HERO[style].width } : {}) });
/** Rings around the full circle, `k` times its radius. */
const rings = (f, ks, inks, alpha, thick) => ks.map((k, at) => circle(f.x, f.y, f.r * k, inks[at % inks.length], alpha, f.r * thick));
/** An orbit of `n` dots around the full circle, `k` times its radius. */
const orbit = (f, k, n, size, ink, alpha, from = 0, span = TAU) =>
  Array.from({ length: n }, (_, at) => dot(f.x + cos(from + (span * at) / n) * f.r * k, f.y + sin(from + (span * at) / n) * f.r * k, f.r * size, ink, alpha));
/** Arcs cut from circles about the full circle, on its left (each `[k, from, to]`, angles as the canvas counts them). */
const arcs = (f, list, inks, alpha, thick) => list.map(([k, from, to], at) => arc(f.x, f.y, f.r * k, from * PI, to * PI, inks[at % inks.length], alpha, f.r * thick));
/** The lower-left field, where a sector's cue sits: a box of the picture (fractions of its width and height) as a point maker. */
const field = (f) => {
  const [left, top, right, bottom] = f.portrait ? [0.05, 0.77, 0.47, 0.95] : [0.05, 0.6, Math.max(0.3, (f.x - f.r * 2) / f.w), 0.92];
  return { at: (tx, ty) => [f.w * (left + (right - left) * tx), f.h * (top + (bottom - top) * ty)], width: f.w * (right - left), height: f.h * (bottom - top) };
};
const pts = (fld, list) => list.flatMap((value, at) => (at % 2 ? [] : fld.at(value, list[at + 1])));
const wave = (fld, y, amp, turns, shift = 0, from = 0, to = 1) => Array.from({ length: 17 }, (_, at) => {
  const t = from + ((to - from) * at) / 16;
  return fld.at(t, y + sin(t * turns * TAU + shift) * amp);
}).flat();

/** Where a look's glyph sits: upper left, clear of the logo plate and the words. */
function slot(f) {
  const [x, y, s] = f.portrait ? [0.14 * f.w, 0.24 * f.h, 0.1 * f.w] : [0.13 * f.w, 0.27 * f.h, 0.18 * f.h];
  return { x, y, s };
}
const inSlot = (f, element) => { const { x, y, s } = slot(f); return Math.abs(element.x - x) < s * 1.6 && Math.abs(element.y - y) < s * 1.6; };

/**
 * The glyphs (Prompt 62, the owner: "add more industry-relevant vector elements"): a small drawing of a thing from the industry or the sector,
 * in the glyph's ink ('icon', made white or the accent by compositionOf so the drawing keeps to three inks). Each is drawn in a box from -1 to 1
 * each way. Plain shapes only: no brand, logo, model or person.
 */
const GLYPHS = (() => {
  const W = 0.75; // a line's strength
  const F = 0.3; // a fill's
  return {
    // The six industries, for their three general looks each.
    consumer: (g) => [g.shape([-0.75, -0.3, 0.75, -0.3, 0.9, 1, -0.9, 1], F), g.line([-0.75, -0.3, 0.75, -0.3, 0.9, 1, -0.9, 1, -0.75, -0.3], W), g.arc(0, -0.3, 0.38, PI, TAU, W)],
    eri: (g) => [g.shape([-1, 1, -1, -0.1, -0.5, -0.5, -0.5, -0.1, 0, -0.5, 0, -0.1, 0.5, -0.5, 0.5, 1], F), g.line([-1, 1, -1, -0.1, -0.5, -0.5, -0.5, -0.1, 0, -0.5, 0, -0.1, 0.5, -0.5, 0.5, -1, 0.85, -1, 0.85, 1, -1, 1], W)],
    fs: (g) => [...[[-0.9, 0.3], [-0.4, 0], [0.1, -0.35], [0.6, -0.7]].map(([x, top]) => g.shape([x, 1, x + 0.35, 1, x + 0.35, top, x, top], F + 0.15)), g.line([-1, 0.05, -0.25, -0.4, 0.2, -0.6, 0.95, -1], W), g.line([0.65, -1, 0.95, -1, 0.95, -0.7], W)],
    gps: (g) => [g.arc(0, -0.25, 0.5, PI, TAU, W), g.line([-0.9, -0.25, 0.9, -0.25], W), ...[-0.7, -0.35, 0, 0.35, 0.7].map((x) => g.line([x, -0.1, x, 0.75], W)), g.line([-1, 0.85, 1, 0.85], W), g.line([0, -0.75, 0, -1], W)],
    lshc: (g) => [g.shape([-0.3, -1, 0.3, -1, 0.3, -0.3, 1, -0.3, 1, 0.3, 0.3, 0.3, 0.3, 1, -0.3, 1, -0.3, 0.3, -1, 0.3, -1, -0.3, -0.3, -0.3], F), g.line([-0.3, -1, 0.3, -1, 0.3, -0.3, 1, -0.3, 1, 0.3, 0.3, 0.3, 0.3, 1, -0.3, 1, -0.3, 0.3, -1, 0.3, -1, -0.3, -0.3, -0.3, -0.3, -1], W)],
    tmt: (g) => [g.line([-0.8, 0.6, -0.2, -0.3, 0.6, 0.1, 0.8, -0.8], W), g.line([-0.2, -0.3, -0.7, -0.85], W), g.line([0.6, 0.1, 0.2, 0.9], W), ...[[-0.8, 0.6], [-0.2, -0.3], [0.6, 0.1], [0.8, -0.8], [-0.7, -0.85], [0.2, 0.9]].map(([x, y]) => g.dot(x, y, 0.13, 0.95))],
    // The sectors.
    automotive: (g) => [g.shape([-1, 0.3, -1, 0, -0.6, -0.08, -0.32, -0.45, 0.4, -0.45, 0.72, -0.08, 1, 0, 1, 0.3], F), g.line([-1, 0.3, -1, 0, -0.6, -0.08, -0.32, -0.45, 0.4, -0.45, 0.72, -0.08, 1, 0, 1, 0.3, -1, 0.3], W), g.line([-0.55, -0.08, 0.72, -0.08], W), g.dot(-0.55, 0.38, 0.22, 0.9), g.dot(0.55, 0.38, 0.22, 0.9)],
    retail: (g) => [g.shape([-1, -0.5, 0.35, -0.5, 1, 0, 0.35, 0.5, -1, 0.5], F), g.line([-1, -0.5, 0.35, -0.5, 1, 0, 0.35, 0.5, -1, 0.5, -1, -0.5], W), g.dot(0.42, 0, 0.12, 0.9), g.line([-0.7, -0.15, -0.1, -0.15], W), g.line([-0.7, 0.15, -0.3, 0.15], W)],
    hospitality: (g) => [g.arc(0, 0.4, 0.8, PI, TAU, W), g.shape(g.half(0, 0.4, 0.8), F), g.line([-1, 0.5, 1, 0.5], W), g.dot(0, -0.58, 0.1, 0.9), g.line([-0.8, 0.75, 0.8, 0.75], W)],
    transport: (g) => { const plane = [0, -1, 0.12, -0.6, 0.12, -0.15, 1, 0.25, 1, 0.42, 0.12, 0.18, 0.1, 0.7, 0.4, 0.88, 0.4, 1, 0, 0.9, -0.4, 1, -0.4, 0.88, -0.1, 0.7, -0.12, 0.18, -1, 0.42, -1, 0.25, -0.12, -0.15, -0.12, -0.6]; return [g.shape(plane, F + 0.2), g.line([...plane, 0, -1], W)]; },
    'consumer-products': (g) => { const bottle = [-0.25, -1, 0.25, -1, 0.25, -0.6, 0.5, -0.3, 0.5, 1, -0.5, 1, -0.5, -0.3, -0.25, -0.6]; return [g.line([...bottle, -0.25, -1], W), g.shape([-0.5, 0, 0.5, 0, 0.5, 0.55, -0.5, 0.55], F + 0.2), g.line([0.7, 1, 0.7, 0.1, 1, 0.1, 1, 1], W)]; },
    energy: (g) => [g.line([0, 1, 0, -0.25], W), ...[-PI / 2, PI / 6, (5 * PI) / 6].map((a) => g.line([0, -0.25, cos(a) * 0.85, -0.25 + sin(a) * 0.85], W)), g.dot(0, -0.25, 0.1, 0.95), g.line([-0.6, 1, 0.6, 1], W)],
    manufacturing: (g) => [g.ring(0, 0, 0.55, W), g.dot(0, 0, 0.18, 0.9), ...Array.from({ length: 8 }, (_, at) => { const a = (at / 8) * TAU; return g.line([cos(a) * 0.62, sin(a) * 0.62, cos(a) * 0.92, sin(a) * 0.92], W); })],
    mining: (g) => [g.shape([-1, -0.4, 1, -0.4, 0.7, 0.45, -0.7, 0.45], F), g.line([-1, -0.4, 1, -0.4, 0.7, 0.45, -0.7, 0.45, -1, -0.4], W), g.dot(-0.45, 0.72, 0.2, 0.9), g.dot(0.45, 0.72, 0.2, 0.9), g.line([-0.6, -0.4, -0.3, -0.75, 0.1, -0.6, 0.4, -0.85, 0.65, -0.4], W)],
    utilities: (g) => [g.shape([-0.45, -1, -0.05, -0.25, -0.3, -0.25, 0.05, 0.55, -0.1, -0.05, 0.15, -0.05, -0.2, -1], F + 0.25), g.line([0.65, -0.5, 0.95, 0.1, 0.95, 0.4, 0.65, 0.7, 0.35, 0.4, 0.35, 0.1, 0.65, -0.5], W), g.line([-1, 1, 1, 1], W)],
    chemicals: (g) => [g.line([-0.25, -1, 0.25, -1, 0.25, -0.35, 0.85, 0.9, -0.85, 0.9, -0.25, -0.35, -0.25, -1], W), g.shape([-0.55, 0.3, 0.55, 0.3, 0.85, 0.9, -0.85, 0.9], F + 0.15), g.dot(-0.1, 0.05, 0.08, 0.9), g.dot(0.12, -0.2, 0.06, 0.9)],
    banking: (g) => [g.shape([-1, -0.45, 0, -1, 1, -0.45], F), g.line([-1, -0.45, 0, -1, 1, -0.45, -1, -0.45], W), ...[-0.7, -0.25, 0.25, 0.7].map((x) => g.line([x, -0.3, x, 0.7], W)), g.line([-1, 0.82, 1, 0.82], W), g.line([-0.85, 0.98, 0.85, 0.98], W)],
    insurance: (g) => { const canopy = [-1, 0, -0.9, -0.45, -0.55, -0.82, 0, -1, 0.55, -0.82, 0.9, -0.45, 1, 0, 0.66, -0.12, 0.33, 0, 0, -0.12, -0.33, 0, -0.66, -0.12]; return [g.shape(canopy, F), g.line([...canopy, -1, 0], W), g.line([0, -0.1, 0, 0.75], W), g.arc(-0.18, 0.75, 0.18, 0, PI, W)]; },
    'investment-management': (g) => [...[[-0.8, 0.2, 0.7, 0.4, 0.9], [-0.3, -0.1, 0.4, 0.1, 0.6], [0.2, -0.5, 0.1, -0.3, 0.3], [0.7, -0.95, -0.3, -0.7, 0]].flatMap(([x, top, a, b, bottom]) => [g.line([x, top, x, bottom], W), g.shape([x - 0.15, a, x + 0.15, a, x + 0.15, b, x - 0.15, b], F + 0.3)])],
    'real-estate': (g) => [g.line([-1, 0, 0, -0.9, 1, 0], W), g.shape([-0.75, -0.1, 0.75, -0.1, 0.75, 1, -0.75, 1], F), g.line([-0.75, -0.1, -0.75, 1, 0.75, 1, 0.75, -0.1], W), g.line([-0.2, 1, -0.2, 0.45, 0.2, 0.45, 0.2, 1], W), g.line([0.4, -0.65, 0.4, -0.95, 0.6, -0.95, 0.6, -0.45], W)],
    defence: (g) => { const shield = [0, -1, 0.85, -0.65, 0.75, 0.3, 0, 1, -0.75, 0.3, -0.85, -0.65]; return [g.shape(shield, F), g.line([...shield, 0, -1], W), g.line([-0.45, -0.1, 0, 0.3, 0.45, -0.1], W), g.line([-0.45, -0.45, 0, -0.05, 0.45, -0.45], W)]; },
    justice: (g) => [g.shape([-0.95, -0.55, -0.35, -1.05, 0.05, -0.6, -0.55, -0.1], F + 0.2), g.line([-0.95, -0.55, -0.35, -1.05, 0.05, -0.6, -0.55, -0.1, -0.95, -0.55], W), g.line([-0.25, -0.35, 0.75, 0.65], W), g.line([-0.9, 0.8, 0.3, 0.8, 0.3, 1, -0.9, 1, -0.9, 0.8], W)],
    'healthcare-services': (g) => { const heart = [0, 1, -0.9, 0.05, -0.95, -0.45, -0.7, -0.85, -0.3, -0.9, 0, -0.55, 0.3, -0.9, 0.7, -0.85, 0.95, -0.45, 0.9, 0.05]; return [g.shape(heart, F), g.line([...heart, 0, 1], W), g.line([-0.7, -0.15, -0.3, -0.15, -0.15, -0.45, 0.05, 0.2, 0.2, -0.15, 0.7, -0.15], W)]; },
    'public-infrastructure': (g) => [g.shape([-0.7, -1, 0.7, -1, 0.8, 0.55, -0.8, 0.55], F), g.line([-0.7, -1, 0.7, -1, 0.8, 0.55, -0.8, 0.55, -0.7, -1], W), g.line([-0.55, -0.75, 0.55, -0.75, 0.6, -0.15, -0.6, -0.15, -0.55, -0.75], W), g.dot(-0.45, 0.25, 0.1, 0.95), g.dot(0.45, 0.25, 0.1, 0.95), g.line([-0.6, 0.55, -0.95, 1], W), g.line([0.6, 0.55, 0.95, 1], W)],
    pharmaceuticals: (g) => { const pill = Array.from({ length: 20 }, (_, at) => { const a = (at / 20) * TAU; const x = cos(a) * 0.35 + (cos(a) > 0 ? 0.55 : -0.55); const y = sin(a) * 0.35; return [x * 0.85 - y * 0.5, x * 0.5 + y * 0.85]; }).flat(); return [g.line([...pill, pill[0], pill[1]], W), g.shape(pill.slice(0, 20).concat([0, 0]), F + 0.2), g.line([-0.17, 0.3, 0.17, -0.3], W)]; },
    'medical-technology': (g) => [g.line([-1, -0.85, 1, -0.85, 1, 0.5, -1, 0.5, -1, -0.85], W), g.shape([-1, -0.85, 1, -0.85, 1, 0.5, -1, 0.5], F - 0.15), g.line([-0.8, -0.15, -0.35, -0.15, -0.2, -0.6, 0, 0.3, 0.15, -0.15, 0.8, -0.15], W), g.line([0, 0.5, 0, 0.85], W), g.line([-0.45, 0.95, 0.45, 0.95], W)],
    'healthcare-providers': (g) => [g.shape([-0.9, -0.55, 0.9, -0.55, 0.9, 1, -0.9, 1], F), g.line([-0.9, -0.55, 0.9, -0.55, 0.9, 1, -0.9, 1, -0.9, -0.55], W), g.shape([-0.1, -1, 0.1, -1, 0.1, -0.85, 0.25, -0.85, 0.25, -0.65, 0.1, -0.65, 0.1, -0.55, -0.1, -0.55, -0.1, -0.65, -0.25, -0.65, -0.25, -0.85, -0.1, -0.85], 0.9), ...[-0.55, 0.35].flatMap((x) => [g.line([x, -0.25, x + 0.2, -0.25, x + 0.2, 0.05, x, 0.05, x, -0.25], W), g.line([x, 0.3, x + 0.2, 0.3, x + 0.2, 0.6, x, 0.6, x, 0.3], W)]), g.line([-0.18, 1, -0.18, 0.55, 0.18, 0.55, 0.18, 1], W)],
    tech: (g) => [g.line([-0.6, -0.6, 0.6, -0.6, 0.6, 0.6, -0.6, 0.6, -0.6, -0.6], W), g.shape([-0.3, -0.3, 0.3, -0.3, 0.3, 0.3, -0.3, 0.3], F + 0.3), ...[-0.35, 0, 0.35].flatMap((t) => [g.line([t, -0.6, t, -0.95], W), g.line([t, 0.6, t, 0.95], W), g.line([-0.6, t, -0.95, t], W), g.line([0.6, t, 0.95, t], W)])],
    entertainment: (g) => [g.shape([-1, -0.25, 1, -0.25, 1, 0.95, -1, 0.95], F), g.line([-1, -0.25, 1, -0.25, 1, 0.95, -1, 0.95, -1, -0.25], W), g.line([-1, -0.4, 0.9, -0.95, 0.95, -0.75, -0.95, -0.25], W), ...[-0.6, -0.15, 0.3].map((x) => g.line([x, -0.4 - (x + 1) * 0.28, x + 0.2, -0.3 - (x + 1.2) * 0.28], W)), g.shape([-0.2, 0.1, 0.3, 0.35, -0.2, 0.6], 0.8)],
    telecom: (g) => [g.line([-0.75, -0.6, -0.05, -0.6, -0.05, 1, -0.75, 1, -0.75, -0.6], W), g.shape([-0.65, -0.45, -0.15, -0.45, -0.15, 0.75, -0.65, 0.75], F), ...[0.45, 0.75, 1.05].map((r) => g.arc(-0.05, -0.6, r, -0.45 * PI, -0.05 * PI, W))],
    'digital-media': (g) => [g.line([-1, -0.8, 1, -0.8, 1, 0.8, -1, 0.8, -1, -0.8], W), g.shape([-0.85, 0.65, -0.3, -0.05, 0.05, 0.35, 0.35, 0.05, 0.85, 0.65], F + 0.25), g.dot(0.45, -0.4, 0.15, 0.9)],
  };
})();

/** The pen a glyph draws with, at its slot: points in its box from -1 to 1. */
function pen(f) {
  const { x: cx, y: cy, s } = slot(f);
  const P = (list) => list.map((value, at) => (at % 2 ? cy + value * s : cx + value * s));
  const width = Math.max(1, s * 0.07);
  return {
    line: (list, alpha) => line(P(list), 'icon', alpha, width),
    shape: (list, alpha) => shape(P(list), 'icon', alpha),
    dot: (x, y, r, alpha) => dot(cx + x * s, cy + y * s, r * s, 'icon', alpha),
    ring: (x, y, r, alpha) => circle(cx + x * s, cy + y * s, r * s, 'icon', alpha, width),
    arc: (x, y, r, from, to, alpha) => arc(cx + x * s, cy + y * s, r * s, from, to, 'icon', alpha, width),
    /** The points of a half circle's upper half, as a shape's outline. */
    half: (x, y, r) => Array.from({ length: 13 }, (_, at) => [x + cos(PI + (PI * at) / 12) * r, y + sin(PI + (PI * at) / 12) * r]).flat(),
  };
}

/** Each kind: its official gradient (G1, G2 or G3, visual guide p. 42), the size of its full circle, and its drawing. Each industry has one way
 * with the full circle, so its looks read as siblings: Consumer a warm gradient disc, generous; Energy, Resources & Industrials a ring in rings;
 * Financial Services a fine ring in a dotted orbit; Government & Public Services a clean disc in even rings; Life Sciences & Health Care a soft disc
 * with a white core; Technology, Media & Telecom a blue-green gradient disc in dotted orbits. The six generic kinds are shared across industries. */
const KINDS = {
  // The six generic kinds (Prompt 54), redrawn.
  bands: { gradient: 'G2', size: 1, draw: (f) => [hero(f, 'gradient'), ...arcs(f, [[1.4, 0.6, 1.4]], ['accent'], 0.4, 0.03),
    ...Array.from({ length: 7 }, (_, at) => { const x = f.w * (at * 0.075 - 0.12); const top = f.h * (f.portrait ? 0.4 : 0.48); return line([x, f.h, x + (f.h - top) * 0.5, top], 'accent', at % 2 ? 0.25 : 0.5, f.m * (at % 2 ? 0.008 : 0.03)); })
      .filter((_, at) => at < 5)] },
  rings: { gradient: 'G1', size: 1, draw: (f) => [hero(f, 'ring'), circle(f.x, f.y, f.r * 0.6, 'accent', 0.45), ...rings(f, [1.3, 1.65, 2.05, 2.5, 3], ['white', 'accent'], 0.35, 0.025)] },
  lattice: { gradient: 'G1', size: 1, draw: (f) => {
    const step = f.m * 0.09;
    const across = Math.floor((f.x - f.r * 1.3) / step);
    const down = Math.ceil(f.h / step);
    return [hero(f, 'gradient'), ...Array.from({ length: across }, (_, at) => line([step * (at + 0.5), 0, step * (at + 0.5), f.h], 'accent', 0.16, f.m * 0.003)),
      ...Array.from({ length: down }, (_, at) => line([0, step * (at + 0.5), step * (across - 0.5), step * (at + 0.5)], 'accent', 0.16, f.m * 0.003)),
      ...Array.from({ length: across * down }, (_, at) => [at % across, Math.floor(at / across)]).filter(([c, r]) => (c * 7 + r * 3) % 5 === 0)
        .map(([c, r]) => dot(step * (c + 0.5), step * (r + 0.5), f.m * 0.016, 'accent', 0.8)).filter((d) => !(d.x > f.w * 0.25 && d.x < f.w * 0.75 && d.y > f.h * 0.38 && d.y < f.h * 0.58) && !inSlot(f, d))];
  } },
  dunes: { gradient: 'G2', size: 1, draw: (f) => {
    const fld = { at: (tx, ty) => [f.w * tx, f.h * (f.portrait ? 0.8 + 0.18 * ty : 0.74 + 0.24 * ty)] };
    return [hero(f, 'disc'), circle(f.x, f.y, f.r * 1.3, 'white', 0.3, f.r * 0.02), ...[0, 1, 2, 3, 4].map((at) => line(wave(fld, at / 4, 0.1, 1.2, at * 1.7), at % 2 ? 'white' : 'accent', at % 2 ? 0.3 : 0.6, f.m * (at % 2 ? 0.006 : 0.012), true))];
  } },
  arcs: { gradient: 'G1', size: 1, draw: (f) => [hero(f, 'disc'), ...arcs(f, [[1.4, 0.55, 1.45], [1.85, 0.6, 1.4], [2.35, 0.62, 1.35], [2.9, 0.65, 1.3]], ['accent', 'white'], 0.55, 0.04)] },
  dots: { gradient: 'G3', size: 1, draw: (f) => [hero(f, 'disc'), ...orbit(f, 1.4, 20, 0.05, 'accent', 0.85), ...orbit(f, 1.85, 30, 0.035, 'white', 0.5, 0.1), ...orbit(f, 2.35, 30, 0.025, 'accent', 0.4, -0.35 * PI, 1.35 * PI)] },

  // Consumer: warm and generous; the warm gradient disc, big, with wide sweeps.
  automotive: { gradient: 'G2', size: 1.12, draw: (f) => {
    const vanish = [f.x - f.r * 1.6, f.y + f.r * 0.3];
    const base = f.portrait ? f.h : f.h * 1.02;
    const lane = (s, t) => [0.26 * f.w + (vanish[0] - 0.26 * f.w) * t + s * (1 - t) * f.w * 0.3, base + (vanish[1] - base) * t];
    return [hero(f, 'gradient'), ...arcs(f, [[1.35, 0.55, 1.45]], ['accent'], 0.5, 0.03), line([...lane(-1, 0), ...lane(-1, 1)], 'accent', 0.6, f.m * 0.012), line([...lane(1, 0), ...lane(1, 1)], 'accent', 0.6, f.m * 0.012),
      ...[0, 1, 2, 3].map((at) => line([...lane(0, 0.08 + at * 0.22), ...lane(0, 0.17 + at * 0.22)], 'accent', 0.85, f.m * (0.014 - at * 0.003)))];
  } },
  retail: { gradient: 'G2', size: 1.12, draw: (f) => {
    const fld = field(f);
    return [hero(f, 'gradient'), ...arcs(f, [[1.3, 0.55, 1.35], [1.6, 0.6, 1.3]], ['accent'], 0.6, 0.05),
      ...Array.from({ length: 8 }, (_, at) => dot(...fld.at(at / 7, 0.8), f.m * 0.022, 'accent', at % 2 ? 0.45 : 0.85)), line(pts(fld, [0, 1, 1, 1]), 'accent', 0.5, f.m * 0.006)];
  } },
  hospitality: { gradient: 'G2', size: 1.12, draw: (f) => {
    const fld = field(f);
    return [hero(f, 'gradient'), circle(f.x, f.y, f.r * 0.55, 'accent', 0.4), circle(f.x, f.y, f.r * 1.3, 'accent', 0.5, f.r * 0.03),
      ...[0, 1, 2, 3, 4].map((at) => line(pts(fld, [0, at / 4, 0.55 + (at % 3) * 0.2, at / 4]), 'accent', 0.7 - at * 0.1, f.m * 0.008))];
  } },
  transport: { gradient: 'G2', size: 1.12, draw: (f) => {
    const fld = field(f);
    const a = [0, 0.2, 0.3, 0.2, 0.5, 0.55, 0.8, 0.55, 1, 0.3];
    const b = [0.1, 1, 0.1, 0.7, 0.35, 0.45, 0.6, 0.9, 1, 0.9];
    return [hero(f, 'gradient'), ...arcs(f, [[1.4, 0.6, 1.4]], ['accent'], 0.5, 0.03), line(pts(fld, a), 'accent', 0.75, f.m * 0.012), line(pts(fld, b), 'accent', 0.5, f.m * 0.008),
      ...[[0.3, 0.2], [0.5, 0.55], [0.8, 0.55], [0.1, 0.7], [0.6, 0.9]].map(([x, y]) => dot(...fld.at(x, y), f.m * 0.016, 'accent', 0.95))];
  } },
  'consumer-products': { gradient: 'G2', size: 1.12, draw: (f) => {
    const fld = field(f);
    const packs = [];
    [0.3, 0.65, 1].forEach((y, row) => { for (let at = 0; at < 7; at += 1) { const [x, base] = fld.at(at / 7 + 0.02, y); const tall = fld.height * (0.12 + ((at * 3 + row) % 4) * 0.04); if ((at + row) % 3) packs.push(box(x, base - tall, fld.width * 0.08, tall, 'accent', 0.45 + ((at + row) % 2) * 0.3)); } });
    return [hero(f, 'gradient'), ...arcs(f, [[1.4, 0.6, 1.4]], ['accent'], 0.5, 0.03), ...[0.3, 0.65, 1].map((y) => line(pts(fld, [0, y, 1, y]), 'accent', 0.5, f.m * 0.006)), ...packs];
  } },

  // Energy, Resources & Industrials: sturdy and calm; a ring in rings, strata and flow strokes.
  energy: { gradient: 'G2', size: 1, draw: (f) => [hero(f, 'ring'), circle(f.x, f.y, f.r * 0.62, 'accent', 0.5),
    ...Array.from({ length: 16 }, (_, at) => { const a = (at / 16) * TAU; return line([f.x + cos(a) * f.r * 1.22, f.y + sin(a) * f.r * 1.22, f.x + cos(a) * f.r * (at % 2 ? 1.4 : 1.55), f.y + sin(a) * f.r * (at % 2 ? 1.4 : 1.55)], 'white', 0.55, f.r * 0.04); }),
    ...[0, 1, 2].map((at) => line(wave(field(f), 0.2 + at * 0.3, 0.07, 1, at, 0, 1), 'accent', 0.7 - at * 0.15, f.m * 0.01, true))] },
  manufacturing: { gradient: 'G1', size: 1, draw: (f) => {
    const fld = field(f);
    return [hero(f, 'ring'), circle(f.x, f.y, f.r * 0.42, 'white', 0.3), ...rings(f, [1.3, 1.6], ['white'], 0.3, 0.025),
      ...Array.from({ length: 12 }, (_, at) => { const a = (at / 12) * TAU; return line([f.x + cos(a) * f.r * 0.58, f.y + sin(a) * f.r * 0.58, f.x + cos(a) * f.r * 0.8, f.y + sin(a) * f.r * 0.8], 'accent', 0.8, f.r * 0.06); }),
      line(pts(fld, [0, 0.3, 0.15, 0, 0.3, 0.3, 0.45, 0, 0.6, 0.3, 0.75, 0, 0.9, 0.3, 1, 0.3]), 'accent', 0.7, f.m * 0.009),
      ...[0.55, 0.78, 1].map((y) => line(pts(fld, [0, y, 1, y]), 'white', 0.4, f.m * 0.006))];
  } },
  mining: { gradient: 'G1', size: 1, draw: (f) => {
    const fld = { at: (tx, ty) => [(f.x - f.r * 1.75) * tx, f.h * (f.portrait ? 0.66 + 0.32 * ty : 0.5 + 0.45 * ty)] };
    return [hero(f, 'ring'), circle(f.x, f.y, f.r * 0.5, 'accent', 0.45), ...rings(f, [1.3, 1.6], ['white'], 0.3, 0.025),
      ...Array.from({ length: 8 }, (_, at) => line(wave(fld, at / 7, 0.025, 0.8, at * 0.9), at === 4 ? 'accent' : 'white', at === 4 ? 0.85 : 0.32, f.m * (at === 4 ? 0.016 : 0.006), true))];
  } },
  utilities: { gradient: 'G3', size: 1, draw: (f) => {
    const fld = field(f);
    const poles = [0.08, 0.5, 0.92].map((x) => line(pts(fld, [x, 1, x, 0, x - 0.07, 0.1, x + 0.07, 0.1]), 'white', 0.6, f.m * 0.006));
    return [hero(f, 'ring'), circle(f.x, f.y, f.r * 0.55, 'accent', 0.45), ...rings(f, [1.3, 1.6], ['white'], 0.3, 0.025), ...poles,
      line(pts(fld, [0.01, 0.1, 0.29, 0.32, 0.5, 0.1, 0.71, 0.32, 0.99, 0.1]), 'accent', 0.7, f.m * 0.006, true), line(wave(fld, 0.75, 0.05, 3, 0), 'accent', 0.6, f.m * 0.008, true)];
  } },
  chemicals: { gradient: 'G3', size: 1, draw: (f) => {
    const fld = field(f);
    const hexagon = (cx, cy, s) => Array.from({ length: 6 }, (_, at) => fld.at(cx + cos((at * TAU) / 6) * s, cy + sin((at * TAU) / 6) * s * (fld.width / fld.height)));
    const one = hexagon(0.3, 0.5, 0.16);
    const two = hexagon(0.7, 0.5, 0.16);
    return [hero(f, 'ring'), circle(f.x, f.y, f.r * 0.5, 'accent', 0.45), ...rings(f, [1.3, 1.6], ['white'], 0.3, 0.025),
      line([...one.flat(), ...one[0]], 'white', 0.6, f.m * 0.006), line([...two.flat(), ...two[0]], 'white', 0.6, f.m * 0.006), line([...one[0], ...two[3]], 'white', 0.6, f.m * 0.006),
      ...[...one, ...two].map(([x, y]) => dot(x, y, f.m * 0.015, 'accent', 0.9))];
  } },

  // Financial Services: trust and precision; a fine ring in a dotted orbit, rising lines.
  banking: { gradient: 'G3', size: 0.95, draw: (f) => {
    const fld = field(f);
    return [hero(f, 'fine'), circle(f.x, f.y, f.r * 0.7, 'accent', 0.25), ...orbit(f, 1.35, 28, 0.03, 'accent', 0.7), line(pts(fld, [0, 0.1, 1, 0.1]), 'white', 0.6, f.m * 0.009), line(pts(fld, [0, 1, 1, 1]), 'white', 0.6, f.m * 0.009),
      ...[0.1, 0.3, 0.5, 0.7, 0.9].flatMap((x) => [line(pts(fld, [x - 0.04, 0.2, x - 0.04, 0.92]), 'white', 0.45, f.m * 0.005), line(pts(fld, [x + 0.04, 0.2, x + 0.04, 0.92]), 'white', 0.45, f.m * 0.005)])];
  } },
  insurance: { gradient: 'G3', size: 0.95, draw: (f) => {
    const fld = field(f);
    return [hero(f, 'fine'), circle(f.x, f.y, f.r * 0.7, 'white', 0.2), ...orbit(f, 1.35, 28, 0.03, 'white', 0.6), ...arcs(f, [[1.75, 1, 1.75]], ['accent'], 0.75, 0.06),
      ...[0.4, 0.7, 1].map((y, at) => line(wave(fld, y, 0.05, 2.5, at), 'white', 0.55 - at * 0.1, f.m * 0.007, true))];
  } },
  'investment-management': { gradient: 'G3', size: 0.95, draw: (f) => {
    const end = [f.x - f.r * 1.6, f.y + f.r * 0.05];
    const start = f.portrait ? [0.04 * f.w, 0.95 * f.h] : [0.05 * f.w, 0.9 * f.h];
    const steps = [0, 0.22, 0.38, 0.55, 0.72, 1].map((t, at) => [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t + (at % 2 ? 0.05 : -0.01) * f.h * (at < 5 ? 1 : 0)]);
    return [hero(f, 'fine'), circle(f.x, f.y, f.r * 0.7, 'white', 0.2), ...orbit(f, 1.35, 28, 0.03, 'white', 0.6), line(steps.flat(), 'accent', 0.85, f.m * 0.01), ...steps.map(([x, y]) => dot(x, y, f.m * 0.014, 'accent', 1))];
  } },
  'real-estate': { gradient: 'G2', size: 0.95, draw: (f) => {
    const fld = field(f);
    const towers = [0.35, 0.6, 0.45, 0.85, 0.5, 0.7, 0.3, 0.55];
    return [hero(f, 'fine'), circle(f.x, f.y, f.r * 0.7, 'white', 0.2), ...orbit(f, 1.35, 28, 0.03, 'accent', 0.6),
      ...towers.map((tall, at) => box(...fld.at(at / 8, 1 - tall), fld.width * 0.1, fld.height * tall, 'white', 0.25 + (at % 3) * 0.1)), line(pts(fld, [0, 1, 1.05, 1]), 'accent', 0.8, f.m * 0.008)];
  } },

  // Government & Public Services: civic and steady; a clean disc in even rings.
  defence: { gradient: 'G1', size: 1, draw: (f) => [hero(f, 'ring'), ...rings(f, [0.33, 0.66, 1.3, 1.65, 2], ['white'], 0.4, 0.025),
    line([f.x, f.y, f.x + cos(-2.2) * f.r * 0.92, f.y + sin(-2.2) * f.r * 0.92], 'accent', 0.9, f.r * 0.05),
    ...[[0.5, 2.6], [0.5, 4.1], [1.475, 2.9], [1.475, 3.7], [1.825, 3.3]].map(([k, a]) => dot(f.x + cos(a) * f.r * k, f.y + sin(a) * f.r * k, f.r * 0.07, 'accent', 0.9))] },
  justice: { gradient: 'G1', size: 1, draw: (f) => {
    const fld = field(f);
    const pan = (x) => { const [cx, cy] = fld.at(x, 0.55); return arc(cx, cy, fld.width * 0.11, 0, PI, 'accent', 0.85, f.m * 0.008); };
    return [hero(f, 'disc'), ...rings(f, [1.3, 1.6], ['white'], 0.35, 0.025), line(pts(fld, [0.5, 0.05, 0.5, 1]), 'white', 0.6, f.m * 0.009), line(pts(fld, [0.15, 0.15, 0.85, 0.15]), 'white', 0.6, f.m * 0.009), line(pts(fld, [0.3, 1, 0.7, 1]), 'white', 0.6, f.m * 0.009),
      line(pts(fld, [0.15, 0.15, 0.04, 0.55]), 'white', 0.4, f.m * 0.004), line(pts(fld, [0.15, 0.15, 0.26, 0.55]), 'white', 0.4, f.m * 0.004),
      line(pts(fld, [0.85, 0.15, 0.74, 0.55]), 'white', 0.4, f.m * 0.004), line(pts(fld, [0.85, 0.15, 0.96, 0.55]), 'white', 0.4, f.m * 0.004), pan(0.15), pan(0.85)];
  } },
  'healthcare-services': { gradient: 'G1', size: 1, draw: (f) => {
    const fld = field(f);
    return [hero(f, 'disc'), ...rings(f, [1.3, 1.6], ['white'], 0.35, 0.025),
      line(pts(fld, [0, 0.6, 0.3, 0.6, 0.36, 0.45, 0.42, 0.6, 0.48, 0.6, 0.53, 0.78, 0.6, 0.05, 0.67, 0.98, 0.72, 0.6, 1.05, 0.6]), 'accent', 0.9, f.m * 0.011),
      ...[0.25, 0.95].map((y) => line(pts(fld, [0, y, 1, y]), 'white', 0.3, f.m * 0.004))];
  } },
  'public-infrastructure': { gradient: 'G3', size: 1, draw: (f) => {
    const fld = field(f);
    const [cx] = fld.at(0.5, 0);
    const deck = fld.at(0, 0.85)[1];
    const span = fld.width * 0.62;
    const cy = deck + span * 0.55;
    const hangers = [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].map((t) => { const x = cx + t * span * 0.95; const top = cy - Math.sqrt(Math.max(0, span * span - (x - cx) ** 2)); return line([x, top, x, deck], 'white', 0.5, f.m * 0.005); });
    return [hero(f, 'disc'), ...rings(f, [1.3, 1.6], ['white'], 0.35, 0.025), arc(cx, cy, span, 1.2 * PI, 1.8 * PI, 'accent', 0.85, f.m * 0.012), ...hangers, line(pts(fld, [-0.1, 0.85, 1.1, 0.85]), 'accent', 0.75, f.m * 0.01)];
  } },

  // Life Sciences & Health Care: clean and human; a soft disc with a white core, helix strokes.
  pharmaceuticals: { gradient: 'G3', size: 1, draw: (f) => {
    const [x0, y0] = f.portrait ? [0.04 * f.w, 0.97 * f.h] : [0.04 * f.w, 0.92 * f.h];
    const [x1, y1] = [f.x - f.r * 1.4, f.y + f.r * 0.35];
    const along = (t, side) => { const nx = -(y1 - y0); const ny = x1 - x0; const len = Math.hypot(nx, ny); const s = sin(t * 3 * TAU + side * PI) * f.m * 0.06; return [x0 + (x1 - x0) * t + (nx / len) * s, y0 + (y1 - y0) * t + (ny / len) * s]; };
    const strand = (side) => Array.from({ length: 41 }, (_, at) => along(at / 40, side)).flat();
    return [hero(f, 'soft'), circle(f.x, f.y, f.r * 0.45, 'white', 0.45), line(strand(0), 'accent', 0.85, f.m * 0.009, true), line(strand(1), 'white', 0.55, f.m * 0.009, true),
      ...Array.from({ length: 12 }, (_, at) => line([...along((at + 0.5) / 12, 0), ...along((at + 0.5) / 12, 1)], 'white', 0.35, f.m * 0.004))];
  } },
  'medical-technology': { gradient: 'G3', size: 1, draw: (f) => {
    const fld = field(f);
    return [hero(f, 'soft'), circle(f.x, f.y, f.r * 0.45, 'white', 0.45), ...arcs(f, [[1.3, 0.75, 1.25], [1.6, 0.78, 1.22], [1.9, 0.8, 1.2]], ['accent', 'white'], 0.65, 0.04),
      line(pts(fld, [0, 0.6, 0.25, 0.6, 0.32, 0.25, 0.4, 0.95, 0.48, 0.6, 1, 0.6]), 'accent', 0.85, f.m * 0.01)];
  } },
  'healthcare-providers': { gradient: 'G1', size: 1, draw: (f) => {
    const fld = field(f);
    const [px, py] = fld.at(0.3, 0.5);
    const s = Math.min(fld.width, fld.height) * 0.32;
    return [hero(f, 'soft'), circle(f.x, f.y, f.r * 0.45, 'white', 0.45), ...orbit(f, 1.4, 18, 0.045, 'accent', 0.75),
      line([px - s, py, px + s, py], 'accent', 0.85, s * 0.4), line([px, py - s, px, py + s], 'accent', 0.85, s * 0.4), line(pts(fld, [0.6, 0.5, 1, 0.5]), 'white', 0.4, f.m * 0.006)];
  } },

  // Technology, Media & Telecom: modern and high-contrast; a blue-green gradient disc in dotted orbits, signal strokes.
  tech: { gradient: 'G3', size: 1.05, draw: (f) => {
    const fld = field(f);
    const traces = [[0, 0.1, 0.4, 0.1, 0.5, 0.25, 0.9, 0.25], [0, 0.4, 0.25, 0.4, 0.35, 0.55, 0.75, 0.55], [0, 0.7, 0.55, 0.7, 0.65, 0.85, 0.95, 0.85], [0.15, 1, 0.15, 0.85, 0.3, 0.85]];
    return [hero(f, 'gradient'), ...orbit(f, 1.35, 24, 0.035, 'accent', 0.7), ...traces.map((one) => line(pts(fld, one), 'accent', 0.75, f.m * 0.008)), ...traces.map((one) => dot(...fld.at(one.at(-2), one.at(-1)), f.m * 0.016, 'accent', 1))];
  } },
  entertainment: { gradient: 'G3', size: 1.05, draw: (f) => {
    const beam = (x) => shape([f.w * x, 0, f.w * (x + 0.07), 0, f.x - f.r * 1.6, f.y + f.r * 0.4, f.x - f.r * 1.75, f.y], 'accent', 0.16);
    return [hero(f, 'gradient'), beam(0.3), beam(0.42), ...arcs(f, [[2.2, 0.7, 1.3]], ['accent'], 0.5, 0.03), ...orbit(f, 1.35, 24, 0.035, 'accent', 0.7), ...orbit(f, 1.75, 32, 0.025, 'accent', 0.45, 0.05)];
  } },
  telecom: { gradient: 'G3', size: 1.05, draw: (f) => {
    const fld = field(f);
    return [hero(f, 'disc'), ...arcs(f, [[1.3, 0.8, 1.2], [1.6, 0.78, 1.22], [1.9, 0.76, 1.24], [2.2, 0.74, 1.26]], ['accent', 'white'], 0.7, 0.04),
      line(pts(fld, [0.5, 0.05, 0.5, 1]), 'white', 0.6, f.m * 0.009), line(pts(fld, [0.3, 1, 0.5, 0.05, 0.7, 1]), 'white', 0.45, f.m * 0.006), dot(...fld.at(0.5, 0), f.m * 0.02, 'accent', 1)];
  } },
  'digital-media': { gradient: 'G3', size: 1.05, draw: (f) => {
    const fld = field(f);
    return [hero(f, 'gradient'), ...orbit(f, 1.35, 24, 0.035, 'accent', 0.7), line(pts(fld, [0.1, 0, 0.9, 0, 0.9, 0.75, 0.1, 0.75, 0.1, 0]), 'accent', 0.75, f.m * 0.008),
      shape(pts(fld, [0.43, 0.15, 0.64, 0.375, 0.43, 0.6]), 'accent', 0.8), line(pts(fld, [0.1, 0.95, 0.9, 0.95]), 'accent', 0.35, f.m * 0.008), line(pts(fld, [0.1, 0.95, 0.45, 0.95]), 'accent', 0.9, f.m * 0.01)];
  } },
};

/** The kinds that have a drawing, in the order above. */
export const DRAWN_KINDS = Object.freeze(Object.keys(KINDS));

/**
 * A drawing as data, for a picture of `width` by `height`: its official gradient, and its elements in the order they are painted (the full circle
 * first, marked `hero`). Null for a kind with no drawing.
 * @param {string | null} kind @param {number} width @param {number} height
 * @returns {{ width: number, height: number, gradient: 'G1' | 'G2' | 'G3', glow: { x: number, y: number, r: number }, elements: any[] } | null}
 */
export function compositionOf(kind, width, height) {
  // (Prompt 62: a general look's kind is a generic kind and its industry, "bands-consumer": the generic drawing with its industry's glyph. A generic
  // kind alone, as a template copied before Prompt 62 may name it, is drawn without a glyph.)
  const [, base, industry] = /^(bands|rings|lattice|dunes|arcs|dots)-(consumer|eri|fs|gps|lshc|tmt)$/.exec(kind ?? '') ?? [null, kind, null];
  const entry = base && Object.hasOwn(KINDS, base) ? KINDS[base] : null;
  if (!entry) return null;
  const f = frame(width, height, entry.size);
  const glyphOf = GLYPHS[industry ?? base];
  // (Prompt 57: the middle of a tall picture, where the welcome words and the button are, holds no filled shape: an orbit's dots stop short of it.)
  const calm = (each) => !(f.portrait && each.type === 'dot' && each.x > width * 0.25 - each.r && each.x < width * 0.75 + each.r && each.y > height * 0.4 - each.r && each.y < height * 0.56 + each.r);
  const drawn = entry.draw(f).filter(calm);
  // The glyph's ink: white, unless the drawing has three inks already without it; then its accent.
  const inks = new Set(drawn.flatMap((each) => [each.fill, each.stroke]).filter(Boolean));
  const ink = inks.has('white') || inks.size < 3 ? 'white' : 'accent';
  const glyph = glyphOf ? glyphOf(pen(f)).map((each) => ({ ...each, ...(each.fill ? { fill: ink } : {}), ...(each.stroke ? { stroke: ink } : {}), glyph: true })) : [];
  return { width, height, gradient: entry.gradient, glow: { x: f.x, y: f.y, r: f.r * 2.8 }, elements: [...drawn, ...glyph] };
}
