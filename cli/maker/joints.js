// A model with joints: which joint moves which corner, and the skeleton and its clips in the file.
// A figure's file looks to +z, as files of figures do, so everything of it is turned round once: [x, y, z] to [-x, y, -z].

/** The point of a stick from a to b that is nearest to p. */
const onto = (p, a, b) => { const d = [0, 1, 2].map((k) => b[k] - a[k]), l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l)) : 0; return [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t]; };

const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Which way every corner looks. */
function outward(P, F) {
  const N = new Float32Array(P.length), at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let t = 0; t < F.length; t += 3) { const a = at(F[t]), c = cross(minus(at(F[t + 1]), a), minus(at(F[t + 2]), a)); for (let q = 0; q < 3; q++) for (let k = 0; k < 3; k++) N[F[t + q] * 3 + k] += c[k]; }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}
/** Neighbours pull at each other, so that a bend is spread over the skin and no single corner is torn out of it. much(i): how far corner i gives way, 0 to 1. */
function spread(w, F, j, rounds, much = null) {
  const n = w.length / j;
  for (let round = 0; round < rounds; round++) {
    const s = Float32Array.from(w), many = new Float32Array(n).fill(1);
    for (let t = 0; t < F.length; t++) { const a = F[t], b = F[t - t % 3 + (t + 1) % 3]; for (const [x, y] of [[a, b], [b, a]]) { many[x]++; for (let k = 0; k < j; k++) s[x * j + k] += w[y * j + k]; } }
    for (let i = 0; i < n; i++) { const g = much ? much[i] : 1; for (let k = 0; k < j; k++) s[i * j + k] = w[i * j + k] * (1 - g) + s[i * j + k] / many[i] * g; } w = s;
  }
  return w;
}

/** The weights of a part whose maker gave them, for the corners at[...]: four joints each. */
export function told({ ids, w }, at, j) { const out = new Float32Array(at.length * j); at.forEach((v, i) => { for (let q = 0; q < 4; q++) out[i * j + ids[v * 4 + q]] += w[v * 4 + q]; }); return out; }

/** The weights of a body whose skin is known: what lies on it goes with the nearest of it. skin: { P, ids, w }, as many joints a corner as it likes. */
export function follow(P, F, skin, j) {
  const n = P.length / 3, w = new Float32Array(n * j), off = new Float32Array(n), S = skin.P, cell = skin.cell, each = skin.ids.length / (S.length / 3), low = [0, 1, 2].map((k) => { let v = Infinity; for (let i = k; i < S.length; i += 3) v = Math.min(v, S[i]); return v; });
  const key = (a, b, c) => (a * 4099 + b) * 4099 + c; if (!skin.boxes) { skin.boxes = new Map(); for (let i = 0; i < S.length; i += 3) { const k = key(...[0, 1, 2].map((q) => Math.floor((S[i + q] - low[q]) / cell))); if (!skin.boxes.has(k)) skin.boxes.set(k, []); skin.boxes.get(k).push(i / 3); } }
  for (let i = 0; i < n; i++) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], at = p.map((v, k) => Math.floor((v - low[k]) / cell)), best = [];
    for (let ring = 0; ring < 40; ring++) {
      if (best.length >= 6 && best[5][0] <= (ring - 1) * cell) break;
      for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) for (let c = -ring; c <= ring; c += Math.max(Math.abs(a), Math.abs(b)) === ring ? 1 : 2 * ring || 1) for (const q of skin.boxes.get(key(at[0] + a, at[1] + b, at[2] + c)) ?? []) {
        const d = Math.hypot(S[q * 3] - p[0], S[q * 3 + 1] - p[1], S[q * 3 + 2] - p[2]); if (best.length < 6 || d < best[5][0]) { best.push([d, q]); best.sort((x, y) => x[0] - y[0]); if (best.length > 6) best.pop(); }
      }
    }
    const d0 = best[0]?.[0] ?? 0; off[i] = d0; let sum = 0; for (const [d, q] of best) { const g = 1 / (d * d + d0 * d0 * .1 + 1e-9); for (let k = 0; k < each; k++) { const x = skin.w[q * each + k] * g; w[i * j + skin.ids[q * each + k]] += x; sum += x; } } for (let k = 0; k < j; k++) w[i * j + k] /= sum || 1;
  }
  // what stands off from the skin takes the mean of what is round it, or a skirt would be split between two legs
  const away = off.reduce((m, d) => m + d, 0) / (n || 1) > cell * .08 ? .9 : 0;      // cloth: under an arm its nearest skin jumps from the arm to the ribs
  const out = spread(w, F, j, away ? 14 : 10, off.map((d) => Math.max(away, Math.min(1, Math.max(0, d - cell * .5) / (cell * 3)))));
  return away ? together(P, F, out, j, cell) : out;
}

