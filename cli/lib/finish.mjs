// Whether a model was finished or left lazy: its surface has pictures, they show something, light finds relief in them, and
// its edges aren't all as sharp as a knife. Counted from the file alone, so it can't say whether a model is good: noise in
// clouds passes. That is for whoever looks at the sheet.
import { numbers, readGlb } from './glb.mjs';
import { coarse } from './pixels.mjs';

/** So much of what has to have a surface may be without, before the model fails. Measured on some two hundred models of whole games. */
const BARE = 1 / 3, SAME = 0.8, SMOOTH = 0.95, KNIFE = 0.8, RAW = 1 / 3;
const LOOKS = 3000;            // places on the model that are looked at, shared out by area
const SHEET = 0.02;            // as thin as paper, by its length: that needs no relief
const DENSE = 10000, ROUGH = 0.25;      // from so many triangles on they may hold the relief themselves: then this much of what bends is hollow
const BRIGHT = 0.2;
/** Whether a material's name has one of these words, whole: "darkGlass" and "glass_old" do, "iceland" doesn't. `last`: only as what the thing is,
 *  so that an ice cart, an oil drum and a water tank aren't made of it. */
const wordsOf = (name) => name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').toLowerCase().split(/[^a-z]+/).filter(Boolean), named = (name, any, last = []) => { const w = wordsOf(name); return w.some((x) => any.includes(x)) || last.includes(w.at(-1)); };
const FREE = [['glass', 'leaf', 'leaves'], ['ice', 'water', 'oil']];
/** The engine lays pictures of its own on what is called so (kit/plain/surfaces.blood). */
const LAID = /limestone|sandstone|(^|[^a-z])(leaf|leaves|foliage)/i;
/** Strands are as fine as their relief would be. */
const STRANDS = /(^|[^a-z])hair/i;
/** Wet, or as thin as a sheet however it curls: there light finds nothing in the real one either. */
const SLICK = ['eyeball', 'eyeballs', 'paper', 'page', 'pages', 'parchment', 'feather', 'feathers'];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const percent = (x) => `${Math.round(x * 100)}%`;

/** A model's file may come from anywhere: only what one can read of it goes to a terminal. */
const readable = (text) => String(text).replace(/\p{C}+/gu, ' ');
/** Why a model is meant to stay plain, as its file says it (`PLAIN` in a script, or `orc model --plain`), or null. */
export const reasonIn = ({ asset }) => (typeof asset?.extras?.plain === 'string' && readable(asset.extras.plain).trim()) || null;
/** The same file with such a reason in it, or without one. */
export const withReason = (bytes, text) => reheaded(bytes, (json) => { json.asset = { ...json.asset, extras: { ...json.asset?.extras, plain: text } }; if (!text) delete json.asset.extras.plain; });
/** The same file after `change(json)`, which changes what stands in its head. */
export function reheaded(bytes, change) {
  const { json, bin } = readGlb(bytes);
  change(json);
  const words = Buffer.from(JSON.stringify(json)), pad = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, fill)]), text4 = pad(words, 32), body = pad(bin, 0), u32 = (...n) => Buffer.from(Uint32Array.from(n).buffer);
  return Buffer.concat([u32(0x46546c67, 2, 20 + text4.length + (body.length ? 8 + body.length : 0), text4.length, 0x4e4f534a), text4, ...(body.length ? [u32(body.length, 0x004e4942), body] : [])]);
}
/** What is wrong with such a reason, or null. It can't tell a true one from a false one: it is shown every time instead. */
export function wrongReason(text) {
  const words = new Set(text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []);
  return words.size < 6 ? 'say in a sentence what the thing is and why it needs no surface of its own' : text.length > 300 ? 'say it in 300 letters' : null;
}

/** { problems, hints, facts, unchecked } of a model that flatten() took apart. With a good reason in its file the problems
 *  become one hint, which shows the reason. */
