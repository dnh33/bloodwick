// A game's own surface pictures (docs/examples/own-pictures.blood): the example builds and draws, a picture has its true size on a thing of any
// size and stands the right way round, its relief leans the right way, and a file that is missing or no picture is told by its name.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { throwAway } from '../lib/cache.mjs';
import { block, glb } from './glb.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs'), EXAMPLES = path.join(REPO, 'docs/examples');
const run = (cwd, ...args) => new Promise((done) => { const c = spawn(process.execPath, args, { cwd, env: { ...process.env, ORC_WARM: '2' } }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.resume(); c.on('close', (code) => done({ code, out })); });

/** Dots by `(x, y) => [r, g, b]` as a .png. */
function drawn(wide, high, at) {
  const rows = Buffer.alloc(high * (wide * 3 + 1)), part = (name, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(name, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) rows.set(at(x, y), y * (wide * 3 + 1) + 1 + x * 3);
  const head = Buffer.alloc(13); head.writeUInt32BE(wide); head.writeUInt32BE(high, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))]);
}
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
async function made(at, name, text, assets) {
  const from = path.join(at, 'from'), to = path.join(at, name);
  for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
  fs.writeFileSync(path.join(to, 'game/game.blood'), text);
  for (const [f, bytes] of Object.entries(assets)) fs.writeFileSync(path.join(to, 'assets', f), bytes);
  return { to, orc: async (...args) => JSON.parse((await run(to, ORC, ...args, '--json')).out), see: async (...args) => JSON.parse((await run(to, ORC, 'see', '--at', '1', '--no-words', ...args, '--json')).out) };
}
const world = (about, draw) => `namespace game
pub struct Play {}
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Rule")${about} }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play {} }
    fn step(mut _g: Self, _i: kit.Input, mut _s: kit.Sound) {}
    fn draw(_g: Self, mut p: kit.Picture) {
        p.sun = kit.vec3(0.0, 0.0, 1.0)
        p.sun_color = kit.rgb(0xFFFFFF)
        p.sky = kit.rgb(0xFFFFFF)
        p.horizon = kit.rgb(0xFFFFFF)
        p.bloom = 0.0
        p.camera = kit.camera(kit.vec3(0.0, 0.0, 10.0), kit.vec3(0.0, 0.0, 0.0), 40.0)
${draw}
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;

test('a game\'s own surface pictures: true size, the right way round, and mistakes told', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-pictures-'));
  try {
    assert.equal((await run(at, ORC, 'new', path.join(at, 'from'), '--from', 'space')).code, 0);
    const pictures = path.join(at, 'pictures');
    assert.equal((await run(at, path.join(EXAMPLES, 'own-pictures.mjs'), pictures)).code, 0);

    const example = async () => {
      const g = await made(at, 'corner', fs.readFileSync(path.join(EXAMPLES, 'own-pictures.blood'), 'utf8'), Object.fromEntries(fs.readdirSync(pictures).map((f) => [f, fs.readFileSync(path.join(pictures, f))])));
      fs.writeFileSync(path.join(g.to, 'plays/longer.play'), 'expect long = 2.2\nhold longer 60\nexpect long > 3.1\ntap show\nexpect shown = false\n');
      const checked = await g.orc('check');
      assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
      assert.equal(checked.hints, undefined, JSON.stringify(checked.hints));
    };

    // A metre of the ruler: its left half red above and green below, its right half blue. Two boxes and a stretched one of 0.5 to 1 pictures.
    const ruler = async () => {
      const size = [[6, 1, 1], [3, 1, 1]], assets = { 'ruler.png': drawn(64, 32, (x, y) => (x >= 32 ? [0, 0, 255] : y < 16 ? [255, 0, 0] : [0, 255, 0])) };
      const g = await made(at, 'ruler', world('.covering(kit.Covering { color: "ruler.png", metres: 1.0 }).covering(kit.Covering { color: "ruler.png", metres: 1.0, grain: true })', `${size.map(([x, y, z], i) => `        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, ${(1.5 - i * 1.5).toFixed(1)}, 0.0), size: kit.vec3(${x}.0, ${y}.0, ${z}.0), covering: .Some(0) })`).join('\n')}\n        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, -2.0, 0.0), size: kit.vec3(5.0, 1.0, 1.0), covering: .Some(1) })`), assets);
      const seen = await g.see('--size', '800x600', '--out', 'ruler.png');
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      const p = read(path.join(g.to, 'ruler.png')), dots = 300 / Math.tan(Math.PI / 9) / 9.5, kind = (x, y) => { const [r, green, b] = p.at(Math.round(400 + x * dots), Math.round(300 - y * dots)); return r > green + 40 && r > b + 40 ? 'r' : green > r + 40 && green > b + 40 ? 'g' : b > r + 40 && b > green + 40 ? 'b' : '?'; };
      // the middle of the thing is the middle of the picture; it is half as high as wide, so its height comes twice in a metre
      const row = (n, y) => Array.from({ length: n * 2 }, (_, i) => kind(-n / 2 + 0.25 + i * 0.5, y)).join('');
      assert.equal(row(6, 1.5 + 0.12), Array.from({ length: 12 }, (_, i) => ((((-3 + 0.25 + i * 0.5) + 0.5) % 1 + 1) % 1 < 0.5 ? 'r' : 'b')).join(''));
      assert.equal(row(3, 0.12), Array.from({ length: 6 }, (_, i) => ((((-1.5 + 0.25 + i * 0.5) + 0.5) % 1 + 1) % 1 < 0.5 ? 'r' : 'b')).join(''));
      assert.deepEqual([kind(-0.25, 0.12), kind(-0.25, -0.12), kind(-0.25, 0.38), kind(0.25, 0.12)], ['r', 'g', 'g', 'b']);
      // with `grain` its height runs along the long side: twice in each metre from left to right, and its right half lies on one half of the board
      assert.deepEqual(new Set([-1.6, -0.6, 0.4, 1.4].flatMap((x) => [kind(x + 0.12, -1.75), kind(x + 0.37, -1.75), kind(x + 0.12, -2.25), kind(x + 0.37, -2.25)])), new Set(['r', 'g', 'b']));
      const far = [-1.75, -2.25].map((y) => [-1.88, -1.63, -1.38, -1.13, 0.62, 0.87].map((x) => kind(x, y)).join(''));
      assert.ok(far.includes('bbbbbb') && far.some((s) => /^(rg|gr){3}$/.test(s)), far.join(' '));
    };

    // Relief that leans to the picture's right, and one that leans to its top: brighter where the sun stands on that side, on front and lid.
    const relief = async () => {
      const lean = (x, y) => drawn(4, 4, () => [x, y, 0.8].map((v) => Math.round((v + 1) * 127.5))), grey = drawn(4, 4, () => [150, 150, 150]);
      const boxes = [0, 1, 2].map((n) => `        p.add(kit.Thing { shape: .Box, at: kit.vec3(${n * 2 - 2}.0, 0.0, 0.0), size: kit.vec3(1.4, 1.4, 1.4), covering: .Some(${n}) })`).join('\n');
      const about = '.covering(kit.Covering { color: "grey.png" }).covering(kit.Covering { color: "grey.png", relief: "right.png" }).covering(kit.Covering { color: "grey.png", relief: "up.png" })';
      const looks = { front: ['kit.vec3(0.0, 0.0, 10.0)', { right: '1.0, 0.0, 1.0', up: '0.0, 1.0, 1.0' }], back: ['kit.vec3(0.0, 0.0, -10.0)', { right: '-1.0, 0.0, -1.0', up: '0.0, 1.0, -1.0' }], lid: ['kit.vec3(0.0, 10.0, 0.01)', { right: '1.0, 1.0, 0.0', up: '0.0, 1.0, -1.0' }] };
      const g = await made(at, 'relief', world(about, boxes), { 'grey.png': grey, 'right.png': lean(0.6, 0), 'up.png': lean(0, 0.6) }), text = fs.readFileSync(path.join(g.to, 'game/game.blood'), 'utf8');
      for (const [name, [eye, suns]] of Object.entries(looks)) for (const [way, sun] of Object.entries(suns)) {
        fs.writeFileSync(path.join(g.to, 'game/game.blood'), text.replace('p.sun = kit.vec3(0.0, 0.0, 1.0)', `p.sun = kit.vec3(${sun})`).replace('kit.camera(kit.vec3(0.0, 0.0, 10.0)', `kit.camera(${eye}`));
        const seen = await g.see('--size', '400x300', '--out', 'r.png');
        assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
        const p = read(path.join(g.to, 'r.png')), flip = name === 'back' ? -1 : 1, light = [-2, 0, 2].map((x) => p.at(Math.round(200 + flip * x * 150 / Math.tan(Math.PI / 9) / 9.3), 150)[1]);
        assert.ok(way === 'right' ? light[1] > light[0] + 8 && light[1] > light[2] + 8 : light[2] > light[0] + 8 && light[2] > light[1] + 8, `${name}, sun ${way}: even ${light[0]}, leans right ${light[1]}, leans up ${light[2]}`);
      }
    };

    // Everywhere a thing is drawn by another shader: a clear layer, frost, a polished floor, a model's bare part, beside glass and with a surface in WGSL.
    const everywhere = async () => {
      const draw = `        p.polish = .Some(kit.Polish { level: -1.0 })
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, -1.5, 0.0), size: kit.vec3(9.0, 1.0, 9.0), rough: 0.1, covering: .Some(0) })
        p.add(kit.Thing { shape: .Ball, at: kit.vec3(-2.0, 0.0, 0.0), covering: .Some(0), coat: 1.0 })
        p.add(kit.Thing { shape: .Ball, at: kit.vec3(2.0, 0.0, 0.0), covering: .Some(0), own: .Some(0) })
        p.add(kit.Thing { shape: .Ball, at: kit.vec3(-2.0, 1.6, 0.0), covering: .Some(0), frost: 0.02, seed: 1023, own: .None })
        p.add(kit.Thing { shape: .Ball, at: kit.vec3(2.0, 1.6, 0.0), color: kit.rgb(0x20E020), frost: 1.0 })
        p.add(kit.Thing { shape: .Model(0), at: kit.vec3(0.0, 0.0, 0.0), covering: .Some(0) })`;
      const both = glb([block([-0.5, -0.5, -0.5], [0.5, 0.5, 0.5]), block([-0.5, 0.6, -0.1], [0.5, 1.2, 0.1], { name: 'pane', colour: [0.6, 0.7, 0.8, 0.3] })], (j) => { j.materials[1].alphaMode = 'BLEND'; });
      const text = world('.model("both.glb").covering(kit.Covering { color: "red.png" })', draw), own = '    fn surface() -> str { "fn surface(o: Own) -> Own { var out = o; out.color = o.color.gbr; return out; }" }\n';
      const g = await made(at, 'everywhere', text.replace('    fn start(', `${own}    fn start(`), { 'both.glb': both, 'red.png': drawn(4, 4, () => [230, 20, 20]) }), seen = await g.see('--size', '400x300', '--out', 'e.png');
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      const p = read(path.join(g.to, 'e.png')), dots = 150 / Math.tan(Math.PI / 9) / 9.5, at_ = (x, y) => p.at(Math.round(200 + x * dots), Math.round(150 - y * dots)), red = ([r, green, b]) => r > green + 50 && r > b + 50;
      assert.ok(red(at_(-2, 0)) && red(at_(0, 0)), `the clear layer ${at_(-2, 0)}, the model ${at_(0, 0)}`);
      assert.ok(!red(at_(2, 0)) && at_(2, 0)[2] > at_(2, 0)[0] + 50, `the game's own surface goes on top: ${at_(2, 0)}`);
      // frost lies on such a picture, and a thing that has frost but no picture gets none by it
      assert.ok(red(at_(-2, 1.6)), `a little frost on it: ${at_(-2, 1.6)}`);
      assert.ok(!red(at_(2, 1.6)), `all frost and no picture: ${at_(2, 1.6)}`);
    };

    // The thing's `rough` is added to the picture's: at 0 a picture of rough stuff stays rough, and is no mirror all of a sudden.
    const rough = async () => {
      const g = await made(at, 'rough', world('.covering(kit.Covering { color: "grey.png", surface: "rough.png" })', '        p.add(kit.Thing { shape: .Ball, at: kit.vec3(0.0, 0.0, 0.0), size: kit.vec3(5.0, 5.0, 5.0), covering: .Some(0), rough: 0.6 })'), { 'grey.png': drawn(4, 4, () => [90, 90, 90]), 'rough.png': drawn(4, 4, () => [255, 255, 0]) });
      const file = path.join(g.to, 'game/game.blood'), text = fs.readFileSync(file, 'utf8'), light = [];
      for (const v of ['0.0', '0.02', '0.6']) {
        fs.writeFileSync(file, text.replace('rough: 0.6', `rough: ${v}`));
        const seen = await g.see('--size', '200x150', '--out', 'r.png');
        assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
        const p = read(path.join(g.to, 'r.png'));
        light.push(Array.from({ length: 41 }, (_, i) => p.at(80 + i, 75)[1]));
      }
      const apart = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
      assert.ok(apart(light[0], light[1]) <= 20, `0 and 0.02 look different: ${light[0]} and ${light[1]}`);
      assert.ok(apart(light[0], light[2]) > 30, 'and the number does nothing at all');
    };

    const wrong = async () => {
      const g = await made(at, 'wrong', world('.covering(kit.Covering { color: "a.png", metres: 1.0 })', '        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, 0.0, 0.0), covering: .Some(0) })'), {});
      assert.match(JSON.stringify((await g.see()).problems), /assets\/a\.png/);
      fs.writeFileSync(path.join(g.to, 'assets/a.png'), 'no picture');
      assert.match(JSON.stringify((await g.see()).problems), /The surface picture assets\/a\.png can't be used/);
      fs.writeFileSync(path.join(g.to, 'assets/a.png'), drawn(4, 4, () => [9, 9, 9]));
      const file = path.join(g.to, 'game/game.blood');
      fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('covering: .Some(0)', 'covering: .Some(3)'));
      assert.match(JSON.stringify((await g.see()).problems), /has the surface picture 3/);
    };
    // side by side, but not more: each draws in software
    await Promise.all([example().then(ruler), relief(), everywhere().then(wrong), rough()]);
  } finally { throwAway(at); }
});
