#!/usr/bin/env node
// Makes strider.glb, a made-up creature out of boxes, to try figures with: 16 joints, the clips Walk, Stand and Wave, in centimetres as many files
// of others are, its front to +z. Everything in it comes from the numbers below.
// Usage: node figure/files/make.mjs [OUT.glb] [--back] [--unbound] [--plain]     --back: its front to -z; --unbound: no mesh bound to the skeleton;
//                                                                              --plain: no skeleton at all. Without OUT it writes strider.glb here.
//        node figure/files/make.mjs OUT.glb --walks     with ankles, and a walk whose feet stand: down 0.6 of a round, and even in it
//        node figure/files/make.mjs --check      whether strider.glb is what this makes
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2), has = (f) => args.includes(f), own = path.join(import.meta.dirname, 'strider.glb');
// name, the joint it hangs on, its place in the model, and its boxes: middle from the joint, size, colour
const HIDE = [0.42, 0.24, 0.16], DARK = [0.2, 0.13, 0.1], PALE = [0.75, 0.62, 0.42], EYE = [0.95, 0.85, 0.3];
const JOINTS = [
  ['hips', -1, [0, 95, 0], [[[0, 5, 0], [34, 26, 24], HIDE]]], ['chest', 0, [0, 118, 0], [[[0, 16, 2], [44, 40, 30], HIDE], [[0, 14, 16], [28, 26, 6], PALE]]],
  ['neck', 1, [0, 154, 4], [[[0, 6, 0], [12, 16, 12], HIDE]]], ['head', 2, [0, 168, 6], [[[0, 10, 2], [24, 22, 26], HIDE], [[0, 5, 24], [14, 10, 22], PALE], [[8, 14, 15], [5, 5, 3], EYE], [[-8, 14, 15], [5, 5, 3], EYE], [[0, 24, -4], [4, 14, 16], DARK]]],
  ['shoulder.L', 1, [26, 148, 0], [[[3, -15, 0], [11, 34, 12], HIDE]]], ['elbow.L', 4, [29, 118, 0], [[[0, -13, 2], [9, 30, 10], HIDE]]], ['hand.L', 5, [29, 90, 3], [[[0, -5, 0], [10, 12, 12], DARK]]],
  ['shoulder.R', 1, [-26, 148, 0], [[[-3, -15, 0], [11, 34, 12], HIDE]]], ['elbow.R', 7, [-29, 118, 0], [[[0, -13, 2], [9, 30, 10], HIDE]]], ['hand.R', 8, [-29, 90, 3], [[[0, -5, 0], [10, 12, 12], DARK]]],
  ['hip.L', 0, [11, 92, 0], [[[0, -20, 0], [15, 46, 17], HIDE]]], ['knee.L', 10, [11, 48, 2], [[[0, -20, 0], [11, 44, 12], HIDE], [[0, -44, 7], [13, 8, 30], DARK]]],
  ['hip.R', 0, [-11, 92, 0], [[[0, -20, 0], [15, 46, 17], HIDE]]], ['knee.R', 12, [-11, 48, 2], [[[0, -20, 0], [11, 44, 12], HIDE], [[0, -44, 7], [13, 8, 30], DARK]]],
  ['tail', 0, [0, 98, -12], [[[0, -4, -20], [11, 11, 44], HIDE]]], ['tail.tip', 14, [0, 90, -52], [[[0, -2, -18], [7, 7, 40], DARK]]],
];
// joint, axis (0 across, 1 up, 2 ahead), degrees to and fro, when in the round (0 to 1), degrees all the time
const CLIPS = {
  Walk: [0.8, [['hip.L', 0, 30, 0, -4], ['knee.L', 0, 24, 0.3, 26], ['hip.R', 0, 30, 0.5, -4], ['knee.R', 0, 24, 0.8, 26], ['shoulder.L', 0, 26, 0.5, 0], ['shoulder.R', 0, 26, 0, 0], ['elbow.L', 0, 6, 0, -18], ['elbow.R', 0, 6, 0.5, -18], ['chest', 1, 6, 0, 0], ['tail', 1, 14, 0.2, 0], ['tail.tip', 1, 20, 0.1, 0]]],
  Stand: [3, [['chest', 0, 1.5, 0, 0], ['shoulder.L', 0, 2, 0.1, 0], ['shoulder.R', 0, 2, 0.3, 0], ['tail', 1, 9, 0, 0], ['tail.tip', 1, 12, 0.8, 0]]],
  Wave: [1.5, [['shoulder.R', 2, 0, 0, -140], ['elbow.R', 2, 28, 0, -20], ['hand.R', 2, 12, 0.1, 0]]],
};
// A walk by where the ankles are, not by angles: one second a round, the left foot comes down at 0.1, the right one at 0.6.
if (has('--walks')) {
  for (const [side, knee] of [['L', 11], ['R', 13]]) { const [x] = JOINTS[knee][2], [shoe] = JOINTS[knee][3].splice(1); JOINTS.push([`foot.${side}`, knee, [x, 8, 2], [[[0, -4, 7], shoe[1], shoe[2]]]]); }
  const HALF = 32, thigh = [44, 2], shin = [40, 0], ahead = ([down, z]) => Math.atan2(z, down), long = Math.hypot, turns = { 'hip.L': [], 'knee.L': [], 'foot.L': [], 'hip.R': [], 'knee.R': [], 'foot.R': [] }, low = [];
  for (let k = 0; k <= 40; k++) {
    const sink = 6 - 1.5 * Math.cos((k / 40 - 0.35) * 4 * Math.PI);
    low.push([0, -sink, 0]);
    for (const [side, from] of [['L', 0.1], ['R', 0.6]]) {
      const since = (k / 40 - from + 1) % 1, air = Math.max(since - 0.6, 0) / 0.4, z = since < 0.6 ? HALF - since / 0.6 * 2 * HALF : -HALF + (3 - 2 * air) * air * air * 2 * HALF;
      const foot = [84 - sink - 13 * Math.sin(Math.PI * air), z + 2], far = Math.min(long(...foot), long(...thigh) + shin[0] - 0.01), tips = 0.5 * Math.sin(Math.PI * air) * (1 - air);
      const bend = (one, other) => Math.acos((one * one + far * far - other * other) / (2 * one * far)), upper = ahead(thigh) - ahead(foot) - bend(long(...thigh), shin[0]), lower = bend(shin[0], long(...thigh)) - ahead(foot);
      turns[`hip.${side}`].push(upper); turns[`knee.${side}`].push(lower - upper); turns[`foot.${side}`].push(tips - lower);
    }
  }
  CLIPS.Walk = [1, [...Object.entries(turns).map(([joint, all]) => [joint, 0, all]), ['hips', 'moves', low], ['shoulder.L', 0, 20, 0.15, 0], ['shoulder.R', 0, 20, 0.65, 0], ['elbow.L', 0, 6, 0.15, -18], ['elbow.R', 0, 6, 0.65, -18], ['tail', 1, 10, 0.2, 0]]];
}

