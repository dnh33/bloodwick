// People and creatures of orc make: every joint goes as far as it can, and the skin has to stay whole. And orc bend has to see it when it doesn't.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';
import { figureOf, look } from '../lib/bend.mjs';
import { numbers, readGlb } from '../lib/glb.mjs';
import { makeModel } from '../lib/maker.mjs';
import { partOf, weights } from '../maker/joints.js';
import { game } from './kit.mjs';

const MAN = /```python person\n([^]*?)```/.exec(fs.readFileSync(path.join(import.meta.dirname, '../../docs/models.md'), 'utf8'))[1];      // the guide's own
const BRUTE = `from kit import *
TRIS = 8000
def build():
    J = skeleton(tall=2., thick=1.4, places={'ring': None, 'pinky': None, 'eye': None, 'hand.L': (.62, -.1, .8)})
    q = lambda n: np.array(J[n])
    def body(P):
        X = P.copy(); X[..., 0] = np.abs(X[..., 0]); d = smin(capsule(X, q('hips'), q('chest'), .17, .2), capsule(X, q('neck'), q('head')+[0, 0, .1], .1, .13), .1)
        for row, thick in ((('chest', 'shoulder.L', 'elbow.L', 'hand.L', 'middle.L'), (.12, .1, .07, .045, .04)), (('hips', 'hip.L', 'knee.L', 'foot.L', 'toes.L'), (.14, .12, .08, .05, .04))):
            for a, b, r, s in zip(row, row[1:], thick, thick[1:]): d = smin(d, capsule(X, q(a), q(b), r, s), .05)
        return d
    from_sdf('hide', body, (-1., -.5, -.1), (1., .5, 2.2), .012, material('skin hide', '#6E6A5E', 'plain', .7))
`;
const of = async (script) => { const r = await makeModel(script, { name: 'someone', size: 256 }); assert.ok(!r.wrong, JSON.stringify(r.wrong)); return r; };
let man = null; const theMan = async () => (man ??= await of(MAN));
/** The same file with other joints: change(place, names) gives the name of the one joint for a corner, or nothing to leave it. */
function rehung(bytes, change) {
  const glb = readGlb(Buffer.from(bytes)), { json, bin } = glb, names = json.skins[0].joints.map((n) => json.nodes[n].name), at = (a) => { const c = json.accessors[a], v = json.bufferViews[c.bufferView]; return { c, from: (v.byteOffset ?? 0) + (c.byteOffset ?? 0), step: v.byteStride }; };
  for (const p of json.meshes.flatMap((m) => m.primitives)) {
    const pos = at(p.attributes.POSITION), ids = at(p.attributes.JOINTS_0), much = at(p.attributes.WEIGHTS_0); assert.deepEqual([pos.c.componentType, ids.c.componentType, much.c.componentType], [5126, 5121, 5121]);
    const list = at(p.indices), two = list.c.componentType === 5123, own = new Set(Array.from({ length: list.c.count }, (_, k) => (two ? bin.readUInt16LE(list.from + k * 2) : bin.readUInt32LE(list.from + k * 4))));      // skin and cloth share one list of corners
    for (const i of own) { const o = pos.from + i * (pos.step ?? 12), name = change([0, 4, 8].map((k) => bin.readFloatLE(o + k)), json.materials[p.material].name, i); if (!name) continue; bin.set([names.indexOf(name), 0, 0, 0], ids.from + i * (ids.step ?? 4)); bin.set([255, 0, 0, 0], much.from + i * (much.step ?? 4)); }
  }
  return glb;
}
const told = (glb) => look(glb).problems.map((p) => p.what);

test('a dressed man bends every joint as far as it goes, and his skin and clothes stay whole', async () => {
  const r = await theMan(), glb = readGlb(Buffer.from(r.bytes)), { facts, problems } = look(glb);
  assert.deepEqual(problems, []);
  assert.equal(facts.joints, 71);
  assert.ok(facts.limits && facts.poses > 180, JSON.stringify(facts));
  assert.deepEqual(r.clips, ['Stand', 'Walk', 'Sit', 'Kneel', 'Reach', 'Look', 'Nod']);
  assert.ok(r.triangles <= 44000 * 1.1, `${r.triangles} triangles`);
  assert.ok(['skin', 'eyeball', 'hair'].every((n) => glb.json.materials.some((m) => m.name === n)), 'the engine gives skin, eyes and hair their own light by these names');
});

