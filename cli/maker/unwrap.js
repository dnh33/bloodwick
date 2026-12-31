// Makes the mesh for the game: fewer triangles, its own flat charts and a tight atlas. Every chart is a straight look at
// a patch of the surface from its front, so the fine model can be photographed into it exactly (see bake.js).
import { MeshoptSimplifier } from '../lib/meshopt_simplifier.js';

const sub = (a, i, j, o) => { o[0] = a[i * 3] - a[j * 3]; o[1] = a[i * 3 + 1] - a[j * 3 + 1]; o[2] = a[i * 3 + 2] - a[j * 3 + 2]; return o; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Corners at the same place become one: { at: first corner of each, to: new number of every old corner }. */
function weld(P) {
  const seen = new Map(), to = new Uint32Array(P.length / 3), at = [], b = new Uint32Array(P.buffer, P.byteOffset, P.length);
  for (let i = 0; i < to.length; i++) { const k = `${b[i * 3]},${b[i * 3 + 1]},${b[i * 3 + 2]}`; let n = seen.get(k); if (n === undefined) { n = at.length; seen.set(k, n); at.push(i); } to[i] = n; }
  return { at, to };
}

/** parts: [{ pos, idx }] in engine axes. Gives for each { at: corner numbers in the fine part, idx } with about `budget` triangles in all. */
export async function lighten(parts, budget) {
  await MeshoptSimplifier.ready;
  const fine = parts.map(({ pos, idx, light, hangs }) => { const w = weld(pos), P = new Float32Array(w.at.length * 3), F = new Uint32Array(idx.length); w.at.forEach((v, i) => { P.set(pos.subarray(v * 3, v * 3 + 3), i * 3); }); let n = 0; for (let i = 0; i < idx.length; i += 3) { const a = w.to[idx[i]], b = w.to[idx[i + 1]], c = w.to[idx[i + 2]]; if (a !== b && b !== c && a !== c) { F[n++] = a; F[n++] = b; F[n++] = c; } }
    const f = F.slice(0, n); let area = 0; const x = [], y = []; for (let i = 0; i < n; i += 3) area += Math.hypot(...cross(sub(P, f[i + 1], f[i], x), sub(P, f[i + 2], f[i], y))) / 2; return { P, F: f, at: w.at, area, w: hangs?.(P, f, w.at), laid: light && Uint32Array.from(light, (v) => w.to[v]) }; });
  const need = fine.map((f) => f.area ** .6 * (f.laid ? 3 : 1)), all = need.reduce((a, b) => a + b, 0), most = fine.map((f) => (f.laid ?? f.F).length / 3); let left = budget, sum = all; const share = new Array(fine.length).fill(0);
  // what a simple part doesn't need goes to the others
  for (const i of fine.map((_, i) => i).sort((a, b) => most[a] / need[a] - most[b] / need[b])) { share[i] = Math.min(most[i], Math.max(24, left * need[i] / sum)); left = Math.max(0, left - share[i]); sum -= need[i]; }
  return fine.map((f, i) => {
    if (f.laid) return { P: f.P, F: share[i] < most[i] * .97 ? thinned(f, parts[i].near, Math.floor(share[i])) : f.laid, at: f.at, w: f.w };
    if (f.w && share[i] < most[i]) return { P: f.P, F: bending(f, Math.floor(share[i])), at: f.at, w: f.w };
    let F = f.F; if (share[i] < most[i]) { F = MeshoptSimplifier.simplify(f.F, f.P, 3, Math.floor(share[i]) * 3, .12)[0]; if (F.length > share[i] * 3 * 1.6) { const g = MeshoptSimplifier.simplifySloppy?.(f.F, f.P, 3, null, Math.floor(share[i]) * 3, .2)?.[0]; if (g?.length > 60) F = g; } }
    return { P: f.P, F, at: f.at, w: f.w };
  });
}

/** Skin over joints with fewer triangles: which joints pull at a corner counts like a place, or a smooth trunk would become a few long threads that can't bend. */
function bending({ P, F, w }, many) {
  const n = P.length / 3, j = w.length / n, own = Array.from({ length: j * 6 }, (_, k) => Math.sin(k * 12.9898 + 4.1) * 43758.5453 % 1), much = new Float32Array(n * 6); for (let i = 0; i < n; i++) for (let k = 0; k < j; k++) { const x = w[i * j + k]; if (x) for (let q = 0; q < 6; q++) much[i * 6 + q] += x * own[k * 6 + q]; }
  return MeshoptSimplifier.simplifyWithAttributes(F, P, 3, much, 6, Array(6).fill(.25), null, many * 3, .2)[0];
}

/** A well laid mesh with fewer triangles, but not where it is looked at from close by: there each of them is a lid or a lip. */
function thinned({ laid, P }, near, many) {
  const n = P.length / 3, kept = new Uint8Array(n); for (let i = 0; i < n; i++) for (let k = 0; k < (near?.length ?? 0); k += 5) if (near[k + 4] > 2 && Math.hypot(P[i * 3] - near[k], P[i * 3 + 1] - near[k + 1], P[i * 3 + 2] - near[k + 2]) < near[k + 3] * .8) kept[i] = 1;
  return MeshoptSimplifier.simplifyWithAttributes(laid, P, 3, new Float32Array(n), 1, [0], kept, many * 3, .12)[0];
}

/** Whether two flat triangles lie over each other by more than a hair. Two that only share an edge or a corner don't. */
function covers(a, b) {
  for (const [p, q] of [[a, b], [b, a]]) for (let k = 0; k < 3; k++) {
    const e = p[k], g = p[(k + 1) % 3], n = [g[1] - e[1], e[0] - g[0]], l = Math.hypot(...n); if (l < 1e-12) return false;
    const on = (t) => t.map((c) => (c[0] * n[0] + c[1] * n[1]) / l), [s, t] = [on(p), on(q)], [s0, s1, t0, t1] = [Math.min(...s), Math.max(...s), Math.min(...t), Math.max(...t)];
    if (Math.min(s1, t1) - Math.max(s0, t0) < .03 * Math.min(s1 - s0, t1 - t0) + 1e-9) return false;
  }
  return true;
}

/** Cuts a light mesh into charts: [{ faces, x, y, n, low: [u, v], wide, high }], in metres. */
function charts(P, F) {
  const count = F.length / 3, N = new Float32Array(count * 3), A = new Float32Array(count), a = [], b = [];
  for (let i = 0; i < count; i++) { const c = cross(sub(P, F[i * 3 + 1], F[i * 3], a), sub(P, F[i * 3 + 2], F[i * 3], b)), l = Math.hypot(...c); A[i] = l / 2; if (l) N.set([c[0] / l, c[1] / l, c[2] / l], i * 3); }
  const edges = new Map(), next = new Int32Array(count * 3).fill(-1), V = P.length / 3;
  for (let i = 0; i < count * 3; i++) { const u = F[i], v = F[i - i % 3 + (i + 1) % 3], k = Math.min(u, v) * V + Math.max(u, v), o = edges.get(k); if (o === undefined) edges.set(k, i); else { next[i] = o / 3 | 0; next[o] = i / 3 | 0; } }
  const long = (f) => Math.max(...[0, 1, 2].map((k) => Math.hypot(...sub(P, F[f * 3 + k], F[f * 3 + (k + 1) % 3], []))));
  const own = new Int32Array(count).fill(-1), order = Array.from({ length: count }, (_, i) => i).sort((i, j) => A[j] - A[i]), out = [];
  const grow = (seed, n, id, take) => {
    const y0 = Math.abs(n[1]) < .9 ? [0, 1, 0] : [0, 0, 1], x = unit(cross(y0, n)), y = cross(n, x), size = Math.max(Math.sqrt(A[seed] || 1e-12) * 1.5, long(seed) / 2, 1e-7), layer = new Map(), got = [], open = [seed], was = new Set(open);
    while (open.length) {
      const f = open.pop(); if (own[f] >= 0) continue; const m = [N[f * 3], N[f * 3 + 1], N[f * 3 + 2]]; if (f !== seed && dot(m, n) < .64) continue;
      // a coil lies over itself, and so do the inside and the outside of a nostril: two places would share one spot of the picture. The upper gets a chart of its own
      const q = []; for (let k = 0; k < 3; k++) { const p = [P[F[f * 3 + k] * 3], P[F[f * 3 + k] * 3 + 1], P[F[f * 3 + k] * 3 + 2]]; q.push([dot(p, x), dot(p, y)]); }
      const cells = []; let over = false; const [u0, u1, v0, v1] = [0, 1].flatMap((k) => [Math.min(q[0][k], q[1][k], q[2][k]), Math.max(q[0][k], q[1][k], q[2][k])].map((v) => Math.floor(v / size)));
      for (let u = u0; u <= u1 && !over; u++) for (let v = v0; v <= v1 && !over; v++) { const c = u * 8388608 + v; cells.push(c); for (const o of layer.get(c) ?? []) if (covers(q, o)) { over = true; break; } }
      if (over) continue; for (const c of cells) { const l = layer.get(c); if (l) l.push(q); else layer.set(c, [q]); }
      got.push(f); if (take) own[f] = id; for (let k = 0; k < 3; k++) { const g = next[f * 3 + k]; if (g >= 0 && own[g] < 0 && !was.has(g)) { was.add(g); open.unshift(g); } }
    }
    return { faces: got, x, y, n };
  };
  for (const seed of order) {
    if (own[seed] >= 0) continue; const first = grow(seed, unit([N[seed * 3], N[seed * 3 + 1], N[seed * 3 + 2]]), 0, false); let n = [0, 0, 0]; for (const f of first.faces) for (let k = 0; k < 3; k++) n[k] += N[f * 3 + k] * A[f];
    n = unit(n); if (dot(n, [N[seed * 3], N[seed * 3 + 1], N[seed * 3 + 2]]) < .7) n = unit([N[seed * 3], N[seed * 3 + 1], N[seed * 3 + 2]]);
    const c = grow(seed, n, out.length, true); let best = null;      // turned so that its box is smallest
    const pts = new Set(); for (const f of c.faces) for (let k = 0; k < 3; k++) pts.add(F[f * 3 + k]);
    for (let t = 0; t < 8; t++) { const s = Math.sin(t * Math.PI / 16), o = Math.cos(t * Math.PI / 16), x = c.x.map((q, k) => q * o + c.y[k] * s), y = cross(n, x); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of pts) { const q = [P[p * 3], P[p * 3 + 1], P[p * 3 + 2]], u = dot(q, x), v = dot(q, y); if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; } const area = (u1 - u0) * (v1 - v0); if (!best || area < best.area * .98) best = { area, x, y, low: [u0, v0], wide: u1 - u0, high: v1 - v0 }; }
    if (best.high > best.wide) { const { x, y, low, wide, high } = best; best = { ...best, x: y, y: x.map((q) => -q), low: [low[1], -low[0] - wide], wide: high, high: wide }; }      // lying down packs better
    out.push({ faces: c.faces, n, x: best.x, y: best.y, low: best.low, wide: best.wide, high: best.high });
  }
  return out;
}

