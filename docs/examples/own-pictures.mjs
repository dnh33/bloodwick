// Makes the surface pictures for own-pictures.blood, so that the example needs no file of anybody else: oak, tiles and linen, each with its
// colours, its relief and its surface, and old wood for door.blood. For a real game take photographed ones.
//
//   node own-pictures.mjs my-game/assets
import fs from 'node:fs';
import path from 'node:path';
import { deflateSync, crc32 } from 'node:zlib';

const SIDE = 512, to = process.argv[2];
if (!to) { console.error('Say where to: node own-pictures.mjs my-game/assets'); process.exit(1); }

/** Bytes, three for each dot, as a .png. */
function png(side, rgb) {
  const rows = Buffer.alloc(side * (side * 3 + 1));
  for (let y = 0; y < side; y++) rgb.copy(rows, y * (side * 3 + 1) + 1, y * side * 3, (y + 1) * side * 3);
  const part = (name, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(name, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(side); head.writeUInt32BE(side, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))]);
}
const dots = (x, y, n) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(n, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Soft chance that comes round again after `wide` by `high` cells. */
function soft(u, v, wide, high, n) {
  const x = u * wide, y = v * high, i = Math.floor(x), j = Math.floor(y), s = (t) => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), at = (p, q) => dots(((p % wide) + wide) % wide, ((q % high) + high) % high, n);
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), near = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// each: [colour 0 to 255, how high 0 to 1, how rough 0 to 1] at a place from 0 to 1, and how steep its relief is
const surfaces = {
  // the grain runs up and down
  oak: [(u, v) => {
    const bent = u + 0.02 * soft(u, v, 4, 2, 1), ring = 0.5 + 0.5 * Math.sin(2 * Math.PI * (7 * u + 1.6 * soft(u, v, 5, 1, 2) + 0.5 * soft(u, v, 9, 2, 3)));
    const fibre = soft(bent, v, 160, 5, 4), pore = near(0.70, 0.86, soft(u, v, 200, 14, 5)) * (0.35 + 0.65 * ring);
    return [mix(mix([196, 152, 100], [150, 104, 60], ring * 0.65), [104, 68, 38], pore * 0.55).map((c) => c * (0.90 + 0.18 * fibre)), 0.7 + 0.15 * fibre - 0.45 * pore, 0.42 + 0.12 * fibre + 0.25 * pore];
  }, 1.6],
  // four by four tiles
  tiles: [(u, v) => {
    const x = (u * 4) % 1, y = (v * 4) % 1, rim = Math.min(x, 1 - x, y, 1 - y), tile = near(0.018, 0.045, rim), each = dots(Math.floor(u * 4), Math.floor(v * 4), 7), cloud = soft(u, v, 12, 12, 8);
    return [mix([150, 143, 132], mix([212, 219, 212], [176, 196, 190], each * 0.6 + cloud * 0.3), tile), tile * (0.9 + 0.1 * cloud), 0.85 - 0.70 * tile];
  }, 5],
  // threads over and under each other
  linen: [(u, v) => {
    const n = 40, x = u * n, y = v * n, over = (Math.floor(x) + Math.floor(y)) % 2 === 0, a = Math.sin(Math.PI * (x % 1)), b = Math.sin(Math.PI * (y % 1)), high = over ? a * (0.6 + 0.4 * b) : b * (0.6 + 0.4 * a);
    const thread = dots(over ? Math.floor(x) : 900, over ? 900 : Math.floor(y), 9);
    return [mix([74, 88, 96], [148, 160, 160], high * 0.8 + thread * 0.2), high, 0.95];
  }, 3],
  // dark with age: long fine lines that bend round two knots, and wear where hands and feet have been
  old: [(u, v) => {
    const knots = [[0.23, 0.31, 1], [0.71, 0.82, 0.7]].map(([x, y, big]) => { const a = u - x, b = (v - y) * 0.45; return { side: Math.sign(a) || 1, far: Math.hypot(a, b) / (0.028 * big), big }; });
    const bend = knots.reduce((k, n) => k + n.side * 0.03 * n.big * Math.exp(-n.far * 0.55), 0), x = u - bend, lines = 0.5 + 0.5 * Math.sin(2 * Math.PI * (11 * x + 3.2 * soft(u, v, 6, 1, 21) + 0.35 * soft(u, v, 12, 3, 22)));
    const fibre = soft((x + 1) % 1, v, 256, 3, 23), fine = soft((x + 1) % 1, v, 128, 6, 24), crack = near(0.80, 0.93, soft((x + 1) % 1, v, 90, 2, 25)), knot = Math.max(...knots.map((n) => near(1.15, 0.55, n.far))), stain = soft(u, v, 3, 2, 26);
    const wood = mix(mix([122, 98, 74], [82, 62, 45], lines ** 1.5 * 0.6), [54, 40, 30], knot * 0.75 + (1 - knot) * crack * 0.7);
    return [wood.map((c) => c * (0.78 + 0.20 * fibre + 0.10 * fine + 0.16 * stain)), 0.75 + 0.12 * fibre + 0.03 * lines - 0.5 * crack - 0.15 * knot, 0.66 + 0.14 * fine + 0.12 * crack - 0.12 * stain];
  }, 1.3],
};
fs.mkdirSync(to, { recursive: true });
for (const [name, [at, steep]] of Object.entries(surfaces)) {
  const all = [], [color, relief, surface] = [0, 0, 0].map(() => Buffer.alloc(SIDE * SIDE * 3));
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) all.push(at((x + 0.5) / SIDE, (y + 0.5) / SIDE));
  const high = (x, y) => all[((y + SIDE) % SIDE) * SIDE + (x + SIDE) % SIDE][1];
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    const i = (y * SIDE + x) * 3, [c, h, rough] = all[i / 3];
    // red to the right, green up, as glTF has it
    const lean = [(high(x - 1, y) - high(x + 1, y)) * steep, (high(x, y + 1) - high(x, y - 1)) * steep, 1], long = Math.hypot(...lean);
    for (let k = 0; k < 3; k++) { color[i + k] = Math.min(Math.max(Math.round(c[k]), 0), 255); relief[i + k] = Math.round((lean[k] / long + 1) * 127.5); }
    surface[i] = Math.round((0.6 + 0.4 * h) * 255); surface[i + 1] = Math.round(rough * 255);
  }
  for (const [n, b] of [['', color], ['_relief', relief], ['_surface', surface]]) fs.writeFileSync(path.join(to, `${name}${n}.png`), png(SIDE, b));
}