function make({ back, unbound, plain }) {
  const parts = [], accessors = [], views = [], turn = back ? -1 : 1, f = Math.fround;
  let at = 0;
  const put = (array, type, componentType, more = {}) => {
    const b = Buffer.from(array.buffer, array.byteOffset, array.byteLength), pad = (4 - b.length % 4) % 4, width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type];
    views.push({ buffer: 0, byteOffset: at, byteLength: b.length });
    parts.push(b, Buffer.alloc(pad));
    at += b.length + pad;
    return accessors.push({ bufferView: views.length - 1, componentType, count: array.length / width, type, ...more }) - 1;
  };
  const places = [], normals = [], colors = [], joints = [], weights = [], indices = [], CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  JOINTS.forEach(([, , origin, boxes], j) => boxes.forEach(([middle, size, color]) => {
    for (let axis = 0; axis < 3; axis++) for (const side of [1, -1]) {
      const first = places.length / 3, u = (axis + 1) % 3, v = (axis + 2) % 3;
      for (const [a, b] of CORNERS) {
        const p = [0, 0, 0], n = [0, 0, 0];
        p[axis] = side; p[u] = a * side; p[v] = b; n[axis] = side;
        const q = p.map((x, k) => origin[k] + middle[k] + x * size[k] / 2);
        // turned half round, not mirrored
        places.push(q[0] * turn, q[1], q[2] * turn); normals.push(n[0] * turn, n[1], n[2] * turn); colors.push(...color, 1);
        joints.push(j, 0, 0, 0); weights.push(1, 0, 0, 0);
      }
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }));
  const lo = [0, 1, 2].map((k) => f(Math.min(...places.filter((_, i) => i % 3 === k)))), hi = [0, 1, 2].map((k) => f(Math.max(...places.filter((_, i) => i % 3 === k))));
  const attributes = { POSITION: put(new Float32Array(places), 'VEC3', 5126, { min: lo, max: hi }), NORMAL: put(new Float32Array(normals), 'VEC3', 5126), COLOR_0: put(new Float32Array(colors), 'VEC4', 5126) };
  if (!plain && !unbound) { attributes.JOINTS_0 = put(new Uint8Array(joints), 'VEC4', 5121); attributes.WEIGHTS_0 = put(new Float32Array(weights), 'VEC4', 5126); }
  const mesh = { name: 'strider', primitives: [{ attributes, indices: put(new Uint16Array(indices), 'SCALAR', 5123), material: 0 }] };
  const world = ([x, y, z]) => [x * turn, y, z * turn], nodes = [], skins = [], animations = [];
  if (!plain) {
    JOINTS.forEach(([name, up, p], i) => {
      const from = up < 0 ? [0, 0, 0] : JOINTS[up][2], children = JOINTS.flatMap(([, u], k) => u === i ? [k] : []);
      nodes.push({ name, translation: world(p.map((x, k) => x - from[k])).map((x) => x + 0), ...(children.length && { children }) });
    });
    const bind = JOINTS.flatMap(([, , p]) => { const [x, y, z] = world(p); return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1]; });
    skins.push({ joints: JOINTS.map((_, i) => i), inverseBindMatrices: put(new Float32Array(bind), 'MAT4', 5126) });
    for (const [name, [seconds, tracks]] of Object.entries(CLIPS)) {
      const KEYS = Array.isArray(tracks[0][2]) ? tracks[0][2].length : 17, input = put(Float32Array.from({ length: KEYS }, (_, k) => k / (KEYS - 1) * seconds), 'SCALAR', 5126, { min: [0], max: [f(seconds)] }), samplers = [], channels = [];
      for (const [joint, axis, much, when, always] of tracks) {
        const node = JOINTS.findIndex(([n]) => n === joint), one = Array.isArray(much);
        if (axis === 'moves') { samplers.push({ input, output: put(Float32Array.from(much.flatMap((m) => world(m.map((x, k) => x + JOINTS[node][2][k])))), 'VEC3', 5126), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node, path: 'translation' } }); continue; }
        const q = Array.from({ length: KEYS }, (_, k) => {
          const half = one ? much[k] / 2 : (always + much * Math.sin((k % (KEYS - 1) / (KEYS - 1) + when) * 2 * Math.PI)) * Math.PI / 360, r = [0, 0, 0, Math.cos(half)];
          r[axis] = Math.sin(half) * (axis === 1 ? 1 : turn);
          return r;
        }).flat();
        samplers.push({ input, output: put(new Float32Array(q), 'VEC4', 5126), interpolation: 'LINEAR' });
        channels.push({ sampler: samplers.length - 1, target: { node, path: 'rotation' } });
      }
      animations.push({ name, samplers, channels });
    }
  }
  nodes.push({ name: 'strider', mesh: 0, ...(!plain && !unbound && { skin: 0 }) });
  const json = { asset: { version: '2.0', generator: 'figure/files/make.mjs', extras: { plain: 'A creature of bare blocks that only the tests see, so that each joint can be told apart' } }, scene: 0, scenes: [{ nodes: plain ? [0] : [0, nodes.length - 1] }], nodes, meshes: [mesh],
    materials: [{ name: 'hide', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.8 } }], ...(skins.length && { skins, animations }), accessors, bufferViews: views, buffers: [{ byteLength: at }] };
  let text = JSON.stringify(json);
  text += ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8), n = Buffer.byteLength(text);
  [0x46546c67, 2, 28 + n + at, n, 0x4e4f534a].forEach((x, i) => head.writeUInt32LE(x, i * 4));
  mid.writeUInt32LE(at, 0); mid.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, Buffer.from(text), mid, ...parts]);
}

const made = make({ back: has('--back'), unbound: has('--unbound'), plain: has('--plain') });
if (has('--check')) {
  if (!fs.existsSync(own) || !fs.readFileSync(own).equals(made)) { console.error('strider.glb is not what make.mjs makes. Run: node figure/files/make.mjs'); process.exit(1); }
  console.log('strider.glb: as make.mjs makes it');
} else { const out = args.find((a) => !a.startsWith('--')) ?? own; fs.writeFileSync(out, made); console.log(`${out}: ${made.length} bytes`); }
