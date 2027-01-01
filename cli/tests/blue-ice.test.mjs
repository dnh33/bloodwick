// Ice that light goes into (docs/examples/blue-ice.blood): the cave builds and draws on every level, a lamp behind a wall glows through it, and a
// clear thing knows how thick it is, also when it is turned.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { throwAway } from '../lib/cache.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
// The mean of red, green and blue in a square in the middle of a picture from `orc see`.
function middle(file, half = 6) {
  const b = fs.readFileSync(file), wide = b.readUInt32BE(16), high = b.readUInt32BE(20), n = b[25] === 6 ? 4 : 3, row = wide * n, parts = [];
  for (let p = 8; p < b.length;) { const long = b.readUInt32BE(p); if (b.toString('latin1', p + 4, p + 8) === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + long)); p += 12 + long; }
  const raw = zlib.inflateSync(Buffer.concat(parts)), out = Buffer.alloc(row * high), at = (x, y) => (x < 0 || y < 0 ? 0 : out[y * row + x]);
  for (let y = 0; y < high; y++) for (let x = 0; x < row; x++) {
    const left = at(x - n, y), up = at(x, y - 1), both = x < n ? 0 : at(x - n, y - 1), guess = left + up - both, [a, c, d] = [left, up, both].map((v) => Math.abs(guess - v));
    out[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, left, up, (left + up) >> 1, a <= c && a <= d ? left : c <= d ? up : both][raw[y * (row + 1)]];
  }
  const sum = [0, 0, 0];
  for (let y = (high >> 1) - half; y < (high >> 1) + half; y++) for (let x = (wide >> 1) - half; x < (wide >> 1) + half; x++) for (let k = 0; k < 3; k++) sum[k] += out[y * row + x * n + k];
  return sum.map((v) => v / (4 * half * half));
}
// A dark place with one thing in it, whose surface says something by its light.
const SMALL = (surface, things) => `namespace game
const SURFACE: str = r#"${surface}"#
pub struct Play { steps: u64 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Small") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn surface() -> str { "\${kit.ICE}$SURFACE" }
    fn start(_seed: u64, _detail: u32) -> Self { Play { steps: 0 } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) { g.steps += 1 }
    fn draw(_g: Self, mut p: kit.Picture) {
        p.camera = kit.camera(kit.vec3(0.0, 1.0, 4.0), kit.vec3(0.0, 1.0, 0.0), 30.0)
        p.sun_color = kit.rgb(0x000000)
        p.sky = kit.rgb(0x000000)
        p.horizon = kit.rgb(0x303030)
        p.shade = 0.0
        p.bloom = 0.0
        ${things}
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(g: Self, mut n: kit.Numbers) { n.count("steps", g.steps.to_i64()) }
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
// green where it is as thick as it should be, give or take a few centimetres, and red where it isn't
const THICK = `
fn surface(o: Own) -> Own {
  var out = o;
  out.glow = vec3f(0.0);
  out.color = vec3f(0.0);
  out.rough = 1.0;
  if (o.clear > 0.0) {
    let b = behind(o, o.normal, o.tells[0].y);
    let right = abs(b.thick - o.tells[0].x) < o.tells[0].z;
    out.glow = select(vec3f(0.5, 0.0, 0.0), vec3f(0.0, 0.5, 0.0), right);
    out.clear = 0.0;
  }
  return out;
}
`;
const WALL = `
fn surface(o: Own) -> Own {
  var i = glacier_ice();
  i.thick = o.tells[0].x;
  i.rime = 0.0;
  return ice(o, i);
}
`;

test('light goes into ice, and it knows how thick it is', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-ice-')), from = path.join(at, 'from'), to = path.join(at, 'ice'), GAME = path.join(to, 'game/game.blood');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    const see = (text, name, ...more) => {
      fs.writeFileSync(GAME, text);
      const seen = JSON.parse(orc(to, 'see', '--at', '12', '--size', '160x120', '--json', '--out', name, ...more).stdout);
      assert.equal(seen.verdict, 'pass', `${name}: ${JSON.stringify(seen.problems)}`);
      return path.join(to, name);
    };
    const box = (deep, turn) => `p.tells[0] = ${turn ? (deep / Math.cos(0.5)).toFixed(4) : deep.toFixed(4)}\n        p.tells[1] = 1.0\n        p.tells[2] = 0.04\n        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, 1.0, 0.0), size: kit.vec3(3.0, 1.5, ${deep.toFixed(1)}), turn: kit.turn_about(kit.UP, ${turn ? '0.5' : '0.0'}), own: .Some(0), clear: true, casts: false })\n        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, 1.0, -6.0), size: kit.vec3(9.0, 9.0, 0.2) })`;
    for (const [deep, turn] of [[0.3, false], [1.2, false], [0.6, true]]) {
      const [red, green] = middle(see(SMALL(THICK, box(deep, turn)), 'thick.png'));
      assert.ok(green > 60 && red < 20, `a box ${deep} m thick${turn ? ', turned,' : ''} isn't told so: red ${red}, green ${green}`);
    }
    // a thin sheet seen at a flat angle: the way is bent down into it, and much shorter than straight on
    const flat = 8 * Math.PI / 180, way = 0.1 / Math.sqrt(1 - (Math.cos(flat) / 1.31) ** 2);
    const [red, green] = middle(see(SMALL(THICK, `p.tells[0] = ${way.toFixed(4)}\n        p.tells[1] = 1.31\n        p.tells[2] = 0.02\n        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, 1.0, 0.0), size: kit.vec3(3.0, 0.1, 3.0), turn: kit.turn_about(kit.vec3(1.0, 0.0, 0.0), ${flat.toFixed(4)}), own: .Some(0), clear: true, casts: false })\n        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, 1.0, -6.0), size: kit.vec3(9.0, 9.0, 0.2) })`), 'sheet.png'), 3);
    assert.ok(green > 60 && red < 20, `a sheet at a flat angle isn't ${way.toFixed(2)} m thick: red ${red}, green ${green}`);
    // a wall of ice with a lamp behind it: without the lamp it is dark, with it it is blue, and the thicker the ice before the lamp the bluer
    const wall = (lamp) => `p.tells[0] = 3.0\n        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, 1.0, -2.0), size: kit.vec3(1.6, 6.0, 4.0), own: .Some(0) })${lamp ? `\n        p.lamps.push(kit.Lamp { at: kit.vec3(0.0, 1.0, ${lamp}), color: kit.rgb(0xFFFFFF), reach: 9.0, bright: 1.5 })` : ''}`;
    const [dark, near, far] = [0, '-0.4', '-1.6'].map((lamp, i) => middle(see(SMALL(WALL, wall(lamp)), `wall-${i}.png`), 20));
    assert.ok(Math.max(...dark) < 8, `ice without a light shines: ${dark}`);
    assert.ok(near[2] > 60 && near[2] > near[0] * 1.3, `a lamp behind the ice doesn't glow through it in blue: ${near}`);
    assert.ok(far[2] > 15 && far[2] / (far[0] + 1) > near[2] / (near[0] + 1), `thicker ice isn't bluer: ${far} after ${near}`);

    const cave = fs.readFileSync(path.join(REPO, 'docs/examples/blue-ice.blood'), 'utf8');
    fs.writeFileSync(GAME, cave);
    fs.writeFileSync(path.join(to, 'plays/lamp.play'), 'expect lit = true\ntap lamp\nwait 0.2s\nexpect lit = false\n');
    const checked = JSON.parse(orc(to, 'check', '--json').stdout);
    assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
    assert.equal(checked.hints, undefined, JSON.stringify(checked.hints));
    for (const level of ['low', 'high']) {
      const [red, , blue] = middle(see(cave, `${level}.png`, '--level', level, '--from', '0.1,1.45,-1.6', '--to', '-1.5,1.4,-2.0'), 40);
      assert.ok(blue > 60 && blue > red * 1.5, `the cave isn't blue on ${level}: ${red}, ${blue}`);
    }
  } finally { throwAway(at); }
});
