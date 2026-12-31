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
const ROSTER = 32, SIGNAL = 33, ASKS = 34, HEARS = 35, HOSTS = 36, MOVED = 37, BYE = 38, NOBODY = '0'.repeat(64);
/** After so many seconds without a word the host is lost. So many more a way to it is looked for through those who say that they hear it, then whoever is
 *  to take over does it. The others wait longer than that, and then it is over for them. */
const LOSES = 4, SEEKS = 8, GIVES_UP = 20;
/** A line on which something came in the last so many seconds is a good one: the host sends twenty times a second. */
const GOOD = 1.5;
/** So long those are asked who may still hear the host, until whoever is to take over does it. */
const LISTENS = 2;
/** Messages and bytes that a guest may send in a second, and so many seconds of them at once: after a line stood still all of it comes together. */
const MESSAGES = 200, BYTES = 1 << 19, HEAP = 15;
/** The list that whoever comes gets may be so long, a seat is kept for so many steps, and a message of the host may have so many bytes. */
const LIST = 8e6, KEEPS = 3600, LONGEST = 16e6;
/** So many seconds between two welcomes, or two tries to reach the same one: the host's list is long, and somebody could ask for it all the time. */
const REST = 3, WELCOMES = 10, FORGETS = 10, MINUTE = 60, TRIES = 20, DIALS = 12, PASSES = 10, MOST_DIALS = 16;
/** Whoever says that they host has to let this machine in within so many seconds, or a minute while a long message comes, or isn't believed again for a while. And so long somebody may bring in those
 *  who came while they hosted, too. */
