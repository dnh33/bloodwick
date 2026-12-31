// Surfaces that repeat, for models whose shapes come from formulas: brass, glaze, rock, sand, bark, planks, sailcloth, paint.
// Each is one small square of colour, relief and roughness, worked out here and laid on every side of a model. So a large
// shape costs 16 to 87 kilobytes instead of a baked picture of its own. The colour in the corners stays and is multiplied.
//   m.stuff('brass', { surface: brass })                         in a script with sculpt.mjs
//   node surfaces.mjs FILE.glb MATERIAL=brass MATERIAL=hull      on a model that is there already
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { jpeg } from './jpeg.mjs';

const { abs, min, max, floor, hypot, round, sqrt, sin, PI, imul } = Math;
const tau = PI * 2;
const clamp = (t, a = 0, b = 1) => max(a, min(b, t)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), hash = (x, y, s) => { let h = imul(x, 0x27d4eb2d) ^ imul(y, 0x165667b1) ^ imul(s, 0x1b873593); h = imul(h ^ h >>> 15, 0x85ebca6b); h = imul(h ^ h >>> 13, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const wrap = (i, n) => ((i % n) + n) % n;
/** Soft chance over the square, 0 to 1, with `a` by `b` waves, that goes on over its edges. */
const soft = (x, y, a, b = a, s = 0) => { const i = floor(x * a), j = floor(y * b), u = ease(0, 1, x * a - i), v = ease(0, 1, y * b - j), at = (p, q) => hash(wrap(p, a), wrap(q, b), s); return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v); };
const cloud = (x, y, a, b = a, s = 0, n = 4) => { let sum = 0, w = 0.5, all = 0; for (let k = 0; k < n; k++) { sum += w * soft(x, y, a << k, b << k, s + k); all += w; w /= 2; } return sum / all; };
/** How far it is to the nearest border between cells, in cells: for cracks and scales. */
const cells = (x, y, a, s = 0) => { let one = 9, two = 9, who = 0; const X = x * a, Y = y * a; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const i = floor(X) + p, j = floor(Y) + q, k = wrap(i, a), l = wrap(j, a), d = hypot(i + hash(k, l, s) - X, j + hash(k, l, s + 1) - Y); if (d < one) { two = one; one = d; who = hash(k, l, s + 2); } else if (d < two) two = d; } return { edge: two - one, who }; };
/** Round spots: 1 in the middle of one, 0 outside. `few`: how many of the places have one; each has its own size. */
const spots = (x, y, a, few, s) => { let most = 0; const X = x * a, Y = y * a; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const i = floor(X) + p, j = floor(Y) + q, k = wrap(i, a), l = wrap(j, a); if (hash(k, l, s) > few) continue; const r = 0.12 + 0.36 * hash(k, l, s + 3) ** 2, d = hypot(i + hash(k, l, s + 1) - X, (j + hash(k, l, s + 2) - Y) * (0.8 + 0.4 * hash(k, l, s + 4))); most = max(most, 1 - ease(r * 0.6, r, d)); } return most; };
/** Thin scratches: 1 on one of them. */
const scratches = (x, y, many, s) => { let most = 0; for (let k = 0; k < many; k++) { const a = hash(k, 1, s), b = hash(k, 2, s), t = (hash(k, 3, s) - 0.5) * 2, long = 0.08 + hash(k, 4, s) * 0.3, side = k % 2, [p, q] = side ? [y, x] : [x, y], along = wrap(p - a, 1), off = abs(wrap(q - b - along * t + 0.5, 1) - 0.5); if (along < long) most = max(most, (1 - ease(0.0008, 0.0035, off)) * sin(PI * along / long)); } return most; };

