// Faces that crease and flush (docs/examples/changing-face.blood): the example draws, creases come only where a shape presses the skin together, blood
// makes it redder, a mark of blood lies over them, a side of its own moves alone, and a face that asks for nothing keeps its skin when it gets the picture.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { throwAway } from '../lib/cache.mjs';
import { creased } from '../../starters/art/creases.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs'), EXAMPLES = path.join(REPO, 'docs/examples');
const run = (cwd, ...args) => new Promise((done) => { const c = spawn(process.execPath, args, { cwd, env: { ...process.env, ORC_WARM: '2' } }); let out = '', err = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { err += d; }); c.on('close', (code) => done({ code, out, err })); });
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
const SIZE = [240, 288];
// The head from in front in even light. The seed says what it does: see `looks` below.
const GAME = `namespace game
pub struct Play { seed: u64 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Face").model("face.glb").model("bare.glb") }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(seed: u64, _detail: u32) -> Self { Play { seed } }
    fn step(mut _g: Self, _i: kit.Input, mut _s: kit.Sound) {}
    fn draw(g: Self, mut p: kit.Picture) {
        p.camera = kit.camera(kit.vec3(0.0, 0.0, 0.62), kit.vec3(0.0, 0.0, 0.0), 30.0)
        p.sun = kit.vec3(-0.5, 0.6, 0.6)
        p.closeup = .Some(kit.Closeup { at: kit.Vec3 {}, radius: 0.2 })
        let rest: [f32; 8] = [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
        let smile: [f32; 8] = [1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
        let snarl: [f32; 8] = [0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
        let face = kit.Thing { shape: .Model(0), at: kit.Vec3 {} }
        if g.seed == 12 { p.mark(kit.Mark { at: kit.vec3(0.0, 0.05, 0.08), wide: 0.10, high: 0.06, deep: 0.08, runs: 0.0, seed: 3 }) }
        p.add(match g.seed {
            1 => kit.Thing { bends: snarl, ..face },
            2 => kit.Thing { bends: snarl, shape: .Model(1), ..face },
            3 | 12 => kit.Thing { bends: snarl, creases: 1.0, ..face },
            4 => face,
            5 => kit.Thing { creases: 1.0, ..face },
            6 => kit.Thing { flush: 1.0, ..face },
            7 => kit.Thing { flush: -1.0, ..face },
            8 => kit.Thing { bends: rest, left: .Some(kit.side(smile)), ..face },
            9 => kit.Thing { shape: .Model(1), creases: 1.0, ..face },
            10 => kit.Thing { shape: .Model(1), ..face },
            _ => kit.Thing { shape: .Model(1), flush: 1.0, ..face },
        })
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;

test('a face creases where it is pressed together, flushes, and moves on one side alone', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-faces-')), from = path.join(at, 'from');
  try {
    assert.equal((await run(at, ORC, 'new', from, '--from', 'space')).code, 0);
    const game = async (name, text) => {
      const to = path.join(at, name);
      for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
      for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
      fs.writeFileSync(path.join(to, 'game/game.blood'), text);
      assert.equal((await run(at, path.join(EXAMPLES, 'changing-face.mjs'), path.join(to, 'assets'))).code, 0);
      const creases = path.join(to, 'engine/art/creases.mjs'), face = path.join(to, 'assets/face.glb');
      fs.copyFileSync(face, path.join(to, 'assets/bare.glb'));
      const drawn = await run(to, creases, face, '--size', '512');
      assert.equal(drawn.code, 0, drawn.err);
      const once = fs.readFileSync(face);
      await run(to, creases, face, '--size', '512');
      assert.ok(once.equals(fs.readFileSync(face)), 'drawn anew it is the same file, not a longer one');
      const wrong = await run(to, creases, face, '--without', 'nose');
      assert.ok(wrong.code !== 0 && /smile, snarl, fear/.test(wrong.err), wrong.err);
      return to;
    };
    const see = async (to, ...args) => JSON.parse((await run(to, ORC, 'see', '--size', SIZE.join('x'), '--no-words', '--json', ...args)).out);
    const dream = await game('dream', fs.readFileSync(path.join(EXAMPLES, 'changing-face.blood'), 'utf8')), bench = await game('bench', GAME);
    const example = await see(dream, '--level', 'low', '--at', '6.5s', '--out', 'dream.png');
    assert.equal(example.verdict, 'pass', JSON.stringify(example.problems));
    const looks = async (seed, level) => {
      const seen = await see(bench, '--level', level, '--seed', String(seed), '--out', `${level}${seed}.png`);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      return dots(path.join(bench, `${level}${seed}.png`));
    };
    // how far two pictures are apart in a part of them, 0 to 255, and how much redder the first is
    const [wide, high] = SIZE;
    const apart = (a, b, [x0, y0, x1, y1] = [0, 0, 1, 1]) => { let sum = 0, red = 0, n = 0; for (let y = Math.round(y0 * high); y < y1 * high; y++) for (let x = Math.round(x0 * wide); x < x1 * wide; x++) { const i = (y * wide + x) * a.each, d = [0, 1, 2].map((c) => a.pixels[i + c] - b.pixels[i + c]); sum += Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]); red += d[0] - d[1]; n++; } return { all: sum / n / 3, red: red / n }; };
    const BROW = [0.40, 0.28, 0.60, 0.42], CHIN = [0.44, 0.74, 0.56, 0.80];
    for (const level of ['low', 'high']) {
      const [snarl, bare, creased, rest] = [await looks(1, level), await looks(2, level), await looks(3, level), await looks(4, level)];
      // (not to the dot: any picture gives a model its places in it, and these lean the light by a rounding)
      assert.ok(apart(snarl, bare).all < 0.3, `${level}: a picture of creases that nobody asks for changes the face by ${apart(snarl, bare).all}`);
      assert.ok(apart(creased, snarl, BROW).all > 2, `${level}: no creases on the brow, ${apart(creased, snarl, BROW).all}`);
      assert.ok(apart(creased, snarl, CHIN).all < 1, `${level}: creases where nothing moves, ${apart(creased, snarl, CHIN).all}`);
      // blood that was laid on it, above its creases
      const bloody = await looks(12, level), over = apart(bloody, creased, BROW).all;
      assert.ok(over > 10, `${level}: no blood on a face with creases, ${over}`);
      assert.ok(apart(bloody, creased, CHIN).all < 0.5, `${level}: blood on the brow changes the chin by ${apart(bloody, creased, CHIN).all}`);
      if (level === 'high') continue;
      const still = await looks(5, level);
      assert.ok(apart(still, rest).all < 0.2, `${level}: a face at rest has creases, ${apart(still, rest).all}`);
      const [flushed, drained, half] = [await looks(6, level), await looks(7, level), await looks(8, level)];
      assert.ok(apart(flushed, rest, [0.3, 0.4, 0.7, 0.7]).red > 5, `${level}: not redder, ${apart(flushed, rest, [0.3, 0.4, 0.7, 0.7]).red}`);
      assert.ok(apart(drained, rest, [0.3, 0.4, 0.7, 0.7]).red < -2, `${level}: not paler, ${apart(drained, rest, [0.3, 0.4, 0.7, 0.7]).red}`);
      // it looks at us, so its left side is on the right of the picture
      const [left, right] = [apart(half, rest, [0.56, 0.5, 0.75, 0.75]).all, apart(half, rest, [0.25, 0.5, 0.44, 0.75]).all];
      assert.ok(left > 2 && right < 0.3, `${level}: the left half of the smile ${left}, the right half ${right}`);
    }
    // skin without any picture has no places in one, and flushes all the same: everywhere alike, and no dot goes dark
    const [plain, red] = [await looks(10, 'low'), await looks(11, 'low')], face = [0.3, 0.4, 0.7, 0.7];
    assert.ok(apart(red, plain, face).red > 5, `skin without a picture isn't redder, ${apart(red, plain, face).red}`);
    let dark = 0;
    for (let y = Math.round(0.4 * high); y < 0.7 * high; y++) for (let x = Math.round(0.3 * wide); x < 0.7 * wide; x++) { const i = (y * wide + x) * red.each; if (red.pixels[i] < plain.pixels[i] * 0.7 - 8) dark++; }
    assert.equal(dark, 0, `${dark} dark dots on skin without a picture`);
    const none = await see(bench, '--level', 'low', '--seed', '9', '--out', 'none.png');
    assert.ok(none.verdict !== 'pass' && JSON.stringify(none).includes('creases.mjs'), 'creases without a picture of them are told');
  } finally { throwAway(at); }
});

