// What a PNG or JPEG shows, as coarsely as it takes to judge a surface: of every 8 by 8 points their middle colour and how
// much they differ among themselves. Without a browser, so that `orc model --measure` can say it, too.
import zlib from 'node:zlib';

const EDGE = 8;
const MOST = 4096 * 4096;      // more points than a graphics card takes: a file may claim anything

/** { cols, rows, mean, spread }: `mean` three numbers from 0 to 255 for each square, `spread` one. Null for what isn't read here. */
export function coarse(bytes) {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length);
  try { return b.length > 24 && b.readUInt32BE(0) === 0x89504e47 ? fromPng(b) : b.length > 4 && b.readUInt16BE(0) === 0xffd8 ? fromJpeg(b) : null; } catch { return null; }
}

function fromPng(b) {
  const parts = []; let palette = null, wide = 0, high = 0, deep = 0, kind = 0, laced = 0;
  for (let at = 8; at + 12 <= b.length;) {
    const long = b.readUInt32BE(at), name = b.toString('latin1', at + 4, at + 8), data = b.subarray(at + 8, at + 8 + long);
    if (name === 'IHDR') { [wide, high] = [data.readUInt32BE(0), data.readUInt32BE(4)]; [deep, kind, laced] = [data[8], data[9], data[12]]; }
    if (name === 'PLTE') palette = data;
    if (name === 'IDAT') parts.push(data);
    if (name === 'IEND') break;
    at += 12 + long;
  }
  const each = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[kind];
  if (!each || laced || wide * high > MOST || !(deep === 8 || (deep === 16 && kind !== 3) || (deep < 8 && each === 1))) return null;
  const step = Math.max(1, each * deep / 8), line = Math.ceil(wide * each * deep / 8), raw = zlib.inflateSync(Buffer.concat(parts), { maxOutputLength: (line + 1) * high });
  const tile = tiles(wide, high); let above = Buffer.alloc(line);
  for (let y = 0; y < high; y++) {
    const way = raw[y * (line + 1)], row = raw.subarray(y * (line + 1) + 1, (y + 1) * (line + 1));
    for (let i = 0; i < line; i++) {
      const left = i < step ? 0 : row[i - step], up = above[i], corner = i < step ? 0 : above[i - step];
      let guess = 0;
      if (way === 1) guess = left; else if (way === 2) guess = up; else if (way === 3) guess = left + up >> 1;
      else if (way === 4) { const p = left + up - corner, l = Math.abs(p - left), u = Math.abs(p - up), c = Math.abs(p - corner); guess = l <= u && l <= c ? left : u <= c ? up : corner; }
      row[i] += guess;
    }
    above = row;
    for (let x = 0; x < wide; x++) {
      if (each === 1) {
        const v = deep === 8 ? row[x] : deep === 16 ? row[x * 2] : row[x * deep >> 3] >> 8 - deep - (x * deep & 7) & (1 << deep) - 1;
        if (kind === 3) tile.put(x, y, palette[v * 3], palette[v * 3 + 1], palette[v * 3 + 2]);
        else { const g = deep < 8 ? v * 255 / ((1 << deep) - 1) : v; tile.put(x, y, g, g, g); }
      } else { const o = x * step, w = deep / 8; if (each === 2) tile.put(x, y, row[o], row[o], row[o]); else tile.put(x, y, row[o], row[o + w], row[o + 2 * w]); }
    }
  }
  return tile.done();
}
/** Adds up points into squares of 8 by 8. */
function tiles(wide, high) {
  const cols = Math.ceil(wide / EDGE), rows = Math.ceil(high / EDGE), mean = new Float64Array(cols * rows * 3), square = new Float64Array(cols * rows), many = new Uint8Array(cols * rows);
  return {
    put(x, y, r, g, b) { const i = (y >> 3) * cols + (x >> 3), l = 0.299 * r + 0.587 * g + 0.114 * b; mean[i * 3] += r; mean[i * 3 + 1] += g; mean[i * 3 + 2] += b; square[i] += l * l; many[i] += 1; },
    done() {
      const spread = new Float32Array(cols * rows);
      for (let i = 0; i < many.length; i++) { for (let k = 0; k < 3; k++) mean[i * 3 + k] /= many[i]; const l = 0.299 * mean[i * 3] + 0.587 * mean[i * 3 + 1] + 0.114 * mean[i * 3 + 2]; spread[i] = Math.sqrt(Math.max(0, square[i] / many[i] - l * l)); }
      return { cols, rows, mean: Float32Array.from(mean), spread };
    },
  };
}

