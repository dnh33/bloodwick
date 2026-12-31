// What is smooth and of metal shows the sky once. It once took the sky's blue a second time, so that a mirror was bluer than the sky in it.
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
// A mirror that stands upright shows the sky behind the camera, as high up as the sky one sees beside the mirror. The sky is the same all
// round here: no clouds, and the sun stands at the side. So the mirror has to have the colour of the sky beside it.
const GAME = `namespace game
pub struct Play { steps: u64 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Mirror") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play { steps: 0 } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) { g.steps += 1 }
    fn draw(_g: Self, mut p: kit.Picture) {
        p.camera = kit.camera(kit.vec3(0.0, 1.0, 0.0), kit.vec3(0.0, 3.0, -5.0), 40.0)
        p.sun = kit.vec3(1.0, 0.4, 0.0)
        p.clouds = 0.0
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, 3.0, -5.0), size: kit.vec3(1.6, 6.0, 0.1), color: kit.rgb(0xFFFFFF), rough: 0.05, metal: 1.0 })
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;

test('a mirror under the open sky has the colour of the sky, and not a bluer one', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-mirror-')), from = path.join(at, 'from'), to = path.join(at, 'mirror');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    fs.writeFileSync(path.join(to, 'game/game.blood'), GAME);
    const seen = JSON.parse(orc(to, 'see', '--level', 'medium', '--size', '300x200', '--no-words', '--json', '--out', 'seen.png').stdout);
    assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
    const { width, each, pixels } = dots(path.join(to, 'seen.png'));
    const middle = (x0, y0) => [0, 1, 2].map((c) => { let sum = 0; for (let y = y0; y < y0 + 10; y++) for (let x = x0; x < x0 + 10; x++) sum += pixels[(y * width + x) * each + c]; return sum / 100; });
    for (const y of [40, 95, 150]) {
      const mirror = middle(145, y), sky = middle(60, y);
      mirror.forEach((v, c) => assert.ok(Math.abs(v - sky[c]) < 6, `${'red green blue'.split(' ')[c]} in row ${y}: ${mirror} in the mirror, ${sky} in the sky`));
    }
  } finally { throwAway(at); }
});