test('eyes and face are painted finer than clothes', async () => {
  const glb = readGlb(Buffer.from((await theMan()).bytes)), { json } = glb;
  const dots = (name, low = 0) => {
    const p = json.meshes.flatMap((m) => m.primitives).find((q) => json.materials[q.material].name === name), P = numbers(glb, p.attributes.POSITION, 'places').out, U = numbers(glb, p.attributes.TEXCOORD_0, 'its picture').out, F = numbers(glb, p.indices, 'triangles').out; let real = 0, painted = 0;
    const at = (i) => [0, 1, 2].map((k) => P[i * 3 + k]), uv = (i) => [U[i * 2], U[i * 2 + 1]];
    for (let i = 0; i < F.length; i += 3) {
      const [a, b, c] = [at(F[i]), at(F[i + 1]), at(F[i + 2])]; if (Math.min(a[1], b[1], c[1]) < low) continue;
      const e = b.map((v, k) => v - a[k]), g = c.map((v, k) => v - a[k]), [u, v, w] = [uv(F[i]), uv(F[i + 1]), uv(F[i + 2])];
      real += Math.hypot(e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]); painted += Math.abs((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]));
    }
    return Math.sqrt(painted / real);
  };
  const cloth = dots('model'), face = dots('skin', 1.58), eye = dots('eyeball');
  assert.ok(face > cloth * 1.5 && eye > cloth * 2, `dots along a metre: cloth ${cloth}, face ${face}, eye ${eye}`);
});

test('no two places of a body share one spot of its picture, also not the inside and the outside of a nostril', async () => {
  const glb = readGlb(Buffer.from((await theMan()).bytes)), { json } = glb, size = 1024, own = new Uint8Array(size * size); let all = 0, twice = 0;
  for (const p of json.meshes.flatMap((m) => m.primitives).filter((q) => !/^hair/.test(json.materials[q.material].name))) {
    const U = numbers(glb, p.attributes.TEXCOORD_0, 'uv').out, F = numbers(glb, p.indices, 'triangles').out, side = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    for (let i = 0; i < F.length; i += 3) {
      const q = [0, 1, 2].map((k) => [U[F[i + k] * 2] * size, U[F[i + k] * 2 + 1] * size]), way = Math.sign(side(q[0], q[1], ...q[2])), ends = (k, f) => f(...q.map((v) => v[k]));
      for (let y = Math.floor(ends(1, Math.min)); y < ends(1, Math.max); y++) for (let x = Math.floor(ends(0, Math.min)); x < ends(0, Math.max); x++) if (q.every((v, k) => side(v, q[(k + 1) % 3], x + .5, y + .5) * way > 0)) { all++; if (own[y * size + x]++) twice++; }
    }
  }
  assert.ok(all > 1e5 && twice < all * .0005, `${twice} of ${all} dots belong to two places`);
});

test('hair shows its outer side: the engine draws nothing of a strand from behind', async () => {
  const glb = readGlb(Buffer.from((await theMan()).bytes)), { json } = glb; let out = 0, all = 0;
  for (const p of json.meshes.flatMap((m) => m.primitives).filter((q) => /^hair( light)?$/.test(json.materials[q.material].name))) {
    const P = numbers(glb, p.attributes.POSITION, 'places').out, F = numbers(glb, p.indices, 'triangles').out, head = [0, 1.68, 0], at = (i) => [0, 1, 2].map((k) => P[i * 3 + k]);
    for (let i = 0; i < F.length; i += 3) {
      const [a, b, c] = [at(F[i]), at(F[i + 1]), at(F[i + 2])], e = b.map((v, k) => v - a[k]), g = c.map((v, k) => v - a[k]);
      const n = [0, 1, 2].map((k) => e[(k + 1) % 3] * g[(k + 2) % 3] - e[(k + 2) % 3] * g[(k + 1) % 3]);
      if (Math.hypot(...n) < 1e-10) continue;      // a tip runs out to nothing: such a triangle has no side
      all++; if (n.reduce((s, v, k) => s + v * (a[k] - head[k]), 0) > 0) out++;
    }
  }
  assert.ok(all > 8000 && out > all * .9, `${out} of ${all} look outwards`);
});

