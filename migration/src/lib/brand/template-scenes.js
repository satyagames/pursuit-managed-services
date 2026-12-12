// The sector looks' drawings (Prompt 57): for each sub-sector of an industry, a scene of things from that sector, drawn in code over the page's
// own tones (lib/brand/template-starters.js `paintArt` paints the tones, then calls `paintScene`). Flat vector style, in three layers: large
// faint filled shapes, drawn objects, and fine lines; in white and the look's accent only, each mark between 12% and 48%: the page's dark
// layer over a background keeps the words readable. A scene sits low and at the sides: the middle, where the welcome words and the button are, holds no filled shape.
// The same picture every time: places come from small lists and index arithmetic, never chance. Generic shapes only: no brand, logo, model,
// insignia, flag or person. Sizes follow the picture's own width and height. Plain JS on a 2D canvas context; no DOM, no request, no words.

const TAU = Math.PI * 2;
const PI = Math.PI;
const { sin, cos, abs } = Math;
/** The two inks: white, and the look's accent. */
/** How much stronger a scene is drawn than the mark its code names (4% to 16% there, so 12% to 48%): the page lays a dark layer over a
 * background, and under it a fainter drawing hardly shows. The owner chose this on the contact sheets (docs/REFACTOR-57.md, Q2). */
const STRENGTH = 3;
const W = 0;
const A = 1;

/** `fn(i, t)` for each of `n`, `t` running from 0 to 1. */
const each = (n, fn) => { for (let i = 0; i < n; i += 1) fn(i, n > 1 ? i / (n - 1) : 0); };

// Shapes more than one scene draws. Each is drawn at the pen's present place and size, in the ink the caller chose unless it says otherwise.
const gear = (p, x, y, r, n) => {
  p.ring(x, y, r); p.ring(x, y, r * 0.35);
  each(n, (i) => { const a = (i / n) * TAU; p.line([x + cos(a) * r, y + sin(a) * r, x + cos(a) * r * 1.25, y + sin(a) * r * 1.25]); });
};
/** A building standing on `base`, with rows of windows, some lit in the accent. */
const tower = (p, x, base, bw, bh, cols, rows) => {
  p.ink(W, 0.07).box(x, base - bh, bw, bh, true);
  each(cols, (c) => each(rows, (r) => {
    p.ink((c * 7 + r * 3 + cols) % 4 ? W : A, (c * 7 + r * 3 + cols) % 4 ? 0.07 : 0.16).box(x + (bw * (c + 0.3)) / cols, base - bh + (bh * (r + 0.3)) / (rows + 0.2), (bw * 0.4) / cols, (bh * 0.4) / (rows + 0.2), true);
  }));
};
/** A classical column standing on `base`. */
const pillar = (p, x, base, cw, ch) => {
  p.ink(W, 0.06).box(x, base - ch, cw, ch, true);
  p.ink(W, 0.14, 0.003).box(x, base - ch, cw, ch);
  each(2, (i) => p.line([x + (cw * (i + 1)) / 3, base - ch, x + (cw * (i + 1)) / 3, base]));
  p.ink(W, 0.12).box(x - cw * 0.15, base - ch * 1.04, cw * 1.3, ch * 0.04, true);
  p.box(x - cw * 0.15, base, cw * 1.3, ch * 0.03, true);
};
/** A plain plus shape. */
const plus = (p, x, y, s, solid) => {
  const a = s / 3;
  const pts = [-a, -s, a, -s, a, -a, s, -a, s, a, a, a, a, s, -a, s, -a, a, -s, a, -s, -a, -a, -a].map((v, i) => v + (i % 2 ? y : x));
  if (solid) p.fill(pts); else p.line(pts, true);
};
const hexa = (p, x, y, r) => { const pts = []; each(6, (i) => pts.push(x + sin((i * TAU) / 6) * r, y - cos((i * TAU) / 6) * r)); p.line(pts, true); };
/** A heartbeat trace from `x0` to `x1`. */
const beat = (p, x0, x1, y, amp, n = 3) => {
  const pts = [x0, y];
  const step = (x1 - x0) / n;
  each(n, (i) => [0.3, 0, 0.36, -0.25, 0.42, 0, 0.5, 0, 0.55, 0.3, 0.62, -1, 0.69, 0.6, 0.75, 0, 1, 0].forEach((v, k) => pts.push(k % 2 ? y + v * amp : x0 + (i + v) * step)));
  p.line(pts);
};
const wave = (p, x0, x1, y, amp, turns, shift = 0) => { const pts = []; each(25, (i, t) => pts.push(x0 + (x1 - x0) * t, y + sin(t * turns * TAU + shift) * amp)); p.line(pts); };
/** A rectangle turned by `a` about its middle. */
const slab = (p, x, y, hw, hh, a, solid) => {
  const pts = [-hw, -hh, hw, -hh, hw, hh, -hw, hh];
  const out = [];
  for (let i = 0; i < 8; i += 2) out.push(x + pts[i] * cos(a) - pts[i + 1] * sin(a), y + pts[i] * sin(a) + pts[i + 1] * cos(a));
  if (solid) p.fill(out); else p.line(out, true);
};
const tree = (p, x, y, s) => p.at(x, y, s, () => { p.ink(W, 0.12, 0.003).line([0, 0, 0, -1]); p.ink(W, 0.08).ring(0, -1.4, 0.6, true); });
const sparkle = (p, x, y, s) => p.at(x, y, s, () => p.fill([0, -1, 0.2, -0.2, 1, 0, 0.2, 0.2, 0, 1, -0.2, 0.2, -1, 0, -0.2, -0.2]));
/** A route with a station at each turn. */
const route = (p, pts, i) => {
  p.ink(i, 0.14, 0.006).line(pts);
  for (let k = 2; k < pts.length - 2; k += 2) { p.ink(W, 0.16).ring(pts[k], pts[k + 1], 0.012, true); p.ink(i, 0.16, 0.003).ring(pts[k], pts[k + 1], 0.02); }
};

