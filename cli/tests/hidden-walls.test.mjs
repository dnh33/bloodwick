// What nobody sees and stops the sun (docs/examples/cut-open-room.blood): the example builds, plays and draws, and in a real picture the sun comes
// through a hidden wall only where its window is, while the wall itself isn't in the picture.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs'), EXAMPLES = path.join(REPO, 'docs/examples');
const run = (cwd, ...args) => new Promise((done) => { const c = spawn(process.execPath, args, { cwd, env: { ...process.env, ORC_WARM: '2' } }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.resume(); c.on('close', (code) => done({ code, out })); });

/** And back: what `orc see` wrote, 8 bits, three or four numbers for each dot. */
function read(file) {
  const b = fs.readFileSync(file), wide = b.readUInt32BE(16), high = b.readUInt32BE(20), n = b[25] === 6 ? 4 : 3, data = [];
  assert.deepEqual([b[24], b[28]], [8, 0]);
  for (let i = 8; i < b.length;) { const long = b.readUInt32BE(i); if (b.toString('latin1', i + 4, i + 8) === 'IDAT') data.push(b.subarray(i + 8, i + 8 + long)); i += 12 + long; }
  const raw = inflateSync(Buffer.concat(data)), line = wide * n, out = Buffer.alloc(line * high);
  for (let y = 0; y < high; y++) for (let x = 0; x < line; x++) {
    const a = x >= n ? out[y * line + x - n] : 0, u = y ? out[(y - 1) * line + x] : 0, c = x >= n && y ? out[(y - 1) * line + x - n] : 0, p = a + u - c, [pa, pb, pc] = [a, u, c].map((v) => Math.abs(p - v));
    out[y * line + x] = raw[y * (line + 1) + 1 + x] + [0, a, u, (a + u) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? u : c][raw[y * (line + 1)]];
  }
  return { wide, high, at: (x, y) => [...out.subarray((y * wide + x) * n, (y * wide + x) * n + 3)] };
}

const wall = (stops) => `namespace game
pub struct Play {}
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Hole") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play {} }
    fn step(mut _g: Self, _i: kit.Input, mut _s: kit.Sound) {}
    fn draw(_g: Self, mut p: kit.Picture) {
        // straight down on a white floor, 10 m of it from top to bottom. The sun stands at 45 degrees on the right
        p.sun = kit.vec3(1.0, 1.0, 0.0)
        p.sun_color = kit.rgb(0xFFFFFF)
        p.shade = 0.1
        p.bloom = 0.0
        p.camera = kit.Camera { up: kit.AHEAD, ..kit.camera(kit.vec3(0.0, 20.0, 0.0), kit.vec3(0.0, 0.0, 0.0), 28.0725) }
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, -0.5, 0.0), size: kit.vec3(40.0, 1.0, 40.0), color: kit.rgb(0xFFFFFF), smooth: true })
        // a wall at x = 3, 4 m high and from z -3 to 3, with a hole from 1 to 3 m of height and from z -1 to 1
        for (y, z, high, deep) in [(0.4f32, 0.0f32, 1.2f32, 6.0f32), (3.5, 0.0, 1.0, 6.0), (2.0, -2.0, 4.4, 2.0), (2.0, 2.0, 4.4, 2.0)] {
            p.add(kit.Thing { shape: .Box, at: kit.vec3(3.0, y, z), size: kit.vec3(0.02, high, deep), color: kit.rgb(0xFF0000), unseen: true, stops_sun: ${stops} })
        }
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;

test('the sun comes through a hidden wall only where its window is', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-hidden-'));
  try {
    assert.equal((await run(at, ORC, 'new', path.join(at, 'from'), '--from', 'space')).code, 0);
    const made = (name, text) => {
      const from = path.join(at, 'from'), to = path.join(at, name);
      for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
      fs.mkdirSync(path.join(to, 'plays'));
      fs.writeFileSync(path.join(to, 'game/game.blood'), text);
      return { to, orc: async (...args) => JSON.parse((await run(to, ORC, ...args, '--json')).out) };
    };
    const example = async () => {
      const g = made('room', fs.readFileSync(path.join(EXAMPLES, 'cut-open-room.blood'), 'utf8'));
      fs.writeFileSync(path.join(g.to, 'plays/walls.play'), 'expect walled = true\ntap walls\nexpect walled = false\n');
      const checked = await g.orc('check');
      assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
    };
    /** The brightness of the floor at x and z, metres. */
    const floor = async (name, stops, level) => {
      const g = made(name, wall(stops)), file = path.join(g.to, 'a.png');
      const seen = await g.orc('see', '--at', '1', '--no-words', '--level', level, '--size', '640x400', '--out', file);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      const p = read(file), dot = (x, z) => p.at(Math.round(320 + x * 40), Math.round(200 + z * 40));
      for (const [x, z] of [[3, 0], [3, 2], [3, -2.5], [-3, 0]]) { const [r, , b] = dot(x, z); assert.ok(Math.abs(r - b) < 12, `${name}: something red at ${x}, ${z}: ${dot(x, z)}`); }
      return (x, z) => dot(x, z)[1];
    };
    const holed = async (level) => {
      const at = await floor(`hole-${level}`, true, level), bright = at(5, 0);
      // at 45 degrees a height in the wall lies as far behind it on the floor: the hole from 2 to 0, the whole wall from 3 to -1
      for (const [x, z] of [[1, 0], [1.75, 0], [0.25, 0], [1, 0.75], [1, -0.75], [-1.25, 0], [1, 3.25], [1, -3.25]]) assert.ok(at(x, z) > bright * 0.9, `${level}: dark at ${x}, ${z}: ${at(x, z)} of ${bright}`);
      for (const [x, z] of [[2.25, 0], [2.75, 0], [-0.25, 0], [-0.75, 0], [1, 1.25], [1, -1.25], [1, 2.75], [1, -2.75]]) assert.ok(at(x, z) < bright * 0.7, `${level}: light at ${x}, ${z}: ${at(x, z)} of ${bright}`);
    };
    const passed = async () => {
      const at = await floor('none', false, 'high');
      for (const x of [2.5, 1, -0.5]) assert.ok(at(x, 0) > at(5, 0) * 0.9, `only unseen, and yet dark at ${x}`);
    };
    await Promise.all([example(), holed('high'), holed('low'), passed()]);
  } finally { fs.rmSync(at, { recursive: true, force: true }); }
});