export function finish(glb, flat) {
  const { json, bin } = glb, problems = [], hints = [], unchecked = [], known = new Map(), pictures = (use) => {
    const image = json.textures?.[use?.index]?.source;
    if (image === undefined) return null;
    if (!known.has(image)) { const v = json.bufferViews?.[json.images?.[image]?.bufferView]; known.set(image, v ? { seen: coarse(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)) } : null); }
    return known.get(image);
  };
  const areas = flat.triangles.map((t) => { const [a, b, c] = t.map((i) => flat.points[i]); return len(cross(sub(b, a), sub(c, a))) / 2; });
  const skins = flat.pieces.map((piece) => {
    const m = json.materials?.[piece.made.material] ?? {}, p = m.pbrMetallicRoughness ?? {}, name = readable(m.name ?? ''), color = pictures(p.baseColorTexture), rough = pictures(p.metallicRoughnessTexture), relief = pictures(m.normalTexture);
    const lit = !m.emissiveTexture && Math.max(0, ...(Array.isArray(m.emissiveFactor) ? m.emissiveFactor : [])) >= BRIGHT;
    return { ...piece, name, color, rough, relief, area: areas.slice(piece.first, piece.first + piece.many).reduce((n, x) => n + x, 0), free: lit || m.alphaMode === 'BLEND' || named(name, ...FREE), laid: LAID.test(name), strands: STRANDS.test(name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')), smooth: named(name, SLICK), uses: [p.baseColorTexture, p.metallicRoughnessTexture, m.normalTexture] };
  });
  const solid = skins.filter((s) => !s.free), all = solid.reduce((n, s) => n + s.area, 0); const whole = skins.reduce((n, s) => n + s.area, 0), share = (list) => list.reduce((n, s) => n + s.area, 0) / (all || 1);
  const notes = json.asset?.extras ?? {}, bad = (where, what, fix) => problems.push({ where, what, fix }), plain = reasonIn(json), poor = plain && wrongReason(plain);
  if (notes.draft === true) bad('unfinished', 'it is a draft: a third of its triangles, and pictures of 512', 'Make it whole before the game takes it: orc make NAME, without --draft.');
  if (poor) bad('its reason', `it says "${plain.slice(0, 60)}" of why it is plain, and that says too little`, `Please ${poor}.`);
  // What is glass or light all over has nothing to be finished.
  if (!all || all < whole * 0.05) return { problems, hints, unchecked, facts: plain ? { plain } : {} };
  const names = (list) => { const by = new Map(); for (const s of list) by.set(s.name || 'without a name', (by.get(s.name || 'without a name') ?? 0) + s.area); return [...by].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n]) => n).join(', '); };

  const pictured = solid.filter((s) => s.color || s.laid), bare = solid.filter((s) => !s.color && !s.laid);
  if ([...known.values()].some((k) => k && !k.seen)) unchecked.push('what some of its pictures show: they are of a kind that is only looked at by eye');
  const looks = pictured.filter((s) => s.color?.seen).flatMap((s) => places(glb, s, areas, all)), eased = Math.min(1, Math.max(0, Number(notes.eased) || 0)), alike = one(looks, 4) / all, same = eased < 0.95 ? Math.max(0, alike - eased) / (1 - eased) : 0, edges = knives(flat, skins, glb);
  // Engine surfaces bring their relief; an eye is smooth; and of what can't be read nobody says that it is missing.
  const smooth = looks.filter((x) => x.relief < 1.5 && !x.smooth).reduce((n, x) => n + x.area, 0) / all - eased, painted = share(pictured) - eased;
  const size = sub(flat.box.hi, flat.box.lo), sheet = Math.min(...size) < Math.max(...size) * SHEET;
  if (share(bare) > BARE) bad('surface', `${percent(share(bare))} of it has no picture on it, only a colour: ${names(bare)}`, 'Make it with orc make, which bakes colour, wear and relief into pictures: engine/docs/models.md. In another program: unwrap it and bake them.');
  else if (same > SAME) bad('surface', `its pictures show the same colour on ${percent(same)} of it, and nothing else`, 'Give the material a second colour, wear on its edges and dirt in its corners, each with a cause.');
  else if (eased < 0.5 && one(looks.filter((x) => !x.smooth), Infinity) / all > SAME) hints.push({ where: 'surface', what: 'its pictures show one colour nearly everywhere, and only their relief tells its places apart', fix: 'New paint may be so. Anything old has a second colour, wear and dirt.' });
  if (painted > 0.2 && smooth > painted * SMOOTH && !sheet && !pictured.some((s) => s.relief) && flat.triangles.length >= DENSE && edges.hollow > ROUGH) hints.push({ where: 'relief', what: 'it has no picture for its relief, and its triangles hold it themselves', fix: 'It costs a game many triangles. Bake them into a normal picture on a lighter model.' });
  else if (painted > 0.2 && smooth > painted * SMOOTH && !sheet) bad('relief', `on ${percent(smooth / painted)} of what has a picture light finds no relief: ${pictured.some((s) => s.relief) ? 'its picture for that is empty' : 'there is no picture for that'}`, 'Sculpt it, and bake the fine shape into a normal picture. orc make does both, with sculpt() on each part.');
  if (edges.share > KNIFE && edges.long > 1) bad('edges', `${percent(edges.share)} of its edges are as sharp as a knife`, 'Nothing real has such edges: they catch no light. Round them off, or sculpt() the part, which wears them.');
  if (typeof notes.sculpted === 'number' && notes.sculpted < 1 - RAW) bad('sculpting', `sculpt() never touched ${percent(1 - notes.sculpted)} of its solid parts`, 'Every solid part goes through sculpt(o, style, res). engine/docs/models.md, "What makes it real".');

  const facts = { bare: +share(bare).toFixed(2), oneColour: +same.toFixed(2), smooth: +smooth.toFixed(2), sharp: +edges.share.toFixed(2) };
  if (!plain) return { problems, hints, unchecked, facts };
  if (poor) return { problems, hints, unchecked, facts };
  // A draft is never meant so.
  const meant = problems.filter((p) => p.where !== 'unfinished');
  if (meant.length) hints.push({ where: 'plain', what: `it is meant to be plain, says its file: "${plain}". Without that: ${meant.map((p) => p.what).join('; ')}`, fix: 'If that isn\'t true, or not true any more, take the reason out and finish it.' });
  return { problems: problems.filter((p) => p.where === 'unfinished'), hints, unchecked, facts: { ...facts, plain } };
}

