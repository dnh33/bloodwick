// The sun's look at one place (docs/examples/sunlit-basket.blood, `p.sun_closeup`): the example builds and plays, and in real pictures the shadow of a
// thin rod is there with it and washed out without, an edge is as sharp as promised on every level and softer the higher the thing is.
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


// Straight down on a white floor, 0.4 m of it from top to bottom, 1 mm to a dot. The sun stands at 45 degrees on the right
const scene = (close) => `namespace game
pub struct Play {}
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Rod") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play {} }
    fn step(mut _g: Self, _i: kit.Input, mut _s: kit.Sound) {}
    fn draw(_g: Self, mut p: kit.Picture) {
        p.sun = kit.vec3(1.0, 1.0, 0.0)
        p.sun_color = kit.rgb(0xFFFFFF)
        p.shade = 0.1
        p.bloom = 0.0
        p.camera = kit.Camera { up: kit.AHEAD, ..kit.camera(kit.vec3(0.0, 1.6, 0.0), kit.vec3(0.0, 0.0, 0.0), 14.25) }
        ${close}
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, -0.5, 0.0), size: kit.vec3(6.0, 1.0, 6.0), color: kit.rgb(0xFFFFFF), smooth: true })
        // a rod of 5 mm, 5 cm above the floor: its shadow lies at x 0.05. And two sheets, one low and one high, that end where theirs end at x -0.1
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.10, 0.05, -0.09), size: kit.vec3(0.005, 0.005, 0.12), color: kit.rgb(0xFFFFFF), smooth: true })
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.12, 0.02, 0.05), size: kit.vec3(0.20, 0.0004, 0.06), color: kit.rgb(0xFFFFFF), smooth: true })
        p.add(kit.Thing { shape: .Box, at: kit.vec3(3.1, 3.0, 0.15), size: kit.vec3(0.40, 0.0004, 0.06), color: kit.rgb(0xFFFFFF), smooth: true })
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
const CLOSE = 'p.sun_closeup = .Some(kit.Closeup { at: kit.vec3(0.0, 0.0, 0.0), radius: 0.6 })';

test('the sun looks closely at one place: thin shadows stay, edges are sharp near and soft far', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-closely-'));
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
      const g = made('basket', fs.readFileSync(path.join(EXAMPLES, 'sunlit-basket.blood'), 'utf8'));
      fs.writeFileSync(path.join(g.to, 'plays/fine.play'), 'expect fine = true\ntap fine\nexpect fine = false\n');
      const checked = await g.orc('check');
      assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
    };
    /** A row of the floor in green, mean of a few rows: `from` to `to` at `z`, all in millimetres. */
    const rows = async (g, level) => {
      const file = path.join(g.to, `${level}.png`), seen = await g.orc('see', '--at', '1', '--no-words', '--level', level, '--size', '640x400', '--out', file);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      const p = read(file);
      return (from, to, z) => Array.from({ length: to - from + 1 }, (_, i) => { let sum = 0; for (let k = -8; k <= 8; k++) sum += p.at(320 + from + i, 200 + z + k)[1]; return sum / 17; });
    };
    /** Millimetres from a tenth to nine tenths of the way between dark and light. */
    const wide = (row) => { const [low, high] = [Math.min(...row), Math.max(...row)], part = (v) => (v - low) / (high - low); return row.filter((v) => part(v) > 0.1 && part(v) < 0.9).length; };
    const measured = {};
    const fine = async () => { const g = made('fine', scene(CLOSE)); for (const level of ['high', 'medium', 'low']) measured[level] = await rows(g, level); };
    const plain = async () => { measured.plain = await rows(made('plain', scene('')), 'high'); };
    await Promise.all([example(), fine(), plain()]);
    // how dark the rod's shadow is beside the floor, and how wide the edges of the low and of the high sheet are: [at most, at most, from, to]
    const asked = { high: [0.3, 8, 25, 50], medium: [0.45, 10, 25, 50], low: [0.7, 14, 25, 50] };
    for (const [level, [dark, near, least, most]] of Object.entries(asked)) {
      const row = measured[level], rod = row(20, 80, -90), least_ = Math.min(...rod), low = wide(row(-40, 14, 50)), high = wide(row(-160, 100, 150));
      const said = `${level}: ${JSON.stringify({ rod: least_ / Math.max(...rod), at: 20 + rod.indexOf(least_), low, high })}`;
      assert.ok(least_ / Math.max(...rod) < dark && Math.abs(20 + rod.indexOf(least_) - 50) <= 5, said);
      assert.ok(low <= near && high >= least && high <= most, said);
    }
    const rod = measured.plain(20, 80, -90);
    assert.ok(Math.min(...rod) / Math.max(...rod) > 0.85, 'without it the rod has a shadow too, so this test measures nothing');
  } finally { fs.rmSync(at, { recursive: true, force: true }); }
});
