// Marks that stay (`p.mark`, a kit.Mark): blood lies on a wall and on cloth, over the edge between them too, on every level; what stands beside it stays
// as it was; it is there on a surface of the game's own; and the example builds, plays and draws. A wound (`Bones.mark`) goes along with an arm, and a
// blow takes a hand off (`Bones.cut`).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { throwAway } from '../lib/cache.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
// The dots of a picture that `orc see` wrote: 8 bits for each of 3 or 4 numbers.
function dots(file) {
  const all = fs.readFileSync(file), parts = [];
  for (let at = 8; at < all.length; at += all.readUInt32BE(at) + 12) if (all.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(all.subarray(at + 8, at + 8 + all.readUInt32BE(at)));
  const width = all.readUInt32BE(16), height = all.readUInt32BE(20), each = all[25] === 6 ? 4 : 3, row = width * each, raw = zlib.inflateSync(Buffer.concat(parts)), out = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < row; x++) {
    const left = x < each ? 0 : out[y * row + x - each], up = y ? out[(y - 1) * row + x] : 0, corner = y && x >= each ? out[(y - 1) * row + x - each] : 0;
    const p = left + up - corner, [a, b, c] = [left, up, corner].map((v) => Math.abs(p - v)), how = raw[y * (row + 1)];
    out[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, left, up, (left + up) >> 1, a <= b && a <= c ? left : b <= c ? up : corner][how];
  }
  return { width, height, each, pixels: out };
}
// A pale wall with a chest under a cloth before it. The marks come from MARKS.
const GAME = `namespace game
pub struct Play { steps: u64 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Marks") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play { steps: 0 } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) { g.steps += 1 }
    fn draw(_g: Self, mut p: kit.Picture) {
        p.camera = kit.camera(kit.vec3(0.0, 1.0, 3.0), kit.vec3(0.0, 1.0, 0.0), 45.0)
        p.sun = kit.vec3(0.3, 0.6, 0.8)
        p.solid(kit.block(kit.vec3(0.0, 1.0, -0.1), kit.vec3(8.0, 4.0, 0.2)), kit.rgb(0xB0A898)) ; p.of(.Stone)
        p.solid(kit.block(kit.vec3(0.6, 0.4, 0.2), kit.vec3(0.8, 0.8, 0.4)), kit.rgb(0xC9BFAA)) ; p.of(.Cloth)
        // MARKS
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
const marked = (...marks) => GAME.replace('// MARKS', marks.map((m) => `p.mark(kit.Mark { ${m} })`).join('\n        '));

test('blood lies on wall and cloth, on every level, and changes nothing beside it', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-marks-')), from = path.join(at, 'from'), to = path.join(at, 'marks');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    const see = (text, level) => {
      fs.writeFileSync(path.join(to, 'game/game.blood'), text);
      const seen = JSON.parse(orc(to, 'see', '--level', level, '--size', '320x200', '--no-words', '--json', '--out', 'seen.png').stdout);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      return dots(path.join(to, 'seen.png'));
    };
    // how bright the green is in a part of the picture, 0 to 255: blood has next to none
    const green = ({ width, height, each, pixels }, a, b, c, d) => {
      let sum = 0, count = 0;
      for (let y = Math.round(height * c); y < height * d; y++) for (let x = Math.round(width * a); x < width * b; x++) { sum += pixels[(y * width + x) * each + 1]; count++; }
      return sum / count;
    };
    const wall = [0.29, 0.34, 0.42, 0.47], cloth = [0.64, 0.70, 0.70, 0.76];
    const blood = ['at: kit.vec3(-0.75, 1.0, 0.0), wide: 0.8, high: 0.8, seed: 4', 'at: kit.vec3(0.6, 0.4, 0.4), wide: 0.7, high: 0.7, seed: 8, wet: 1.0'];
    for (const level of ['low', 'high']) {
      const bare = see(GAME, level), on = see(marked(...blood), level);
      for (const [name, spot] of [['wall', wall], ['cloth', cloth]]) assert.ok(green(on, ...spot) < green(bare, ...spot) * 0.5, `${level}, ${name}: ${green(bare, ...spot)} without and ${green(on, ...spot)} with blood`);
      // one that hangs in the air touches nothing. The sky that corners see is then kept as another kind of number, so a few dots may be rounded otherwise
      const air = see(marked('at: kit.vec3(0.0, 1.0, 1.0)'), level).pixels;
      let most = 0;
      for (let i = 0; i < air.length; i++) most = Math.max(most, Math.abs(air[i] - bare.pixels[i]));
      assert.ok(most <= 6, `${level}: a mark that lies on nothing changed a dot by ${most} of 255`);
    }
    // small ones run from round beginnings: they all begin at one height, below the middle, and with straight edges a whole row of dots would turn red there at once
    const near = marked(...[3, 9, 11, 20].map((seed, i) => `at: kit.vec3(${(i * 0.12 - 0.18).toFixed(2)}, 1.0, 0.0), wide: 0.10, high: 0.16, wet: 0.8, seed: ${seed}`))
      .replace('kit.vec3(0.0, 1.0, 3.0), kit.vec3(0.0, 1.0, 0.0), 45.0', 'kit.vec3(0.0, 1.0, 0.42), kit.vec3(0.0, 1.0, 0.0), 45.0');
    const { width, height, each, pixels } = see(near, 'low'), red = (x, y) => pixels[(y * width + x) * each] > pixels[(y * width + x) * each + 1] * 1.4;
    let straight = 0, some = 0;
    for (let y = Math.round(height * 0.47); y < height; y++) {
      let row = 0;
      for (let x = 0; x < width; x++) { some += red(x, y); row += red(x, y) && !red(x, y - 1); }
      straight = Math.max(straight, row);
    }
    assert.ok(some > 800, `only ${some} dots of blood`);
    assert.ok(straight < 14, `${straight} dots of blood begin in one row: a straight edge`);
    const own = marked(...blood).replace('.of(.Stone)', '.of(.Stone) ; p.things[0].own = .Some(0)').replace('    fn meshes', '    fn surface() -> str { "fn surface(o: Own) -> Own { var c = o; c.color = vec3f(0.6, 0.6, 0.5); return c; }" }\n    fn meshes');
    assert.ok(green(see(own, 'high'), ...wall) < 60, 'the mark is not on a surface of the game\'s own');
    // the first mark comes in the middle of a game. A place with nothing but one that isn't seen has what it needs ready before
    const later = GAME.replace('// MARKS', 'if _g.steps >= 6 { p.mark(kit.Mark { at: kit.vec3(-0.75, 1.0, 0.0), wide: 0.8, high: 0.8, seed: 4 }) }');
    const named = later.replace('kit.about("Marks")', 'kit.about("Marks").place("blow")').replace('    fn state', '    fn draw_place(_g: Self, _name: str, mut p: kit.Picture) { p.mark(kit.Mark { at: kit.vec3(0.0, 1.0, 0.0), much: 0.0 }) }\n    fn state');
    for (const [text, ready] of [[later, false], [named, true]]) {
      fs.writeFileSync(path.join(to, 'game/game.blood'), text);
      const seen = JSON.parse(orc(to, 'see', '--at', '0.2s', '--size', '320x200', '--no-words', '--json', '--out', 'seen.png', ...(ready ? ['--late'] : [])).stdout);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      assert.ok(green(dots(path.join(to, 'seen.png')), ...wall) < 80, 'the late mark is not there');
      if (ready) assert.deepEqual(seen.late, []);
    }
    fs.copyFileSync(path.join(REPO, 'docs/examples/marks.blood'), path.join(to, 'game/game.blood'));
    const play = '# Two throws more, then all gone.\nseed 1\nwait 10\ntap throw\nwait 5\ntap throw\nwait 2\nexpect marks = 7\ntap clean\nwait 2\nexpect marks = 0\n';
    fs.writeFileSync(path.join(to, 'plays/throw.play'), play);
    const played = orc(to, 'play', 'throw', '--json');
    assert.equal(played.status, 0, played.stdout + played.stderr);
  } finally { throwAway(at); }
});

const ARM = `namespace game
pub struct Play { man: kit.Actor, bones: bones.Bones, steps: u32 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Arm").place("wounds") }
    fn figures() -> Vec<str> { ["strider.glb"] }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _level: u32) -> Self { Play { man: kit.actor("strider.glb", 1.8, kit.Vec3 {}), steps: 0, bones: strider_bones().limb("elbow.R", "hand.R", 0.06) } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) {
        g.steps += 1
        if g.steps < 40 { g.man.stay("Stand", 0.0) } else { g.man.play("Wave") }
        g.man.step(kit.Vec3 {}, kit.vec3(0.0, 0.0, 1.0))
        if g.steps == 5 {
            let mid = g.bones.joint(g.man, "elbow.R").at.mix(g.bones.joint(g.man, "hand.R").at, 0.5)
            if g.bones.first(g.man, mid.plus(kit.vec3(0.0, 0.0, 1.0)), mid, 0.01) is .Some(met) {
                g.bones.mark(mut g.man, met.limb, kit.Mark { at: met.at, turn: kit.facing(kit.vec3(0.0, 0.0, 1.0)), wide: 0.3, high: 0.3, deep: 0.12, color: .Some(kit.rgb(0x00D010)), grown: 0.05, seed: 3 }, 0.4, 0.0)
            }
        }
    }
    fn draw(g: Self, mut p: kit.Picture) {
        p.camera = kit.camera(kit.vec3(0.0, 1.2, 4.0), kit.vec3(0.0, 1.2, 0.0), 45.0)
        p.sun = kit.vec3(0.2, 0.6, 0.9)
        // close behind it: what falls through the arm would lie there
        p.box(kit.vec3(0.0, 1.0, -0.3), kit.vec3(8.0, 5.0, 0.2), kit.rgb(0xB0A898))
        p.actor(g.man)
    }
    fn draw_place(g: Self, _name: str, mut p: kit.Picture) { g.draw(mut p) ; let a = g.man.clone() ; a.mark(kit.BodyMark { joint: "hand.R", mark: kit.Mark { at: kit.Vec3 {}, much: 0.0 } }) ; p.actor(a) }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(g: Self, mut n: kit.Numbers) { n.count("marks", g.man.marks.len().to_i64()) ; n.number("grown", if g.man.marks.is_empty() { 0.0 } else { g.man.marks[0].mark.grown }) }
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
// Where the green dots are, and how many.
function greenIn({ width, height, each, pixels }) {
  let n = 0, x = 0, y = 0, left = width, right = 0;
  for (let i = 0; i < width * height; i++) {
    const [r, g, b] = pixels.subarray(i * each, i * each + 3);
    if (g < 40 || g < 1.6 * r || g < 1.6 * b) continue;
    n++; x += i % width; y += Math.floor(i / width); left = Math.min(left, i % width); right = Math.max(right, i % width);
  }
  return { n, x: x / n, y: y / n, wide: right - left };
}
// A body whose joints the game sets itself: the forearm swings out from the elbow, and a blow meets it on the way.
const BENT = `namespace game
pub struct Play { hurt: kit.Worn, steps: u32 }
const ELBOW: kit.Vec3 = kit.Vec3 { x: -29.0, y: 118.0, z: 0.0 }
fn Play.arm(g: Play) -> kit.Bone { kit.Bone { rest: ELBOW, at: ELBOW, turn: kit.turn_about(kit.vec3(0.0, 0.0, 1.0), if g.steps < 40 { -0.5f32 } else { -2.9 }) } }
fn man() -> kit.Thing { kit.Thing { shape: .Model(0), at: kit.Vec3 {}, size: kit.vec3(0.009, 0.009, 0.009), bones: .Some(0) } }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Bent").model("strider.glb").place("wounds") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _level: u32) -> Self { Play { hurt: kit.Worn {}, steps: 0 } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) {
        g.steps += 1
        g.hurt.step()
        if g.steps == 5 {
            // halfway down the forearm, on its front
            let arm = g.arm()
            let at = arm.at.plus(arm.turn.apply(kit.vec3(0.0, -14.0, 5.0))).times(0.009)
            g.hurt.hit(man(), .Some(arm), kit.Mark { at, turn: kit.facing(kit.vec3(0.0, 0.0, 1.0)), wide: 0.3, high: 0.3, deep: 0.12, color: .Some(kit.rgb(0x00D010)), grown: 0.05, seed: 3 }, 0.4, 0.0)
        }
    }
    fn draw(g: Self, mut p: kit.Picture) {
        p.camera = kit.camera(kit.vec3(0.0, 1.2, 4.0), kit.vec3(0.0, 1.2, 0.0), 45.0)
        p.sun = kit.vec3(0.2, 0.6, 0.9)
        p.box(kit.vec3(0.0, 1.0, -0.3), kit.vec3(8.0, 5.0, 0.2), kit.rgb(0xB0A898))
        for r in [(0.0f32, 95.0f32, 0.0f32), (0.0, 118.0, 0.0), (0.0, 154.0, 4.0), (0.0, 168.0, 6.0), (26.0, 148.0, 0.0), (29.0, 118.0, 0.0), (29.0, 90.0, 3.0), (-26.0, 148.0, 0.0), (-29.0, 118.0, 0.0), (-29.0, 90.0, 3.0), (11.0, 92.0, 0.0), (11.0, 48.0, 2.0), (-11.0, 92.0, 0.0), (-11.0, 48.0, 2.0), (0.0, 98.0, -12.0), (0.0, 90.0, -52.0)] {
            let rest = kit.vec3(r.0, r.1, r.2)
            p.bones.push(kit.Bone { rest, at: rest, turn: kit.Turn {} })
        }
        let arm = g.arm()
        p.bones[8] = arm
        p.bones[9] = kit.Bone { at: arm.at.plus(arm.turn.apply(p.bones[9].rest.minus(arm.rest))), turn: arm.turn, ..p.bones[9] }
        p.add_worn(man(), g.hurt)
    }
    fn draw_place(g: Self, _name: str, mut p: kit.Picture) { let q = g.clone() ; q.hurt.mark(kit.Mark { at: kit.Vec3 {}, stain: .Soot, much: 0.0 }, 0.0, 0.0) ; q.draw(mut p) }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(g: Self, mut n: kit.Numbers) { n.count("marks", g.hurt.marks.len().to_i64()) }
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
for (const [what, game, rises] of [['a figure', ARM, 60], ['a body whose joints the game sets', BENT, 15]]) test(`a wound lies on an arm of ${what} where a blow met it, grows there, goes along when the arm is raised, and is on nothing else`, () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-wounds-')), from = path.join(at, 'from'), to = path.join(at, 'wounds');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    fs.copyFileSync(path.join(REPO, 'figure/files/strider.glb'), path.join(to, 'assets/strider.glb'));
    fs.writeFileSync(path.join(to, 'game/game.blood'), game);
    if (game === ARM) assert.equal(orc(to, 'bones', 'assets/strider.glb').status, 0);
    const shot = (time, level) => {
      const seen = JSON.parse(orc(to, 'see', '--at', time, '--level', level, '--late', '--size', '480x360', '--no-words', '--json', '--out', 'seen.png').stdout);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      assert.deepEqual(seen.late, []);
      return greenIn(dots(path.join(to, 'seen.png')));
    };
    const [small, down, up] = [shot('0.1s', 'low'), shot('0.6s', 'low'), shot('1.6s', 'medium')];
    assert.ok(small.n < down.n * 0.7, `it doesn't grow: ${small.n} dots, then ${down.n}`);
    assert.ok(down.n > 100 && up.n > 60, `too little of it: ${down.n} dots with the arm down, ${up.n} raised`);
    assert.ok(down.y - up.y > rises, `it stayed behind: ${down.y} down the picture, then ${up.y}`);
    assert.ok(down.wide < 45, `it is on more than the arm: ${down.wide} dots wide`);
  } finally { throwAway(at); }
});
// The strider in green loses its right hand with half of the lower arm in the fifth step. It lies beside it then.
const CUT = `namespace game
pub struct Play { man: kit.Actor, bones: bones.Bones, pieces: Vec<kit.Piece>, steps: u32 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Cut").place("cut") }
    fn figures() -> Vec<str> { ["strider.glb"] }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _level: u32) -> Self {
        let man = kit.actor("strider.glb", 1.8, kit.Vec3 {})
        man.color = kit.rgb(0x20E020)
        Play { man, steps: 0, pieces: [], bones: strider_bones().limb("elbow.R", "hand.R", 0.06).comes_off(.Forearm) }
    }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) {
        g.steps += 1
        g.man.stay("Stand", 0.0)
        g.man.step(kit.Vec3 {}, kit.vec3(0.0, 0.0, 1.0))
        let mid = g.bones.joint(g.man, "elbow.R").at.mix(g.bones.joint(g.man, "hand.R").at, 0.5)
        if g.steps == 5 && CUTS { if g.bones.first(g.man, mid.plus(kit.vec3(0.0, 0.0, 1.0)), mid, 0.01) is .Some(met) {
            if g.bones.cut(mut g.man, met, kit.vec3(-1.8, 0.0, 0.8)) is .Some(q) { g.pieces.push(q) }
        } }
        for i in 0..g.pieces.len() { g.pieces[i].step([kit.block(kit.vec3(0.0, -0.1, 0.0), kit.vec3(8.0, 0.2, 8.0))]) }
    }
    fn draw(g: Self, mut p: kit.Picture) {
        p.camera = if NEAR { kit.camera(kit.vec3(-0.26, 0.4, 0.9), kit.vec3(-0.26, 0.95, 0.0), 30.0) } else { kit.camera(kit.vec3(-0.4, 1.0, 4.0), kit.vec3(-0.4, 0.8, 0.0), 45.0) }
        p.sun = kit.vec3(0.2, 0.6, 0.9)
        p.less_gore = LESS
        p.box(kit.vec3(0.0, -0.1, 0.0), kit.vec3(8.0, 0.2, 8.0), kit.rgb(0xB0A898))
        p.box(kit.vec3(0.0, 1.0, -1.0), kit.vec3(8.0, 5.0, 0.2), kit.rgb(0xB0A898))
        p.actor(g.man)
        for q in g.pieces { p.piece(q) }
    }
    fn draw_place(g: Self, _name: str, mut p: kit.Picture) { g.draw(mut p) ; let a = g.man.clone() ; a.cut(kit.Cut { joint: "hand.R", out: kit.AHEAD }) ; p.actor(a) }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(g: Self, mut n: kit.Numbers) { n.count("pieces", g.pieces.len().to_i64()) }
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
test('a hand comes off where a blow meets the arm, lies beside the figure, and with less gore the picture is as if nothing had happened', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-cuts-')), from = path.join(at, 'from'), to = path.join(at, 'cuts');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    fs.copyFileSync(path.join(REPO, 'figure/files/strider.glb'), path.join(to, 'assets/strider.glb'));
    assert.equal(orc(to, 'bones', 'assets/strider.glb').status, 0);
    const shot = (cuts, less, level, near = false) => {
      fs.writeFileSync(path.join(to, 'game/game.blood'), CUT.replace('CUTS', cuts).replace('LESS', less).replace('NEAR', near));
      const run = orc(to, 'see', '--at', '2s', '--level', level, '--late', '--size', '480x360', '--no-words', '--json', '--out', 'seen.png'), seen = JSON.parse(run.stdout);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      assert.deepEqual(seen.late, []);
      return dots(path.join(to, 'seen.png'));
    };
    // how many dots in a part of the picture are the figure's, and how many are flesh
    const count = ({ width, each, pixels }, a, b, c, d) => {
      let [body, flesh] = [0, 0];
      for (let y = c; y < d; y++) for (let x = a; x < b; x++) { const [r, g, b] = pixels.subarray((y * width + x) * each); if (g > 40 && g > 1.6 * r && g > 1.6 * b) body++; if (r > 40 && r > 2 * g && r > 2 * b) flesh++; }
      return { body, flesh };
    };
    const [hand, floor, all] = [[246, 264, 172, 192], [0, 60, 262, 310], [0, 480, 0, 360]], seen = {};
    for (const level of ['low', 'high']) {
      const whole = seen[level] = shot(false, false, level), cut = shot(true, false, level);
      assert.ok(count(whole, ...hand).body > 100 && count(whole, ...floor).body === 0, `${level}: the whole figure isn't where this test looks`);
      assert.ok(count(cut, ...hand).body < 10, `${level}: the hand is still on it`);
      // the end looks at the ground, so from below
      const [none, flesh] = [false, true].map((cuts) => count(shot(cuts, false, level, true), ...all).flesh);
      assert.ok(none === 0 && flesh > 100, `${level}: no flesh where it came off: ${flesh} dots, ${none} before`);
      assert.ok(count(cut, ...floor).body > 60, `${level}: the hand doesn't lie on the floor`);
    }
    assert.ok(shot(true, true, 'low').pixels.equals(seen.low.pixels), 'with less gore something is gone, or lies about');
  } finally { throwAway(at); }
});