/** What the pictures say at places strewn evenly over a piece: { area, color, rough, relief }. */
function places(glb, s, areas, all) {
  const set = (use) => s.made.attributes[`TEXCOORD_${use?.texCoord ?? 0}`], uvs = new Map(), at = (use) => { const k = set(use); if (k === undefined) return null; if (!uvs.has(k)) uvs.set(k, numbers(glb, k, 'its places on a picture').out); return uvs.get(k); };
  const order = s.made.indices === undefined ? null : numbers(glb, s.made.indices, 'its triangles').out, kinds = [s.color, s.rough, s.relief].map((p, i) => p?.seen && at(s.uses[i]) ? { ...p.seen, uv: at(s.uses[i]) } : null), out = [];
  let owed = 0;
  for (let i = 0; i < s.many; i++) {
    owed += areas[s.first + i] / all * LOOKS;      // of many small triangles only some are looked at, each for all beside it
    const many = Math.floor(owed); owed -= many;
    for (let k = 0; k < many; k++) {
      let [a, b] = [(k * 0.7548777 + 0.37) % 1, (k * 0.5698403 + 0.21) % 1]; if (a + b > 1) [a, b] = [1 - a, 1 - b];
      const read = (p) => { if (!p) return null; const [u, v] = [0, 1].map((j) => { const f = (n) => p.uv[(order ? order[i * 3 + n] : i * 3 + n) * 2 + j]; return f(0) + (f(1) - f(0)) * a + (f(2) - f(0)) * b; }), o = cell(p, u, v); return [p.mean[o * 3], p.mean[o * 3 + 1], p.mean[o * 3 + 2], p.spread[o]]; };
      const [c, r, n] = kinds.map(read);
      out.push({ area: all / LOOKS, color: c, rough: r ? r[1] : 0, relief: n ? Math.max(n[3], Math.hypot(n[0] - 128, n[1] - 128)) : 0, smooth: s.strands || s.smooth || !!(s.relief && !s.relief.seen) });
    }
  }
  return out;
}
const cell = (p, u, v) => Math.min(p.rows - 1, Math.floor((v - Math.floor(v)) * p.rows)) * p.cols + Math.min(p.cols - 1, Math.floor((u - Math.floor(u)) * p.cols));
/** The area of the largest part that has one colour, one roughness and no more relief than that. */
function one(looks, flattest) {
  const plain = looks.filter((x) => x.relief <= flattest && !x.smooth && x.color).map((x) => ({ area: x.area, v: [...x.color.slice(0, 3), x.rough] })), by = new Map();
  for (const x of plain) { const k = x.v.map((v) => Math.floor(v / 12)).join(), g = by.get(k) ?? { area: 0, sum: [0, 0, 0, 0] }; g.area += x.area; x.v.forEach((v, i) => { g.sum[i] += v * x.area; }); by.set(k, g); }
  const most = [...by.values()].reduce((a, b) => (a && a.area >= b.area ? a : b), null);
  // Round its middle, and not in its box: noise lies on both sides of any line.
  return most ? plain.filter((x) => x.v.every((v, i) => Math.abs(v - most.sum[i] / most.area) < 12)).reduce((n, x) => n + x.area, 0) : 0;
}

