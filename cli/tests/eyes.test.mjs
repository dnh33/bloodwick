// An eye, in pictures: `pupil` on a thing draws the iris together or apart around the pupil that is painted, leaves the picture alone without it, and the
// sun's spot stands in an eye that is looked at from very near.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { png } from '../lib/png.mjs';
import { glb } from './glb.mjs';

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
    fn about() -> kit.About { kit.about("Eye").model("eye.glb")${keys.map((k, i) => `.action("${k}", ["Digit${i + 1}"])`).join('')} }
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
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-eyes-'));
  try {
    assert.equal((await run(at, ORC, 'new', path.join(at, 'from'), '--from', 'space')).code, 0);
    const to = path.join(at, 'skin');
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(at, 'from', f), path.join(to, f), { recursive: true });
    fs.mkdirSync(path.join(to, 'plays'));
    fs.mkdirSync(path.join(to, 'assets'));
    fs.writeFileSync(path.join(to, 'assets/eye.glb'), eye);
    fs.writeFileSync(path.join(to, 'game/game.blood'), game(keys, scene));
    await judge(async (name, taps) => {
      fs.writeFileSync(path.join(to, `plays/${name}.play`), `${taps.map((t) => `tap ${t}\n`).join('')}wait 2s\n`);
      const { out } = await run(to, ORC, 'see', `plays/${name}.play`, '--at', '1s', '--level', 'high', '--size', '320x200', '--out', path.join(to, `${name}.png`), '--json'), seen = JSON.parse(out);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      return reds(path.join(to, `${name}.png`));
    });
  } finally { fs.rmSync(at, { recursive: true, force: true }); }
}
// The front half of a ball, 2.4 cm through, that looks along +z: white, a grey iris, and a black pupil that reaches 0.47 of the way to the iris's edge.
const N = 24, R = 0.012, around = [];
for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) { const a = (x / N - 0.5) * 2.6, b = (y / N - 0.5) * 2.6; around.push([Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]); }
const squares = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = y * (N + 1) + x; squares.push([k, k + 1, k + N + 2], [k, k + N + 2, k + N + 1]); }
const eye = glb([{ name: 'eyeball', points: around.map((p) => p.map((v) => v * R)), triangles: squares, normals: squares.flatMap((t) => t.map((k) => around[k])), uv: around.map(([x, y]) => [0.5 + x / 2, 0.5 - y / 2]), colour: [1, 1, 1, 1],
  picture: png(256, 256, (x, y) => { const far = Math.hypot(x - 127.5, y - 127.5) / 256 / 0.155; return far < 0.47 ? 0 : far < 1 ? 120 : 255; }) }], (j) => { j.materials[0].name = 'eyeball'; });

const seen_from = (much) => `p.camera = kit.camera(kit.vec3(0.0, 0.0, 0.30), kit.vec3(0.0, 0.0, 0.0), 4.0)
        p.camera.near = 0.05
        p.sky = kit.rgb(${much})
        p.horizon = kit.rgb(${much})`;

test('a pupil is as wide as the game says, and without it as it was painted', () => drawn(['narrow', 'wide'], `
        ${seen_from('0xC0C0C0')}
        p.sun = kit.vec3(0.0, 1.0, 0.0)
        p.sun_color = kit.rgb(0x000000)
        p.add(kit.Thing { shape: .Model(0), at: kit.Vec3 {}, pupil: if g.on[0] { kit.pupil(0.2) } else if g.on[1] { kit.pupil(0.8) } else { 0.0 } })`, async (picture) => {
  /** How many dots of the middle row belong to the pupil: at most a third as bright as the white beside the iris. */
  const pupil = (v) => { const row = v.slice(100 * 320, 101 * 320), white = Math.max(...row); return row.slice(80, 240).filter((d) => d < white / 3).length; };
  const [narrow, painted, wide] = [await picture('narrow', ['narrow']), await picture('painted', []), await picture('wide', ['wide'])].map(pupil);
  assert.ok(narrow > 4 && painted > narrow * 1.6 && wide > painted * 1.3, `the pupil is ${narrow}, ${painted} and ${wide} dots wide`);
}));

test('the sun stands in an eye that is looked at from very near', () => drawn(['none'], `
        ${seen_from('0x000000')}
        // over the shoulder: its spot falls into the black pupil
        p.sun = kit.vec3(0.10, 0.12, 1.0)
        p.add(kit.Thing { shape: .Model(0), at: kit.Vec3 {}, pupil: kit.pupil(0.8) })`, async (picture) => {
  // only the black pupil: the iris begins thirty dots from the middle
  const v = await picture('sun', []), middle = [];
  for (let y = 84; y < 116; y++) for (let x = 144; x < 176; x++) middle.push(v[y * 320 + x]);
  const sorted = [...middle].sort((a, b) => a - b), dark = sorted[Math.floor(sorted.length / 4)], most = sorted.at(-1);
  assert.ok(most > dark + 60, `the brightest dot in the pupil has ${most}, the pupil itself ${dark}`);
}));
