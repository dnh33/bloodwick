// A game for many without a server: the timekeeper runs on the machine of one of the players, the host, and the others have a line straight to it. When the
// host goes, another player's machine takes the timekeeper over and the game goes on. Nothing in here knows of a page or of how the lines are made (lines.js).
//   lines: { me, calls(print), answers(known) } as in lines.js. A line has { print, send(bytes), close(), hears, ends, most }
//   begins({ send, say }): the game's side, a Many. Gives { receive(bytes), many }
//   say(what, more): 'in' seat; 'here' everybody who is there; 'lost' the host is silent and somebody looks for a way on; 'back'; 'hosts' this machine is the host
//         now; 'moved' another one is; 'no' why: it is over here
// For the host: hosts({ seed, many }). For a guest: joins(line). For every line that opens: adds(line). Some hundred times a second: advance(seconds, asleep).
//
// Who may do what: a guest only ever sends presses, and who it is the host reads from its certificate. The host says what is right, for it runs the
// timekeeper: a host with a changed program can cheat. The one that takes over is chosen by the host, and the others go there only when they lost the host.
import { readKnown, writeKnown } from './codes.js';
import { Timekeeper } from './timekeeper.js';
import { HELLO, MOST_SEATS, MOST_TEXT, MOST_WHOLE, NO, Reader, TURNS, VERSION, WELCOME, Writer, nobody, readTurn } from './turns.js';

