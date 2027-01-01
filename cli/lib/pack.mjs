// What `orc publish` does so that a game's files travel small and arrive as they were, to the byte (cli/web/unpack.js
// puts them together again in the page). Hosts pack text and programs on the way, but not models and sounds.
//   - What several files have in them, such as one picture in many models, travels once, in packed/.
//   - Numbers that change little from one item to the next are written as the differences, their bytes side by side:
//     then gzip finds far more that repeats. Nothing is rounded and nothing is left out.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Hosts pack these on the way themselves, or they are packed already.
const LEAVE = /\.(png|jpe?g|webp|gif|mp3|ogg|woff2?|gz|br|zip|txt|json|html?|css|js|mjs|svg|md|wasm)$/i;
/** A part is unpacked as soon as it is there, so that bytes keep coming out. */
const BLOCK = 1 << 18;
/** Smaller parts aren't worth a request of their own. */
const SHARED_FROM = 1 << 12;
const WIDTH = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, LANES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

/** The parts of a .glb that are known: numbers, with the size of an item and of a number, and pictures with stride 0. */
function ofModel(b) {
  const long = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + long)), bin = 28 + long, out = [];
  const view = (i, more = 0) => ({ v: j.bufferViews[i], at: bin + (j.bufferViews[i].byteOffset ?? 0) + more });
  const numbers = (i, more, count, width, lanes) => {
    const { v, at } = view(i, more), stride = width * lanes;
    // several kinds in turn: the whole view, item by item
    if (v.byteStride && v.byteStride !== stride) return out.push({ at: bin + (v.byteOffset ?? 0), long: v.byteLength - (v.byteLength % v.byteStride), stride: v.byteStride, width: v.byteStride % 4 ? 1 : 4, order: 1 });
    out.push({ at, long: count * stride, stride, width, order: 1 });
  };
  for (const a of j.accessors ?? []) {
    const width = WIDTH[a.componentType], lanes = LANES[a.type];
    if (!width || !lanes) continue;
    if (a.bufferView !== undefined) numbers(a.bufferView, a.byteOffset ?? 0, a.count, width, lanes);
    if (a.sparse) {
      const { count, indices, values } = a.sparse;
      numbers(indices.bufferView, indices.byteOffset ?? 0, count, WIDTH[indices.componentType], 1);
      numbers(values.bufferView, values.byteOffset ?? 0, count, width, lanes);
    }
  }
  for (const image of j.images ?? []) if (image.bufferView !== undefined) { const { v, at } = view(image.bufferView); out.push({ at, long: v.byteLength, stride: 0 }); }
  return out;
}

/** The samples of a .wav of 16 bits: how much a sample differs from the line through the two before it. */
function ofSound(b) {
  let lanes = 0;
  for (let at = 12; at + 8 <= b.length;) {
    const name = b.toString('latin1', at, at + 4), long = b.readUInt32LE(at + 4);
    if (name === 'fmt ' && b.readUInt16LE(at + 8) === 1 && b.readUInt16LE(at + 22) === 16) lanes = b.readUInt16LE(at + 10);
    if (name === 'data' && lanes) { const stride = 2 * lanes, some = Math.min(long, b.length - at - 8); return [{ at: at + 8, long: some - (some % stride), stride, width: 2, order: 2 }]; }
    at += 8 + long + (long & 1);
  }
  return [];
}