test('the folds are the same however the file is written, and a shape that is left out is named in it', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-creases-')), file = (name) => path.join(at, name);
  try {
    assert.equal((await run(at, path.join(EXAMPLES, 'changing-face.mjs'), at)).code, 0);
    const read = (b) => { const n = b.readUInt32LE(12); return { doc: JSON.parse(b.subarray(20, 20 + n)), bin: Buffer.from(b.subarray(28 + n)) }; };
    const write = (name, doc, bin) => {
      const text = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')]), head = Buffer.alloc(20), mid = Buffer.alloc(8);
      head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + bin.length, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16); mid.writeUInt32LE(bin.length, 0); mid.write('BIN\0', 4);
      fs.writeFileSync(file(name), Buffer.concat([head, json, mid, bin]));
    };
    const folds = (name, options = {}) => { const { doc, bin } = read(creased(file(name), { size: 256, ...options })), v = doc.bufferViews[doc.images.find((i) => i.name === 'creases').bufferView]; return { doc, picture: bin.subarray(v.byteOffset, v.byteOffset + v.byteLength) }; };
    const { doc, bin } = read(fs.readFileSync(file('face.glb'))), part = doc.meshes[0].primitives[0], ways = part.targets.map((t) => t.POSITION);
    // in centimetres, below a node that makes it small
    const large = structuredClone(doc), hundred = Buffer.from(bin);
    for (const i of [part.attributes.POSITION, ...ways]) { const a = large.accessors[i], v = large.bufferViews[a.bufferView]; for (let k = 0; k < a.count * 3; k++) hundred.writeFloatLE(bin.readFloatLE(v.byteOffset + k * 4) * 100, v.byteOffset + k * 4); delete a.min; delete a.max; }
    large.nodes[0].scale = [0.01, 0.01, 0.01];
    write('large.glb', large, hundred);
    // only the corners that a shape moves, as Blender writes them
    const sparse = structuredClone(doc), more = [bin]; let long = bin.length;
    for (const i of ways) {
      const a = sparse.accessors[i], v = sparse.bufferViews[a.bufferView], at = [], to = [];
      for (let k = 0; k < a.count; k++) { const p = [0, 4, 8].map((c) => bin.readFloatLE(v.byteOffset + k * 12 + c)); if (p.some((x) => x)) { at.push(k); to.push(...p); } }
      const [indices, values] = [Buffer.from(Uint32Array.from(at).buffer), Buffer.from(Float32Array.from(to).buffer)], next = sparse.bufferViews.push({ buffer: 0, byteOffset: long, byteLength: indices.length }, { buffer: 0, byteOffset: long + indices.length, byteLength: values.length });
      delete a.bufferView; a.sparse = { count: at.length, indices: { bufferView: next - 2, componentType: 5125 }, values: { bufferView: next - 1 } };
      more.push(indices, values); long += indices.length + values.length;
    }
    sparse.buffers[0].byteLength = long;
    write('sparse.glb', sparse, Buffer.concat(more));
    const usual = folds('face.glb');
    // (a rounding may move a line by a dot, so: as much folded skin as before)
    const folded = ({ picture }) => { fs.writeFileSync(file('folds.png'), picture); const { pixels, each } = dots(file('folds.png')); let n = 0; for (let i = 0; i < pixels.length; i += each) if (Math.abs(pixels[i] - 128) > 8 || Math.abs(pixels[i + 1] - 128) > 8) n++; return n; };
    const [many, there] = [folded(usual), folded(folds('large.glb'))];
    assert.ok(many > 1000 && Math.abs(there / many - 1) < 0.05, `a head in centimetres has ${there} dots of folds, the same in metres ${many}`);
    assert.ok(folds('sparse.glb').picture.equals(usual.picture), 'a head with sparse shapes has other folds');
    assert.equal(usual.doc.materials[0].extras, undefined);
    const without = folds('face.glb', { without: ['fear'] });
    assert.ok(!without.picture.equals(usual.picture));
    assert.equal(without.doc.materials[0].extras.creases, 'no_crease_2_');
  } finally { throwAway(at); }
});