/** Every corner of a figure as a clip begins, without the way its hips move. */
function posed(glb, clip) {
  const fig = figureOf(glb), { json } = glb, a = json.animations.find((q) => q.name === clip), R = fig.joints.map(() => [0, 0, 0, 1]), M = [];
  for (const c of a.channels.filter((q) => q.target.path === 'rotation')) R[fig.joints.findIndex((b) => b.name === json.nodes[c.target.node].name)] = [...numbers(glb, a.samplers[c.sampler].output, 'turns').out.slice(0, 4)];
  const by = ([x, y, z, w], v) => { const t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])]; return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]]; };
  const chain = (i, v) => { for (let u = i; u >= 0; u = fig.joints[u].up) v = by(R[u], v.map((x, k) => x - fig.joints[u].at[k])).map((x, k) => x + fig.joints[u].at[k]); return v; };
  const out = Array.from({ length: fig.P.length / 3 }, (_, i) => { const p = [0, 0, 0]; for (let q = 0; q < 4; q++) if (fig.much[i * 4 + q]) chain(fig.ids[i * 4 + q], [...fig.P.subarray(i * 3, i * 3 + 3)]).forEach((v, k) => { p[k] += v * fig.much[i * 4 + q]; }); return p; });
  return { fig, out, first: (i) => fig.joints[fig.ids[i * 4]].name };
}

/** The hands of one who sits lie on the cloth over the legs, and no finger sinks into it. */
function lies({ fig, out, first }, on) {
  // how far a corner stands out of the nearest cloth that lies on the legs; the waist of a skirt stands beside a thumb and doesn't count
  const cloth = fig.parts.indexOf('model'), lap = []; assert.ok(cloth >= 0, fig.parts.join());
  for (let i = 0; i < fig.F.length; i += 3) if (fig.part[fig.F[i]] === cloth && /^(hip|knee)/.test(first(fig.F[i]))) {
    const [a, b, c] = [0, 1, 2].map((k) => out[fig.F[i + k]]), e = b.map((v, k) => v - a[k]), g = c.map((v, k) => v - a[k]), n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(...n); if (n[1] < .3 * l) continue;
    for (let u = 0; u <= 6; u++) for (let v = 0; v <= 6 - u; v++) lap.push([a.map((x, k) => (x * u + b[k] * v + c[k] * (6 - u - v)) / 6), n.map((x) => x / l)]);
  }
  const over = (which, least) => { const all = []; out.forEach((p, i) => { if (!which.test(first(i))) return; let near = .04, far = null; for (const [q, n] of lap) { const d = p.map((v, k) => v - q[k]), l = Math.hypot(...d); if (l < near) { near = l; far = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; } } if (far !== null) all.push(far); }); return all.length < least ? null : all.sort((a, b) => a - b)[Math.floor(all.length * .05)]; };
  for (const side of ['L', 'R']) {
    const all = over(new RegExp(`^(hand|index|middle|ring|pinky).*\\.${side}$`), 20); assert.ok(all !== null && all > -.012 && all < .012, `hand.${side} is ${(all * 100).toFixed(1)} cm over ${on}`);
    for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) { const one = over(new RegExp(`^${f}(\\.mid|\\.tip)?\\.${side}$`), 4); assert.ok(one === null || one > -.012, `${f}.${side} lies ${(-one * 100).toFixed(1)} cm deep in ${on}`); }
  }
}

