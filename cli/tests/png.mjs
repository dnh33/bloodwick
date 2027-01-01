// A PNG in colour for the tests: f(x, y) gives [red, green, blue], 0 to 255.
import fs from 'node:fs';
import zlib from 'node:zlib';
export function colours(wide, high, f) {
  const raw = Buffer.alloc(high * (1 + wide * 3)), part = (name, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(name, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) f(x, y).forEach((v, k) => { raw[y * (1 + wide * 3) + 1 + x * 3 + k] = Math.max(0, Math.min(255, Math.round(v))); });
  const head = Buffer.alloc(13); head.writeUInt32BE(wide, 0); head.writeUInt32BE(high, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(raw)), part('IEND', Buffer.alloc(0))]);
}
// The mean of red, green and blue in a square in the middle of a picture from `orc see`.
export function middle(file, half = 6) {
  const b = fs.readFileSync(file), wide = b.readUInt32BE(16), high = b.readUInt32BE(20), n = b[25] === 6 ? 4 : 3, row = wide * n, parts = [];
  for (let p = 8; p < b.length;) { const long = b.readUInt32BE(p); if (b.toString('latin1', p + 4, p + 8) === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + long)); p += 12 + long; }
  const raw = zlib.inflateSync(Buffer.concat(parts)), out = Buffer.alloc(row * high), at = (x, y) => (x < 0 || y < 0 ? 0 : out[y * row + x]);
  for (let y = 0; y < high; y++) for (let x = 0; x < row; x++) {
    const left = at(x - n, y), up = at(x, y - 1), both = x < n ? 0 : at(x - n, y - 1), guess = left + up - both, [a, c, d] = [left, up, both].map((v) => Math.abs(guess - v));
    out[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, left, up, (left + up) >> 1, a <= c && a <= d ? left : c <= d ? up : both][raw[y * (row + 1)]];
  }
  const sum = [0, 0, 0];
  for (let y = (high >> 1) - half; y < (high >> 1) + half; y++) for (let x = (wide >> 1) - half; x < (wide >> 1) + half; x++) for (let k = 0; k < 3; k++) sum[k] += out[y * row + x * n + k];
  return sum.map((v) => v / (4 * half * half));
}
