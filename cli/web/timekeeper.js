// The timekeeper of a game for many: it takes what everybody presses and puts it into one list, step by step, the same for all. It knows nothing of the
// game, so one serves them all. No clock, no connection and nothing of Node in here: whoever runs it says how much time went by.
//   const keeper = new Timekeeper({ seed, many, build });
//   const guest = keeper.comes({ send(bytes), close() });      for each connection; then guest.receive(bytes), and guest.leaves() at its end
//   keeper.tells('lift 3');                                     from the house around the game, never from a player: the game gets it with the next step
//   keeper.advance(seconds);                                    often, some sixty times a second
import { APART, GIVE, HELLO, MARK, MARKED, MOST_PRESSES, MOST_SEATS, MOST_TEXT, MOST_TOLD, MOST_WHOLE, NO, NONE, PART, PIECE, PRESSES, Reader, STEPS, TURNS, VERSION, WELCOME, WHOLE, Writer, nobody, readPress, sum, writeTurn } from './turns.js';

/** Whoever sat somewhere for so many steps has the seat kept: else one could take them all by coming again and again. */
const SAT = 600;
/** Who has pressed nothing for so many steps has gone, until something comes again. */
const SILENT = 180;
/** So many steps ahead of time somebody may press, and so many messages one may send in a second. */
const AHEAD = 240;
export const MOST_MESSAGES = 200;
/** So many steps the machines have to say what game they have. */
const PATIENCE = 300;
/** So many steps those who are asked for the whole game have to give it. */
const ANSWERS = 1200;
/** Whoever is apart gets the right game again, but not more often: a machine that reckons otherwise would be apart at once. */
const MENDED = 3600;
/** Steps in one message to somebody who gets a long list. */
const MANY = 3600;
/** So many bytes the list may have for somebody to come in: it goes out in one go. */
const MOST_LIST = 24e6;

