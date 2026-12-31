// Small shadows where things touch (`p.touch`) on skin: where the sun stands over it they are there, and where it only grazes it they cut no holes into its glow.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const run = (cwd, ...args) => new Promise((done) => { const c = spawn(process.execPath, args, { cwd, env: { ...process.env, ORC_WARM: '4' } }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.resume(); c.on('close', (code) => done({ code, out })); });

/** What `orc see` wrote, 8 bits, three or four numbers for each dot: its red. */
function reds(file) {
  const b = fs.readFileSync(file), wide = b.readUInt32BE(16), high = b.readUInt32BE(20), n = b[25] === 6 ? 4 : 3, data = [];
  for (let i = 8; i < b.length;) { const long = b.readUInt32BE(i); if (b.toString('latin1', i + 4, i + 8) === 'IDAT') data.push(b.subarray(i + 8, i + 8 + long)); i += 12 + long; }
  const raw = inflateSync(Buffer.concat(data)), line = wide * n, out = Buffer.alloc(line * high);
  for (let y = 0; y < high; y++) for (let x = 0; x < line; x++) {
    const a = x >= n ? out[y * line + x - n] : 0, u = y ? out[(y - 1) * line + x] : 0, c = x >= n && y ? out[(y - 1) * line + x - n] : 0, p = a + u - c, [pa, pb, pc] = [a, u, c].map((v) => Math.abs(p - v));
    out[y * line + x] = raw[y * (line + 1) + 1 + x] + [0, a, u, (a + u) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? u : c][raw[y * (line + 1)]];
  }
  return Array.from({ length: wide * high }, (_, i) => out[i * n]);
}

// Obliquely from above on a flat piece of skin with four low ridges on it. How high the sun stands and whether small things throw shadows: by the play
const SCENE = `namespace game
pub struct Play { high: bool, touch: bool }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Ridges").action("high", ["KeyH"]).action("touch", ["KeyT"]) }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play { high: false, touch: false } }
    fn step(mut g: Self, i: kit.Input, mut _s: kit.Sound) { if i.pressed(0) { g.high = !g.high } ; if i.pressed(1) { g.touch = !g.touch } }
    fn draw(g: Self, mut p: kit.Picture) {
        p.sun = if g.high { kit.vec3(1.0, 1.2, 0.0) } else { kit.vec3(1.0, 0.06, 0.0) }
        p.sun_color = kit.rgb(0xFFFFFF)
        p.shade = 0.05
        p.bloom = 0.0
        p.touch = if g.touch { 1.0 } else { 0.0 }
        p.film = kit.Film { grain: 0.0 }
        p.camera = kit.camera(kit.vec3(0.0, 0.5, 0.25), kit.vec3(0.0, 0.0, 0.0), 24.0)
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, -0.05, 0.0), size: kit.vec3(1.0, 0.1, 1.0), color: kit.rgb(0xE0B090), stuff: .Skin, smooth: true })
        for x in [-0.06f32, -0.02, 0.02, 0.06] { p.add(kit.Thing { shape: .Box, at: kit.vec3(x, 0.002, 0.0), size: kit.vec3(0.004, 0.004, 0.12), color: kit.rgb(0xE0B090), stuff: .Skin, smooth: true }) }
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;

test('the sun over skin draws small shadows, and grazing it draws none into the glow', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-grazed-'));
  try {
    assert.equal((await run(at, ORC, 'new', path.join(at, 'from'), '--from', 'space')).code, 0);
    const to = path.join(at, 'skin');
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(at, 'from', f), path.join(to, f), { recursive: true });
    fs.mkdirSync(path.join(to, 'plays'));
    fs.writeFileSync(path.join(to, 'game/game.blood'), SCENE);
    const picture = async (name, taps) => {
      fs.writeFileSync(path.join(to, `plays/${name}.play`), `${taps.map((t) => `tap ${t}\n`).join('')}wait 2s\n`);
      const { out } = await run(to, ORC, 'see', `plays/${name}.play`, '--at', '1s', '--level', 'high', '--size', '320x200', '--out', path.join(to, `${name}.png`), '--json'), seen = JSON.parse(out);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      return reds(path.join(to, `${name}.png`));
    };
    /** How much of the picture the small shadows make clearly darker. */
    const darker = async (name, taps) => { const without = await picture(`${name}_without`, taps), with_ = await picture(`${name}_with`, [...taps, 'touch']); return without.filter((v, i) => v - with_[i] > 12).length / without.length; };
    const over = await darker('over', ['high']), grazing = await darker('grazing', []);
    assert.ok(over > 0.004, `beside the ridges the small shadows cover ${over} of the picture`);
    assert.ok(grazing < 0.001, `where the sun grazes, ${grazing} of the picture has holes in its glow`);
  } finally { fs.rmSync(at, { recursive: true, force: true }); }
});
