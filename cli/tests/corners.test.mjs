// What a closed room shows in its corners and from close up. Seven things were wrong there, and each has its place in this one room.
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
// A lamp close below the ceiling, a far wall out of two boxes, a ball of dull metal between a red wall and a blue one, and a painted plate
// at the far end, seen from half a metre. A black crate before the red wall, and a bar as thin
// as a finger before the blue one. Seed 2: stairs in that corner.
const GAME = `namespace game
pub struct Play { seed: u64, steps: u64 }
fn block(mut p: kit.Picture, low: kit.Vec3, high: kit.Vec3, color: kit.Color) {
    p.add(kit.Thing { shape: .Box, at: low.plus(high).times(0.5), size: high.minus(low), color, rough: 0.8, smooth: true })
}
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Corners") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(seed: u64, _detail: u32) -> Self { Play { seed, steps: 0 } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) { g.steps += 1 }
    fn draw(g: Self, mut p: kit.Picture) {
        let pale = kit.rgb(0xC4BEB2)
        p.sun_color = kit.rgb(0x000000)
        p.effort = if g.seed == 2 { 2 } else { 0 }
        p.film = kit.Film {}
        p.room = .Some(kit.Room { low: kit.vec3(-3.0, 0.0, -8.0), high: kit.vec3(3.0, 2.7, 2.0), middle: kit.vec3(0.3, 1.5, -3.0) })
        block(mut p, kit.vec3(-3.2, -0.2, -8.2), kit.vec3(3.2, 0.0, 2.2), kit.rgb(0x606062))
        block(mut p, kit.vec3(-3.2, 2.7, -8.2), kit.vec3(3.2, 2.9, 2.2), pale)
        block(mut p, kit.vec3(-3.2, 0.0, -8.2), kit.vec3(-3.0, 2.7, 2.2), kit.rgb(0xB03020))
        block(mut p, kit.vec3(3.0, 0.0, -8.2), kit.vec3(3.2, 2.7, 2.2), kit.rgb(0x2040B0))
        block(mut p, kit.vec3(-3.0, 0.0, 2.0), kit.vec3(3.0, 2.7, 2.2), pale)
        block(mut p, kit.vec3(-3.0, 0.0, -8.2), kit.vec3(1.0, 2.7, -8.0), pale)
        block(mut p, kit.vec3(1.0, 0.0, -8.2), kit.vec3(3.0, 2.7, -8.0), pale)
        p.add(kit.Thing { shape: .Box, at: kit.vec3(-1.0, 1.05, -8.0), size: kit.vec3(0.92, 2.1, 0.06), color: kit.rgb(0x788680), rough: 0.45 })
        p.add(kit.Thing { shape: .Ball, at: kit.vec3(0.0, 1.0, -2.0), size: kit.vec3(0.8, 0.8, 0.8), color: kit.rgb(0xFFFFFF), rough: 0.35, metal: 1.0, smooth: true })
        block(mut p, kit.vec3(-2.6, 0.0, -2.4), kit.vec3(-2.0, 0.6, -1.8), kit.rgb(0x101010))
        p.add(kit.Thing { shape: .Cylinder, at: kit.vec3(2.0, 1.35, -4.2), size: kit.vec3(0.015, 2.7, 0.015) })
        if g.seed == 2 {
            p.exposure = 1.3 ; p.touch = 1.0 ; p.true_shine = true
            block(mut p, kit.vec3(2.98, 0.0, -8.0), kit.vec3(3.0, 2.7, 2.0), pale)
            for i in 0..4u32 { let k = i.to_f32() ; p.add(kit.Thing { shape: .Box, at: kit.vec3(2.5, k * 0.085 + 0.085, -5.06 - k * 0.28), size: kit.vec3(1.0, k * 0.17 + 0.17, 0.28), color: pale, rough: 0.8 }) }
        }
        p.lamps.push(kit.Lamp { at: kit.vec3(0.4, 2.55, -3.6), color: kit.rgb(0xFFE2B8), reach: 9.0, bright: 1.6, casts: true, clear: 0.06 })
        p.lamps.push(kit.Lamp { at: kit.vec3(-0.2, 2.2, -7.88), color: kit.rgb(0xFFE2B8), reach: 9.0, bright: 0.7, casts: true, clear: 0.06 })
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
const CAMERAS = { ceiling: '1.6,1.2,-3.6 1.601,2.7,-3.6', wall: '1.0,1.4,-6.6 1.0,1.4,-8', ball: '0,1.0,-0.6 0,1.0,-2', paint: '-1.2,1.7,-7.45 -1.05,1.7,-8', crate: '-1.6,1.2,-0.9 -2.4,0.25,-2.2', bar: '1.7,0.8,-4.9 3,0.8,-4.575' };

test('in a room no lamp darkens a flat corner, boxes that meet show no line, shine has no seam and an outline no rim, and the edge of a step is straight', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-corners-')), from = path.join(at, 'from'), to = path.join(at, 'corners');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '4' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    fs.writeFileSync(path.join(to, 'game/game.blood'), GAME);
    const looks = Object.values(CAMERAS).flatMap((c) => { const [a, b] = c.split(' '); return ['--from', a, '--to', b]; });
    const seen = JSON.parse(orc(to, 'see', '--level', 'medium', '--size', '360x240', '--no-words', '--json', '--out', 'seen.png', ...looks).stdout);
    assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
    const files = fs.readdirSync(to).filter((f) => f.startsWith('seen') && f.endsWith('.png')).sort();
    const see = Object.fromEntries(Object.keys(CAMERAS).map((name, i) => {
      const { width, each, pixels } = dots(path.join(to, files[i]));
      // the mean of a few dots, all colours together
      return [name, (x, y, w = 1, h = 1) => { let sum = 0; for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) for (let c = 0; c < 3; c++) sum += pixels[((y + j) * width + x + k) * each + c]; return sum / w / h / 3; }];
    }));
    const most = (from_, to_, step) => { let much = 0; for (let x = from_; x < to_; x++) much = Math.max(much, step(x)); return much; };
    // the numbers behind each: how it was, and how it is
    const strip = most(200, 350, (x) => Math.abs(see.ceiling(x + 4, 100, 1, 60) - see.ceiling(x, 100, 1, 60)));
    assert.ok(strip < 4, `the ceiling gets darker by ${strip} within four dots (7.4, 1.4), where nothing throws a shadow`);
    const line = most(170, 192, (x) => Math.abs(see.wall(x, 60, 1, 140) - (see.wall(x - 10, 60, 1, 140) + see.wall(x + 10, 60, 1, 140)) / 2));
    assert.ok(line < 4, `a line of ${line} (26.5, 0.1) where the two boxes of the far wall meet`);
    const seam = most(165, 205, (x) => Math.abs(see.ball(x + 3, 150, 1, 4) - see.ball(x, 150, 1, 4)));
    assert.ok(seam < 40, `a step of ${seam} (74, 21) in the middle of what the ball mirrors`);
    let worms = 0;
    for (let y = 64; y < 196; y++) for (let x = 14; x < 316; x++) {
      const beside = Math.max(see.paint(x - 4, y) + see.paint(x + 4, y), see.paint(x, y - 4) + see.paint(x, y + 4)) / 2;
      if (see.paint(x, y) - beside > 9) worms++;
    }
    assert.ok(worms < 60, `${worms} dots of the paint (149, 17) are much brighter than those beside them`);
    // where the wall ends at the crate, row by row
    let rim = 0;
    for (let y = 96; y < 122; y++) {
      let x = 115; while (x < 200 && see.crate(x, y) > 0.6 * see.crate(x - 4, y)) x++;
      rim += (Math.max(...[0, 1, 2, 3].map((k) => see.crate(x - k, y))) - see.crate(x - 8, y, 4)) / 26;
    }
    assert.ok(rim < 1, `the wall is brighter by ${rim} (4.2, -1.8) in a rim round the crate that stands before it`);
    // its shadow stands upright in the middle of the wall
    const row = (x) => see.bar(x, 60, 4, 120);
    let bar = 0;
    for (let x = 60; x < 300; x += 2) bar = Math.max(bar, 1 - 2 * row(x) / (row(x - 30) + row(x + 30)));
    assert.ok(bar > 0.125, `the shadow of a thin bar takes only ${bar} (0.065, then 0.110, 0.145) of the light`);
    const stairs = JSON.parse(orc(to, 'see', '--seed', '2', '--level', 'medium', '--size', '720x450', '--no-words', '--json', '--out', 'stairs.png', '--from', '1.4,0.95,-4.3', '--to', '2.5,0.3,-5.4').stdout);
    assert.equal(stairs.verdict, 'pass', JSON.stringify(stairs.problems));
    // on the second step, three dots behind its front edge and along it: how far each dot is from the mean of those beside it
    const { width, each, pixels } = dots(path.join(to, 'stairs.png')), light = (x, y) => { const at_ = (y * width + x) * each; return (pixels[at_] + pixels[at_ + 1] + pixels[at_ + 2]) / 3; };
    const edge = Array.from({ length: 145 }, (_, i) => { const y = 272 - (i + 9) * 73 / 161, low = Math.floor(y); return light(306 + i, low) * (1 - y + low) + light(306 + i, low + 1) * (y - low); });
    let sum = 0;
    for (let i = 8; i < 137; i++) sum += (edge[i] - edge.slice(i - 8, i + 9).reduce((a, b) => a + b) / 17) ** 2 / 129;
    const waves = Math.sqrt(sum);
    assert.ok(waves < 2, `the lit edge of a step goes up and down by ${waves} (2.52, 1.48)`);
  } finally { throwAway(at); }
});
