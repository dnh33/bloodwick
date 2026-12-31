// Reads a .glb and measures it: sizes, triangles, what is open, thin or the wrong way round. It draws nothing and needs
// neither Blood nor a browser. Whether the engine takes the file, only the engine itself says (model.mjs asks it).
import { stopped } from './say.mjs';

const KINDS = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 1], 5126: [Float32Array, 1] };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const broken = (what, fix = 'Export the file again. If it stays so, the program that writes it is at fault.') => stopped(what, fix);

export function readGlb(bytes) {
  const b = Buffer.from(bytes);
  if (b.length < 20 || b.toString('latin1', 0, 4) !== 'glTF') throw broken('it is no .glb file', 'Export the model as glTF binary (.glb).');
  if (b.readUInt32LE(4) !== 2) throw broken(`it is glTF ${b.readUInt32LE(4)}, and only 2 is read`, 'Export it as glTF 2.0.');
  if (b.readUInt32LE(8) > b.length) throw broken(`it is cut off: ${b.length} of ${b.readUInt32LE(8)} bytes are there`);
  let json = null, bin = Buffer.alloc(0);
  for (let at = 12; at + 8 <= b.length;) {
    const long = b.readUInt32LE(at), kind = b.readUInt32LE(at + 4), body = b.subarray(at + 8, at + 8 + long);
    if (at + 8 + long > b.length) throw broken('it is cut off inside');
    if (kind === 0x4e4f534a) try { json = JSON.parse(body.toString('utf8')); } catch (e) { throw broken(`its description can't be read: ${e.message}`); }
    else if (kind === 0x004e4942) bin = body;
    at += 8 + long;
  }
  const plain = (x) => x && typeof x === 'object' && !Array.isArray(x);
  if (!plain(json)) throw broken('it has no description in it');
  // From here on every list is a list of objects, so that nobody has to ask again.
  for (const k of ['accessors', 'animations', 'buffers', 'bufferViews', 'cameras', 'images', 'materials', 'meshes', 'nodes', 'scenes', 'skins', 'textures']) if (json[k] !== undefined && !(Array.isArray(json[k]) && json[k].every(plain))) throw broken(`its ${k} are no list of things`);
  for (const k of ['extensionsUsed', 'extensionsRequired']) if (json[k] !== undefined && !Array.isArray(json[k])) throw broken(`its ${k} are no list`);
  const indices = (x) => x === undefined || (Array.isArray(x) && x.every((i) => Number.isInteger(i) && i >= 0));
  for (const m of json.meshes ?? []) if (!Array.isArray(m.primitives) || !m.primitives.every((p) => plain(p) && plain(p.attributes) && p.attributes.POSITION !== undefined)) throw broken(`the mesh ${m.name ?? ''} has no places in it`);
  for (const n of [...(json.nodes ?? []), ...(json.scenes ?? [])]) if (!indices(n.children) || !indices(n.nodes)) throw broken('the order of its parts is broken');
  for (const n of json.nodes ?? []) for (const [k, long] of [['matrix', 16], ['translation', 3], ['rotation', 4], ['scale', 3]]) if (n[k] !== undefined && !(Array.isArray(n[k]) && n[k].length === long && n[k].every((x) => typeof x === 'number'))) throw broken(`the ${k} of the part ${n.name ?? ''} is broken`);
  for (const s of json.skins ?? []) if (!indices(s.joints) || !s.joints) throw broken('its bones are broken');
  return { json, bin };
}

/** The name orc make signs its files with. */
export const GENERATOR = 'Bloodwick, orc make';
/** Whether orc make wrote these bytes. */
export const isMade = (bytes) => { try { return readGlb(bytes).json.asset.generator === GENERATOR; } catch { return false; } };

