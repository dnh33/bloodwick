// The light that a flame sends into a candle fades out down the wax. It once ended in a straight line 6 cm below the top.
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
// A candle 24 cm high in a dark room, 6 cm thick, and its flame above it.
const GAME = `namespace game
pub struct Play { steps: u64 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Wax") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play { steps: 0 } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) { g.steps += 1 }
    fn draw(_g: Self, mut p: kit.Picture) {
        p.camera = kit.camera(kit.vec3(0.0, 1.0, 0.75), kit.vec3(0.0, 1.0, 0.0), 26.0)
        p.room = .Some(kit.Room { low: kit.vec3(-2.0, 0.0, -2.0), high: kit.vec3(2.0, 2.6, 2.0), middle: kit.vec3(0.0, 1.3, 0.6) })
        p.film = kit.Film {}
        p.sun_color = kit.rgb(0x000000)
        p.shade = 0.02
        p.cylinder(kit.vec3(0.0, 1.0, 0.0), 0.03, 0.24, kit.rgb(0xEADFC4)) ; p.of(.Wax)
        p.flame(kit.vec3(0.0, 1.16, 0.0), kit.rgb(0xFFB060), 7.0, 0.8, 0.012)
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;

test('the glow in a candle fades out and is not cut off', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-wax-')), from = path.join(at, 'from'), to = path.join(at, 'wax');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    fs.writeFileSync(path.join(to, 'game/game.blood'), GAME);
    const seen = JSON.parse(orc(to, 'see', '--level', 'medium', '--size', '200x300', '--no-words', '--json', '--out', 'seen.png').stdout);
    assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
    const { width, each, pixels } = dots(path.join(to, 'seen.png'));
    // how red the middle of the candle is, from 3 cm below its top down to 14 cm
    const reds = Array.from({ length: 95 }, (_, i) => { let sum = 0; for (let x = 96; x < 104; x++) sum += pixels[((70 + i) * width + x) * each]; return sum / 8; });
    assert.ok(reds[0] > 200 && reds.at(-1) < 40, `it glows at the top and is dark below: ${reds[0]} and ${reds.at(-1)}`);
    const steps = reds.slice(1).map((r, i) => reds[i] - r), most = Math.max(...steps);
    assert.ok(most < 15, `from one row to the next it loses at most a little: ${most} of 255, ${steps.indexOf(most)} rows below the first`);
  } finally { throwAway(at); }
});
