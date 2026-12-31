// The surfaces that repeat for models out of formulas, and that the starters' own models pass what every game's have to.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Model } from '../../starters/art/sculpt.mjs';
import { SURFACES, lay, pictures, sides } from '../../starters/art/surfaces.mjs';
import { finish } from '../lib/finish.mjs';
import { flatten, readGlb } from '../lib/glb.mjs';
import { glb } from './glb.mjs';

const root = path.join(import.meta.dirname, '../..'), judged = (bytes) => { const g = readGlb(bytes); return finish(g, flatten(g)); };
const box = (name, stuff) => { const points = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1, i >> 1 & 1, i >> 2].map((x) => x - 0.5)); return { name, stuff, points, triangles: [[0, 2, 3], [0, 3, 1], [4, 5, 7], [4, 7, 6], [0, 1, 5], [0, 5, 4], [2, 6, 7], [2, 7, 3], [0, 4, 6], [0, 6, 2], [1, 3, 7], [1, 7, 5]] }; };

test('no model of a starter is lazy: they are the first that a new game copies', () => {
  let many = 0;
  for (const starter of fs.readdirSync(path.join(root, 'starters'))) {
    const folder = path.join(root, 'starters', starter, 'assets');
    for (const f of fs.existsSync(folder) ? fs.readdirSync(folder).filter((n) => n.endsWith('.glb')) : []) { many += 1; assert.deepEqual(judged(fs.readFileSync(path.join(folder, f))).problems, [], `${starter}/${f}`); }
  }
  assert.ok(many > 40, `${many} models`);
});

test('every surface goes on over its edges, and its colour, roughness and relief are numbers a file can hold', () => {
  for (const [name, s] of Object.entries(SURFACES)) {
    for (let k = 0; k < 40; k++) {
      const t = (k + 0.5) / 40, e = 1e-6, near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.03, `${name}: ${what} jumps at ${t}, ${a} and ${b}`);
      for (const [a, b] of [[s.look(e, t), s.look(1 - e, t)], [s.look(t, e), s.look(t, 1 - e)]]) { a.c.forEach((v, i) => near(v, b.c[i], 'its colour')); near(a.r, b.r, 'its roughness'); assert.ok(Math.abs(a.h - b.h) < 0.002, `${name}: its relief jumps at ${t}`); }
      const at = s.look(t, (t * 7.3) % 1);
      assert.ok([...at.c, at.r, at.m, at.h, at.o].every(Number.isFinite), name);
    }
  }
  const p = pictures(SURFACES.grit);
  assert.equal(pictures(SURFACES.grit), p, 'the same surface is worked out once');
  for (const b of Object.values(p)) assert.equal(b.readUInt16BE(0), 0xffd8);
});

test('a surface laid on one material: that one passes, its shape stays, and the other is not touched', () => {
  const bare = glb([box('body', 'body'), { ...box('foot', 'foot'), at: [3, 0, 0] }]), dressed = lay(bare, { body: SURFACES.brass, foot: SURFACES.brass }), one = lay(bare, { body: SURFACES.brass });
  assert.deepEqual(judged(bare).problems.map((p) => p.where).slice(0, 1), ['surface']);
  assert.ok(!judged(dressed).problems.some((p) => ['surface', 'relief'].includes(p.where)), JSON.stringify(judged(dressed).problems));
  const g = readGlb(one), was = flatten(readGlb(bare)), now = flatten(g);
  assert.deepEqual(now.box, was.box);
  assert.equal(now.triangles.length, was.triangles.length);
  assert.deepEqual(now.triangles.map((t) => t.map((i) => now.points[i])), was.triangles.map((t) => t.map((i) => was.points[i])));
  assert.ok(g.json.materials[0].normalTexture && !g.json.materials[1].normalTexture);
  assert.equal(readGlb(dressed).json.images.length, 3, 'two that share a surface share its pictures');
  assert.throws(() => lay(bare, { head: SURFACES.brass }), /no material is called head: there are body, foot/);
});

