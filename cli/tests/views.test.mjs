// Small pictures drawn through a second camera (`.views`, `p.look_through`, `Thing.screen`): a monitor in one corner of a room shows the other one.
// The view takes nothing from the main picture: with and without it, where no screen is in sight, that is the same to the dot over several moments
// of a moving camera. And no drawing program is made after the loading page, on the low level as well.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
// `hidden`: a box before the main camera that only views have, and a ball in the other corner that only the main picture has.
// `lens`: how the view is taken. `told`: the game's own surface reads what the monitor shows.
const GAME = ({ look = true, show = true, hidden = '', lens = '', told = false, figure = false }) => `namespace game
pub struct Play { steps: u64 }
// A room of two corners. In the left one a monitor on a stand; it shows the right one, behind a wall, where a red ball turns round a candle.
fn look() -> bool { ${look} }
fn show() -> bool { ${show} }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Views").views(2, 320, 240) }
    fn surface() -> str { ${told ? '"fn surface(o: Own) -> Own { var out = o; out.glow = o.screen.bgr; return out; }"' : '""'} }
    fn figures() -> Vec<str> { ${figure ? '["strider.glb"]' : '[]'} }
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
        if show() { p.add(kit.Thing { shape: .Box, at: kit.vec3(-2.4, 1.2, 0.07), size: kit.vec3(0.96, 0.72, 0.02), screen: .Some(0), own: ${told ? '.Some(0)' : '.None'} }) }
        p.add(kit.Thing { shape: .Box, at: kit.vec3(-1.3, 0.25, 0.6), size: kit.vec3(0.5, 0.5, 0.5), color: kit.rgb(0x8090A0), turn: kit.turn_about(kit.UP, t) })
        p.ball(kit.vec3(2.5 + std.f32.cos(t * 2.0) * 0.8, 0.6, std.f32.sin(t * 2.0) * 0.8), 0.35, kit.rgb(0xD02020))
        p.cylinder(kit.vec3(2.5, 0.4, 0.0), 0.08, 0.8, kit.rgb(0xE8E0C0))
        p.flame(kit.vec3(2.5, 1.0, 0.0), kit.rgb(0xFFB060), 6.0, 1.0, 0.02)
        p.fire(g.steps, "candle", kit.vec3(2.5, 0.8, 0.0), kit.Fire { wide: 0.06, deep: 0.06, high: 0.2, wild: 0.0 })
        ${hidden}
        ${figure ? 'p.actor(kit.actor("strider.glb", 1.3, kit.vec3(3.4, 0.0, -0.9)))' : ''}
        p.flame(kit.vec3(-1.2, 2.2, 1.2), kit.rgb(0xFFC080), 7.0, 0.7, 0.03)
        if look() { p.look_through(0, kit.camera(kit.vec3(4.5, 2.4, 2.4), kit.vec3(2.4, 0.5, -0.2), 55.0)) }
        ${lens}
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(g: Self, mut n: kit.Numbers) { n.count("steps", g.steps.to_i64()) }
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
const env = { ...process.env, ORC_WARM: '6', ORC_MOVING: '1' };

let at, to;
const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env });
const see = (game, ...more) => {
  fs.writeFileSync(path.join(to, 'game/game.blood'), GAME(game));
  const r = orc(to, 'see', '--late', '--at', '0.5s', '--at', '0.55s', '--at', '1s', '--size', '320x180', '--json', ...more);
  const said = JSON.parse(r.stdout);
  assert.equal(r.status, 0, JSON.stringify(said.problems));
  assert.deepEqual(said.late, []);
  return said.looks.map((l) => fs.readFileSync(path.resolve(to, l.file)));
};
const same = (a, b, what) => a.forEach((picture, i) => assert.ok(picture.equals(b[i]), `moment ${i}: ${what}`));
const other = (a, b, what) => assert.ok(!a[2].equals(b[2]), what);
const green = 'p.add(kit.Thing { shape: .Box, at: kit.vec3(3.0, 0.5, -0.9), color: kit.rgb(0x30E040), only: .Views })\n        p.add(kit.Thing { shape: .Box, at: kit.vec3(-1.6, 1.8, 0.8), color: kit.rgb(0x30E040), casts: false, only: .Views })';
before(() => {
  at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-views-')); to = path.join(at, 'views');
  const from = path.join(at, 'from');
  assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
  for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  for (const d of ['assets', 'plays', 'game']) fs.mkdirSync(path.join(to, d), { recursive: true });
  fs.copyFileSync(path.join(REPO, 'figure/files/strider.glb'), path.join(to, 'assets/strider.glb'));
});
after(() => fs.rmSync(at, { recursive: true, force: true }));

// Two tests of about the same length, for a part of tools/checks.mjs has half an hour (HALVES there). They share no picture, so none is drawn twice.
test('looking through changes nothing in the main picture, and a screen without a picture is told', () => {
  // no screen in sight: the same to the dot with a view drawn and without
  const without = see({ look: false, show: false });
  same(without, see({ show: false }), 'the main picture is another with a view drawn');
  // only the small pictures have the green box, so the main picture doesn't
  same(without, see({ show: false, hidden: green }), 'what is only for views shows in the main picture');
  // nor does it change anything there to look at a figure in the other corner
  same(see({ look: false, show: false, figure: true }), see({ show: false, figure: true }), 'the main picture is another with a figure in a view');
  see({}, '--level', 'low');
  // a screen that `about` has no picture for is told
  fs.writeFileSync(path.join(to, 'game/game.blood'), GAME({ hidden: 'p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, 1.0, 0.0), screen: .Some(60) })' }));
  const told = orc(to, 'see', '--at', '0.5s', '--size', '320x180', '--json');
  assert.match(told.stdout, /number 60 \(`screen`\)/);
});
test('the monitor shows the other corner, and what only views, a lamp at the lens, night, an own surface and a figure do there', () => {
  const shown = see({});
  other(see({ look: false }), shown, 'the monitor shows nothing');
  // only the small pictures have the green box, and only the main one has the ball, so the monitor doesn't
  other(shown, see({ hidden: green }), 'the monitor lacks what is only for views');
  same(shown, see({ hidden: 'p.add(kit.Thing { shape: .Ball, at: kit.vec3(2.5, 1.2, 0.8), casts: false, only: .Main })' }), 'what is only for the main picture shows in the monitor');
  // a lamp at the lens, as at night, and a surface of the game's own on the monitor
  const lamp = see({ lens: 'p.through = .Some(kit.Through { view: 0, camera: kit.camera(kit.vec3(4.5, 2.4, 2.4), kit.vec3(2.4, 0.5, -0.2), 55.0), lamp: 1.0 })' });
  other(shown, lamp, 'the lamp at the lens lights nothing');
  other(lamp, see({ lens: 'p.through = .Some(kit.Through { view: 0, camera: kit.camera(kit.vec3(4.5, 2.4, 2.4), kit.vec3(2.4, 0.5, -0.2), 55.0), lamp: 1.0, night: true })' }), 'night looks like day');
  other(shown, see({ told: true }), "the game's own surface is not told what the monitor shows");
  // a figure stands in the other corner: the monitor shows it
  other(shown, see({ figure: true }), 'the figure is not in the monitor');
});
