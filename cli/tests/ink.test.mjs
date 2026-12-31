// Ink (a see-through picture as rough as can be) mirrors nothing, under the open sky and in the sun too, and what glows in it is seen where it is faint.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { throwAway } from '../lib/cache.mjs';
import { block, glb } from './glb.mjs';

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
// A wall without any light of its own, and before it a black sheet that covers all behind it, and one that glows and covers almost nothing.
const GAME = `namespace game
pub struct Play { steps: u64 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Ink").model("ink.glb") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play { steps: 0 } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) { g.steps += 1 }
    fn draw(_g: Self, mut p: kit.Picture) {
        p.camera = kit.camera(kit.vec3(0.0, 0.5, 2.2), kit.vec3(0.0, 0.5, 0.0), 45.0)
        p.sun = kit.vec3(0.3, 0.6, 0.8)
        p.bloom = 0.0
        p.box(kit.vec3(0.0, 0.5, -1.0), kit.vec3(8.0, 6.0, 0.2), kit.rgb(0x000000))
        p.add(kit.Thing { shape: .Model(0), at: kit.vec3(0.0, 0.1, 0.0) })
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
const sheet = (x, colour, more) => block([x - 0.35, 0, -0.01], [x + 0.35, 0.8, 0.01], { name: 'sheet', colour, ...more });
// A picture of one colour that covers one step of 255, as at the soft rim of a halo.
const FAINT = (() => {
  const part = (name, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(name, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(4, 0); head.writeUInt32BE(4, 4); head[8] = 8; head[9] = 6;
  const rows = Buffer.concat(Array.from({ length: 4 }, () => Buffer.from([0, ...Array.from({ length: 4 }, () => [255, 255, 255, 1]).flat()])));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(rows)), part('IEND', Buffer.alloc(0))]);
})();

test('black ink in the sun is black, and a faint glow in ink is seen', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-ink-')), from = path.join(at, 'from'), to = path.join(at, 'ink');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    // no roughness said means 1
    fs.writeFileSync(path.join(to, 'assets/ink.glb'), glb([sheet(-0.5, [0, 0, 0, 1]), sheet(0.5, [0, 0, 0, 1], { picture: FAINT, uv: Array(8).fill([0.5, 0.5]) })], (j) => { for (const m of j.materials) m.alphaMode = 'BLEND'; j.materials[1].emissiveFactor = [1, 1, 1]; }));
    fs.writeFileSync(path.join(to, 'game/game.blood'), GAME);
    for (const level of ['low', 'high']) {
      const seen = JSON.parse(orc(to, 'see', '--level', level, '--size', '320x200', '--no-words', '--json', '--out', 'seen.png').stdout);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      const { width, each, pixels } = dots(path.join(to, 'seen.png'));
      const bright = (x0) => { let sum = 0; for (let y = 90; y < 110; y++) for (let x = x0; x < x0 + 20; x++) sum += pixels[(y * width + x) * each + 1]; return sum / 400; };
      const [ink, wall, glow] = [95, 150, 205].map(bright);
      assert.ok(ink < 1, `${level}: black ink is ${ink} of 255, so it mirrors something`);
      assert.ok(glow > wall + 12, `${level}: the faint glow is ${glow}, the wall beside it ${wall}: light that comes round from it alone makes 7`);
    }
  } finally { throwAway(at); }
});
