// What makes a model lazy (finish.mjs), and what it takes to be let through: made-up models, the starters' real ones, and the command.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { finish, withReason, wrongReason } from '../lib/finish.mjs';
import { flatten, GENERATOR, readGlb } from '../lib/glb.mjs';
import { coarse } from '../lib/pixels.mjs';
import { jpeg } from '../../starters/art/jpeg.mjs';
import { block, glb } from './glb.mjs';
import { colours } from './png.mjs';
import { game } from './kit.mjs';

const PROGRESSIVE = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wgARCAAQABgDAREAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAABQYH/8QAGQEAAwADAAAAAAAAAAAAAAAAAwQGAQUH/9oADAMBAAIQAxAAAAHMHQsJVC2Ts6PjzCVRHVNz/8QAFBABAAAAAAAAAAAAAAAAAAAAIP/aAAgBAQABBQJf/8QAGBEBAAMBAAAAAAAAAAAAAAAA8BARIpH/2gAIAQMBAT8BgcrMDlZ//8QAFBEBAAAAAAAAAAAAAAAAAAAAIP/aAAgBAgEBPwFf/8QAFBABAAAAAAAAAAAAAAAAAAAAIP/aAAgBAQAGPwJf/8QAFBABAAAAAAAAAAAAAAAAAAAAIP/aAAgBAQABPyFf/9oADAMBAAIAAwAAABD2oX//xAAbEQABBQEBAAAAAAAAAAAAAAAREDFRYfDxAP/aAAgBAwEBPxBG3IoBS25FAeP/xAAWEQEBAQAAAAAAAAAAAAAAAADwEOH/2gAIAQIBAT8Qg2Df/8QAGhAAAQUBAAAAAAAAAAAAAAAA8BARIUGRof/aAAgBAQABPxBAzlNCBnKaP//Z';
const WHY = 'A sheet of new glass-hard enamel, a hand wide, that hangs four metres above the player';
const judge = (parts, change) => { const file = readGlb(Buffer.isBuffer(parts) ? parts : glb(parts, change)); return finish(file, flatten(file)); }, faults = (r) => r.problems.map((p) => p.where);
const lo = [-0.5, 0, -0.5], hi = [0.5, 1, 0.5], cube = (more) => block(lo, hi, more);

/** Pictures of 128 by 128: worn paint with rounded edges, one flat colour, and the noise of a broken television. */
const S = 128, at = (f) => colours(S, S, f), patch = (x, y) => (Math.sin(x / 9) + Math.sin(y / 13 + x / 31) > 0.4 ? 1 : 0), edge = (x) => Math.max(0, 1 - Math.min(x, S - 1 - x) / 6) * (x < S / 2 ? -1 : 1);
const dice = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const worn = { color: at((x, y) => (patch(x, y) ? [120, 80, 50] : [70 + x / 4, 60, 40 + y / 5])), rough: at((x, y) => [255, patch(x, y) ? 90 : 170, 0]), relief: at((x, y) => [128 + 90 * edge(x), 128 + 90 * edge(y), 230]) };
const flat = { color: at(() => [120, 80, 50]), rough: at(() => [255, 150, 0]), relief: at(() => [128, 128, 255]) };
const noise = (() => { const d = dice(7); return { color: at(() => [d() * 80 + 80, d() * 80 + 60, d() * 80 + 40]), rough: flat.rough, relief: flat.relief }; })();

test('a plain box fails for its bare surface and its sharp edges, and it is said what to do', () => {
  const r = judge([cube()]);
  assert.deepEqual(faults(r), ['surface', 'edges']);
  assert.match(r.problems[0].what, /100% of it has no picture on it/);
  assert.ok(r.problems.every((p) => p.fix.length > 40));
});

test('worn paint with relief on its edges is finished, though the box below has only twelve triangles', () => {
  const r = judge([cube({ skin: worn })]);
  assert.deepEqual([faults(r), r.hints, r.unchecked], [[], [], []], JSON.stringify(r));
});

test('pictures that show nothing are none: one colour, no relief, and noise that is one colour from two steps away', () => {
  for (const skin of [flat, noise]) assert.deepEqual(faults(judge([cube({ skin })])), ['surface', 'relief', 'edges']);
  assert.match(judge([cube({ skin: flat })]).problems[0].what, /same colour on 100% of it/);
  assert.match(judge([cube({ skin: { color: worn.color, rough: worn.rough } })]).problems[0].what, /there is no picture for that/);
});

test('a small part may be bare, a large one not', () => {
  const small = cube({ skin: worn }), knob = block([-0.1, 1, -0.1], [0.1, 1.2, 0.1]), slab = block([-1, -0.2, -1], [1, 0, 1]);
  assert.deepEqual(faults(judge([small, knob])), []);
  assert.ok(faults(judge([small, slab])).includes('surface'));
});

