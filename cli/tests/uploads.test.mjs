// What waits for the card while a game loads: the corners of large models have to leave the game's memory on the way, as decoded pictures do.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';
import { build, built } from '../lib/project.mjs';
import { Game, WAITING } from '../web/game.js';

const at = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'orc-uploads-')), 'space');
after(() => throwAway(path.dirname(at)));
const made = spawnSync(process.execPath, [path.join(import.meta.dirname, '../orc.mjs'), 'new', at, '--from', 'space'], { encoding: 'utf8' });
assert.equal(made.status, 0, made.stdout + made.stderr);
await build(at);
const module = new WebAssembly.Module(fs.readFileSync(built(at)));

/** A model with so many corners and no picture: a strip that goes to and fro. */
function heavy(corners) {
  const points = new Float32Array(corners * 3), up = new Float32Array(corners * 3), order = new Uint32Array((corners - 2) * 3);
  for (let i = 0; i < corners; i++) { points[i * 3] = (i >> 1) % 1000 / 1000; points[i * 3 + 1] = i & 1; points[i * 3 + 2] = Math.floor(i / 2000) / 1000; up[i * 3 + 2] = 1; }
  for (let i = 0; i < corners - 2; i++) order.set(i & 1 ? [i + 1, i, i + 2] : [i, i + 1, i + 2], i * 3);
  const parts = [points, up, order].map((a) => Buffer.from(a.buffer)), sizes = parts.map((b) => b.length), whole = Buffer.concat(parts);
  const json = JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], materials: [{}], buffers: [{ byteLength: whole.length }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    bufferViews: sizes.map((byteLength, i) => ({ buffer: 0, byteOffset: sizes.slice(0, i).reduce((a, b) => a + b, 0), byteLength })),
    accessors: [{ bufferView: 0, componentType: 5126, count: corners, type: 'VEC3', min: [0, 0, 0], max: [1, 1, Math.floor((corners - 1) / 2000) / 1000] }, { bufferView: 1, componentType: 5126, count: corners, type: 'VEC3' }, { bufferView: 2, componentType: 5125, count: order.length, type: 'SCALAR' }],
  });
  const text = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4)), u32 = (...n) => Buffer.from(Uint32Array.from(n).buffer);
  return Buffer.concat([u32(0x46546c67, 2, 28 + text.length + whole.length, text.length, 0x4e4f534a), text, u32(whole.length, 0x004e4942), whole]);
}
/** Loads the starter with this in place of each of its models. `how` changes the game before. */
async function loads(model, how = () => {}) {
  const g = new Game(module, { level: 1 }), chunks = [], sum = crypto.createHash('sha256');
  const takes = (stream) => { chunks.push(stream.length); sum.update(stream); };
  g.flush = takes;
  how(g);
  let models = 0;
  await g.settle((name) => { if (name.endsWith('.glb')) { models += 1; return model; } return fs.readFileSync(path.join(at, 'assets', name)); });
  const problem = g.problem(), memory = g.memory(), left = g.i.call('orc_commands', g.h, 16, 0) >>> 0;
  if (!g.drops) takes(g.draw(640, 360));
  g.free();
  return { chunks, models, problem, memory, left, sum: sum.digest('hex') };
}

test('the corners of models go to the card while the game still loads, and it gets the same commands', async () => {
  const model = heavy(150000), one = await loads(model), late = await loads(model, (g) => { g.hand = () => {}; });
  assert.equal(one.problem, '');
  assert.ok(one.models > 5 && one.chunks.length > 3, `${one.models} models in ${one.chunks.length} pieces`);
  assert.equal(late.chunks.length, 1);
  assert.ok(late.chunks[0] > 4 * WAITING, 'enough of it to tell the difference');
  // one file is read whole, so a piece may be larger by what that one makes
  for (const n of one.chunks) assert.ok(n < WAITING * 2, `${n} bytes at once`);
  assert.ok(one.left < WAITING);
  assert.equal(one.sum, late.sum);
  assert.ok(one.memory < late.memory, `${one.memory} and ${late.memory}`);
});

test('orc play has no card and keeps nothing for it', async () => {
  const r = await loads(heavy(150000), (g) => { g.flush = null; g.drops = true; });
  assert.equal(r.problem, '');
  assert.ok(r.left < WAITING, `${r.left} bytes stayed`);
});

test('more corners than a game has memory for: they all load', { skip: os.totalmem() < 7e9 && 'it takes 4 GB' }, async () => {
  const model = heavy(1600000);
  await assert.rejects(loads(model, (g) => { g.hand = () => {}; }), /the game stopped inside/);
  const r = await loads(model);
  assert.equal(r.problem, '');
  assert.ok(r.chunks.reduce((a, b) => a + b, 0) > 2 ** 30);
});
