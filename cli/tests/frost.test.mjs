// Frost (`frost` on a kit.Thing) draws on a pane of glass and on metal, on every level, a pane without it beside one with it stays clear, and it is
// there with a surface of the game's own as well.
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
const pane = (colour) => glb([block([-0.4, 0, -0.02], [0.4, 0.8, 0.02], { name: 'pane', colour })], (j) => { j.materials[0].alphaMode = 'BLEND'; });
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
// A dark wall, before it two panes that are two models, and a bar of metal. The frost of the left pane and of the bar comes from `COLD`.
const GAME = `namespace game
const COLD: f32 = 0.0
pub struct Play { steps: u64 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Frost").model("cold.glb").model("clear.glb") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play { steps: 0 } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) { g.steps += 1 }
    fn draw(_g: Self, mut p: kit.Picture) {
        p.camera = kit.camera(kit.vec3(0.0, 0.5, 2.2), kit.vec3(0.0, 0.5, 0.0), 45.0)
        p.sun = kit.vec3(0.3, 0.6, 0.8)
        p.box(kit.vec3(0.0, 0.5, -1.0), kit.vec3(8.0, 4.0, 0.2), kit.rgb(0x201810))
        p.add(kit.Thing { shape: .Model(0), at: kit.vec3(-0.6, 0.1, 0.0), frost: COLD })
        p.add(kit.Thing { shape: .Model(1), at: kit.vec3(0.6, 0.1, 0.0) })
        p.add(kit.Thing { shape: .Cylinder, at: kit.vec3(0.0, 0.5, 0.0), size: kit.vec3(0.2, 1.0, 0.2), color: kit.rgb(0x504840), metal: 1.0, rough: 0.4, frost: COLD })
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;

test('ice grows on glass and on metal, on every level, and only where it is asked for', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-frost-')), from = path.join(at, 'from'), to = path.join(at, 'frost');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    fs.writeFileSync(path.join(to, 'assets/cold.glb'), pane([0.6, 0.7, 0.8, 0.15]));
    fs.writeFileSync(path.join(to, 'assets/clear.glb'), pane([0.6, 0.7, 0.8, 0.15]));
    // how bright the left pane, the bar and the right pane are, 0 to 255
    const looks = (text, level) => {
      fs.writeFileSync(path.join(to, 'game/game.blood'), text);
      const seen = JSON.parse(orc(to, 'see', '--level', level, '--size', '320x200', '--no-words', '--json', '--out', 'seen.png').stdout);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      const { width, height, each, pixels } = dots(path.join(to, 'seen.png'));
      return [[0.25, 0.32], [0.49, 0.51], [0.68, 0.75]].map(([a, b]) => {
        let sum = 0, count = 0;
        for (let y = Math.round(height * 0.35); y < height * 0.65; y++) for (let x = Math.round(width * a); x < width * b; x++) { sum += pixels[(y * width + x) * each + 1]; count++; }
        return sum / count;
      });
    };
    for (const level of ['low', 'high']) {
      const [bare, white] = ['0.0', '1.0'].map((n) => looks(GAME.replace('COLD: f32 = 0.0', `COLD: f32 = ${n}`), level));
      assert.ok(white[0] > bare[0] + 40, `${level}: the pane, ${bare[0]} without and ${white[0]} with frost`);
      assert.ok(white[1] > bare[1] + 40, `${level}: the metal, ${bare[1]} without and ${white[1]} with frost`);
      assert.ok(Math.abs(white[2] - bare[2]) < 3, `${level}: the clear pane, ${bare[2]} and ${white[2]}`);
    }
    // the game's own surface comes on top of the ice
    const own = GAME.replace('COLD: f32 = 0.0', 'COLD: f32 = 1.0').replaceAll('frost: COLD', 'frost: COLD, own: .Some(0)').replace('    fn meshes', '    fn surface() -> str { "fn surface(o: Own) -> Own { return o; }" }\n    fn meshes');
    looks(own, 'high');
  } finally { throwAway(at); }
});