/** One scene for each sector look, keyed by its kind (`ART_KINDS` of lib/brand/template-starters.js after the six generic kinds). */
const SCENES = {
  automotive(p) {
    p.ink(W, 0.06).fill([0.5, 0.6, 1.15, 1, -0.15, 1]);
    p.ink(W, 0.14, 0.004).line([0.5, 0.6, 1.15, 1]); p.line([0.5, 0.6, -0.15, 1]);
    p.ink(W, 0.1, 0.003).line([0, 0.6, 1, 0.6]);
    each(6, (i, t) => { const y = 0.62 + t * t * 0.3; const k = 0.003 + t * t * 0.02; p.ink(A, 0.16).fill([0.5 - k * 0.4, y, 0.5 + k * 0.4, y, 0.5 + k, y + 0.012 + t * 0.045, 0.5 - k, y + 0.012 + t * 0.045]); });
    each(8, (i, t) => { const y = 0.625 + t * 0.3; p.ink(i % 3 ? W : A, 0.1, 0.003).line(i % 2 ? [0.02, y, 0.26 - t * 0.2, y] : [0.74 + t * 0.2, y, 0.98, y]); });
    p.at(0.77, 0.26, 0.17, () => {
      p.ink(W, 0.06).ring(0, 0, 1, true);
      p.ink(W, 0.16, 0.014).ring(0, 0, 1);
      p.ink(W, 0.12, 0.005).ring(0, 0, 0.66); p.ring(0, 0, 0.18);
      each(5, (i) => { const a = (i / 5) * TAU - 0.3; p.line([cos(a) * 0.18, sin(a) * 0.18, cos(a) * 0.66, sin(a) * 0.66]); });
    });
    p.at(0.14, 0.2, 0.09, () => { p.ink(A, 0.14, 0.008); gear(p, 0, 0, 1, 10); });
  },
  retail(p) {
    each(9, (i) => { p.ink(i % 2 ? A : W, i % 2 ? 0.1 : 0.07).box(i / 9, 0, 1 / 9, 0.09, true); p.ring(i / 9 + 1 / 18, 0.09, 1 / 18, true, 0, PI); });
    p.ink(W, 0.12, 0.003).line([0, 0.09, 1, 0.09]);
    const bag = (x, y, s, i) => p.at(x, y, s, () => {
      p.ink(W, 0.07).fill([-0.8, -1, 0.8, -1, 1, 1, -1, 1]);
      p.ink(i, 0.16, 0.005).line([-0.8, -1, 0.8, -1, 1, 1, -1, 1], true);
      p.ink(W, 0.14, 0.005).ring(0, -1, 0.42, false, PI, TAU); p.line([-0.88, -0.35, 0.88, -0.35]);
    });
    bag(0.2, 0.74, 0.13, W); bag(0.46, 0.79, 0.085, A); bag(0.76, 0.73, 0.15, A);
    const tag = (x, y, s, i) => p.at(x, y, s, () => {
      p.ink(i, 0.14, 0.005).line([-0.6, -1, 0.6, -1, 0.6, 0.6, 0, 1.2, -0.6, 0.6], true); p.ring(0, 0.62, 0.14);
      p.ink(W, 0.1, 0.003).bend([0, 0.76, 0.6, 1.9, 1.3, 1.5]);
    });
    tag(0.82, 0.25, 0.08, A); tag(0.14, 0.27, 0.06, W);
    each(34, (i) => p.ink(W, 0.1).box(0.18 + i * 0.019, 0.91, (1 + ((i * 7) % 4)) * 0.0032, 0.055, true));
  },
  hospitality(p) {
    [[0.02, 0.3, 0.15, 4, 9], [0.19, 0.12, 0.1, 3, 4], [0.31, 0.15, 0.13, 4, 5], [0.46, 0.1, 0.1, 3, 3], [0.58, 0.14, 0.12, 4, 4], [0.72, 0.17, 0.09, 3, 5], [0.83, 0.33, 0.15, 4, 10]]
      .forEach(([x, bh, bw, cols, rows]) => tower(p, x, 0.74, bw, bh, cols, rows));
    p.ink(W, 0.14, 0.004).line([0, 0.74, 1, 0.74]);
    p.at(0.24, 0.9, 0.1, () => {
      p.ink(W, 0.08).ring(0, 0, 1, true, PI, TAU);
      p.ink(W, 0.16, 0.005).ring(0, 0, 1, false, PI, TAU); p.line([-1.35, 0, 1.35, 0]);
      p.ink(A, 0.16).ring(0, -1.1, 0.12, true); p.box(-1.1, 0.08, 2.2, 0.12, true);
    });
    const glass = (x, y, s, i) => p.at(x, y, s, () => {
      p.ink(i, 0.16, 0.005).bend([-0.6, -1, -0.6, 0.25, 0, 0.25, 0.6, 0.25, 0.6, -1]);
      p.line([-0.6, -1, 0.6, -1]); p.line([0, 0.25, 0, 1.15]); p.line([-0.45, 1.15, 0.45, 1.15]);
      p.ink(A, 0.1).bend([-0.56, -0.35, -0.5, 0.2, 0, 0.2, 0.5, 0.2, 0.56, -0.35], true);
    });
    glass(0.76, 0.87, 0.07, W); glass(0.63, 0.89, 0.055, A);
    p.ink(A, 0.12, 0.004).ring(0.5, 0.16, 0.05, false, 0.6, 3.6);
    each(5, (i) => { p.ink(W, 0.12); sparkle(p, 0.12 + i * 0.19, 0.2 + ((i * 3) % 4) * 0.035, 0.012); });
  },
  transport(p) {
    route(p, [0, 0.66, 0.24, 0.66, 0.4, 0.78, 0.7, 0.78, 0.84, 0.67, 1, 0.67], W);
    route(p, [0.08, 1, 0.08, 0.86, 0.24, 0.66, 0.24, 0.6, 0.1, 0.48, 0, 0.48], A);
    route(p, [0.4, 0.78, 0.52, 0.9, 0.52, 1], A);
    route(p, [0, 0.2, 0.3, 0.2, 0.44, 0.31, 0.8, 0.31, 1, 0.31], W);
    route(p, [0.62, 0, 0.62, 0.18, 0.8, 0.31, 0.92, 0.42, 1, 0.42], A);
    each(4, (i) => p.ink(i % 2 ? A : W, 0.14, 0.006).line([0.86 + i * 0.03, 0.555, 0.875 + i * 0.03, 0.57, 0.86 + i * 0.03, 0.585]));
    p.at(0.76, 0.92, 0.07, () => each(6, (i) => {
      const x = -1.5 + (i % 3) * 1.02; const y = i < 3 ? -0.5 : -1.02 - (i === 5 ? 9 : 0);
      p.ink(i % 2 ? A : W, 0.09).box(x, y, 1, 0.5, true);
      p.ink(W, 0.14, 0.003).box(x, y, 1, 0.5); each(4, (k) => p.line([x + 0.2 * (k + 1), y + 0.08, x + 0.2 * (k + 1), y + 0.42]));
    }));
    p.ink(W, 0.12, 0.003).line([0.58, 0.92, 0.96, 0.92]);
  },
  'consumer-products': function products(p) {
    const item = (x, base, s, kind, i) => p.at(x, base, s, () => {
      if (kind === 0) {
        p.ink(W, 0.07).box(-0.32, -1.3, 0.64, 1.3, true);
        p.ink(i, 0.16, 0.004).box(-0.32, -1.3, 0.64, 1.3); p.box(-0.12, -1.75, 0.24, 0.45); p.line([-0.32, -0.8, 0.32, -0.8]); p.line([-0.32, -0.4, 0.32, -0.4]);
      } else if (kind === 1) {
        p.ink(W, 0.07).box(-0.45, -0.85, 0.9, 0.85, true);
        p.ink(W, 0.14, 0.004).box(-0.45, -0.85, 0.9, 0.85);
        p.ink(i, 0.14).box(-0.5, -1.02, 1, 0.17, true);
      } else {
        p.ink(W, 0.07).box(-0.5, -1.1, 1, 1.1, true);
        p.ink(i, 0.14, 0.004).box(-0.5, -1.1, 1, 1.1); p.line([-0.5, -0.8, 0.5, -0.8]); p.ring(0, -0.4, 0.2);
      }
    });
    [0.72, 0.9].forEach((shelf, row) => {
      p.ink(W, 0.08).box(0, shelf, 1, 0.012, true);
      p.ink(W, 0.14, 0.003).line([0, shelf, 1, shelf]);
      each(8, (i) => item(0.07 + i * 0.124 + row * 0.03, shelf, 0.07 + ((i + row) % 2) * 0.014, (i + row * 2) % 3, (i * 3 + row) % 4 ? W : A));
    });
    p.at(0.8, 0.22, 0.065, () => {
      p.ink(A, 0.14, 0.004);
      [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [0, 2]].forEach(([x, y]) => p.box(x - 0.5, y - 0.5, 1, 1));
      p.ink(W, 0.07).box(-0.5, -0.5, 1, 1, true);
    });
    p.at(0.16, 0.24, 0.07, () => { p.ink(W, 0.14, 0.004).box(-0.6, -0.9, 1.2, 1.8); p.ring(0, -0.2, 0.36); p.line([-0.35, 0.45, 0.35, 0.45]); p.line([-0.35, 0.65, 0.35, 0.65]); });
  },
  energy(p) {
    p.ink(W, 0.06).bend([0, 0.76, 0.25, 0.68, 0.5, 0.75, 0.78, 0.82, 1, 0.72], true, [1, 1, 0, 1]);
    p.ink(A, 0.06).bend([0, 0.86, 0.3, 0.8, 0.6, 0.87, 0.85, 0.92, 1, 0.86], true, [1, 1, 0, 1]);
    p.at(0.84, 0.2, 0.09, () => {
      p.ink(A, 0.1).ring(0, 0, 1, true);
      p.ink(A, 0.16, 0.005).ring(0, 0, 1);
      each(12, (i) => { const a = (i / 12) * TAU; p.line([cos(a) * 1.3, sin(a) * 1.3, cos(a) * (i % 2 ? 1.6 : 1.9), sin(a) * (i % 2 ? 1.6 : 1.9)]); });
    });
    const turbine = (x, base, s, turn) => p.at(x, base, s, () => {
      p.ink(W, 0.12).fill([-0.06, 0, 0.06, 0, 0.025, -2, -0.025, -2]);
      each(3, (i) => { const a = turn + (i * TAU) / 3; p.ink(W, 0.14).fill([-sin(a) * 0.07, -2 + cos(a) * 0.07, cos(a), -2 + sin(a), sin(a) * 0.07, -2 - cos(a) * 0.07]); });
      p.ink(A, 0.16).ring(0, -2, 0.08, true);
    });
    turbine(0.2, 0.74, 0.14, 0.4); turbine(0.5, 0.75, 0.065, 1.3); turbine(0.78, 0.79, 0.09, 2.3);
    each(4, (i) => {
      const x = 0.05 + i * 0.3;
      p.ink(W, 0.12, 0.004).line([x, 0.89, x, 0.97]); p.line([x - 0.03, 0.9, x + 0.03, 0.9]);
      p.ink(W, 0.1, 0.002).bend([x - 0.03, 0.9, x + 0.12, 0.935, x + 0.27, 0.9]); p.bend([x + 0.03, 0.9, x + 0.18, 0.935, x + 0.33, 0.9]);
    });
  },
  manufacturing(p) {
    const roof = [0, 0.8];
    each(6, (i) => roof.push(i / 6, 0.64, (i + 1) / 6, 0.7));
    p.ink(W, 0.07).fill([...roof, 1, 0.8]);
    p.ink(W, 0.14, 0.004).line(roof.slice(2));
    each(2, (i) => { p.ink(W, 0.08).box(0.06 + i * 0.08, 0.48 + i * 0.05, 0.035, 0.2, true); each(3, (k) => p.ink(W, 0.08, 0.003).ring(0.085 + i * 0.08 + k * 0.012, 0.45 + i * 0.05 - k * 0.035, 0.012 + k * 0.006)); });
    each(12, (i) => p.ink(i % 4 === 1 ? A : W, i % 4 === 1 ? 0.14 : 0.08).box(0.03 + i * 0.082, 0.735, 0.045, 0.03, true));
    p.ink(W, 0.14, 0.004).cap(0.1, 0.9, 0.8, 0.022);
    each(9, (i) => p.ink(W, 0.12, 0.003).ring(0.1 + i * 0.1, 0.9, 0.012));
    each(4, (i) => { p.ink(i % 2 ? W : A, 0.12).box(0.16 + i * 0.2, 0.834, 0.07, 0.042, true); p.ink(W, 0.14, 0.003).box(0.16 + i * 0.2, 0.834, 0.07, 0.042); });
    p.ink(W, 0.1, 0.004).line([0.14, 0.922, 0.14, 1]); p.line([0.86, 0.922, 0.86, 1]);
    p.at(0.74, 0.24, 0.12, () => { p.ink(W, 0.14, 0.009); gear(p, 0, 0, 1, 12); p.ink(A, 0.16, 0.007); gear(p, 1.52, 0.9, 0.55, 8); p.ink(W, 0.1, 0.006); gear(p, -1.3, 1.05, 0.42, 7); });
  },
  mining(p) {
    each(5, (i) => {
      const y = 0.66 + i * 0.07; const d = i % 2 ? 0.03 : -0.03;
      p.ink(i === 2 ? A : W, i === 2 ? 0.1 : 0.05 + (i % 2) * 0.02).bend([0, y, 0.28, y - d, 0.55, y + d * 0.4, 0.8, y + d * 1.4, 1, y - d * 0.3], true, [1, 1, 0, 1]);
    });
    each(9, (i) => p.ink(W, 0.1, 0.003).line([0.06 + i * 0.11, 0.76 + (i % 3) * 0.07, 0.1 + i * 0.11, 0.765 + (i % 3) * 0.07]));
    const shard = (x, hh, wd, i) => {
      p.ink(W, 0.07).fill([x - wd, 0, x - wd, -hh, x, -hh - wd * 1.3, x + wd, -hh, x + wd, 0]);
      p.ink(i, 0.16, 0.004).line([x - wd, 0, x - wd, -hh, x, -hh - wd * 1.3, x + wd, -hh, x + wd, 0]); p.line([x, -hh - wd * 1.3, x, 0]);
    };
    p.at(0.14, 0.67, 0.1, () => { shard(-0.5, 0.6, 0.22, W); shard(0, 1.1, 0.3, A); shard(0.55, 0.45, 0.2, W); });
    p.at(0.84, 0.69, 0.08, () => { shard(-0.4, 0.8, 0.26, W); shard(0.3, 0.5, 0.22, A); });
    each(5, (i) => p.ink(W, 0.1).fill([0.3 + i * 0.1, 0.665, 0.315 + i * 0.1, 0.645 - (i % 2) * 0.008, 0.345 + i * 0.1, 0.648, 0.355 + i * 0.1, 0.665]));
    p.at(0.8, 0.25, 0.13, () => {
      p.ink(W, 0.16, 0.007).line([-0.8, 0.8, 0.62, -0.62]); p.ink(W, 0.16, 0.009).bend([0.05, -1, 0.85, -0.85, 1, -0.05]);
      p.ink(A, 0.16, 0.007).line([0.8, 0.8, -0.5, -0.5]); p.ink(A, 0.14).fill([-0.4, -0.66, -0.66, -0.4, -1.02, -0.78, -0.78, -1.02]);
      p.ink(A, 0.16, 0.006).line([0.68, 0.92, 0.92, 0.68]);
    });
    p.at(0.16, 0.24, 0.06, () => { p.ink(W, 0.14, 0.004).line([-1, 0.3, -0.4, -0.8, 0.5, -0.9, 1, -0.1, 0.5, 0.8, -0.5, 0.8], true); p.line([-0.4, -0.8, 0, 0, 0.5, -0.9]); p.line([0, 0, 0.5, 0.8]); p.line([0, 0, -1, 0.3]); });
  },
  utilities(p) {
    const pylon = (x, base, s) => p.at(x, base, s, () => {
      p.ink(W, 0.14, 0.004).line([-0.35, 0, -0.1, -2.2, 0, -2.6, 0.1, -2.2, 0.35, 0]);
      p.line([-0.7, -1.5, 0.7, -1.5]); p.line([-0.5, -2, 0.5, -2]);
      p.ink(W, 0.1, 0.002).line([-0.35, 0, 0.26, -0.8, -0.2, -1.5, 0.14, -2, -0.1, -2.2]); p.line([0.35, 0, -0.26, -0.8, 0.2, -1.5, -0.14, -2, 0.1, -2.2]);
    });
    const spots = [[0.14, 0.76, 0.1], [0.55, 0.73, 0.055], [0.9, 0.78, 0.12]];
    spots.forEach(([x, base, s]) => pylon(x, base, s));
    each(2, (k) => each(2, (lvl) => each(2, (side) => {
      const [x0, b0, s0] = spots[k]; const [x1, b1, s1] = spots[k + 1];
      const off = (side ? 1 : -1) * (lvl ? 0.5 : 0.7); const up = lvl ? 2 : 1.5;
      const from = [x0 + off * s0, b0 - up * s0 * 0.75]; const to = [x1 + off * s1, b1 - up * s1 * 0.75];
      p.ink(lvl ? A : W, 0.12, 0.002).bend([from[0], from[1], (from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 0.04, to[0], to[1]]);
    })));
    const drop = (x, y, s, solid) => p.at(x, y, s, () => p.bend([0, -1.2, -1, 0.2, 0, 0.8, 1, 0.2, 0, -1.2], solid));
    [[0.8, 0.2, 0.06], [0.9, 0.3, 0.035], [0.7, 0.3, 0.03], [0.14, 0.26, 0.04]].forEach(([x, y, s], i) => { p.ink(A, 0.1); drop(x, y, s, true); p.ink(i % 2 ? W : A, 0.16, 0.004); drop(x, y, s); });
    const pipe = [0, 0.88, 0.34, 0.88, 0.34, 0.955, 0.7, 0.955, 0.7, 0.87, 1, 0.87];
    p.ink(W, 0.08, 0.024).line(pipe);
    p.ink(W, 0.12, 0.002).line(pipe);
    for (let k = 2; k < 10; k += 2) p.ink(k % 4 ? W : A, 0.14, 0.004).ring(pipe[k], pipe[k + 1], 0.02);
    p.at(0.52, 0.955, 0.03, () => { p.ink(A, 0.16, 0.005).ring(0, 0, 1); p.line([-1, 0, 1, 0]); p.line([0, -1, 0, -1.8]); p.line([-0.7, -1.8, 0.7, -1.8]); });
  },
  chemicals(p) {
    p.at(0.16, 0.2, 0.065, () => {
      p.ink(W, 0.14, 0.004);
      [[0, 0], [1.74, 0], [0.87, 1.5], [2.61, 1.5]].forEach(([x, y]) => hexa(p, x, y, 1));
      p.line([-0.87, -0.5, -1.7, -1]); p.line([2.61, -0.5, 3.4, -1]); p.line([0.87, 2.5, 0.87, 3.4]);
      [[0, -1], [1.74, 1], [-0.87, 0.5], [2.61, 2.5], [3.48, 1]].forEach(([x, y], i) => p.ink(i % 2 ? W : A, 0.16).ring(x, y, 0.2, true));
    });
    p.at(0.25, 0.83, 0.13, () => {
      p.ink(A, 0.1).fill([-0.56, 0.2, 0.56, 0.2, 0.9, 0.9, -0.9, 0.9]);
      p.ink(W, 0.16, 0.005).line([-0.22, -1.3, -0.22, -0.5, -0.9, 0.9, 0.9, 0.9, 0.22, -0.5, 0.22, -1.3]); p.line([-0.32, -1.3, 0.32, -1.3]);
      each(3, (i) => p.line([-0.62 + i * 0.02, 0.4 - i * 0.2, -0.42 + i * 0.02, 0.4 - i * 0.2]));
    });
    p.at(0.72, 0.86, 0.11, () => {
      p.ink(A, 0.1).ring(0, 0, 0.8, true, 0.15, PI - 0.15);
      p.ink(W, 0.16, 0.005).ring(0, 0, 0.8, false, -1.3, PI + 1.3); p.line([-0.21, -0.77, -0.21, -1.6]); p.line([0.21, -0.77, 0.21, -1.6]); p.line([-0.32, -1.6, 0.32, -1.6]);
    });
    each(2, (i) => { p.ink(i ? A : W, 0.14, 0.004).cap(0.47 + i * 0.06, 0.8, 0.12, 0.02, true); p.ink(i ? W : A, 0.1).box(0.45 + i * 0.06, 0.86, 0.04, 0.06, true); });
    p.ink(W, 0.12, 0.004).line([0.42, 0.945, 0.6, 0.945]);
    each(10, (i) => p.ink(i % 3 ? W : A, 0.14, 0.003).ring(0.74 + sin(i * 1.9) * 0.05 + i * 0.014, 0.7 - i * 0.062, 0.008 + (i % 3) * 0.006));
    p.at(0.84, 0.16, 0.05, () => { p.ink(A, 0.12, 0.004); hexa(p, 0, 0, 1); hexa(p, 1.74, 0, 1); p.ink(W, 0.14).ring(0.87, -0.5, 0.18, true); });
  },
  banking(p) {
    each(9, (i) => p.ink(W, 0.05, 0.002).line([i / 8, 0, i / 8, 0.38]));
    each(6, (i) => p.line([0, i * 0.076, 1, i * 0.076]));
    p.at(0.5, 0.92, 0.3, () => {
      p.ink(W, 0.07).fill([-1.12, -1.06, 0, -1.48, 1.12, -1.06]);
      p.ink(W, 0.16, 0.004).line([-1.12, -1.06, 0, -1.48, 1.12, -1.06], true);
      p.ink(A, 0.14, 0.004).ring(0, -1.2, 0.09);
      p.ink(W, 0.1).box(-1.05, -1.06, 2.1, 0.1, true);
      each(6, (i) => pillar(p, -0.93 + i * 0.342, -0.12, 0.15, 0.8));
      each(3, (i) => p.ink(W, 0.06 + i * 0.02).box(-1.1 - i * 0.07, -0.12 + i * 0.045, 2.2 + i * 0.14, 0.045, true));
    });
    const stack = (x, base, n, i) => each(n, (k) => { p.ink(i, 0.1).cap(x, base - k * 0.016, 0.1, 0.0075, false, true); p.ink(W, 0.14, 0.002).cap(x, base - k * 0.016, 0.1, 0.0075); });
    stack(0.02, 0.97, 6, A); stack(0.88, 0.97, 4, W); stack(0.14, 0.97, 2, W);
    p.at(0.82, 0.25, 0.09, () => { p.ink(A, 0.08).ring(0, 0, 1, true); p.ink(A, 0.16, 0.006).ring(0, 0, 1); p.ink(A, 0.12, 0.003).ring(0, 0, 0.78); p.ink(W, 0.14, 0.005).line([0, -0.45, 0, 0.45]); p.line([-0.3, -0.2, 0, -0.45, 0.3, -0.2]); });
    p.at(0.16, 0.26, 0.055, () => { p.ink(W, 0.14, 0.004).ring(0, 0, 1); p.ring(0, 0, 0.7); });
  },
  insurance(p) {
    const shield = (solid) => p.bend([-1, -0.9, 0, -1.25, 1, -0.9, 1.1, 0.7, 0, 1.3, -1.1, 0.7, -1, -0.9], solid);
    each(4, (i) => p.ink(i % 2 ? A : W, 0.08, 0.003).ring(0.5, 0.79, 0.2 + i * 0.07, false, PI * 1.08, PI * 1.92));
    p.at(0.5, 0.79, 0.15, () => {
      p.ink(W, 0.08); shield(true);
      p.ink(W, 0.16, 0.006); shield();
      p.ink(A, 0.16, 0.007).line([-0.4, 0.05, -0.1, 0.38, 0.45, -0.32]);
    });
    p.at(0.5, 0.79, 0.11, () => { p.ink(A, 0.12, 0.003); shield(); });
    [[0.13, 0.86, 0.06, W], [0.87, 0.88, 0.07, A], [0.14, 0.3, 0.05, A]].forEach(([x, y, s, i]) => p.at(x, y, s, () => { p.ink(i, 0.14, 0.004); shield(); p.ink(W, 0.06); shield(true); }));
    p.at(0.78, 0.27, 0.14, () => {
      p.ink(W, 0.07).ring(0, 0, 1, true, PI, TAU);
      p.ink(W, 0.16, 0.005).ring(0, 0, 1, false, PI, TAU);
      each(4, (i) => p.ring(-0.75 + i * 0.5, 0, 0.25, false, PI, TAU));
      each(3, (i) => p.ink(W, 0.1, 0.003).bend([0, -1, -0.25 + i * 0.25, -0.5, -0.5 + i * 0.5, -0.25]));
      p.ink(A, 0.16, 0.006).line([0, -1.12, 0, 1.1]); p.ring(0.18, 1.1, 0.18, false, 0, PI);
    });
    each(9, (i) => p.ink(i % 3 ? W : A, 0.12, 0.003).line([0.56 + i * 0.05, 0.05 + ((i * 3) % 4) * 0.02, 0.55 + i * 0.05, 0.08 + ((i * 3) % 4) * 0.02]));
  },
  'investment-management': function investment(p) {
    each(5, (i) => p.ink(W, 0.06, 0.002).line([0, 0.64 + i * 0.075, 1, 0.64 + i * 0.075]));
    each(12, (i) => {
      const x = 0.07 + i * 0.078; const c = 0.88 - i * 0.012 + sin(i * 1.7) * 0.02; const hh = 0.02 + ((i * 5) % 4) * 0.008; const rise = (i * 3) % 4;
      p.ink(W, 0.14, 0.003).line([x, c - hh - 0.014, x, c + hh + 0.014]);
      p.ink(rise ? A : W, rise ? 0.16 : 0.1).box(x - 0.014, c - hh, 0.028, hh * 2, true);
    });
    const chart = [0.04, 0.72, 0.18, 0.65, 0.3, 0.68, 0.44, 0.61, 0.58, 0.64, 0.79, 0.45, 0.93, 0.27];
    p.ink(A, 0.16, 0.007).line(chart); p.line([0.87, 0.275, 0.93, 0.27, 0.925, 0.32]);
    for (let k = 0; k < chart.length - 2; k += 2) { p.ink(W, 0.16).ring(chart[k], chart[k + 1], 0.011, true); p.ink(A, 0.16, 0.003).ring(chart[k], chart[k + 1], 0.019); }
    p.at(0.17, 0.24, 0.1, () => {
      p.ink(W, 0.07).ring(0, 0, 1, true);
      p.ink(A, 0.14).wedge(0, 0, 1, -PI / 2, 0.5);
      p.ink(W, 0.16, 0.004).ring(0, 0, 1); p.line([0, 0, 0, -1]); p.line([0, 0, cos(0.5), sin(0.5)]); p.line([0, 0, cos(2.6), sin(2.6)]);
    });
    each(5, (i) => p.ink(i === 4 ? A : W, 0.1).box(0.62 + i * 0.05, 0.2 - i * 0.022, 0.03, 0.04 + i * 0.022, true));
    p.ink(W, 0.12, 0.003).line([0.6, 0.24, 0.88, 0.24]);
  },
  'real-estate': function estate(p) {
    [[0, 0.24, 0.1, 3, 7], [0.11, 0.16, 0.09, 3, 5], [0.21, 0.1, 0.11, 3, 3], [0.68, 0.12, 0.1, 3, 3], [0.79, 0.2, 0.09, 3, 6], [0.89, 0.29, 0.11, 3, 9]].forEach(([x, bh, bw, cols, rows]) => tower(p, x, 0.76, bw, bh, cols, rows));
    p.ink(W, 0.14, 0.004).line([0, 0.76, 1, 0.76]);
    const house = (x, y, s, i) => p.at(x, y, s, () => {
      p.ink(W, 0.08).fill([-1, 0, -1, -1, 0, -1.8, 1, -1, 1, 0]);
      p.ink(W, 0.16, 0.005).line([-1, 0, -1, -1, 1, -1, 1, 0], true);
      p.ink(i, 0.16, 0.007).line([-1.2, -0.85, 0, -1.85, 1.2, -0.85]);
      p.ink(i, 0.12).box(-0.2, -0.6, 0.4, 0.6, true);
      p.ink(W, 0.14, 0.003).box(-0.75, -0.75, 0.36, 0.36); p.box(0.4, -0.75, 0.36, 0.36); p.box(0.45, -1.75, 0.22, 0.5);
    });
    house(0.36, 0.9, 0.11, A); house(0.62, 0.92, 0.08, W); house(0.14, 0.93, 0.07, W); house(0.86, 0.91, 0.09, A);
    p.ink(W, 0.1, 0.003).line([0, 0.94, 1, 0.94]);
    p.at(0.72, 0.25, 0.1, () => {
      p.ink(A, 0.16, 0.01).ring(-0.9, 0, 0.55);
      p.ink(A, 0.16, 0.008).line([-0.35, 0, 1.5, 0]); p.line([1.1, 0, 1.1, 0.38]); p.line([1.4, 0, 1.4, 0.3]);
      p.ink(W, 0.12, 0.003).ring(-0.9, 0, 0.2);
    });
    p.at(0.16, 0.26, 0.06, () => { p.ink(W, 0.14, 0.004).line([-1, 0.2, 0, -0.8, 1, 0.2]); p.line([-0.75, 0, -0.75, 0.9, 0.75, 0.9, 0.75, 0]); });
  },
  defence(p) {
    p.at(0.5, 0.86, 0.42, () => {
      p.ink(A, 0.09).wedge(0, 0, 1, -2.75, -2.3);
      each(4, (i) => p.ink(W, 0.12, 0.003).ring(0, 0, (i + 1) / 4, false, PI, TAU));
      p.line([-1.05, 0, 1.05, 0]); p.line([0, 0, 0, -1.05]);
      p.ink(A, 0.16, 0.005).line([0, 0, cos(-2.3), sin(-2.3)]);
      each(13, (i) => { const a = PI + (i * PI) / 12; p.ink(W, 0.12, 0.003).line([cos(a), sin(a), cos(a) * 1.06, sin(a) * 1.06]); });
      [[-0.62, -0.3], [0.55, -0.2], [0.72, -0.5], [-0.25, -0.18]].forEach(([x, y], i) => p.ink(i % 2 ? W : A, 0.16).ring(x, y, 0.03, true));
    });
    p.at(0.82, 0.22, 0.1, () => {
      p.ink(W, 0.07).fill([0, -1, 0.2, -0.2, 1, 0, 0.2, 0.2, 0, 1, -0.2, 0.2, -1, 0, -0.2, -0.2]);
      p.ink(A, 0.16, 0.004).line([0, -1, 0.2, -0.2, 1, 0, 0.2, 0.2, 0, 1, -0.2, 0.2, -1, 0, -0.2, -0.2], true);
      p.ink(W, 0.12, 0.003).ring(0, 0, 1.25); p.line([-0.6, -0.6, 0.6, 0.6]); p.line([-0.6, 0.6, 0.6, -0.6]);
    });
    each(4, (i) => p.ink(i % 2 ? W : A, 0.14, 0.006).line([0.07 + i * 0.05, 0.25, 0.095 + i * 0.05, 0.27, 0.07 + i * 0.05, 0.29]));
    each(3, (i) => p.ink(W, 0.07, 0.002).bend([0, 0.1 + i * 0.05, 0.3, 0.06 + i * 0.05, 0.6, 0.11 + i * 0.05, 0.85, 0.15 + i * 0.05, 1, 0.1 + i * 0.05]));
    each(21, (i) => p.ink(W, 0.1, 0.002).line([i / 20, 0.97, i / 20, i % 5 ? 0.985 : 1]));
    p.ink(W, 0.1, 0.003).line([0, 0.97, 1, 0.97]);
  },
  justice(p) {
    pillar(p, 0.03, 0.96, 0.1, 0.56); pillar(p, 0.87, 0.96, 0.1, 0.56);
    p.at(0.5, 0.94, 0.3, () => {
      p.ink(W, 0.1).box(-0.5, -0.07, 1, 0.07, true); p.box(-0.3, -0.13, 0.6, 0.06, true);
      p.ink(W, 0.16, 0.008).line([0, -0.13, 0, -1.4]);
      p.ink(W, 0.16, 0.006).line([-0.95, -1.3, 0.95, -1.3]);
      p.ink(A, 0.16).ring(0, -1.42, 0.06, true);
      [-0.95, 0.95].forEach((x) => {
        p.ink(W, 0.12, 0.003).line([x - 0.3, -0.62, x, -1.3, x + 0.3, -0.62]);
        p.ink(A, 0.12).ring(x, -0.62, 0.3, true, 0, PI);
        p.ink(A, 0.16, 0.005).ring(x, -0.62, 0.3, false, 0, PI); p.line([x - 0.34, -0.62, x + 0.34, -0.62]);
      });
    });
    p.at(0.78, 0.22, 0.11, () => {
      p.ink(W, 0.08); slab(p, 0, -0.3, 0.62, 0.3, -0.5, true);
      p.ink(W, 0.16, 0.005); slab(p, 0, -0.3, 0.62, 0.3, -0.5); slab(p, 0.45, 0.52, 0.07, 0.72, -0.5);
      p.ink(A, 0.14); slab(p, -0.35, 1.3, 0.75, 0.1, 0, true);
    });
    p.at(0.2, 0.22, 0.07, () => { p.ink(A, 0.14, 0.004).box(-1, -0.7, 0.9, 1.4); p.box(0.1, -0.7, 0.9, 1.4); each(3, (i) => { p.ink(W, 0.1, 0.003).line([-0.8, -0.35 + i * 0.35, -0.3, -0.35 + i * 0.35]); p.line([0.3, -0.35 + i * 0.35, 0.8, -0.35 + i * 0.35]); }); });
  },
  'healthcare-services': function services(p) {
    p.ink(A, 0.16, 0.006); beat(p, 0, 1, 0.7, 0.05);
    p.ink(W, 0.07, 0.003); beat(p, 0, 1, 0.725, 0.03, 5);
    p.at(0.8, 0.25, 0.11, () => { p.ink(A, 0.12, 0.004).ring(0, 0, 1.45); p.ink(W, 0.09); plus(p, 0, 0, 1, true); p.ink(W, 0.16, 0.005); plus(p, 0, 0, 1); });
    p.at(0.15, 0.27, 0.05, () => { p.ink(W, 0.14, 0.004); plus(p, 0, 0, 1); });
    p.at(0.5, 0.9, 0.17, () => {
      [-1, 1].forEach((d) => {
        p.ink(W, 0.08).bend([-0.05 * d, 0.6, -1.3 * d, 0.5, -1.25 * d, -0.6, -0.5 * d, -0.1, -0.05 * d, 0.6], true);
        p.ink(W, 0.16, 0.005).bend([-0.05 * d, 0.6, -1.3 * d, 0.5, -1.25 * d, -0.6, -0.5 * d, -0.1, -0.05 * d, 0.6]);
      });
      p.at(0, -0.62, 0.075, () => {
        p.ink(A, 0.12).bend([0, 0.35, -0.95, -0.25, -0.5, -0.7, -0.1, -1, 0, -0.5, 0.1, -1, 0.5, -0.7, 0.95, -0.25, 0, 0.35], true);
        p.ink(A, 0.16, 0.005).bend([0, 0.35, -0.95, -0.25, -0.5, -0.7, -0.1, -1, 0, -0.5, 0.1, -1, 0.5, -0.7, 0.95, -0.25, 0, 0.35]);
      });
    });
    each(3, (i) => p.ink(W, 0.07, 0.003).ring(0.5, 0.9, 0.3 + i * 0.07, false, PI * 1.15, PI * 1.85));
    each(7, (i) => { p.ink(i % 2 ? A : W, 0.12).ring(0.08 + i * 0.14, 0.97, 0.008, true); p.ink(W, 0.08, 0.002).ring(0.08 + i * 0.14, 0.97, 0.016); });
  },
  'public-infrastructure': function infrastructure(p) {
    each(3, (i) => { p.ink(i % 2 ? A : W, 0.08, 0.003); wave(p, 0, 1, 0.88 + i * 0.04, 0.006, 6, i * 2); });
    p.ink(W, 0.08).box(0, 0.74, 1, 0.018, true);
    p.ink(W, 0.16, 0.005).line([0, 0.74, 1, 0.74]); p.ink(W, 0.12, 0.003).line([0, 0.758, 1, 0.758]);
    [0.28, 0.72].forEach((x) => {
      p.ink(W, 0.16, 0.007).line([x - 0.035, 0.86, x, 0.575, x + 0.035, 0.86]);
      p.ink(W, 0.12, 0.004).line([x - 0.022, 0.7, x + 0.022, 0.7]);
      each(6, (i) => { p.ink(i % 2 ? W : A, 0.12, 0.002).line([x, 0.58, x - (i + 1) * 0.04, 0.74]); p.line([x, 0.58, x + (i + 1) * 0.04, 0.74]); });
    });
    each(12, (i) => p.ink(W, 0.1, 0.003).line([0.04 + i * 0.084, 0.749, 0.08 + i * 0.084, 0.749]));
    const crane = (x, y, s, d) => p.at(x, y, s, () => {
      p.ink(W, 0.14, 0.005).line([0, 1.6, 0, -1.25]); p.line([-1.7 * d, -0.9, 0.55 * d, -0.9]);
      p.ink(W, 0.1, 0.002).line([-1.5 * d, -0.9, 0, -1.25, 0.5 * d, -0.9]);
      each(7, (i) => p.line([i % 2 ? 0.1 : -0.1, 1.5 - i * 0.34, i % 2 ? -0.1 : 0.1, 1.16 - i * 0.34]));
      p.ink(A, 0.16, 0.004).line([-1.15 * d, -0.9, -1.15 * d, -0.1]); p.ring(-1.15 * d, 0, 0.1);
      p.ink(A, 0.12).box(0.1 * d - 0.15, -0.85, 0.3, 0.3, true);
    });
    crane(0.86, 0.3, 0.12, 1); crane(0.1, 0.34, 0.085, -1);
    each(2, (i) => tower(p, i ? 0.9 : 0.02, 0.74, 0.08, 0.09, 2, 3));
  },
  pharmaceuticals(p) {
    const strand = (shift, i) => { const pts = []; each(40, (k, t) => pts.push(0.13 + sin(t * 11 + shift) * 0.06, 0.1 + t * 0.9)); p.ink(i, 0.14, 0.005).line(pts); };
    each(26, (i) => { const y = 0.115 + i * 0.034; const dx = sin(((y - 0.1) / 0.9) * 11) * 0.06; p.ink(i % 2 ? A : W, 0.1, 0.003).line([0.13 + dx, y, 0.13 - dx, y]); });
    strand(0, W); strand(PI, A);
    [[0.42, 0.72, 0.5], [0.62, 0.8, -0.4], [0.36, 0.9, -0.2], [0.82, 0.7, 1.1], [0.9, 0.9, 0.3], [0.56, 0.94, 0.9]].forEach(([x, y, a], i) => {
      const dx = cos(a) * 0.035; const dy = sin(a) * 0.035 * 0.75;
      p.ink(W, 0.12, 0.034).line([x - dx, y - dy, x, y]); p.ink(A, i % 2 ? 0.16 : 0.1, 0.034).line([x, y, x + dx, y + dy]);
    });
    [[0.5, 0.82], [0.74, 0.9], [0.3, 0.78]].forEach(([x, y], i) => { p.ink(W, 0.08).ring(x, y, 0.024, true); p.ink(i % 2 ? A : W, 0.16, 0.004).ring(x, y, 0.024); p.line([x - 0.017, y, x + 0.017, y]); });
    p.at(0.66, 0.2, 0.07, () => {
      const atoms = [[0, 0], [1, -0.6], [2, 0], [2, 1.1], [3, -0.6], [1, -1.7], [3.9, 0.1]];
      p.ink(W, 0.12, 0.004); [[0, 1], [1, 2], [2, 3], [2, 4], [1, 5], [4, 6]].forEach(([a, b]) => p.line([...atoms[a], ...atoms[b]]));
      atoms.forEach(([x, y], i) => p.ink(i % 3 ? W : A, 0.16).ring(x, y, i % 2 ? 0.2 : 0.3, true));
    });
    p.at(0.7, 0.62, 0.05, () => { p.ink(W, 0.14, 0.004).box(-2.2, -0.9, 4.4, 1.8); each(8, (i) => p.ink(i % 3 ? W : A, 0.12, 0.003).ring(-1.65 + (i % 4) * 1.1, i < 4 ? -0.42 : 0.42, 0.3)); });
  },
  'medical-technology': function medtech(p) {
    p.ink(W, 0.09, 0.003); beat(p, 0, 1, 0.3, 0.03, 4);
    p.at(0.26, 0.8, 0.16, () => {
      p.ink(W, 0.07).box(-1, -0.75, 2, 1.35, true);
      p.ink(W, 0.16, 0.006).box(-1, -0.75, 2, 1.35);
      p.ink(W, 0.1, 0.003).box(-0.85, -0.6, 1.3, 0.8);
      p.ink(A, 0.16, 0.005); beat(p, -0.8, 0.4, -0.2, 0.22, 2);
      each(3, (i) => p.ink(i ? W : A, 0.14).ring(0.72, -0.45 + i * 0.3, 0.09, true));
      p.ink(W, 0.12, 0.004).line([-0.6, 0.35, 0.6, 0.35]); p.line([0, 0.6, 0, 1.1]); p.line([-0.6, 1.1, 0.6, 1.1]);
    });
    p.at(0.74, 0.86, 0.13, () => {
      p.ink(W, 0.07).ring(0, 0, 1, true);
      p.ink(W, 0.16, 0.007).ring(0, 0, 1); p.ink(A, 0.16, 0.005).ring(0, 0, 0.55);
      p.ink(W, 0.14, 0.005).line([-1.7, 0.72, 1.7, 0.72]); p.ink(W, 0.1).box(-1.5, 0.78, 3, 0.12, true);
    });
    [[1, 0.62, 0.86, 0.62, 0.8, 0.66, 0.66, 0.66], [1, 0.58, 0.9, 0.58, 0.86, 0.555], [1, 0.14, 0.8, 0.14, 0.74, 0.2, 0.6, 0.2], [1, 0.19, 0.86, 0.19, 0.8, 0.25, 0.7, 0.25], [0, 0.16, 0.14, 0.16, 0.2, 0.22, 0.3, 0.22]].forEach((pts, i) => {
      p.ink(i % 2 ? A : W, 0.12, 0.003).line(pts); p.ink(i % 2 ? A : W, 0.16).ring(pts.at(-2), pts.at(-1), 0.008, true);
    });
    p.at(0.16, 0.42, 0.05, () => { p.ink(A, 0.14, 0.004).cap(-1.4, 0, 2.8, 0.4); p.ink(W, 0.12, 0.003).ring(0, 0, 0.75); p.line([0, 0, 0, -0.5]); p.line([0, 0, 0.35, 0.2]); });
  },
  'healthcare-providers': function providers(p) {
    p.at(0.5, 0.92, 0.3, () => {
      p.ink(W, 0.06).box(-1.1, -0.72, 2.2, 0.72, true);
      p.ink(W, 0.09).box(-0.36, -1.28, 0.72, 1.28, true);
      p.ink(W, 0.14, 0.004).line([-1.1, 0, -1.1, -0.72, -0.36, -0.72, -0.36, -1.28, 0.36, -1.28, 0.36, -0.72, 1.1, -0.72, 1.1, 0]);
      p.ink(W, 0.16); plus(p, 0, -1, 0.14, true);
      each(4, (c) => each(3, (r) => [-1, 1].forEach((d) => p.ink((c + r * 2 + d) % 3 ? W : A, (c + r * 2 + d) % 3 ? 0.08 : 0.16).box(d * (0.46 + c * 0.16) - 0.045, -0.62 + r * 0.2, 0.09, 0.11, true))));
      each(2, (c) => each(3, (r) => p.ink(W, 0.08).box(-0.2 + c * 0.28, -0.74 + r * 0.18, 0.12, 0.1, true)));
      p.ink(A, 0.14).box(-0.13, -0.22, 0.26, 0.22, true);
      p.ink(W, 0.14, 0.004).line([-0.3, -0.26, 0.3, -0.26]);
    });
    p.ink(W, 0.14, 0.004).line([0, 0.92, 1, 0.92]);
    tree(p, 0.08, 0.92, 0.035); tree(p, 0.92, 0.92, 0.04); tree(p, 0.15, 0.92, 0.025);
    p.at(0.78, 0.24, 0.12, () => {
      p.ink(W, 0.16, 0.006).bend([-0.6, -1, -0.6, 0.3, 0, 0.3, 0.6, 0.3, 0.6, -1]);
      p.ink(W, 0.16).ring(-0.6, -1.06, 0.09, true); p.ring(0.6, -1.06, 0.09, true);
      p.ink(A, 0.16, 0.006).bend([0, 0.3, 0, 1.05, 0.7, 1.05]);
      p.ring(0.98, 1.05, 0.28); p.ink(A, 0.12).ring(0.98, 1.05, 0.13, true);
    });
    p.at(0.15, 0.26, 0.05, () => { p.ink(A, 0.14, 0.004); plus(p, 0, 0, 1); p.ink(W, 0.1, 0.003).ring(0, 0, 1.5); });
    each(6, (i) => p.ink(W, 0.1, 0.003).line([0.39 + i * 0.04, 0.96, 0.41 + i * 0.04, 0.96]));
  },
  tech(p) {
    [[0.6, 0.78, 0.72, 0.78, 0.8, 0.7, 1, 0.7], [0.6, 0.84, 0.78, 0.84, 0.86, 0.92, 1, 0.92], [0.4, 0.78, 0.3, 0.78, 0.2, 0.68, 0, 0.68], [0.4, 0.84, 0.22, 0.84, 0.14, 0.92, 0, 0.92],
      [0.46, 0.9, 0.46, 0.95, 0.4, 1], [0.54, 0.9, 0.54, 0.96, 0.6, 1], [0.46, 0.72, 0.46, 0.66, 0.36, 0.6, 0.2, 0.6], [0.54, 0.72, 0.54, 0.64, 0.62, 0.59, 0.82, 0.59],
      [0, 0.14, 0.2, 0.14, 0.28, 0.21, 0.46, 0.21], [1, 0.3, 0.8, 0.3, 0.72, 0.23, 0.6, 0.23], [1, 0.1, 0.9, 0.1, 0.84, 0.15]].forEach((pts, i) => {
      p.ink(i % 3 === 1 ? A : W, 0.13, 0.004).line(pts);
      for (let k = 2; k < pts.length; k += 2) if (k === pts.length - 2 || i % 2) { p.ink(i % 3 === 1 ? A : W, 0.16, 0.003).ring(pts[k], pts[k + 1], 0.011); }
    });
    p.at(0.5, 0.81, 0.1, () => {
      p.ink(W, 0.08).box(-1, -1, 2, 2, true);
      p.ink(W, 0.16, 0.006).box(-1, -1, 2, 2); p.ink(A, 0.16, 0.004).box(-0.55, -0.55, 1.1, 1.1);
      each(5, (i) => { const v = -0.7 + i * 0.35; p.ink(W, 0.14, 0.004).line([v, -1, v, -1.25]); p.line([v, 1, v, 1.25]); p.line([-1, v, -1.25, v]); p.line([1, v, 1.25, v]); });
      p.ink(A, 0.14).ring(0, 0, 0.18, true);
    });
    p.at(0.12, 0.33, 0.06, () => { p.ink(A, 0.16, 0.007).line([0.5, -1, -0.5, 0, 0.5, 1]); p.line([1.3, 1.15, 1.9, -1.15]); p.line([2.7, -1, 3.7, 0, 2.7, 1]); });
    p.at(0.82, 0.42, 0.05, () => [-1, 1].forEach((d) => p.ink(W, 0.14, 0.006).bend([0.9 * d, -1.3, 0.35 * d, -1.3, 0.35 * d, -0.6, 0.35 * d, 0, 0 * d, 0, 0.35 * d, 0, 0.35 * d, 0.6, 0.35 * d, 1.3, 0.9 * d, 1.3])));
    each(9, (i) => p.ink(i % 4 ? W : A, 0.1).box(0.04 + i * 0.022, 0.4 + ((i * 5) % 3) * 0.016, 0.012, 0.009, true));
  },
  entertainment(p) {
    p.ink(W, 0.05).fill([0.06, 0, 0.2, 0, 0.98, 0.8, 0.42, 0.8]);
    p.ink(A, 0.05).fill([0.94, 0, 0.8, 0, 0.02, 0.8, 0.58, 0.8]);
    [0.13, 0.87].forEach((x, i) => { p.ink(i ? A : W, 0.14).ring(x, 0.01, 0.045, true); p.ink(W, 0.12, 0.004).ring(x, 0.01, 0.065); });
    p.ink(W, 0.07).box(0, 0.8, 1, 0.13, true);
    p.ink(W, 0.14, 0.004).line([0, 0.8, 1, 0.8]); p.line([0, 0.93, 1, 0.93]);
    each(24, (i) => { p.ink(W, 0.14).box(0.012 + i * 0.042, 0.808, 0.02, 0.014, true); p.box(0.012 + i * 0.042, 0.908, 0.02, 0.014, true); });
    each(5, (i) => { p.ink(i % 2 ? A : W, 0.14, 0.004).box(0.03 + i * 0.198, 0.832, 0.16, 0.066); if (i % 2) p.ink(A, 0.07).box(0.03 + i * 0.198, 0.832, 0.16, 0.066, true); });
    p.at(0.5, 0.685, 0.07, () => { p.ink(A, 0.16, 0.007).ring(0, 0, 1); p.ink(A, 0.16).fill([-0.3, -0.5, 0.6, 0, -0.3, 0.5]); });
    [[0.3, 0.2, 0.022], [0.7, 0.24, 0.016], [0.5, 0.12, 0.012], [0.1, 0.36, 0.014], [0.9, 0.4, 0.02], [0.84, 0.62, 0.012], [0.18, 0.64, 0.016]].forEach(([x, y, s], i) => { p.ink(i % 2 ? A : W, 0.14); sparkle(p, x, y, s); });
    p.at(0.14, 0.97, 0.05, () => { p.ink(W, 0.12, 0.004); slab(p, 0, 0, 1.6, 0.3, 0); each(5, (i) => p.line([-1.3 + i * 0.6, -0.3, -1 + i * 0.6, 0.3])); });
  },
  telecom(p) {
    const top = [0.5, 0.6];
    each(4, (i) => { p.ink(A, 0.14 - i * 0.02, 0.005).ring(top[0], top[1], 0.07 + i * 0.065, false, -0.55, 0.55); p.ring(top[0], top[1], 0.07 + i * 0.065, false, PI - 0.55, PI + 0.55); });
    p.at(0.5, 0.94, 0.3, () => {
      p.ink(W, 0.16, 0.006).line([-0.3, 0, -0.04, -1.5, 0.04, -1.5, 0.3, 0]);
      const zig = [];
      each(8, (i, t) => zig.push((i % 2 ? 1 : -1) * (0.3 - t * 0.26), -t * 1.5));
      p.ink(W, 0.12, 0.003).line(zig);
      each(3, (i) => p.line([-0.24 + i * 0.07, -0.4 - i * 0.4, 0.24 - i * 0.07, -0.4 - i * 0.4]));
      p.ink(A, 0.16).ring(0, -1.5, 0.045, true);
      p.ink(A, 0.14, 0.005).ring(-0.16, -1.05, 0.1, false, 1.2, 4.3); p.ring(0.17, -0.8, 0.1, false, -1.2, 2);
    });
    p.ink(W, 0.14, 0.004).line([0, 0.94, 1, 0.94]);
    each(2, (i) => tower(p, i ? 0.8 : 0.04, 0.94, 0.16, 0.1 + i * 0.05, 4, 3 + i));
    const nodes = [[0.08, 0.18], [0.24, 0.1], [0.38, 0.24], [0.56, 0.12], [0.7, 0.26], [0.86, 0.14], [0.94, 0.32], [0.2, 0.34]];
    [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [2, 7], [0, 7], [1, 3], [4, 6]].forEach(([a, b], i) => p.ink(i % 3 ? W : A, 0.1, 0.003).line([...nodes[a], ...nodes[b]]));
    nodes.forEach(([x, y], i) => { p.ink(i % 3 ? W : A, 0.16).ring(x, y, 0.012, true); p.ink(W, 0.1, 0.003).ring(x, y, 0.022); });
  },
  'digital-media': function media(p) {
    p.at(0.5, 0.79, 0.2, () => {
      p.ink(W, 0.08, 0.004).box(-0.65, -0.98, 1.9, 1.2); p.ink(W, 0.12, 0.004).box(-0.8, -0.8, 1.9, 1.2);
      p.ink(W, 0.08).box(-0.95, -0.62, 1.9, 1.2, true);
      p.ink(W, 0.16, 0.006).box(-0.95, -0.62, 1.9, 1.2);
      p.ink(A, 0.16).fill([-0.18, -0.3, 0.3, -0.02, -0.18, 0.26]);
      p.ink(A, 0.14, 0.004).ring(0, -0.02, 0.5);
      p.ink(W, 0.14, 0.004).line([-0.75, 0.42, 0.75, 0.42]); p.ink(A, 0.16).ring(-0.2, 0.42, 0.05, true);
    });
    each(6, (c) => each(4, (r) => { if ((c * 3 + r * 5) % 4) p.ink((c + r) % 3 ? W : A, 0.06 + ((c * 2 + r * 3) % 4) * 0.03).box(0.03 + c * 0.036, 0.86 + r * 0.027, 0.03, 0.0225, true); }));
    each(18, (i) => { const hh = 0.008 + abs(sin(i * 1.3)) * 0.045; p.ink(i % 4 ? W : A, 0.12).box(0.58 + i * 0.022, 0.925 - hh, 0.012, hh * 2, true); });
    p.at(0.8, 0.24, 0.11, () => { p.ink(W, 0.14, 0.005).ring(0, 0, 1); p.ink(W, 0.12, 0.004).line([-0.3, -0.5, 0.6, 0, -0.3, 0.5], true); p.ink(A, 0.12, 0.003).ring(0, 0, 1.3, false, -0.8, 0.8); });
    p.at(0.14, 0.26, 0.06, () => { p.ink(A, 0.16, 0.005).line([-0.6, -1, -0.6, 0.9, -0.1, 0.45, 0.25, 1.2, 0.55, 1.05, 0.2, 0.3, 0.85, 0.3], true); });
    each(3, (i) => { p.ink(W, 0.1, 0.003).box(0.3 + i * 0.14, 0.14, 0.1, 0.075); p.ink(i === 1 ? A : W, 0.08).box(0.3 + i * 0.14, 0.14, 0.1, 0.045, true); });
  },
};

/**
 * Draws the scene of `kind` over a picture that already holds the page's tones. A kind with no scene draws nothing.
 * @param {any} ctx A 2D canvas context. @param {number} width @param {number} height @param {string | null} kind @param {string | null} accent
 */
export function paintScene(ctx, width, height, kind, accent) {
  const scene = kind && Object.hasOwn(SCENES, kind) ? SCENES[kind] : null;
  if (!scene) return;
  // One unit of a drawn object: the picture's width, or three quarters of its height where that is less (a background is 3:4).
  const unit = Math.min(width, height * 0.75);
  // Where a point lands: across the whole picture, or, inside `at`, about one place in one size both ways.
  let [ox, oy, kx, ky] = [0, 0, width, height];
  const X = (x) => ox + x * kx;
  const Y = (y) => oy + y * ky;
  const trace = (pts, close) => {
    ctx.beginPath();
    ctx.moveTo(X(pts[0]), Y(pts[1]));
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(X(pts[i]), Y(pts[i + 1]));
    if (close) ctx.closePath();
  };
  const p = {
    /** The ink for what follows: white or the accent, how faint, and how thick a line (a part of the unit). */
    ink(which, alpha, thick = 0.004) {
      const colour = which === A && accent ? accent : '#FFFFFF';
      ctx.fillStyle = colour; ctx.strokeStyle = colour;
      ctx.globalAlpha = Math.max(0.04, Math.min(0.16, alpha)) * STRENGTH;
      ctx.lineWidth = Math.max(1, unit * thick);
      return p;
    },
    at(x, y, size, draw) { const was = [ox, oy, kx, ky]; [ox, oy] = [X(x), Y(y)]; kx = size * unit; ky = kx; draw(); [ox, oy, kx, ky] = was; },
    line(pts, close) { trace(pts, close); ctx.stroke(); },
    fill(pts) { trace(pts, true); ctx.fill(); },
    box(x, y, bw, bh, solid) { trace([x, y, x + bw, y, x + bw, y + bh, x, y + bh], true); if (solid) ctx.fill(); else ctx.stroke(); },
    ring(x, y, r, solid, from = 0, to = TAU) { ctx.beginPath(); ctx.arc(X(x), Y(y), r * kx, from, to); if (solid) ctx.fill(); else ctx.stroke(); },
    wedge(x, y, r, from, to) { ctx.beginPath(); ctx.moveTo(X(x), Y(y)); ctx.arc(X(x), Y(y), r * kx, from, to); ctx.closePath(); ctx.fill(); },
    /** A bar with round ends, lying from `x` for `long` (or standing from `y`), `r` thick each way. */
    cap(x, y, long, r, upright, solid) {
      ctx.beginPath();
      if (upright) { ctx.arc(X(x), Y(y), r * kx, PI, TAU); ctx.arc(X(x), Y(y) + long * kx, r * kx, 0, PI); } else { ctx.arc(X(x), Y(y), r * kx, PI / 2, PI * 1.5); ctx.arc(X(x) + long * kx, Y(y), r * kx, -PI / 2, PI / 2); }
      ctx.closePath();
      if (solid) ctx.fill(); else ctx.stroke();
    },
    /** A curve: a start, then a turning point and an end, as often as wanted; `tail` adds straight corners before it is closed. */
    bend(pts, solid, tail = []) {
      ctx.beginPath();
      ctx.moveTo(X(pts[0]), Y(pts[1]));
      for (let i = 2; i < pts.length; i += 4) ctx.quadraticCurveTo(X(pts[i]), Y(pts[i + 1]), X(pts[i + 2]), Y(pts[i + 3]));
      for (let i = 0; i < tail.length; i += 2) ctx.lineTo(X(tail[i]), Y(tail[i + 1]));
      if (solid) { ctx.closePath(); ctx.fill(); } else ctx.stroke();
    },
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  scene(p);
}
