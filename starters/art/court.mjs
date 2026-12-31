// The court on the water: worn limestone, glazed tiles, brass, palms and rocks. Every slab is cut and chipped by itself.
// The floor's top is y = 0, the water stands at -2.1. Run: node starters/art/court.mjs [name ...]
import { Model, loft, ball, lathe, through, noise, billows, dice, clamp, mix, ease, blend, hex, add, sub, mul, unit, cross, dot, turned, tau } from './sculpt.mjs';
import { brass as rubbed, iron, glaze as crazed, rock as layered, sand as rippled, bark as ringed, planks, canvas } from './surfaces.mjs';

const { sin, cos, abs, max, min, PI, hypot, floor, sqrt } = Math;
const want = process.argv.slice(2), make = (name, build) => { if (!want.length || want.includes(name)) { const m = new Model(name); m.save('arena', build(m) ?? {}); } };
const WATER = -2.1;

// ---- cutting stone
const middle = (poly) => mul(poly.reduce((a, p) => [a[0] + p[0], a[1] + p[1]], [0, 0]).concat(0), 1 / poly.length).slice(0, 2);
const area = (poly) => abs(poly.reduce((a, p, i) => { const q = poly[(i + 1) % poly.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
/** Both sides of a cut through a convex piece. */
function cut(poly, at, angle) {
  const n = [cos(angle), sin(angle)], side = (p) => (p[0] - at[0]) * n[0] + (p[1] - at[1]) * n[1], a = [], b = [];
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], s = side(p), t = side(q); (s >= 0 ? a : b).push(p); if (s * t < 0) { const k = s / (s - t), c = [mix(p[0], q[0], k), mix(p[1], q[1], k)]; a.push(c); b.push(c); } });
  return [a, b];
}
/** Two pieces with a crack between them that wanders as cracks do. */
function cracked(poly, at, angle, r) {
  const parts = cut(poly, at, angle), ends = parts[0].filter((p) => parts[1].some((q) => hypot(p[0] - q[0], p[1] - q[1]) < 1e-9));
  if (ends.length !== 2) return parts;
  const [a, b] = ends, long = hypot(b[0] - a[0], b[1] - a[1]), n = max(4, floor(long / 0.13)), side = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long], seed = r.of(0, 99);
  const way = Array.from({ length: n - 1 }, (_, i) => { const t = (i + 1) / n, off = ((noise(t * 3.1 + seed) - 0.5) * 0.34 + (noise(t * 11 + seed, 4) - 0.5) * 0.10) * sin(t * PI) ** 0.5 * min(long, 1.2); return [mix(a[0], b[0], t) + side[0] * off, mix(a[1], b[1], t) + side[1] * off]; });
  return parts.map((p) => p.flatMap((q, i) => { const next = p[(i + 1) % p.length]; return q === a && next === b ? [q, ...way] : q === b && next === a ? [q, ...[...way].reverse()] : [q]; }));
}
/** Smaller by a joint, with an uneven outline, and here and there a corner or an edge that has broken off. */
function worn(poly, r, { joint = 0.010, step = 0.26, rough = 0.005, chips = 0.10, deep = 0.05 } = {}) {
  const c = middle(poly), out = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], long = hypot(q[0] - p[0], q[1] - p[1]), n = max(1, floor(long / step));
    for (let k = 0; k < n; k++) {
      const t = k / n + (k ? r.of(-0.2, 0.2) / n : 0), at = [mix(p[0], q[0], t), mix(p[1], q[1], t)], d = hypot(at[0] - c[0], at[1] - c[1]) || 1;
      const lost = joint * (k ? 1 : 1.5) + r.of(0, rough) + (r() < chips ? r.of(0.3, 1) * deep : 0);
      out.push([at[0] + (c[0] - at[0]) / d * lost, at[1] + (c[1] - at[1]) / d * lost]);
    }
  });
  return out;
}
const rect = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
const wedge = (r0, r1, a0, a1, n = 3) => [...Array.from({ length: n + 1 }, (_, i) => { const a = mix(a0, a1, i / n); return [cos(a) * r1, sin(a) * r1]; }), ...(r0 > 0 ? Array.from({ length: n + 1 }, (_, i) => { const a = mix(a1, a0, i / n); return [cos(a) * r0, sin(a) * r0]; }) : [[0, 0]])];

const STONES = [0xf0dcae, 0xe8cd98, 0xf2e2bd, 0xdfbf8a, 0xecd3a2, 0xd6b27a, 0xe8d5b0].map(hex);
/** Colour of a slab: its own, dirt in the joints, light on the worn edge, stains and paths where people walk. */
const slab = (r, { dirt = 0.5, moss = 0 } = {}) => {
  const own = mul(STONES[floor(r() * STONES.length)], r.of(0.80, 1.04)), s = r.of(0, 99);
  return ([x, y, z], ring) => {
    const stain = billows(x * 0.9 + s * 0.1, y, z * 0.9, 4), path = ease(0.36, 0.62, billows(x * 0.35 + 9, 0, z * 0.35, 3));
    let c = mul(own, 0.80 + stain * 0.42 + path * 0.05);
    if (ring === 0) c = mul(c, 1 - dirt); else if (ring === 1) c = mul(c, 1.10); else if (ring === 2) c = blend(c, hex(0x8d6d45), 0.20);
    return moss ? blend(c, hex(0x566038), moss * ease(0.5, 0.68, billows(x * 2, y * 2, z * 2, 3))) : c;
  };
};
/** A stone in a wall: laid flat, then turned upright. `a`: which way the wall looks, round the y axis; `out`: how far from the middle. */
const upright = (a, out, up = 0) => ([x, y, z]) => turned([x, up - z, out + y], [0, a, 0]);
const TEAL = hex(0x128f92), COBALT = hex(0x1c4a9c), IVORY = hex(0xf0e6cc), SAFFRON = hex(0xe2a02c), DEEP = hex(0x0e3157);
const glaze = (r, c) => { const own = mul(c, r.of(0.72, 1.16)); return ([x, , z], ring) => mul(own, (ring === 0 ? 0.35 : ring === 1 ? 1.15 : 1) * (0.86 + noise(x * 30, 0, z * 30) * 0.28)); };
const shiny = { surface: crazed }, brassy = { color: 0xf0aa42, surface: rubbed };
const old = ([x, y, z], ring) => mul([1, 1, 1], (ring === 0 ? 0.45 : ring === 1 ? 1.15 : 0.92) * (0.72 + billows(x * 5, y * 5, z * 5, 3) * 0.5));
const tilts = (r, k) => [r.of(-k, k), r.of(-k, k)];
/** The underside of what lies on the ground: nobody sees it, but a shadow falls through what is open there. */
const under = (mat, r, y, n = 24, square = false, up = 0) => mat.sheet((u, v) => { const a = u * tau, q = square ? r / max(abs(cos(a)), abs(sin(a))) : r; return [cos(a) * q * min(v * 2, 1), y + up * max(v * 2 - 1, 0), -sin(a) * q * min(v * 2, 1)]; }, n, up ? 2 : 1, () => [0.3, 0.3, 0.3], () => [0, up ? y + 0.05 : 99, 0]);