/** How much of the cloth on the legs shows its lining from ahead and the sides, in square centimetres: the engine draws nothing there, one sees a hole. */
function linings({ fig, out }) {
  const cloth = fig.parts.indexOf('model'), step = .005; let most = 0;
  const own = []; for (let i = 0; i < fig.F.length; i += 3) { const t = [0, 1, 2].map((k) => fig.F[i + k]); own.push([...t.map((v) => out[v]), fig.part[t[0]] === cloth]); }
  assert.ok(own.filter((t) => t[3]).length > 100, 'cloth to look at');
  for (const turn of [-1.2, -.6, 0, .6, 1.2]) {
    // seen flat along one way: right, up and near, and which side of each triangle comes first
    const [s, c] = [Math.sin(turn), Math.cos(turn)], up = .5, flat = ([x, y, z]) => { const ahead = x * s + z * c; return [(x * c - z * s) / step, (y * Math.cos(up) - ahead * Math.sin(up)) / step, y * Math.sin(up) + ahead * Math.cos(up)]; }, near = new Map();
    for (const t of own) {
      const [a, b, d] = t.slice(0, 3).map(flat), all = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); if (Math.abs(all) < 1e-6) continue;
      const of2 = (k, f) => f(a[k], b[k], d[k]);
      for (let y = Math.ceil(of2(1, Math.min)); y <= of2(1, Math.max); y++) for (let x = Math.ceil(of2(0, Math.min)); x <= of2(0, Math.max); x++) {
        const v = ((x - a[0]) * (d[1] - a[1]) - (y - a[1]) * (d[0] - a[0])) / all, w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / all; if (v < 0 || w < 0 || v + w > 1) continue;
        const deep = a[2] + (b[2] - a[2]) * v + (d[2] - a[2]) * w, key = x * 4096 + y; if (deep > (near.get(key)?.[0] ?? -Infinity)) near.set(key, [deep, all < 0 && t[3]]);
      }
    }
    most = Math.max(most, [...near.values()].filter((q) => q[1]).length * step * step * 1e4);
  }
  return most;
}

test('who sits in a skirt has the hands on it, its lining stays inside also when they kneel, and a sleeve goes with its arm', async () => {
  const glb = readGlb(Buffer.from((await of(`from kit import *\nTRIS = 12000\ndef build():\n    human(woman=1, brows=0)\n    skirt('skirt', material('cloth skirt', '#3B3A38', 'plain', .9), bottom=.3)\n    wear('jumper', lambda P: np.minimum(np.minimum(P[:, 2]-.92, 1.45+.45*np.abs(P[:, 0])+.5*P[:, 1]-P[:, 2]), .52-np.abs(P[:, 0])), material('cloth jumper', '#7A3B34', 'plain', .9), gap=.008, loose=60)\n`)).bytes)), { fig, out, first } = posed(glb, 'Sit');
  const cloth = fig.parts.indexOf('model'); lies({ fig, out, first }, 'the skirt');
  for (const clip of ['Sit', 'Kneel']) { const hole = linings(posed(glb, clip)); assert.ok(hole < 4, `${clip}: ${hole.toFixed(0)} square centimetres of lining show through the skirt`); }
  // skin came through a cuff: the joints of cloth were evened out over long triangles, and it stayed behind an arm that rolls
  const at = (i) => [...fig.P.subarray(i * 3, i * 3 + 3)], pull = (i) => { const w = {}; for (let q = 0; q < 4; q++) { const n = fig.joints[fig.ids[i * 4 + q]].name; w[n] = (w[n] ?? 0) + fig.much[i * 4 + q]; } return w; };
  const arm = [...fig.part.keys()].filter((i) => /^elbow\.twist/.test(first(i))), skin = arm.filter((i) => fig.parts[fig.part[i]] === 'skin'); let apart = 0, many = 0;
  for (const i of arm.filter((v) => fig.part[v] === cloth)) {
    let near = .02, q = -1; for (const o of skin) { const d = Math.hypot(...at(o).map((v, k) => v - at(i)[k])); if (d < near) { near = d; q = o; } } if (q < 0) continue;
    const a = pull(i), b = pull(q); many++; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) apart += Math.abs((a[k] ?? 0) - (b[k] ?? 0)) / 2;
  }
  assert.ok(many > 50 && apart / many < .18, `${many} corners of the sleeves go ${(apart / many).toFixed(2)} otherwise than the arm`);
});