export class Timekeeper {
  /** `build`: a text that says which game it is; who has another one isn't let in. Without it the first one who comes says it. `each`: so many steps go in one message, a part of 60 without a rest. `most`: when the list has more
   *  bytes than this, nobody comes in any more. `keeps`: for so many steps a seat that was left is only for whoever comes with the same secret, when they
   *  sat there for a while and others still play. `after`: it goes on where another timekeeper left off, from what a Follower has: see direct.js.
   *  `messages`: so many one may send in a second. `bars(guest, who)`: asked before somebody gets a seat; a text that it gives is why they get none. */
  constructor({ seed, many, build, each = 3, most = MOST_LIST, keeps = 0, messages = MOST_MESSAGES, after = null, bars = () => null }) {
    if (!(Number.isInteger(many) && many >= 1 && many <= MOST_SEATS)) throw new RangeError(`a game has 1 to ${MOST_SEATS} seats, and not ${many}`);
    if (!(Number.isInteger(each) && each >= 1 && MARK % each === 0)) throw new RangeError(`${MARK} steps can't be sent ${each} at a time`);
    Object.assign(this, { seed: BigInt.asUintN(64, BigInt(seed)), many, build, each, most, keeps, messages, bars });
    this.seats = Array.from({ length: many }, () => ({ who: null, guest: null, came: 0, left: 0 }));
    this.guests = new Set();
    this.now = 0; this.clock = 0; this.last = nobody(many);
    // Every turn since step `from`, written, and the whole game before it. Whoever comes later begins there and plays the turns. Until there is a whole
    // game, and for a game that gives none, that is the beginning.
    this.list = []; this.long = 0; this.from = 0; this.whole = null; this.held = null;
    this.seen = new Map();       // what was pressed last before such a step
    this.asked = null;           // whom the timekeeper has asked for the whole game, and what has come of it
    this.sent = 0; this.house = []; this.marks = new Map(); this.judged = new Set();
    this.stats = { late: 0, bad: 0, apart: 0, bytes: 0, wholes: 0 };
    if (after) {
      const { from, list, whole, held, last, sat } = after;
      Object.assign(this, { from, list: [...list], whole, held, last: { seats: last, told: [] }, long: list.reduce((n, b) => n + b.length, 0), now: from + list.length, sent: from + list.length });
      // whoever sat there has the seat kept as after a break
      sat.forEach((who, k) => { if (who) this.seats[k] = { who, guest: null, came: this.now - SAT, left: this.now }; });
    }
  }
  /** Something that the game is told in the next step. False when it can't be: too long, or too much for one second. */
  tells(text) {
    if (new TextEncoder().encode(text).length > MOST_TEXT || this.house.length >= MOST_TOLD * STEPS) return false;
    this.house.push(text);
    return true;
  }
  /** `who`: whoever brings the line knows who it is, and what somebody says of it counts for nothing. `trusted`: this machine's game is the right one,
   *  whatever the others say, for it is the timekeeper's own. */
  comes(line, { who = null, trusted = false } = {}) {
    const guest = { line, who, trusted, seat: null, queue: new Map(), newest: -1, held: 0, late: null, heard: 0, messages: 0, over: false, mended: -MENDED,
      receive: (bytes) => this.receive(guest, bytes), leaves: () => this.leaves(guest) };
    this.guests.add(guest);
    return guest;
  }
  leaves(guest) {
    if (guest.over) return;
    guest.over = true;
    this.guests.delete(guest);
    if (guest.seat !== null) { const seat = this.seats[guest.seat]; seat.guest = null; seat.left = this.now; }
    if (this.asked?.of.delete(guest)) this.gathers();
  }
  /** Sends somebody away and says why. */
  refuses(guest, why) { guest.line.send(new Writer(NO).text(why).done()); this.leaves(guest); guest.line.close(); }
  /** One's own seat again, or one that nobody had, or the one that was left first. */
  seatFor(who) {
    const alone = !this.seats.some((s) => s.guest), kept = (s) => !alone && s.left - s.came >= SAT && this.now - s.left < this.keeps;
    const free = this.seats.map((s, k) => ({ ...s, k })).filter((s) => !s.guest);
    return (free.find((s) => who && s.who === who) ?? free.find((s) => s.who === null) ?? free.filter((s) => !kept(s)).sort((a, b) => a.left - b.left)[0])?.k ?? null;
  }
  receive(guest, bytes) {
    if (guest.over) return;
    if (++guest.messages > this.messages) { this.stats.bad++; this.refuses(guest, 'too many messages'); return; }
    try {
      const r = new Reader(bytes), what = r.u8();
      if (what === HELLO && guest.seat === null) this.greets(guest, r);
      else if (what === PRESSES && guest.seat !== null) this.takes(guest, r);
      else if (what === MARKED && guest.seat !== null) this.compares(guest, r.u32(), r.u32(), r.u32());
      else if (what === PART && guest.seat !== null) this.gets(guest, r);
      else throw new RangeError('not now');
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      this.stats.bad++;
      this.refuses(guest, 'a message that nobody can read');
    }
  }
  greets(guest, r) {
    if (r.u8() !== VERSION) return this.refuses(guest, 'another version of the engine');
    const build = r.text(MOST_TEXT), said = r.text(64), who = guest.who ?? said;
    this.build ??= build;
    if (build !== this.build) return this.refuses(guest, 'another version of the game');
    // whoever sat here when it was taken over isn't new
    const knows = guest.trusted || (guest.who && this.seats.some((s) => s.who === guest.who));
    if (this.long > this.most && !knows) return this.refuses(guest, 'the game has gone on for too long for anybody to come in');
    const why = this.bars(guest, who);
    if (why) return this.refuses(guest, why);
    // the same one again: the old connection may not know yet that it is dead
    const old = who && this.seats.find((s) => s.guest && s.who === who)?.guest;
    if (old) this.refuses(old, 'you play somewhere else now');
    const k = this.seatFor(who);
    if (k === null) return this.refuses(guest, 'all seats are taken');
    this.seats[k] = { who: who || null, guest, came: who && this.seats[k].who === who ? this.seats[k].came : this.now, left: 0 };
    guest.seat = k; guest.since = this.now; guest.heard = this.now; guest.newest = this.now - 1;
    this.welcomes(guest);
    return undefined;
  }
  /** The game as it is: the last whole one, and all turns since. */
  welcomes(guest) {
    const w = new Writer(WELCOME).u8(VERSION).u8(guest.seat).u8(this.many).u8(this.each).u64(this.seed).u32(this.sent).u32(this.from);
    if (this.whole) { writeTurn(w, { seats: this.held, told: [] }, nobody(this.many).seats); w.bytes(this.whole); }
    this.stats.bytes += w.n;
    guest.line.send(w.done());
    for (let at = this.from; at < this.sent; at += MANY) this.sends(guest, at, Math.min(this.sent, at + MANY));
  }
  sends(guest, from, to) {
    const w = new Writer(TURNS).u32(guest.newest + 1).u32(from).u16(to - from);
    for (let k = from; k < to; k++) w.bytes(this.list[k - this.from]);
    this.stats.bytes += w.n;
    guest.line.send(w.done());
  }
  takes(guest, r) {
    const from = r.u32(), n = r.u8();
    if (n > MOST_PRESSES || from + n > this.now + AHEAD) throw new RangeError('too many');
    for (let k = from; k < from + n; k++) {
      const press = readPress(r);
      if (k <= guest.newest) continue;                // it is known already, or was never his
      guest.newest = k;
      if (k >= this.now) { guest.queue.set(k, press); continue; }
      // Too late for its step: all of it counts in the next one. A key that went down and up meanwhile was still pressed.
      this.stats.late++;
      const late = guest.late ??= [0, 0, 0];
      late[0] |= press[0]; late[1] += press[1]; late[2] += press[2];
      guest.held = press[0];
    }
    if (!r.over) throw new RangeError('too long');
    guest.heard = this.now;
  }
  /** What this one does in the step that ends now. */
  presses(guest) {
    if (!guest || this.now - guest.heard > SILENT) return null;
    const press = guest.queue.get(this.now) ?? [guest.held, 0, 0], late = guest.late ?? NONE;
    guest.queue.delete(this.now); guest.late = null; guest.held = press[0];
    return [(press[0] | late[0]) >>> 0, Math.fround(press[1] + late[1]), Math.fround(press[2] + late[2])];
  }
  advance(seconds) {
    if (!this.seats.some((s) => s.guest)) { this.clock = 0; return; }      // nobody is there, so no time goes by
    this.clock = Math.min(STEPS, this.clock + seconds * STEPS);
    while (this.clock >= 1) { this.clock -= 1; this.closes(); }
  }
  closes() {
    const turn = { seats: this.seats.map((s) => this.presses(s.guest)), told: this.house.splice(0, MOST_TOLD) }, w = new Writer();
    writeTurn(w, turn, this.last.seats);
    this.list.push(w.done()); this.long += w.n;
    this.last = turn;
    this.now += 1;
    if (this.asked && this.asked.at + ANSWERS < this.now) this.asked = null;
    if (this.now % WHOLE === 0) { this.seen.set(this.now, turn.seats); for (const k of this.seen.keys()) if (k < this.now - WHOLE) this.seen.delete(k); }
    if (this.now % STEPS === 0) for (const g of this.guests) g.messages = 0;
    if (this.now % this.each === 0) {
      for (const g of [...this.guests]) if (g.seat !== null) this.sends(g, this.sent, this.now);
      this.sent = this.now;
    }
    for (const [at, said] of this.marks) if (this.now - at > PATIENCE) this.judges(at, said);
  }
  /** Who was there at this step, whether awake or not. */
  there(at) { return this.seats.map((s) => s.guest).filter((g) => g && g.since < at); }
  /** Each machine tells one number for its game after so many steps, once. Whoever has another than more than half of them is told that it is apart. */
  compares(guest, at, mark, long) {
    if (at % MARK || at > this.now || at + PATIENCE < this.now || guest.since >= at || this.judged.has(at)) return;
    if (!this.marks.has(at)) this.marks.set(at, new Map());
    const said = this.marks.get(at);
    if (said.has(guest)) return;
    said.set(guest, `${mark} ${long}`);
    if (this.there(at).every((g) => said.has(g))) this.judges(at, said);
  }
  judges(at, said) {
    this.marks.delete(at);
    this.judged.add(at);
    for (const k of this.judged) if (k + PATIENCE < this.now) this.judged.delete(k);
    const there = this.there(at), votes = new Map();
    for (const g of there) if (said.has(g)) votes.set(said.get(g), [...votes.get(said.get(g)) ?? [], g]);
    // More than half of all who were there, or nobody knows who is right: then all are told, and nobody gets another's game. But where one is trusted only
    // that one counts, and nobody is told anything as long as it says nothing.
    const sure = there.find((g) => g.trusted);
    if (sure && !said.has(sure)) return;
    const [right, guests] = sure ? [said.get(sure), [sure]] : [...votes].find(([, who]) => who.length * 2 > there.length) ?? [];
    if (votes.size > 1) for (const [mark, who] of votes) if (mark !== right) for (const g of who) { this.stats.apart++; g.line.send(new Writer(APART).u32(at).done()); if (right) this.mends(g); }
    if (!right || at % WHOLE) return;
    const long = Number(right.split(' ')[1]);
    if (long > 0 && long <= MOST_WHOLE) this.asks(at, right, long, guests);
  }
  mends(guest) {
    if (!this.whole || this.now - guest.mended < MENDED) return;
    guest.mended = this.now;
    this.welcomes(guest);
  }

