// Pictures for models as small as a JPEG gets without a program from outside: in passes from coarse to fine (progressive), each with codes made for it,
// after ITU-T T.81. starters/art/jpeg.mjs is the plain one, whose files must stay as they are.
const ZIGZAG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
const COS = Float64Array.from({ length: 64 }, (_, i) => Math.cos((2 * (i & 7) + 1) * (i >> 3) * Math.PI / 16) * ((i >> 3) ? 0.5 : Math.SQRT1_2 / 2));
/** A step for each of the 64 waves: `from` for the broadest, growing in a straight line to `to` for the finest. */
const steps = ([from, to]) => Array.from({ length: 64 }, (_, i) => Math.max(1, Math.min(255, Math.round(from + (to - from) * ((i & 7) + (i >> 3)) / 14))));

/** The waves of one channel, 64 whole numbers for each square of 8 x 8, in the order of the file. */
function waves(plane, wide, high, table) {
  const bw = Math.ceil(wide / 8), bh = Math.ceil(high / 8), out = new Int16Array(bw * bh * 64), block = new Float64Array(64), half = new Float64Array(64);
  for (let by = 0, o = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++, o += 64) {
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) block[j * 8 + i] = plane[Math.min(by * 8 + j, high - 1) * wide + Math.min(bx * 8 + i, wide - 1)] - 128;
    for (let j = 0; j < 8; j++) for (let u = 0; u < 8; u++) { let s = 0; for (let i = 0; i < 8; i++) s += block[j * 8 + i] * COS[u * 8 + i]; half[j * 8 + u] = s; }
    for (let k = 0; k < 64; k++) {
      const v = ZIGZAG[k] >> 3, u = ZIGZAG[k] & 7; let s = 0;
      for (let j = 0; j < 8; j++) s += half[j * 8 + u] * COS[v * 8 + j];
      const x = s / table[ZIGZAG[k]];
      // a wave that is hardly there costs more than it shows
      out[o + k] = k ? Math.sign(x) * Math.floor(Math.abs(x) + 0.38) : Math.round(x);
    }
  }
  return { q: out, bw, bh };
}

/** Lengths of codes for how often each sign comes, at most 16 bits, none of ones alone (T.81, K.2). */
function codesFor(often) {
  const freq = Float64Array.from({ length: 257 }, (_, i) => often[i] ?? 0), size = new Int32Array(257), next = new Int32Array(257).fill(-1), bits = new Int32Array(64);
  freq[256] = 1;
  for (;;) {
    let a = -1, b = -1;
    for (let i = 0; i < 257; i++) if (freq[i] && (a < 0 || freq[i] <= freq[a])) a = i;
    for (let i = 0; i < 257; i++) if (freq[i] && i !== a && (b < 0 || freq[i] <= freq[b])) b = i;
    if (b < 0) break;
    freq[a] += freq[b]; freq[b] = 0;
    for (size[a]++; next[a] >= 0;) { a = next[a]; size[a]++; }
    next[a] = b;
    for (size[b]++; next[b] >= 0;) { b = next[b]; size[b]++; }
  }
  for (const s of size) if (s) bits[s]++;
  for (let i = 63; i > 16; i--) while (bits[i] > 0) { let j = i - 2; while (!bits[j]) j--; bits[i] -= 2; bits[i - 1]++; bits[j + 1] += 2; bits[j]--; }
  let last = 16; while (!bits[last]) last--;
  bits[last]--;
  const values = []; for (let s = 1; s < 64; s++) for (let i = 0; i < 256; i++) if (size[i] === s) values.push(i);
  const table = []; let code = 0, k = 0;
  for (let l = 1; l <= 16; l++) { for (let i = 0; i < bits[l]; i++) table[values[k++]] = [code++, l]; code <<= 1; }
  return { lengths: [...bits.subarray(1, 17)], values, table };
}

const long = (v) => 32 - Math.clz32(Math.abs(v)), low = (v, s) => (v < 0 ? v + (1 << s) - 1 : v);

