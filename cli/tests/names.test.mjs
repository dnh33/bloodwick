// The names of clips and joints in a game's text, held against its figures' files.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { asked, namesIn, strangers } from '../lib/names.mjs';
import { game } from './kit.mjs';

const STRIDER = fs.readFileSync(path.join(import.meta.dirname, '../../figure/files/strider.glb'));
const names = (text, own) => asked(text, own).map((a) => `${a.kind} ${a.name} ${a.line}`);

test('a plain name in a call is found', () => {
  assert.deepEqual(names('a.play("Walk")\ng.man.play_once("Wave")\nif x { g.men[i].stay("Walk", 0.7) } else { a.stay_between("Run", 0.6, 1.7) }'), ['clip Walk 1', 'clip Wave 2', 'clip Walk 3', 'clip Run 3']);
  assert.deepEqual(names('a.play_on("shoulder.R", "Carry") ; a.stop_on("tail")\na.look("head", kit.vec3(0.0, 1.0, 0.0))'), ['joint shoulder.R 1', 'clip Carry 1', 'joint tail 1', 'joint head 2']);
  assert.deepEqual(names('p.held(g.man, "hand.R", kit.Thing { shape: .Box })\nif a.passes("Walk", 0.8, [0.3, 0.7]) { s.play(.Step, kit.How {}) }'), ['joint hand.R 1', 'clip Walk 2']);
  assert.deepEqual(names('g.man.shape("smile", 0.8)\na.shape_in("jaw", loud, 0.02) ; let t = kit.Thing { shape: .Box }'), ['shape smile 1', 'shape jaw 2']);
  assert.deepEqual(names('p.sprite_on(g.man, "hand.R", flash) ; p.line_on(g.man, "gun", kit.Vec3 {}, g.hit, 0.02, red, 4.0)\np.lamp_held(g.man, "hand.L", lamp)\np.tether(kit.at_joint(g.man, "belt", kit.Vec3 {}), kit.End { at: g.pod }, 0.03, blue, 2.0)'),
    ['joint hand.R 1', 'joint gun 1', 'joint hand.L 2', 'joint belt 3']);
  assert.deepEqual(names('bones: fox_bones().limb("hip", "knee", 0.1).limb("knee", "foot", 0.08)\nlet h = g.bones.joint(g.fox, "hand.R").at'), ['joint hip 1', 'joint knee 1', 'joint knee 1', 'joint foot 1', 'joint hand.R 2']);
  assert.deepEqual(names('bones: fox_bones().ball("head", kit.vec3(0.0, 0.1, 0.0), 0.1)\nif g.bones.has(g.fox, "hand.R") { }'), ['joint head 1', 'joint hand.R 2']);
});

test('whatever isn\'t surely a name is passed over', () => {
  for (const no of [
    // put together, worked on, chosen, from elsewhere
    'a.play("clip ${n}")', 'a.play("$name")', 'a.play("foo$$")', 'a.play("Walk\\t1")', 'a.play("Walk ".trim_end())', 'a.play("Wa" + rest)', 'a.play(name)', 'a.play(WALK)', 'a.play(of("Walk"))',
    'a.play(match mode { "fast" => "Walk", "calm" => "Stand", _ => "Wave" })', 'a.play(if mood is .Boss { tag: "fire" } { "Wave" } else { "Walk" })', 'a.play(if fast { let label = "sprint"; "Walk" } else { "Stand" })', 'a.play(if mode >= "m" { "Walk" } else { "Stand" })',
    // in a remark, in another text, behind a sign that looks like the end of one
    '// a.play("Walk")', 'x() // or a.play("Walk")', 'p.words.say("a.play(\\"Walk\\")")', 'let q: u8 = \'"\' ; a.play("Walk")', 'let doc = r#"say "a.play("Walk")""#', 'let doc = r"\n  a.play("Walk")\n"', 'a.play(r#"a\\b"#)', 'let s = "${if ok { "\\"" } else { "x" }}" ; a.play("Walk")',
    // of something else
    'play("Walk")', 'x.play("foo", 1)', 'x.look("foo")', 'x.play_on("a", "b", 2)', 's.play(.Hit, kit.How {})', 'a.playful("Walk")', 'kit.Actor.play_on(mut a, "shoulder.R", "Wave")', 'pub fn Music.held(m: Music, tag: str = "no_joint") -> bool',
  ]) assert.deepEqual(names(no), [], no);
  assert.deepEqual(names('m.play("boss_theme") ; m.stay("Walk", 0.1)', new Set(['play'])), ['clip Walk 1'], 'the game has a play of its own');
});

