// The timekeeper of a game for many: it takes what everybody presses and puts it into one list, step by step, the same for all. It knows nothing of the
// game, so one serves them all. No clock, no connection and nothing of Node in here: whoever runs it says how much time went by.
//   const keeper = new Timekeeper({ seed, many, build });
//   const guest = keeper.comes({ send(bytes), close() });      for each connection; then guest.receive(bytes), and guest.leaves() at its end
//   keeper.tells('lift 3');                                     from the house around the game, never from a player: the game gets it with the next step
//   keeper.advance(seconds);                                    often, some sixty times a second
import { APART, HELLO, MARK, MARKED, MOST_PRESSES, MOST_SEATS, MOST_TEXT, MOST_TOLD, NO, NONE, PRESSES, Reader, STEPS, TURNS, VERSION, WELCOME, Writer, nobody, readPress, writeTurn } from '../web/turns.js';

/** Who has pressed nothing for so many steps has gone, until something comes again. */
const SILENT = 180;
/** So many steps ahead of time somebody may press, and so many messages one may send in a second. */
const AHEAD = 240, MOST_MESSAGES = 200;
/** So many steps the machines have to say what game they have. */
const PATIENCE = 300;
/** Steps in one message to somebody who gets the list from its beginning. */
const PART = 3600;
/** So many bytes the list may have for somebody to come in: it goes out in one go. */
const MOST_LIST = 24e6;

export class Timekeeper {
  /** `build`: a text that says which game it is; who has another one isn't let in. Without it the first one who comes says it. `each`: so many steps go in one message. `most`: when the list has more
   *  bytes than this, nobody comes in any more. */
  constructor({ seed, many, build, each = 3, most = MOST_LIST }) {
    if (!(Number.isInteger(many) && many >= 1 && many <= MOST_SEATS)) throw new RangeError(`a game has 1 to ${MOST_SEATS} seats, and not ${many}`);
    Object.assign(this, { seed: BigInt.asUintN(64, BigInt(seed)), many, build, each, most });
    this.seats = Array.from({ length: many }, () => ({ who: null, guest: null, left: 0 }));
    this.guests = new Set();
    this.now = 0; this.clock = 0; this.last = nobody(many);
    this.list = []; this.long = 0;              // every turn so far, written: whoever comes later plays them all
    this.sent = 0; this.house = []; this.marks = new Map();
    this.stats = { late: 0, bad: 0, apart: 0, bytes: 0 };
  }
  /** Something that the game is told in the next step. False when it can't be: too long, or too much for one second. */
  tells(text) {
    if (new TextEncoder().encode(text).length > MOST_TEXT || this.house.length >= MOST_TOLD * STEPS) return false;
    this.house.push(text);
    return true;
  }
  comes(line) {
    const guest = { line, seat: null, queue: new Map(), newest: -1, held: 0, late: null, heard: 0, messages: 0, over: false,
      receive: (bytes) => this.receive(guest, bytes), leaves: () => this.leaves(guest) };
    this.guests.add(guest);
    return guest;
  }
  leaves(guest) {
    if (guest.over) return;
    guest.over = true;
    this.guests.delete(guest);
    if (guest.seat !== null) { const seat = this.seats[guest.seat]; seat.guest = null; seat.left = this.now; }
  }
  /** Sends somebody away and says why. */
  refuses(guest, why) { guest.line.send(new Writer(NO).text(why).done()); this.leaves(guest); guest.line.close(); }
  /** One's own seat again, or one that nobody had, or the one that was left first. */
  seatFor(who) {
    const free = this.seats.map((s, k) => ({ ...s, k })).filter((s) => !s.guest);
    return (free.find((s) => who && s.who === who) ?? free.find((s) => s.who === null) ?? free.sort((a, b) => a.left - b.left)[0])?.k ?? null;
  }
  receive(guest, bytes) {
    if (guest.over) return;
    if (++guest.messages > MOST_MESSAGES) { this.stats.bad++; this.refuses(guest, 'too many messages'); return; }
    try {
      const r = new Reader(bytes), what = r.u8();
      if (what === HELLO && guest.seat === null) this.greets(guest, r);
      else if (what === PRESSES && guest.seat !== null) this.takes(guest, r);
      else if (what === MARKED && guest.seat !== null) this.compares(guest, r.u32(), r.u32());
      else throw new RangeError('not now');
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      this.stats.bad++;
      this.refuses(guest, 'a message that nobody can read');
    }
  }
  greets(guest, r) {
    if (r.u8() !== VERSION) return this.refuses(guest, 'another version of the engine');
    const build = r.text(MOST_TEXT), who = r.text(64);
    this.build ??= build;
    if (build !== this.build) return this.refuses(guest, 'another version of the game');
    if (this.long > this.most) return this.refuses(guest, 'the game has gone on for too long for anybody to come in');
    // the same one again: the old connection may not know yet that it is dead
    const old = who && this.seats.find((s) => s.guest && s.who === who)?.guest;
    if (old) this.refuses(old, 'you play somewhere else now');
    const k = this.seatFor(who);
    if (k === null) return this.refuses(guest, 'all seats are taken');
    this.seats[k] = { who: who || null, guest, left: 0 };
    guest.seat = k; guest.heard = this.now; guest.newest = this.now - 1;
    guest.line.send(new Writer(WELCOME).u8(VERSION).u8(k).u8(this.many).u8(this.each).u64(this.seed).u32(this.sent).done());
    for (let at = 0; at < this.sent; at += PART) this.sends(guest, at, Math.min(this.sent, at + PART));
    return undefined;
  }
  sends(guest, from, to) {
    const w = new Writer(TURNS).u32(guest.newest + 1).u32(from).u16(to - from);
    for (let k = from; k < to; k++) w.bytes(this.list[k]);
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
    if (this.now % STEPS === 0) for (const g of this.guests) g.messages = 0;
    if (this.now % this.each === 0) {
      for (const g of [...this.guests]) if (g.seat !== null) this.sends(g, this.sent, this.now);
      this.sent = this.now;
    }
    for (const [at, said] of this.marks) if (this.now - at > PATIENCE) this.judges(at, said);
  }
  /** Each machine tells one number for its game after so many steps. Most of them are right, and the others are told that they are apart. */
  compares(guest, at, mark) {
    if (at % MARK || at > this.now || at + PATIENCE < this.now) return;
    if (!this.marks.has(at)) this.marks.set(at, new Map());
    const said = this.marks.get(at);
    said.set(guest, mark);
    if (this.seats.every((s) => !s.guest || said.has(s.guest))) this.judges(at, said);
  }
  judges(at, said) {
    this.marks.delete(at);
    const votes = new Map();
    for (const mark of said.values()) votes.set(mark, (votes.get(mark) ?? 0) + 1);
    if (votes.size < 2) return;
    // of two that differ nobody knows who is right: whoever has the lower seat
    const most = Math.max(...votes.values()), right = [...said].filter(([, m]) => votes.get(m) === most).sort(([a], [b]) => a.seat - b.seat)[0][1];
    for (const [guest, mark] of said) if (mark !== right && !guest.over) { this.stats.apart++; guest.line.send(new Writer(APART).u32(at).done()); }
  }
}