// ---- the floor, its border of tiles and the rim
make('terrace', (m) => {
  const r = dice(20261227), stone = m.stuff('limestone', { rough: 0.74 }), bed = m.stuff('sand_bed', { surface: { ...rippled, size: 128 } }), glazed = m.stuff('zellige', shiny), brass = m.stuff('brass', brassy), weed = m.stuff('weeds', { rough: 0.8 });
  bed.sheet((u, v) => [(u - 0.5) * 13.2, -0.030 + 0.010 * noise(u * 60, v * 60), (0.5 - v) * 13.2], 24, 24, (p) => mul(hex(0x8a6a44), 0.6 + 0.5 * noise(p[0] * 3, p[2] * 3)), (v, u) => [(u - 0.5) * 13.2, -9, (0.5 - v) * 13.2]);
  const joints = [];
  const lay = (poly, joint, deep) => {
    const s = r.of(0, 99), dip = r.of(-0.006, 0.004);
    stone.piece(worn(poly, r, { joint, chips: 0.13, deep }), { y: dip, high: 0.10, edge: r.of(0.014, 0.026), tilt: tilts(r, 0.003), paint: slab(r), inner: 0.72, rise: (x, z) => (billows(x * 1.6 + s, 0, z * 1.6, 3) - 0.5) * 0.014 });
    if (r() < 0.55) joints.push(poly[floor(r() * poly.length)]);
  };
  const divide = (poly, most) => {
    if (area(poly) < most) {
      if (r() < 0.13) { const c = middle(poly), a = r.of(0, PI); for (const q of cracked(poly, [c[0] + r.of(-0.2, 0.2), c[1] + r.of(-0.2, 0.2)], a, r)) lay(q, 0.003, 0.012); } else lay(poly, 0.010, 0.05);
      return;
    }
    const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]), w = max(...xs) - min(...xs), d = max(...zs) - min(...zs), along = w > d * r.of(0.8, 1.25);
    for (const q of cut(poly, [mix(min(...xs), max(...xs), r.of(0.38, 0.62)), mix(min(...zs), max(...zs), r.of(0.38, 0.62))], along ? 0 : PI / 2)) divide(q, r.of(1.0, 2.3));
  };
  divide(rect(0, 0, 11.16, 11.16), 2);
  // weeds where the joints are open
  for (const [x, z] of joints) for (let i = 0; i < 7; i++) { const a = r.of(0, tau), l = r.of(0.03, 0.085), p = [x + r.of(-0.04, 0.04), -0.015, z + r.of(-0.04, 0.04)], w = [cos(a) * 0.006, 0, sin(a) * 0.006], t = add(p, [sin(a) * l * 0.6, l, cos(a) * l * 0.6]), c = blend(hex(0x4f6b2c), hex(0xa8a04c), r()); for (const s of [1, -1]) lit(weed, add(p, mul(w, s)), add(p, mul(w, -s)), t, mul(c, 0.5), mul(c, 0.5), c, [0, 1, 0]); }
  // the border: eight-pointed stars between strips of brass
  for (let side = 0; side < 4; side++) {
    const move = (p) => turned(p, [0, side * PI / 2, 0]), at = { move, lean: true, edge: 0.007, high: 0.04, inner: 0.6 };
    for (const [z, w, y] of [[5.62, 0.055, 0.010], [6.43, 0.07, 0.012]]) for (let i = 0; i < 6; i++) { const l = z * 2 / 6; brass.piece([[-z + i * l + 0.004, z - w / 2], [-z + (i + 1) * l - 0.004, z - w / 2], [-z + (i + 1) * l - 0.004, z + w / 2], [-z + i * l + 0.004, z + w / 2]], { ...at, y, edge: 0.010, tilt: tilts(r, 0.002), paint: old }); }
    const n = 17, size = 0.722, z = 6.025;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * size, even = i % 2 === 0, lost = r() < 0.05;
      if (abs(x) > 5.95) continue;
      const star = Array.from({ length: 16 }, (_, k) => { const a = k * tau / 16, q = k % 2 ? 0.205 : 0.292; return [x + cos(a) * q, z + sin(a) * q]; });
      glazed.piece(star, { ...at, y: 0.004, tilt: tilts(r, 0.018), paint: glaze(r, lost ? hex(0x8a6a44) : even ? COBALT : TEAL), inner: 0.5 });
      brass.piece(Array.from({ length: 8 }, (_, k) => [x + cos(k * tau / 8) * 0.075, z + sin(k * tau / 8) * 0.075]), { ...at, y: 0.012, paint: old });
      // what is left of the square: four corners and four darts
      for (let k = 0; k < 4; k++) {
        const a = k * PI / 2, spin = ([px, pz]) => [x + px * cos(a) - pz * sin(a), z + px * sin(a) + pz * cos(a)];
        glazed.piece([[0.345, 0.345], [0.345, 0.150], [0.222, 0.112], [0.112, 0.222], [0.150, 0.345]].map(spin), { ...at, y: 0.002, tilt: tilts(r, 0.02), paint: glaze(r, even ? IVORY : SAFFRON) });
        glazed.piece([[0.348, 0.128], [0.348, -0.128], [0.302, 0]].map(spin), { ...at, y: 0.002, tilt: tilts(r, 0.02), paint: glaze(r, even ? TEAL : COBALT) });
      }
    }
    // the corner between two borders
    glazed.piece(rect(z + 0.0, z + 0.0, 0.70, 0.70), { ...at, y: 0.003, paint: glaze(r, DEEP) });
    brass.piece(Array.from({ length: 16 }, (_, k) => { const a = k * tau / 16, q = k % 2 ? 0.12 : 0.27; return [z + cos(a) * q, z + sin(a) * q]; }), { ...at, y: 0.014, paint: old });
    // the rim, block by block, with a rail of brass for the beam
    for (let i = 0; i < 9; i++) { const long = side % 2 ? 6.5 : 7.06, l = long * 2 / 9, x = -long + (i + 0.5) * l; stone.piece(worn(rect(x, 6.78, l, 0.56), r, { joint: 0.006, chips: 0.16, deep: 0.05, step: 0.3 }), { ...at, lean: false, y: 0.24 + r.of(-0.006, 0.006), high: 0.27, edge: 0.035, tilt: tilts(r, 0.004), paint: slab(r, { dirt: -0.9 }), rise: (a, b) => (noise(a * 3, b * 3, side) - 0.5) * 0.014 }); }
    if (side % 2) for (const z0 of [6.66, 6.90]) for (let i = 0; i < 5; i++) { const l = 12.9 / 5; brass.piece([[-6.45 + i * l + 0.003, z0 - 0.022], [-6.45 + (i + 1) * l - 0.003, z0 - 0.022], [-6.45 + (i + 1) * l - 0.003, z0 + 0.022], [-6.45 + i * l + 0.003, z0 + 0.022]], { ...at, lean: false, y: 0.265, high: 0.06, edge: 0.010, paint: old }); }
  }
  under(stone, 6.98, -0.11, 32, true, 0.15);
  return { far: 0.5, dark: 0.7 };
});

make('plinth', (m) => {
  const r = dice(77), stone = m.stuff('limestone', { rough: 0.80 }), steps = m.stuff('limestone_steps', { rough: 0.76 }), glazed = m.stuff('zellige', shiny);
  const wet = (paint) => (p, ring) => paint(p, ring);
  for (let side = 0; side < 4; side++) {
    const a = side * PI / 2;
    // a moulding under the rim, which lies on it
    const out = [[6.38, -0.025], [6.72, -0.022], [7.05, -0.025], [7.08, -0.10], [7.19, -0.17], [7.24, -0.25], [7.23, -0.35], [7.14, -0.42], [7.10, -0.50], [7.02, -0.53]];
    stone.sheet((u, v) => { const [q, y] = [through(out, v)[0], through(out, v)[1]]; return turned([(u - 0.5) * 2 * q, y + (noise(u * 40, v * 3, side) - 0.5) * 0.012, q], [0, a, 0]); }, 30, 18, (p, u) => mul(hex(0xdcc79c), 0.75 + 0.4 * billows(p[0] * 2, p[1] * 3, p[2] * 2, 3)), () => turned([0, -1.6, 5.4], [0, a, 0]));
    for (let row = 0; row < 4; row++) for (let i = 0; i < 8; i++) {
      const l = 14.1 / 8, high = 0.46, x = -7.05 + (i + 0.5 + (row % 2 ? 0.5 : 0)) * l, y = -0.75 - row * high; if (x > 7.05) continue;
      const w = min(l, (7.05 - abs(x)) * 2 + 0.02, l), own = slab(r, { dirt: 0.55 });
      stone.piece(worn(rect(x, -y, max(w, 0.4), high), r, { joint: 0.010, chips: 0.12, deep: 0.05, step: 0.4 }), { move: upright(a, 7.02), y: r.of(-0.012, 0.012), high: 0.12, edge: 0.030, inner: 0.7, paint: (p, ring) => { const h = -p[2], damp = ease(WATER + 0.75, WATER + 0.10, h + (noise(p[0] * 3, h * 3) - 0.5) * 0.3); return blend(own(p, ring), hex(0x4b5232), damp * 0.72); }, rise: (q, s) => (billows(q * 2, s * 2, side * 7 + row, 3) - 0.5) * 0.05 });
    }
    // a band of tiles in the wall
    for (let i = 0; i < 38; i++) glazed.piece([[0, -0.066], [0.15, 0], [0, 0.066], [-0.15, 0]].map(([x, z]) => [x + (i - 18.5) * 0.36, z + 0.575]), { move: upright(a, 7.05), y: 0.004, high: 0.04, edge: 0.008, tilt: tilts(r, 0.03), paint: glaze(r, i % 2 ? TEAL : IVORY) });
  }
  // steps down to the water, before and behind
  for (const way of [0, PI]) for (let i = 0; i < 10; i++) for (let k = 0; k < 3; k++) { const own = slab(r, { dirt: 0.6 }), y = -0.30 - i * 0.215; steps.piece(worn(rect((k - 1) * 1.25 + (i % 2 ? 0.2 : -0.1), 7.40 + i * 0.34, 1.25, 0.44), r, { joint: 0.006, chips: 0.2, deep: 0.05, step: 0.35 }), { move: (p) => turned(p, [0, way, 0]), y, high: 0.26, edge: 0.024, tilt: tilts(r, 0.006), paint: (p, ring) => blend(own(p, ring), hex(0x4b5232), ease(WATER + 0.6, WATER + 0.1, y) * 0.7), rise: (q, s) => -0.016 * (1 - abs(k - 1)) * (1 - ease(0.1, 0.6, abs(q))) + (noise(q * 4, s * 4, i) - 0.5) * 0.012 }); }
  return { far: 0.6, dark: 0.7 };
});

