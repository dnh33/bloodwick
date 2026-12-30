// What a film scene's camera does (docs/examples/short-film.blood, `Shot.glass`): the example builds, plays and is skipped, and in real pictures a
// bar close before a true lens melts away, stays readable before the lens for playing, and what is far behind is as soft with either.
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

// Two white bars that stand upright before a black wall: the left one 0.5 m before the lens, the right one 12 m. Sharp is 2 m.
const BARS = `
        p.add(kit.Thing { shape: .Box, at: kit.vec3(-0.15, 1.0, -0.505), size: kit.vec3(0.12, 2.0, 0.01), color: kit.rgb(0xFFFFFF), glow: 1.0 })
        p.add(kit.Thing { shape: .Box, at: kit.vec3(3.6, 1.0, -12.0), size: kit.vec3(2.9, 9.0, 0.01), color: kit.rgb(0xFFFFFF), glow: 1.0 })`;
// A white plate a little before what is sharp, and four dots beside its edge a black bar close before the lens. In 1280 x 800.
const PLATE = `
        p.add(kit.Thing { shape: .Box, at: kit.vec3(-0.3908, 1.0, -1.723), size: kit.vec3(0.60, 2.0, 0.01), color: kit.rgb(0xFFFFFF), glow: 1.0 })
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0004, 1.0, -0.505), size: kit.vec3(0.05, 2.0, 0.01), color: kit.rgb(0x000000) })`;
const scene = (glass, things = BARS) => `namespace game
pub struct Play {}
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Bars") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play {} }
    fn step(mut _g: Self, _i: kit.Input, mut _s: kit.Sound) {}
    fn draw(_g: Self, mut p: kit.Picture) {
        p.sun_color = kit.rgb(0x000000)
        p.sky = kit.rgb(0x000000)
        p.horizon = kit.rgb(0x000000)
        p.shade = 0.0
        p.bloom = 0.0
        p.camera = kit.camera(kit.vec3(0.0, 1.0, 0.0), kit.vec3(0.0, 1.0, -1.0), 40.0)
        p.film = kit.Film { focus: 2.0, open: 0.8${glass} }${things}
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
const PLAY = `expect shows = true
expect shot = 1
wait 5s
expect shot = 2
wait 4s
expect shot = 3
tap skip
wait 1s
expect shows = false
expect shot = 0
tap again
wait 0.2s
expect shot = 1
`;

test('a scene with a camera crew: the example plays, and near things melt away before a true lens only', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-film-'));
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
      const g = made('film', fs.readFileSync(path.join(EXAMPLES, 'short-film.blood'), 'utf8'));
      fs.writeFileSync(path.join(g.to, 'plays/film.play'), PLAY);
      const played = await g.orc('play', 'film');
      assert.equal(played.verdict, 'pass', JSON.stringify(played.problems));
      const checked = await g.orc('check');
      assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
    };
    const row = async (name, text, wide = 640, high = 400) => {
      const g = made(name, text), file = path.join(g.to, 'x.png'), seen = await g.orc('see', '--at', '1', '--no-words', '--level', 'medium', '--size', `${wide}x${high}`, '--out', file);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      const p = read(file);
      return Array.from({ length: wide }, (_, x) => { let sum = 0; for (let y = high / 2 - 20; y < high / 2 + 20; y++) sum += p.at(x, y)[1]; return sum / 40; });
    };
    /** How many dots the edges of the near and of the far bar take from black to their full light, both edges together. */
    const edges = async (name, glass) => {
      const dots = await row(name, scene(glass)), wide = (part) => { const high = Math.max(...part); assert.ok(high > 60, `${name}: no bar there`); return part.filter((v) => v > high * 0.02 && v < high * 0.98).length; };
      // from one dot to the next, against the full light: a soft edge that is cut off jumps
      const near = dots.slice(0, 320), steepest = Math.max(...near.slice(1).map((v, i) => Math.abs(v - near[i]))) / Math.max(...near);
      return { near: wide(near), far: wide(dots.slice(320)), steepest };
    };
    const [play, lens] = [edges('plain', ''), edges('glass', ', glass: 1.0')];
    await example();
    const [a, b] = [await play, await lens], plate = await row('plate', scene(', glass: 1.0', PLATE), 1280, 800), said = JSON.stringify({ play: a, lens: b, plate: plate.slice(552, 592).map(Math.round) });
    if (process.env.ORC_TELL) console.log(said);
    // the film's own curve lifts what is half dark, so in the finished picture four times the blur is some three times as many dots
    assert.ok(b.near >= 2.5 * a.near && b.steepest < 0.3, said);
    assert.ok(Math.abs(b.far - a.far) <= 2, said);
    // what stands a little before the sharp distance keeps its edge beside something very near, and isn't wiped over by what is behind it
    assert.ok(plate[581] > 0.8 * plate[540], said);
  } finally { fs.rmSync(at, { recursive: true, force: true }); }
});