/** Cloth with fewer triangles: under an arm two neighbours may hang on the arm and on the ribs, and an edge between them is drawn out. Only there they are evened out once more. */
export function eased(P, F, w, j, cell) { return spread(w, F, j, 24, jumps(P, F, w, j, cell).map((v) => v * .9)); }

/** Where the joints change from one corner to the next at once, 0 to 1, and some way round it: under an arm, between two legs. Along a limb they change slowly, and there cloth has to go with it, or a cuff stays behind an arm that rolls. */
function jumps(P, F, w, j, cell) {
  let out = new Float32Array(P.length / 3); const each = (f) => { for (let i = 0; i < F.length; i += 3) for (let k = 0; k < 3; k++) f(F[i + k], F[i + (k + 1) % 3]); };
  each((a, b) => { let d = 0; for (let k = 0; k < j; k++) d += Math.abs(w[a * j + k] - w[b * j + k]) / 2; const sharp = Math.min(1, Math.max(0, d * cell / Math.max(cell * .3, Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2])) - .13) * 6); if (sharp > out[a]) out[a] = sharp; if (sharp > out[b]) out[b] = sharp; });
  const less = (a, b) => Math.exp(-Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) / (cell * 5));
  for (let t = 0; t < 16; t++) { const next = out.slice(); each((a, b) => { const l = less(a, b); next[a] = Math.max(next[a], out[b] * l); next[b] = Math.max(next[b], out[a] * l); }); out = next; }
  return out;
}

/** The two sides of one cloth go the same way, or its lining comes through where it bends. The other side of a corner lies close behind it and looks the other way; another leg of the trousers lies before it. */
function together(P, F, w, j, cell) {
  const n = P.length / 3, N = outward(P, F), size = cell * 1.6, box = new Map(), key = (a, b, c) => (a * 4099 + b) * 4099 + c, at = (i) => [0, 1, 2].map((k) => Math.floor(P[i * 3 + k] / size) + 2048), other = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) { const k = key(...at(i)); if (!box.has(k)) box.set(k, []); box.get(k).push(i); }
  for (let i = 0; i < n; i++) {
    const [x, y, z] = at(i); let least = size;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const q of box.get(key(x + a, y + b, z + c)) ?? []) {
      const v = [0, 1, 2].map((k) => P[q * 3 + k] - P[i * 3 + k]), d = Math.hypot(...v), dot = (u) => u[0] * N[i * 3] + u[1] * N[i * 3 + 1] + u[2] * N[i * 3 + 2];
      if (d > 0 && d < least && dot(v) < -.6 * d && dot([N[q * 3], N[q * 3 + 1], N[q * 3 + 2]]) < -.5) { least = d; other[i] = q; }
    }
  }
  const out = w.slice(); for (let i = 0; i < n; i++) if (other[i] >= 0) for (let k = 0; k < j; k++) out[i * j + k] = (w[i * j + k] + w[other[i] * j + k]) / 2;
  return out;
}

/** How much each joint moves each corner of one part, joints.length numbers a corner that are 1 together.
 *  P, F: corners and triangles. held: the number of the joint that holds the whole part stiffly, or -1. */
