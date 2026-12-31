// A PNG in colour for the tests: f(x, y) gives [red, green, blue], 0 to 255.
import zlib from 'node:zlib';
export function colours(wide, high, f) {
  const raw = Buffer.alloc(high * (1 + wide * 3)), part = (name, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(name, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) f(x, y).forEach((v, k) => { raw[y * (1 + wide * 3) + 1 + x * 3 + k] = Math.max(0, Math.min(255, Math.round(v))); });
  const head = Buffer.alloc(13); head.writeUInt32BE(wide, 0); head.writeUInt32BE(high, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(raw)), part('IEND', Buffer.alloc(0))]);
}
