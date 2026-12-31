// Gives a head the picture of its creases, drawn out of its own face shapes: where a shape presses the skin together, lines run across that.
//
//   node engine/art/creases.mjs assets/head.glb            writes the picture into the file; run it again and it is drawn anew
//     --out FILE      into another file
//     --size 1024     dots along each side
//     --without open   a shape that is to fold nothing, here and in the game, by its name, such as a jaw that opens at every word; as often as you like
//     --blood U,V,WIDE,HIGH,MUCH   a place where blood shows, in parts of the picture; as often as you like. Else it guesses.
//                    With several skins in the file they are places on the one that the shapes move most
//
// It takes each material whose name begins with `skin`. The picture goes where the skin's glow would be: red the height of creases that lie across
// it, green of those that stand upright, 128 neither in nor out; blue how much blood shows. `creases` and `flush` of kit.Thing bring it out.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { clamp, dice } from './sculpt.mjs';

const { PI, abs, atan2, cos, exp, floor, hypot, max, min, round, sin, sqrt } = Math;
const LIKE = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const line = (x, xs, ys) => { for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * clamp((x - xs[i - 1]) / (xs[i] - xs[i - 1])); return ys.at(-1); };

function read(file) {
  const b = fs.readFileSync(file);
  if (b.length < 28 || b.toString('latin1', 0, 4) !== 'glTF') throw new Error(`${file} is no .glb.`);
  const long = b.readUInt32LE(12);
  return { doc: JSON.parse(b.subarray(20, 20 + long)), data: b.subarray(28 + long, 28 + long + b.readUInt32LE(20 + long)) };
}
function numbers({ doc, data }, i) {
  const a = doc.accessors[i], n = WIDE[a.type], view = new DataView(data.buffer, data.byteOffset, data.byteLength), out = new Float64Array(a.count * n);
  const from = (part, type, count, wide, put) => {
    const T = LIKE[type], v = doc.bufferViews[part.bufferView];
    if (!T || !wide) throw new Error(`Accessor ${i} is packed in a way that isn't read here: write the file without packed numbers.`);
    const step = v.byteStride || wide * T.BYTES_PER_ELEMENT, start = (v.byteOffset || 0) + (part.byteOffset || 0), whole = a.normalized && part === a ? 2 ** (8 * T.BYTES_PER_ELEMENT) - 1 : 1, get = { 1: 'getUint8', 2: 'getUint16', 4: type === 5126 ? 'getFloat32' : 'getUint32' }[T.BYTES_PER_ELEMENT];
    for (let k = 0; k < count; k++) for (let c = 0; c < wide; c++) put(k, c, view[get](start + k * step + c * T.BYTES_PER_ELEMENT, true) / whole);
  };
  if (a.bufferView !== undefined) from(a, a.componentType, a.count, n, (k, c, x) => { out[k * n + c] = x; });
  // only the corners that aren't as there: how Blender writes a shape that moves a small part of a head
  if (a.sparse) {
    const at = new Uint32Array(a.sparse.count);
    from(a.sparse.indices, a.sparse.indices.componentType, at.length, 1, (k, _, x) => { at[k] = x; });
    from(a.sparse.values, a.componentType, at.length, n, (k, c, x) => { out[at[k] * n + c] = x; });
  }
  return out;
}
/** How the nodes above a mesh turn and stretch it, as three rows of three: a head made in centimetres has its folds in metres all the same. */
function stretched(doc, mesh) {
  const above = new Map((doc.nodes ?? []).flatMap((n, i) => (n.children ?? []).map((c) => [c, i])));
  const own = ({ matrix: m, rotation: [x, y, z, w] = [0, 0, 0, 1], scale: [a, b, c] = [1, 1, 1] }) => m ? [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]]
    : [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y - z * w) * b, 2 * (x * z + y * w) * c, 2 * (x * y + z * w) * a, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z - x * w) * c, 2 * (x * z - y * w) * a, 2 * (y * z + x * w) * b, (1 - 2 * (x * x + y * y)) * c];
  let out = [1, 0, 0, 0, 1, 0, 0, 0, 1], at = (doc.nodes ?? []).findIndex((n) => n.mesh === mesh);
  // the joints of a skin say where it stands, and its own node says nothing
  if (at < 0 || doc.nodes[at].skin !== undefined) return out;
  for (; at !== undefined; at = above.get(at)) { const m = own(doc.nodes[at]), was = out; out = was.map((_, i) => { const [r, c] = [floor(i / 3), i % 3]; return m[r * 3] * was[c] + m[r * 3 + 1] * was[3 + c] + m[r * 3 + 2] * was[6 + c]; }); }
  return out;
}
const placed = (m, a) => a.map((_, i) => { const k = i - i % 3, r = i % 3 * 3; return m[r] * a[k] + m[r + 1] * a[k + 1] + m[r + 2] * a[k + 2]; });

