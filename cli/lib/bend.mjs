// orc bend: turns every joint of a figure as far as it goes and looks what becomes of its skin: where it tears, where a part comes off
// another, and what is stretched to a thread. All by counting, without the engine: the same few sums that the painter does.
import fs from 'node:fs';
import path from 'node:path';
import { numbers, placeOf, readGlb, times } from './glb.mjs';
import { colored } from './png.mjs';
import { findGame, short } from './project.mjs';
import { options, stopped } from './say.mjs';

export const help = `orc bend FILE.glb [--out SHEET.png] [--json]
  Turns every joint of a figure as far as it goes, one after the other, and measures its skin each time:
    torn      two corners at one place that go with different joints: a hole opens between them
    comes off a part that touched another one and leaves it, such as a head over a collar that stays behind
    stretched skin drawn out to a thread, because it hangs on a bone that isn't its own
  The sheet shows the worst twelve, what is stretched in red. How far a joint goes stands in the file, when human() or skeleton() of orc make
  wrote it (engine/docs/models.md). In any other figure every joint is turned 35 degrees each way.
  It says nothing about looks: a bend without a tear can still be the bend of a hose. Look at the sheet.`;

const RAD = Math.PI / 180, FREE = [[-35, 35], [-35, 35], [-35, 35]], WORDS = ['bends', 'turns', 'tips'];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** Turns are nine numbers, row by row. */
const about = (v) => { const w = Math.hypot(...v); if (w < 1e-9) return [1, 0, 0, 0, 1, 0, 0, 0, 1]; const [x, y, z] = v.map((q) => q / w), c = Math.cos(w * RAD), s = Math.sin(w * RAD), t = 1 - c; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; };
const mul = (a, b) => [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]));
const to = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
const ofQuat = ([x, y, z, w]) => [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
const scaled = (a, k) => a.map((v) => v * k), plus = (a, b) => a.map((v, i) => v + b[i]);

/** A figure at rest: { P, F, ids, much, part: the number of the part of each corner, parts: names, joints: [{ name, up, at, limits, axes, straight }] }, and by name what it can't bend: `loose` has a skeleton and no
 * weights, `stiff` has no skeleton, or isn't made of triangles. */
export function figureOf(glb) {
  const { json } = glb, nodes = json.nodes ?? [], up = new Map(); nodes.forEach((n, i) => (n.children ?? []).forEach((c) => up.set(c, i)));
  for (const i of up.keys()) { let u = i; for (let steps = 0; u !== undefined; u = up.get(u)) if (++steps > nodes.length) throw stopped(`its parts hang on each other in a circle, at ${nodes[i]?.name ?? `node ${i}`}`, 'Export it again: every joint has one joint above it, and the topmost has none.'); }
  const place = (i) => { let m = placeOf(nodes[i]); for (let u = up.get(i); u !== undefined; u = up.get(u)) m = times(placeOf(nodes[u]), m); return m; };
  const at = nodes.findIndex((n) => n.skin !== undefined && n.mesh !== undefined); if (at < 0) throw stopped('it has no bones', 'orc bend is for figures. For a stiff thing: orc model FILE.glb');
  const skins = [...new Set(nodes.filter((n) => n.skin !== undefined && n.mesh !== undefined).map((n) => n.skin))], all = skins.flatMap((s) => json.skins?.[s]?.joints ?? []); if (skins.some((s) => !json.skins?.[s]?.joints?.length) || all.some((n) => !nodes[n])) throw stopped('it names bones that aren\'t in it', 'Export it again, together with its skeleton.');
  // some programs write a skin for every mesh, all of them on the same bones: here each bone is one joint
  const own = new Map([...new Set(all)].map((n, i) => [n, i]));
  const joints = [...own.keys()].map((n) => { let u = up.get(n); while (u !== undefined && !own.has(u)) u = up.get(u); const m = place(n), x = nodes[n].extras ?? {}, ok = (v, long) => Array.isArray(v) && v.length === long; return { name: nodes[n].name ?? `joint ${n}`, up: u === undefined ? -1 : own.get(u), m, at: [m[12], m[13], m[14]], ...(ok(x.limits, 3) && ok(x.axes, 3) && ok(x.straight, 4) && { limits: x.limits, axes: x.axes, straight: ofQuat(x.straight) }) }; });
  const binds = new Map(skins.map((s) => { const skin = json.skins[s], inverse = skin.inverseBindMatrices === undefined ? null : numbers(glb, skin.inverseBindMatrices, 'its bones').out; return [s, skin.joints.map((n, i) => { const { m } = joints[own.get(n)]; return inverse ? times(m, Array.from(inverse.subarray(i * 16, i * 16 + 16))) : m; })]; }));
  const P = [], F = [], ids = [], much = [], part = [], parts = [], loose = [], stiff = [];
  for (const n of nodes) if (n.mesh !== undefined) for (const p of json.meshes[n.mesh].primitives) {
    const called = json.materials?.[p.material]?.name ?? n.name ?? 'a part without a name'; if (n.skin === undefined || (p.mode ?? 4) !== 4) { stiff.push(called); continue; } if (p.attributes.JOINTS_0 === undefined || p.attributes.WEIGHTS_0 === undefined) { loose.push(called); continue; }
    const bind = binds.get(n.skin), bone = json.skins[n.skin].joints, pos = numbers(glb, p.attributes.POSITION, 'its places').out, j = numbers(glb, p.attributes.JOINTS_0, 'its joints').out, w = numbers(glb, p.attributes.WEIGHTS_0, 'its weights').out, idx = p.indices === undefined ? Array.from({ length: pos.length / 3 }, (_, i) => i) : numbers(glb, p.indices, 'its triangles').out;
    if (!w.some((g) => g)) { loose.push(called); continue; }
    if (w.length < pos.length / 3 * 4 || j.length !== w.length || j.some((b, i) => w[i] && b >= bone.length)) throw stopped(`corners of ${json.materials?.[p.material]?.name ?? 'a part'} go with joints that it doesn't have`, 'Export it again, together with its skeleton and its weights.');
    // several materials may share one list of corners: each takes only its own
    const from = new Map(), k = parts.push(json.materials?.[p.material]?.name ?? `part ${parts.length + 1}`) - 1;
    for (const v of idx) {
      let i = from.get(v); if (i === undefined) { i = P.length / 3; from.set(v, i); part.push(k); let x = 0, y = 0, z = 0, sum = 0; for (let q = 0; q < 4; q++) sum += w[v * 4 + q]; for (let q = 0; q < 4; q++) { const g = w[v * 4 + q] / (sum || 1), m = bind[j[v * 4 + q]]; if (!g) { ids.push(0); much.push(0); continue; } ids.push(own.get(bone[j[v * 4 + q]])); much.push(g); const a = pos[v * 3], b = pos[v * 3 + 1], c = pos[v * 3 + 2]; x += g * (m[0] * a + m[4] * b + m[8] * c + m[12]); y += g * (m[1] * a + m[5] * b + m[9] * c + m[13]); z += g * (m[2] * a + m[6] * b + m[10] * c + m[14]); } P.push(x, y, z); }
      F.push(i);
    }
  }
  return { P: Float64Array.from(P), F: Uint32Array.from(F), ids, much, part, parts, joints, loose: [...new Set(loose)], stiff: [...new Set(stiff)] };
}

/** Where every corner is when the one joint is turned: bending, turning, tipping in degrees. */
export function turned(fig, j, v) {
  const { joints, P, ids, much } = fig, name = (i) => joints[i].name, at = (n) => joints.findIndex((b) => b.name === n), R = joints.map(() => null), own = joints[j], side = /\.[LR]$/.exec(own.name)?.[0] ?? '', base = own.name.replace(/\.[LR]$/, '');
  const free = !own.axes, [b, t, s] = own.axes ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]], full = (V, more) => mul(mul(about(plus(scaled(b, V[0]), scaled(s, V[2]))), own.straight ?? about([0, 0, 0])), about(scaled(t, more)));
  // a forearm turns between elbow and hand, and the skin of a shoulder or hip only half goes with a turn of the limb: joints whose name says twist do that
  const far = { shoulder: 'elbow', hip: 'knee', elbow: 'hand' }[base], bone = far && at(far + side) >= 0 ? unit(minus(joints[at(far + side)].at, own.at)) : null, forearm = base === 'elbow' && !free && at(`hand${side}`) >= 0, V = [...v];
  if (base === 'shoulder' && !free && at(`collar${side}`) >= 0) { const c = at(`collar${side}`), swing = Math.hypot(V[0], V[2]), lift = .3 * Math.max(0, swing - 35); if (lift && joints[c].axes) { const a = joints[c].axes; R[c] = about(plus(scaled(a[0], lift * (V[2] >= 0 ? 1 : .5)), scaled(a[1], V[0] > V[2] ? lift * .3 : 0))); V[0] *= 1 - lift / swing; V[2] *= 1 - lift / swing; } }
  R[j] = full(V, forearm ? 0 : V[1]);
  const twist = (m, axis) => { const w = Math.sqrt(Math.max(0, 1 + m[0] + m[4] + m[8])) / 2, q = [m[7] - m[5], m[2] - m[6], m[3] - m[1]].map((x) => x / (4 * (w || 1e-9))); return ((2 * Math.atan2(dot(q, axis), w) / RAD + 180) % 360 + 360) % 360 - 180; };
  if (forearm) R[at(`hand${side}`)] = about(scaled(t, V[1]));
  if (bone) for (const [n, k] of forearm ? [['elbow.twist', .45], ['elbow.twist1', .85]] : [[`${base}.twist`, -.85], [`${base}.twist1`, -.45]]) { const i = at(n + side); if (i >= 0) R[i] = about(scaled(bone, k * twist(forearm ? R[at(`hand${side}`)] : R[j], bone))); }
  const M = [], place = (i) => { if (M[i]) return M[i]; const u = joints[i].up < 0 ? { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], p: [0, 0, 0] } : place(joints[i].up), a = joints[i].at, here = plus(to(u.r, a), u.p), r = R[i] ? mul(u.r, R[i]) : u.r; return (M[i] = { r, p: minus(here, to(r, a)) }); };
  joints.forEach((_, i) => place(i)); const out = new Float64Array(P.length);
  for (let i = 0; i < P.length / 3; i++) for (let q = 0; q < 4; q++) { const g = much[i * 4 + q]; if (!g) continue; const { r, p } = M[ids[i * 4 + q]], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; for (let k = 0; k < 3; k++) out[i * 3 + k] += g * (r[k * 3] * x + r[k * 3 + 1] * y + r[k * 3 + 2] * z + p[k]); }
  return out;
}

