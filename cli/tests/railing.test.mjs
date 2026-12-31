// Bars thinner than a dot, while the camera walks past them and while somebody walks behind them. The picture settles over those before it, and that must
// neither lose the bars nor leave a trail between them.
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
// Seed 1: the camera walks past a railing 10 m away, whose bars are a quarter of a dot wide and nine dots apart. Seed 2: it stands, and a white box goes
// by behind a closer one. Seed 3: the camera walks past pale bars, and the sun goes out just before the last picture.
const GAME = `namespace game
pub struct Play { seed: u64, steps: u64 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Railing") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(seed: u64, _detail: u32) -> Self { Play { seed, steps: 0 } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) { g.steps += 1 }
    fn draw(g: Self, mut p: kit.Picture) {
        let t = g.steps.to_f32() / 60.0
        let x = if g.seed != 2 { t * 1.2 } else { 0.0f32 }
        p.camera = kit.camera(kit.vec3(x, 1.2, 10.0), kit.vec3(x, 1.2, 0.0), 55.0)
        p.film = kit.Film {}
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, 0.0, -1.1), size: kit.vec3(40.0, 20.0, 0.2), color: kit.rgb(0x8C8880), rough: 0.9 })
        let (apart, thick) = if g.seed == 1 { (0.4f32, 0.012f32) } else if g.seed == 2 { (0.24f32, 0.036f32) } else { (0.125f32, 0.0175f32) }
        if g.seed == 3 && g.steps > 44 { p.sun_color = kit.rgb(0x000000) }
        for i in 0..48u32 { p.add(kit.Thing { shape: .Box, at: kit.vec3((i.to_f32() - 24.0) * apart, 1.2, 0.0), size: kit.vec3(thick, 2.4, thick), color: if g.seed == 3 { kit.rgb(0xF0F0F0) } else { kit.rgb(0x080808) }, rough: 0.9, casts: false }) }
        if g.seed == 2 { p.add(kit.Thing { shape: .Box, at: kit.vec3(-1.0 + t * 1.6, 1.2, -0.5), size: kit.vec3(0.8, 2.0, 0.2), color: kit.rgb(0xFFFFFF), rough: 0.9, casts: false }) }
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;

test('bars thinner than a dot stay while one walks past them, and who walks behind them leaves no trail', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-railing-')), from = path.join(at, 'from'), to = path.join(at, 'railing');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '16', ORC_MOVING: '1' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    fs.writeFileSync(path.join(to, 'game/game.blood'), GAME);
    // the mean brightness of each column of the picture, over the rows of the railing
    const columns = (seed, top = 100) => {
      const seen = JSON.parse(orc(to, 'see', '--seed', String(seed), '--at', '0.5s', '--level', 'medium', '--size', '360x240', '--no-words', '--json', '--out', `seen${seed}.png`).stdout);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      const { width, each, pixels } = dots(path.join(to, `seen${seed}.png`));
      return Array.from({ length: width }, (_, x) => { let sum = 0; for (let y = top; y < top + 40; y++) for (let c = 0; c < 3; c++) sum += pixels[(y * width + x) * each + c]; return sum / 120; });
    };
    const walked = columns(1), stood = columns(2);
    const wall = (row) => [...row].sort((a, b) => a - b)[Math.floor(row.length * 0.7)];
    // the numbers behind each: how it was, and how it is
    let bars = 0;
    for (let x = 60; x < 300; x++) if (walked[x] <= Math.min(walked[x - 1], walked[x + 1]) && walked[x] < 0.985 * Math.min(Math.max(walked[x - 3], walked[x - 4]), Math.max(walked[x + 3], walked[x + 4]))) bars++;
    assert.ok(bars > 15, `only ${bars} (6, 26) bars of a railing are left while the camera walks past`);
    // the box is half as bright again as the wall. A trail, and the wall that shines through it, are something between the two
    const between = stood.filter((v) => v > 1.1 * wall(stood) && v < 1.44 * wall(stood)).length;
    assert.ok(between < 7, `where somebody walks behind the railing, ${between} columns (20, 2) are neither the wall nor who walks`);
    const mean = (row) => row.slice(60, 300).reduce((a, b) => a + b) / 240, glow = mean(columns(3)) / mean(columns(3, 20));
    assert.ok(glow < 1.35, `pale bars and the wall between them are ${glow} times (1.59, 1.22) as bright as the wall above when the sun has just gone out`);
  } finally { throwAway(at); }
});