/** `share`: how much of the length of its edges is as sharp as a knife, with no relief beside it that rounds it off. `hollow`: how much of what bends
 *  at all bends inwards: half of it on a rough stone, nearly nothing on a ball. */
function knives(flat, skins, glb) {
  const { points, normals, triangles, box } = flat, step = len(sub(box.hi, box.lo)) * 1e-5 || 1, weld = new Map(), same = points.map((p) => { const k = p.map((x) => Math.round(x / step)).join(); if (!weld.has(k)) weld.set(k, weld.size); return weld.get(k); });
  const edges = new Map(), uvs = new Map(); let sharp = 0, soft = 0, area = 0, bent = 0, hollows = 0;
  for (const s of skins) {
    area += s.area;
    if (s.free || s.strands) continue;
    for (let i = s.first; i < s.first + s.many; i++) {
      const t = triangles[i], n = cross(sub(points[t[1]], points[t[0]]), sub(points[t[2]], points[t[0]])), l = len(n);
      if (!l) continue;
      for (let k = 0; k < 3; k++) {
        const [a, b] = [t[k], t[(k + 1) % 3]], there = edges.get(`${same[b]} ${same[a]}`);
        if (!there) { edges.set(`${same[a]} ${same[b]}`, { a, b, s, n: n.map((x) => x / l), far: t[(k + 2) % 3] }); continue; }
        const long = len(sub(points[b], points[a])), turn = dot(there.n, n) / l;
        const inward = dot(there.n, sub(points[t[(k + 2) % 3]], points[a]));
        if (turn < 0.9995) { bent += long; if (inward > 0) hollows += long; }
        // hollow ones are where parts meet, and nearly flat ones are no edges
        if (turn > 0.9 || inward > -step) continue;
        const split = normals[a] && normals[there.b] && dot(normals[a], normals[there.b]) < 0.77 * len(normals[a]) * len(normals[there.b]);
        if (turn < 0.64 && split && !(rounded(s, a, b, t[(k + 2) % 3]) || rounded(there.s, there.a, there.b, there.far))) sharp += long; else soft += long;
      }
    }
  }
  return { share: sharp / (sharp + soft || 1), long: sharp / Math.sqrt(area || 1), hollow: hollows / (bent || 1) };

  function rounded(s, a, b, c) {
    const p = s.relief?.seen, k = s.made.attributes[`TEXCOORD_${s.uses[2]?.texCoord ?? 0}`];
    if (!p || k === undefined) return !!s.relief;      // a picture that can't be read may well hold it
    if (!uvs.has(k)) uvs.set(k, numbers(glb, k, 'its places on a picture').out);
    const uv = uvs.get(k), at = (i, j) => uv[(i - s.base) * 2 + j];
    return [0.3, 0.7].some((x) => { const [u, v] = [0, 1].map((j) => (at(a, j) * (1 - x) + at(b, j) * x) * 0.98 + at(c, j) * 0.02), o = cell(p, u, v); return Math.max(p.spread[o], Math.hypot(p.mean[o * 3] - 128, p.mean[o * 3 + 1] - 128)) > 4; });
  }
}