/** Rectangles into a square of `size` pixels, lowest place first. False when they don't fit. */
function pack(list, scale, size, gap) {
  let line = [[0, 0, size]];      // x, y, width
  for (const c of list) {
    const w = Math.ceil(c.wide * c.dense * scale) + gap * 2, h = Math.ceil(c.high * c.dense * scale) + gap * 2; if (w > size || h > size) return false; let best = null;
    for (let i = 0; i < line.length; i++) { const x = line[i][0]; if (x + w > size) break; let y = 0, left = w; for (let j = i; left > 0; j++) { y = Math.max(y, line[j][1]); left -= line[j][2]; } if (y + h <= size && (!best || y + h < best.y + h)) best = { x, y, i }; }
    if (!best) return false; c.px = best.x + gap; c.py = best.y + gap; c.pw = w - gap * 2; c.ph = h - gap * 2;
    const fresh = []; let put = false; for (const s of line) { const e = s[0] + s[2]; if (e <= best.x || s[0] >= best.x + w) { if (!put && s[0] >= best.x + w) { fresh.push([best.x, best.y + h, w]); put = true; } fresh.push(s); continue; } if (s[0] < best.x) fresh.push([s[0], s[1], best.x - s[0]]); if (!put) { fresh.push([best.x, best.y + h, w]); put = true; } if (e > best.x + w) fresh.push([best.x + w, s[1], e - best.x - w]); }
    if (!put) fresh.push([best.x, best.y + h, w]); line = fresh.filter((s, i) => !i || true);
  }
  return true;
}

