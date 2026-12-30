// Small pictures drawn through a second camera (`.views`, `p.look_through`, `Thing.screen`): a monitor in one corner of a room shows the other one.
// The view takes nothing from the main picture: with and without it, where no screen is in sight, that is the same to the dot over several moments
// of a moving camera. And no drawing program is made after the loading page, on the low level as well.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const GAME = (look, show) => `namespace game
pub struct Play { steps: u64 }
// A room of two corners. In the left one a monitor on a stand; it shows the right one, behind a wall, where a red ball turns round a candle.
fn look() -> bool { ${look} }
fn show() -> bool { ${show} }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Views").views(2, 320, 240) }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play { steps: 0 } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) { g.steps += 1 }
    fn draw(g: Self, mut p: kit.Picture) {
        let t = g.steps.to_f32() / 60.0
        p.camera = kit.camera(kit.vec3(-2.0, 1.5, 3.0), kit.vec3(-2.2 + t * 0.05, 1.0, 0.0), 55.0)
        p.time = t
        p.sky = kit.rgb(0x101420)
        p.horizon = kit.rgb(0x181C28)
        p.sun_color = kit.rgb(0x606878)
        p.box(kit.vec3(0.0, -0.1, 0.0), kit.vec3(12.0, 0.2, 10.0), kit.rgb(0x605040))
        p.box(kit.vec3(0.0, 1.5, 0.0), kit.vec3(0.2, 3.0, 6.0), kit.rgb(0x807868))
        p.box(kit.vec3(0.0, 1.5, -3.0), kit.vec3(12.0, 3.0, 0.2), kit.rgb(0x807868))
        p.box(kit.vec3(-2.4, 0.4, 0.0), kit.vec3(0.7, 0.8, 0.5), kit.rgb(0x403020))
        p.box(kit.vec3(-2.4, 1.2, -0.02), kit.vec3(1.04, 0.8, 0.14), kit.rgb(0x202020))
        if show() { p.add(kit.Thing { shape: .Box, at: kit.vec3(-2.4, 1.2, 0.07), size: kit.vec3(0.96, 0.72, 0.02), screen: .Some(0) }) }
        p.add(kit.Thing { shape: .Box, at: kit.vec3(-1.3, 0.25, 0.6), size: kit.vec3(0.5, 0.5, 0.5), color: kit.rgb(0x8090A0), turn: kit.turn_about(kit.UP, t) })
        p.ball(kit.vec3(2.5 + std.f32.cos(t * 2.0) * 0.8, 0.6, std.f32.sin(t * 2.0) * 0.8), 0.35, kit.rgb(0xD02020))
        p.cylinder(kit.vec3(2.5, 0.4, 0.0), 0.08, 0.8, kit.rgb(0xE8E0C0))
        p.flame(kit.vec3(2.5, 1.0, 0.0), kit.rgb(0xFFB060), 6.0, 1.0, 0.02)
        p.fire(g.steps, "candle", kit.vec3(2.5, 0.8, 0.0), kit.Fire { wide: 0.06, deep: 0.06, high: 0.2, wild: 0.0 })
        p.flame(kit.vec3(-1.2, 2.2, 1.2), kit.rgb(0xFFC080), 7.0, 0.7, 0.03)
        if look() { p.look_through(0, kit.camera(kit.vec3(4.5, 2.4, 2.4), kit.vec3(2.4, 0.5, -0.2), 55.0)) }
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(g: Self, mut n: kit.Numbers) { n.count("steps", g.steps.to_i64()) }
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
const env = { ...process.env, ORC_WARM: '6', ORC_MOVING: '1' };

test('a monitor shows another corner, and looking through changes nothing else', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-views-')), from = path.join(at, 'from'), to = path.join(at, 'views');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env });
  const see = (look, show, ...more) => {
    fs.writeFileSync(path.join(to, 'game/game.blood'), GAME(look, show));
    const r = orc(to, 'see', '--late', '--at', '0.5s', '--at', '0.55s', '--at', '1s', '--size', '320x180', '--json', ...more);
    const said = JSON.parse(r.stdout);
    assert.equal(r.status, 0, JSON.stringify(said.problems));
    assert.deepEqual(said.late, []);
    return said.looks.map((l) => fs.readFileSync(path.resolve(to, l.file)));
  };
  assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
  for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  for (const d of ['assets', 'plays', 'game']) fs.mkdirSync(path.join(to, d), { recursive: true });

  const without = see(false, false), with_ = see(true, false);
  for (let i = 0; i < without.length; i++) assert.ok(without[i].equals(with_[i]), `moment ${i}: the main picture is another with a view drawn`);
  const dark = see(false, true), shown = see(true, true);
  assert.ok(!dark[2].equals(shown[2]), 'the monitor shows nothing');
  see(true, true, '--level', 'low');
});