test('what it can\'t carry over it refuses, and says what', () => {
  const bare = glb([box('body', 'body')]), other = (change) => { const long = bare.readUInt32LE(12), doc = JSON.parse(bare.subarray(20, 20 + long)); change(doc); const text = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')]), head = Buffer.from(bare.subarray(0, 20)); head.writeUInt32LE(20 + json.length + bare.length - 20 - long, 8); head.writeUInt32LE(json.length, 12); return Buffer.concat([head, json, bare.subarray(20 + long)]); };
  for (const [change, says] of [
    [(d) => { d.skins = [{ joints: [0], inverseBindMatrices: 0 }]; }, /bones, clips or shapes/], [(d) => { d.animations = [{}]; }, /bones, clips/], [(d) => { d.meshes[0].primitives[0].targets = [{ POSITION: 0 }]; }, /shapes/],
    [(d) => { d.meshes[0].primitives[0].mode = 5; }, /no strips/], [(d) => { delete d.meshes[0].primitives[0].indices; }, /with indices/], [(d) => { d.accessors[0].sparse = {}; }, /not sparse/],
    [(d) => { d.images = [{ uri: 'a.png' }]; }, /inside the file/], [(d) => { d.extensionsRequired = ['EXT_meshopt_compression']; }, /EXT_meshopt/], [(d) => { delete d.materials; }, /none in this file/],
  ]) assert.throws(() => lay(other(change), { body: SURFACES.grit }), says);
  assert.throws(() => lay(other((d) => { d.materials[0].emissiveTexture = { index: 0 }; }), { body: SURFACES.grit }), /has pictures already/);
  assert.throws(() => lay(lay(bare, { body: SURFACES.grit }), { body: SURFACES.grit }), /has pictures already/);
  const { json } = readGlb(lay(other((d) => { d.samplers = [{ wrapS: 33071, wrapT: 33071 }]; delete d.materials[0].pbrMetallicRoughness; }), { body: SURFACES.grit }));
  assert.equal(json.samplers[json.textures[0].sampler].wrapS, 10497, 'it repeats, though the file\'s own sampler doesn\'t');
});

test('a triangle lit another way on purpose stays so; one whose corners came out wrong is mended', () => {
  const m = new Model('leaf'), s = m.stuff('leaves'), up = [0, 1, 0], way = [0, -1, 0];
  s.tri([0, 0, 0], [0, 0, 1], [1, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1], way);
  const i = s.corner([2, 0, 0], way, [1, 1, 1]); s.corner([2, 0, 1], way, [1, 1, 1]); s.corner([3, 0, 0], [0, 0, 0], [1, 1, 1]); s.s.idx.push(i, i + 1, i + 2);
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-laid-'));
  fs.mkdirSync(path.join(at, 'assets'));
  try { m.save(at); const f = flatten(readGlb(fs.readFileSync(path.join(at, 'assets/leaf.glb')))); assert.deepEqual(f.normals, [way, way, way, up, up, up]); } finally { fs.rmSync(at, { recursive: true }); }
});

test('it lies on each side in metres, is not drawn out over an edge, and stands upright', () => {
  const pos = [0, 0, 0, 0, 0, 2, 0, 1, 0, 3, 0, 0], g = sides(pos, [0, 1, 2, 0, 2, 3], 0.5);      // a side to -x and one to -z
  assert.equal(g.from.length, 6, 'corners on an edge are there twice');
  const uv = (i) => [g.uv[i * 2], g.uv[i * 2 + 1]], long = (a, b) => Math.hypot(uv(a)[0] - uv(b)[0], uv(a)[1] - uv(b)[1]);
  const [a, b, c] = g.idx;
  assert.ok(Math.abs(long(a, b) - 4) < 1e-6 && Math.abs(long(a, c) - 2) < 1e-6, 'two metres are four squares');
  assert.ok(uv(c)[1] < uv(a)[1], 'what is higher on the wall is higher in the picture');
});