/** What belongs together at rest: corners at one place, and the nearest corner of another part where two touch. */
function bonds(fig, tall) {
  const { P, F } = fig, n = P.length / 3, same = new Int32Array(n), seen = new Map(), fine = tall * 1e-5;
  for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] / fine)},${Math.round(P[i * 3 + 1] / fine)},${Math.round(P[i * 3 + 2] / fine)}`, o = seen.get(k); same[i] = o ?? i; if (o === undefined) seen.set(k, i); }
  const root = Int32Array.from({ length: n }, (_, i) => i), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  for (let i = 0; i < n; i++) root[find(i)] = find(same[i]); for (let i = 0; i < F.length; i += 3) { root[find(F[i])] = find(F[i + 1]); root[find(F[i + 1])] = find(F[i + 2]); }
  const piece = Int32Array.from({ length: n }, (_, i) => find(i)), many = new Map(); for (const p of piece) many.set(p, (many.get(p) ?? 0) + 1);
  // hair and eyes lie loose in their places; what has less than a few dozen corners is a button and not a limb
  const counts = (i) => many.get(piece[i]) > 60 && !/^(hair|leaf|eyeball)/i.test(fig.parts[fig.part[i]]), cell = tall * .012, boxes = new Map(), box = (i, a = 0, b = 0, c = 0) => (Math.floor(P[i * 3] / cell) + a) * 73856093 ^ (Math.floor(P[i * 3 + 1] / cell) + b) * 19349663 ^ (Math.floor(P[i * 3 + 2] / cell) + c) * 83492791;
  for (let i = 0; i < n; i++) if (same[i] === i && counts(i)) { const k = box(i); if (!boxes.has(k)) boxes.set(k, []); boxes.get(k).push(i); }
  const near = []; for (let i = 0; i < n; i++) if (same[i] === i && counts(i)) { let best = cell, to_ = -1; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const o of boxes.get(box(i, a, b, c)) ?? []) if (piece[o] !== piece[i]) { const d = Math.hypot(P[i * 3] - P[o * 3], P[i * 3 + 1] - P[o * 3 + 1], P[i * 3 + 2] - P[o * 3 + 2]); if (d < best) { best = d; to_ = o; } } if (to_ >= 0) near.push([i, to_]); }
  return { same, near };
}

const lengthOf = (P, a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
/** All poses, each with what it does to the skin: [{ joint, word, degrees, hole, off, stretched, times }], lengths in metres. */
export function bends(fig, tall) {
  const { P, F, joints } = fig, { same, near } = bonds(fig, tall), n = P.length / 3, used = new Set(fig.ids.filter((_, i) => fig.much[i] > .02)), all = [], edges = []; for (let i = 0; i < F.length; i++) { const a = F[i], b = F[i - i % 3 + (i + 1) % 3]; if (a < b || same[a] !== a || same[b] !== b) edges.push(a, b); }
  const rest = Float64Array.from({ length: edges.length / 2 }, (_, i) => lengthOf(P, edges[i * 2], edges[i * 2 + 1]));
  joints.forEach((b, j) => {
    if (/twist/.test(b.name) || b.up < 0 || !joints.some((c, i) => { for (let u = i; u >= 0; u = joints[u].up) if (u === j) return used.has(i); return false; })) return;
    (b.limits ?? FREE).forEach((far, k) => far.forEach((d) => {
      if (Math.abs(d) < 3) return; const v = [0, 0, 0]; v[k] = d; const Q = turned(fig, j, v), hot = new Float32Array(n); let hole = 0, off = 0, longest = 0, most = 1, where = null, holeAt = null, offAt = null;
      for (let i = 0; i < n; i++) if (same[i] !== i) { const d_ = lengthOf(Q, i, same[i]); if (d_ > hole) { hole = d_; holeAt = i; } if (d_ > tall * 5e-4) hot[i] = hot[same[i]] = 1; }
      for (const [a, o] of near) { const d_ = lengthOf(Q, a, o) - lengthOf(P, a, o); if (d_ > off) { off = d_; offAt = [a, o]; } if (d_ > tall * .02) hot[a] = 1; }
      for (let i = 0; i < rest.length; i++) { const a = edges[i * 2], o = edges[i * 2 + 1], l = lengthOf(Q, a, o), more = l - rest[i], x = l / Math.max(rest[i], tall * .003); if (x > 1.6) { const h = Math.min(1, (x - 1.6) / 2.4) * Math.min(1, more / (tall * .012)); hot[a] = Math.max(hot[a], h); hot[o] = Math.max(hot[o], h); } if (x > 3 && more > longest) { longest = more; most = x; where = a; } }
      all.push({ joint: b.name, j, word: WORDS[k], degrees: d, hole, off, stretched: longest, times: most, Q, hot, at: where ?? holeAt ?? offAt?.[0] ?? null, holeAt, offAt });
    }));
  });
  return all;
}

/** One pose from the side where it is seen best, grey, and red where it is stretched. */
function picture(fig, { Q, hot, j }, size, middle, high) {
  const rgb = new Uint8Array(size * size * 3).fill(38), deep = new Float32Array(size * size).fill(-Infinity), { F } = fig, k = size / high, yaw = (/\.R$/.test(fig.joints[j].name) ? -40 : 40) * RAD, x_ = [Math.cos(yaw), 0, -Math.sin(yaw)], z_ = [Math.sin(yaw), 0, Math.cos(yaw)];
  const see = (i) => { const p = [Q[i * 3] - middle[0], Q[i * 3 + 1] - middle[1], Q[i * 3 + 2] - middle[2]]; return [dot(p, x_) * k + size / 2, size / 2 - p[1] * k, dot(p, z_)]; };
  for (let t = 0; t < F.length; t += 3) {
    const a = see(F[t]), b = see(F[t + 1]), c = see(F[t + 2]), area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(area) < 1e-9) continue;
    const u = minus([b[0], -b[1], b[2] * k], [a[0], -a[1], a[2] * k]), v = minus([c[0], -c[1], c[2] * k], [a[0], -a[1], a[2] * k]), n = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]), light = 45 + 165 * Math.max(0, n[0] * -.4 + n[1] * .55 + Math.abs(n[2]) * .7);
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(size - 1, Math.max(a[1], b[1], c[1])); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(size - 1, Math.max(a[0], b[0], c[0])); x++) {
      const p = ((b[0] - x - .5) * (c[1] - y - .5) - (c[0] - x - .5) * (b[1] - y - .5)) / area, q = ((c[0] - x - .5) * (a[1] - y - .5) - (a[0] - x - .5) * (c[1] - y - .5)) / area, r = 1 - p - q; if (p < -1e-6 || q < -1e-6 || r < -1e-6) continue;
      const z = p * a[2] + q * b[2] + r * c[2], i = y * size + x; if (z <= deep[i]) continue; deep[i] = z; const h = p * hot[F[t]] + q * hot[F[t + 1]] + r * hot[F[t + 2]]; rgb[i * 3] = light * (1 - h) + 230 * h; rgb[i * 3 + 1] = light * .95 * (1 - h) + 30 * h; rgb[i * 3 + 2] = light * .9 * (1 - h) + 25 * h;
    }
  }
  return rgb;
}

/** What orc bend found in a file: { facts, problems, hints, worst }. */
export function look(glb) {
  const fig = figureOf(glb); let low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < fig.P.length; i++) { low[i % 3] = Math.min(low[i % 3], fig.P[i]); high[i % 3] = Math.max(high[i % 3], fig.P[i]); }
  const tall = Math.max(...high.map((v, k) => v - low[k])), all = bends(fig, tall), cm = (v) => `${(v * 100).toFixed(1)} cm`, problems = [], hints = [], nameAt = (i) => fig.parts[fig.part[i]], bone = (i) => { let q = 0; for (let k = 1; k < 4; k++) if (fig.much[i * 4 + k] > fig.much[i * 4 + q]) q = k; return fig.joints[fig.ids[i * 4 + q]].name; };
  if (!all.length) throw stopped('no corner of it goes with a joint that can be turned, so nothing was looked at', 'Give its skin weights, and more than one joint, and export it again.');
  for (const n of fig.loose) problems.push({ where: n, what: `${n} goes with no joint: the figure bends and it stays behind, so it was not looked at`, fix: 'Give it skin weights as the rest has them, and export it again.' });
  const worst = (key, least) => { const by = new Map(); for (const b of all) if (b[key] > least) { const o = by.get(b.joint); if (!o || b[key] > o[key]) by.set(b.joint, b); } return [...by.values()].sort((a, b) => b[key] - a[key]); }, pose = (b) => `${b.joint} ${b.word} ${b.degrees} degrees`;
  for (const b of worst('hole', tall * 1.5e-3).slice(0, 4)) problems.push({ where: b.joint, what: `torn: ${pose(b)}, and a hole of ${cm(b.hole)} opens in ${nameAt(b.holeAt)}`, fix: 'Corners at one place have to go with the same joints. Export it with its weights smoothed, and joined where it is one skin.' });
  for (const b of worst('off', tall * .035).slice(0, 4)) problems.push({ where: b.joint, what: `comes off: ${pose(b)}, and ${nameAt(b.offAt[0])} at ${bone(b.offAt[0])} leaves ${nameAt(b.offAt[1])} at ${bone(b.offAt[1])} by ${cm(b.off)}`, fix: 'What lies on something has to go with the same joints. In orc make, don\'t hold() a part that bends, and let it reach further under the other one.' });
  for (const b of worst('stretched', tall * .045).slice(0, 4)) problems.push({ where: b.joint, what: `stretched: ${pose(b)}, and ${nameAt(b.at)} near ${bone(b.at)} is drawn out ${b.times.toFixed(1)} times, by ${cm(b.stretched)}`, fix: 'That skin hangs on a bone that isn\'t its own. Build the limbs further apart, or set the joint and its thickness r nearer to its own limb.' });
  const score = (b) => b.hole * 30 + b.off * 1.5 + b.stretched * 2 + b.hot.reduce((s, v) => s + v, 0) / b.hot.length, order = [...all].sort((a, b) => score(b) - score(a)), shown = []; for (const b of order) if (shown.length < 12 && !shown.some((o) => o.word === b.word && o.joint.replace(/\.[LR]$/, '') === b.joint.replace(/\.[LR]$/, '') && Math.sign(o.degrees) === Math.sign(b.degrees))) shown.push(b);
  const most = (key) => all.reduce((m, b) => Math.max(m, b[key]), 0);
  return { fig, tall, shown, problems, hints, middle: low.map((v, k) => (v + high[k]) / 2), facts: { joints: fig.joints.length, poses: all.length, limits: fig.joints.some((b) => b.limits), hole: +most('hole').toFixed(4), off: +most('off').toFixed(4), stretched: +most('stretched').toFixed(4) }, said: shown.map((b) => pose(b)) };
}

export async function bend(argv) {
  const { named, plain } = options(argv, { out: true }); if (plain.length !== 1) throw stopped('it needs one file', 'For example: orc bend assets/warden.glb');
  let game = null; try { game = findGame(); } catch { /* it may lie anywhere */ }
  const is = (f) => fs.existsSync(f) && fs.statSync(f).isFile(), name = plain[0].endsWith('.glb') ? plain[0] : `${plain[0]}.glb`, file = [path.resolve(name), ...(game ? [path.join(game, 'assets', name)] : [])].find(is); if (!file) throw stopped(`there is no file ${name}`, 'Figures are .glb files, in a game below assets/.');
  const { fig, tall, shown, problems, hints, middle, facts, said } = look(readGlb(fs.readFileSync(file))), size = 320, columns = 4, rows = Math.ceil(shown.length / columns), wide = size * columns, sheet = new Uint8Array(wide * size * rows * 3).fill(38);
  shown.forEach((b, i) => { const p = picture(fig, b, size - 4, [middle[0], middle[1], middle[2]], tall * 1.16), x = (i % columns) * size + 2, y = Math.floor(i / columns) * size + 2; for (let r = 0; r < size - 4; r++) sheet.set(p.subarray(r * (size - 4) * 3, (r + 1) * (size - 4) * 3), ((y + r) * wide + x) * 3); });
  const out = named.out ? path.resolve(named.out) : path.join(game ?? path.dirname(file), game ? '.orc/see' : '', `bend-${path.basename(file, '.glb')}.png`), seen = game && !named.out ? short(game, out) : named.out ?? out; if (shown.length) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, colored(wide, size * rows, sheet)); }
  const cm = (v) => `${(v * 100).toFixed(1)} cm`;
  return { verdict: problems.length ? 'fail' : 'pass', file: plain[0], ...facts, ...(shown.length && { sheet: seen, shown: said }), problems, hints, unchecked: ['whether a bend looks like a real one: look at the sheet', ...(fig.stiff.length ? [`${fig.stiff.join(', ')}: no part of the skin, so nothing there bends`] : []), ...(facts.limits ? [] : ['how far its joints really go: the file doesn\'t say it, so each was turned 35 degrees each way'])],
    lines: [`${facts.joints} joints in ${facts.poses} poses: widest hole ${cm(facts.hole)}, furthest that a part leaves another ${cm(facts.off)}, longest thread ${cm(facts.stretched)}`, ...(shown.length ? [`sheet: ${seen}, row by row: ${said.join('; ')}`] : [])] };
}
