// Which triangles of a fine mesh lie close to a patch of the light one. Only those are drawn into the patch's picture:
// drawing all of them for each of some hundred patches took minutes on a computer without a graphics card.

/** pos, idx: the fine mesh. reach: how far, in metres, the fine surface may lie from the light one. Gives (pos, idx) => the
 *  numbers of the corners of every fine triangle that comes within `reach` of the light triangles idx. */
export function near(pos, idx, reach) {
  const many = idx.length / 3, low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) { const k = i % 3; if (pos[i] < low[k]) low[k] = pos[i]; if (pos[i] > high[k]) high[k] = pos[i]; }
  const long = Math.max(...high.map((h, k) => h - low[k]), 1e-9), cell = Math.max(reach / 2, long / 200), n = high.map((h, k) => Math.floor((h - low[k]) / cell) + 1);
  const place = (v, k) => Math.max(0, Math.min(n[k] - 1, Math.floor((v - low[k]) / cell)));
  // every triangle lies in the box of its first corner; how much further it reaches is added to the search
  const box = new Uint32Array(many), first = new Uint32Array(n[0] * n[1] * n[2] + 1); let far = 0;
  for (let t = 0; t < many; t++) {
    const a = idx[t * 3] * 3; for (const j of [1, 2]) { const b = idx[t * 3 + j] * 3; far = Math.max(far, Math.abs(pos[b] - pos[a]), Math.abs(pos[b + 1] - pos[a + 1]), Math.abs(pos[b + 2] - pos[a + 2])); }
    box[t] = (place(pos[a + 2], 2) * n[1] + place(pos[a + 1], 1)) * n[0] + place(pos[a], 0); first[box[t] + 1]++;
  }
  for (let i = 1; i < first.length; i++) first[i] += first[i - 1];
  const list = new Uint32Array(many), next = first.slice(); for (let t = 0; t < many; t++) list[next[box[t]]++] = t;
  const seen = new Uint32Array(n[0] * n[1] * n[2]); let round = 0;
  return (P, F) => {
    round++; const out = [], more = reach + far;
    for (let f = 0; f < F.length; f += 3) {
      const from = [0, 0, 0], to = [0, 0, 0]; for (let k = 0; k < 3; k++) { const v = [P[F[f] * 3 + k], P[F[f + 1] * 3 + k], P[F[f + 2] * 3 + k]]; from[k] = place(Math.min(...v) - more, k); to[k] = place(Math.max(...v) + more, k); }
      for (let z = from[2]; z <= to[2]; z++) for (let y = from[1]; y <= to[1]; y++) for (let x = from[0]; x <= to[0]; x++) {
        const c = (z * n[1] + y) * n[0] + x; if (seen[c] === round) continue; seen[c] = round; for (let i = first[c]; i < first[c + 1]; i++) out.push(list[i]);
      }
    }
    const r = new Uint32Array(out.length * 3); out.sort((a, b) => a - b); for (let i = 0; i < out.length; i++) for (let k = 0; k < 3; k++) r[i * 3 + k] = idx[out[i] * 3 + k]; return r;
  };
}