/** Three quick means in a row, nearly a bell. */
function blurred(f, size, r) {
  let a = f, b = new Float32Array(f.length);
  for (let turn = 0; turn < 3; turn++) for (const [one, next] of [[1, size], [size, 1]]) {
    for (let j = 0; j < size; j++) { let s = 0; for (let i = -r; i <= r; i++) s += a[j * next + clamp(i, 0, size - 1) * one]; for (let i = 0; i < size; i++) { b[j * next + i * one] = s / (2 * r + 1); s += a[j * next + min(i + r + 1, size - 1) * one] - a[j * next + max(i - r, 0) * one]; } }
    [a, b] = [b, a === f ? new Float32Array(f.length) : a];
  }
  return a;
}

/** One skin: its places, its places in the picture, its triangles and what each shape adds. */
class Skin {
  constructor(P, U, I, size) {
    Object.assign(this, { P, U, I, size, tris: I.length / 3, one: new Uint32Array(P.length / 3) });
    const known = new Map();
    for (let v = 0; v < this.one.length; v++) { const k = [0, 1, 2].map((c) => round(P[v * 3 + c] * 1e5)).join(); if (!known.has(k)) known.set(k, known.size); this.one[v] = known.get(k); }
    this.many = known.size;
    this.area = new Float64Array(this.tris);
  }
  /** For each triangle: how it is stretched along the picture's right, slanting and across that; metres to the picture's width and height. */
  strain(D) {
    const { P, U, I } = this, out = new Float64Array(this.tris * 5);
    for (let t = 0; t < this.tris; t++) {
      const [a, b, c] = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]], [a1, b1, a2, b2] = [U[b * 2] - U[a * 2], U[b * 2 + 1] - U[a * 2 + 1], U[c * 2] - U[a * 2], U[c * 2 + 1] - U[a * 2 + 1]], det = a1 * b2 - a2 * b1;
      const ways = (add) => { const e = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k] + add * (D[b * 3 + k] - D[a * 3 + k])), f = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k] + add * (D[c * 3 + k] - D[a * 3 + k])); return [e.map((x, k) => (x * b2 - f[k] * b1) / det), f.map((x, k) => (x * a1 - e[k] * a2) / det), e, f]; };
      const [u, v, e, f] = ways(0), dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
      this.area[t] = hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]);
      if (abs(det) < 1e-12) continue;
      const lu = max(hypot(...u), 1e-9), lean = dot(u, v) / lu, up = sqrt(max(dot(v, v) - lean * lean, 1e-18)), [mu, mv] = ways(1);
      const x = mu.map((q) => q / lu), y = mv.map((q, k) => (q - x[k] * lean) / up);
      out.set([clamp((dot(x, x) - 1) / 2, -0.8, 0.8), clamp(dot(x, y) / 2, -0.8, 0.8), clamp((dot(y, y) - 1) / 2, -0.8, 0.8), lu, hypot(...v)], t * 5);
    }
    return out;
  }
  /** The same as pictures, smoothed over the triangles, one for each of the five. `inside` is 1 where there is skin. */
  pictures(own) {
    const { I, U, one, size } = this;
    let there;
    for (let turn = 0; turn < 4; turn++) {
      there = new Float64Array(this.many * 5); const all = new Float64Array(this.many).fill(1e-12);
      for (let t = 0; t < this.tris; t++) for (let e = 0; e < 3; e++) { const n = one[I[t * 3 + e]]; all[n] += this.area[t]; for (let c = 0; c < 5; c++) there[n * 5 + c] += own[t * 5 + c] * this.area[t]; }
      for (let n = 0; n < this.many; n++) for (let c = 0; c < 5; c++) there[n * 5 + c] /= all[n];
      own = own.map((_, i) => { const t = floor(i / 5); return (there[one[I[t * 3]] * 5 + i % 5] + there[one[I[t * 3 + 1]] * 5 + i % 5] + there[one[I[t * 3 + 2]] * 5 + i % 5]) / 3; });
    }
    const out = Array.from({ length: 5 }, () => new Float32Array(size * size)), inside = new Uint8Array(size * size);
    for (let t = 0; t < this.tris; t++) {
      const v = [0, 1, 2].map((e) => I[t * 3 + e]), [x, y] = [0, 1].map((c) => v.map((k) => U[k * 2 + c] * size)), det = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
      if (abs(det) < 1e-9) continue;
      for (let j = max(floor(min(...y)), 0); j <= min(floor(max(...y)), size - 1); j++) for (let i = max(floor(min(...x)), 0); i <= min(floor(max(...x)), size - 1); i++) {
        const q = ((i + 0.5 - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j + 0.5 - y[0])) / det, r = ((x[1] - x[0]) * (j + 0.5 - y[0]) - (i + 0.5 - x[0]) * (y[1] - y[0])) / det;
        if (q < -0.001 || r < -0.001 || q + r > 1.001) continue;
        const at = j * size + i; inside[at] = 1;
        for (let c = 0; c < 5; c++) out[c][at] = there[one[v[0]] * 5 + c] * (1 - q - r) + there[one[v[1]] * 5 + c] * q + there[one[v[2]] * 5 + c] * r;
      }
    }
    return { out, inside };
  }
}