/** `planes`: { data, wide, high, steps } for each channel; the first may be twice as large each way as the others. */
function file(planes, wide, high) {
  const parts = [], marker = (m, body) => parts.push(Uint8Array.from([255, m, (body.length + 2) >> 8, (body.length + 2) & 255, ...body]));
  const tables = planes.map((p) => steps(p.steps)), all = planes.map((p, i) => waves(p.data, p.wide, p.high, tables[i])), twice = planes[0].wide > planes[1].wide;
  parts.push(Uint8Array.of(255, 0xd8));
  marker(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  tables.forEach((t, i) => marker(0xdb, [i, ...ZIGZAG.map((z) => t[z])]));
  marker(0xc2, [8, high >> 8, high & 255, wide >> 8, wide & 255, 3, ...planes.flatMap((_, i) => [i + 1, !i && twice ? 0x22 : 0x11, i])]);
  // signs first and bits behind them, so that the codes can be made for what really comes: [sign, bits, how many]
  const scan = (kind, channels, from, to, signs) => {
    const often = []; for (const [s] of signs) if (s >= 0) often[s] = (often[s] ?? 0) + 1;
    const c = codesFor(often), out = new Uint8Array(signs.length * 8 + 16); let n = 0, held = 0, bits = 0;
    const put = (v, count) => { for (let i = count - 1; i >= 0; i--) { held = (held << 1) | ((v >> i) & 1); if (++bits === 8) { out[n++] = held; if (held === 255) out[n++] = 0; held = 0; bits = 0; } } };
    for (const [s, v, count] of signs) { put(...c.table[s]); if (count) put(v, count); }
    if (bits) put(255, 8 - bits);
    marker(0xc4, [kind << 4, ...c.lengths, ...c.values]);
    marker(0xda, [channels.length, ...channels.flatMap((i) => [i + 1, 0]), from, to, 0]);
    parts.push(out.slice(0, n));
  };
  const last = [0, 0, 0], first = [], dc = (i, b) => { const v = all[i].q[b * 64], d = v - last[i], s = long(d); last[i] = v; first.push([s, low(d, s), s]); };
  const { bw, bh } = all[1];
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    if (twice) for (const [j, i] of [[0, 0], [0, 1], [1, 0], [1, 1]]) dc(0, Math.min(y * 2 + j, all[0].bh - 1) * all[0].bw + Math.min(x * 2 + i, all[0].bw - 1)); else dc(0, y * bw + x);
    dc(1, y * bw + x); dc(2, y * bw + x);
  }
  scan(0, [0, 1, 2], 0, 0, first);
  for (const [from, to] of [[1, 5], [6, 63]]) for (const i of [0, 1, 2]) {
    const signs = [], { q } = all[i]; let empty = 0;
    const flush = () => { if (!empty) return; const s = 31 - Math.clz32(empty); signs.push([s << 4, empty - (1 << s), s]); empty = 0; };
    for (let b = 0; b < q.length; b += 64) {
      let zeros = 0;
      for (let k = from; k <= to; k++) {
        const v = q[b + k];
        if (!v) { zeros++; continue; }
        flush();
        while (zeros > 15) { signs.push([0xf0, 0, 0]); zeros -= 16; }
        const s = long(v); signs.push([(zeros << 4) | s, low(v, s), s]); zeros = 0;
      }
      if (zeros && ++empty === 32767) flush();
    }
    flush();
    if (signs.length) scan(1, [i], from, to, signs);
  }
  parts.push(Uint8Array.of(255, 0xd9));
  const whole = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { whole.set(p, at); at += p.length; }
  return whole;
}

/** How finely each of the three kinds of picture is kept: steps for the broadest and the finest waves, for light and the two colours. In a relief every channel is
 *  an angle, so none may be coarse; only its blue says little that the other two don't. */
export const KINDS = {
  color: { steps: [[5, 26], [9, 40], [9, 40]], twice: true },
  relief: { steps: [[7, 16], [17, 32], [8, 18]] },
  surface: { steps: [[6, 26], [8, 30], [8, 30]] },
  // what repeats is seen from near and lies on whole walls: there the finest grain has to stay
  sheet: { steps: [[3, 9], [5, 18], [5, 18]], twice: true }, lean: { steps: [[2, 9], [6, 18], [3, 11]] }, stuff: { steps: [[2, 9], [3, 14], [3, 14]] },
};
/** `rgb`: three bytes a point. `kind`: one of KINDS, or such a thing itself. */
export function jpeg(rgb, wide, high, kind) {
  const { steps: s, twice } = typeof kind === 'string' ? KINDS[kind] : kind, n = wide * high, planes = [0, 1, 2].map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) {
    const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    planes[0][i] = 0.299 * r + 0.587 * g + 0.114 * b; planes[1][i] = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b; planes[2][i] = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  }
  if (!twice || wide % 16 || high % 16) return file(planes.map((data, i) => ({ data, wide, high, steps: s[i] })), wide, high);
  const w = wide / 2, h = high / 2, small = (p) => { const o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = (y * wide + x) * 2; o[y * w + x] = (p[a] + p[a + 1] + p[a + wide] + p[a + wide + 1]) / 4; } return o; };
  return file([{ data: planes[0], wide, high, steps: s[0] }, ...[1, 2].map((i) => ({ data: small(planes[i]), wide: w, high: h, steps: s[i] }))], wide, high);
}