// ---- the sun in the middle, the four pads, and the parts of both that light up
const rays = (count, r0, r1, half, base = 0.5) => Array.from({ length: count }, (_, i) => { const a = i * tau / count, w = half; return [[r0, 0], [mix(r0, r1, base), w], [r1, 0], [mix(r0, r1, base), -w]].map(([x, z]) => [x * cos(a) - z * sin(a), x * sin(a) + z * cos(a)]); });
const hoop = (m, r0, r1, y, high = 0.03, n = 64, paint = old) => m.sheet((u, v) => { const e = 0.010, rows = [[r1, y - high], [r1, y - e], [r1 - e, y], [r0 + e, y], [r0, y - e], [r0, y - high]], q = min(floor(v * 5), 4), k = v * 5 - q; const w = [mix(rows[q][0], rows[q + 1][0], k), mix(rows[q][1], rows[q + 1][1], k)]; return [cos(u * tau) * w[0], w[1], sin(u * tau) * w[0]]; }, n, 5, (p) => paint(p, 3), (v, u) => [cos(u * tau) * (r0 + r1) / 2, y - high, sin(u * tau) * (r0 + r1) / 2]);
make('sun', (m) => {
  const r = dice(8), glazed = m.stuff('zellige', shiny), brass = m.stuff('brass', brassy), stone = m.stuff('limestone', { rough: 0.7 });
  for (let i = 0; i < 20; i++) stone.piece(worn(wedge(1.80, 2.08, i * tau / 20, (i + 1) * tau / 20, 2), r, { joint: 0.006, step: 9, chips: 0.15, deep: 0.04 }), { y: 0.016, high: 0.06, edge: 0.014, paint: slab(r) });
  hoop(brass, 1.70, 1.80, 0.026); hoop(brass, 1.18, 1.235, 0.024); hoop(brass, 0.50, 0.56, 0.032);
  for (let i = 0; i < 48; i++) glazed.piece(wedge(1.47, 1.69, (i + 0.04) * tau / 48, (i + 0.96) * tau / 48, 1), { lean: true, y: 0.016, edge: 0.007, tilt: tilts(r, 0.02), paint: glaze(r, i % 2 ? COBALT : DEEP) });
  for (let i = 0; i < 32; i++) glazed.piece(wedge(1.245, 1.46, (i + 0.05) * tau / 32, (i + 0.95) * tau / 32, 1), { lean: true, y: 0.016, edge: 0.007, tilt: tilts(r, 0.02), paint: glaze(r, i % 4 === 0 ? SAFFRON : i % 2 ? IVORY : TEAL) });
  for (let i = 0; i < 16; i++) for (const [a, b, c] of [[0.05, 0.95, TEAL]]) for (const [q, w] of [[0.57, 0.86], [0.87, 1.17]]) glazed.piece(wedge(q, w, (i + a) * tau / 16, (i + b) * tau / 16, 2), { lean: true, y: 0.012, edge: 0.007, tilt: tilts(r, 0.02), paint: glaze(r, (i + (q > 0.8)) % 2 ? c : DEEP) });
  for (const p of rays(16, 0.565, 1.17, 0.052, 0.3)) brass.piece(p, { y: 0.026, edge: 0.012, paint: old });
  // a dome with a face of rays
  brass.sheet((u, v) => { const a = u * tau, q = 0.5 * v, wave = 0.010 * cos(a * 16) * ease(0.35, 0.8, v); return [cos(a) * q, 0.045 * (1 - v * v) + 0.022 + wave * (1 - v ** 6), -sin(a) * q]; }, 64, 8, (p) => old(p, 3), () => [0, -2, 0]);
  under(stone, 2.07, -0.05);
  return { far: 0.2, dark: 0.6 };
});
make('sunfire', (m) => {
  const s = m.stuff('light', { color: 0xffffff, rough: 0.35, glow: 1 });
  for (const p of rays(16, 0.62, 1.60, 0.040, 0.25).map((p) => p.map(([x, z]) => [x * cos(tau / 32) - z * sin(tau / 32), x * sin(tau / 32) + z * cos(tau / 32)]))) s.piece(p, { y: 0.036, high: 0.03, edge: 0.010 });
  hoop(s, 1.725, 1.775, 0.034, 0.02, 64, () => [1, 1, 1]);
});
make('pad', (m) => {
  const r = dice(4), glazed = m.stuff('zellige', shiny), brass = m.stuff('brass', brassy), stone = m.stuff('limestone', { rough: 0.7 });
  for (let i = 0; i < 14; i++) stone.piece(worn(wedge(1.12, 1.36, i * tau / 14, (i + 1) * tau / 14, 2), r, { joint: 0.006, step: 9, chips: 0.18, deep: 0.04 }), { y: 0.018, high: 0.06, edge: 0.014, paint: slab(r) });
  hoop(brass, 1.02, 1.12, 0.038); hoop(brass, 0.76, 0.80, 0.030, 0.03, 48);
  for (let i = 0; i < 24; i++) glazed.piece(wedge(0.805, 1.015, (i + 0.04) * tau / 24, (i + 0.96) * tau / 24, 1), { lean: true, y: 0.018, edge: 0.007, tilt: tilts(r, 0.015), paint: glaze(r, i % 2 ? COBALT : DEEP) });
  for (let i = 0; i < 16; i++) glazed.piece(wedge(0.17, 0.755, (i + 0.03) * tau / 16, (i + 0.97) * tau / 16, 2), { lean: true, y: 0.012, edge: 0.007, tilt: tilts(r, 0.012), paint: glaze(r, DEEP) });
  hoop(brass, 0.13, 0.175, 0.030, 0.03, 24);
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) * tau / 12; brass.sheet(ball([cos(a) * 1.07, 0.036, sin(a) * 1.07], [0.020, 0.014, 0.020]), 8, 4, (p) => old(p, 1)); }
  under(stone, 1.35, -0.045);
  return { far: 0.2, dark: 0.6 };
});
make('padlight', (m) => {
  const s = m.stuff('light', { color: 0xffffff, rough: 0.30, glow: 1 });
  for (const p of rays(8, 0.20, 0.74, 0.085, 0.42)) s.piece(p, { y: 0.030, high: 0.03, edge: 0.012 });
  for (const p of rays(8, 0.34, 0.72, 0.036, 0.4).map((p) => p.map(([x, z]) => [x * cos(tau / 16) - z * sin(tau / 16), x * sin(tau / 16) + z * cos(tau / 16)]))) s.piece(p, { y: 0.026, high: 0.03, edge: 0.010 });
  for (let i = 0; i < 12; i++) s.piece(rays(1, 0.84, 0.985, 0.045)[0].map(([x, z]) => { const a = i * tau / 12; return [x * cos(a) - z * sin(a), x * sin(a) + z * cos(a)]; }), { y: 0.032, high: 0.03, edge: 0.008 });
  s.sheet((u, v) => [cos(u * tau) * 0.12 * v, 0.030 + 0.05 * (1 - v * v), -sin(u * tau) * 0.12 * v], 20, 5, undefined, () => [0, -1, 0]);
});
// what floats over the next pad: a sun of brass round a core of light
make('marker', (m) => {
  const brass = m.stuff('gold', { color: 0xffb63c, surface: rubbed, glow: 0.03 }), light = m.stuff('light', { color: 0xffe9b8, rough: 0.12, glow: 0.62 });
  const torus = (R, t, n) => (u, v) => [cos(u * tau) * (R + cos(v * tau) * t), sin(u * tau) * (R + cos(v * tau) * t), sin(v * tau) * t * 1.7];
  brass.sheet(torus(0.27, 0.030, 1), 96, 8, (p, u) => mul([1, 1, 1], 0.92), (v, u) => [cos(u * tau) * 0.27, sin(u * tau) * 0.27, 0]);
  // a ray on both sides: two slopes that meet in a ridge
  for (let i = 0; i < 12; i++) { const a = i * tau / 12, long = i % 2 ? 0.40 : 0.47, d = [cos(a), sin(a), 0], w = [-sin(a), cos(a), 0], tip = mul(d, long); for (const s of [1, -1]) for (const k of [1, -1]) { const ridge = add(mul(d, 0.30), [0, 0, 0.022 * s]), foot = add(mul(d, 0.285), mul(w, 0.045 * k)), t = s * k > 0 ? [ridge, tip, foot] : [ridge, foot, tip]; brass.tri(...t, [1, 1, 1]); } }
  // a crystal of sixteen faces; each lets through another part of the light
  const faces = [light, m.stuff('light_dim', { color: 0xffc873, rough: 0.08, glow: 0.30 }), m.stuff('light_deep', { color: 0xf29a3e, rough: 0.08, glow: 0.12 })];
  const at = (i, q, y, off = 0) => { const a = (i + off) * tau / 8; return [cos(a) * q, y, sin(a) * q]; };
  for (let i = 0; i < 8; i++) for (const s of [1, -1]) {
    const top = [0, 0.235 * s, 0], a = at(i, 0.075, 0.12 * s), b = at(i + 1, 0.075, 0.12 * s), d = at(i, 0.132, 0), e = at(i + 1, 0.132, 0), put = (f, p, q, t) => (s > 0 ? faces[f].tri(p, q, t, [1, 1, 1]) : faces[f].tri(p, t, q, [1, 1, 1]));
    put((i * 2 + (s > 0 ? 0 : 1)) % 3, top, b, a); put((i + 1 + (s > 0 ? 1 : 0)) % 3, a, b, d); put((i + 1 + (s > 0 ? 1 : 0)) % 3, b, e, d);
  }
  return { dark: 0 };
});