test('glass, leaves and what glows need no surface, stone that the engine lays pictures on has one, and paper has no relief', () => {
  const glow = (j) => { j.materials[0].emissiveFactor = [1, 0.5, 0.1]; };
  for (const [parts, change] of [[[cube({ stuff: 'glass_green' })]], [[cube({ stuff: 'leaf_fern' })]], [[cube()], glow], [[cube()], (j) => { j.materials[0].alphaMode = 'BLEND'; }]]) assert.deepEqual(faults(judge(parts, change)), []);
  assert.deepEqual(faults(judge([cube({ stuff: 'limestone_steps' })])), ['edges']);
  assert.deepEqual(faults(judge([block([-0.5, 0, -0.005], [0.5, 1, 0.005], { skin: { color: worn.color } })])).filter((w) => w === 'relief'), []);
  assert.deepEqual(faults(judge([cube()], (j) => { j.materials[0].emissiveFactor = [0.05, 0, 0]; })), ['surface', 'edges'], 'a glimmer is no light');
});

test('a reason in the file lets it through and is shown each time; a hollow one doesn\'t, and a draft stays a draft', () => {
  const said = judge(withReason(glb([cube()]), WHY));
  assert.deepEqual([faults(said), said.hints.length], [[], 1]);
  assert.ok(said.hints[0].what.includes(WHY) && /no picture/.test(said.hints[0].what));
  for (const poor of ['plain', 'it is ok', 'so so so so so so so so', 'x'.repeat(400)]) { assert.ok(wrongReason(poor), poor); assert.deepEqual(faults(judge(withReason(glb([cube()]), poor))), ['its reason', 'surface', 'edges'], poor); }
  assert.equal(wrongReason('Eine Fensterbank aus glattem neuem Stahl, weit oben'), null);
  assert.deepEqual(faults(judge([cube({ skin: worn })], (j) => { j.asset.extras = { draft: true, plain: WHY }; })), ['unfinished']);
  const back = readGlb(withReason(withReason(glb([cube()]), WHY), ''));
  assert.deepEqual([back.json.asset.extras, flatten(back).triangles.length], [{}, 12]);
});

test('a name frees a material only by a whole word, a draft of glass is still a draft, and a file prints nothing but text', () => {
  for (const stuff of ['darkGlass', 'pond_water', 'leaf_fern', 'Ice.001']) assert.deepEqual(faults(judge([cube({ stuff })])), [], stuff);
  for (const stuff of ['oil_drum', 'water_tank_steel', 'iceland_wall', 'waterproof', 'oiled wood', 'pageant']) assert.ok(faults(judge([cube({ stuff })])).includes('surface'), stuff);
  assert.deepEqual(faults(judge([cube({ stuff: 'glass' })], (j) => { j.asset.extras = { draft: true, plain: 'ok' }; })), ['unfinished', 'its reason']);
  const said = judge(withReason(glb([cube({ stuff: 'a\u001b[2Jb' })]), `\u001b[2J${WHY}`));
  assert.ok(said.hints.length && !/\p{Cc}/u.test(JSON.stringify(said.hints) + said.hints[0].what));
  assert.doesNotThrow(() => judge([cube()], (j) => { j.materials[0].emissiveFactor = 3; }));
});

test('relief that stands in many small triangles is told and is no fault, a smooth ball of as many has none', () => {
  const ball = (rough) => {
    const n = 90, points = [], triangles = [], at = (i, j) => i * (n + 1) + j;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const a = i / n * Math.PI, b = j / n * 2 * Math.PI, r = 1 + rough * Math.sin(i * 2.1) * Math.sin((j % n) * 2.3); points.push([r * Math.sin(a) * Math.cos(b), r * Math.cos(a), r * Math.sin(a) * Math.sin(b)]); }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) triangles.push([at(i, j), at(i, j + 1), at(i + 1, j)], [at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]);
    return { name: 'ball', points, triangles, skin: { color: worn.color } };
  };
  const of = (rough) => judge([ball(rough)]);
  assert.ok(faults(of(0)).includes('relief')); const r = of(0.03);
  assert.ok(!faults(r).includes('relief') && r.hints.some((h) => /triangles hold it/.test(h.what)), JSON.stringify(r));
});

test('parts that were never sculpted are told of by orc make itself', () => {
  const made = (sculpted) => faults(judge([cube({ skin: worn })], (j) => { j.asset = { ...j.asset, generator: GENERATOR, extras: { sculpted } }; }));
  assert.deepEqual([made(0.1), made(0.9), made(undefined)], [['sculpting'], [], []]);
});

