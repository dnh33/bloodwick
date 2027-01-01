// Running water (docs/examples/stream.blood): the cave builds, and a stream draws on every level: one sees its bed through it, it runs, it is white
// at its fall and not where it lies still, and between the threads of the fall one sees the rock.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';
import { middle } from './png.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
// A stream over red ground, seen from above at z -1.5, where it is calm, or from before at its fall a metre further down.
const STREAM = (eye, aim) => `namespace game
pub struct Play { steps: u64, water: kit.Stream }
priv fn brook() -> kit.Stream {
    kit.stream([kit.Bend { at: kit.vec3(0.0, 1.0, 1.0), wide: 2.0, fast: 0.4 }, kit.Bend { at: kit.vec3(0.0, 0.98, -3.0), wide: 2.0, fast: 0.4 }, kit.Bend { at: kit.vec3(0.0, -0.4, -3.3), wide: 2.0, fast: 0.4 }, kit.Bend { at: kit.vec3(0.0, -0.45, -9.0), wide: 2.0, fast: 0.4 }], [], 0.08)
}
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Small") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [brook().mesh()] }
    fn surface() -> str { "\${kit.WATER} fn surface(o: Own) -> Own { return stream_water(o); }" }
    fn start(_seed: u64, _detail: u32) -> Self { Play { steps: 0, water: brook() } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) { g.steps += 1 }
    fn draw(g: Self, mut p: kit.Picture) {
        p.time = g.steps.to_f32() * kit.STEP
        p.camera = kit.camera(kit.vec3(${eye}), kit.vec3(${aim}), 30.0)
        p.sun = kit.vec3(0.2, 0.9, -0.4)
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, 0.3, -1.0), size: kit.vec3(9.0, 1.0, 3.7), color: kit.rgb(0xE02010) })
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, -1.2, -6.0), size: kit.vec3(9.0, 1.0, 6.0), color: kit.rgb(0xE02010) })
        p.add(g.water.thing(0, 0))
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(g: Self, mut n: kit.Numbers) { n.count("steps", g.steps.to_i64()) }
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;

test('a stream runs over its bed, and is white where it falls', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-stream-')), to = path.join(at, 'stream'), GAME = path.join(to, 'game/game.blood');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', path.join(at, 'from'), '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(at, 'from', f))) fs.cpSync(path.join(at, 'from', f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    const see = (name, ...more) => {
      const seen = JSON.parse(orc(to, 'see', '--size', '240x180', '--json', '--out', name, ...more).stdout);
      assert.equal(seen.verdict, 'pass', `${name}: ${JSON.stringify(seen.problems)}`);
      return (n, half) => middle(path.join(to, name.replace('.png', n)), half);
    };
    for (const level of ['low', 'medium', 'high']) {
      // above its calm part, and before its fall
      fs.writeFileSync(GAME, STREAM('0.0, 3.0, -1.4', '0.0, 1.0, -1.5'));
      const seen = see(`${level}.png`, '--level', level, '--at', '1s', '--at', '1.4s', '--from', '0,3,-1.4', '--to', '0,1,-1.5', '--from', '0,0.6,-7', '--to', '0,0.35,-3.2');
      const calm = seen('-1.00s-camera1.png', 40), fall = seen('-1.00s-camera2.png', 12);
      assert.ok(calm[0] > calm[1] * 1.25 && calm[0] > 40, `on ${level} the bed isn't seen through calm water: ${calm}`);
      assert.ok(fall[1] > 80 && fall[1] / fall[0] > 1.25 * calm[1] / calm[0], `on ${level} the fall isn't white: ${fall} after ${calm}`);
      const moved = [1, 2].map((c) => [3, 6, 12].some((half) => { const [a, b] = ['1.00s', '1.40s'].map((t) => seen(`-${t}-camera${c}.png`, half)); return a.some((v, i) => Math.abs(v - b[i]) > 1); }));
      assert.deepEqual(moved, [true, true], `on ${level} the water stands still`);
    }
    fs.writeFileSync(GAME, fs.readFileSync(path.join(REPO, 'docs/examples/stream.blood'), 'utf8'));
    fs.writeFileSync(path.join(to, 'plays/on.play'), 'expect wet = true\nexpect z > 1.1\nhold on 1s\nexpect z < 0.1\n');
    const checked = JSON.parse(orc(to, 'check', '--json').stdout);
    assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
  } finally { throwAway(at); }
});
