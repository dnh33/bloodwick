// orc bones, from a figure's file to the rules of a game: they get the same joints, to the bit, with the file and without it, drawn or not, and when a
// game for two goes back a few steps. Needs what `orc doctor --install` brings, but no browser.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';
import { outdated } from '../lib/bones.mjs';
import { build } from '../lib/project.mjs';
import { Game } from '../web/game.js';

const REPO = path.join(import.meta.dirname, '../..'), at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-bones-')), game = path.join(at, 'game');
after(() => throwAway(at));
const orc = (cwd, ...args) => { const r = spawnSync(process.execPath, [path.join(REPO, 'cli/orc.mjs'), ...args, '--json'], { cwd, encoding: 'utf8' }); return { code: r.status, json: JSON.parse(r.stdout) }; };
const STRIDER = fs.readFileSync(path.join(REPO, 'figure/files/strider.glb'));
const PLAY = `namespace game
pub struct Play { man: kit.Actor, bones: bones.Bones, steps: u32, hits: [u32; 3], along: f32, hand: kit.Vec3 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Blows").action("look", ["KeyL"]) }
    fn figures() -> Vec<str> { ["strider.glb"] }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _level: u32) -> Self {
        Play { man: kit.actor("strider.glb", 1.8, kit.Vec3 {}), steps: 0, hits: [0, 0, 0], along: 0.0, hand: kit.Vec3 {}
            bones: strider_bones().limb("shoulder.R", "elbow.R", 0.08).limb("elbow.R", "hand.R", 0.07).limb("neck", "head", 0.1) }
    }
    fn step(mut g: Self, i: kit.Input, mut _s: kit.Sound) {
        let t = g.steps.to_f32() / 60.0
        g.man.play(if g.steps % 200 < 120 { "Walk" } else { "Stand" })
        if g.steps % 90 == 30 { g.man.play_on_once("shoulder.R", "Wave") }
        if i.holds(0) { g.man.look("neck", kit.vec3(4.0, 1.0, t)) } else { g.man.look_away("neck") }
        g.man.step(kit.vec3(t.sin(), 0.0, t.cos()), kit.vec3(t.cos(), 0.0, -t.sin()))
        // a blade comes down through wherever the right arm is
        g.hand = g.bones.joint(g.man, "hand.R").at
        let mid = g.hand.mix(g.bones.joint(g.man, "elbow.R").at, 0.25)
        if g.bones.first(g.man, mid.plus(kit.vec3(0.4, 0.5, 0.0)), mid.minus(kit.vec3(0.4, 0.5, 0.0)), 0.01) is .Some(met) { g.hits[met.limb] += 1 ; g.along += met.along }
        g.steps += 1
    }
    fn draw(g: Self, mut p: kit.Picture) { p.camera = kit.camera(kit.vec3(0.0, 1.5, 5.0), kit.vec3(0.0, 1.0, 0.0), 50.0) ; p.actor(g.man) }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(g: Self, mut n: kit.Numbers) {
        for (name, x) in [("x", g.hand.x), ("y", g.hand.y), ("z", g.hand.z), ("along", g.along)] { n.count(name, x.to_bits().to_i64()) }
        for (name, k) in [("upper", 0u64), ("lower", 1), ("head", 2)] { n.count(name, g.hits[k].to_i64()) }
        n.number("high", g.hand.y)
    }
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;

test('the rules know where a joint is, whatever is drawn, and orc check says when the figure has changed', async () => {
  assert.equal(orc(at, 'new', 'game', '--from', 'space').code, 0);
  for (const d of ['game', 'plays', 'assets']) for (const f of fs.readdirSync(path.join(game, d))) if (!['web.blood', 'package.blood'].includes(f)) fs.rmSync(path.join(game, d, f), { recursive: true });
  fs.writeFileSync(path.join(game, 'game/game.blood'), PLAY);
  fs.writeFileSync(path.join(game, 'assets/strider.glb'), STRIDER);
  const { code, json } = orc(game, 'bones', 'assets/strider.glb');
  assert.equal(code, 0, JSON.stringify(json));
  assert.equal(json.made[0].call, 'strider_bones()');
  assert.match(fs.readFileSync(path.join(game, 'game/package.blood'), 'utf8'), /Dep \{ name: "bones" \}/);
  assert.deepEqual(outdated(game), { many: 1, problems: [] });
  const { module, problems } = await build(game);
  assert.deepEqual(problems, []);

  const steps = 420, moves = (k) => ({ held: k % 150 < 80 ? 1 : 0, look: [0, 0], point: [0, 0], wheel: 0 });
  const run = (each = () => {}) => { const g = new Game(module, { seed: 1, level: 0 }), told = []; for (let k = 0; k < steps; k++) { each(g, k); g.step(moves(k)); told.push(g.numbersText()); } assert.equal(g.problem(), ''); return told; };
  const bare = run();
  const last = Object.fromEntries(bare.at(-1).split('\n').map((l) => l.split(' ')));
  assert.ok(Number(last.lower) > 300, `the blade goes through the lower arm: ${bare.at(-1)}`);
  const high = bare.map((t) => Number(/^high (\S+)$/m.exec(t)[1]));
  assert.ok(Math.max(...high) > 1.7 && Math.min(...high) < 1.1, 'the hand is up when it waves, and down when it hangs');
  const drawn = run((g, k) => { if (k === 50) for (const { i, path: name } of g.wants()) g.give(i, name === 'strider.glb' ? new Uint8Array(STRIDER) : null); for (const between of k % 3 ? [0.4] : [0.1, 0.6, 1]) g.draw(320, 180, between); });
  assert.deepEqual(drawn, bare, 'the answer hangs on what is drawn');
  // a game for two goes back and plays the same steps again
  const g = new Game(module, { seed: 1, level: 0 });
  let kept = null;
  for (let k = 0; k < 200; k++) { if (k === 100) kept = g.keep(); g.step(moves(k)); }
  g.back(kept);
  g.drop(kept);
  for (let k = 100; k < 200; k++) g.step(moves(k));
  assert.equal(g.numbersText(), bare[199]);

  // a name that would be read as code in the game is refused, and nothing is written
  const before = fs.readdirSync(path.join(game, 'game'));
  for (const bad of ['fox${1 + 1}.glb', 'fox$red.glb', ...(process.platform === 'win32' ? [] : ['fox".glb', 'fox\nx.glb', 'fox\\.glb'])]) {
    fs.writeFileSync(path.join(game, 'assets', bad), STRIDER);
    const r = orc(game, 'bones', bad);
    assert.equal(r.code, 2, bad);
    assert.match(r.json.problems[0].what, /can't stand in the game's code/, bad);
    fs.rmSync(path.join(game, 'assets', bad));
  }
  assert.deepEqual(fs.readdirSync(path.join(game, 'game')), before);

  // another file of the same name
  const other = Buffer.from(STRIDER);
  other[other.length - 1] ^= 1;
  fs.writeFileSync(path.join(game, 'assets/strider.glb'), other);
  const found = orc(game, 'check', '--quick').json.problems.find((p) => p.where === 'game/strider_bones.blood');
  assert.match(found?.what ?? '', /has changed since its bones were written/);
  assert.match(found.fix, /orc bones assets\/strider\.glb/);
  // what isn't its own it doesn't write over
  fs.writeFileSync(path.join(game, 'game/strider_bones.blood'), 'namespace game\n');
  assert.match(orc(game, 'bones', 'strider.glb').json.problems[0].what, /isn't from orc bones/);
});
