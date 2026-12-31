// Smoke is lit from where the flame stands, and the same moment is the same picture.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { throwAway } from '../lib/cache.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
// The dots of a picture that `orc see` wrote: 8 bits for each of 3 or 4 numbers.
function dots(file) {
  const all = fs.readFileSync(file), parts = [];
  for (let at = 8; at < all.length; at += all.readUInt32BE(at) + 12) if (all.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(all.subarray(at + 8, at + 8 + all.readUInt32BE(at)));
  const width = all.readUInt32BE(16), height = all.readUInt32BE(20), each = all[25] === 6 ? 4 : 3, row = width * each, raw = zlib.inflateSync(Buffer.concat(parts)), out = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < row; x++) {
    const left = x < each ? 0 : out[y * row + x - each], up = y ? out[(y - 1) * row + x] : 0, corner = y && x >= each ? out[(y - 1) * row + x - each] : 0;
    const p = left + up - corner, [a, b, c] = [left, up, corner].map((v) => Math.abs(p - v)), how = raw[y * (row + 1)];
    out[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, left, up, (left + up) >> 1, a <= b && a <= c ? left : b <= c ? up : corner][how];
  }
  return { width, height, each, pixels: out };
}
// A column of smoke in the dark, 30 cm wide and still, and a flame to the right of it that is itself outside the picture.
const GAME = `namespace game
pub struct Play { steps: u64 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Smoke") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play { steps: 0 } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) { g.steps += 1 }
    fn draw(g: Self, mut p: kit.Picture) {
        p.time = g.steps.to_f32() * kit.STEP
        p.camera = kit.camera(kit.vec3(0.0, 1.5, 2.0), kit.vec3(0.0, 1.5, 0.0), 26.0)
        p.room = .Some(kit.Room { low: kit.vec3(-2.0, 0.0, -2.0), high: kit.vec3(2.0, 3.0, 2.0), middle: kit.vec3(0.0, 1.3, 0.6) })
        p.sun_color = kit.rgb(0x000000)
        p.sky = kit.rgb(0x000000)
        p.horizon = kit.rgb(0x000000)
        p.shade = 0.0
        p.box(kit.vec3(0.0, 1.5, -2.0), kit.vec3(6.0, 6.0, 0.1), kit.rgb(0x000000))
        p.smoke(1, "column", kit.UP, kit.Smoke { wide: 0.3, spreads: 0.3, high: 2.0, thick: 12.0, curls: 0.0 })
        p.flame(kit.vec3(0.55, 1.5, 0.0), kit.rgb(0xFFFFFF), 4.0, 1.0, 0.012)
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;

test('smoke beside a flame is brighter on the side of the flame, and the same each time', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-smoke-')), from = path.join(at, 'from'), to = path.join(at, 'smoke');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    fs.writeFileSync(path.join(to, 'game/game.blood'), GAME);
    const see = (out) => {
      const seen = JSON.parse(orc(to, 'see', '--level', 'medium', '--size', '240x240', '--no-words', '--json', '--out', out).stdout);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      return dots(path.join(to, out));
    };
    const { width, height, each, pixels } = see('one.png');
    // how bright the column is, from its middle to each side
    const side = (first) => { let sum = 0; for (let y = height * 0.4; y < height * 0.6; y++) for (let x = first; x < first + 30; x++) sum += pixels[(y * width + x) * each]; return sum / (height * 0.2 * 30); };
    const [left, right] = [side(width / 2 - 32), side(width / 2 + 2)];
    assert.ok(left > 4, `it is there at all, away from the flame: ${left} of 255`);
    assert.ok(right > left * 1.25, `it is brighter towards the flame: ${right} against ${left}`);
    assert.ok(pixels.equals(see('two.png').pixels), 'the same moment is the same picture');
  } finally { throwAway(at); }
});
