// What figures cost a game that has none. Needs what `orc doctor --install` brings, but no browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import zlib from 'node:zlib';
import { throwAway } from '../lib/cache.mjs';
import { build } from '../lib/project.mjs';
import { BLOOD } from '../lib/tools.mjs';

const REPO = path.join(import.meta.dirname, '../..'), at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-figures-'));
after(() => throwAway(at));

// The painter's figures.blood with the same heads and nothing in it. When a head changes there, this no longer builds: change it here too.
const NONE = `namespace plain
struct Cast {}
fn cast_of(_files: [str], mut _p: Painter) -> Cast { Cast {} }
fn Cast.comes(mut _c: Cast, _n: u64, _ok: bool, _bytes: [u8], _asker: u64, mut _p: Painter) {}
fn Cast.names(_c: Cast, _picture: kit.Picture, mut _p: Painter) {}
fn Cast.pose(mut _c: Cast, mut _picture: kit.Picture, mut _p: Painter) {}
fn Cast.expects_polish(mut _c: Cast, mut _p: Painter) {}
impl Others for Cast {
    fn lights(_o: Self) -> Vec<Light> { [] }
    fn stand(_o: Self) -> Vec<(kit.Vec3, f32)> { [] }
    fn balls(_o: Self) -> Vec<(kit.Vec3, f32)> { [] }
    fn send(mut _o: Self, mut _p: Painter) {}
    fn shade(_o: Self, mut _p: Painter) {}
    fn shade_lamp(_o: Self, _look: Look, _eye: kit.Vec3, mut _p: Painter) {}
    fn form(_o: Self, mut _p: Painter) {}
    fn light(_o: Self, mut _p: Painter) {}
    fn mirror(mut _o: Self, mut _p: Painter) {}
    fn view(_o: Self, mut _p: Painter) {}
}
`;
// And the same for their marks, in wounds.blood.
const NO_WOUNDS = `namespace plain
fn wounded(_picture: kit.Picture) -> bool { false }
fn Cast.expects_wounds(mut _c: Cast, mut _p: Painter) {}
`;
// And for the parts that come off them, in cuts.blood.
const NO_CUTS = `namespace plain
fn cut_open(_picture: kit.Picture) -> bool { false }
fn Cast.expects_cuts(mut _c: Cast, mut _p: Painter) {}
`;
/** The kit's example, which has no figures, as the browser gets it, and how large it is packed as a server sends it. */
async function built(name, change = () => {}) {
  const game = path.join(at, name), engine = path.join(game, 'engine');
  const take = (from, to) => { fs.mkdirSync(to, { recursive: true }); for (const f of fs.readdirSync(from)) if (f.endsWith('.blood') && !f.endsWith('_tests.blood')) fs.copyFileSync(path.join(from, f), path.join(to, f)); };
  for (const p of fs.readdirSync(path.join(REPO, 'packages'))) if (fs.existsSync(path.join(REPO, 'packages', p, 'package.blood'))) take(path.join(REPO, 'packages', p), path.join(engine, p));
  take(path.join(REPO, 'kit'), path.join(engine, 'kit'));
  take(path.join(REPO, 'kit/plain'), path.join(engine, 'plain'));
  take(path.join(REPO, 'figure'), path.join(engine, 'figure'));
  take(path.join(REPO, 'bones'), path.join(engine, 'bones'));
  take(path.join(REPO, 'echo'), path.join(engine, 'echo'));
  take(path.join(REPO, 'kit/example/game'), path.join(game, 'game'));
  fs.copyFileSync(path.join(REPO, 'package.lock'), path.join(game, 'package.lock'));
  fs.writeFileSync(path.join(game, 'workspace.blood'), `Workspace {\n    toolchain: "${BLOOD}"\n    members: ["game", "engine/*"]\n}\n`);
  change(engine);
  const { bytes, problems } = await build(game);
  assert.deepEqual(problems, []);
  return { bytes, size: zlib.brotliCompressSync(bytes).length };
}

test('a game without figures is at most 8 KB larger for them, packed', async () => {
  // `G.figures()` is a function of its own in kit.Game so that the compiler can leave all of it out. If somebody asks for the
  // list at run time instead, or calls the painter of figures without asking, every game gets some 20 KB that it never uses.
  const as = await built('as-it-is'), none = await built('none', (engine) => { fs.writeFileSync(path.join(engine, 'plain/figures.blood'), NONE); fs.writeFileSync(path.join(engine, 'plain/wounds.blood'), NO_WOUNDS); fs.writeFileSync(path.join(engine, 'plain/cuts.blood'), NO_CUTS); });
  assert.ok(!as.bytes.includes('figure_joints'), 'the shaders of figures are in a game that has none');
  // The compiler alone makes it some KB more or less, by what it copies into what: 2 KB with Blood 0.0.23, 6 KB with 0.0.26, though the
  // game itself got smaller. The painter itself is some 30 KB.
  assert.ok(as.size - none.size <= 8192, `${as.size} bytes with the painter of figures, ${none.size} without it: ${as.size - none.size} more, and 8192 may be`);
});