/** What the first byte of a message beside the timekeeper's says. */
const ROSTER = 32, SIGNAL = 33, ASKS = 34, HEARS = 35, HOSTS = 36, MOVED = 37, BYE = 38;
/** After so many seconds without a word the host is lost, and after so many more it is over here. */
const LOSES = 4, GIVES_UP = 12;
/** A line on which something came in the last so many seconds is a good one: the host sends twenty times a second. */
const GOOD = 1.5;
/** So long those are asked who may still hear the host, until whoever is to take over does it. */
const LISTENS = 2;
/** Messages and bytes that a guest may send in a second, and so many seconds of them at once: after a line stood still all of it comes together. */
const MESSAGES = 200, BYTES = 1 << 19, HEAP = 15;
/** The list that whoever comes gets may be so long, a seat is kept for so many steps, and a message of the host may have so many bytes. */
const LIST = 8e6, KEEPS = 3600, LONGEST = 16e6;
/** So many seconds between two welcomes, or two tries to reach the same one: the host's list is long, and somebody could ask for it all the time. */
const REST = 3, WELCOMES = 10, TRIES = 20;
/** The host sends everything to each of them, over a line as homes have it. */
export const SEATS = 8;
const putPrint = (w, p) => w.bytes(Uint8Array.from(p.match(/../g), (x) => parseInt(x, 16)));
const readPrint = (r) => [...r.bytes(32)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** What a guest keeps of the timekeeper's list, so that it could be the timekeeper itself: the last whole game, and every turn since. */
export class Follower {
  constructor() { this.last = null; }
  hears(bytes) {
    const r = new Reader(bytes), what = r.u8();
    if (what === WELCOME) {
      r.u8(); r.u8();
      const many = r.u8(), each = r.u8(), seed = r.u64();
      r.u32();
      Object.assign(this, { many, each, seed, from: r.u32(), list: [], long: 0, held: null, whole: null, last: nobody(many).seats });
      if (this.from) { this.last = this.held = readTurn(r, this.last).seats; this.whole = r.rest(); }
    } else if (what === TURNS && this.last) {
      r.u32();
      const from = r.u32(), n = r.u16();
      if (from !== this.from + this.list.length) throw new RangeError('a gap');
      for (let k = 0; k < n; k++) { const at = r.n; this.last = readTurn(r, this.last).seats; this.list.push(bytes.subarray(at, r.n)); this.long += r.n - at; }
    }
  }
  /** This machine has the whole game after step `k`, so nothing before it is needed any more. */
  shrinks({ k, whole }) {
    if (!this.last || k <= this.from || k > this.from + this.list.length || whole.length > MOST_WHOLE) return;
    let held = this.held ?? nobody(this.many).seats;
    for (const b of this.list.splice(0, k - this.from)) { held = readTurn(new Reader(b), held).seats; this.long -= b.length; }
    Object.assign(this, { from: k, held, whole });
  }
}

export class Direct {
  constructor({ lines, begins, say = () => {} }) {
    Object.assign(this, { lines, begins, say, me: lines.me, peers: new Map(), dials: new Map(), known: new Set(), away: new Set(), heirs: new Set() });
    this.time = 0; this.slept = this.alone = -Infinity;
    this.keeper = null; this.host = null; this.heir = null; this.before = null; this.waited = null; this.roster = []; this.told = '';
    this.losing = null; this.follower = null; this.votes = new Map(); this.over = false;
  }
  get hosting() { return !!this.keeper; }

  // ---- the beginning
  hosts({ seed, many }) {
    this.keeper = new Timekeeper({ seed, many: Math.min(many, SEATS), keeps: KEEPS, most: LIST, messages: MESSAGES * HEAP });
    this.host = this.me;
    this.sits();
    this.plays();
  }
  joins(line) { this.host = line.print; this.adds(line); this.follower = new Follower(); this.plays(); }
  plays() {
    this.game = this.begins({ send: (b) => this.sends(b), say: (what, more) => { if (what === 'ready') this.say('in', more); else if (what === 'no') this.ends(more); else this.say(what, more); } });
  }
  /** The game on this machine has a seat like all others, only without a line. */
  sits() {
    const guest = this.own = this.keeper.comes({ send: (b) => queueMicrotask(() => { if (this.own === guest && !this.over) this.hears(b); }), close() {} }, { who: this.me, trusted: true });
  }
  sends(bytes) {
    if (this.over) return;
    // until the welcome comes the game still counts its steps as with the last host, and a timekeeper takes no presses from far ahead
    if (bytes[0] === HELLO) { this.hello = bytes; this.greeted = this.time; } else if (!this.welcome) return;
    if (this.keeper) this.own.receive(bytes); else this.peers.get(this.host)?.line.send(bytes);
  }
  hears(bytes) {
    if (!this.keeper) this.follower.hears(bytes);
    if (bytes[0] === WELCOME) this.welcome = true;
    this.game.receive(bytes);
    const whole = this.game.many.whole;
    if (whole && whole !== this.seen && !this.keeper) this.follower?.shrinks(this.seen = whole);
  }

  // ---- the lines
  adds(line) {
    const { print } = line;
    if (this.over || print === this.me || this.away.has(print) || (this.peers.size >= 2 * MOST_SEATS && !this.peers.has(print))) { line.close(); return; }
    const old = this.peers.get(print);
    if (old) { this.peers.delete(print); old.guest?.leaves(); old.line.close(); }
    const peer = { print, line, guest: null, silent: 0, messages: 0, bytes: 0, welcomed: -REST, welcomes: 0, told: '', bye: false, moved: -REST };
    this.peers.set(print, peer);
    this.known.add(print);
    this.dials.delete(print);
    line.hears = (b) => this.gets(peer, b);
    line.stirs = () => { peer.silent = 0; };
    line.ends = () => { peer.guest?.leaves(); if (this.peers.get(print) === peer) this.peers.delete(print); };
    if (print === this.host) { line.most = LONGEST; if (this.hello) this.greets(); }
  }
  /** Asks the host for a seat, also again after the line was away. */
  greets() { this.welcome = false; this.greeted = this.time; this.follower = new Follower(); this.peers.get(this.host)?.line.send(this.hello); }
  gets(peer, bytes) {
    if (this.over || this.peers.get(peer.print) !== peer) return;
    peer.silent = 0;
    // what the host sends is as long as the game wants it
    if (peer.print !== this.host && (++peer.messages > MESSAGES * HEAP || (peer.bytes += bytes.length) > BYTES * HEAP)) { this.drops(peer, 'too many messages'); return; }
    const what = bytes[0], fromHost = what >= WELCOME && what < ROSTER;
    if (what >= ROSTER) { try { this.reads(peer, what, new Reader(bytes.subarray(1))); } catch (e) { if (!(e instanceof RangeError)) throw e; this.drops(peer, 'a message that nobody can read'); } return; }
    if (fromHost) {
      if (peer.print === this.host) {
        if (what !== WELCOME && what !== NO && !this.welcome) return;
        try { this.hears(bytes); } catch (e) { if (!(e instanceof RangeError)) throw e; this.ends('the host sends what nobody can read'); }
        return;
      }
      // It doesn't know yet that the game went on without it.
      if (this.time - peer.moved >= 1) { peer.moved = this.time; peer.line.send(putPrint(new Writer(MOVED), this.host).done()); }
      if (this.keeper && peer.print === this.before) this.waited ??= this.time;
      return;
    }
    if (!this.keeper) return;
    if (what === HELLO) this.welcomes(peer, bytes); else peer.guest?.receive(bytes);
  }
  welcomes(peer, bytes) {
    if (this.time - peer.welcomed < REST) return;     // whoever hears nothing asks again
    if (++peer.welcomes > WELCOMES) { this.drops(peer, 'too many messages'); return; }
    peer.welcomed = this.time;
    peer.guest?.leaves();
    peer.guest = this.keeper.comes({ send: (b) => peer.line.send(b), close: () => peer.line.close() }, { who: peer.print });
    peer.told = '';
    peer.guest.receive(bytes);
  }
  drops(peer, why) {
    if (this.keeper) peer.line.send(new Writer(NO).text(why).done());
    peer.guest?.leaves();
    peer.line.close();
    if (this.peers.get(peer.print) === peer) this.peers.delete(peer.print);
  }
  /** The host sends somebody away, who can't come back with the same browser window. */
  sendsAway(print) { if (!this.keeper || print === this.me) return; this.away.add(print); const peer = this.peers.get(print); if (peer) this.drops(peer, 'the host has sent you away'); }

  // ---- what the machines say to each other beside the game
  reads(peer, what, r) {
    if (what === ROSTER) {
      if (peer.print !== this.host) return;
      const n = r.u8(), all = [];
      if (n > MOST_SEATS) throw new RangeError('too many');
      for (let k = 0; k < n; k++) all.push({ print: readPrint(r), seat: r.u8() });
      const heir = r.u8();
      this.roster = all; this.heir = all[heir]?.print ?? null;
      for (const { print } of all) this.known.add(print);
      this.shows();
    } else if (what === SIGNAL) {
      const to = readPrint(r), from = readPrint(r), answers = r.u8() === 1;
      if (r.b.length > MOST_TEXT) throw new RangeError('too long');
      if (to !== this.me) {                           // passed on once, and only for whoever it came from
        const other = this.peers.get(to);
        if (from === peer.print && other) other.line.send(new Writer(SIGNAL).bytes(r.b).done());
        return;
      }
      const [known] = readKnown(r);
      // whatever stands beside it, only the one with this certificate can use it
      if (known?.print !== from) throw new RangeError('of somebody else');
      if (!this.known.has(from) || this.away.has(from)) return;
      if (answers) this.dials.get(from)?.one?.answered(known).catch(() => {}); else this.answers(from, known, peer);
    } else if (what === ASKS) {
      const host = readPrint(r), it = this.peers.get(host), yes = this.host === host && (this.host === this.me || (it && !it.bye && it.silent < GOOD));
      peer.line.send(putPrint(new Writer(HEARS).u8(yes ? 1 : 0), host).done());
    } else if (what === HEARS) {
      const yes = r.u8() === 1;
      if (this.losing && readPrint(r) === this.host) this.losing.said.set(peer.print, yes);
    } else if (what === HOSTS) {
      if (this.keeper || peer.print !== this.heir || readPrint(r) !== this.host) return;
      const it = this.peers.get(this.host);
      if (this.losing || !it || it.bye || it.silent > GOOD) this.goesTo(peer.print);
    } else if (what === MOVED) this.hearsOfMove(peer, readPrint(r));
    else if (what === BYE) {
      peer.bye = true;
      // nobody has to keep a seat for whoever says goodbye
      if (peer.guest) { const seat = this.keeper?.seats[peer.guest.seat]; peer.guest.leaves(); if (seat) seat.came = seat.left; }
      if (peer.print !== this.host) peer.line.close();
    } else throw new RangeError('what is that');
  }
  /** A line to somebody through `via`, whom both have one to. */
  async dialsTo(print, via) {
    if (this.dials.has(print) || !via) return;
    const dial = { at: this.time };
    this.dials.set(print, dial);
    try {
      const one = dial.one = await this.lines.calls(print);
      if (this.over || this.dials.get(print) !== dial) { one.drop(); return; }
      one.open.then((line) => { if (this.over) line.close(); else this.adds(line); });
      via.line.send(writeKnown(putPrint(putPrint(new Writer(SIGNAL), print), this.me).u8(0), [one.known]).done());
    } catch { /* then the next time */ }
  }
  async answers(from, known, via) {
    const had = this.dials.get(from);
    if (had && this.time - had.at < REST) return;
    had?.one?.drop();
    const dial = { at: this.time };
    this.dials.set(from, dial);
    try {
      const one = dial.one = await this.lines.answers(known);
      if (this.over || this.dials.get(from) !== dial) { one.drop(); return; }
      one.open.then((line) => { if (this.over) line.close(); else this.adds(line); });
      via.line.send(writeKnown(putPrint(putPrint(new Writer(SIGNAL), from), this.me).u8(1), [one.known]).done());
    } catch { /* they try again */ }
  }

  // ---- time
  /** `asleep`: so many seconds this machine stood still, as with its lid shut. */
  advance(seconds, asleep = seconds) {
    if (this.over || !this.host) return;
    // only what somebody could have heard counts as silence
    const awake = Math.min(seconds, 0.25);
    this.time += awake;
    if (asleep > LOSES) this.slept = this.time;
    for (const p of this.peers.values()) { p.silent += awake; p.messages = Math.max(0, p.messages - awake * MESSAGES); p.bytes = Math.max(0, p.bytes - awake * BYTES); }
    for (const [print, d] of this.dials) if (this.time - d.at > TRIES) { d.one?.drop(); this.dials.delete(print); }
    if (this.keeper) { this.keeper.advance(seconds); this.rolls(); } else this.watches();
  }
  /** The host says who is there and who takes over, whenever that is new. */
  rolls() {
    const seats = this.keeper.seats.map((s, seat) => ({ print: s.guest ? s.who : null, seat, since: s.guest?.since })).filter((s) => s.print);
    const good = (print) => { const p = this.peers.get(print); return p?.guest && !p.guest.over && p.silent < GOOD; };
    // they must have been silent before they can have gone on without this machine
    const guests = [...this.peers.values()].filter((p) => p.guest);
    if (guests.length && guests.every((p) => p.silent > LOSES - 1)) this.alone = this.time;
    if (!good(this.heir)) this.heir = seats.filter((s) => good(s.print)).sort((a, b) => a.since - b.since)[0]?.print ?? null;
    if (this.heir) this.heirs.add(this.heir);
    const text = `${seats.map((s) => `${s.print}${s.seat}`)} ${this.heir}`;
    if (text !== this.told) {
      this.told = text; this.roster = seats.map(({ print, seat }) => ({ print, seat }));
      this.shows();
    }
    for (const p of this.peers.values()) {
      if (!p.guest || p.guest.over || p.told === text) continue;
      p.told = text;
      const w = new Writer(ROSTER).u8(this.roster.length);
      for (const s of this.roster) putPrint(w, s.print).u8(s.seat);
      p.line.send(w.u8(this.heir ? this.roster.findIndex((s) => s.print === this.heir) : 255).done());
    }
    // Those who don't know yet who has taken over hear it again. And an old host that is there after all, and stays one, has its game back when nobody came here.
    if (this.before && this.time - this.since < TRIES && this.time - this.hosted >= 1) {
      this.hosted = this.time;
      for (const p of this.peers.values()) if (!p.guest && p.print !== this.before) p.line.send(putPrint(new Writer(HOSTS), this.before).done());
    }
    if (this.waited !== null && this.time - this.waited > LISTENS) {
      this.waited = null;
      const old = this.peers.get(this.before);
      if (old && !old.guest && old.silent < GOOD && seats.length === 1) this.goesTo(this.before);
    }
  }
  shows() { this.say('here', this.roster.map(({ print, seat }) => ({ print, seat, me: print === this.me, host: print === this.host }))); }

  // ---- when the host is gone
  watches() {
    const it = this.peers.get(this.host), lost = !it || it.bye || it.silent > LOSES;
    if (!lost) {
      if (this.losing) { this.losing = null; this.say('back'); }
      if (!this.welcome && this.time - this.greeted > 10) this.greets();
      // a line to whoever takes over is there before it is needed
      if (this.heir && this.heir !== this.me && !this.peers.has(this.heir)) this.dialsTo(this.heir, it);
      for (const p of this.peers.values()) if (p !== it && p.print !== this.heir && this.me !== this.heir && !this.roster.some((s) => s.print === p.print)) p.line.close();
      return;
    }
    if (!this.losing) { this.losing = { since: this.time, asked: -1, said: new Map() }; this.say('lost'); }
    const { since, asked, said } = this.losing, gone = this.time - since, heirs = this.heir === this.me;
    const others = [...this.peers.values()].filter((p) => p !== it && !p.bye && (heirs || p.print === this.heir)), yes = others.filter((p) => said.get(p.print) === true), no = others.filter((p) => said.get(p.print) === false);
    if (this.time - asked >= 0.5) { this.losing.asked = this.time; for (const p of others) p.line.send(putPrint(new Writer(ASKS), this.host).done()); }
    // Somebody still hears the host: then only this line is cut, and a new one goes through them.
    if (yes.length) this.dialsTo(this.host, yes[0]);
    if (heirs && this.follower.last && (gone > GIVES_UP ? no.length >= yes.length : !yes.length && (no.length === others.length || gone > LISTENS))) this.takesOver();
    else if (gone > GIVES_UP) this.ends(yes.length ? 'the line to the host is gone' : 'the host has gone, and nobody could go on with the game');
  }
  takesOver() {
    const { seed, many, each, from, list, whole, held, last } = this.follower, sat = Array(many).fill(null);
    for (const { print, seat } of this.roster) if (!this.peers.get(print)?.bye) sat[seat] = print;
    sat.length = many;                                // whatever numbers the last host has told
    this.keeper = new Timekeeper({ seed, many, each, keeps: KEEPS, most: LIST, messages: MESSAGES * HEAP, after: { from, list, whole, held, last, sat } });
    Object.assign(this, { before: this.host, host: this.me, heir: null, losing: null, follower: null, welcome: false, since: this.time, hosted: -1, waited: null, told: '' });
    this.sits();
    this.own.receive(this.hello);
    this.say('hosts');
  }
  goesTo(print) {
    Object.assign(this, { keeper: null, own: null, before: null, waited: null, host: print, heir: null, losing: null });
    for (const p of this.peers.values()) p.guest = null;
    this.votes.clear();
    const peer = this.peers.get(print);
    if (peer) { peer.line.most = LONGEST; peer.silent = 0; peer.bye = false; }
    this.greets();
    this.say('moved');
  }
  /** The others say that they play on with somebody else. A guest could make that up, so the host believes it only when it knows itself that it stood still,
   *  or when all of them were silent for as long as it takes, and then more than half of them say so, and at least two. */
  hearsOfMove(peer, to) {
    if (!this.keeper || !this.heirs.has(to) || !this.peers.has(to)) return;
    this.votes.set(peer.print, { to, at: this.time });
    const guests = this.keeper.seats.filter((s) => s.who && s.who !== this.me && (s.guest || this.keeper.now - s.left < KEEPS)).map((s) => s.who);
    const votes = guests.filter((g) => { const v = this.votes.get(g); return v?.to === to && this.time - v.at < 3; }).length;
    if (this.time - this.slept < TRIES || (this.time - this.alone < TRIES && votes >= 2 && votes * 2 > guests.length)) this.goesTo(to);
  }

  // ---- the end
  /** This player goes. The others hear it at once and don't have to wait. */
  leaves() {
    if (this.over) return;
    for (const p of this.peers.values()) p.line.send(new Writer(BYE).done());
    this.closes();
  }
  closes() {
    this.over = true;
    for (const p of this.peers.values()) p.line.close();
    for (const d of this.dials.values()) d.one?.drop();
    this.peers.clear(); this.keeper = null;
  }
  ends(why) { if (this.over) return; this.closes(); this.say('no', why); }
}