// ---- the beam: a white core, two threads that wind round it, and a carriage at each end
make('beam', (m) => {
  const core = m.stuff('core', { color: 0xffd48a, rough: 0.3, glow: 1 });
  core.sheet((u, v) => { const a = u * tau, x = (v - 0.5) * 13.0; return [x, cos(a) * 0.040, sin(a) * 0.040]; }, 8, 10, undefined, (v) => [(v - 0.5) * 13, 0, 0]);
});
make('coil', (m) => {
  const s = m.stuff('coil', { color: 0xff3a08, rough: 0.3, glow: 0.8 });
  for (const k of [0, 1, 2]) { const way = (v) => { const a = v * 13.0 / 1.25 * tau + k * tau / 3, q = 0.074; return [(v - 0.5) * 13.0, cos(a) * q, sin(a) * q]; }; s.sheet((u, v) => { const a = u * tau, c = way(v), out = unit([0, c[1], c[2]]), t = 0.014; return add(c, add(mul([1, 0, 0], cos(a) * t), mul(out, sin(a) * t))); }, 4, 130, undefined, way); }
});
make('emitter', (m) => {
  // looks to -x, towards the court; the light leaves at the origin
  const brass = m.stuff('brass', brassy), stone = m.stuff('zellige', shiny), hot = m.stuff('hot', { color: 0xff3a18, rough: 0.3, glow: 1 }), dark = m.stuff('iron', { color: 0x7a6e64, surface: iron });
  const lay = (f) => { const g = (u, v) => { const p = f(u, v); return [p[1], p[0], p[2]]; }; g.middle = (v) => [0.16, 0, 0]; return g; };
  const turn = (rows, mat, around = 32, along = rows.length - 1, paint = (p) => mul([1, 1, 1], 0.78 + 0.3 * billows(p[0] * 9, p[1] * 9, p[2] * 9, 2))) => mat.sheet(lay(lathe(rows, false)), around, along, paint);
  // a mouth that opens like a horn, a barrel with bands, a round end with a knob
  brass.sheet(lay(lathe([[0.074, 0.030], [0.080, -0.020], [0.112, -0.052]], true)), 32, 6, undefined, (v, u) => [0.06, cos(u * tau) * 0.4, sin(u * tau) * 0.4]);
  turn([[0.112, -0.052], [0.122, -0.046], [0.120, -0.034], [0.098, 0.004], [0.088, 0.040], [0.086, 0.070], [0.102, 0.076], [0.102, 0.098], [0.086, 0.104], [0.086, 0.250], [0.102, 0.256], [0.102, 0.278], [0.090, 0.284], [0.082, 0.330], [0.056, 0.362], [0.024, 0.374], [0.022, 0.386], [0.034, 0.400], [0.030, 0.420], [0.001, 0.428]], brass);
  turn([[0.0885, 0.150], [0.0920, 0.155], [0.0920, 0.200], [0.0885, 0.205]], stone, 40, 6);
  hot.sheet(lay(lathe([[0.001, 0.004], [0.045, 0.008], [0.077, 0.022]], true)), 24, 4, undefined, () => [1, 0, 0]);
  // half a sun stands behind the mouth: one plate with rays, which the lower half lets go for the sled
  const rim = (u) => { const k = u * tau, up = cos(k), t = abs(((u * 16) % 1) * 2 - 1); return 0.125 + ease(-0.15, 0.25, up) * (0.045 + 0.075 * t * (((u * 16) | 0) % 2 ? 0.75 : 1)); };
  const plate = (u, v) => { const rows = [[0.7, 0.066], [1, 0.054], [1, 0.044], [0.86, 0.030], [0.7, 0.030]], i = min(floor(v * 4 + 1e-9), 3), [k, x] = [0, 1].map((n) => mix(rows[i][n], rows[i + 1][n], v * 4 - i)), q = max(0.088, rim(u) * k); return [x, cos(u * tau) * q, sin(u * tau) * q]; };
  plate.middle = (v, u = 0) => [0.048, cos(u * tau) * 0.11, sin(u * tau) * 0.11]; brass.sheet(plate, 128, 4, (p) => mul([1, 1, 1], 0.62 + 1.6 * max(0, hypot(p[1], p[2]) - 0.08)));
  // the sled on its two rails
  const turnedRing = (c, R, t) => { const f = (u, v) => { const a = u * tau, b = v * tau; return [c[0] + cos(a) * (R + cos(b) * t), c[1] + sin(b) * t, c[2] - sin(a) * (R + cos(b) * t)]; }; f.middle = (v, u = 0) => [c[0] + cos(u * tau) * R, c[1], c[2] - sin(u * tau) * R]; return f; };
  const box = (mat, c, s, q = 6) => { const f = loft([[0, 0, -0.5, 0.001, 0.001, 0.001], [0, 0, -0.5, 0.46, 0.46, 0.46], [0, 0, -0.46, 0.5, 0.5, 0.5], [0, 0, 0.46, 0.5, 0.5, 0.5], [0, 0, 0.5, 0.46, 0.46, 0.46], [0, 0, 0.5, 0.001, 0.001, 0.001]], { square: q }); const g = (u, v) => { const p = f(u, v); return [c[0] + p[0] * s[0], c[1] + p[1] * s[1], c[2] + p[2] * s[2]]; }; g.middle = () => c; mat.sheet(g, 16, 5, (p) => mul([1, 1, 1], 0.7 + 0.4 * billows(p[0] * 9, p[1] * 9, p[2] * 9, 2))); };
  box(brass, [0.24, -0.02, 0], [0.34, 0.09, 0.62]); for (const x of [0.09, 0.267]) box(dark, [x, -0.03, 0], [0.034, 0.12, 0.25]); for (const k of [1, -1]) { stone.sheet(ball([0.24, 0.022, 0.235 * k], [0.046, 0.034, 0.046]), 20, 10); brass.sheet(turnedRing([0.24, 0.026, 0.235 * k], 0.048, 0.008), 24, 8); }
  stone.s.color = [0.02, 0.25, 0.28];
  return { far: 0.2, dark: 0.6 };
});