/** The known parts of a file, in their order and none over another. A file of another kind, or a broken one, has none. */
export function partsOf(b) {
  let found = [];
  try {
    if (b.length > 20 && b.toString('latin1', 0, 4) === 'glTF') found = ofModel(b);
    else if (b.length > 44 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WAVE') found = ofSound(b);
  } catch { /* then it goes as it is */ }
  let end = 0;
  return found.sort((x, y) => x.at - y.at || y.long - x.long).filter((p) => { if (!(p.long > 0 && p.at >= end && p.at + p.long <= b.length)) return false; end = p.at + p.long; return true; });
}

/** The reverse of `restore` in unpack.js. */
export function arrange(bytes, stride, width, order) {
  const copy = new Uint8Array(bytes), v = width === 4 ? new Uint32Array(copy.buffer) : width === 2 ? new Uint16Array(copy.buffer) : copy, lanes = stride / width, top = 32 - width * 8;
  for (let o = 0; o < order; o++) for (let i = v.length - 1; i >= lanes; i--) v[i] -= v[i - lanes];
  for (let i = 0; i < v.length; i++) { const d = (v[i] << top) >> top; v[i] = (d << 1) ^ (d >> 31); }
  const many = copy.length / stride, out = new Uint8Array(copy.length);
  for (let k = 0; k < stride; k++) for (let i = 0, to = k * many, from = k; i < many; i++, from += stride) out[to + i] = copy[from];
  return out;
}

/** A stretch of bytes as [bytes for the packed file, how the page reads them back]. */
function written(bytes, part) {
  if (!part || !part.stride) return { data: [bytes], says: [bytes.length] };
  const data = [], says = [], block = Math.max(1, Math.floor(BLOCK / part.stride)) * part.stride;
  for (let at = 0; at < bytes.length; at += block) {
    const some = bytes.subarray(at, at + block);
    data.push(arrange(some, part.stride, part.width, part.order));
    says.push([some.length, part.stride, part.width, part.order]);
  }
  return { data, says };
}
/** Neighbours that are taken as they are become one. */
const joined = (parts) => parts.reduce((out, p) => { if (typeof p === 'number' && typeof out.at(-1) === 'number') out[out.length - 1] += p; else out.push(p); return out; }, []);
const nameOf = (bytes, part) => crypto.createHash('sha256').update(bytes).update(part.stride ? `${part.stride}/${part.width}/${part.order}` : '').digest('hex').slice(0, 24);

/** Packs those of `names` (files below `folder`) that get smaller by it, in place, and puts what several of them have into
 *  `folder`/packed/. Gives what the page needs to know, { files, shared }, the bytes before and after, and which of the shared pieces each file has. */
export function pack(folder, names) {
  const all = names.filter((n) => !LEAVE.test(n)).map((name) => {
    const bytes = fs.readFileSync(path.join(folder, name)), parts = partsOf(bytes);
    for (const p of parts) if (p.long >= SHARED_FROM) p.id = nameOf(bytes.subarray(p.at, p.at + p.long), p);
    return { name, bytes, parts };
  });
  const seen = new Map();
  for (const f of all) for (const p of f.parts) if (p.id) seen.set(p.id, (seen.get(p.id) ?? 0) + 1);

  const files = {}, shared = {}, held = new Map();
  const has = {};
  let before = 0, after = 0;
  for (const { name, bytes, parts } of all) {
    const data = [], says = [], uses = [];
    let at = 0;
    const own = (from, to, part) => { if (to > from) { const w = written(bytes.subarray(from, to), part); data.push(...w.data); says.push(...w.says); } };
    for (const p of parts) {
      own(at, p.at);
      if (p.id && seen.get(p.id) > 1) {
        const some = bytes.subarray(p.at, p.at + p.long);
        if (!held.has(p.id)) {
          const w = written(some, p), plain = Buffer.concat(w.data), small = zlib.gzipSync(plain, { level: 9 }), gzipped = small.length < plain.length * 0.97;
          held.set(p.id, { size: some.length, gzipped, says: joined(w.says), body: gzipped ? small : plain });
        }
        uses.push(p.id);
        says.push(p.id);
      } else own(p.at, p.at + p.long, p);
      at = p.at + p.long;
    }
    own(at, bytes.length);
    const small = zlib.gzipSync(Buffer.concat(data), { level: 9 });
    // not worth the work in the page
    if (!uses.length && small.length > bytes.length * 0.92) continue;
    fs.writeFileSync(path.join(folder, name), small);
    files[name] = [bytes.length, joined(says)];
    before += bytes.length;
    after += small.length;
    if (uses.length) has[name] = [...new Set(uses)];
    for (const id of uses) if (!shared[id]) {
      const { size, gzipped, says: how, body } = held.get(id);
      shared[id] = [size, gzipped ? 1 : 0, how];
      fs.mkdirSync(path.join(folder, 'packed'), { recursive: true });
      fs.writeFileSync(path.join(folder, 'packed', id), body);
      after += body.length;
    }
  }
  return { list: { files, shared }, before, after, has };
}

/** The page of a published game with what is packed named in it, before the page's own scripts. */
export function namedIn(page, list) {
  const script = '<script type="module" src="main.js"></script>';
  if (!page.includes(script)) throw new Error('the page has no main.js to put unpack.js before. This is a fault of orc, please report it');
  return page.replace(script, () => `<script type="application/json" id="orc-packed">${JSON.stringify(list).replaceAll('<', '\\u003c')}</script>\n<script type="module" src="unpack.js"></script>\n${script}`);
}
