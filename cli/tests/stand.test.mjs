// The sheet of orc judge in a whole game: its light is borrowed, a figure stands beside a stiff model, and the question goes with that very sheet.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';
import { flatten, pictureSize, readGlb } from '../lib/glb.mjs';
import { mixed, standing } from '../lib/stand.mjs';
import { Instance } from '../web/game.js';
import { block, glb } from './glb.mjs';

const repo = path.join(import.meta.dirname, '../..'), home = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-stand-')), at = path.join(home, 'g');
after(() => throwAway(home));
const orc = (cwd, ...args) => { const r = spawnSync(process.execPath, [path.join(repo, 'cli/orc.mjs'), ...args, '--json'], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '1' } }); return { code: r.status, json: JSON.parse(r.stdout) }; };

test('a figure and a stiff model in the light of the space starter, during a play', () => {
  assert.equal(orc(home, 'new', 'g', '--from', 'space').code, 0);
  const born = JSON.parse(fs.readFileSync(path.join(at, 'engine/sums.json'), 'utf8')).models;
  assert.ok(born['shale.glb'] && Object.keys(born).every((f) => fs.existsSync(path.join(at, 'assets', f))), 'a new game knows its starter\'s models');
  fs.copyFileSync(path.join(repo, 'figure/files/strider.glb'), path.join(at, 'assets/strider.glb'));
  // a game may have packages and names of its own that this has to get along with
  fs.mkdirSync(path.join(at, 'mine/extra'), { recursive: true });
  fs.writeFileSync(path.join(at, 'mine/extra/package.blood'), 'Package { name: "extra", caps: [] }\n'); fs.writeFileSync(path.join(at, 'mine/extra/extra.blood'), 'namespace extra\n\npub const MORE: u32 = 1\n');
  const swap = (f, a, b) => { const t = fs.readFileSync(path.join(at, f), 'utf8'); assert.ok(t.includes(a), f); fs.writeFileSync(path.join(at, f), t.replace(a, b)); };
  swap('workspace.blood', '"game"', '"game", "mine/extra"'); fs.writeFileSync(path.join(at, 'game/order.blood'), 'namespace game\n\nconst ORDER: u32 = 3\nstruct Stand { n: u32 = 0 }\n');
  // and a helper of its own between the page and the painter, in another file than web.blood; what it keeps of itself stays its own type
  swap('game/web.blood', 'plain.commands<Play>(h, mut out)', 'commands_through(h, mut out)');
  fs.writeFileSync(path.join(at, 'game/through.blood'), 'namespace game\n\nfn commands_through(h: u64, mut out: [u8]) -> u32 { if out.len() == 0 { return plain.commands<Play>(h, mut out) } ; game.deep.commands_on(h, mut out) }\nfn plays(n: u64) -> Vec<Play> { let all = Vec.new<Play>() ; for i in 0..n { all.push(Play.start(i, 1)) } ; all }\n');
  // a namespace below the game's own calls it by its whole name
  fs.mkdirSync(path.join(at, 'game/deep')); fs.writeFileSync(path.join(at, 'game/deep/deep.blood'), 'namespace game.deep\n\npub fn commands_on(h: u64, mut out: [u8]) -> u32 { plain.commands<game.Play>(h, mut out) }\n');
  // functions of its own that are called like the kit's and are something else
  fs.writeFileSync(path.join(at, 'game/own.blood'), `namespace game\n\n${['seats', 'pairs', 'save', 'load', 'whole', 'seen_by', 'step_all', 'opens_settings'].map((n) => `fn Play.${n}(g: Play) -> u64 { g.seed }`).join('\n')}\n`);
  // it names a place to get ready, and a part that comes while one plays
  swap('game/game.blood', '.model("basalt.glb")', '.place("yard").later("yard", ["basalt.glb"])\n            .model("basalt.glb")');
  swap('game/game.blood', '    fn draw(g: Self, mut p: kit.Picture) {', '    fn draw_place(g: Self, name: str, mut p: kit.Picture) { if name == "yard" { race(mut p, g) } }\n    fn draw(g: Self, mut p: kit.Picture) {');
  // its web.blood is from before games were told how far a stick is pushed
  const web = fs.readFileSync(path.join(at, 'game/web.blood'), 'utf8'), older = web.replace(/@export\("orc_lean"\)\n.*\n/, '');
  assert.ok(older !== web && !older.includes('orc_lean')); fs.writeFileSync(path.join(at, 'game/web.blood'), older);
  const { code, json } = orc(at, 'judge', 'strider', 'win', '--at', '2s', '--best', 'assets/shale.glb', '--tall', '1.9');
  assert.equal(code, 2, JSON.stringify(json));
  assert.match(json.problems[0].what, /nobody has judged it yet/);
  const png = fs.readFileSync(path.join(at, json.sheet));
  assert.deepEqual(pictureSize(png), [1572, 1212]);
  assert.match(fs.readFileSync(path.join(at, json.question), 'utf8'), /bare blocks that only the tests see/);
  assert.ok(!json.hints.some((h) => h.where === 'the light'), JSON.stringify(json.hints));
  assert.ok(!fs.readFileSync(path.join(at, 'game/web.blood'), 'utf8').includes('Stand'), 'the game itself stays as it is');
});