/** Blood never stands in skin evenly: large and small patches, 0 to 1 and 0.5 in the middle. `one`: metres that the picture is wide. */
function patchy(u, v, one) {
  let sum = 0;
  for (const [wide, much, c, d] of [[0.022, 0.5, 1, 0], [0.009, 0.3, 0.8, 0.6], [0.0035, 0.2, 0.6, 0.8]]) {
    const [x, y] = [(u * c - v * d) * one / wide, (u * d + v * c) * one / wide], [i, j] = [floor(x), floor(y)], [a, b] = [x - i, y - j].map((q) => q * q * (3 - 2 * q));
    const at = (m, n) => { let h = Math.imul(m, 374761393) + Math.imul(n, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
    sum += much * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
  }
  return clamp((sum - 0.5) * 1.7 + 0.5);
}
/** The heights of the creases across and upright, -1 to 1, and how much of the skin is worked by the shapes. */
function drawn(skin, shapes) {
  const { size } = skin, die = dice(3), rough = () => sqrt(-2 * Math.log(max(die(), 1e-9))) * cos(2 * PI * die());
  const across = new Float32Array(size * size), upright = new Float32Array(size * size), worked = new Float32Array(size * size);
  const rest = skin.pictures(skin.strain(new Float64Array(skin.P.length))), { inside } = rest;
  let [lu, lv] = [rest.out[3], rest.out[4]];
  const known = lu.filter((_, i) => inside[i] && lu[i] > 0).sort(), usual = known[known.length >> 1] || 1;
  lu = lu.map((x) => x || usual); lv = lv.map((x) => x || usual);
  // metres to a hole or the rim: near the eyes and the mouth creases are fine and close
  const edge = new Float32Array(size * size).map((_, i) => inside[i] ? 1e9 : 0);
  for (const [from, to, step] of [[0, size, 1], [size - 1, -1, -1]]) for (let j = from; j !== to; j += step) for (let i = from; i !== to; i += step) for (const [x, y, d] of [[-step, 0, 1], [0, -step, 1], [-step, -step, 1.4142], [step, -step, 1.4142]]) { const a = i + x, b = j + y; if (a >= 0 && b >= 0 && a < size && b < size) edge[j * size + i] = min(edge[j * size + i], edge[b * size + a] + d); }
  for (const D of shapes) {
    const [a, b, c] = skin.pictures(skin.strain(D)).out, along = new Float32Array(size * size), aside = new Float32Array(size * size), press = new Float32Array(size * size);
    for (let i = 0; i < a.length; i++) {
      const wide = hypot((a[i] - c[i]) / 2, b[i]), low = max(wide - (a[i] + c[i]) / 2, 0), turn = atan2(2 * b[i], a[i] - c[i]);
      press[i] = low; along[i] = cos(turn) * low; aside[i] = sin(turn) * low; worked[i] += (abs(a[i]) + abs(c[i])) / shapes.length;
    }
    const [x2, y2, low] = [blurred(along, size, 5), blurred(aside, size, 5), blurred(press, size, 2).map((x, i) => x * inside[i])];
    const taken = new Uint8Array(size * size), order = [];
    for (let i = 0; i < low.length; i += 7) if (low[i] >= 0.07) order.push(i);
    order.sort((p, q) => low[q] - low[p] || p - q);
    for (const o of order) {
      if (taken[o]) continue;
      // both ways from here, along what is stretched most
      const parts = [1, -1].map((s) => {
        let [x, y] = [o % size + 0.5, floor(o / size) + 0.5], way = null, wob = 0; const out = [];
        for (let k = 0; k < 260; k++) {
          const at = floor(y) * size + floor(x), turn = atan2(y2[at], x2[at]) / 2 + wob; let d = [cos(turn) * s, sin(turn) * s];
          if (way) { if (d[0] * way[0] + d[1] * way[1] < 0) d = [-d[0], -d[1]]; d = [way[0] * 0.75 + d[0] * 0.25, way[1] * 0.75 + d[1] * 0.25]; const l = hypot(...d) || 1; d = [d[0] / l, d[1] / l]; }
          way = d; x += d[0] * 0.0004 / lu[at] * size; y += d[1] * 0.0004 / lv[at] * size; wob = 0.93 * wob + rough() * 0.035;
          const to = floor(y) * size + floor(x);
          if (!(x > 0 && y > 0 && x < size && y < size) || low[to] < 0.05 || !inside[to] || (k > 4 && taken[to])) break;
          out.push([x, y, d[0] * d[0]]);
        }
        return out;
      });
      const run = [...parts[1].reverse(), ...parts[0]];
      if (run.length < 14) { taken[o] = 1; continue; }
      const dot = sqrt(lu[o] * lv[o]) / size, space = line(edge[o] * dot, [0, 0.004, 0.02, 0.05], [0.0016, 0.0022, 0.0052, 0.0075]), wide = clamp(space * 0.2, 0.00035, 0.0011);
      const strong = min(low[o] / 0.3, 1) * (0.75 + 0.35 * die()), keep = space * (0.8 + 0.35 * die()), far = max(keep, wide * 6) / dot, near = new Map();
      run.forEach(([x, y], k) => {
        for (let j = max(floor(y - far), 0); j <= min(floor(y + far), size - 1); j++) for (let i = max(floor(x - far), 0); i <= min(floor(x + far), size - 1); i++) {
          const d = (i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2, at = j * size + i, was = near.get(at);
          if (d < far * far && (!was || d < was[0])) near.set(at, [d, k]);
        }
      });
      for (const [at, [d2, k]] of near) {
        const d = sqrt(d2) * dot, [x, y, lies] = run[k];
        if (d < keep) taken[at] = 1;
        const h = strong * sin(PI * k / (run.length - 1)) ** 0.6 * line(low[floor(y) * size + floor(x)], [0.05, 0.2], [0.4, 1]) * (0.38 * exp(-((d / wide / 2.8) ** 2)) - exp(-((d / wide) ** 2)));
        // a slanting one is in both, for the shader knows only the two ways in which skin is pressed
        for (const [f, share] of [[across, lies], [upright, 1 - lies]]) { const v = h * min(share * 2, 1); if (abs(v) > abs(f[at])) f[at] = v; }
      }
    }
  }
  return { across, upright, worked: blurred(worked, size, round(size / 40)), inside, one: usual };
}

function png(rgb, size) {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
  const part = (name, body) => { const b = Buffer.concat([Buffer.from(name), body]), out = Buffer.alloc(b.length + 8); let c = ~0; for (const x of b) c = table[(c ^ x) & 255] ^ c >>> 8; out.writeUInt32BE(body.length, 0); b.copy(out, 4); out.writeUInt32BE(~c >>> 0, b.length + 4); return out; };
  const head = Buffer.alloc(13), rows = Buffer.alloc(size * (size * 3 + 1));
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head.set([8, 2, 0, 0, 0], 8);
  for (let j = 0; j < size; j++) { const to = j * (size * 3 + 1); rows[to] = 1; for (let i = 0; i < size * 3; i++) rows[to + 1 + i] = rgb[j * size * 3 + i] - (i > 2 ? rgb[j * size * 3 + i - 3] : 0); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(rows, { level: 9 })), part('IEND', Buffer.alloc(0))]);
}

/** The file with its picture of creases. `blood`: places as `--blood` takes them. */
export function creased(file, { size = 1024, blood = [], without = [] } = {}) {
  const glb = read(file), { doc } = glb, made = [];
  const skins = doc.materials?.map((m, i) => /^skin/i.test(m.name || '') ? i : -1).filter((i) => i >= 0) ?? [];
  const parts = doc.meshes.flatMap((m) => m.primitives), shaped = (p) => p.targets?.length && p.attributes.TEXCOORD_0 !== undefined && p.indices !== undefined;
  if (!parts.some((p) => skins.includes(p.material) && shaped(p))) throw new Error(`${file} has no material whose name begins with \`skin\` on a part with shapes (shape keys), places in a picture (UVs) and triangles by number.`);
  const names = (p) => doc.meshes.find((m) => m.primitives.includes(p)).extras?.targetNames ?? [];
  for (const w of without) if (!parts.some((p) => shaped(p) && names(p).includes(w))) throw new Error(`No shape of ${file} is called ${w}. It has: ${[...new Set(parts.flatMap(names))].join(', ') || 'none with a name'}.`);
  const moves = (i) => parts.filter((p) => p.material === i && shaped(p)).reduce((s, p) => s + p.targets.reduce((a, t) => a + (t.POSITION === undefined ? 0 : numbers(glb, t.POSITION).reduce((b, x) => b + abs(x), 0)), 0), 0);
  const face = skins.reduce((a, b) => moves(b) > moves(a) ? b : a);
  for (const i of skins) {
    // the engine folds the skin by all shapes that aren't named here, so that one left out doesn't open the folds of the others
    const { creases: _, ...others } = doc.materials[i].extras ?? {}, gone = [...new Set(parts.filter((p) => p.material === i && shaped(p)).flatMap((p) => without.map((w) => names(p).indexOf(w)).filter((k) => k >= 0)))].sort((a, b) => a - b);
    if (gone.length) others.creases = gone.map((k) => `no_crease_${k}_`).join(' ');
    if (Object.keys(others).length) doc.materials[i].extras = others; else delete doc.materials[i].extras;
    const mine = parts.filter((p) => p.material === i && shaped(p)), rest = 0.35;
    const glow = doc.materials[i].emissiveFactor;
    if (glow && glow.some((x) => x > 0)) throw new Error(`The skin ${doc.materials[i].name} glows: its picture of creases needs the place of that glow.`);
    if (!mine.length) { made.push([i, png(Uint8Array.from({ length: 192 }, (_, k) => k % 3 < 2 ? 128 : rest * 255), 8)]); continue; }
    const places = i === face ? blood : [];
    const rgb = new Uint8Array(size * size * 3).map((_, k) => k % 3 < 2 ? 128 : rest * 255);
    for (const p of mine) {
      const stands = stretched(doc, doc.meshes.findIndex((m) => m.primitives.includes(p))), at = placed(stands, numbers(glb, p.attributes.POSITION)), skin = new Skin(at, numbers(glb, p.attributes.TEXCOORD_0), Uint32Array.from(numbers(glb, p.indices)), size);
      // the kit moves the first eight
      const got = drawn(skin, p.targets.slice(0, 8).filter((t, k) => t.POSITION !== undefined && !without.includes(names(p)[k])).map((t) => placed(stands, numbers(glb, t.POSITION))));
      const some = got.worked.filter((_, k) => got.inside[k]).sort(), most = some[floor(some.length * 0.95)] || 1;
      for (let k = 0; k < size * size; k++) {
        // up to the very rim, or the small sizes of the picture would mix in what lies beside it
        if (!got.inside[k]) continue;
        const [u, v] = [(k % size + 0.5) / size, (floor(k / size) + 0.5) / size];
        const red = places.length ? places.reduce((s, [x, y, w, h, much]) => s + much * exp(-(((u - x) / w) ** 2) - ((v - y) / h) ** 2), rest) : blood.length ? rest : rest + 0.55 * clamp(got.worked[k] / most);
        const shown = rest * 0.7 + (red - rest * 0.7) * (0.35 + 1.3 * patchy(u, v, got.one));
        rgb.set([round(clamp(128 + got.across[k] * 114, 0, 255)), round(clamp(128 + got.upright[k] * 114, 0, 255)), round(clamp(shown) * 255)], k * 3);
      }
    }
    made.push([i, png(rgb, size)]);
  }
  // an older picture of creases goes, all else stays as it is
  const data = [glb.data]; let long = glb.data.length;
  for (const [i, picture] of made) {
    const old = doc.materials[i].emissiveTexture, view = { buffer: 0, byteOffset: long, byteLength: picture.length }, pad = -picture.length & 3;
    data.push(picture, Buffer.alloc(pad)); long += picture.length + pad;
    if (old) {
      const image = doc.images[doc.textures[old.index].source];
      if (image.name !== 'creases') throw new Error(`The skin ${doc.materials[i].name} has another picture where that of its creases goes (emissiveTexture).`);
      doc.bufferViews[image.bufferView] = view;
      continue;
    }
    (doc.images ??= []).push({ bufferView: doc.bufferViews.push(view) - 1, mimeType: 'image/png', name: 'creases' });
    doc.materials[i].emissiveTexture = { index: (doc.textures ??= []).push({ source: doc.images.length - 1 }) - 1 };
  }
  return tidy(doc, Buffer.concat(data));
}
/** Leaves out the bytes that nothing names any more, and writes the file. */
function tidy(doc, data) {
  const used = new Set([...doc.accessors.map((a) => a.bufferView), ...(doc.images ?? []).map((m) => m.bufferView), ...(doc.accessors.flatMap((a) => a.sparse ? [a.sparse.indices.bufferView, a.sparse.values.bufferView] : []))]);
  const parts = []; let long = 0;
  doc.bufferViews.forEach((v, i) => { const b = used.has(i) ? data.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength) : Buffer.alloc(4); v.byteLength = b.length; v.byteOffset = long; parts.push(b, Buffer.alloc(-b.length & 3)); long += b.length + (-b.length & 3); });
  doc.buffers = [{ byteLength: long }];
  const text = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')]), head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + long, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16);
  mid.writeUInt32LE(long, 0); mid.write('BIN\0', 4);
  return Buffer.concat([head, json, mid, ...parts]);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(import.meta.filename)) {
  const args = process.argv.slice(2), blood = [], without = []; let file, out, size;
  const stop = (why) => { console.error(why); process.exit(1); };
  while (args.length) {
    const a = args.shift();
    if (a === '--out') out = args.shift(); else if (a === '--size') size = Number(args.shift()); else if (a === '--without') without.push(args.shift());
    else if (a === '--blood') { const b = (args.shift() ?? '').split(',').map(Number); if (b.length !== 5 || b.some(Number.isNaN)) stop('--blood takes five numbers: across, down, wide, high, how much, such as 0.3,0.4,0.1,0.1,0.7'); blood.push(b); }
    else if (a.startsWith('--') || file) stop(`What is "${a}"? node engine/art/creases.mjs assets/head.glb [--out FILE] [--size 1024] [--without SHAPE] [--blood U,V,WIDE,HIGH,MUCH]`); else file = a;
  }
  if (!file) stop('Which model? node engine/art/creases.mjs assets/head.glb');
  if (size !== undefined && ![256, 512, 1024, 2048].includes(size)) stop('--size is 256, 512, 1024 or 2048.');
  try { const b = creased(file, { size, blood, without }); fs.writeFileSync(out ?? file, b); console.log(`${path.basename(out ?? file)} has its picture of creases, ${round(b.length / 1024)} KB in all.`); } catch (e) { stop(e.message); }
}
