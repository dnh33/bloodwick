// A game for many (docs/examples/grey-four.blood): four machines go by one list of presses, each looks from a seat of its own, and all have the same game.
// Somebody leaves, the game plays on that seat, and whoever comes back has it again.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';
import { Game } from '../web/game.js';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-seats-')), to = path.join(at, 'four');
const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8' });
let module;
const machine = (seat, many = 4, seed = 7n) => { const g = new Game(module, { seed: 1n, level: 0 }); g.many(seed, many, seat); return g; };
/** What the player on this machine's seat would press. */
const wants = (g) => { const a = g.auto(); return [a.held, Math.fround(a.look[0]), Math.fround(a.look[1])]; };
const mark = (g) => { const kept = g.keep(), m = g.mark(kept); g.drop(kept); return m; };
before(() => {
  const from = path.join(at, 'from');
  assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
  for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
  fs.copyFileSync(path.join(REPO, 'docs/examples/grey-four.blood'), path.join(to, 'game/game.blood'));
  // alone, with three that go by themselves
  fs.writeFileSync(path.join(to, 'plays/alone.play'), 'seed 1\nwait 20s\nexpect there0 = true\nexpect there3 = false\nexpect taken0 > 0\n');
  const r = orc(to, 'play', 'alone');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  module = new WebAssembly.Module(fs.readFileSync(path.join(to, '.orc/game.wasm')));
});
after(() => throwAway(at));

test('four machines have one game, also while somebody is gone', () => {
  const all = [0, 1, 2, 3].map((k) => machine(k));
  for (let step = 0; step < 3600; step++) {
    // the third is away from 20 s to 35 s, and his machine only watches
    const list = all.map((g, k) => (k === 2 && step >= 1200 && step < 2100 ? null : wants(g)));
    for (const g of all) g.stepAll(list);
    if (step % 60 === 0) { const marks = all.map(mark); assert.ok(marks.every((m) => m === marks[0]), `step ${step}: ${marks}`); }
    if (step === 1200 || step === 2100) assert.equal(all[0].numbers().there2, step === 2100);
  }
  const told = all.map((g) => g.numbers());
  told.forEach((n, k) => { assert.equal(n.seat, k); assert.deepEqual({ ...n, seat: 0 }, told[0]); });
  for (let k = 0; k < 4; k++) assert.ok(told[0][`given${k}`] > 0, `nobody was hit by ${k}`);
  assert.equal(all[0].problem(), '');
});
test('a blow is heard by the one who strikes as his own, and by the others from where he stands', () => {
  const all = [0, 1, 2, 3].map((k) => machine(k)), blow = [all[0].held(['strike']), 0, 0], still = [0, 0, 0];
  for (const g of all) g.stepAll([still, blow, still, still]);
  const [mine, theirs] = [all[1], all[0]].map((g) => g.heard.split('\n').filter((l) => l.startsWith('play pass')));
  assert.equal(mine.length, 1);
  assert.equal(mine[0].split(' ').length, 4);
  assert.deepEqual(theirs[0].split(' ').slice(4, 7).map(Number), [4, 0, -4]);
  assert.equal(all[3].heard, all[0].heard);
});
test('one press that is not the same on one machine is found', () => {
  const [a, b] = [machine(0), machine(1)], go = [a.held(['ahead']), 0, 0], still = [0, 0, 0];
  for (let k = 0; k < 30; k++) { a.stepAll([go, still, still, still]); b.stepAll([k === 9 ? still : go, still, still, still]); }
  assert.notEqual(mark(a), mark(b));
});
test('what was put by is the whole game, with who held what', () => {
  const g = machine(3), other = machine(0);
  const plays = (h, from, n) => { for (let k = from; k < from + n; k++) h.stepAll([0, 1, 2, 3].map((s) => (s === 1 && k % 90 > 50 ? null : [(k >> 3) + s & 1 ? h.held(['ahead', 'strike']) : h.held(['ahead']), Math.fround(0.01 * s), 0]))); };
  plays(g, 0, 200); const kept = g.keep(); plays(g, 200, 100); const there = mark(g); plays(g, 300, 40);
  g.back(kept); plays(g, 200, 100); g.drop(kept);
  plays(other, 0, 300);
  assert.equal(mark(g), there);
  assert.equal(mark(other), there);
  assert.equal(g.numbers().seat, 3);
});
test('a seat that the game hasn\'t is refused, and after it one can play alone again', () => {
  const g = machine(0);
  for (const [many, seat] of [[5, 0], [0, 0], [4, 4], [4, -1], [2.5, 0]]) assert.throws(() => g.many(1n, many, seat), /was asked for/);
  g.two(1n, 2);
  g.step();
  assert.equal(g.numbers().there0, true);
});