test('a gown bows with the back, hold() beats what a skirt brings, and the bench hands on what orc make does', async () => {
  const gown = `from kit import *\nTRIS = 12000\ndef build():\n    human(woman=1, brows=0)\n    o = skirt('gown', material('cloth gown', '#3B3A38', 'plain', .9), top=1.2, bottom=.3)\n`, fig = figureOf(readGlb(Buffer.from((await of(gown)).bytes))), cloth = fig.parts.indexOf('model');
  // the whole trunk of a gown went with the lowest joint of the back, and sank four centimetres into a chest that bowed
  let high = 0, bows = 0; fig.part.forEach((p, i) => { if (p !== cloth || fig.P[i * 3 + 1] < 1.14) return; high++; for (let q = 0; q < 4; q++) if (/^(spine\.[12]|chest)$/.test(fig.joints[fig.ids[i * 4 + q]].name)) bows += fig.much[i * 4 + q]; });
  assert.ok(high > 40 && bows / high > .6, `${high} corners at the chest go ${(bows / high).toFixed(2)} with the upper back`);
  const held = figureOf(readGlb(Buffer.from((await of(`${gown}    hold(o, 'hips')\n`)).bytes))), k = held.parts.indexOf('model'); held.part.forEach((p, i) => { if (p === k) assert.equal(held.joints[held.ids[i * 4]].name, 'hips'); });
  const p = { name: 'a', mat: 'b', joint: 'c', strand: true, light: { idx: 1 }, hang: { ids: 1 }, near: [1, 2, 3, 4, 5], idx: [0, 1, 2] }; assert.deepEqual(partOf(p), { name: 'a', mat: 'b', joint: 'c', strand: true, light: { idx: 1 }, hang: { ids: 1 }, near: [-1, 3, 2, 4, 5], tris: 1 });
  for (const f of ['maker/one.js', 'bench/stage.js']) assert.match(fs.readFileSync(path.join(import.meta.dirname, '..', f), 'utf8'), /\.\.\.partOf\(p\)/);
});

/** What one sees of a figure that sits, from ahead and above, down the middle of its lap: the part met first, from the chest down. */
function lap({ fig, out, first }) {
  const h = [0, 0, 0]; let many = 0; out.forEach((p, i) => { if (first(i) === 'hips') { many++; p.forEach((v, k) => { h[k] += v; }); } }); const way = [0, -Math.sin(.6), -Math.cos(.6)], seen = [], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const x of [-.03, -.015, 0, .015, .03]) for (let y = .24; y > -.16; y -= .01) {
    const from = [h[0] / many + x, h[1] / many + y, h[2] / many].map((v, k) => v - way[k] * .6); let near = Infinity, part = null;
    for (let i = 0; i < fig.F.length; i += 3) {
      const t = [0, 1, 2].map((k) => fig.F[i + k]); if (t.some((v) => /^(shoulder|elbow|hand|thumb|index|middle|ring|pinky)/.test(first(v)))) continue;
      const [a, b, c] = t.map((v) => out[v]), e = b.map((v, k) => v - a[k]), g = c.map((v, k) => v - a[k]), q = cross(way, g), d = dot(e, q); if (Math.abs(d) < 1e-12) continue;
      const s = from.map((v, k) => v - a[k]), u = dot(s, q) / d, r = cross(s, e), v = dot(way, r) / d, l = dot(g, r) / d; if (u >= 0 && v >= 0 && u + v <= 1 && l > 0 && l < near) { near = l; part = fig.parts[fig.part[t[0]]]; }
    }
    seen.push([x, part]);
  }
  return [-.03, -.015, 0, .015, .03].map((x) => seen.filter((q) => q[0] === x).map((q) => q[1]));
}

test('who sits in trousers has every finger on them, and a bare belly stays above the waistband', async () => {
  const glb = readGlb(Buffer.from((await of(`from kit import *\nTRIS = 12000\ndef build():\n    human(tall=2.15, build=-1, brows=0)\n    wear('trousers', ['hips', 'hip', 'knee'], material('cloth trousers', '#4A4438', 'plain', .95), gap=.008, loose=24, hang=1)\n`)).bytes));
  lies(posed(glb, 'Sit'), 'the trousers'); lies(posed(readGlb(Buffer.from((await theMan()).bytes)), 'Sit'), 'the man\'s trousers');
  // skin came through below the hem: on the middle line of the belly the joints of the legs pulled less than beside it, and a wide triangle cut through the crease
  for (const row of lap(posed(glb, 'Sit'))) { const hem = row.indexOf('model'); assert.ok(hem > 3, row.join()); assert.ok(!row.slice(hem).includes('skin'), `skin below the waistband: ${row.join()}`); }
});