test('clips, joints and shapes have the names that the engine gives them', () => {
  const { clips, joints } = namesIn(STRIDER);
  assert.deepEqual(clips, ['Walk', 'Stand', 'Wave']);
  assert.ok(joints.includes('shoulder.R') && joints.includes('head'));
  const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, nodes: [{ name: 'a' }, {}], animations: [{}, { name: 'Go' }, { name: 'Go' }, { name: 'Go 2' }] })), pad = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const file = Buffer.concat([Buffer.from(Uint32Array.from([0x46546c67, 2, 20 + pad.length, pad.length, 0x4e4f534a]).buffer), pad]);
  assert.deepEqual(namesIn(file), { clips: ['clip 1', 'Go', 'Go 2', 'Go 2 2'], joints: ['a', 'node 1'], shapes: [] });
  // the same file with shapes, of which it names the first and one that isn't there
  const long = STRIDER.readUInt32LE(12), own = JSON.parse(STRIDER.subarray(20, 20 + long)), [mesh] = own.meshes;
  mesh.primitives[0].targets = [{ POSITION: mesh.primitives[0].attributes.POSITION }, { POSITION: mesh.primitives[0].attributes.POSITION }];
  mesh.extras = { targetNames: ['smile'] };
  const text = Buffer.from(JSON.stringify(own)), head = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]), rest = STRIDER.subarray(20 + long);
  assert.deepEqual(namesIn(Buffer.concat([Buffer.from(Uint32Array.from([0x46546c67, 2, 20 + head.length + rest.length, head.length, 0x4e4f534a]).buffer), head, rest])).shapes, ['smile', 'morph_1']);
});

test('a name that no figure has is told with its line, and one that can\'t be judged is not', async () => {
  const text = (figures, body) => `namespace game\n    fn figures() -> Vec<str> { ${figures} }\nfn moves(mut a: kit.Actor) {\n${body}\n}\n`;
  const g = game(({ write }) => { write('assets/strider.glb', STRIDER); write('game/moves.blood', text('["strider.glb"]', '    a.play("walk")\n    a.play("Wave")\n    a.look_away("nose")\n    a.play("walk")')); });
  try {
    const of = (figures, body) => { fs.writeFileSync(g.file('game/moves.blood'), text(figures, body)); return strangers(g.at); };
    const { code, json } = await g.orc('check', '--quick', '--json');
    assert.ok(code !== 2, JSON.stringify(json));
    assert.deepEqual(json.hints.map((h) => h.where), ['game/moves.blood:4', 'game/moves.blood:6'], JSON.stringify(json.hints));
    assert.match(json.hints[0].fix, /Write "Walk"/);
    assert.ok(/no joint called "nose"/.test(json.hints[1].what) && /Take one that is there: .*head/.test(json.hints[1].fix), JSON.stringify(json.hints[1]));
    assert.ok(!json.checks.some((c) => c.name === 'names'));
    assert.deepEqual(of('["strider.glb"]', '    a.play("Walk")\n    a.play("Wave")'), { files: ['strider.glb'], names: 2, hints: [] });
    assert.deepEqual(of('["strider.glb"]', '    p.sprite_on(a, "hnad", s)\n    p.line_on(a, "gun", v, w, 0.02, c, 1.0)').hints.map((h) => h.where), ['game/moves.blood:4', 'game/moves.blood:5']);
    // Not all of its files are known, or one isn't there or can't be read: then nothing is said.
    for (const figures of ['["strider.glb", other()]', '["strider.glb", "gone.glb"]', 'all_of_them()', '[]']) assert.deepEqual(of(figures, '    a.play("walk")').hints, [], figures);
    fs.writeFileSync(g.file('game/music.blood'), 'namespace game\npub fn Music.play(mut m: Music, track: str) { m.now = track.clone() }\n');
    assert.deepEqual(of('["strider.glb"]', '    m.play("boss_theme")').hints, [], 'a play of its own');
    fs.writeFileSync(g.file('game/music.blood'), 'namespace sfx\npub fn play(cue: str) {}\n');
    assert.deepEqual(of('["strider.glb"]', '    sfx.play("boom")').hints, [], 'a function of another namespace');
    fs.writeFileSync(g.file('game/music.blood'), 'namespace game\nimpl Band for Music {\n    fn play(mut m: Music, cue: str) { m.now = cue.clone() }\n}\n');
    assert.deepEqual(of('["strider.glb"]', '    m.play("boom")').hints, [], 'a method of an interface');
    fs.writeFileSync(g.file('game/music.blood'), 'namespace game\nfn play(mut g: Play, i: kit.Input) {}\n');
    assert.equal(of('["strider.glb"]', '    a.play("walk")').hints.length, 1, 'a function without a text hides nothing');
    fs.writeFileSync(g.file('game/music.blood'), 'namespace game\n// fn figures() -> Vec<str> { ["strider.glb"] }\n');
    assert.deepEqual(of('all_of_them()', '    a.play("walk")').hints, [], 'a list in a remark');
    fs.writeFileSync(path.join(g.at, 'out.glb'), STRIDER);
    assert.deepEqual(of('["../out.glb"]', '    a.play("walk")'), { files: [], names: 0, hints: [] }, 'only from assets/');
    fs.writeFileSync(g.file('assets/odd.glb'), 'no figure');
    assert.deepEqual(of('["strider.glb", "odd.glb"]', '    a.play("walk")').hints, []);
  } finally { g.end(); }
});
