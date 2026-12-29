// A model with joints: which joint moves which corner, and the skeleton and its clips in the file.
// A figure's file looks to +z, as files of figures do, so everything of it is turned round once: [x, y, z] to [-x, y, -z].

const stick = (p, a, b) => { const d = [0, 1, 2].map((k) => b[k] - a[k]), l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l)) : 0; return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t); };

/** How much each joint moves each corner of one part, joints.length numbers a corner that are 1 together.
 *  P, F: corners and triangles. held: the number of the joint that holds the whole part stiffly, or -1. */
export function weights(P, F, joints, held) {
  const n = P.length / 3, j = joints.length; let w = new Float32Array(n * j);
  if (held >= 0) { for (let i = 0; i < n; i++) w[i * j + held] = 1; return w; }
  for (let i = 0; i < n; i++) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], far = joints.map((b) => Math.max(stick(p, b.a, b.b) - b.r, -b.r * .5)), least = Math.min(...far); let sum = 0;
    joints.forEach((b, k) => { const x = Math.exp((least - far[k]) / (b.r * .22 + 1e-5)); w[i * j + k] = x < .01 ? 0 : x; sum += w[i * j + k]; }); for (let k = 0; k < j; k++) w[i * j + k] /= sum;
  }
  // neighbours pull at each other, so that a bend is spread over the skin and no single corner is torn out of it
  for (let round = 0; round < 6; round++) {
    const s = Float32Array.from(w), many = new Float32Array(n).fill(1);
    for (let t = 0; t < F.length; t++) { const a = F[t], b = F[t - t % 3 + (t + 1) % 3]; for (const [x, y] of [[a, b], [b, a]]) { many[x]++; for (let k = 0; k < j; k++) s[x * j + k] += w[y * j + k]; } }
    for (let i = 0; i < n; i++) for (let k = 0; k < j; k++) s[i * j + k] /= many[i]; w = s;
  }
  return w;
}

/** The four strongest of each corner, as a .glb wants them: bytes that are 255 together. */
export function worn(w, j) {
  const n = w.length / j, ids = new Uint8Array(n * 4), much = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const best = Array.from({ length: j }, (_, k) => k).sort((a, b) => w[i * j + b] - w[i * j + a]).slice(0, 4), sum = best.reduce((s, k) => s + w[i * j + k], 0) || 1; let left = 255;
    best.forEach((k, q) => { const b = Math.round(w[i * j + k] / sum * 255); if (b) ids[i * 4 + q] = k; much[i * 4 + q] = b; left -= b; }); much[i * 4] += left;
  }
  return { ids, much };
}

/** The kit's joints and clips in the axes of a figure's file: x to its left, y up, z ahead. */
export function figure({ joints = [], clips = {} }, lift) {
  const at = ([x, y, z]) => [x, z + lift, -y];
  return { joints: joints.map((b) => ({ name: b.name, up: joints.findIndex((q) => q.name === b.up), a: at(b.a), b: at(b.b), r: b.r })), clips };
}

/** Writes joints and clips into the document. `floats(array, type, more)` puts numbers into the file and gives their accessor. */
export function skeleton(doc, { joints, clips }, floats) {
  const first = doc.nodes.length;
  joints.forEach((b, i) => { const from = b.up < 0 ? [0, 0, 0] : joints[b.up].a, children = joints.flatMap((c, k) => (c.up === i ? [first + k] : [])); doc.nodes.push({ name: b.name, translation: b.a.map((v, k) => v - from[k]), ...(children.length && { children }) }); });
  doc.skins = [{ joints: joints.map((_, i) => first + i), inverseBindMatrices: floats(Float32Array.from(joints.flatMap(({ a: [x, y, z] }) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1])), 'MAT4') }];
  doc.scenes[0].nodes.push(...joints.flatMap((b, i) => (b.up < 0 ? [first + i] : [])));
  const names = Object.keys(clips); if (!names.length) return;
  const quat = (d) => { const [a, b, c] = d.map((v) => [Math.sin(v * Math.PI / 360), Math.cos(v * Math.PI / 360)]); return [a[0] * b[1] * c[1] + a[1] * b[0] * c[0], a[1] * b[0] * c[1] - a[0] * b[1] * c[0], a[1] * b[1] * c[0] + a[0] * b[0] * c[1], a[1] * b[1] * c[1] - a[0] * b[0] * c[0]]; };
  doc.animations = names.map((name) => {
    const { seconds, turns, moves } = clips[name], many = (Object.values(turns)[0] ?? Object.values(moves)[0]).length, samplers = [], channels = [];
    const input = floats(Float32Array.from({ length: many }, (_, k) => k / (many - 1) * seconds), 'SCALAR', { min: [0], max: [Math.fround(seconds)] });
    const put = (joint, path, output) => channels.push({ sampler: samplers.push({ input, output, interpolation: 'LINEAR' }) - 1, target: { node: first + joints.findIndex((b) => b.name === joint), path } });
    for (const [joint, rows] of Object.entries(turns)) put(joint, 'rotation', floats(Float32Array.from(rows.flatMap(quat)), 'VEC4'));
    for (const [joint, rows] of Object.entries(moves)) { const b = joints.find((q) => q.name === joint), from = b.up < 0 ? [0, 0, 0] : joints[b.up].a; put(joint, 'translation', floats(Float32Array.from(rows.flatMap(([x, y, z]) => [x, z, -y].map((v, k) => v + b.a[k] - from[k]))), 'VEC3')); }
    return { name, samplers, channels };
  });
}