/** The numbers of one accessor: { out, wide, count }. `what` they are, for the message when they can't be read. */
export function numbers({ json, bin }, index, what) {
  const a = json.accessors?.[index], v = json.bufferViews?.[a?.bufferView], kind = KINDS[a?.componentType], wide = WIDTH[a?.type];
  if (!a || !kind || !wide) throw broken(`${what} point at data that isn't there`);
  const [Type, full] = kind, size = Type.BYTES_PER_ELEMENT, stride = v?.byteStride || size * wide, from = (v?.byteOffset ?? 0) + (a.byteOffset ?? 0);
  if (![a.count, from, stride].every((x) => Number.isInteger(x) && x >= 0) || stride < size * wide) throw broken(`${what} have impossible sizes`);
  // Before any room is made: a small file may claim to be a big one.
  if (v && (v.buffer || (a.count && from + stride * (a.count - 1) + size * wide > bin.length))) throw broken(`${what} read past the end of the file`);
  if (!v && a.count > 5e6) throw broken(`${what} are ${a.count} times nothing`);
  const out = new Float64Array(a.count * wide);
  if (!v) return { out, wide, count: a.count };      // all zero, or only changes to it
  const view = new DataView(bin.buffer, bin.byteOffset, bin.length), get = { Int8Array: 'getInt8', Uint8Array: 'getUint8', Int16Array: 'getInt16', Uint16Array: 'getUint16', Uint32Array: 'getUint32', Float32Array: 'getFloat32' }[Type.name];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < wide; k++) { const x = view[get](from + i * stride + k * size, true); out[i * wide + k] = a.normalized ? Math.max(-1, x / full) : x; }
  return { out, wide, count: a.count };
}