const ANSWERS = 12, COMES = 2, FOOLED = 30, BRINGS = 30;
/** When two hosts have a line to each other for so long and no other rule has settled it, the smaller print does. */
const SETTLES = 20;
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
    Object.assign(this, { lines, begins, say, me: lines.me, peers: new Map(), dials: new Map(), known: new Set(), away: new Set(), heirs: new Set(), asks: new Map(), sat: new Set(), fooled: new Map(), split: new Map(), led: new Set(), byes: new Set(), calls: new Map() });
    this.time = 0; this.refused = null; this.slept = this.alone = -Infinity; this.went = 0;
    this.keeper = null; this.host = null; this.heir = null; this.before = null; this.waited = null; this.roster = []; this.told = '';
    this.losing = null; this.follower = null; this.votes = new Map(); this.over = false;
  }
  get hosting() { return !!this.keeper; }

  // ---- the beginning
  hosts({ seed, many }) {
    this.keeper = new Timekeeper({ seed, many: Math.min(many, SEATS), keeps: KEEPS, most: LIST, messages: MESSAGES * HEAP });
    this.host = this.me; this.hosted = -1;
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
    if (bytes[0] === WELCOME) { this.welcome = true; this.refused = null; this.led.add(this.host); }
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
    const peer = { print, line, guest: null, silent: 0, messages: 0, bytes: 0, told: '', bye: false, moved: -REST, passes: 0, hosts: -REST, claims: 0, grows: -COMES };
    this.peers.set(print, peer);
    this.known.add(print); this.byes.delete(print);
    this.dials.delete(print);
    line.hears = (b) => this.gets(peer, b);
    line.stirs = (more) => { peer.silent = 0; if (more) peer.grows = this.time; };
    line.ends = () => { peer.guest?.leaves(); if (this.peers.get(print) === peer) this.peers.delete(print); };
    if (print === this.host) { line.most = LONGEST; if (this.hello) this.greets(); }
  }
  /** Asks the host for a seat, also again after the line was away. What was followed stays until the welcome is there: the new host may go before. */
  greets() { if (this.welcome) this.went = this.time; this.welcome = false; this.greeted = this.time; this.peers.get(this.host)?.line.send(this.hello); }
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
        // One who was never this machine's host can't end its game: then it looks for another way on, and only says so when there is none.
        if (what === NO && !this.welcome && this.follower?.last) { try { this.refused = new Reader(bytes.subarray(1)).text(MOST_TEXT); } catch (e) { if (!(e instanceof RangeError)) throw e; this.refused = 'the host lets nobody in'; } return; }
        try { this.hears(bytes); } catch (e) { if (!(e instanceof RangeError)) throw e; this.ends('the host sends what nobody can read'); }
        return;
      }
      // It doesn't know yet that the game went on without it.
      if (this.time - peer.moved >= 1) { peer.moved = this.time; peer.line.send(putPrint(new Writer(MOVED), this.host).done()); }
      this.unseats(peer);
      return;
    }
    if (!this.keeper) { if (what === HELLO) this.asksGuest(peer); return; }
    if (what === HELLO) this.welcomes(peer, bytes); else peer.guest?.receive(bytes);
  }
  welcomes(peer, bytes) {
    // who it is counts, and not the line: whoever comes again and again gets the list no more often
    const asked = this.asks.get(peer.print) ?? { at: -REST, n: 0 }, rest = this.time - asked.at, weighs = 1 + (this.keeper.long + (this.keeper.whole?.length ?? 0)) / 1e6;
    if (rest < REST) return;                          // whoever hears nothing asks again
    this.asks.set(peer.print, { at: this.time, n: Math.max(0, asked.n - rest / FORGETS) + weighs });
    if (asked.n - rest / FORGETS > WELCOMES) { this.drops(peer, 'too many messages'); return; }
    peer.guest?.leaves();
    peer.guest = this.keeper.comes({ send: (b) => peer.line.send(b), close: () => peer.line.close() }, { who: peer.print });
    peer.told = '';
    peer.guest.receive(bytes);
    if (!peer.guest.over) this.sat.add(peer.print);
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
      if (peer.print !== this.host || !this.welcome) return;
      const n = r.u8(), all = [];
      if (n > MOST_SEATS) throw new RangeError('too many');
      for (let k = 0; k < n; k++) all.push({ print: readPrint(r), seat: r.u8() });
      const heir = r.u8();
      this.roster = all; this.heir = all[heir]?.print ?? null;
      for (let n = r.u8(); n; n--) this.away.add(readPrint(r));      // also whom an earlier host sent away
      if (this.heir) this.heirs.add(this.heir);
      for (const { print } of all) this.known.add(print);
      for (const p of [...this.peers.values()]) if (this.away.has(p.print)) this.drops(p);
      this.shows();
    } else if (what === SIGNAL) {
      const to = readPrint(r), from = readPrint(r), answers = r.u8() === 1;
      // Only the one with this certificate can use it, so nobody can call for another. And nobody is to blame for what they only pass on.
      let known = null;
      try { [known] = r.b.length > MOST_TEXT ? [] : readKnown(r); } catch (e) { if (!(e instanceof RangeError)) throw e; }
      if (known?.print !== from || !r.over) return;
      if (to !== this.me) {                           // passed on once, not too often, and only for whoever it came from
        const other = this.peers.get(to);
        if (from !== peer.print || !other || peer.passes > PASSES) return;
        peer.passes++;
        other.line.send(new Writer(SIGNAL).bytes(r.b).done());
        return;
      }
      // Whoever hosted while the two couldn't hear each other may have let somebody in, whom this host has never seen.
      if (!this.known.has(from) && !(this.keeper && this.time - (this.split.get(peer.print) ?? -BRINGS) < BRINGS)) return;
      if (this.away.has(from)) return;
      // each call takes a connection, and a browser has only some hundred of them. What the host passes on it has counted already
      if (!answers) {
        const had = this.dials.get(from), who = `${peer.print} ${this.known.has(from) ? from : ''}`, n = this.calls.get(who) ?? 0;
        if ((had && this.time - had.at < REST) || (!had && this.dials.size >= MOST_DIALS) || n > PASSES) return;
        this.calls.set(who, n + 1);
      }
      if (answers) this.dials.get(from)?.one?.answered(known).catch(() => {}); else this.answers(from, known, peer);
    } else if (what === ASKS) {
      const host = readPrint(r), it = this.peers.get(host), yes = this.host === host && (this.host === this.me || (it && !it.bye && it.silent < GOOD));
      peer.line.send(putPrint(new Writer(HEARS).u8(yes ? 1 : 0), host).done());
    } else if (what === HEARS) {
      const yes = r.u8() === 1;
      if (this.losing && readPrint(r) === this.host) this.losing.said.set(peer.print, yes);
    } else if (what === HOSTS) {
      const from = readPrint(r);
      if (this.keeper) this.hearsHost(peer, from); else if (peer.print === this.host) { if (this.welcome) this.greets(); /* it has no seat for this machine */ } else if (this.losing && from === this.host && (this.heirs.has(peer.print) || !this.welcome)) this.goesTo(peer.print);
    } else if (what === MOVED) {
      const to = readPrint(r);
      if (this.keeper) this.hearsOfMove(peer, to); else if (peer.print === this.host && to !== this.me) this.goesTo(to, peer.print);
    }
    else if (what === BYE) {
      // the line may be gone before the next look at it, and with it this peer
      peer.bye = true; this.byes.add(peer.print);
      // nobody has to keep a seat for whoever says goodbye
      if (peer.guest) { const seat = this.keeper?.seats[peer.guest.seat]; peer.guest.leaves(); if (seat) seat.who = null; }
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
      dial.at = this.time;
      if (this.over || this.dials.get(print) !== dial) { one.drop(); return; }
      one.open.then((line) => { if (this.over) line.close(); else this.adds(line); });
      via.line.send(writeKnown(putPrint(putPrint(new Writer(SIGNAL), print), this.me).u8(0), [one.known]).done());
    } catch { /* then the next time */ }
  }
  async answers(from, known, via) {
    this.dials.get(from)?.one?.drop();
    const dial = { at: this.time };
    this.dials.set(from, dial);
    try {
      const one = dial.one = await this.lines.answers(known, true);
      dial.at = this.time;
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
    for (const p of this.peers.values()) { p.silent += awake; p.messages = Math.max(0, p.messages - awake * MESSAGES); p.bytes = Math.max(0, p.bytes - awake * BYTES); p.passes = Math.max(0, p.passes - awake); }
    for (const [who, n] of this.calls) if (n > awake) this.calls.set(who, n - awake); else this.calls.delete(who);
    for (const [print, d] of this.dials) if (this.time - d.at > DIALS) { d.one?.drop(); this.dials.delete(print); }
    if (this.keeper) { this.keeper.advance(seconds); this.rolls(); } else this.watches();
  }
  /** The host says who is there and who takes over, whenever that is new. */
  rolls() {
    const seats = this.keeper.seats.map((s, seat) => ({ print: s.guest ? s.who : null, seat, since: s.guest?.since })).filter((s) => s.print);
    const good = (print) => { const p = this.peers.get(print); return p?.guest && !p.guest.over && p.silent < GOOD; };
    // they must have been silent before they can have gone on without this machine
    const guests = [...this.peers.values()].filter((p) => p.guest);
    if (guests.length && guests.every((p) => p.silent > LOSES - 1)) this.alone = this.time;
    // with nobody in reach it stays who it was, for that one may go on already or have to in a moment
    const others = seats.filter((s) => s.print !== this.me).sort((a, b) => a.since - b.since);
    if (!good(this.heir)) this.heir = (others.find((s) => good(s.print)) ?? others.find((s) => s.print === this.heir) ?? others[0])?.print ?? null;
    if (this.heir) this.heirs.add(this.heir);
    const text = `${seats.map((s) => `${s.print}${s.seat}`)} ${this.heir} ${this.away.size}`;
    if (text !== this.told) {
      this.told = text; this.roster = seats.map(({ print, seat }) => ({ print, seat }));
      this.shows();
    }
    for (const p of this.peers.values()) {
      if (!p.guest || p.guest.over || p.told === text) continue;
      p.told = text;
      const w = new Writer(ROSTER).u8(this.roster.length);
      for (const s of this.roster) putPrint(w, s.print).u8(s.seat);
      w.u8(this.heir ? this.roster.findIndex((s) => s.print === this.heir) : 255).u8(Math.min(255, this.away.size));
      for (const print of [...this.away].slice(-255)) putPrint(w, print);
      p.line.send(w.done());
    }
    // Whoever isn't in this game hears who hosts here, and whose game it was
    if (this.time - this.hosted >= 1) {
      this.hosted = this.time;
      for (const p of this.peers.values()) if (!p.guest) p.line.send(putPrint(new Writer(HOSTS), this.before ?? NOBODY).done());
    }
    if (this.waited !== null) {
      const old = this.peers.get(this.waits);
      if (!old || old.guest || this.time - old.hosts > LISTENS) this.waited = null; else if (this.time - this.waited > LISTENS) this.givesUp(this.waits);
    }
  }
  /** There is another host, with a line to this one: there can be only one game for all. The host before this one has its game back when it doesn't come here
   *  by itself, for it was right first. Of two who took over from the same one the smaller print goes on, which both see alike. But whoever has sat here
   *  since is a guest, and can only have taken over from this one: then the others have to say so. What none of this has settled after a while the smaller
   *  print does, among those who really may have hosted. The very first host gives way only to the others' word. */
  hearsHost(peer, from) {
    if (!this.keeper) return;
    this.unseats(peer);
    if (this.time < this.fooled.get(peer.print)?.until) return;
    if (this.time - peer.hosts > REST) peer.claims = this.time;
    const long = this.time - peer.claims > SETTLES, guest = this.sat.has(peer.print) && !long, smaller = peer.print < this.me && this.before && !guest;
    peer.hosts = this.time;
    // An heir whose line stood still may not know that the host named another one. Then only the other one can give way, though it is the smaller.
    if (long && this.before && from !== NOBODY && (smaller || this.time - peer.claims > 2 * SETTLES) && (this.heirs.has(peer.print) || this.led.has(peer.print))) { this.givesUp(peer.print); return; }
    if (guest && from !== this.me) return;
    if (from === this.me ? this.heirs.has(peer.print) : peer.print === this.before || (from && from === this.before && this.heirs.has(peer.print))) this.split.set(peer.print, this.time);
    if (from === this.me) { if (peer.print === this.before && smaller) this.givesUp(peer.print); else this.hearsOfMove(peer, peer.print); }
    else if (peer.print === this.before || (long && from === NOBODY && this.led.has(peer.print))) { if (this.waited === null) { this.waited = this.time; this.waits = peer.print; } }
    else if (from === this.before && this.heirs.has(peer.print) && smaller) this.givesUp(peer.print);
  }
  /** Whoever talks as a host has no use for a seat here, and only without one hears what this host says of itself. */
  unseats(peer) { if (!this.keeper || !peer.guest) return; peer.guest.leaves(); peer.guest = null; }
  /** This host goes to another one, and takes all of its guests along. */
  givesUp(to) {
    for (const p of this.peers.values()) if (p.guest && p.print !== to) p.line.send(putPrint(new Writer(MOVED), to).done());
    this.goesTo(to);
  }
  /** Somebody wants a seat of this machine, and it is a guest itself. When both hold the other one for the host, the smaller print hosts again. */
  asksGuest(peer) {
    if (this.host !== peer.print) peer.line.send(putPrint(new Writer(MOVED), this.host).done());
    else if (!this.welcome && this.me < peer.print && this.follower?.last) this.takesOver();
  }
  shows() { this.say('here', this.roster.map(({ print, seat }) => ({ print, seat, me: print === this.me, host: print === this.host }))); }

  // ---- when the host is gone
  watches() {
    // Whoever only said that they host and lets nobody in is no host, however much comes from them
    const it = this.peers.get(this.host), grows = !!it && this.time - it.grows < COMES, fools = !this.welcome && (this.refused !== null || this.time - this.went > (grows ? MINUTE : ANSWERS)), lost = !it || it.bye || it.silent > LOSES || fools;
    if (fools && !this.losing) { const was = this.fooled.get(this.host), n = (was && this.time - was.until < 10 * MINUTE ? was.n : 0) + 1; this.fooled.set(this.host, { n, until: this.time + FOOLED * 2 ** n }); }
    if (!lost) {
      if (this.losing) { this.losing = null; this.say('back'); }
      if (!this.welcome && !grows && this.time - this.greeted > REST + 0.5) this.greets();
      // a line to whoever takes over is there before it is needed
      if (this.heir && this.heir !== this.me && !this.peers.has(this.heir)) this.dialsTo(this.heir, it);
      // whoever came along from the last game may still need this machine to reach the host
      if (this.time - this.went > BRINGS) for (const p of this.peers.values()) if (p !== it && p.print !== this.heir && this.me !== this.heir && !this.roster.some((s) => s.print === p.print)) p.line.close();
      return;
    }
    if (!this.losing) { this.losing = { since: this.time, asked: -1, said: new Map() }; this.say('lost'); }
    const { since, asked, said } = this.losing, gone = this.time - since, heirs = this.heir === this.me, seeks = gone < SEEKS;
    const others = [...this.peers.values()].filter((p) => p !== it && !p.bye && (heirs || p.print === this.heir)), yes = others.filter((p) => said.get(p.print) === true), no = others.filter((p) => said.get(p.print) === false);
    if (this.time - asked >= 0.5) { this.losing.asked = this.time; for (const p of others) p.line.send(putPrint(new Writer(ASKS), this.host).done()); }
    // Somebody still hears the host: then only this line is cut, and a new one goes through them.
    if (yes.length) this.dialsTo(this.host, yes[Math.floor(gone / DIALS) % yes.length]);
    // Somebody may say so and lie, or not know it better, so that ends after a while.
    if (heirs && this.follower.last && (!seeks || (!yes.length && (no.length === others.length || gone > LISTENS)))) this.takesOver();
    else if (gone > GIVES_UP) this.ends(this.refused ?? (yes.length ? 'the line to the host is gone' : 'the host has gone, and nobody could go on with the game'));
  }
  takesOver() {
    const { seed, many, each, from, list, whole, held, last } = this.follower, sat = Array(many).fill(null);
    for (const { print, seat } of this.roster) if (!this.byes.has(print)) sat[seat] = print;
    sat.length = many;                                // whatever numbers the last host has told
    this.keeper = new Timekeeper({ seed, many, each, keeps: KEEPS, most: LIST, messages: MESSAGES * HEAP, after: { from, list, whole, held, last, sat } });
    Object.assign(this, { before: this.host, host: this.me, heir: null, losing: null, follower: null, welcome: false, hosted: -1, waited: null, refused: null, told: '' });
    this.sat.clear();
    this.sits();
    this.own.receive(this.hello);
    this.say('hosts');
  }
  /** `through`: who has a line to it, if this machine hasn't. */
  goesTo(print, through = null) {
    if (this.keeper) {
      through = this.me;                              // it has the game, and goes on when the other one doesn't
      const { seed, many, each, from, list, long, whole, held, last } = this.keeper; this.follower = Object.assign(new Follower(), { seed, many, each, from, list, long, whole, held, last: last.seats });
    }
    Object.assign(this, { keeper: null, own: null, before: null, waited: null, host: print, heir: through, losing: null, refused: null, went: this.time });
    for (const p of this.peers.values()) p.guest = null;
    this.votes.clear(); this.known.add(print); this.byes.delete(print);
    const peer = this.peers.get(print);
    if (peer) { peer.line.most = LONGEST; peer.silent = 0; peer.bye = false; }
    this.greets();
    this.say('moved');
  }
  /** The others say that they play on with somebody else. A guest could make that up, so the host believes it only from more than half of them, when it was
   *  named to take over and says so itself, and when this machine knows that it stood still, or that all of them were silent for as long as it takes. Of a
   *  single guest it believes only the first. */
  hearsOfMove(peer, to) {
    if (!this.keeper || !this.heirs.has(to) || !this.peers.has(to)) return;
    this.votes.set(peer.print, { to, at: this.time });
    if (this.time - this.peers.get(to).hosts > LISTENS) return;      // it has to say itself that it hosts
    const guests = this.keeper.seats.filter((s) => s.who && s.who !== this.me && (s.guest || this.keeper.now - s.left < KEEPS)).map((s) => s.who);
    const votes = guests.filter((g) => { const v = this.votes.get(g); return v?.to === to && this.time - v.at < 3; }).length;
    if (votes * 2 > guests.length && (this.time - this.slept < TRIES || (this.time - this.alone < TRIES && votes >= 2))) this.givesUp(to);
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