test('pictures are read as they are: PNG, JPEG in one go and in passes, and what can\'t be read is said and not held against it', () => {
  const rgb = new Uint8Array(24 * 16 * 3), png = colours(24, 16, (x, y) => { const c = [x * 9, y * 14, 90]; rgb.set(c, (y * 24 + x) * 3); return c; }), a = coarse(png), b = coarse(jpeg(rgb, 24, 16, 95));
  assert.deepEqual([a.cols, a.rows, b.cols, b.rows], [3, 2, 3, 2]);
  a.mean.forEach((v, i) => assert.ok(Math.abs(v - b.mean[i]) < 2, `${v} and ${b.mean[i]}`));
  a.spread.forEach((v, i) => assert.ok(Math.abs(v - b.spread[i]) < 2, `${v} and ${b.spread[i]}`));
  const p = coarse(Buffer.from(PROGRESSIVE, 'base64')), near = (i, c) => c.forEach((v, k) => assert.ok(Math.abs(p.mean[i * 3 + k] - v) < 4, `${i}: ${p.mean.slice(i * 3, i * 3 + 3)} and ${c}`));
  near(0, [20, 30, 60]); near(1, [120, 30, 60]); near(3, [20, 180, 60]); near(2, [160, 50, 90]);
  assert.ok(p.spread[0] < 1 && p.spread[2] > 5, `${p.spread}`);
  const torn = Buffer.from(worn.color.subarray(0, 60)), r = judge([cube({ skin: { color: torn, relief: torn } })]);
  assert.deepEqual([faults(r), r.unchecked.length], [[], 1], JSON.stringify(r));
});

test('the starters\' baked models are finished, and the same with a colour alone aren\'t', () => {
  const read = (f) => fs.readFileSync(path.join(import.meta.dirname, '../../starters', f)), of = (f) => faults(judge(read(f)));
  const bare = (f) => { const file = readGlb(read(f)); for (const m of file.json.materials) for (const o of [m, m.pbrMetallicRoughness ?? {}]) for (const k of Object.keys(o)) if (k.endsWith('Texture')) delete o[k]; return faults(finish(file, flatten(file))); };
  for (const f of ['arena/assets/head.glb', 'arena/assets/coat.glb', 'arena/assets/tail2.glb', 'arena/assets/plinth.glb', 'arena/assets/beam.glb', 'space/assets/shale.glb', 'space/assets/basalt.glb', 'space/assets/signal.glb']) assert.deepEqual(of(f), [], f);
  for (const f of ['arena/assets/dhow.glb', 'arena/assets/emitter.glb', 'space/assets/cinder.glb']) assert.deepEqual([of(f), bare(f)], [[], ['surface']], f);
});

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-finish-'));
after(() => fs.rmSync(folder, { recursive: true, force: true }));
const orc = (...args) => { const r = spawnSync(process.execPath, [path.join(import.meta.dirname, '../orc.mjs'), 'model', ...args, '--json'], { cwd: folder, encoding: 'utf8' }); return { code: r.status, json: JSON.parse(r.stdout) }; };

test('the command: a lazy model fails, --plain writes the reason into its file, and the engine still takes it', () => {
  fs.writeFileSync(path.join(folder, 'box.glb'), glb([cube()]));
  const lazy = orc('--measure', 'box.glb'), hollow = orc('box.glb', '--plain', 'no');
  assert.deepEqual([lazy.code, lazy.json.problems.map((p) => p.where), lazy.json.models[0].finish.bare], [1, ['box.glb, surface', 'box.glb, edges'], 1]);
  assert.equal(hollow.code, 2);
  assert.ok(!('extras' in readGlb(fs.readFileSync(path.join(folder, 'box.glb'))).json.asset), 'a refused reason isn\'t written');
  const said = orc('box.glb', '--plain', WHY, '--out', 'box.png');
  assert.equal(said.code, 0, JSON.stringify(said.json.problems));
  assert.ok(said.json.hints.some((h) => h.where === 'plain' && h.what.includes(WHY)) && fs.existsSync(path.join(folder, 'box.png')));
  assert.equal(orc('--measure', 'box.glb').code, 0, 'it stays in the file');
  assert.equal(orc('--measure', 'box.glb', '--plain', WHY).code, 2);
  assert.equal(orc('box.glb', '--plain', '', '--out', 'box.png').code, 1, 'without its reason it is a lazy one again');
  assert.deepEqual(fs.readdirSync(folder).sort(), ['box.glb', 'box.png']);
});

test('a model out of a script gets its reason there, or the next orc make would write over it', async () => {
  const bytes = glb([cube()], (j) => { j.asset.generator = GENERATOR; }), g = game(({ write }) => { write('models/box.py', 'from kit import *\n'); write('assets/box.glb', bytes); });
  try {
    const { code, json } = await g.orc('model', 'box.glb', '--plain', WHY, '--json');
    assert.equal(code, 2);
    assert.match(JSON.stringify(json), /made out of models\/box\.py.*PLAIN = /);
    assert.ok(g.read('assets/box.glb').equals(bytes));
  } finally { g.end(); }
});