/** `each`: metres that one square covers. `size`: texels. `look(x, y)`, both 0 to 1 and y up: `c` colour, `r` roughness, `m` metal, `h` relief in metres, `o` how open. */
export const brass = { each: 0.5, size: 256, look(x, y) {
  const old = cloud(x, y, 3, 3, 1, 5), hand = cloud(x, y, 9, 9, 7, 5), pit = spots(x, y, 46, 0.14, 3), dent = cells(x, y, 8, 20), cut = scratches(x, y, 34, 40), brown = ease(0.30, 0.80, 0.6 * old + 0.4 * hand), seam = 1 - ease(0, 0.12, dent.edge), green = ease(0.62, 0.80, cloud(x, y, 4, 4, 3, 5)) * ease(0.4, 0.7, hand);
  let c = blend([1, 0.98, 0.93], [0.64, 0.54, 0.44], brown); c = blend(c, [0.36, 0.27, 0.19], pit * 0.8 + seam * 0.18); c = blend(c, [0.52, 0.66, 0.56], green * 0.45); c = blend(c, [1, 0.99, 0.93], cut * 0.6);
  return { c, r: 0.24 + 0.30 * brown + 0.25 * pit + 0.2 * green - 0.05 * cut + 0.05 * soft(x, y, 60), m: 0.75 - 0.25 * brown - 0.4 * green - 0.3 * pit, h: 0.0013 * ease(0, 0.6, dent.edge) + 0.0008 * hand - 0.0005 * pit - 0.0005 * cut, o: 1 - 0.3 * pit };
} };
export const iron = { each: 0.4, size: 256, look(x, y) {
  const s = cloud(x, y, 4, 4, 11, 6), rust = ease(0.45, 0.75, s), pit = spots(x, y, 30, 0.35, 5), scale = cells(x, y, 11, 9);
  let c = blend([0.90, 0.90, 0.94], [0.70, 0.68, 0.70], 0.5 * scale.who + 0.5 * soft(x, y, 7)); c = blend(c, [0.80, 0.52, 0.34], rust * 0.75); c = blend(c, [0.36, 0.26, 0.2], pit * 0.7);
  return { c, r: 0.40 + 0.40 * rust + 0.15 * pit + 0.08 * scale.who, m: 0.9 - 0.7 * rust, h: 0.0012 * ease(0, 0.5, scale.edge) - 0.0012 * pit + 0.0010 * rust * soft(x, y, 80), o: 1 - 0.3 * pit };
} };
/** Glazed tiles by hand: the glaze lies in waves, is thin in places, and has a net of fine cracks with dirt in them. */
export const glaze = { each: 0.42, size: 256, look(x, y) {
  const pool = cloud(x, y, 4, 4, 2, 5), net = cells(x + 0.02 * (cloud(x, y, 9, 9, 8) - 0.5), y, 15, 30), crack = (1 - ease(0.02, 0.07, net.edge)) * ease(0.42, 0.6, cloud(x, y, 4, 4, 6)), chip = spots(x, y, 9, 0.10, 15), pin = spots(x, y, 34, 0.18, 4);
  let c = blend([1, 1, 1], [0.74, 0.77, 0.80], ease(0.3, 0.75, pool)); c = blend(c, [0.40, 0.36, 0.32], crack * 0.45 + pin * 0.5); c = blend(c, [0.86, 0.72, 0.58], chip * 0.9);
  return { c, r: 0.09 + 0.10 * pool + 0.25 * crack + 0.65 * chip, m: 0, h: 0.0045 * pool + 0.0003 * net.who - 0.0003 * crack - 0.0014 * chip - 0.0005 * pin, o: 1 - 0.2 * crack };
} };
/** Rock in layers: y is up on every side that stands. */
export const rock = { each: 1.6, size: 384, look(x, y) {
  const bend = 0.16 * (cloud(x, y, 2, 2, 3, 5) - 0.5), Y = y + bend, big = cloud(x, y, 3, 3, 1, 6), fine = cloud(x, y, 36, 36, 60, 3), bed = Y * 7 + 0.5 * hash(1, 1, 1), n = floor(bed), t = bed - n, own = hash(wrap(n, 7), 4, 8), thin = soft(x, Y, 4, 42, 50);
  const ledge = ease(0, 0.16, t) * (1 - 0.55 * ease(0.3, 1, t)), under = (1 - ease(0, 0.10, t)) * ease(0.35, 0.6, cloud(x, y, 5, 3, 71)), rift = cells(x + bend, y + bend, 2, 70), crack = (1 - ease(0.004, 0.030, rift.edge)) * ease(0.44, 0.58, cloud(x, y, 6, 6, 77)), pit = spots(x, y, 30, 0.22, 95), lichen = ease(0.56, 0.74, cloud(x, y, 5, 5, 33, 6));
  let c = blend([1, 0.95, 0.88], [0.68, 0.59, 0.50], clamp(0.45 * own + 0.35 * thin + 0.5 * (big - 0.3))); c = c.map((v) => v * (0.80 + 0.28 * fine)); c = blend(c, [0.80, 0.80, 0.64], lichen * 0.35); c = blend(c, [0.26, 0.21, 0.18], clamp(crack * 0.8 + under * 0.7 + pit * 0.4));
  return { c, r: 0.80 + 0.14 * fine - 0.06 * lichen, m: 0, h: 0.060 * big + 0.020 * ledge * (0.4 + own) + 0.004 * thin + 0.009 * fine - 0.018 * crack - 0.006 * pit, o: 1 - 0.5 * crack - 0.4 * under };
} };
/** The same for small things that nobody sees from near. */
export const grit = { ...rock, each: 0.8, size: 128 };
/** Sand that wind and water have drawn into ripples, with grit and bits of shell. */
export const sand = { each: 1.5, size: 384, look(x, y) {
  const w = (cloud(x, y, 3, 3, 5) - 0.5) * 0.22, t = wrap((y + w) * 11, 1), ripple = t < 0.7 ? ease(0, 0.7, t) : 1 - ease(0.7, 1, t), calm = ease(0.40, 0.62, cloud(x, y, 2, 2, 9)), grit = soft(x, y, 170, 170, 2), stone = spots(x, y, 40, 0.07, 14), shell = spots(x, y, 26, 0.05, 25), R = ripple * (1 - 0.8 * calm);
  let c = blend([0.80, 0.75, 0.69], [1, 0.98, 0.94], 0.25 + 0.6 * R + 0.3 * (cloud(x, y, 5, 5, 40) - 0.5)); c = c.map((v) => v * (0.86 + 0.2 * grit)); c = blend(c, [0.46, 0.39, 0.34], stone * 0.8); c = blend(c, [1, 0.99, 0.97], shell);
  return { c, r: 0.93 - 0.35 * shell - 0.12 * stone, m: 0, h: 0.012 * R + 0.0016 * grit + 0.005 * stone + 0.004 * shell, o: 0.86 + 0.14 * ripple };
} };
export const bark = { each: 0.7, size: 256, look(x, y) {
  const fibre = soft(x + 0.02 * cloud(x, y, 4, 4, 1), y, 44, 4, 3), coarse = cloud(x, y, 9, 4, 8, 5), t = wrap(y * 4 + 0.35 * cloud(x, y, 6, 2, 30), 1), ring = 1 - ease(0, 0.10, min(t, 1 - t)), gap = ease(0.68, 0.80, soft(x, y, 22, 5, 19));
  let c = blend([1, 0.94, 0.86], [0.60, 0.50, 0.40], clamp(0.9 * coarse + 0.5 * (fibre - 0.5))); c = blend(c, [0.26, 0.19, 0.14], clamp(gap * 0.7 + ring * 0.55));
  return { c, r: 0.82 + 0.14 * fibre, m: 0, h: 0.005 * fibre + 0.006 * coarse + 0.006 * t - 0.006 * gap - 0.005 * ring, o: 1 - 0.4 * gap - 0.3 * ring };
} };
/** Planks along x with nails, tarred joints and worn paint. */
export const planks = { each: 1.6, size: 384, look(x, y) {
  const n = 8, row = floor(y * n), t = y * n - row, joint = 1 - ease(0.025, 0.07, min(t, 1 - t)), start = hash(row, 1, 5), along = wrap(x - start, 1), butt = 1 - ease(0.002, 0.006, min(along, 1 - along)), own = hash(row, 2, 5);
  const grain = soft(x, y + 0.01 * cloud(x, y, 4, 8, 2), 5, 120, 31), wave = cloud(x, y, 3, 24, 12), nail = [0.02, 0.5, 0.52, 0.98].reduce((m, q) => max(m, 1 - ease(0.0045, 0.0065, hypot(along - q, (abs(t - 0.5) - 0.28) / n))), 0), run = nail ? 0 : [0.02, 0.5, 0.98].reduce((m, q) => max(m, (1 - ease(0.003, 0.014, abs(along - q))) * 0.5), 0);
  let c = blend([1, 0.93, 0.84], [0.62, 0.50, 0.40], clamp(0.55 * wave + 0.45 * own)); c = c.map((v) => v * (0.80 + 0.3 * grain)); c = blend(c, [0.30, 0.22, 0.17], clamp(run * soft(x, y, 30, 60, 3) + 0.95 * max(joint, butt))); c = blend(c, [0.44, 0.30, 0.22], nail);
  return { c, r: 0.72 + 0.2 * grain - 0.15 * nail, m: 0, h: 0.0024 * grain + 0.004 * own + 0.002 * wave - 0.012 * max(joint, butt) + 0.002 * nail, o: 1 - 0.5 * max(joint, butt) };
} };
/** Sailcloth: lengths sewn together, wrinkles that pull at the seams, stains of salt and rain. A weave would only flicker. */
export const canvas = { each: 1.8, size: 384, look(x, y) {
  const t = wrap(x * 3, 1), seam = 1 - ease(0.010, 0.022, abs(t - 0.5)), hem = 1 - ease(0.05, 0.07, abs(t - 0.5)), stitch = ease(0.35, 0.6, abs(wrap(y * 60, 1) - 0.5) * 2) * (1 - ease(0.004, 0.010, abs(abs(t - 0.5) - 0.045))), fold = cloud(x, y + 0.2 * cloud(x, y, 2, 2, 4), 7, 3, 18), pull = soft(x, y, 3, 16, 44) * ease(0.35, 0.05, abs(t - 0.5)), stain = ease(0.35, 0.80, cloud(x, y, 3, 2, 60, 6)), fine = 0.4 * soft(x, y, 150, 150, 7) + 0.3 * (sin(x * tau * 128) * sin(y * tau * 128) + 1);
  let c = blend([1, 0.99, 0.96], [0.74, 0.66, 0.54], stain * 0.6); c = c.map((v) => v * (0.88 + 0.16 * fine) * (1 - 0.12 * hem)); c = blend(c, [0.50, 0.42, 0.33], clamp(seam * 0.55 + stitch * 0.6));
  return { c, r: 0.88 + 0.08 * fine, m: 0, h: 0.022 * fold + 0.006 * pull + 0.0016 * hem - 0.0014 * seam + 0.0009 * stitch + 0.0003 * fine, o: 1 - 0.2 * seam };
} };
/** Painted plates of a machine: joints, screws, chips down to the metal, streaks of dirt. */
export const hull = { each: 1.2, size: 384, look(x, y) {
  const X = x * 4, Y = y * 3, q = floor(Y), i = floor(X + (q % 2) * 0.5), a = wrap(X + (q % 2) * 0.5, 1), b = Y - q, side = min(min(a, 1 - a) * 0.25, min(b, 1 - b) / 3), joint = 1 - ease(0.0025, 0.006, side), who = hash(wrap(i, 4), q, 3), screw = 1 - ease(0.004, 0.0055, hypot((min(a, 1 - a) * 0.25) - 0.022, (min(b, 1 - b) / 3) - 0.022));
  const chip = ease(0.76, 0.79, cloud(x, y, 26, 26, 5, 3) + 0.22 * (1 - ease(0.003, 0.016, side)) + 0.16 * (cloud(x, y, 3, 3, 9) - 0.5)), streak = ease(0.48, 0.75, soft(x, y, 40, 3, 13)) * ease(0.40, 0.65, cloud(x, y, 4, 2, 17)), cut = scratches(x, y, 30, 60), dust = cloud(x, y, 4, 4, 21);
  let c = [1, 1, 1].map((v) => v * (0.80 + 0.14 * who + 0.10 * (dust - 0.5))); c = blend(c, [0.50, 0.44, 0.38], streak * 0.55); c = blend(c, [0.62, 0.62, 0.64], clamp(chip + cut * 0.6)); c = blend(c, [0.16, 0.15, 0.15], joint * 0.9); c = blend(c, [0.55, 0.55, 0.57], screw);
  return { c, r: 0.42 + 0.22 * dust + 0.2 * streak - 0.12 * chip, m: clamp(0.25 + 0.7 * chip + 0.6 * screw), h: 0.0010 * who - 0.0040 * joint - 0.0009 * chip - 0.0005 * cut + 0.0010 * screw + 0.0003 * dust, o: 1 - 0.5 * joint };
} };
/** Clean metal, brushed along x, with a bloom of heat and a few knocks. */
export const steel = { each: 0.6, size: 256, look(x, y) {
  const line = soft(x, y, 3, 110, 7), wide = soft(x, y, 2, 26, 9), heat = cloud(x, y, 3, 3, 31, 5), knock = spots(x, y, 13, 0.10, 12), cut = scratches(x, y, 22, 77), soot = ease(0.55, 0.85, cloud(x, y, 5, 5, 55, 5));
  let c = blend([1, 1, 1], [0.80, 0.80, 0.84], 0.5 * line + 0.5 * wide); c = blend(c, [0.88, 0.74, 0.60], ease(0.5, 0.8, heat) * 0.6); c = blend(c, [0.34, 0.33, 0.34], soot * 0.6);
  return { c, r: 0.20 + 0.16 * line + 0.10 * wide + 0.30 * soot - 0.06 * cut, m: 1 - 0.35 * soot, h: 0.0004 * line + 0.0004 * wide - 0.0016 * knock - 0.0004 * cut, o: 1 - 0.15 * knock };
} };
export const SURFACES = { brass, iron, glaze, rock, sand, bark, planks, canvas, hull, steel, grit };

