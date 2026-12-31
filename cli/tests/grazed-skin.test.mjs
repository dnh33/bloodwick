// Light on skin and hair, in pictures. Small shadows where things touch (`p.touch`) are there where the sun stands over skin, and cut no holes into its
// glow where it only grazes it; the edge of a shade on skin has no grain; and the white shine on hair is the wider and the weaker, the rougher the hair.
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

/** A game of its own that draws `scene`, with the actions `keys` to choose what is shown. */
const game = (keys, scene) => `namespace game
pub struct Play { on: [bool; 4] }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Light")${keys.map((k, i) => `.action("${k}", ["Digit${i + 1}"])`).join('')} }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play { on: [false, false, false, false] } }
    fn step(mut g: Self, i: kit.Input, mut _s: kit.Sound) { for k in 0..${keys.length}u32 { if i.pressed(k) { g.on[k.to_u64()] = !g.on[k.to_u64()] } } }
    fn draw(g: Self, mut p: kit.Picture) {
        p.sun_color = kit.rgb(0xFFFFFF)
        p.shade = 0.05
        p.bloom = 0.0
        p.film = kit.Film { grain: 0.0 }
${scene}
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
/** Makes the game and hands over what takes a picture of it: `picture(name, taps)`. */
async function drawn(keys, scene, judge) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-grazed-'));
  try {
    assert.equal((await run(at, ORC, 'new', path.join(at, 'from'), '--from', 'space')).code, 0);
    const to = path.join(at, 'skin');
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(at, 'from', f), path.join(to, f), { recursive: true });
    fs.mkdirSync(path.join(to, 'plays'));
    fs.writeFileSync(path.join(to, 'game/game.blood'), game(keys, scene));
    await judge(async (name, taps) => {
      fs.writeFileSync(path.join(to, `plays/${name}.play`), `${taps.map((t) => `tap ${t}\n`).join('')}wait 2s\n`);
      const { out } = await run(to, ORC, 'see', `plays/${name}.play`, '--at', '1s', '--level', 'high', '--size', '320x200', '--out', path.join(to, `${name}.png`), '--json'), seen = JSON.parse(out);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      return reds(path.join(to, `${name}.png`));
    });
  } finally { fs.rmSync(at, { recursive: true, force: true }); }
}
const SKIN = 'color: kit.rgb(0xE0B090), stuff: .Skin, smooth: true';

test('the sun over skin draws small shadows, and grazing it draws none into the glow', () => drawn(['high', 'touch'], `
        // obliquely from above on a flat piece of skin with four low ridges on it
        p.sun = if g.on[0] { kit.vec3(1.0, 1.2, 0.0) } else { kit.vec3(1.0, 0.06, 0.0) }
        p.touch = if g.on[1] { 1.0 } else { 0.0 }
        p.camera = kit.camera(kit.vec3(0.0, 0.5, 0.25), kit.vec3(0.0, 0.0, 0.0), 24.0)
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, -0.05, 0.0), size: kit.vec3(1.0, 0.1, 1.0), ${SKIN} })
        for x in [-0.06f32, -0.02, 0.02, 0.06] { p.add(kit.Thing { shape: .Box, at: kit.vec3(x, 0.002, 0.0), size: kit.vec3(0.004, 0.004, 0.12), ${SKIN} }) }`, async (picture) => {
  /** How much of the picture the small shadows make clearly darker. */
  const darker = async (name, taps) => { const without = await picture(`${name}_without`, taps), with_ = await picture(`${name}_with`, [...taps, 'touch']); return without.filter((v, i) => v - with_[i] > 12).length / without.length; };
  const over = await darker('over', ['high']), grazing = await darker('grazing', []);
  assert.ok(over > 0.004, `beside the ridges the small shadows cover ${over} of the picture`);
  assert.ok(grazing < 0.001, `where the sun grazes, ${grazing} of the picture has holes in its glow`);
}));

test('the edge of a shade on skin has no grain', () => drawn(['none'], `
        // a ball of skin with the sun beside it: where the day ends on it, the edge of its own shade runs straight up the picture
        p.sun = kit.vec3(1.0, 0.0, 0.0)
        p.sky = kit.rgb(0x000000)
        p.horizon = kit.rgb(0x000000)
        p.exposure = 3.0
        p.camera = kit.camera(kit.vec3(0.0, 0.0, 1.0), kit.vec3(0.0, 0.0, 0.0), 8.0)
        p.add(kit.Thing { shape: .Ball, at: kit.vec3(0.0, 0.0, 0.0), size: kit.vec3(0.24, 0.24, 0.24), ${SKIN} })`, async (picture) => {
  const seen = await picture('edge', []), wide = 320, high = 200;
  assert.ok(Math.max(...seen) - Math.min(...seen) > 100, 'one side is lit and the other dark');
  // so a dot is about as bright as the one above it and the one below. The ball's own rim, at the picture's sides, is left out
  let grains = 0;
  for (let y = 21; y < high - 20; y++) for (let x = 20; x < 240; x++) if (Math.abs(seen[y * wide + x] - (seen[(y - 1) * wide + x] + seen[(y + 1) * wide + x]) / 2) > 40) grains++;
  assert.ok(grains < 20, `${grains} dots stand out of the edge of the shade as grains`);
}));

test('the shine on hair is wider and weaker where the hair is rougher', () => drawn(['rough'], `
        // black hair hangs straight down in a black world, and the lamp is where the eye is: only the white shine is left, a band across the strands
        p.sun_color = kit.rgb(0x000000)
        p.sky = kit.rgb(0x000000)
        p.horizon = kit.rgb(0x000000)
        p.shade = 0.0
        p.exposure = 5.0
        p.camera = kit.camera(kit.vec3(0.0, 0.0, 1.0), kit.vec3(0.0, 0.0, 0.0), 60.0)
        p.lamp(kit.vec3(0.0, 0.0, 1.0), kit.rgb(0xFFFFFF), 6.0, 6.0)
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, 0.0, -0.05), size: kit.vec3(3.0, 3.0, 0.1), color: kit.rgb(0x000000), stuff: .Hair, rough: if g.on[0] { 0.6 } else { 0.3 } })`, async (picture) => {
  const fine = await picture('fine', []), rough = await picture('rough', ['rough']), up = (v) => Array.from({ length: 200 }, (_, y) => v[y * 320 + 160]);
  /** How bright it is in the middle, and how many dots up the picture are at least half as bright. */
  const band = (v) => { const most = Math.max(...up(v)); return { most, wide: up(v).filter((d) => d > most / 2).length }; };
  const a = band(fine), b = band(rough);
  assert.ok(a.most > 150 && a.wide > 40 && a.wide < 140, `smooth hair shines in a band: ${JSON.stringify(a)}`);
  assert.ok(b.most < a.most - 12, `rougher hair shines weaker: ${JSON.stringify([a, b])}`);
  assert.ok(b.wide > a.wide * 1.4, `rougher hair shines wider: ${JSON.stringify([a, b])}`);
}));
