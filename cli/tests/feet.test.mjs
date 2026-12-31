// Feet that stay where they came down (docs/examples/standing-feet.blood), up and down steps, on a ramp and turning round: how far they slide, how
// deep they go and how much they jump, in numbers and without a browser. The figure is made here, and its walk is even by how it is made.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';
import { outdated } from '../lib/bones.mjs';
import { build } from '../lib/project.mjs';
import { Game } from '../web/game.js';

const REPO = path.join(import.meta.dirname, '../..'), at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-feet-')), game = path.join(at, 'game'), STEPS = 1500;
const node = (cwd, ...args) => { const r = spawnSync(process.execPath, args, { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); };
const code = path.join(game, 'game/game.blood'), bones = path.join(game, 'game/walker_bones.blood');
let module;
before(async () => {
  node(at, path.join(REPO, 'cli/orc.mjs'), 'new', 'game', '--from', 'space');
  for (const d of ['game', 'plays', 'assets']) for (const f of fs.readdirSync(path.join(game, d))) if (!['web.blood', 'package.blood'].includes(f)) fs.rmSync(path.join(game, d, f), { recursive: true });
  node(at, path.join(REPO, 'figure/files/make.mjs'), path.join(game, 'assets/walker.glb'), '--walks');
  fs.copyFileSync(path.join(REPO, 'docs/examples/standing-feet.blood'), code);
  node(game, path.join(REPO, 'cli/orc.mjs'), 'bones', 'assets/walker.glb');
  const built = await build(game);
  assert.deepEqual(built.problems, []);
  module = built.module;
});
after(() => throwAway(at));

/** What lies under a place of the example: its steps, the landing, the ramp. */
const ground = (x) => (x >= -0.6 && x <= 1.4 ? 0.68 : x > 1.4 && x < 4 ? 0.68 * (4 - x) / 2.6 : x >= -1.68 && x < -0.6 ? 0.17 * (Math.floor((x + 1.68) / 0.36) + 1) : 0);
function walk(held, module, each = () => {}, seed = 1, steps = STEPS) {
  const g = new Game(module, { seed, level: 0 }), rows = [];
  for (let k = 0; k < steps; k++) { each(g, k); g.step({ held: held || k ? 0 : 1, look: [0, 0], point: [0, 0], wheel: 0 }); rows.push(Object.fromEntries(g.numbersText().trim().split('\n').map((l) => l.split(' ')).map(([a, b]) => [a, Number(b)]))); }
  assert.equal(g.problem(), '');
  let slides = 0, deep = 0, hips = 0, falls = 0, feet = 0;
  for (let k = 2; k < rows.length; k++) {
    const [p, a, b] = [rows[k - 2], rows[k - 1], rows[k]], far = (f, ...c) => Math.hypot(...c.map((x) => b[f + x] - a[f + x]));
    slides += Math.min(far('left', '.x', '.z'), far('right', '.x', '.z'));
    falls = Math.max(falls, Math.abs(b.hips - a.hips));
    hips = Math.max(hips, Math.abs(b.hips - 2 * a.hips + p.hips));
    for (const f of ['left', 'right']) { if (ground(b[f + '.x']) - b[f + '.y'] > 0.02) deep++; feet = Math.max(feet, Math.hypot(...['.x', '.y', '.z'].map((c) => b[f + c] - 2 * a[f + c] + p[f + c]))); }
  }
  return { rows, slides, deep, hips, falls, feet, way: rows.slice(1).reduce((s, r, k) => s + Math.abs(r.x - rows[k].x), 0) };
}

test('up steps, down a ramp, round and back: no foot slides, none goes through a step, and nothing jumps', () => {
  const free = walk(false, module), held = walk(true, module);
  assert.ok(held.way > 15 && held.way === free.way, `it walked ${held.way} metres`);
  assert.ok(free.deep > 100 && held.deep < 8, `steps with a sole two centimetres in the ground: ${free.deep} without, ${held.deep} with`);
  assert.ok(held.slides < 0.45, `the foot that stands moves ${held.slides} metres on a way of ${held.way}; without ${free.slides}`);
  assert.ok(held.hips < 0.03 && held.feet < 0.1, `the most that a speed changes in one step: hips ${held.hips}, feet ${held.feet}`);
  assert.ok(held.falls < 0.026, `the hips go up or down ${held.falls} metres in one step; without ${free.falls}`);
});

test('it sets off, stops and turns anywhere on the stairs and the ramp, slow and fast, also when it goes on at once: the hips never drop and no foot jumps', async () => {
  const text = fs.readFileSync(code, 'utf8');
  let anywhere = text;
  for (const [a, b] of [['STOPS[g.goal]', 'stop(g.seed, g.goal)'], ['% STOPS.len()', '% 1000'], ['view: u64, soles', 'view: u64, seed: u64, soles'], ['view: 0, soles', 'view: 0, seed, soles'], ['start(_seed', 'start(seed'], ['GOES * TALL', 'GOES * TALL * (0.5 + 0.12 * (seed % 6).to_f32())'],
    ['g.rest = 90', 'g.rest = if g.seed < 100 { 90 } else { 4 + ((g.seed * 31 + g.goal * 57) % 80).to_u32() }'],
    ['fn steps_and_ramp', 'fn stop(seed: u64, k: u64) -> kit.Vec3 { let h = ((seed * 15485863 + k * 32452843 + 7) % 10007 * 48271) % 1009 ; let v = ((seed * 86028121 + k * 49979687 + 3) % 10009 * 16807) % 1013 ; kit.vec3(h.to_f32() / 1009.0 * 5.6 - 2.4, 0.0, v.to_f32() / 1013.0 * 1.2 - 0.6) }\nfn steps_and_ramp']]) { assert.ok(anywhere.includes(a), a); anywhere = anywhere.replaceAll(a, b); }
  fs.writeFileSync(code, anywhere);
  const built = await build(game);
  fs.writeFileSync(code, text);
  assert.deepEqual(built.problems, []);
  // the first six once had a foot or the hips jump; from 100 on it rests only for a moment
  for (const seed of [2, 5, 22, 23, 25, 40, 101, 102, 103, 104, 105, 106]) {
    const m = walk(true, built.module, () => {}, seed, 2500);
    assert.ok(m.falls < 0.04 && m.feet < 0.14, `course ${seed}, the most in one step: the hips move ${m.falls}, the speed of a foot changes ${m.feet}`);
  }
});

test('the rules have the same feet whatever is drawn', () => {
  const bare = walk(true, module).rows, glb = fs.readFileSync(path.join(game, 'assets/walker.glb'));
  const drawn = walk(true, module, (g, k) => { if (k === 50) for (const { i, path: name } of g.wants()) g.give(i, name === 'walker.glb' ? new Uint8Array(glb) : null); if (k % 5 === 0) for (const between of [0.3, 1]) g.draw(320, 180, between); }).rows;
  assert.deepEqual(drawn, bare);
});

test('bones from before there were feet: still good for a game that asks for none, and orc check tells one that does', async () => {
  const text = fs.readFileSync(bones, 'utf8'), old = text.replace('form 2', 'form 1').replace(/= "(.*)"/, (_, b) => { const raw = Buffer.from(b, 'base64'); assert.equal(raw[0], 2); raw[0] = 1; return `= "${raw.toString('base64')}"`; });
  assert.deepEqual(outdated(game).problems, []);
  fs.writeFileSync(bones, old);
  assert.match(outdated(game).problems[0].what, /before figures had feet/);
  const play = fs.readFileSync(code, 'utf8').replace(/if g\.feet \{ g\.man\.ground\(g\.level\) \}/, '').replace(/if going && g\.feet \{ g\.man\.stride\(.*?\) \} else (\{.*\})\n/, '$1\n').replace(/if !going && g\.feet \{ g\.man\.stands\(\) \}/, '');
  assert.doesNotMatch(play.replace(/\/\/.*$/gm, ''), /\.(stride|stands|ground)\(/);
  fs.writeFileSync(code, play);
  assert.deepEqual(outdated(game).problems, []);
  const built = await build(game);
  assert.deepEqual(built.problems, []);
  assert.deepEqual(walk(true, built.module).rows, walk(false, module).rows);
});