/** The three pictures of a surface, as JPEG: { color, surface (closed-in places, roughness, metal), normal }. */
const known = new Map();
export function pictures(s) {
  if (known.has(s)) return known.get(s);
  const n = s.size, looks = [], byte = (v) => max(0, min(255, round(v * 255))), color = Buffer.alloc(n * n * 3), normal = Buffer.alloc(n * n * 3), half = n / 2, surface = Buffer.alloc(half * half * 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) looks.push(s.look((i + 0.5) / n, 1 - (j + 0.5) / n));
  const high = (i, j) => looks[wrap(j, n) * n + wrap(i, n)].h, step = 2 * s.each / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const l = looks[j * n + i], t = (j * n + i) * 3, a = -(high(i + 1, j) - high(i - 1, j)) / step, b = (high(i, j + 1) - high(i, j - 1)) / step, w = 1 / sqrt(a * a + b * b + 1);
    for (let k = 0; k < 3; k++) color[t + k] = byte(l.c[k]);
    normal[t] = byte(a * w * 0.5 + 0.5); normal[t + 1] = byte(b * w * 0.5 + 0.5); normal[t + 2] = byte(w * 0.5 + 0.5);
  }
  for (let j = 0; j < half; j++) for (let i = 0; i < half; i++) for (const [k, of] of [[0, (l) => l.o ?? 1], [1, (l) => l.r], [2, (l) => l.m]]) surface[(j * half + i) * 3 + k] = byte([0, 1].reduce((m, q) => m + [0, 1].reduce((g, p) => g + of(looks[(j * 2 + q) * n + i * 2 + p]), 0), 0) / 4);
  known.set(s, { color: jpeg(color, n, n, 76), normal: jpeg(normal, n, n, 74), surface: jpeg(surface, half, half, 72) });
  return known.get(s);
}