export function weights(P, F, joints, held, skin = null) {
  const n = P.length / 3, j = joints.length; const w = new Float32Array(n * j);
  if (held >= 0) { for (let i = 0; i < n; i++) w[i * j + held] = 1; return w; }
  if (skin) return follow(P, F, skin, j);
  const N = outward(P, F);
  for (let i = 0; i < n; i++) {
    // the inner side of one leg lies nearer to the other leg's bone than its own outer side does. But it looks towards that bone, and skin looks away from its own
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], far = joints.map((b) => { const [a, e] = b.c ?? [b.a, b.b], v = minus(p, onto(p, a, e)), l = Math.hypot(...v) || 1, away = (v[0] * N[i * 3] + v[1] * N[i * 3 + 1] + v[2] * N[i * 3 + 2]) / l; return Math.max(l - b.r, -b.r * .5) + Math.max(0, -.15 - away) * b.r * 1.5; }), least = Math.min(...far); let sum = 0;
    joints.forEach((b, k) => { const x = Math.exp((least - far[k]) / (b.r * .34 + 1e-5)); w[i * j + k] = x < .01 ? 0 : x; sum += w[i * j + k]; }); for (let k = 0; k < j; k++) w[i * j + k] /= sum;
  }
  // over about as much skin as the limbs are thick, however fine it is laid
  let long = 0; for (let t = 0; t < F.length; t += 3) long += Math.hypot(P[F[t] * 3] - P[F[t + 1] * 3], P[F[t] * 3 + 1] - P[F[t + 1] * 3 + 1], P[F[t] * 3 + 2] - P[F[t + 1] * 3 + 2]) / (F.length / 3); const thick = joints.reduce((s, b) => s + b.r, 0) / j;
  return spread(w, F, j, Math.max(6, Math.min(70, Math.round((thick * 1.3 / (long || 1)) ** 2))));
}

/** How many degrees two joints can turn against each other: what lies between them, added up. */
function against(joints) {
  const own = (b) => (/twist/.test(b.name) ? 15 : b.extras?.limits ? Math.max(5, ...b.extras.limits.flat().map(Math.abs)) : 60), chain = (i) => { const all = []; for (let u = i; u >= 0; u = joints[u].up) all.push(u); return all; };
  return joints.map((_, i) => joints.map((__, k) => { const a = chain(i), b = chain(k); return [...a.filter((u) => !b.includes(u)), ...b.filter((u) => !a.includes(u))].reduce((s, u) => s + own(joints[u]), 0); }));
}

/** Four joints for each corner, as a .glb wants them: bytes that are 255 together. */
export function worn(w, joints) {
  const j = joints.length, n = w.length / j, ids = new Uint8Array(n * 4), much = new Uint8Array(n * 4), turn = against(joints);
  for (let i = 0; i < n; i++) {
    // Where there are more, the one goes that is missed least, and the joint nearest to it carries on for it. Just leaving out the weakest
    // tears skin: under an arm several joints pull a little each, and the arm would be let go from one corner to the next
    const all = []; for (let k = 0; k < j; k++) if (w[i * j + k] > .004) all.push([k, w[i * j + k]]);
    while (all.length > 4) {
      let least = Infinity, out = 0, to = 1; for (let a = 0; a < all.length; a++) for (let b = 0; b < all.length; b++) if (a !== b) { const miss = all[a][1] * turn[all[a][0]][all[b][0]]; if (miss < least) { least = miss; out = a; to = b; } }
      all[to][1] += all[out][1]; all.splice(out, 1);
    }
    all.sort((a, b) => b[1] - a[1]); const sum = all.reduce((s, a) => s + a[1], 0) || 1; let left = 255;
    all.forEach(([k, x], q) => { const b = Math.round(x / sum * 255); if (b) ids[i * 4 + q] = k; much[i * 4 + q] = b; left -= b; }); much[i * 4] += left;
  }
  return { ids, much };
}