  // ---- the whole game, for whoever comes later
  /** Two are asked, others each time: a number can be forged, and a false game would be everybody's who comes later. Only who was there alone is believed alone. */
  asks(at, right, long, guests) {
    const first = at / WHOLE % guests.length, two = [guests[first], guests[(first + 1) % guests.length]];
    this.asked = { at, right, long, held: this.seen.get(at), of: new Map(two.map((g) => [g, { bytes: new Uint8Array(long), n: 0 }])) };
    this.asked.need = this.asked.of.size;
    for (const g of [...this.asked.of.keys()]) g.line.send(new Writer(GIVE).u32(at).done());
  }
  gets(guest, r) {
    const at = r.u32(), got = this.asked?.at === at ? this.asked.of.get(guest) : null, bytes = r.rest();
    if (bytes.length > PIECE) throw new RangeError('too long');
    if (!got || got.n === got.bytes.length) return;       // it was asked long ago
    if (!bytes.length || got.n + bytes.length > got.bytes.length) throw new RangeError('not so much');
    got.bytes.set(bytes, got.n); got.n += bytes.length;
    this.gathers();
  }
  gathers() {
    const { at, right, long, held, of, need } = this.asked, all = [...of.values()];
    if (all.length < need) { this.asked = null; return; }      // one has gone: then the next time
    if (all.some((g) => g.n < long)) return;
    this.asked = null;
    const [one, two = one] = all;
    if (`${sum(one.bytes)} ${long}` !== right || !one.bytes.every((b, k) => b === two.bytes[k])) return;
    this.whole = one.bytes; this.held = held;
    for (const b of this.list.splice(0, at - this.from)) this.long -= b.length;
    this.from = at;
    this.stats.wholes++;
  }
}
