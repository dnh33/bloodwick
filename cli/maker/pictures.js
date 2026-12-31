// From the points that the graphics card gave to the pictures in the file. It runs as a worker, one for each picture.
import { jpeg } from './jpeg.js';

/** Where no triangle covers a point stands what is around it, ever softer the further away: no hard edge there, which would
 *  cost room and show from afar, where points are mixed. rgba: four bytes a point, the last 0 where nothing is. */
export function filled(rgba, size) {
  const levels = []; let side = size, rgb = new Float32Array(size * size * 3), many = new Float32Array(size * size);
  for (let i = 0; i < many.length; i++) if (rgba[i * 4 + 3]) { many[i] = 1; for (let c = 0; c < 3; c++) rgb[i * 3 + c] = rgba[i * 4 + c]; }
  for (;;) {
    levels.push({ side, rgb, many }); if (side === 1) break;
    const half = (side + 1) >> 1, s = new Float32Array(half * half * 3), m = new Float32Array(half * half);
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const i = y * side + x, o = (y >> 1) * half + (x >> 1); if (many[i]) { m[o] += many[i]; for (let c = 0; c < 3; c++) s[o * 3 + c] += rgb[i * 3 + c]; } }
    side = half; rgb = s; many = m;
  }
  for (let l = levels.length - 1; l >= 0; l--) {
    const { side: k, rgb: s, many: m } = levels[l], up = levels[l + 1];
    for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) {
      const i = y * k + x; if (m[i]) { for (let c = 0; c < 3; c++) s[i * 3 + c] /= m[i]; continue; } if (!up) { s.fill(128); continue; }
      const w = up.side, fx = Math.max(0, Math.min(w - 1, (x - .5) / 2)), fy = Math.max(0, Math.min(w - 1, (y - .5) / 2)), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(w - 1, y0 + 1), a = fx - x0, b = fy - y0;
      for (let c = 0; c < 3; c++) s[i * 3 + c] = (up.rgb[(y0 * w + x0) * 3 + c] * (1 - a) + up.rgb[(y0 * w + x1) * 3 + c] * a) * (1 - b) + (up.rgb[(y1 * w + x0) * 3 + c] * (1 - a) + up.rgb[(y1 * w + x1) * 3 + c] * a) * b;
    }
  }
  return Uint8Array.from(levels[0].rgb, (v) => Math.round(v));
}

const halved = (a, n) => { const m = n / 2, r = new Uint8Array(m * m * 3); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let c = 0; c < 3; c++) { const i = (y * 2 * n + x * 2) * 3 + c; r[(y * m + x) * 3 + c] = (a[i] + a[i + 3] + a[i + n * 3] + a[i + n * 3 + 3] + 2) >> 2; } return r; };
const KIND = { base: 'color', glow: 'color', normal: 'relief', orm: 'surface' };
/** rgba as WebGL gives it, the lowest row first. */
export function picture(rgba, size, name) {
  const over = new Uint8Array(rgba.length); for (let y = 0; y < size; y++) over.set(rgba.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
  return jpeg(filled(over, size), size, size, KIND[name]);
}

/** All pictures side by side, each in a worker: { name: rgba } to { name: bytes of a JPEG }. */
export const pictures = (all, size) => each(all, (name) => ({ picture: name, size }));
/** Those of a surface that repeats: three bytes a point, the uppermost row first. What it is made of changes slowly: half as many points do for that. */
export const flat = (all, size) => each(all, (name) => ({ flat: name, size }));
async function each(all, how) {
  return Object.fromEntries(await Promise.all(Object.entries(all).map(([name, rgba]) => new Promise((ok, no) => {
    const w = new Worker(new URL('./pictures.js', import.meta.url), { type: 'module' }), end = (f, v) => { w.terminate(); f(v); };
    w.onmessage = ({ data }) => end(ok, [name, data]); w.onerror = (e) => end(no, Error(e.message || 'a picture could not be written')); w.postMessage({ ...how(name), rgba }, [rgba.buffer]);
  }))));
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = ({ data: { picture: name, flat: sheet, rgba, size } }) => { const b = sheet ? (sheet === 'surface' ? jpeg(halved(rgba, size), size / 2, size / 2, 'stuff') : jpeg(rgba, size, size, sheet === 'color' ? 'sheet' : 'lean')) : picture(rgba, size, name); postMessage(b, [b.buffer]); };
