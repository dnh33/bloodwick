// One player's side of a game for many. The machine plays ahead of the timekeeper, so that its own player's presses show at once. What the others do is
// guessed until the list says it; where a guess was wrong the game goes back to the last step that is sure, and plays from there again.
// Nothing in here knows of a page or of a connection.
//   game: { begin({ seed, many, seat }), keep() a number for the game as it is now, back(number), drop(number), mark(number), step(turn, k, fresh), whole() bytes, from(bytes, k) }
//         `fresh`: this step is played for the first time. `whole`: all of the game as it is now, and `from` goes on from that, before step k, and says
//         whether it could. Without the two, or with no bytes, whoever comes later plays all from the beginning
//   read()  what is pressed here, [held, x, y], for a step to come. It must not change the game
//   send(bytes)  a line on which all comes in its order
// For every picture: advance(seconds). For every message: receive(bytes). At the end: close().
import { APART, GIVE, HELLO, MARK, MARKED, MOST_PRESSES, MOST_SEATS, MOST_WHOLE, NO, NONE, PART, PIECE, PRESSES, Reader, STEPS, TURNS, VERSION, WELCOME, WHOLE, Writer, nobody, readTurn, sum, writePress } from './turns.js';

const REACH = 45;       // most steps ahead of the list, then wait
const LONG = 60;        // so many sure steps are kept before the game is put by anew, though no guess was wrong
const WINDOW = 90;      // steps in which it is looked how early the presses come there
const SPARE = 1.5;      // and so many steps early they shall come at the worst moment

export class Many {
  constructor({ game, read, send, build, who = '', delay = 2, say = () => {} }) {
    Object.assign(this, { game, read, send, delay, say });
    this.seat = null; this.now = 0; this.clock = 0;
    this.base = 0; this.kept = null;                  // the game as it was before step `base`, all of it sure
    this.list = []; this.last = null;                 // the turns from `base` on that are sure
    this.used = new Map(); this.mine = new Map(); this.next = 0; this.sentTo = 0;
    this.early = []; this.rate = 1; this.deaf = 0;
    this.whole = null;                                // the last whole game that was told of, for whoever comes later
    this.stats = { fixes: 0, deepest: 0, ms: [], waits: 0, jumps: 0, marks: 0, bytes: 0, whole: 0 };
    this.sends(new Writer(HELLO).u8(VERSION).text(build).text(who));
  }
  sends(w) { this.stats.bytes += w.n; this.send(w.done()); }
  close() { if (this.kept !== null) this.game.drop(this.kept); this.kept = null; this.closed = true; }
  get sure() { return this.base + this.list.length; }
  /** Whether it plays: it has a seat, and the list from its beginning. */
  get ready() { return !this.closed && this.seat !== null && this.sure >= this.behind; }

  receive(bytes) {
    if (this.closed) return;
    const r = new Reader(bytes), what = r.u8();
    if (what === WELCOME) this.begins(r);
    else if (what === TURNS) this.takes(r);
    else if (what === GIVE) this.gives(r.u32());
    else if (what === APART) this.say('apart', r.u32());
    else if (what === NO) { this.close(); this.say('no', r.text(1024)); }
  }
  begins(r) {
    if (r.u8() !== VERSION) { this.close(); this.say('no', 'another version of the engine'); return; }
    const [seat, many, each, seed, behind, from] = [r.u8(), r.u8(), r.u8(), r.u64(), r.u32(), r.u32()];
    if (many < 1 || many > MOST_SEATS || seat >= many) throw new RangeError(`seat ${seat} of ${many}`);
    Object.assign(this, { seat, many, each, behind, last: nobody(many).seats });
    // it can come again, when this machine was apart
    if (this.kept !== null) this.game.drop(this.kept);
    Object.assign(this, { kept: null, running: false, base: from, now: from, clock: 0, list: [], early: [], deaf: 0, rate: 1 });
    this.used.clear(); this.mine.clear();
    this.game.begin({ seed, many, seat });
    if (from) {
      this.last = readTurn(r, this.last).seats;
      if (!this.game.from?.(r.rest(), from)) { this.close(); this.say('no', 'the running game can\'t be read here'); return; }
    }
    this.kept = this.game.keep();
    if (this.ready) this.starts();
  }
  starts() { this.next = this.sentTo = this.now; this.running = true; this.say('ready', this.seat); }
  takes(r) {
    const newest = r.u32() - 1, from = r.u32(), n = r.u16(), were = this.ready;
    if (from !== this.sure) throw new RangeError(`the list goes on at ${from} and not at ${this.sure}`);
    for (let k = 0; k < n; k++) { const turn = readTurn(r, this.last); this.last = turn.seats; this.list.push(turn); }
    this.settles();
    if (!were) { if (this.ready) this.starts(); return; }
    this.times(newest, this.sure);
  }

