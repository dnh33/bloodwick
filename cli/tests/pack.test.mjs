// What orc publish packs, the page puts together again to the byte. Node alone: no browser, no tools.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { namedIn, pack, partsOf } from '../lib/pack.mjs';
import { wav } from '../lib/sound.mjs';
import { restore, unpacking } from '../web/unpack.js';

/** Numbers without a pattern, the same each time. */
const noise = (n, seed) => Buffer.from(Uint8Array.from({ length: n }, () => (seed = (seed * 75 + 74) % 65537) & 255));
/** A .glb of one mesh of `n` vertices: places as floats, indices as 16 bits, one morph target that is sparse, and a picture. */
function glb(n, picture, turn) {
  const places = new Float32Array(n * 3).map((_, i) => Math.sin(i * 0.01 + turn) * 2), indices = new Uint16Array(n * 3).map((_, i) => (i * 7) % n);
  const few = new Uint32Array([1, 5, n - 1]), moved = new Float32Array([0.5, -0.5, 0, -1e-7, 3e7, -0, 1, 2, 3]);
  const parts = [Buffer.from(places.buffer), Buffer.from(indices.buffer), Buffer.from(few.buffer), Buffer.from(moved.buffer), picture];
  let at = 0;
  const bufferViews = parts.map((p) => { const v = { buffer: 0, byteOffset: at, byteLength: p.length }; at += (p.length + 3) & ~3; return v; });
  const bin = Buffer.alloc(at);
  parts.forEach((p, i) => p.copy(bin, bufferViews[i].byteOffset));
  const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, bufferViews, accessors: [{ bufferView: 0, componentType: 5126, count: n, type: 'VEC3' }, { bufferView: 1, componentType: 5123, count: n * 3, type: 'SCALAR' }, { componentType: 5126, count: n, type: 'VEC3', sparse: { count: 3, indices: { bufferView: 2, componentType: 5125 }, values: { bufferView: 3 } } }], images: [{ bufferView: 4, mimeType: 'image/png' }] }));
  const text = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const word = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v); return b; };
  return Buffer.concat([Buffer.from('glTF'), word(2), word(28 + text.length + bin.length), word(text.length), Buffer.from('JSON'), text, word(bin.length), Buffer.from('BIN\0'), bin]);
}

test('numbers are put side by side and come back as they were, whatever their size', () => {
  for (const [stride, width, order] of [[12, 4, 1], [8, 2, 1], [2, 2, 2], [4, 2, 2], [4, 1, 1], [1, 1, 1], [16, 4, 2]]) {
    const was = noise(stride * 1000, stride + width);
    // the packing side is not exported as such: it is what `pack` writes, so here it goes through a file
    const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-pack-'));
    try {
      // an accessor of this shape over noise, and a tail of zeroes so that packing pays
      const json = Buffer.from(JSON.stringify({ bufferViews: [{ byteLength: was.length, byteStride: stride }, { byteOffset: was.length, byteLength: 200000 }], accessors: [{ bufferView: 0, componentType: { 1: 5121, 2: 5123, 4: 5126 }[width], count: 1000, type: 'SCALAR' }, { bufferView: 1, componentType: 5121, count: 200000, type: 'SCALAR' }] }));
      const head = Buffer.alloc(20), mid = Buffer.alloc(8);
      head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(json.length, 12); mid.writeUInt32LE(was.length + 200000);
      const file = Buffer.concat([head, json, mid, was, Buffer.alloc(200000)]);
      fs.writeFileSync(path.join(at, 'a.glb'), file);
      const { list } = pack(at, ['a.glb']), held = zlib.gunzipSync(fs.readFileSync(path.join(at, 'a.glb')));
      let from = 0, done = [];
      for (const p of list.files['a.glb'][1]) if (typeof p === 'number') { done.push(held.subarray(from, from + p)); from += p; } else { done.push(restore(held.subarray(from, from + p[0]), p[1], p[2], p[3])); from += p[0]; }
      assert.ok(file.equals(Buffer.concat(done)), `${stride}/${width}/${order}`);
    } finally { fs.rmSync(at, { recursive: true }); }
  }
});