// ---- the colonnade on the far side
const fluted = (rows, seed, ragged = 0) => { const f = (u, v) => { const [q, y] = through(rows, v), a = u * tau, inside = ease(0.03, 0.08, v) * ease(0.97, 0.93, v) * (ragged ? ease(1, 0.9, v) + 0.4 : 1), chip = max(0, billows(cos(a) * 3 + seed, y * 1.6, sin(a) * 3, 3) - 0.60) * 0.5, k = q * (1 - 0.060 * inside * abs(cos(a * 10)) ** 0.8 - chip); return [cos(a) * k, y + (ragged ? ((noise(cos(a) * 2.6 + seed, sin(a) * 2.6) - 0.5) * 1.5 + (noise(cos(a) * 9, sin(a) * 9 + seed, v * 20) - 0.5) * 0.5 + cos(a + 1) * 0.35) * ragged * ease(0.62, 0.86, v) * (q / 0.4) : 0), sin(a) * k]; }; f.middle = (v) => [0, through(rows, v)[1], 0]; return f; };
const aged = (tint = 0xe2cda2) => (p) => { const c = hex(tint), streak = billows(Math.atan2(p[0], p[2]) * 6, p[1] * 0.5, 3, 3), low = ease(1.0, 0.0, p[1]); return blend(mul(c, 0.74 + streak * 0.5), hex(0x6b5a38), low * 0.35 * billows(p[0] * 4, p[1] * 4, p[2] * 4, 3) * 1.6); };
const base = (stone, r) => { for (const [w, y, h] of [[1.42, 0.30, 0.45], [1.22, 0.52, 0.20]]) stone.piece(worn(rect(0, 0, w, w), r, { joint: 0, chips: 0.2, deep: 0.07, step: 0.35 }), { y, high: h, edge: 0.03, paint: slab(r) }); stone.sheet(lathe([[0.60, 0.52], [0.64, 0.57], [0.62, 0.64], [0.53, 0.67], [0.51, 0.71], [0.56, 0.75], [0.55, 0.80], [0.47, 0.83], [0.44, 0.86]], true), 32, 12, aged(), (v) => [0, 0.7, 0]); };
make('column', (m) => {
  const r = dice(31), stone = m.stuff('limestone', { rough: 0.78 }), brass = m.stuff('brass', brassy);
  base(stone, r);
  stone.sheet(fluted([[0.42, 0.84], [0.405, 1.0], [0.40, 1.9], [0.385, 2.8], [0.355, 3.45], [0.37, 3.52]], 3), 60, 8, aged());
  brass.sheet(lathe([[0.37, 3.50], [0.405, 3.52], [0.405, 3.57], [0.37, 3.59]], true), 32, 4, (p) => old(p, 3), () => [0, 3.54, 0]);
  stone.sheet(lathe([[0.36, 3.58], [0.37, 3.70], [0.42, 3.84], [0.52, 3.94], [0.55, 3.97]], true), 32, 7, aged(), () => [0, 3.8, 0]);
  for (const [n, h, y, off] of [[10, 0.27, 3.60, 0], [10, 0.36, 3.60, 0.5]]) for (let i = 0; i < n; i++) { const a = (i + off) * tau / n; const f = (s, k) => (u, v) => { const w = 0.115 * sin(min(v * 1.15 + 0.35, 1.5) * PI / 1.5) * (1 - v ** 4), x = (u * 2 - 1) * w, out = 0.385 + off * 0.02 + 0.05 * v + 0.13 * ease(0.55, 1, v) - abs(u * 2 - 1) * 0.03 - k; return turned([x, y + h * (v - 0.22 * ease(0.8, 1, v)), out], [0, a, 0]); }; stone.sheet(f(1, 0), 2, 5, (p, u, v) => mul(hex(0xe8d6ae), 0.62 + 0.4 * v), () => [0, y, 0]); }
  stone.piece(worn(rect(0, 0, 1.24, 1.24), r, { joint: 0, chips: 0.15, deep: 0.05, step: 0.4 }), { y: 4.10, high: 0.15, edge: 0.03, paint: slab(r) });
  under(stone, 0.70, -0.14, 16, true);
  return { far: 0.5, dark: 0.75 };
});
make('ruin', (m) => {
  const r = dice(32), stone = m.stuff('limestone', { rough: 0.8 });
  base(stone, r);
  stone.sheet(fluted([[0.42, 0.84], [0.405, 1.0], [0.40, 1.5], [0.395, 2.0], [0.39, 2.3], [0.33, 2.33], [0.18, 2.24], [0.004, 2.26]], 8, 0.7), 60, 22, aged());
  under(stone, 0.70, -0.14, 16, true);
  return { far: 0.5, dark: 0.75 };
});
make('arch', (m) => {
  const r = dice(33), stone = m.stuff('limestone', { rough: 0.78 }), glazed = m.stuff('zellige', shiny), brass = m.stuff('brass', brassy);
  const arc = (q, a) => [cos(a) * q, sin(a) * q * 0.70], n = 13, both = [([x, y, z]) => [x, -z, y], ([x, y, z]) => [-x, -z, -y]];
  for (const move of both) {
    for (let i = 0; i < n; i++) { const a = i * PI / n, b = (i + 1) * PI / n, key = i === 6, o = key ? 2.42 : 2.25; stone.piece(worn([arc(1.72, a), arc(o, a), arc(o, b), arc(1.72, b)].map(([x, y]) => [x, -y]), r, { joint: 0.007, chips: 0.14, deep: 0.05, step: 0.5 }), { move, y: key ? 0.50 : 0.43 + r.of(-0.01, 0.01), high: 0.5, edge: 0.025, paint: slab(r) }); }
    // the wall between the arch and what lies on it
    stone.sheet((u, v) => { const a = u * PI, p = arc(2.2, a), x = mix(clamp(p[0] * 1.06, -2.255, 2.255), (1 - u * 2) * 2.255, v), y = mix(p[1], 1.72, v); return move([x, 0.34 + (billows(x * 2, y * 2, 4, 3) - 0.5) * 0.05, -y]); }, 26, 3, (p) => mul(hex(0xd8c094), 0.68 + 0.5 * billows(p[0] * 1.5, p[1] * 1.5, 7, 4)), move([0, -5, -1]));
    // mortar behind the joints
    stone.sheet((u, v) => { const [x, y] = arc(mix(1.745, 2.32, v), u * PI); return move([x, 0.36, -y]); }, 26, 1, () => hex(0x8f7850), move([0, -5, -1]));
    for (let i = 0; i < 3; i++) stone.piece(worn(rect(-1.5 + i * 1.5, -1.98, 1.5, 0.50), r, { joint: 0.008, chips: 0.14, deep: 0.05, step: 0.5 }), { move, y: 0.46, high: 0.46, edge: 0.03, paint: slab(r) });
    for (let i = 0; i < 9; i++) glazed.piece([[0, -0.13], [0.20, 0], [0, 0.13], [-0.20, 0]].map(([x, z]) => [x - 2 + i * 0.5, z - 1.98]), { move, y: 0.475, high: 0.05, edge: 0.012, tilt: tilts(r, 0.03), paint: glaze(r, i % 2 ? TEAL : COBALT) });
  }
  stone.sheet((u, v) => { const [x, y] = arc(1.745, u * PI); return [x, y, (v - 0.5) * 0.78]; }, 26, 2, () => hex(0xa08a60), () => [0, 9, 0]);
  // the cornice, seen from above
  for (let i = 0; i < 3; i++) stone.piece(worn(rect(-1.5 + i * 1.5, 0, 1.5, 1.26), r, { joint: 0.007, chips: 0.2, deep: 0.08, step: 0.35 }), { y: 2.44 + r.of(-0.01, 0.01), high: 0.22, edge: 0.04, tilt: tilts(r, 0.006), paint: slab(r), rise: (x, z) => (noise(x * 3, z * 3, i) - 0.5) * 0.03 });
  return { far: 0.5, dark: 0.7 };
});
make('brazier', (m) => {
  const r = dice(34), stone = m.stuff('limestone', { rough: 0.78 }), brass = m.stuff('brass', brassy), coal = m.stuff('coal', { color: 0x2a1a14, rough: 0.9 });
  for (const [w, y, h] of [[0.92, 0.36, 0.7], [0.70, 1.02, 0.68], [0.84, 1.16, 0.15]]) stone.piece(worn(rect(0, 0, w, w), r, { joint: 0, chips: 0.2, deep: 0.05, step: 0.3 }), { y, high: h, edge: 0.03, paint: slab(r) });
  brass.sheet(lathe([[0.12, 1.15], [0.17, 1.17], [0.10, 1.22], [0.08, 1.27], [0.14, 1.31], [0.30, 1.38], [0.41, 1.50], [0.445, 1.62], [0.47, 1.635], [0.47, 1.66], [0.42, 1.655], [0.36, 1.53], [0.20, 1.48], [0.001, 1.47]], true), 28, 24, (p) => old(p, 3), (v) => (v < 0.72 ? [0, 1.5, 0] : [0, 9, 0]));
  for (let i = 0; i < 16; i++) { const a = i * 2.4, q = 0.30 * sqrt(i / 16); coal.sheet(ball([cos(a) * q, 1.535 + noise(i) * 0.04, sin(a) * q], [0.075, 0.055, 0.075]), 6, 4, (p) => mul([1, 1, 1], 0.5 + noise(p[0] * 30, p[1] * 30, p[2] * 30))); }
  under(stone, 0.45, -0.33, 16, true);
  return { far: 0.4, dark: 0.7 };
});