export const times = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
export const placeOf = ({ matrix, translation: t = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale: s = [1, 1, 1] }) => matrix ?? [
  (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
  2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
  2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const box = () => ({ lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] });
const grow = (b, p) => { for (let k = 0; k < 3; k++) { b.lo[k] = Math.min(b.lo[k], p[k]); b.hi[k] = Math.max(b.hi[k], p[k]); } };

/** The nodes its scene begins with. Without scenes, whatever is nobody's child is a beginning. */
export function beginnings(json) {
  const below = new Set((json.nodes ?? []).flatMap((n) => n.children ?? []));
  return json.scenes?.[json.scene ?? 0]?.nodes ?? (json.scenes ? [] : (json.nodes ?? []).map((_, i) => i).filter((i) => !below.has(i)));
}
/** The first set of places on a picture (TEXCOORD_0, _1) that a shown triangle's colour picture asks for and doesn't have. */
function unplaced(json) {
  const seen = new Set(), todo = [...beginnings(json)];
  for (const i of todo) {
    const node = json.nodes?.[i];
    if (!node || seen.has(i)) continue;
    seen.add(i);
    todo.push(...node.children ?? []);
    for (const p of json.meshes?.[node.mesh]?.primitives ?? []) {
      const use = json.materials?.[p.material]?.pbrMetallicRoughness?.baseColorTexture, set = `TEXCOORD_${use?.extensions?.KHR_texture_transform?.texCoord ?? use?.texCoord ?? 0}`;
      if (use && (p.mode ?? 4) >= 4 && p.attributes[set] === undefined) return set;
    }
  }
  return null;
}

/** All triangles where they stand, in metres: { points, normals, triangles: [a, b, c]…, parts, box, pieces }. `pieces` is what each
 *  part is made of: { made, base, first, many }, the primitive itself, and where its corners and its triangles begin here. */
export function flatten(glb) {
  const { json } = glb, points = [], normals = [], triangles = [], parts = [], pieces = [], all = box();
  const scene = beginnings(json);
  let bad = 0, noNormals = 0, oddNormals = 0;
  const seen = new Set();
  const walk = (i, above) => {
    const node = json.nodes?.[i];
    if (!node || seen.has(i)) throw broken(`its node ${i} is missing or stands in a ring`);
    seen.add(i);
    const m = times(above, placeOf(node)), turns = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0;
    const mesh = json.meshes?.[node.mesh];
    if (node.mesh !== undefined && !mesh) throw broken(`its node ${i} asks for a mesh that isn't there`);
    if (mesh) {
      const part = { name: node.name ?? mesh.name ?? `node ${i}`, triangles: 0, box: box(), pivot: [m[12], m[13], m[14]] };
      for (const p of mesh.primitives) {
        if ((p.mode ?? 4) !== 4) { part.other = true; continue; }
        const at = numbers(glb, p.attributes.POSITION, `the places of ${part.name}`), n = p.attributes.NORMAL === undefined ? null : numbers(glb, p.attributes.NORMAL, `the normals of ${part.name}`), base = points.length;
        // Normals go over the other two sides, so that a stretched part keeps them upright.
        const [a, b, c] = [[m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]], [bc, ca, ab] = [cross(b, c), cross(c, a), cross(a, b)], way = turns ? -1 : 1;
        for (let k = 0; k < at.count; k++) {
          const [x, y, z] = at.out.subarray(k * 3, k * 3 + 3), q = [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]);
          if (!q.every(Number.isFinite)) { bad += 1; q.fill(0); }
          points.push(q);
          if (!n) { normals.push(null); noNormals += 1; } else {
            const [u, v, w] = n.out.subarray(k * 3, k * 3 + 3), g = Math.hypot(u, v, w);
            if (!(Math.abs(g - 1) < 0.02)) oddNormals += 1;
            normals.push([0, 1, 2].map((r) => way * (bc[r] * u + ca[r] * v + ab[r] * w)));
          }
          grow(part.box, q);
          grow(all, q);
        }
        const order = p.indices === undefined ? Float64Array.from({ length: at.count }, (_, k) => k) : numbers(glb, p.indices, `the triangles of ${part.name}`).out;
        for (let k = 0; k + 2 < order.length; k += 3) {
          const t = [base + order[k], base + order[k + (turns ? 2 : 1)], base + order[k + (turns ? 1 : 2)]];
          if (t.some((v) => !Number.isInteger(v) || v < base || v >= points.length)) throw broken(`a triangle of ${part.name} names a corner that isn't there`);
          triangles.push(t);
          part.triangles += 1;
        }
        pieces.push({ made: p, base, first: triangles.length - Math.floor(order.length / 3), many: Math.floor(order.length / 3) });
      }
      parts.push(part);
    }
    for (const c of node.children ?? []) walk(c, m);
  };
  for (const i of scene) walk(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return { points, normals, triangles, parts, pieces, box: all, bad, noNormals, oddNormals };
}

const unit = (v) => v.map((x) => x / len(v));
const frame = ({ box: b }, way) => { const up = Math.abs(way[1]) / len(way) > 0.99 ? [0, 0, way[1] > 0 ? 1 : -1] : [0, 1, 0], w = unit(way), r = unit(cross(w, up)); return { w, r, u: cross(r, w), mid: b.lo.map((x, k) => (x + b.hi[k]) / 2) }; };
/** How far it reaches from its middle, to the side and up, seen along `way`. */
export function reach(f, way) {
  const { r, u, mid } = frame(f, way);
  return f.points.reduce(([x, y], p) => { const d = sub(p, mid); return [Math.max(x, Math.abs(dot(d, r))), Math.max(y, Math.abs(dot(d, u)))]; }, [0, 0]);
}

/** One look from far away, `way` being where it looks to: which places are covered, and where the nearest face shows
 *  its back. `half`: metres from the middle of the picture to its edge. The engine leaves backs out, so there one looks through. */
export function lookAt(f, way, size = 200, half = null) {
  const { points, triangles, box: b } = f, { w, r, u, mid } = frame(f, way), radius = len(sub(b.hi, b.lo)) / 2 || 1;
  const k = size / 2 / (half ?? radius * 1.04), flat = points.map((p) => { const d = sub(p, mid); return [size / 2 + dot(d, r) * k, size / 2 - dot(d, u) * k, dot(d, w)]; });
  const deep = new Float64Array(size * size).fill(Infinity), back = new Uint8Array(size * size);
  for (const [i, j, l] of triangles) {
    const [a, c, d] = [flat[i], flat[j], flat[l]], area = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], c[0], d[0]))), x1 = Math.min(size - 1, Math.ceil(Math.max(a[0], c[0], d[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], c[1], d[1]))), y1 = Math.min(size - 1, Math.ceil(Math.max(a[1], c[1], d[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5, s = ((c[0] - px) * (d[1] - py) - (c[1] - py) * (d[0] - px)) / area, t = ((d[0] - px) * (a[1] - py) - (d[1] - py) * (a[0] - px)) / area, v = 1 - s - t;
      if (s < 0 || t < 0 || v < 0) continue;
      const z = s * a[2] + t * c[2] + v * d[2], at = y * size + x;
      // A front and a back at the same place are one sheet with two sides: the front counts.
      if (z < deep[at] - radius * 1e-5 || (z < deep[at] + radius * 1e-5 && back[at])) { deep[at] = Math.min(deep[at], z); back[at] = area > 0 ? 1 : 0; }
    }
  }
  let covered = 0, through = 0;
  for (let i = 0; i < deep.length; i++) if (deep[i] < Infinity) { covered += 1; through += back[i]; }
  return { size, covered, through, mask: Uint8Array.from(deep, (z) => (z < Infinity ? 1 : 0)) };
}

/** Width and height of a PNG or JPEG. */
export function pictureSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length > 4 && b.readUInt16BE(0) === 0xffd8) for (let at = 2; at + 9 < b.length;) {
    if (b[at] !== 0xff) return null;
    while (b[at + 1] === 0xff) at += 1;      // it may be filled up
    const kind = b[at + 1];
    if (kind === 1 || (kind >= 0xd0 && kind <= 0xd8)) { at += 2; continue; }      // marks without a length
    if (at + 9 > b.length) return null;
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) return [b.readUInt16BE(at + 7), b.readUInt16BE(at + 5)];
    at += 2 + b.readUInt16BE(at + 2);
  }
  return null;
}