  // ---- time: as little ahead as it can be without coming too late
  times(newest, there) {
    if (newest < this.deaf) return;                   // it was sent before the last jump, and says nothing of it
    const early = newest - there + 1;
    this.early.push([there, early]);
    while (this.early[0][0] < there - WINDOW) this.early.shift();
    if (early < -2) {                                 // far too late, as at the beginning or after a sleep: at once
      this.clock += 1 - early + SPARE; this.deaf = this.now + this.delay + 1; this.early = []; this.rate = 1; this.stats.jumps++;
      return;
    }
    const off = Math.min(...this.early.map(([, e]) => e)) - SPARE;
    this.rate = off < 0 ? 1.05 : off > 1.5 ? 0.97 : 1;
  }
  advance(seconds) {
    if (!this.ready) return;
    this.clock = Math.min(REACH, this.clock + seconds * STEPS * this.rate);
    this.stuck = false;
    while (this.clock >= 1) {
      if (this.now - this.sure >= REACH) { this.stats.waits++; this.stuck = true; this.clock = Math.min(this.clock, 1); break; }
      this.clock -= 1;
      this.ticks();
    }
  }
  ticks() {
    // the list may be further than we are, after a sleep: what was not pressed there is past
    if (this.next < this.now) this.next = this.sentTo = this.now;
    // + 0, for the list knows no -0
    for (; this.next <= this.now + this.delay; this.next++) { const [held, x, y] = this.read(); this.mine.set(this.next, [held >>> 0, Math.fround(x) + 0, Math.fround(y) + 0]); }
    this.plays(this.now++, true);
    if (this.next - this.sentTo >= this.each) this.tells();
  }
  tells() {
    const from = Math.max(this.sentTo, this.next - MOST_PRESSES), w = new Writer(PRESSES).u32(from).u8(this.next - from);
    for (let k = from; k < this.next; k++) writePress(w, this.mine.get(k) ?? NONE);
    this.sentTo = this.next;
    for (const k of this.mine.keys()) if (k < this.base) this.mine.delete(k);
    this.sends(w);
  }

  // ---- the game
  /** What is sure of a step, or else: one's own presses, and the others go on holding what they hold. */
  turn(k) {
    if (k < this.sure) return this.list[k - this.base];
    return { seats: this.last.map((s, seat) => (seat === this.seat ? this.mine.get(k) ?? NONE : s && [s[0], 0, 0])), told: [] };
  }
  plays(k, fresh = false) { const turn = this.turn(k); if (k >= this.sure) this.used.set(k, turn); else this.used.delete(k); this.game.step(turn, k, fresh); }
  settles() {
    const t = performance.now(), { sure } = this;
    let wrong = sure > this.now;
    for (let k = this.base; k < Math.min(sure, this.now); k++) {
      const was = this.used.get(k);
      if (!was) continue;                             // it was sure already when it was played
      if (same(was, this.list[k - this.base])) this.used.delete(k); else { wrong = true; break; }
    }
    const marks = Math.floor(sure / MARK) > Math.floor(this.base / MARK);
    if (!wrong && !marks && this.list.length < LONG) return;
    const { now } = this;
    this.game.back(this.kept);
    for (let k = this.base; k < sure; k++) {
      this.game.step(this.list[k - this.base], k, k >= now && this.running);
      this.used.delete(k);
      // whoever comes later has no need to tell of the time before
      if ((k + 1) % MARK === 0 && k + 1 > (this.behind ?? 0)) this.marks(k + 1);
    }
    this.game.drop(this.kept);
    this.kept = this.game.keep();
    this.base = sure; this.list = [];
    this.now = Math.max(now, sure);
    for (let k = sure; k < now; k++) this.plays(k);
    if (wrong && now > sure) { const s = this.stats; s.fixes++; s.deepest = Math.max(s.deepest, now - sure); s.ms.push(performance.now() - t); if (s.ms.length > 600) s.ms.shift(); }
  }
  marks(k) {
    this.stats.marks++;
    const whole = k % WHOLE === 0 ? this.game.whole?.() : null;
    if (whole?.length) {
      if (whole.length > MOST_WHOLE && !this.stats.whole) this.say('large', whole.length);
      this.stats.whole = whole.length;
      this.whole = { k, whole };
      this.sends(new Writer(MARKED).u32(k).u32(sum(whole)).u32(whole.length));
      return;
    }
    const kept = this.game.keep();
    this.sends(new Writer(MARKED).u32(k).u32(this.game.mark(kept)).u32(0));
    this.game.drop(kept);
  }
  /** Somebody will come later, and begins with this. */
  gives(k) {
    if (this.whole?.k !== k) return;
    const { whole } = this.whole;
    for (let at = 0; at < whole.length; at += PIECE) this.sends(new Writer(PART).u32(k).bytes(whole.subarray(at, at + PIECE)));
  }
}
const same = (a, b) => !a.told.length && !b.told.length && a.seats.every((s, k) => { const t = b.seats[k]; return s && t ? s[0] === t[0] && s[1] === t[1] && s[2] === t[2] : !s === !t; });