test('a folder is packed and every file comes out as it was, what is shared travels once, and the rest is left alone', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-pack-'));
  try {
    const picture = noise(20000, 3), tone = Float32Array.from({ length: 30000 }, (_, i) => Math.sin(i / 40) * 0.5);
    const files = {
      'assets/a.glb': glb(30000, picture, 0), 'assets/b c/b.glb': glb(30000, picture, 1), 'assets/other.glb': glb(400, noise(9000, 5), 2),
      'assets/tone.wav': wav(tone), 'assets/noise.bin': noise(30000, 11), 'assets/words.txt': Buffer.from('a'.repeat(100000)), 'assets/broken.glb': Buffer.from(`glTF${'x'.repeat(100)}`),
    };
    for (const [f, b] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(at, f)), { recursive: true }); fs.writeFileSync(path.join(at, f), b); }
    const { list, before, after } = pack(at, Object.keys(files));
    assert.ok(after < before / 2, `${after} of ${before}`);
    assert.deepEqual(['assets/noise.bin', 'assets/words.txt'].filter((f) => list.files[f]), [], 'what gains nothing is left as it is');
    assert.ok(fs.readFileSync(path.join(at, 'assets/words.txt')).equals(files['assets/words.txt']));
    // the picture of the first two, once; their indices are the same too
    assert.ok(Object.keys(list.shared).length >= 2);
    assert.equal(fs.readdirSync(path.join(at, 'packed')).length, Object.keys(list.shared).length);
    assert.ok(fs.readdirSync(path.join(at, 'packed')).some((f) => fs.readFileSync(path.join(at, 'packed', f)).equals(picture)), 'a picture stays a picture');

    const asked = [];
    const plain = async (name) => { asked.push(name); const f = path.join(at, decodeURIComponent(name)); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response(null, { status: 404 }); };
    const fetched = unpacking(list, plain);
    const came = await Promise.all(Object.keys(files).map(async (f) => Buffer.from(await (await fetched(f.split('/').map(encodeURIComponent).join('/'))).arrayBuffer())));
    Object.keys(files).forEach((f, i) => assert.ok(came[i].equals(files[f]), f));
    const pieces = asked.filter((n) => n.startsWith('packed/'));
    assert.equal(pieces.length, new Set(pieces).size, 'each piece is asked for once');
    assert.equal((await fetched('assets/gone.glb')).status, 404);
    // an address that doesn't read as one goes through as it is
    assert.equal((await unpacking(list, async () => new Response(null, { status: 404 }))('100%')).status, 404);

    // a server that unpacked gzip on the way is taken at its word
    const opened = unpacking(list, async (name) => { const b = fs.readFileSync(path.join(at, decodeURIComponent(name))); return new Response(b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b); });
    assert.ok(Buffer.from(await (await opened('assets/a.glb')).arrayBuffer()).equals(files['assets/a.glb']));
    // and a piece that doesn't come fails the file that needs it, not the page
    const lost = unpacking(list, async (name) => (name.startsWith('packed/') ? new Response(null, { status: 404 }) : plain(name)));
    await assert.rejects((await lost('assets/a.glb')).arrayBuffer(), /didn't come/);
  } finally { fs.rmSync(at, { recursive: true }); }
});

test('the page is told what is packed before its own scripts run', () => {
  const page = '<title>x</title>\n<script type="module" src="main.js"></script>';
  const made = namedIn(page, { files: { 'assets/</script>.glb': [1, [1]] }, shared: {} });
  assert.ok(made.indexOf('orc-packed') < made.indexOf('unpack.js') && made.indexOf('unpack.js') < made.indexOf('main.js'));
  assert.equal(made.split('</script>').length, 4, 'a name can\'t end the script');
  assert.throws(() => namedIn('<title>x</title>', {}), /no main\.js/);
  assert.deepEqual(partsOf(Buffer.from('nothing known')), []);
});