/** Both kinds that programs write, in one go and in passes. The numbers in a JPEG are the picture already taken apart: the first of
 *  each block is its middle, and the others' squares add up to how much its points differ. So nothing has to be put together. */
function fromJpeg(b) {
  const tables = [], codes = {}; let parts = null, passes = false, wide = 0, high = 0, every = 0, at = 2;
  while (at + 4 <= b.length) {
    if (b[at] !== 0xff) { at += 1; continue; }
    const mark = b[at + 1];
    if (mark === 0xff || mark === 0 || mark === 1 || (mark >= 0xd0 && mark <= 0xd8)) { at += mark === 0xff ? 1 : 2; continue; }
    if (mark === 0xd9) break;
    const long = b.readUInt16BE(at + 2), body = b.subarray(at + 4, at + 2 + long);
    at += 2 + long;
    if (mark === 0xdb) for (let i = 0; i < body.length;) { const big = body[i] >> 4, t = tables[body[i++] & 15] = new Float64Array(64); for (let k = 0; k < 64; k++, i += big ? 2 : 1) t[k] = big ? body.readUInt16BE(i) : body[i]; }
    else if (mark === 0xc4) for (let i = 0; i < body.length;) { const id = body[i]; let sum = 0; for (let k = 1; k <= 16; k++) sum += body[i + k]; codes[id] = lookup(body.subarray(i + 1, i + 17), body.subarray(i + 17, i + 17 + sum)); i += 17 + sum; }
    else if (mark === 0xdd) every = body.readUInt16BE(0);
    else if (mark === 0xc0 || mark === 0xc1 || mark === 0xc2) {
      passes = mark === 0xc2; high = body.readUInt16BE(1); wide = body.readUInt16BE(3);
      if (body[0] !== 8 || !wide || !high || wide * high > MOST) return null;
      parts = Array.from({ length: body[5] }, (_, i) => ({ id: body[6 + i * 3], h: body[7 + i * 3] >> 4, v: body[7 + i * 3] & 15, table: body[8 + i * 3], last: 0 }));
      const [h, v] = [Math.max(...parts.map((p) => p.h)), Math.max(...parts.map((p) => p.v))];
      for (const p of parts) Object.assign(p, { across: Math.ceil(wide * p.h / h / 8), down: Math.ceil(high * p.v / v / 8), cols: Math.ceil(wide / 8 / h) * p.h, rows: Math.ceil(high / 8 / v) * p.v });
      for (const p of parts) p.all = new Int16Array(p.cols * p.rows * 64);
    } else if (mark > 0xc2 && mark < 0xd0 && mark !== 0xc8 && mark !== 0xcc) return null;      // kinds that no browser shows
    else if (mark === 0xda) {
      const n = body[0], used = Array.from({ length: n }, (_, i) => { const p = parts.find((x) => x.id === body[1 + i * 2]); p.dc = codes[body[2 + i * 2] >> 4]; p.ac = codes[16 | body[2 + i * 2] & 15]; return p; });
      at = scan(b, at, used, { passes, every, from: body[1 + n * 2], to: body[2 + n * 2], before: body[3 + n * 2] >> 4, bit: body[3 + n * 2] & 15 });
    }
  }
  if (!parts) return null;
  const cols = Math.ceil(wide / 8), rows = Math.ceil(high / 8), mean = new Float32Array(cols * rows * 3), spread = new Float32Array(cols * rows);
  const own = parts.map((p) => { const t = tables[p.table], m = new Float32Array(p.cols * p.rows), s = new Float32Array(p.cols * p.rows); for (let i = 0; i < m.length; i++) { m[i] = p.all[i * 64] * t[0] / 8 + 128; let e = 0; for (let k = 1; k < 64; k++) { const c = p.all[i * 64 + k]; if (c) e += (c * t[k]) ** 2; } s[i] = Math.sqrt(e) / 8; } return { ...p, m, s }; });
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x, [l, u, v] = own.map((p) => p.m[Math.floor(y * p.rows / own[0].rows) * p.cols + Math.floor(x * p.cols / own[0].cols)]);
    mean.set(own.length < 3 ? [l, l, l] : [l + 1.402 * (v - 128), l - 0.344 * (u - 128) - 0.714 * (v - 128), l + 1.772 * (u - 128)], i * 3);
    spread[i] = own[0].s[y * own[0].cols + x];
  }
  return { cols, rows, mean, spread };
}
/** For the next 16 bits of the file: how long the code there is, and what it means. */
function lookup(many, values) {
  const out = new Uint16Array(65536); let code = 0, k = 0;
  for (let long = 1; long <= 16; long++) { for (let i = 0; i < many[long - 1]; i++, code++) out.fill(long << 8 | values[k++], code << 16 - long, code + 1 << 16 - long); code <<= 1; }
  return out;
}
/** One pass over some of its parts. Gives where it ends. */
function scan(b, at, used, { passes, every, from, to, before, bit }) {
  let held = 0, have = 0, run = 0;
  const fill = () => { while (have <= 16) { let v = 0; if (at < b.length && !(b[at] === 0xff && b[at + 1] !== 0)) { v = b[at]; at += v === 0xff ? 2 : 1; } held = (held << 8 | v) & 0xffffffff; have += 8; } };
  const code = (t) => { fill(); const c = t[held >>> have - 16 & 0xffff]; if (!c) throw Error('no such code'); have -= c >> 8; return c & 255; };
  const bits = (n) => { if (!n) return 0; fill(); have -= n; return held >>> have & (1 << n) - 1; };
  const value = (n) => { const v = bits(n); return n && v < 1 << n - 1 ? v - (1 << n) + 1 : v; };
  const whole = (p, a, o) => {
    a[o] = p.last += value(code(p.dc));
    for (let k = 1; k < 64; k++) { const c = code(p.ac), s = c & 15; if (!s) { if (c !== 0xf0) return; k += 15; continue; } k += c >> 4; a[o + k] = value(s); }
  };
  const first = (p, a, o) => {
    if (!from) { if (before) { if (bits(1)) a[o] |= 1 << bit; } else a[o] = (p.last += value(code(p.dc))) * (1 << bit); return; }
    if (before) return finer(p, a, o);
    if (run) { run -= 1; return; }
    for (let k = from; k <= to; k++) { const c = code(p.ac), s = c & 15, r = c >> 4; if (!s) { if (r < 15) { run = (1 << r) - 1 + bits(r); return; } k += 15; continue; } k += r; a[o + k] = value(s) * (1 << bit); }
  };
  const finer = (p, a, o) => {
    const one = 1 << bit, more = (i) => { if (bits(1) && !(a[i] & one)) a[i] += a[i] > 0 ? one : -one; };
    let k = from;
    if (!run) for (; k <= to; k++) {
      const c = code(p.ac); let r = c >> 4, v = 0;
      if (c & 15) v = bits(1) ? one : -one; else if (r < 15) { run = (1 << r) + bits(r); break; }
      for (; k <= to; k++) { if (a[o + k]) more(o + k); else if (!r--) break; }
      if (v && k <= to) a[o + k] = v;
    }
    if (run) { for (; k <= to; k++) if (a[o + k]) more(o + k); run -= 1; }
  };
  const one = passes ? first : whole, alone = used.length === 1, [p0] = used, all = alone ? p0.across * p0.down : p0.cols / p0.h * (p0.rows / p0.v);
  for (let i = 0; i < all; i++) {
    if (every && i && i % every === 0) { held = have = run = 0; for (const p of used) p.last = 0; while (at < b.length && !(b[at] === 0xff && b[at + 1] >= 0xd0 && b[at + 1] <= 0xd7)) at += 1; at += 2; }
    if (alone) one(p0, p0.all, (Math.floor(i / p0.across) * p0.cols + i % p0.across) * 64);
    else for (const p of used) { const per = p.cols / p.h, x = i % per * p.h, y = Math.floor(i / per) * p.v; for (let v = 0; v < p.v; v++) for (let h = 0; h < p.h; h++) one(p, p.all, ((y + v) * p.cols + x + h) * 64); }
  }
  return at;
}
