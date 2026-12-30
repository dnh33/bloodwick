// Every lamp of a picture (docs/examples/lamp-lit-restaurant.blood, `.every_lamp()`): the example builds and plays, and in real pictures a lamp that is only in
// the list lights walls, a cone, a figure's place and lit writing just as it does with a place of its own, on every level, while without it all is dark there.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs'), EXAMPLES = path.join(REPO, 'docs/examples');
const run = (cwd, ...args) => new Promise((done) => { const c = spawn(process.execPath, args, { cwd, env: { ...process.env, ORC_WARM: '2' } }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.resume(); c.on('close', (code) => done({ code, out })); });

/** What `orc see` wrote, 8 bits, three or four numbers for each dot: the colours alone. */
function read(file) {
  const b = fs.readFileSync(file), wide = b.readUInt32BE(16), high = b.readUInt32BE(20), n = b[25] === 6 ? 4 : 3, data = [];
  assert.deepEqual([b[24], b[28]], [8, 0]);
  for (let i = 8; i < b.length;) { const long = b.readUInt32BE(i); if (b.toString('latin1', i + 4, i + 8) === 'IDAT') data.push(b.subarray(i + 8, i + 8 + long)); i += 12 + long; }
  const raw = inflateSync(Buffer.concat(data)), line = wide * n, out = Buffer.alloc(line * high);
  for (let y = 0; y < high; y++) for (let x = 0; x < line; x++) {
    const a = x >= n ? out[y * line + x - n] : 0, u = y ? out[(y - 1) * line + x] : 0, c = x >= n && y ? out[(y - 1) * line + x - n] : 0, p = a + u - c, [pa, pb, pc] = [a, u, c].map((v) => Math.abs(p - v));
    out[y * line + x] = raw[y * (line + 1) + 1 + x] + [0, a, u, (a + u) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? u : c][raw[y * (line + 1)]];
  }
  return Array.from({ length: wide * high * 3 }, (_, i) => out[Math.floor(i / 3) * n + i % 3]);
}

// Four lamps in a dark room, one of them a cone, and a sign that takes their light. `thieves`: as many far above as the level has places. They count more, and light nothing here.
const scene = (thieves, every) => `namespace game
pub struct Play { level: u32 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Lamps")${every ? '.every_lamp()' : ''} }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, detail: u32) -> Self { Play { level: detail } }
    fn step(mut _g: Self, _i: kit.Input, mut _s: kit.Sound) {}
    fn draw(g: Self, mut p: kit.Picture) {
        p.sun_color = kit.rgb(0x000000)
        p.sky = kit.rgb(0x000000)
        p.horizon = kit.rgb(0x000000)
        p.shade = 0.0
        p.camera = kit.camera(kit.vec3(0.0, 2.0, 5.0), kit.vec3(0.0, 1.0, 0.0), 60.0)
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, -0.5, 0.0), size: kit.vec3(12.0, 1.0, 12.0), color: kit.rgb(0xC0B0A0) })
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, 1.5, -2.5), size: kit.vec3(12.0, 3.0, 0.2), color: kit.rgb(0xA0B0C0) })
        p.add(kit.Thing { shape: .Ball, at: kit.vec3(0.6, 0.5, 0.0), size: kit.vec3(1.0, 1.0, 1.0), color: kit.rgb(0xC08040), metal: 1.0, rough: 0.3 })
        // each of these has a shader of its own, and the floor mirrors them all
        p.add(kit.Thing { shape: .Box, at: kit.vec3(-0.9, 0.4, 0.6), size: kit.vec3(0.6, 0.8, 0.6), color: kit.rgb(0x803020), coat: 0.8, coat_rough: 0.1 })
        p.add(kit.Thing { shape: .Cylinder, at: kit.vec3(1.9, 0.4, 0.2), size: kit.vec3(0.5, 0.8, 0.5), color: kit.rgb(0x506070), frost: 0.7 })
        p.polish = .Some(kit.Polish { level: 0.0, wet: 0.3 })
        p.sign(kit.Sign { at: kit.vec3(-1.5, 1.2, -2.38), wide: 1.6, high: 0.5, color: kit.rgb(0xF0F0F0), lit: true, text: "OPEN" })
        p.lamp(kit.vec3(-1.6, 1.6, -1.6), kit.rgb(0xFFB060), 4.0, 0.5)
        p.lamp(kit.vec3(1.8, 0.8, 0.8), kit.rgb(0x80B0FF), 4.0, 0.4)
        p.lamp(kit.vec3(3.0, 2.4, -2.0), kit.rgb(0xFFFFFF), 3.0, 0.4)
        p.lamps.push(kit.Lamp { at: kit.vec3(0.3, 2.6, -1.0), color: kit.rgb(0xFFFFFF), reach: 5.0, bright: 1.0, aim: kit.vec3(-0.2, -1.0, 0.1), cone: 40.0, soft: 0.4 })
        if ${thieves} { for i in 0..[4u64, 12, 16][g.level.to_u64()] { p.lamp(kit.vec3(i.to_f32(), 60.0, 0.0), kit.rgb(0xFFFFFF), 50.0, 900.0) } }
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;

test('a lamp in the list of every lamp lights as one with a place of its own', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-lamps-'));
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
      const g = made('restaurant', fs.readFileSync(path.join(EXAMPLES, 'lamp-lit-restaurant.blood'), 'utf8'));
      fs.writeFileSync(path.join(g.to, 'plays/all.play'), 'expect all = true\ntap all\nexpect all = false\n');
      const checked = await g.orc('check');
      assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
    };
    const pictures = async (name, thieves, every) => {
      const g = made(name, scene(thieves, every)), out = {};
      for (const level of ['high', 'medium', 'low']) {
        const file = path.join(g.to, `${level}.png`), seen = await g.orc('see', '--at', '1', '--no-words', '--level', level, '--size', '480x300', '--out', file);
        // without the list nothing lights this room, and `orc see` says so
        if (name === 'lost') assert.match(JSON.stringify(seen.problems), /the whole picture is one colour/); else assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
        out[level] = read(file);
      }
      return out;
    };
    const [own, listed, lost] = await Promise.all([pictures('own', false, false), pictures('listed', true, true), pictures('lost', true, false), example()]);
    const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    for (const level of ['high', 'medium', 'low']) {
      const off = own[level].map((v, i) => Math.abs(v - listed[level][i])), said = `${level}: ${JSON.stringify({ own: mean(own[level]), listed: mean(listed[level]), lost: mean(lost[level]), off: mean(off), most: off.reduce((a, b) => Math.max(a, b)) })}`;
      console.log(said);
      assert.ok(mean(own[level]) > 15 && mean(lost[level]) < mean(own[level]) / 4, `this test measures nothing. ${said}`);
      assert.ok(mean(off) < 0.05 && off.every((v) => v <= 3), said);
    }
  } finally { fs.rmSync(at, { recursive: true, force: true }); }
});