test('a creature with a body of its own has the same joints and clips, without the fingers it lacks', async () => {
  const r = await of(BRUTE), { facts, problems } = look(readGlb(Buffer.from(r.bytes)));
  assert.deepEqual(problems, []);
  assert.equal(facts.joints, 55);
  assert.deepEqual(r.clips, ['Stand', 'Walk', 'Sit', 'Kneel', 'Reach', 'Look']);
});

test('a neck that is torn, a sleeve that stays behind and skin on a wrong bone are told', async () => {
  const { bytes } = await theMan(), seen = new Set();
  // two corners at one place that go with different joints
  assert.match(told(rehung(bytes, (p, m) => { if (m !== 'skin' || p[1] < 1.5 || p[1] > 1.6) return null; const k = p.join(); if (seen.has(k)) return 'head'; seen.add(k); return 'chest'; })).join('\n'), /torn: /);
  // clothes that all go with the trunk, over arms that move
  assert.match(told(rehung(bytes, (p, m) => (m === 'model' ? 'chest' : null))).join('\n'), /comes off: .* leaves /);
  // the forearm on the thigh's bone
  assert.match(told(rehung(bytes, (p) => (p[0] > .42 && p[1] < 1.02 ? 'hip.L' : null))).join('\n'), /stretched: /);
});