/** The kit's joints and clips in the axes of a figure's file: x to its left, y up, z ahead. */
export function figure({ joints = [], clips = {}, skin }, lift) {
  const at = ([x, y, z]) => [x, z + lift, -y];
  return { joints: joints.map((b) => ({ name: b.name, up: joints.findIndex((q) => q.name === b.up), a: at(b.a), b: at(b.b), ...(b.c && { c: b.c.map(at) }), r: b.r, ...(b.limits && { extras: { limits: b.limits, axes: b.axes, straight: b.straight } }) })), clips, skin: skin && { ...skin, P: Float32Array.from(skin.P, (_, i) => at(skin.P.subarray(i - i % 3, i - i % 3 + 3))[i % 3]), cell: .012 * Math.max(1, joints.find((b) => b.name === 'head')?.r / .1 || 1) } };
}

/** Writes joints and clips into the document. `floats(array, type, more)` puts numbers into the file and gives their accessor. */
export function skeleton(doc, { joints, clips }, floats) {
  const first = doc.nodes.length;
  joints.forEach((b, i) => { const from = b.up < 0 ? [0, 0, 0] : joints[b.up].a, children = joints.flatMap((c, k) => (c.up === i ? [first + k] : [])); doc.nodes.push({ name: b.name, translation: b.a.map((v, k) => v - from[k]), ...(children.length && { children }), ...(b.extras && { extras: b.extras }) }); });
  doc.skins = [{ joints: joints.map((_, i) => first + i), inverseBindMatrices: floats(Float32Array.from(joints.flatMap(({ a: [x, y, z] }) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1])), 'MAT4') }];
  doc.scenes[0].nodes.push(...joints.flatMap((b, i) => (b.up < 0 ? [first + i] : [])));
  const names = Object.keys(clips); if (!names.length) return;
  const quat = (d) => { if (d.length === 4) return d; const [a, b, c] = d.map((v) => [Math.sin(v * Math.PI / 360), Math.cos(v * Math.PI / 360)]); return [a[0] * b[1] * c[1] + a[1] * b[0] * c[0], a[1] * b[0] * c[1] - a[0] * b[1] * c[0], a[1] * b[1] * c[0] + a[0] * b[0] * c[1], a[1] * b[1] * c[1] - a[0] * b[0] * c[0]]; };
  doc.animations = names.map((name) => {
    const { seconds, turns, moves } = clips[name], many = (Object.values(turns)[0] ?? Object.values(moves)[0]).length, samplers = [], channels = [];
    const input = floats(Float32Array.from({ length: many }, (_, k) => k / (many - 1) * seconds), 'SCALAR', { min: [0], max: [Math.fround(seconds)] });
    const put = (joint, path, output) => channels.push({ sampler: samplers.push({ input, output, interpolation: 'LINEAR' }) - 1, target: { node: first + joints.findIndex((b) => b.name === joint), path } });
    for (const [joint, rows] of Object.entries(turns)) put(joint, 'rotation', floats(Float32Array.from(rows.flatMap(quat)), 'VEC4'));
    for (const [joint, rows] of Object.entries(moves)) { const b = joints.find((q) => q.name === joint), from = b.up < 0 ? [0, 0, 0] : joints[b.up].a; put(joint, 'translation', floats(Float32Array.from(rows.flatMap(([x, y, z]) => [x, z, -y].map((v, k) => v + b.a[k] - from[k]))), 'VEC3')); }
    return { name, samplers, channels };
  });
}

/** What the baking has to know of a part beside its shape, for orc make and orc bench alike. `near`: where it wants more of the picture, in the page's axes: x, y, z, how far, how much. */
export const partOf = (p) => ({ name: p.name, mat: p.mat, joint: p.joint, strand: p.strand, light: p.light, hang: p.hang, near: p.near?.map((v, i, a) => (i % 5 === 0 ? -v : i % 5 === 1 ? a[i + 1] : i % 5 === 2 ? a[i - 1] : v)), tris: p.idx.length / 3 });