// ---- islands, palms, rocks, the ground under the water
const rough = (p, k, s) => (billows(p[0] * k + s, p[1] * k, p[2] * k, 4) - 0.5);
/** A rock: a ball cut by planes, with layers. */
const boulder = (c, size, seed) => { const r = dice(seed), planes = Array.from({ length: 11 }, () => { const n = unit([r.of(-1, 1), r.of(-0.7, 1), r.of(-1, 1)]); return [n, r.of(0.62, 0.92)]; }); const f = (u, v) => { const a = u * tau, b = mix(0.02, PI - 0.02, v), d = [cos(a) * sin(b), cos(b), sin(a) * sin(b)]; let k = 1; for (const [n, q] of planes) { const e = dot(n, d); if (e > 0.01) k = min(k, q / e); } k *= 1 + rough(mul(d, 1), 3.4, seed) * 0.16; return [c[0] + d[0] * k * size[0], c[1] + d[1] * k * size[1], c[2] + d[2] * k * size[2]]; }; f.middle = () => c; return f; };
const rocky = (tint, level = 0) => (p, u, v, n) => { const layer = noise(p[1] * 7 + rough(p, 1.2, 3) * 3, 2, 5), c = mul(hex(tint), 0.62 + billows(p[0] * 2, p[1] * 2, p[2] * 2, 4) * 0.45 + layer * 0.18 + max(n[1], 0) * 0.14); return blend(c, hex(0x3a4028), ease(level + 0.42, level + 0.05, p[1]) * 0.7); };
make('isle', (m) => {
  const r = dice(41), sand = m.stuff('beach', { surface: rippled }), rock = m.stuff('rock', { surface: layered }), grass = m.stuff('grass_blades', { rough: 0.7 });
  const land = (u, v) => { const a = u * tau, q = v * 3.6 * (1 + 0.20 * sin(a * 2 + 1) + 0.12 * sin(a * 3)), h = 0.62 * (1 - ease(0, 0.62, v)) + 0.16 - ease(0.38, 1, v) * 1.75; const x = cos(a) * q, z = -sin(a) * q; return [x, h + rough([x, 0, z], 0.9, 2) * 0.35 * (1 - v) + (sin((x * 0.5 + z + noise(x * 1.3, z * 1.3) * 1.5) * 9) * 0.012 + rough([x, 0, z], 5, 3) * 0.05) * ease(0.9, 0.5, v), z]; };
  sand.sheet(land, 44, 22, (p) => { const edge = p[1] + (noise(p[0] * 2.2, p[2] * 2.2) - 0.5) * 0.10, wet = ease(0.20, 0.13, edge), c = blend(hex(0xf0d6a4), hex(0x8f6c44), wet * 0.85); return blend(mul(c, 0.86 + noise(p[0] * 3, p[2] * 3) * 0.22), hex(0x6f7a3c), ease(0.52, 0.66, billows(p[0] * 0.8 + 3, 0, p[2] * 0.8, 3)) * ease(0.42, 0.62, p[1]) * 0.7); }, () => [0, -9, 0]);
  for (const [x, y, z, s, k] of [[1.5, 0.10, 0.9, 0.62, 1], [2.05, 0.0, 0.2, 0.40, 2], [-1.6, 0.05, 1.2, 0.52, 3], [-0.7, 0.02, -1.95, 0.60, 4], [-1.25, 0.0, -1.6, 0.34, 5], [1.0, 0.05, 1.75, 0.30, 6]]) rock.sheet(boulder([x, y, z], [s, s * 0.8, s * 0.9], k), 20, 14, rocky(0xb29874));
  for (let i = 0; i < 40; i++) { const a = r.of(0, tau), q = r.of(0.4, 2.3), x = cos(a) * q, z = sin(a) * q, s = r.of(0.025, 0.085); rock.sheet(boulder([x, land(((-a / tau) % 1 + 1) % 1, q / 3.6)[1] + s * 0.2, z], [s, s * 0.6, s * 0.8], 50 + i), 12, 7, () => mul(blend(hex(0xd8c4a0), hex(0x7a6650), r()), 0.9)); }
  for (let t = 0; t < 26; t++) { const a = r.of(0, tau), q = r.of(0.15, 1.45), x = cos(a) * q, z = sin(a) * q, y = land(((-a / tau) % 1 + 1) % 1, q / 3.6)[1] - 0.03; const c = blend(hex(0x5f7a2c), hex(0xc0aa55), r()); for (let i = 0; i < 10; i++) blade(grass, r, [x + r.of(-0.06, 0.06), y, z + r.of(-0.06, 0.06)], r.of(0, tau), r.of(0.16, 0.42), 0.014, c); }
  sand.sheet((u, v) => { const [x, y, z] = land(u, 1); return [x * v, y, z * v]; }, 44, 1, () => [0.3, 0.3, 0.3], () => [0, 9, 0]);
  return { far: 0.8, dark: 0.7 };
});
/** A triangle lit as `n` says, but only on the side that looks that way: its back is lit as it lies. */
function lit(mat, a, b, c, ca, cb, cc, n) { mat.tri(a, b, c, ca, cb, cc, dot(unit(cross(sub(b, a), sub(c, a))), unit(n)) > 0.05 ? n : undefined); }
/** A blade of grass, seen from both sides. */
function blade(mat, r, p, a, long, wide, c, lean = 0.5) {
  const d = [cos(a), 0, sin(a)], w = [-sin(a) * wide, 0, cos(a) * wide], mid = add(p, [d[0] * long * lean * 0.35, long * 0.62, d[2] * long * lean * 0.35]), tip = add(p, [d[0] * long * lean, long * 0.95, d[2] * long * lean]), n = unit([d[0] * 0.4, 1, d[2] * 0.4]), low = mul(c, 0.45);
  for (const s of [1, -1]) { const [a1, b1, a2, b2] = [add(p, mul(w, s)), add(p, mul(w, -s)), add(mid, mul(w, s * 0.8)), add(mid, mul(w, -s * 0.8))]; lit(mat, a1, b1, b2, low, low, c, n); lit(mat, a1, b2, a2, low, c, c, n); lit(mat, a2, b2, tip, c, c, mul(c, 1.25).map((v) => min(v, 1)), n); }
}
make('trunk', (m) => {
  const bark = m.stuff('palm_stem', { surface: ringed }), nut = m.stuff('nuts', { rough: 0.45 });
  const line = [[0, -0.3, 0], [0.04, 0.2, 0], [0.20, 1.2, 0.03], [0.46, 2.4, 0.05], [0.84, 3.6, 0.04], [1.30, 4.7, 0]];
  const f = (u, v) => { const c = through(line, v), a = u * tau, k = v * 34, ring = k - floor(k), q = (0.21 - 0.075 * v + 0.12 * ease(0.16, 0, v) + 0.03 * ease(0.92, 1, v)) * (0.90 + 0.17 * ring) * (1 + (noise(cos(a) * 2, sin(a) * 2, floor(k)) - 0.5) * 0.12); return [c[0] + cos(a) * q, c[1] + 0.02 * sin(a * 3 + floor(k)), c[2] + sin(a) * q]; };
  f.middle = (v) => through(line, v);
  bark.sheet(f, 9, 68, (p, u, v) => { const k = v * 34, ring = k - floor(k); return mul(blend(hex(0x9c8160), hex(0x6b5138), noise(p[0] * 6, p[1] * 3, p[2] * 6)), 0.55 + 0.55 * ring); });
  const top = line.at(-1);
  // the fibres and the feet of old leaves under the crown
  for (let i = 0; i < 10; i++) { const a = i * 2.4, y = -0.06 - i * 0.035; const g = loft([[0, 0, 0, 0.004, 0.004, 0.004], [0, 0.0, 0, 0.055, 0.02, 0.02], [0, 0.12, 0.06, 0.042, 0.018, 0.018], [0, 0.20, 0.13, 0.03, 0.012, 0.012], [0, 0.205, 0.135, 0.003, 0.003, 0.003]]); const h = (u, v) => add(add(top, [sin(a) * 0.12, y, cos(a) * 0.12]), turned(g(u, v), [0, a, 0])); h.middle = (v) => add(add(top, [sin(a) * 0.12, y, cos(a) * 0.12]), turned(g.middle(v), [0, a, 0])); bark.sheet(h, 6, 4, () => mul(hex(0xa98a5a), 0.6 + noise(i, 3) * 0.5)); }
  for (let i = 0; i < 6; i++) { const a = i * 1.05; nut.sheet(ball(add(top, [cos(a) * 0.19, -0.13 - 0.05 * (i % 2), sin(a) * 0.19]), [0.095, 0.115, 0.095]), 8, 5, (p) => blend(hex(0x6a5a22), hex(0x8f6a2c), noise(p[0] * 9, p[1] * 9, p[2] * 9))); }
  under(bark, 0.30, -0.30, 9); nut.sheet(ball(add(top, [0, -0.02, 0]), [0.16, 0.10, 0.16]), 10, 6, () => hex(0x5a4326));
  return { far: 0.4, dark: 0.7 };
});
/** One leaf of a palm: a rib that bends down, and narrow leaflets that hang from it. It goes out along +z. */
make('frond', (m) => {
  const r = dice(43), leaf = m.stuff('palm_leaf', { rough: 0.42 });
  const rib = (t) => [0.05 * sin(t * 2.5), 0.86 * t - 1.36 * t * t - 0.10 * t ** 4, 2.35 * t * (1 - 0.16 * t * t)];
  const way = (t) => unit(sub(rib(t + 0.01), rib(t - 0.01)));
  const g = (u, v) => { const c = rib(v), a = u * tau, q = 0.026 * (1 - v * 0.85); return [c[0] + cos(a) * q, c[1] + sin(a) * q * 0.8, c[2]]; }; g.middle = rib;
  leaf.sheet(g, 5, 9, (p, u, v) => blend(hex(0x9a8a3c), hex(0x7f9a3e), v));
  const count = 27;
  for (let i = 0; i < count; i++) for (const s of [-1, 1]) {
    const t = 0.10 + 0.89 * (i + r.of(0, 0.5)) / count, p = rib(t), f = way(t), long = 0.80 * (sin(PI * min(0.16 + t * 0.86, 1)) ** 0.7) * r.of(0.86, 1.08) + 0.06, wide = 0.033 * (0.7 + 0.5 * sin(PI * t));
    const side = [s, 0, 0], d1 = unit(add(add(mul(side, 1), mul(f, 0.62 + t * 0.9)), [0, 0.34, 0])), d2 = unit(add(add(mul(side, 0.72), mul(f, 0.62 + t * 0.9)), [0, -0.55 - t * 0.35 + r.of(-0.12, 0.12), 0]));
    const w = mul(unit(sub(f, mul(d1, dot(f, d1)))), wide), a = p, b = add(p, mul(d1, long * 0.45)), c = add(b, mul(d2, long * 0.58));
    const fresh = noise(i * 0.7, s * 3), low = mul(blend(hex(0x2f5a1c), hex(0x4c7a26), fresh), 0.75), mid = blend(hex(0x4d8226), hex(0x7da233), fresh), tip = blend(mid, hex(0xd0b454), 0.35 + r() * 0.4);
    let n = unit(cross(w, sub(b, a))); if (n[1] < 0) n = mul(n, -1); const n1 = unit(add(n, [0, 0.6, 0])), under = unit(add(mul(n, 0.55), [s * 0.4, 0.25, 0]));
    // both sides look up a little: light shines through a leaf
    const k = dot(cross(sub(b, a), w), n) > 0 ? 1 : -1;
    for (const q of [k, -k]) { const nn = q === k ? n1 : under, dim = q === k ? 1 : 0.82, e = mul(w, q); leaf.tri(sub(a, mul(e, 0.5)), sub(b, e), add(a, mul(e, 0.5)), mul(low, dim), mul(mid, dim), mul(low, dim), nn); leaf.tri(sub(b, e), add(b, e), add(a, mul(e, 0.5)), mul(mid, dim), mul(mid, dim), mul(low, dim), nn); leaf.tri(sub(b, e), c, add(b, e), mul(mid, dim), mul(tip, dim), mul(mid, dim), nn); }
  }
  return { far: 0.25, dark: 0.35 };
});
// a tall rock far out, with green on top; 1 high, 1 wide: the game stretches it
make('stack', (m) => {
  const rock = m.stuff('rock', { surface: { ...layered, each: 0.45, size: 256 } });
  const cleft = (a, y) => { const k = noise(cos(a) * 3.2 + 7, y * 0.7, sin(a) * 3.2), l = noise(cos(a) * 8 + 2, y * 1.6, sin(a) * 8); return (1 - ease(0, 0.10, abs(k - 0.5))) * 0.75 + (1 - ease(0, 0.12, abs(l - 0.5))) * 0.35; };
  const f = (u, v) => {
    const a = u * tau, top = ease(0.70, 1, v), y = v < 0.75 ? v / 0.75 : 1, shelf = y * 9 + noise(cos(a) * 1.5, 3, sin(a) * 1.5) * 1.6, ledge = shelf - floor(shelf);
    const q = (0.50 - 0.13 * y + 0.34 * (billows(cos(a) * 1.4 + 4, y * 1.1, sin(a) * 1.4, 4) - 0.5) - 0.055 * ledge ** 0.6 * (0.35 + 1.1 * noise(cos(a) * 4, y * 3, sin(a) * 4 + 9)) - 0.10 * cleft(a, y) + 0.03 * (noise(cos(a) * 14, y * 9, sin(a) * 14) - 0.5)) * (1 - top ** 1.7);
    return [cos(a) * q, y * (0.94 + 0.30 * (noise(cos(a) * 1.3 + 3, 0, sin(a) * 1.3) - 0.5)) * (1 - top * 0.12) + top * 0.16 * (1 - top * 0.4) * noise(cos(a) * 2, 5, sin(a) * 2) - 0.06, sin(a) * q];
  };
  f.middle = (v) => [0, v * 0.6, 0];
  rock.sheet(f, 46, 32, (p, u, v, n) => { const a = u * tau, y = min(v / 0.75, 1), layer = noise(p[1] * 26, 3, 1); let c = mul(blend(hex(0xd9b586), hex(0x8f6743), layer), 0.70 + billows(p[0] * 6, p[1] * 9, p[2] * 6, 3) * 0.55); c = mul(c, 1 - 0.55 * min(cleft(a, y), 1) * ease(1, 0.9, y)); c = blend(c, mul(hex(0x55822e), 0.7 + noise(p[0] * 20, p[2] * 20) * 0.6), ease(0.50, 0.75, n[1]) * ease(0.40, 0.6, p[1])); return blend(c, hex(0x3a4028), ease(0.05, 0.0, p[1])); });
  under(rock, 0.52, -0.05, 46);
  return { far: 0.4, dark: 0.75 };
});
make('reef', (m) => {
  const rock = m.stuff('rock', { surface: layered });
  for (const [x, z, s, k] of [[0, 0, 0.75, 11], [0.95, 0.35, 0.45, 12], [-0.7, 0.55, 0.38, 13], [0.35, -0.75, 0.42, 14], [1.35, -0.35, 0.26, 15]]) rock.sheet(boulder([x, -0.05, z], [s, s * 0.8, s * 0.92], k), 20, 14, rocky(0xa58c6b));
  return { far: 0.6, dark: 0.7 };
});
make('seabed', (m) => {
  const sand = m.stuff('shoal', { surface: { ...rippled, each: 5, size: 256 } });
  sand.sheet((u, v) => { const a = u * tau, q = 6 + v * v * 70, x = cos(a) * q, z = -sin(a) * q; return [x, WATER - 0.85 - ease(8, 34, q) * 2.8 + rough([x, 0, z], 0.16, 5) * 1.5, z]; }, 48, 20, (p) => mul(blend(hex(0xf6e6bd), hex(0x4f7a5a), ease(0.52, 0.66, billows(p[0] * 0.22, 0, p[2] * 0.22, 4)) * 0.85), 0.9), () => [0, -99, 0]);
  under(sand, 76, -6.4, 48);
  return { dark: 0 };
});
// a small sailing boat, far out
make('dhow', (m) => {
  const wood = m.stuff('wood', { color: 0xb07a4a, surface: { ...planks, size: 256 } }), spar = m.stuff('spar', { color: 0x9a6a40, surface: ringed }), sail = m.stuff('sail_cloth', { surface: { ...canvas, size: 256 } }), rope = m.stuff('rope', { color: 0x9c8560, surface: ringed });
  // from bow to stern: how far along, half as wide, the keel, the rail
  const rows = [[-2.75, 0.03, 0.34, 1.16], [-2.35, 0.24, 0.10, 0.92], [-1.5, 0.52, -0.06, 0.72], [-0.3, 0.70, -0.10, 0.64], [0.9, 0.68, -0.08, 0.68], [1.8, 0.54, 0.00, 0.84], [2.25, 0.42, 0.10, 0.98]];
  const shell = (thick) => (u, v) => { const [z, w, low, top] = through(rows, v), t = u * 2 - 1, side = abs(t), k = side ** 0.62; return [(t < 0 ? -1 : 1) * max(w * k - thick, 0.002) * (1 + 0.10 * side), low + thick + (top - low - thick) * side ** 1.9, z]; };
  const paint = (p, u) => { const h = abs(u * 2 - 1); return h > 0.93 ? hex(0xe8dcc0) : h > 0.80 ? hex(0x2f8a90) : mul([1, 1, 1], 0.62 + 0.38 * ease(0.05, 0.6, h)); };
  wood.sheet(shell(0), 20, 16, paint, (p) => [p[0], p[1] - 0.6, 0]); wood.sheet(shell(0.05), 14, 14, () => [0.62, 0.55, 0.48], (p) => [-p[0], 1, 0]);
  // the rail that closes both, the stern, the deck and two seats
  for (const s of [0, 1]) { const f = (u, v) => { const o = shell(0)(s, v), a = u * tau; return [o[0] + cos(a) * 0.050, o[1] + sin(a) * 0.035, o[2]]; }; f.middle = (v) => shell(0)(s, v); spar.sheet(f, 8, 26); }
  const [, , low, top] = rows.at(-1); wood.sheet((u, v) => { const o = shell(0)(u, 1); return [o[0] * v, mix((low + top) / 2 + 0.1, o[1], v), 2.25]; }, 28, 4, () => [0.8, 0.74, 0.66], () => [0, 0.5, 0]);
  wood.sheet((u, v) => { const [z, w] = through(rows, mix(0.08, 0.98, v)); return [(u - 0.5) * 1.62 * w, 0.30 + 0.05 * abs(v - 0.5), z]; }, 8, 16, () => [0.78, 0.72, 0.66], () => [0, -9, 0]);
  for (const z of [-1.2, 0.8]) wood.sheet(loft([[-0.62, 0.52, z, 0.001, 0.001, 0.001], [-0.61, 0.52, z, 0.13, 0.025, 0.025], [0.61, 0.52, z, 0.13, 0.025, 0.025], [0.62, 0.52, z, 0.001, 0.001, 0.001]].map(([x, y, q, ...r]) => [x, y, q, ...r]), { square: 5 }), 12, 3);
  const pole = (mat, a, b, r0, r1) => { const at = (v) => blend(a, b, v), way = unit(sub(b, a)), side = unit(cross(way, [1, 0.1, 0.2])), up = cross(way, side), f = (u, v) => add(at(v), add(mul(side, cos(u * tau) * mix(r0, r1, v)), mul(up, sin(u * tau) * mix(r0, r1, v)))); f.middle = at; mat.sheet(f, 9, 6); };
  const foot = [0, 0.3, -0.35], head = [0, 4.5, -0.75], tack = [0.10, 0.98, -2.55], peak = [0.10, 5.75, 1.15], clew = [0.45, 1.05, 1.75];
  pole(spar, foot, head, 0.065, 0.040); pole(spar, sub(tack, mul(unit(sub(peak, tack)), 0.25)), add(peak, mul(unit(sub(peak, tack)), 0.15)), 0.048, 0.022);
  for (const [a, b] of [[head, [0, 1.05, -2.65]], [head, [0.55, 0.85, 1.5]], [head, [-0.55, 0.85, 1.5]], [clew, [0.3, 0.95, 2.1]]]) pole(rope, a, b, 0.012, 0.012);
  // the sail hangs in ties from its yard, and the wind fills it
  for (const s of [1, -1]) sail.sheet((u, v) => { const up = blend(tack, peak, v), e = blend(tack, clew, 1), out = blend(up, blend(e, peak, v), u), belly = 0.62 * max(sin(u * PI), 0) * sin(PI * min(v * 0.9 + 0.12, 1)), tie = 0.05 * (1 - ease(0, 0.10, u)) * abs(sin(v * PI * 11)), slack = 0.10 * sin(v * PI) * ease(0.7, 1, u); return [out[0] + belly + s * 0.006, out[1] - tie, out[2] - slack + tie * 0.5]; }, 14, 33, (p, u, v) => mul(blend(hex(0xf6ead0), hex(0xcf7a34), v > 0.30 && v < 0.42 ? 0.85 : 0), 0.80 + noise(p[1] * 1.4, p[2] * 1.4) * 0.24), [s * -50, 2, 0]);
  return { far: 0.7, dark: 0.55 };
});