const round = (x) => Number(x.toPrecision(4)), m = (x) => `${round(x)} m`;
export const SIDES = (() => { const out = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if ([1, 3].includes(Math.abs(x) + Math.abs(y) + Math.abs(z))) out.push([x, y, z]); return out; })();

/** Everything that can be said by counting: { facts, problems, hints }. A hint may be meant so, a problem is none.
 *  `whole` is for a figure: the description of its own file, while `glb` is what the engine made of it at rest (figure.mjs).
 *  The kit sizes and turns it, and its parts move by its joints, so the rules of stiff things don't hold for it. */
export function measure(glb, whole = null) {
  const { json, bin } = glb, problems = [], hints = [], bad = (where, what, fix) => problems.push({ where, what, fix }), hint = (where, what, fix) => hints.push({ where, what, fix });
  // What packages/model reads stands in its load.blood.
  if (json.buffers?.some((b) => b.uri) || json.images?.some((i) => i.uri)) bad('file', 'parts of it lie in other files', 'Export one .glb with everything inside.');
  const odd = [...new Set([...(json.extensionsUsed ?? []), ...(json.extensionsRequired ?? [])])].filter((e) => e !== 'KHR_materials_specular');
  if (odd.length) bad('file', `it uses ${odd.join(', ')}, which the engine doesn't read`, 'Export it without: no compression, and plain materials with colour, roughness, metal and light of their own.');
  if (json.nodes?.some((n) => n.matrix)) bad('file', 'its parts are placed with matrices, which the engine doesn\'t read', 'Export places, turns and sizes one by one, or leave a matrix out that changes nothing.');
  if (json.cameras?.length) bad('file', 'there is a camera in it, and the engine refuses that', 'Leave cameras and lights out of the export. The game has its own.');
  for (const [k, what] of [['scenes', 'scenes'], ['buffers', 'blocks of data']]) if (json[k]?.length > 1) bad('file', `there are ${json[k].length} ${what} in it, and the engine reads one`, 'Export only the one thing.');

  const f = flatten(glb), { triangles, points, normals, parts } = f;
  if (!triangles.length) { bad('file', 'there is no triangle in it', 'Export the mesh itself, and as triangles.'); return { facts: { triangles: 0 }, problems, hints, flat: f }; }
  if (parts.some((p) => p.other)) bad('triangles', 'some of it are lines or points, and only triangles are drawn', 'Turn them into thin solids, or leave them out.');
  if (f.bad) bad('triangles', `${f.bad} corners have no real place (infinite or no number)`, 'Look for a division by zero in what makes the model.');

  const figure = !!whole, file = whole ?? json;
  const size = sub(f.box.hi, f.box.lo), long = Math.max(...size), mid = f.box.lo.map((x, k) => (x + f.box.hi[k]) / 2);
  if (figure) { /* any size will do */ } else if (long < 0.01 || long > 1000) bad('size', `its longest side is ${m(long)}`, `One unit is one metre. ${long > 1000 ? 'If it was made in millimetres, make it 0.001 times as big; in centimetres, 0.01 times.' : 'Make it as big as the thing really is.'}`);
  else if (long < 0.05 || long > 100) hint('size', `its longest side is ${m(long)}`, 'One unit is one metre. If that isn\'t meant, change it in the model and not in the game.');
  const off = [0, 1, 2].map((k) => Math.max(f.box.lo[k], -f.box.hi[k], 0));
  if (!figure && len(off) > long * 0.1) hint('origin', `the origin lies ${m(len(off))} outside of it (its middle is at ${mid.map(round).join(', ')})`, 'It is placed and turned by its origin. Move that to where it stands, or for a moving part to the joint it turns about.');

  // Is it alike on both sides of a plane through its middle? Front and back rarely are, left and right often.
  const cell = long / 24, at = (p) => p.map((x, k) => Math.round((x - mid[k]) / cell)), filled = new Set(points.map((p) => at(p).join()));
  const alike = [0, 1, 2].map((k) => { let yes = 0; for (const p of points) { const q = at(p); q[k] = -q[k]; for (const d of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) if (filled.has(q.map((v, i) => v + d[i]).join())) { yes += 1; break; } } return round(yes / points.length); });
  if (!figure && alike[0] < 0.75 && alike[2] > 0.95) hint('front', 'front and back are alike and left and right are not, so it seems to look to the side', 'The front has to look to -z and up is +y. Turn it a quarter round y in the model.');

  if (triangles.length > 300000) bad('triangles', `${triangles.length} triangles`, 'Make it simpler: a big thing in a small game has 1000 to 20000.');
  else if (triangles.length > 30000) hint('triangles', `${triangles.length} triangles are many for one thing`, 'A big thing in a small game has 1000 to 20000, a small one that is there many times under 1000.');
  let flatOnes = 0, needles = 0, turned = 0, judged = 0;
  const edges = new Map(), weld = new Map(), step = long * 1e-5;
  const same = points.map((p) => { const key = p.map((x) => Math.round(x / step)).join(); if (!weld.has(key)) weld.set(key, weld.size); return weld.get(key); });
  for (const t of triangles) {
    const [a, b, c] = t.map((i) => points[i]), n = cross(sub(b, a), sub(c, a)), area = len(n) / 2, side = Math.max(len(sub(b, a)), len(sub(c, b)), len(sub(a, c)));
    if (area < long * long * 1e-11) flatOnes += 1; else {
      if (2 * area / side / side < 1 / 300) needles += 1;
      if (t.every((i) => normals[i])) { judged += 1; if (t.reduce((s, i) => s + dot(normals[i], n), 0) < 0) turned += 1; }
    }
    const w = t.map((i) => same[i]);
    if (w[0] !== w[1] && w[1] !== w[2] && w[2] !== w[0]) for (let k = 0; k < 3; k++) { const [p, q] = [w[k], w[(k + 1) % 3]], key = p < q ? `${p} ${q}` : `${q} ${p}`, e = edges.get(key) ?? [0, 0]; e[p < q ? 0 : 1] += 1; edges.set(key, e); }
  }
  const open = [...edges.values()].filter(([a, b]) => a + b === 1).length, clash = [...edges.values()].filter(([a, b]) => a + b === 2 && a !== 1).length;
  if (f.noNormals) bad('normals', `${f.noNormals} of ${points.length} corners have none, so light can't fall on them`, 'Export normals: smooth ones for round things, one for each face where an edge is meant to be hard.');
  else if (f.oddNormals) (figure ? hint : bad)('normals', `${f.oddNormals} of ${points.length} are not of length 1`, 'Make each normal one long. A length of 0 comes from a triangle without area.');
  if (turned > judged * 0.005) bad('order', turned > judged * 0.95 ? 'all triangles run the wrong way round: it is inside out' : `${turned} of ${triangles.length} triangles run against their own normals`, 'Corners go counter-clockwise seen from outside. Swap two corners of each of these triangles, or turn the faces in the modeller.');
  const looks = SIDES.map((s) => ({ side: s, ...lookAt(f, s, 160) })), worst = looks.reduce((a, b) => (b.through / (b.covered || 1) > a.through / (a.covered || 1) ? b : a)), through = worst.through / (worst.covered || 1);
  if (through > 0.01) (!figure && through > 0.25 && turned <= judged * 0.005 ? bad : hint)('holes', `from one side (looking along ${worst.side.join(', ')}) one sees through ${Math.round(through * 100)}% of it: there the back of a face is nearest, and backs aren't drawn. ${open} edges are open`, 'Close the shell, give a sheet a second side or some thickness, or make sure that nobody ever sees it from there.');
  const least = Math.min(...size);
  if (least < long * 0.001) hint('thin', `it is a sheet: ${m(long)} long and ${least ? m(least) : 'nothing'} thick`, 'Seen from its edge it vanishes. Give it some thickness, or see to it that nobody looks from there.');
  if (flatOnes) hint('thin', `${flatOnes} triangles have no area`, 'They cost and show nothing. Join the corners that lie on the same place.');
  if (needles > triangles.length * 0.5) hint('thin', `${needles} of ${triangles.length} triangles are needles, over 300 times as long as they are high`, 'They flicker in the distance and take light badly. Share long faces out more evenly.');

  // One that a figure uses as colour and as data was laid in twice (figure.mjs), and is still one.
  const pictures = (json.images ?? []).filter((i) => !(figure && i.extras?.again)).map((i, k) => { const v = json.bufferViews?.[i.bufferView], s = v && pictureSize(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)); return { name: i.name ?? `picture ${k}`, width: s?.[0] ?? null, height: s?.[1] ?? null, bytes: v?.byteLength ?? 0 }; });
  for (const p of pictures) {
    if (!p.width) bad(`picture ${p.name}`, 'it is neither PNG nor JPEG, or it is broken', 'Export it as PNG or JPEG.');
    else if (Math.max(p.width, p.height) > 4096) bad(`picture ${p.name}`, `${p.width} x ${p.height}`, 'Many graphics cards take 4096 at most. 1024 is enough for one thing.');
    else if (Math.max(p.width, p.height) > 2048) hint(`picture ${p.name}`, `${p.width} x ${p.height} take ${Math.round(p.width * p.height * 4 * 4 / 3 / 1e6)} MB on the graphics card`, '1024 is enough for one thing in a small game.');
  }
  const without = pictures.length ? unplaced(file) : null;
  if (without) bad('pictures', `a part has a picture and no places on it (${without})`, 'Unwrap the part and export its UVs.');
  const painted = json.meshes.some((x) => x.primitives.some((p) => p.attributes.COLOR_0 !== undefined)), plain = (json.materials ?? []).every((x) => { const c = x.pbrMetallicRoughness?.baseColorFactor; return !c || c.slice(0, 3).every((v) => v > 0.99); });
  if (!painted && !pictures.length && plain) hint('colours', 'it has no colour of its own', 'Give its materials a baseColorFactor, or paint its corners. The game can tint the whole model with one colour.');

  const clips = (file.animations ?? []).map((a, i) => a.name ?? `movement ${i}`);
  if (clips.length && !figure) hint('parts', `there are movements in it (${clips.join(', ')}) and no bones, and the kit shows such a model as one stiff piece`, 'Make each part that moves a file of its own, with its origin at the joint, and turn it in the game.');
  const lone = parts.length > 1 && parts.some((p) => len(p.pivot) > long * 0.01);
  if (lone && !figure) hint('parts', `${parts.length} parts have origins of their own`, 'The kit moves whole files only. If one of them has to move, make it a file of its own, with its origin at the joint.');
  return {
    flat: f, problems, hints,
    facts: {
      size: { x: round(size[0]), y: round(size[1]), z: round(size[2]) }, middle: mid.map(round), lowest: round(f.box.lo[1]), alike: { 'left and right': alike[0], 'up and down': alike[1], 'front and back': alike[2] },
      triangles: triangles.length, corners: points.length, openEdges: open, edgesThatClash: clash, wrongWayRound: turned, withoutArea: flatOnes, needles, seenThrough: round(through),
      materials: json.materials?.length ?? 0, paintedCorners: painted, pictures, movements: clips, bones: file.skins?.reduce((n, s) => n + s.joints.length, 0) ?? 0,
      parts: parts.map((p) => ({ name: p.name, triangles: p.triangles, size: sub(p.box.hi, p.box.lo).map(round), origin: p.pivot.map(round) })),
    },
  };
}
