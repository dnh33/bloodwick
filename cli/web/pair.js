// Two players, one game: both machines play it and send each other only what is pressed. What the other presses is guessed until it is known; when the
// guess was wrong, the game steps back and plays those steps again. Nothing in here knows of a page or of a connection.
//   game: { keep() a number for the game as it is now, back(number), mark(number) one number for the whole of it, drop(number), step(one, two, k, fresh) }
//         one: what seat 0 presses, two: seat 1, each [held, x, y]. `fresh`: this step is played for the first time
//   read()  what is pressed here, for a step to come. It must not change the game
//   send(bytes)  a channel that may lose and swap messages is enough, and best
// For every picture: advance(seconds). For every message: receive(bytes). At the end: close().
const REACH = 20;     // most steps ahead of the friend's last known input, then wait
const MARK = 60;      // compare fingerprints every so many steps
const MOST = 64, MEND = 1200, KEPT = 600;
const NONE = [0, 0, 0];
const mix = (h, x) => Math.imul(h ^ x, 0x01000193) >>> 0;
const f32 = new Float32Array(1), i32 = new Int32Array(f32.buffer);
const bits = x => (f32[0] = x, i32[0]);

export class Pair {
  constructor({seat, game, read, send, delay = 0, level = true, each = 1, mend = true, say = () => {}}) {
    Object.assign(this, {seat, game, read, send, fixed: delay, delay: delay || 2, level, each, mend, say});
    this.now = 0; this.mine = []; this.his = []; this.used = []; this.saved = []; this.sure = 0; this.acked = -1;
    this.clock = 0; this.ahead = 0; this.line = null; this.gap = null; this.hisGap = 0; this.sinceSend = 0;
    this.marks = new Map(); this.key = {at: 0, state: this.puts(), inputs: 1}; this.wrong = 0; this.asked = 0; this.did = new Set();
    this.stats = {fixes: 0, deepest: 0, depth: [], ms: [], waits: 0, bytes: 0, bad: 0, found: null, mended: null};
  }
  // ---- what was put by: several may hold the same, and the last one who lets go drops it
  puts() { return {by: this.game.keep(), held: 1}; }
  lets(state) { if (state && --state.held === 0) this.game.drop(state.by); }
  forgets(k) { const m = this.marks.get(k); if (m) { this.marks.delete(k); this.lets(m.state); } }
  close() { for (const k of [...this.marks.keys()]) this.forgets(k); for (const s of Object.values(this.saved)) this.lets(s); this.saved = []; this.lets(this.key.state); this.key.state = null; this.closed = true; }
  // ---- time: whoever runs ahead slows by a few percent, so both guess equally little
  pace() { return this.level && this.gap !== null && this.ahead > .5 ? 1 - Math.min(.1, this.ahead * .03) : 1; }
  advance(seconds) {
    if (this.closed) return;
    this.clock = Math.min(REACH, this.clock + seconds * 60 * this.pace());
    while (this.clock >= 1) { this.clock -= 1; this.stuck = !this.tick(); }
  }
  tick() {
    if (this.now - this.his.length + 1 > REACH) { this.stats.waits++; if (this.stats.waits % 2 === 0) this.tell(); return false; }
    if (!this.fixed && this.now % 120 === 0 && this.line !== null) this.delay = Math.max(1, Math.min(3, Math.round(this.line)));
    if (this.mine.length <= this.now + this.delay) {
      const w = this.read();
      while (this.mine.length < this.now + this.delay) this.mine.push([this.mine.at(-1)?.[0] ?? 0, 0, 0]);
      this.mine.push([w[0] >>> 0, Math.fround(w[1]), Math.fround(w[2])]);
    }
    this.run(this.now++, true); this.settle();
    if (++this.sinceSend >= this.each) { this.sinceSend = 0; this.tell(); }
    return true;
  }
  // ---- the game
  run(k, fresh = false) {
    const m = this.mine[k] ?? NONE, h = this.used[k] = this.his[k] ?? [this.his.at(-1)?.[0] ?? 0, 0, 0];
    const state = this.puts(); this.lets(this.saved[k]); this.saved[k] = state; this.lets(this.saved[k - REACH - 2]); delete this.saved[k - REACH - 2]; delete this.used[k - 2 * REACH];
    if (k && k % MARK === 0 && this.his.length >= k) this.mark(k, state);
    this.seat ? this.game.step(h, m, k, fresh) : this.game.step(m, h, k, fresh);
  }
  back(k, state) {
    const t = performance.now(), s = this.stats;
    this.game.back(state.by); for (let j = k; j < this.now; j++) this.run(j);
    s.ms.push(performance.now() - t); s.depth.push(this.now - k); if (s.ms.length > KEPT) { s.ms.shift(); s.depth.shift(); } s.fixes++; s.deepest = Math.max(s.deepest, this.now - k);
  }
  settle() { // play again from the first step that was guessed wrong
    const top = Math.min(this.now, this.his.length), old = this.sure; let bad = -1;
    for (let k = old; k < top; k++) { const u = this.used[k], h = this.his[k]; if (u[0] !== h[0] || u[1] !== h[1] || u[2] !== h[2]) { bad = k; break; } }
    this.sure = top; if (bad >= 0) this.back(bad, this.saved[bad]);
    for (let c = Math.ceil((old + 1) / MARK) * MARK; c <= top && c < this.now; c += MARK) if (!this.marks.has(c) && this.saved[c]) this.mark(c, this.saved[c]);
  }
  mark(k, state) { // a fingerprint of every input so far, and one of the whole state
    if (this.over) return;
    let a = this.marks.get(k - MARK)?.a ?? this.key.inputs;
    const [p, q] = this.seat ? [this.his, this.mine] : [this.mine, this.his];
    for (let j = k - MARK; j < k; j++) for (const x of [p[j] ?? NONE, q[j] ?? NONE]) a = mix(mix(mix(a, x[0]), bits(x[1])), bits(x[2]));
    state.held++; this.forgets(k); this.marks.set(k, {a, s: this.game.mark(state.by) >>> 0, state});
  }
  // ---- the wire: 37 bytes, 12 more for each input not yet confirmed
  tell() {
    const from = this.acked + 1, list = this.mine.slice(from, from + MOST);
    let c = 0; for (const k of this.marks.keys()) if (k > this.key.at && k > c && (!this.wrong || k <= this.wrong)) c = k;
    const m = c ? this.marks.get(c) : null, a = this.key.at, fix = this.wrong && this.asked++ < 90 ? this.mine.slice(a, this.wrong) : [];
    const b = new ArrayBuffer(37 + 12 * (list.length + fix.length)), v = new DataView(b); let o = 0;
    const u = x => { v.setUint32(o, x, true); o += 4; };
    v.setUint8(o++, list.length); u(from); u(this.his.length); u(this.now); v.setFloat32(o, this.gap ?? 0, true); o += 4;
    u(c); u(m?.a ?? 0); u(m?.s ?? 0); u(a); u(fix.length);
    for (const x of [...list, ...fix]) { u(x[0]); v.setFloat32(o, x[1], true); v.setFloat32(o + 4, x[2], true); o += 8; }
    this.stats.bytes += b.byteLength; this.send(new Uint8Array(b));
  }
  receive(bytes) { // the friend's machine is not trusted: anything odd is dropped
    if (this.closed) return false;
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), no = () => { this.stats.bad++; return false; }; let o = 0;
    if (v.byteLength < 37) return no();
    const u = () => { o += 4; return v.getUint32(o - 4, true); }, f = () => { o += 4; return v.getFloat32(o - 4, true); };
    const n = v.getUint8(o++), from = u(), known = u(), at = u(), gap = f(), c = u(), a = u(), s = u(), key = u(), fixes = u();
    if (n > MOST || fixes > MEND || v.byteLength !== 37 + 12 * (n + fixes) || known > this.mine.length || from > this.his.length || at > this.now + 4 * REACH || !Number.isFinite(gap)) return no();
    const all = []; for (let i = 0; i < n + fixes; i++) { const x = [u(), f(), f()]; if (!(Math.abs(x[1]) < 1e4 && Math.abs(x[2]) < 1e4)) return no(); all.push(x); }
    for (let i = 0; i < n; i++) if (from + i === this.his.length) this.his.push(all[i]);
    this.acked = Math.max(this.acked, known - 1);
    const d = this.now - at; this.gap = this.gap === null ? d : this.gap * .9 + d * .1; this.hisGap = gap;
    this.ahead = (this.gap - gap) / 2; this.line = Math.max(0, (this.gap + gap) / 2);
    this.settle();
    if (fixes && key === this.key.at && !this.did.has(key + fixes) && key + fixes <= this.his.length) {
      this.did.add(key + fixes); for (let i = 0; i < fixes; i++) this.his[key + i] = all[n + i];
      for (const k of [...this.marks.keys()]) this.forgets(k); this.back(this.key.at, this.key.state); this.settle();
    }
    if (c) this.compare(c, a, s);
    return true;
  }
  // the two stay apart: no more marks, for each holds a whole game that nobody would let go again
  gives_up() { this.over = true; for (const k of [...this.marks.keys()]) this.forgets(k); }
  compare(c, a, s) {
    const m = this.marks.get(c); if (!m || c <= this.key.at) return;
    if (m.a === a && m.s === s) {
      m.state.held++; this.lets(this.key.state); this.key = {at: c, state: m.state, inputs: m.a}; for (const k of [...this.marks.keys()]) if (k < c) this.forgets(k);
      if (this.wrong) { this.wrong = 0; this.asked = 0; this.stats.mended ??= this.now; this.say('mended'); }
    } else if (!this.wrong) {
      this.stats.found ??= {at: this.now, inputs: m.a !== a, state: m.s !== s}; this.say('apart');
      if (this.mend) this.wrong = c; else this.gives_up();
    } else if (this.asked > 80) { this.gives_up(); this.say('lost'); }
  }
}