/** Lays a square on every triangle from the side that it looks to. Corners between two sides are there twice, so nothing is
 *  drawn out: { from: which corner each new one was, uv, idx }. */
export function sides(pos, idx, each) {
  const from = [], uv = [], out = [], there = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((q) => pos[idx[i + k] * 3 + q])), e = b.map((v, k) => v - a[k]), f = c.map((v, k) => v - a[k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], m = n.map(abs), way = m[1] >= max(m[0], m[2]) ? 1 : m[0] > m[2] ? 0 : 2, side = way * 2 + (n[way] < 0 ? 1 : 0);
    for (const [k, p] of [a, b, c].entries()) {
      const key = idx[i + k] * 6 + side; let at = there.get(key);
      if (at === undefined) {
        at = from.length; there.set(key, at); from.push(idx[i + k]);
        // each of the six gets another piece of the picture, and its letters would not be mirrored
        const s = side & 1 ? -1 : 1, [u, v] = way === 1 ? [p[0], -p[2] * s] : way === 0 ? [-p[2] * s, p[1]] : [p[0] * s, p[1]];
        uv.push(u / each + side * 0.37, -v / each + (way === 1 ? 0.21 : 0));
      }
      out.push(at);
    }
  }
  return { from, uv, idx: out };
}

/** The same .glb with surfaces on some of its materials, by their names: { hull_0: hull }. */
export function lay(glb, laid) {
  const long = glb.readUInt32LE(12), doc = JSON.parse(glb.subarray(20, 20 + long)), old = glb.subarray(28 + long), chunks = [], views = []; let size = 0;
  const wide = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, kinds = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }; doc.materials ??= [];
  for (const name of Object.keys(laid)) if (!doc.materials.some((m) => m.name === name)) throw Error(`no material is called ${name}: there are ${doc.materials.map((m) => m.name ?? 'one without a name').join(', ') || 'none in this file'}`);
  // whatever isn't carried over would be broken in silence, so it is refused before anything is written
  const parts = (doc.meshes ?? []).flatMap((m) => m.primitives), all = doc.accessors ?? [], no = (what) => { throw Error(`no surface can be laid on this file: ${what}`); };
  if (doc.skins?.length || doc.animations?.length || parts.some((p) => p.targets)) no('it has bones, clips or shapes, which would be lost. Lay it on before the file gets them');
  if (doc.extensionsRequired?.length) no(`it needs ${doc.extensionsRequired.join(', ')}. Save it without`);
  if (parts.some((p) => (p.mode ?? 4) !== 4 || p.indices === undefined)) no('its triangles have to be a plain list with indices, no strips, fans, lines or points');
  if (all.some((a) => a.sparse || a.bufferView === undefined || a.normalized || !wide[a.type] || !kinds[a.componentType])) no('its corners have to be whole numbers or floats, not sparse and not packed');
  if ((doc.images ?? []).some((i) => i.bufferView === undefined) || doc.buffers?.length !== 1 || doc.buffers[0].uri) no('its pictures and numbers have to lie inside the file');
  for (const m of doc.materials) if (laid[m.name] && (m.normalTexture || m.pbrMetallicRoughness?.baseColorTexture || m.pbrMetallicRoughness?.metallicRoughnessTexture)) no(`${m.name} has pictures already. Start from the file as it was without them`);
  const bin = (b, more = {}) => { const pad = -b.length & 3; views.push({ buffer: 0, byteOffset: size, byteLength: b.length, ...more }); chunks.push(b, Buffer.alloc(pad)); size += b.length + pad; return views.length - 1; };
  const read = (a) => { const { bufferView, byteOffset = 0, count, type, componentType } = doc.accessors[a], v = doc.bufferViews[bufferView], T = kinds[componentType], n = wide[type], step = v.byteStride ?? n * T.BYTES_PER_ELEMENT, out = new T(count * n); for (let i = 0; i < count; i++) { const o = (v.byteOffset ?? 0) + byteOffset + i * step; out.set(new T(Uint8Array.from(old.subarray(o, o + n * T.BYTES_PER_ELEMENT)).buffer), i * n); } return out; };
  const accessors = [], write = (data, like, target) => { const a = { ...like, bufferView: bin(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { target }), byteOffset: 0, count: data.length / wide[like.type] }; delete a.min; delete a.max; if (like.type === 'VEC3' && like.min) { a.min = [0, 1, 2].map((k) => data.reduce((m, v, i) => (i % 3 === k ? min(m, v) : m), Infinity)); a.max = [0, 1, 2].map((k) => data.reduce((m, v, i) => (i % 3 === k ? max(m, v) : m), -Infinity)); } accessors.push(a); return accessors.length - 1; };
  const used = new Map();
  for (const p of parts) {
    const s = laid[doc.materials[p.material]?.name], idx = read(p.indices), pos = read(p.attributes.POSITION), g = s && sides(pos, idx, s.each);
    if (g) delete p.attributes.TANGENT;
    p.attributes = Object.fromEntries(Object.entries(p.attributes).filter(([k]) => !g || !k.startsWith('TEXCOORD')).map(([k, a]) => { const data = read(a), n = wide[doc.accessors[a].type]; return [k, write(g ? data.constructor.from({ length: g.from.length * n }, (_, i) => data[g.from[floor(i / n)] * n + i % n]) : data, doc.accessors[a], 34962)]; }));
    if (g) p.attributes.TEXCOORD_0 = write(Float32Array.from(g.uv), { componentType: 5126, type: 'VEC2' }, 34962);
    const order = g ? g.idx : idx, small = p.attributes && accessors[p.attributes.POSITION].count < 65535;
    p.indices = write((small ? Uint16Array : Uint32Array).from(order), { componentType: small ? 5123 : 5125, type: 'SCALAR' }, 34963);
  }
  for (const i of doc.images ?? []) { const v = doc.bufferViews[i.bufferView]; i.bufferView = bin(Buffer.from(old.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength))); }
  for (const m of doc.materials) if (laid[m.name]) dress(doc, m, laid[m.name], bin, used);
  Object.assign(doc, { accessors, bufferViews: views, buffers: [{ byteLength: size }] });
  const text = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')]), u32 = (...n) => Buffer.from(Uint32Array.from(n).buffer);
  return Buffer.concat([u32(0x46546c67, 2, 28 + json.length + size, json.length, 0x4e4f534a), json, u32(size, 0x004e4942), ...chunks]);
}
/** Gives a material of a file the pictures of a surface. Two that share one share its pictures. */
export function dress(doc, material, s, bin, used) {
  if (!used.has(s)) {
    // a sampler that repeats, whatever the file's other pictures do
    let again = (doc.samplers ??= []).findIndex((x) => (x.wrapS ?? 10497) === 10497 && (x.wrapT ?? 10497) === 10497); if (again < 0) again = doc.samplers.push({ wrapS: 10497, wrapT: 10497, magFilter: 9729, minFilter: 9987 }) - 1;
    const made = pictures(s), texture = (bytes) => { (doc.images ??= []).push({ mimeType: 'image/jpeg', bufferView: bin(bytes) }); (doc.textures ??= []).push({ source: doc.images.length - 1, sampler: again }); return { index: doc.textures.length - 1 }; };
    used.set(s, { color: texture(made.color), surface: texture(made.surface), normal: texture(made.normal) });
  }
  const t = used.get(s);
  Object.assign(material.pbrMetallicRoughness ??= {}, { baseColorTexture: t.color, metallicRoughnessTexture: t.surface, roughnessFactor: 1, metallicFactor: 1 }); material.normalTexture = t.normal; material.occlusionTexture = t.surface;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [file, ...pairs] = process.argv.slice(2), laid = Object.fromEntries(pairs.map((p) => { const [name, s] = p.split('='); if (!SURFACES[s]) throw Error(`${p}: say MATERIAL=${Object.keys(SURFACES).join('|')}`); return [name, SURFACES[s]]; }));
  if (!pairs.length) throw Error('node surfaces.mjs FILE.glb MATERIAL=SURFACE ...');
  fs.writeFileSync(file, lay(fs.readFileSync(file), laid));
  console.log(file, Math.round(fs.statSync(file).size / 1024), 'KB');
}