test('a file in which nothing can be bent is never passed', async () => {
  const { bytes } = await theMan(), spoilt = (change) => { const glb = readGlb(Buffer.from(bytes)); change(glb.json); return () => look(glb); };
  assert.throws(spoilt((j) => { for (const p of j.meshes.flatMap((m) => m.primitives)) delete p.attributes.JOINTS_0; }), /nothing was looked at/);
  assert.throws(spoilt((j) => { const s = j.skins[0].joints; j.nodes[s[5]].children = [s[0]]; }), /in a circle/);
  assert.throws(spoilt((j) => { j.skins[0].joints.length = 3; delete j.skins[0].inverseBindMatrices; }), /joints that it doesn't have/);
  assert.throws(spoilt((j) => { delete j.skins; }), /bones that aren't in it/);
  // what was left out was passed: a body without weights beside eyes that have some
  const whole = spoilt(() => {})(), half = spoilt((j) => { for (const p of j.meshes.flatMap((m) => m.primitives)) if (j.materials[p.material].name === 'skin') delete p.attributes.JOINTS_0; })();
  assert.match(half.problems[0].what, /^skin goes with no joint.*not looked at/);
  const none = readGlb(Buffer.from(bytes)), a = none.json.accessors[none.json.meshes[0].primitives.find((p) => none.json.materials[p.material].name === 'skin').attributes.WEIGHTS_0], v = none.json.bufferViews[a.bufferView]; none.bin = Buffer.from(none.bin); none.bin.fill(0, (v.byteOffset ?? 0), (v.byteOffset ?? 0) + v.byteLength);
  assert.match(look(none).problems.map((p) => p.what).join(), /goes with no joint/);
  // and a skin for every mesh, as some programs write it, is the same figure
  const split = spoilt((j) => { const at = j.nodes.findIndex((n) => n.mesh !== undefined), n = j.nodes[at], m = j.meshes[n.mesh], [first, ...rest] = m.primitives; m.primitives = [first]; j.skins.push({ ...j.skins[n.skin] }); j.meshes.push({ primitives: rest }); j.nodes.push({ name: 'rest', mesh: j.meshes.length - 1, skin: j.skins.length - 1 }); (j.scenes[0].nodes ??= []).push(j.nodes.length - 1); })();
  assert.deepEqual([split.facts, split.problems], [whole.facts, whole.problems]);
});

test('a pose that no person can take, a joint that isn\'t there and clothes without a body are told with what to do', async () => {
  const wrong = async (lines) => { const r = await makeModel(`from kit import *\ndef build():\n${lines.map((l) => `    ${l}`).join('\n')}\n`, { name: 'x', size: 256 }); assert.ok(r.wrong, 'it was made'); return JSON.stringify(r.wrong); };
  assert.match(await wrong(['human()', "act('Break', 2, lambda t: {'elbow': (-30, 0, 0)})"]), /elbow.*bends -30 degrees, and it goes from 0 to 142/);
  assert.match(await wrong(['human()', "act('Wag', 2, lambda t: {'tail': (10, 0, 0)})"]), /there is no joint .*tail/);
  assert.match(await wrong(["human(limits={'elbw': ((0, 142), (-80, 80), (0, 0))})"]), /there is no joint .*elbw.*elbow/);
  assert.match(await wrong(["human(limits={'elbow': (0, 142)})"]), /elbow.*three pairs/);
  assert.match(await wrong(['human()', "wear('sack', lambda P: np.ones(len(P)), material('cloth', '#888888'))"]), /covers all of the skin.*hem/);
  assert.match(await wrong(["wear('shirt', ['chest'], material('cloth', '#888888'))"]), /make one first/);
});

const g = game(({ write }) => { write('models/apart.py', "from kit import *\ndef build(): box('block', (.1, .1, .1), (0, 0, .05), material('plain', '#888888'))\n"); });
after(() => g.end());
test('orc bend draws a sheet, and says so when it can judge nothing', async () => {
  fs.mkdirSync(path.dirname(g.file('assets/man.glb')), { recursive: true }); fs.writeFileSync(g.file('assets/man.glb'), (await theMan()).bytes);
  const { code, json } = await g.orc('bend', 'man', '--json');
  assert.equal(code, 0, JSON.stringify(json));
  assert.ok(fs.statSync(g.file(json.sheet)).size > 20e3);
  await g.orc('make', 'apart', '--draft', '--json'); assert.ok(fs.existsSync(g.file('assets/apart.glb')));      // a draft of a bare block is refused as lazy, but the file is there
  const none = await g.orc('bend', 'apart', '--json');
  assert.equal(none.code, 2);
  assert.match(JSON.stringify(none.json), /no bones/);
});

test('the two sides of one cloth go with the same joints, and two legs of trousers do not', () => {
  // the skin of two legs side by side, and a sheet of cloth in front of each with its other side 4 mm behind it
  const S = [], ids = [], w = [], P = [], F = [];
  for (const [x, own] of [[-.05, 0], [.05, 1]]) for (let i = 0; i < 30; i++) for (let a = -4; a < 5; a++) { S.push(x + a * .01, i * .01, 0); const g = Math.max(0, Math.min(1, i / 29 + a * .05)); ids.push(own * 2, own * 2 + 1); w.push(g, 1 - g); }
  const sheet = (x, z, ahead) => { const at = P.length / 3; for (let i = 0; i < 10; i++) for (let a = 0; a < 5; a++) P.push(x + a * .01 + (ahead ? 0 : .003), i * .02 + .05, z); for (let i = 0; i < 9; i++) for (let a = 0; a < 4; a++) { const q = [0, 1, 6, 0, 6, 5].map((v) => at + i * 5 + a + v); F.push(...(ahead ? q : q.reverse())); } };
  for (const x of [-.07, .03]) { sheet(x, .02, true); sheet(x, .016, false); }
  const got = weights(Float32Array.from(P), Uint32Array.from(F), Array(4).fill({}), -1, { P: Float32Array.from(S), ids: Uint8Array.from(ids), w: Float32Array.from(w), cell: .012 });
  for (let i = 0; i < 50; i++) for (let k = 0; k < 4; k++) assert.ok(Math.abs(got[i * 4 + k] - got[(i + 50) * 4 + k]) < 1e-6, `corner ${i}, joint ${k}`);
  assert.ok(got[2] + got[3] < 1e-6 && got[100 * 4] + got[100 * 4 + 1] < 1e-6, 'one leg goes with the other');
});