/** How many times finer a chart is painted than the rest: a face is looked at from nearer than a back. near: x, y, z, how far round it, how many times, and so on. */
function dense(c, { P, F, near }) {
  if (!near?.length) return 1; const m = [0, 0, 0]; for (const f of c.faces) for (let k = 0; k < 9; k++) m[k % 3] += P[F[f * 3 + (k / 3 | 0)] * 3 + k % 3] / c.faces.length / 3; let most = 1;
  for (let i = 0; i < near.length; i += 5) most = Math.max(most, 1 + (near[i + 4] - 1) * Math.max(0, Math.min(1, 2 - Math.hypot(m[0] - near[i], m[1] - near[i + 1], m[2] - near[i + 2]) / near[i + 3]))); return most;
}

/** Everything the bake needs: one list of corners with uv, smooth normals and tangents, and the charts with their place. */
export function unwrap(light, size) {
  const all = []; light.forEach((m, part) => { for (const c of charts(m.P, m.F)) all.push({ ...c, part, dense: dense(c, m) }); });
  all.sort((a, b) => b.high * b.dense - a.high * a.dense || b.wide * b.dense - a.wide * a.dense); const area = all.reduce((s, c) => s + c.wide * c.high * c.dense ** 2, 0), gap = size > 1024 ? 3 : 2; let lo = 0, hi = size / Math.sqrt(area || 1);
  for (let k = 0; k < 14; k++) { const s = (lo + hi) / 2; if (pack(all, s, size, gap)) lo = s; else hi = s; } if (!pack(all, lo, size, gap)) throw Error('its surface does not fit into one picture');
  const pos = [], nor = [], tan = [], uv = [], from = [], corner = [], idx = [], part = [];
  // smooth normals over edges flatter than 60 degrees, per part
  // A triangle that lost its area to the thinning looks no way: its corners look as the largest face beside them does. It has to stay, or the solid is open there.
  const flat = (n) => !n[0] && !n[1] && !n[2];
  const smooth = light.map(({ P, F }) => { const n = F.length / 3, fn = []; const at = Array.from({ length: P.length / 3 }, () => []); for (let i = 0; i < n; i++) { const c = cross(sub(P, F[i * 3 + 1], F[i * 3], []), sub(P, F[i * 3 + 2], F[i * 3], [])); fn.push({ c, u: unit(c) }); for (let k = 0; k < 3; k++) at[F[i * 3 + k]].push(i); } return (f, v) => { const o = [0, 0, 0], u = flat(fn[f].u) ? fn[at[v].reduce((a, g) => (dot(fn[g].c, fn[g].c) > dot(fn[a].c, fn[a].c) ? g : a), f)].u : fn[f].u; if (flat(u)) return [0, 1, 0]; for (const g of at[v]) if (dot(fn[g].u, u) > .5) for (let k = 0; k < 3; k++) o[k] += fn[g].c[k]; return unit(o); }; });
  for (const c of all) {
    const { P, F, at } = light[c.part], known = new Map(); const fine = lo * c.dense; c.scale = fine; c.first = idx.length;
    for (const f of c.faces) for (let k = 0; k < 3; k++) {
      const v = F[f * 3 + k], n = smooth[c.part](f, v), key = `${v},${n.map((q) => Math.round(q * 60))}`; let i = known.get(key);
      if (i === undefined) { i = pos.length / 3; known.set(key, i); const p = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]; pos.push(...p); nor.push(...n); const along = Math.abs(dot(c.x, n)) < .999 ? c.x : c.y, d = dot(along, n), t = unit(along.map((q, j) => q - n[j] * d)); tan.push(...t, 1); uv.push((c.px + (dot(p, c.x) - c.low[0]) * fine) / size, 1 - (c.py + (dot(p, c.y) - c.low[1]) * fine) / size); from.push(at[v]); corner.push(v); part.push(c.part); }
      idx.push(i);
    }
    c.count = idx.length - c.first;
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), tan: new Float32Array(tan), uv: new Float32Array(uv), idx: new Uint32Array(idx), from: new Uint32Array(from), corner: new Uint32Array(corner), part: new Uint32Array(part), charts: all, scale: lo };
}
