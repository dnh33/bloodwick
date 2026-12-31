// How a timekeeper and the players of a game for many write to each other. Everything comes in its order and nothing gets lost (a WebSocket), so a step
// says only what is different from the one before. Nothing in here knows of a page or of a connection.
// A turn is what the game gets for one step: { seats: [[held, x, y] or null for each seat], told: [texts that the house around the game puts in] }.
export const VERSION = 2, STEPS = 60, MOST_SEATS = 16;
/** Every so many steps the machines compare their games. */
export const MARK = 60;
/** And every so many of them their whole game, as bytes: a right one is the start for whoever comes later. A multiple of MARK. */
export const WHOLE = 1800;
/** So long a whole game may be, and it goes to the timekeeper in parts of so many bytes, so that the presses come between them. */
export const MOST_WHOLE = 1 << 20, PIECE = 1 << 14;
/** So many presses in one message, so many texts in one step, and so many bytes in one of them. */
export const MOST_PRESSES = 64, MOST_TOLD = 16, MOST_TEXT = 1024;
export const NONE = [0, 0, 0];
/** What the first byte of a message says. */
export const HELLO = 1, PRESSES = 2, MARKED = 3, PART = 4, WELCOME = 11, TURNS = 12, APART = 13, NO = 14, GIVE = 15;
const THERE = 1, HELD = 2, LOOKS = 4, TELLS = 1 << 16;

export class Writer {
  constructor(what) { this.b = new Uint8Array(256); this.v = new DataView(this.b.buffer); this.n = 0; if (what !== undefined) this.u8(what); }
  room(n) {
    if (this.n + n > this.b.length) { const more = new Uint8Array(Math.max(this.b.length * 2, this.n + n)); more.set(this.b); this.b = more; this.v = new DataView(more.buffer); }
    this.n += n;
    return this.n - n;
  }
  // first the room, then the view: a longer one has another
  u8(x) { const at = this.room(1); this.v.setUint8(at, x); return this; }
  u16(x) { const at = this.room(2); this.v.setUint16(at, x, true); return this; }
  u32(x) { const at = this.room(4); this.v.setUint32(at, x, true); return this; }
  u64(x) { const at = this.room(8); this.v.setBigUint64(at, x, true); return this; }
  f32(x) { const at = this.room(4); this.v.setFloat32(at, x, true); return this; }
  bytes(b) { const at = this.room(b.length); this.b.set(b, at); return this; }
  text(t) { const b = new TextEncoder().encode(t); return this.u16(b.length).bytes(b); }
  done() { return this.b.slice(0, this.n); }
}
/** Reads what somebody else wrote: whatever isn't there, or is too long, throws a RangeError, and the message counts for nothing. */
export class Reader {
  constructor(b) { this.b = b; this.v = new DataView(b.buffer, b.byteOffset, b.byteLength); this.n = 0; }
  next(n) { this.n += n; return this.n - n; }
  u8() { return this.v.getUint8(this.next(1)); }
  u16() { return this.v.getUint16(this.next(2), true); }
  u32() { return this.v.getUint32(this.next(4), true); }
  u64() { return this.v.getBigUint64(this.next(8), true); }
  f32() { return this.v.getFloat32(this.next(4), true); }
  bytes(n) { const at = this.next(n); if (this.n > this.b.length) throw new RangeError('cut off'); return this.b.subarray(at, this.n); }
  text(most) {
    const n = this.u16();
    if (n > most) throw new RangeError('too long');
    try { return new TextDecoder('utf-8', { fatal: true }).decode(this.bytes(n)); } catch { throw new RangeError('no text'); }
  }
  /** All that is left of it, as a copy. */
  rest() { return this.b.slice(this.n, this.n = this.b.length); }
  get over() { return this.n === this.b.length; }
}
/** What one player pressed in a step. An angle that can't be is no press but a fault. */
export function readPress(r) {
  const press = [r.u32(), r.f32(), r.f32()];
  if (!(Math.abs(press[1]) < 1e4 && Math.abs(press[2]) < 1e4)) throw new RangeError('no angle');
  return press;
}
export const writePress = (w, [held, x, y]) => w.u32(held).f32(x).f32(y);

/** One turn, as what is different from `was`, the seats of the turn before. */
export function writeTurn(w, { seats, told }, was) {
  const flags = seats.map((s, k) => (s ? THERE | (s[0] !== (was[k]?.[0] ?? 0) ? HELD : 0) | (s[1] || s[2] ? LOOKS : 0) : 0));
  const says = flags.map((f, k) => f > THERE || !!f !== !!was[k]);
  w.u32(says.reduce((m, s, k) => m | (s ? 1 << k : 0), told.length ? TELLS : 0));
  seats.forEach((s, k) => {
    if (!says[k]) return;
    w.u8(flags[k]);
    if (flags[k] & HELD) w.u32(s[0]);
    if (flags[k] & LOOKS) w.f32(s[1]).f32(s[2]);
  });
  if (told.length) { w.u8(told.length); for (const t of told) w.text(t); }
}
export function readTurn(r, was) {
  const says = r.u32(), told = [];
  const seats = was.map((s, k) => {
    if (!(says >>> k & 1)) return s && [s[0], 0, 0];
    const flags = r.u8();
    if (!(flags & THERE)) return null;
    const held = flags & HELD ? r.u32() : s?.[0] ?? 0;
    return flags & LOOKS ? [held, r.f32(), r.f32()] : [held, 0, 0];
  });
  if (says & TELLS) for (let n = r.u8(); n > 0; n--) told.push(r.text(MOST_TEXT));
  return { seats, told };
}
/** One number for some bytes (FNV-1a). It finds what went wrong, and doesn't stop whoever wants to deceive. */
export function sum(bytes) { let h = 0x811c9dc5; for (let k = 0; k < bytes.length; k++) h = Math.imul(h ^ bytes[k], 0x01000193); return h >>> 0; }
export const nobody = (many) => ({ seats: Array(many).fill(null), told: [] });