test('what stands in front of a game hands on all that a game can have, and takes out of its picture all that a picture can hold', () => {
  const read = (f) => fs.readFileSync(path.join(repo, f), 'utf8').replace(/^\s*\/\/.*$/gm, ''), stand = read('cli/viewer/stand/stand.blood');
  const game = /^pub trait Game \{$([\s\S]*?)^\}$/m.exec(read('kit/game.blood'))[1], impl = /^impl kit\.Game for OrcStand \{$([\s\S]*?)^\}$/m.exec(stand)[1];
  const asked = [...game.matchAll(/^ {4}fn (\w+)\(/gm)].map((m) => m[1]), bodies = new Map(impl.split(/^(?= {4}fn )/m).slice(1).map((t) => [/fn (\w+)/.exec(t)[1], t]));
  assert.ok(asked.length > 20 && asked.includes('draw_place') && asked.includes('load'));
  // each one asks the game itself by the same name; one that should not must be named here, with the reason
  for (const name of asked) assert.match(bodies.get(name) ?? '', new RegExp(`\\bkit\\.Game\\.${name}(<Play>)?\\(`), `kit.Game has ${name}: hand it on with kit.Game.${name}(..) in cli/viewer/stand/stand.blood`);
  // whatever isn't plainly a number, a colour or a place may hold things
  const fields = [.../^pub struct Picture \{$([\s\S]*?)^\}$/m.exec(read('kit/picture.blood'))[1].matchAll(/^ {4}(?:pub |priv )?(\w+): (?!(?:f32|u32|u64|bool|Vec3|Color|Camera)\b|\[f32; \d+\])/gm)].map((m) => m[1]);
  assert.ok(fields.length > 20 && fields.includes('things') && fields.includes('sea') && fields.includes('words'));
  // these stay: light and air, where the player is, how he turned, a second camera, which sees the same emptied picture, and words, which no sheet shows
  const stays = ['lamps', 'room', 'air', 'film', 'near', 'inside', 'turned', 'through', 'words'];
  for (const name of fields) assert.equal(new RegExp(`\\bp\\.${name}(\\.clear\\(\\)| = \\.None)`).test(stand), !stays.includes(name), `kit.Picture has ${name}: take it out in cli/viewer/stand/stand.blood, or say here why it stays`);
});

test('a file without a list of scenes is let down, too', async () => {
  const m = await standing(glb([block([-1, -1, -1], [1, 1, 1])], (j) => { delete j.scenes; delete j.scene; }), 1.75);
  assert.deepEqual([m.lo[1], m.hi[1]], [0, 2]);
});

test('whatever a model\'s own zero is, its lowest point stands on the floor', async () => {
  for (const low of [-2.5, 0, 1.25]) {
    const m = await standing(glb([block([-1, low, -1], [1, low + 3, 1])]), 1.75);
    assert.deepEqual([m.lo[1], m.hi[1], m.under], [0, 3, low]);
    assert.equal(flatten(readGlb(m.bytes)).box.lo[1], 0);
  }
});

test('two types mixed up: orc judge says what it did, and leaves every other problem as it is', () => {
  const what = Instance.prototype.trap.call({ e: { __blood_last_trap_ptr: () => 16, memory: { buffer: new Uint32Array([0, 0, 0, 0, 5]).buffer } } });
  const [a, b] = mixed([{ kind: 'trap', what, fix: 'Look.' }, { kind: 'trap', what: 'a division by zero', fix: 'Look.' }]);
  assert.match(a.fix, /^Look\. .*orc judge.*plain\.commands<Play>/); assert.equal(b.fix, 'Look.');
});
