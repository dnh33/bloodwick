// Makes the head for changing-face.blood out of formulas, so that the example needs no file of anybody else: a sleeper's face with three shapes.
//
//   node changing-face.mjs my-game/assets
import fs from 'node:fs';
import path from 'node:path';

const to = process.argv[2], N = 97, { PI, sin, cos, exp, hypot, tanh } = Math;
if (!to) { console.error('Say where to: node changing-face.mjs my-game/assets'); process.exit(1); }

/** 1 in the middle of a place, 0 far from it; metres. */
const near = (x, y, at, down, wide, high) => exp(-(((x - at) / wide) ** 2) - ((y - down) / high) ** 2);
const both = (x, y, at, down, wide, high) => near(x, y, at, down, wide, high) + near(x, y, -at, down, wide, high);

/** The side it is on, -1 or 1, without a jump in the middle. */
const soft = (x) => tanh(x / 0.010);

/** The skin at a place of the picture, 0 to 1 across and down: metres, the face looks to +z. */
function skin(u, v) {
  const a = (u - 0.5) * 2 * PI, b = 0.03 + v * (PI - 0.06), jaw = 1 - 0.28 * Math.min(Math.max(-cos(b) * 0.128 - 0.02, 0) / 0.09, 1);
  const x = 0.076 * sin(b) * sin(a) * jaw, y = 0.128 * cos(b), front = Math.max(cos(a), 0) ** 0.5;
  const nose = exp(-((x / (0.007 + 0.12 * Math.max(0.03 - y, 0))) ** 2)) * (y > -0.022 ? exp(-(((y + 0.022) / 0.040) ** 2)) : exp(-(((y + 0.022) / 0.007) ** 2)));
  const lift = 0.026 * nose + 0.006 * both(x, y, 0.013, -0.022, 0.006, 0.007) - 0.011 * both(x, y, 0.031, 0.026, 0.017, 0.013) + 0.009 * both(x, y, 0.031, 0.024, 0.013, 0.010)
    - 0.0025 * both(x, y, 0.031, 0.018, 0.013, 0.0022) + 0.006 * both(x, y, 0.026, 0.047, 0.022, 0.008) + 0.006 * both(x, y, 0.044, -0.012, 0.016, 0.018)
    + 0.006 * near(x, y, 0, -0.049, 0.020, 0.0055) + 0.008 * near(x, y, 0, -0.063, 0.017, 0.0065) - 0.005 * near(x, y, 0, -0.0555, 0.026, 0.0022) + 0.009 * near(x, y, 0, -0.092, 0.018, 0.014);
  return [x, y, 0.094 * sin(b) * cos(a) + lift * front];
}
/** How far a shape takes the skin from there. */
const shapes = {
  smile: (x, y) => { const c = both(x, y, 0.030, -0.052, 0.016, 0.014), k = both(x, y, 0.044, -0.018, 0.016, 0.018); return [soft(x) * (0.012 * c + 0.002 * k), 0.012 * c + 0.010 * k, 0.005 * k - 0.004 * c]; },
  snarl: (x, y) => { const lip = both(x, y, 0.014, -0.044, 0.016, 0.015), brow = both(x, y, 0.022, 0.045, 0.022, 0.016); return [-soft(x) * 0.006 * brow, 0.009 * lip - 0.006 * brow, 0.003 * lip + 0.003 * brow]; },
  fear: (x, y) => { const brow = both(x, y, 0.020, 0.050, 0.030, 0.022); return [0, 0.013 * brow, 0]; },
};

const place = [], uv = [], normal = [], index = [], moves = Object.keys(shapes).map(() => ({ way: [], turn: [] }));
const facing = (at, u, v) => { const e = 0.002, [a, b, c, d] = [at(u + e, v), at(u - e, v), at(u, v + e), at(u, v - e)], [p, q] = [a.map((n, i) => n - b[i]), c.map((n, i) => n - d[i])], n = [q[1] * p[2] - q[2] * p[1], q[2] * p[0] - q[0] * p[2], q[0] * p[1] - q[1] * p[0]], l = hypot(...n) || 1; return n.map((k) => k / l); };
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const [u, v] = [i / (N - 1), j / (N - 1)], p = skin(u, v), n = facing(skin, u, v);
  place.push(...p); uv.push(u, v); normal.push(...n);
  Object.values(shapes).forEach((f, k) => {
    // only the front of the head moves
    const moved = (a, b) => { const q = skin(a, b), way = f(q[0], q[1]), front = Math.min(Math.max(q[2] / 0.03, 0), 1); return q.map((x, c) => x + way[c] * front); };
    moves[k].way.push(...moved(u, v).map((x, c) => x - p[c])); moves[k].turn.push(...facing(moved, u, v).map((x, c) => x - n[c]));
  });
  if (i && j) { const d = j * N + i, [a, b, c] = [d - N - 1, d - N, d - 1]; index.push(a, c, b, b, c, d); }
}

const doc = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'face' }], accessors: [], bufferViews: [], buffers: [],
  materials: [{ name: 'skin', pbrMetallicRoughness: { baseColorFactor: [0.72, 0.46, 0.35, 1], metallicFactor: 0, roughnessFactor: 0.55 } }], meshes: [] }, parts = [];
let long = 0;
const put = (data, wide, type) => {
  const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength), low = [], high = [];
  if (wide === 3) for (let c = 0; c < 3; c++) { let [p, q] = [Infinity, -Infinity]; for (let i = c; i < data.length; i += 3) { p = Math.min(p, data[i]); q = Math.max(q, data[i]); } low.push(p); high.push(q); }
  doc.bufferViews.push({ buffer: 0, byteOffset: long, byteLength: b.length }); parts.push(b); long += b.length;
  return doc.accessors.push({ bufferView: doc.bufferViews.length - 1, componentType: data instanceof Uint32Array ? 5125 : 5126, count: data.length / wide, type, ...(wide === 3 ? { min: low, max: high } : {}) }) - 1;
};
const three = (a) => put(Float32Array.from(a), 3, 'VEC3');
doc.meshes.push({ name: 'face', extras: { targetNames: Object.keys(shapes) }, primitives: [{ material: 0, attributes: { POSITION: three(place), NORMAL: three(normal), TEXCOORD_0: put(Float32Array.from(uv), 2, 'VEC2') }, indices: put(Uint32Array.from(index), 1, 'SCALAR'), targets: moves.map((m) => ({ POSITION: three(m.way), NORMAL: three(m.turn) })) }] });
doc.buffers.push({ byteLength: long });
const text = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')]), head = Buffer.alloc(20), mid = Buffer.alloc(8);
head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + long, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16);
mid.writeUInt32LE(long, 0); mid.write('BIN\0', 4);
fs.writeFileSync(path.join(to, 'face.glb'), Buffer.concat([head, json, mid, ...parts]));
