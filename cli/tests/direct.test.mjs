// A game for many without a server (direct.js): the host's machine runs the timekeeper. Here with lines that are made up, so that they can be slow, cut or
// asleep in each way: who takes over, who goes back, and what nobody can do who shouldn't. Real lines are in friends.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanName, fromSdp, readAnswers, readInvitation, toSdp, writeAnswer, writeInvitation, writeKnown } from '../web/codes.js';
import { Direct } from '../web/direct.js';
import { Many } from '../web/many.js';
import { MARKED, NO, PRESSES, WELCOME, Writer, HELLO, VERSION } from '../web/turns.js';

const same = (n) => n.toString(16).padStart(2, '0').repeat(32);
/** A small game as in many.test.mjs: every press changes all that comes after it. */
function toy(whole) {
  const kept = new Map(), mix = (h, x) => Math.imul(h ^ (x | 0), 0x01000193) >>> 0;
  let state = 1, next = 1, steps = 0;
  const all = new Map();
  return { all, get steps() { return steps; }, begin({ seed, many }) { state = Number(seed & 0xffffn) + many; steps = 0; }, keep: () => { kept.set(next, [state, steps]); return next++; }, back: (n) => { [state, steps] = kept.get(n); },
    drop: (n) => { assert.ok(kept.delete(n)); }, mark: (n) => kept.get(n)[0],
    ...(whole && { whole: () => { const b = new Uint8Array(600); new DataView(b.buffer).setUint32(0, steps); new DataView(b.buffer).setUint32(4, state); return b; }, from(b, k) { const v = new DataView(b.buffer, b.byteOffset); steps = v.getUint32(0); state = v.getUint32(4); return steps === k; } }),
    step({ seats, told }, k) { assert.equal(k, steps++); for (const s of seats) state = s ? mix(mix(mix(state, s[0] + 1), s[1] * 1e6), s[2] * 1e6) : mix(state, 7); for (const t of told) state = mix(state, t.length); all.set(steps, state); } };
}
/** Machines and the lines between them, with a time of its own. `cut(a, b)`: nothing comes through until it heals, and
 *  then all of it in its order, as real lines do. `breaks(a, b)`: the line that they have is dead, and a new one works. */
async function world({ lag = 0.03, whole = true, many = 4 } = {}) {
  const ways = [], open = new Map(), cuts = new Set(), all = [], sleeps = new Set(), every = [], dead = [];
  let now = 0, words = 0, chance = 7;
  const random = () => (chance = (chance * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, key = (a, b) => [a, b].sort().join();
  const later = (at, from, to, work) => ways.push({ at, from, to, work });
  const pair = (a, b) => {
    const make = (me, other) => ({ print: other, me, over: false, sent: 0, hears() {}, stirs() {}, ends() {}, send(bytes) { const { twin } = this, b = bytes.slice(); this.last = Math.max(this.last ?? 0, now + lag * (0.7 + random() * 0.6)); if (!this.over && !this.dead) later(this.last, me, other, () => { if (!twin.over) twin.hears(b); }); },
      dies() { this.over = true; this.twin.over = true; this.ends(); this.twin.ends(); }, close() { if (this.over) return; const { twin } = this; this.over = true; later(Math.max(this.last ?? 0, now + lag), me, other, () => { if (!twin.over) { twin.over = true; twin.ends(); } }); this.ends(); } });
    const x = make(a, b), y = make(b, a);
    x.twin = y; y.twin = x; every.push(x);
    return [x, y];
  };
  const lines = (me) => ({ me,
    calls: async (print = null) => { const known = { print: me, ufrag: 'w'.repeat(4), pwd: String(++words).padStart(24, '0'), places: [] }, one = { print, known, drop() { this.dropped = true; } }; one.open = new Promise((d) => { one.opens = d; }); open.set(known.pwd, one); one.answered = async (k) => { if (one.taken || (one.print && one.print !== k.print)) return false; one.taken = true; one.print = k.print; const other = open.get(k.pwd); if (cuts.has(key(me, k.print))) return true; const [x, y] = pair(me, k.print); one.opens(x); other.opens(y); return true; }; return one; },
    answers: async (known) => { const one = { print: known.print, known: { print: me, ufrag: 'w'.repeat(4), pwd: String(++words).padStart(24, '0'), places: [] }, drop() {} }; one.open = new Promise((d) => { one.opens = d; }); open.set(one.known.pwd, one); return one; } });
  const w = { all, cuts, get now() { return now; }, pair, random,
    machine(n, { hosts = false } = {}) {
      const me = same(n), p = { me, n, said: [], game: toy(whole) };
      p.direct = new Direct({ lines: lines(me), say: (...s) => { if (s[0] !== 'here') p.said.push(s); }, begins: ({ send, say }) => { const it = p.many = new Many({ send, say, build: 'toy', read: () => [random() < 0.2 ? 1 << (random() * 8) : 0, random() * 0.01, 0], game: p.game }); return { receive: (b) => it.receive(b), many: it }; } });
      all.push(p);
      if (hosts) p.direct.hosts({ seed: 5n, many });
      return p;
    },
    joins(p, host) { const [x, y] = pair(p.me, host.me); p.direct.joins(x); host.direct.adds(y); return p; },
    cut(a, b) { cuts.add(key(a.me, b.me)); }, heals(a, b) { cuts.delete(key(a.me, b.me)); },
    breaks(a, b) { for (const x of every) if (!x.over && key(x.me, x.print) === key(a.me, b.me)) { x.dead = x.twin.dead = true; dead.push([now + 15, x]); } },
    sleeps(p) { sleeps.add(p); p.asleep = now; }, wakes(p) { sleeps.delete(p); p.direct.advance(now - p.asleep); p.woke = true; },
    async runs(seconds, each = () => {}) {
      for (const end = now + seconds; now < end; now += 1 / 60) {
        const ready = ways.filter((m) => m.at <= now && !cuts.has(key(m.from, m.to)) && ![...sleeps].some((s) => s.me === m.to));
        for (const m of ready) { ways.splice(ways.indexOf(m), 1); m.work(); }
        for (const d of dead.splice(0)) if (d[0] > now) dead.push(d); else if (!d[1].over) d[1].dies();
        for (const p of all) if (!sleeps.has(p)) { p.direct.advance(1 / 60); p.many?.advance(1 / 60); }
        each();
        await null; await null; await null; await null;
        if (Math.round(now * 60) % 6 === 0) await new Promise(setImmediate);
      }
    } };
  return w;
}
/** Four, or fewer, that play for some seconds. */
async function table(n = 4, how = {}) {
  const w = await world(how), [host] = [w.machine(1, { hosts: true })], guests = Array.from({ length: n - 1 }, (_, k) => w.joins(w.machine(k + 2), host));
  await w.runs(5);
  return { w, host, guests, all: [host, ...guests] };
}
/** All of them have one game at the last step that is sure for all, and go on. */
function together(all) {
  const at = Math.min(...all.map((p) => p.many.base)), least = Math.max(...all.map((p) => p.many.base));
  assert.ok(least - at < 120, `they are ${least - at} steps apart`);
  assert.equal(new Set(all.map((p) => p.game.all.get(at))).size, 1, `at step ${at}`);
  assert.equal(new Set(all.map((p) => p.many.seat)).size, all.length);
  return at;
}

test('four play in one game with the timekeeper on the host\'s machine, and know who is there and who takes over', async () => {
  const { w, host, guests, all } = await table();
  await w.runs(30);
  assert.ok(together(all) > 1900);
  assert.deepEqual([host.direct.keeper.stats.bad, host.direct.keeper.stats.apart, host.many.seat], [0, 0, 0]);
  for (const p of all) { assert.deepEqual(p.said, [['in', p.many.seat]]); assert.equal(p.direct.roster.length, 4); assert.equal(p.direct.heir, guests[0].me); }
  for (const p of guests.slice(1)) assert.ok(p.direct.peers.has(guests[0].me), 'a line to whoever takes over is there');
  // the list is cut off at the last whole game, on each machine
  assert.ok(guests.every((p) => p.direct.follower.from === 1800 && p.direct.follower.list.length < 400));
});
for (const whole of [true, false]) for (const bye of [true, false]) test(`the host goes ${bye ? 'and says so' : 'without a word'}, and the game goes on ${whole ? '' : 'though it can\'t give itself whole'}`, async () => {
  const { w, host, guests } = await table(4, { whole });
  await w.runs(whole ? 28 : 5);
  const was = together(guests);
  if (bye) host.direct.leaves(); else for (const g of guests) w.cut(host, g);
  w.all.splice(0, 1);
  await w.runs(bye ? 2 : 8);
  assert.equal(guests[0].direct.hosting, true);
  assert.deepEqual(guests.map((g) => g.said.filter(([s]) => s === 'hosts' || s === 'moved').length), [1, 1, 1]);
  await w.runs(4);
  assert.ok(together(guests) > was + 120);
  assert.deepEqual(guests.map((g) => g.many.seat), [1, 2, 3], 'each has the same seat');
  // the next one after that
  const [one] = guests, [two, three] = guests.slice(1).sort((a) => (a.direct.heir === a.me ? -1 : 1));
  assert.deepEqual([two.direct.heir, three.direct.heir], [two.me, two.me]);
  one.direct.leaves(); w.all.splice(0, 1);
  await w.runs(4);
  assert.equal(two.direct.hosting, true);
  together([two, three]);
  // and somebody new comes in to the new host
  const late = w.joins(w.machine(9), two);
  await w.runs(4);
  together([two, three, late]);
});
test('one whose line to the host is cut gets a new one through the others, and the host stays', async () => {
  const { w, host, guests: [heir, two, three] } = await table();
  for (const one of [two, heir]) {
    w.breaks(one, host);
    await w.runs(25);
    assert.deepEqual(one.said.slice(1), [['lost'], ['back'], ['in', one.many.seat]]);
    assert.equal(one.said.some(([s]) => s === 'hosts' || s === 'no'), false, JSON.stringify(one.said));
    assert.equal(host.direct.hosting, true);
    together([host, heir, two, three]);
  }
});
test('a host whose lid was shut finds the game of the others and plays on there', async () => {
  const { w, host, guests, all } = await table();
  w.sleeps(host);
  await w.runs(12);
  assert.equal(guests[0].direct.hosting, true);
  w.wakes(host);
  await w.runs(6);
  assert.equal(host.direct.hosting, false);
  together(all);
  assert.equal(host.many.seat, 0);
});
test('a host whose line was away for a while believes more than half of the others, but not one alone', async () => {
  const { w, host, guests, all } = await table();
  for (const g of guests) w.cut(host, g);
  await w.runs(12);
  for (const g of guests) w.heals(host, g);
  await w.runs(8);
  assert.equal(host.direct.hosting, false);
  together(all);

  const two = await table(2);
  two.w.cut(two.host, two.guests[0]);
  await two.w.runs(10);
  assert.equal(two.guests[0].direct.hosting, true);
  two.w.heals(two.host, two.guests[0]);
  await two.w.runs(8);
  assert.deepEqual(two.all.map((p) => p.direct.hosting), [true, false]);
  together(two.all);
});
test('when the host goes and whoever takes over too, it is over with a clear word', async () => {
  const { w, host, guests } = await table();
  for (const g of guests) { w.cut(host, g); w.cut(guests[0], g); }
  await w.runs(26);
  assert.deepEqual(guests[1].said.at(-1), ['no', 'the host has gone, and nobody could go on with the game']);
});
test('no guest makes itself the host, sends others away or plays for them', async () => {
  const { w, host, guests, all } = await table(), [heir, bad, good] = guests, print = (p) => Uint8Array.from(p.me.match(/../g), (x) => parseInt(x, 16)), seats = all.map((p) => p.many.seat);
  const says = (from, to, ...bytes) => from.direct.peers.get(to.me).line.send(new Uint8Array(bytes.flatMap((b) => (typeof b === 'number' ? [b] : [...b]))));
  says(heir, good, 36, print(host));                                     // I have taken over
  says(heir, host, 37, print(heir));                                     // the others play with me
  says(bad, host, 37, print(bad)); says(bad, host, 37, print(heir));
  says(bad, host, 32, 1, print(bad), 0, 0);                              // who is here
  says(bad, host, 34, print(host)); says(bad, host, 35, 0, print(host));
  await w.runs(3);
  assert.equal(host.direct.hosting, true);
  assert.ok(guests.every((g) => g.direct.host === host.me));
  // a call in the name of another one, with one's own certificate
  const known = { print: bad.me, ufrag: 'wwww', pwd: '0'.repeat(24), places: [] };
  bad.direct.peers.get(host.me).line.send(writeKnown(new Writer(33).bytes(print(host)).bytes(print(good)).u8(0), [known]).done());
  await w.runs(3);
  assert.equal(host.direct.dials.size, 0);
  // nonsense to somebody through another one: nobody who passes it on has to pay for it
  for (const [to, by] of [[host, heir], [heir, host]]) for (let k = 0; k < 40; k++) { bad.direct.peers.get(by.me).line.send(new Writer(33).bytes(print(to)).bytes(print(bad)).u8(k & 1).bytes(new Uint8Array(k)).done()); await w.runs(0.1); }
  together(all);
  assert.deepEqual(all.map((p) => p.many.seat), seats);
  // a message of no kind goes to the host alone
  bad.direct.peers.get(host.me).line.send(new Uint8Array([99]));
  await w.runs(1);
  assert.deepEqual(bad.said.at(-1), ['no', 'a message that nobody can read']);
  together([host, heir, good]);
});
test('no guest changes the game by false numbers, floods or a list for others', async () => {
  const { w, host, guests } = await table(4), [one, two, three] = guests, to = (g) => g.direct.peers.get(host.me).line;
  // two of four say that they have another game: the host's is the right one
  for (const g of [one, two]) { const { line } = { line: to(g) }, send = line.send.bind(line); line.send = (b) => { if (b[0] === MARKED) { b = b.slice(); b[6] ^= 1; } send(b); }; }
  await w.runs(35);
  assert.equal(host.direct.keeper.stats.wholes, 1);
  assert.deepEqual([host, three].map((p) => p.said.filter(([s]) => s === 'apart').length), [0, 0]);
  together([host, three]);
  const seen = host.many.base;
  to(two).send(new Writer(WELCOME).u32(1).done());
  for (let k = 0; k < 4000; k++) to(two).send(new Writer(PRESSES).u32(0).u8(0).done());
  await w.runs(0.2);
  assert.equal(host.direct.peers.has(two.me), false, 'their line is closed');
  assert.equal(host.direct.keeper.seats.some((s) => s.guest && s.who === two.me), false);
  await w.runs(2);
  // the whole list again and again
  for (let k = 0; k < 20; k++) { to(three).send(new Writer(HELLO).u8(VERSION).text('toy').text('').done()); await w.runs(0.5); }
  assert.ok(host.direct.asks.get(three.me).n <= 5);
  await w.runs(3);
  assert.ok(host.many.base > seen + 600);
  together([host, three]);
});
test('two parts of the players that were cut off from each other have one game again', async () => {
  for (const [seconds, ones, others] of [[8, [0, 3], [1, 2]], [12, [0, 1], [2, 3]], [12, [0, 2, 3], [1]], [10, [0], [1, 2, 3]], [7, [0, 2], [1, 3]]]) {
    const { w, all } = await table();
    for (const a of ones) for (const b of others) w.cut(all[a], all[b]);
    await w.runs(seconds);
    for (const a of ones) for (const b of others) w.heals(all[a], all[b]);
    await w.runs(12);
    const say = JSON.stringify([seconds, ones, all.map((p) => [p.direct.hosting, p.said])]);
    assert.equal(all.filter((p) => p.direct.hosting).length, 1, say);
    together(all);
  }
});
test('whoever came to a host that then goes to another one is taken along, though nobody there has seen them', async () => {
  const { w, host, guests: [heir] } = await table(2);
  w.cut(host, heir);
  await w.runs(9);
  assert.deepEqual([host.direct.hosting, heir.direct.hosting], [true, true]);
  const late = w.joins(w.machine(5), heir);
  await w.runs(0.3);
  w.heals(host, heir);
  await w.runs(12);
  assert.deepEqual([host, heir, late].map((p) => p.direct.hosting), [true, false, false], JSON.stringify([host, heir, late].map((p) => p.said)));
  together([host, heir, late]);
});
test('who gives a host only a no, and never a welcome, ends no game', async () => {
  const print = (p) => Uint8Array.from(p.me.match(/../g), (x) => parseInt(x, 16)), { w, host, guests } = await table();
  host.direct.leaves(); w.all.splice(0, 1);
  await w.runs(4);
  const now = guests.find((g) => g.direct.hosting), [x, y] = w.pair(host.me, now.me);
  x.hears = (b) => { if (b[0] === HELLO) x.send(new Writer(NO).text('it is over').done()); };
  now.direct.adds(y);
  let t = 0;
  await w.runs(12, () => { if (t++ % 30 === 0) x.send(new Writer(36).bytes(print(now)).done()), x.send(new Writer(36).bytes(new Uint8Array(32)).done()); });
  assert.equal(guests.filter((g) => g.direct.hosting).length, 1);
  assert.ok(guests.every((g) => !g.direct.over));
  together(guests);
});
test('two whose line comes and goes have one game each time that it stays', async () => {
  const { w, host, guests: [other], all } = await table(2);
  for (const [off, on] of [[8.3, 1.2], [7.4, 3.2], [10.4, 1], [6.2, 0.3], [5.8, 25]]) { w.cut(host, other); await w.runs(off); w.heals(host, other); await w.runs(on); }
  assert.deepEqual(all.map((p) => p.direct.hosting), [true, false], JSON.stringify(other.said));
  together(all);
});
test('a goodbye counts also when the line is closed in the same moment, before anybody looked', async () => {
  const { w, host, guests } = await table(), [heir] = guests;
  for (const g of guests) { const { line } = g.direct.peers.get(host.me); line.hears(new Uint8Array([38])); line.dies(); }
  w.all.splice(0, 1);
  await w.runs(3);
  assert.equal(heir.direct.hosting, true);
  together(guests);
  // so the seat is free at once
  const late = w.joins(w.machine(9), heir);
  await w.runs(3);
  together([...guests, late]);
});
test('two who both take over find out, and one of them goes to the other with all guests, whichever has the smaller print', async () => {
  for (const [a, b] of [[2, 3], [9, 3], [9, 8]]) {
    const w = await world(), host = w.machine(1, { hosts: true }), guests = [];
    for (const n of [a, b, 4]) { await w.runs(0.3); guests.push(w.joins(w.machine(n), host)); }
    const [heir, two] = guests;
    await w.runs(5);
    w.cut(host, heir);
    await w.runs(2.5);
    // the heir doesn't know that another one is named now
    assert.equal(host.direct.heir, two.me);
    assert.equal(heir.direct.heir, heir.me);
    host.direct.leaves(); w.all.splice(0, 1);
    w.heals(host, heir);
    await w.runs(60);
    assert.equal(guests.filter((p) => p.direct.hosting).length, 1, `prints ${a} and ${b}`);
    together(guests);
  }
});
test('after somebody took over no guest takes the game by saying that it hosts, and one who only says so stops nobody for long', async () => {
  const print = (p) => Uint8Array.from((p.me ?? p).match(/../g), (x) => parseInt(x, 16)), hosts = (p) => new Writer(36).bytes(print(p)).done();
  const w = await world(), old = w.machine(1, { hosts: true });
  await w.runs(0.1);
  const [heir, bad, good] = [8, 2, 9].map((n) => w.joins(w.machine(n), old));
  await w.runs(4);
  old.direct.leaves(); w.all.splice(0, 1);
  await w.runs(4);
  const host = [heir, bad, good].find((p) => p.direct.hosting), others = [heir, bad, good].filter((p) => p !== host);
  for (const p of others) { host.direct.heirs.add(p.me); for (const said of ['0'.repeat(64), old]) for (let k = 0; k < 4; k++) { p.direct.peers.get(host.me).line.send(hosts(said)); await w.runs(1); } }
  assert.equal(host.direct.hosting, true);
  await w.runs(4);
  together([heir, bad, good]);
  // one who never sat here, says it with the right name and lets nobody in, but keeps the line warm
  const liar = w.machine(0), [x, y] = w.pair(liar.me, host.me);
  liar.direct.over = true; host.direct.heirs.add(liar.me); host.direct.adds(y);
  let t = 0, went = false;
  await w.runs(60, () => { if (t++ % 30 === 0) x.send(hosts(old)); went ||= !host.direct.hosting; });
  assert.equal(went, true, 'it was believed once');
  assert.equal(host.direct.hosting, true);
  together([heir, bad, good]);
});
test('only who really may have hosted brings somebody in, and nobody makes a machine open lines without end', async () => {
  const print = (p) => Uint8Array.from((p.me ?? p).match(/../g), (x) => parseInt(x, 16)), { w, host, guests: [heir, two] } = await table(3), { line } = heir.direct.peers.get(host.me), { lines } = host.direct;
  let open = 0, most = 0, made = 0;
  const { answers } = lines;
  lines.answers = async (...a) => { const one = await answers(...a), { drop } = one; made++; most = Math.max(most, ++open); one.drop = () => { open--; drop.call(one); }; return one; };
  const calls = (n) => { for (let k = 0; k < n; k++) { const p = (++calls.n).toString(16).padStart(64, '0'); line.send(writeKnown(new Writer(33).bytes(print(host)).bytes(print(p)).u8(0), [{ print: p, ufrag: 'wwww', pwd: '0'.repeat(24), places: [] }]).done()); } };
  calls.n = 0;
  calls(200); await w.runs(1);
  assert.equal(made, 0, 'who never hosted brings in nobody');
  host.direct.split.set(heir.me, host.direct.time);
  calls(200); await w.runs(20, () => calls(1));
  assert.ok(made > 0 && most <= 16, `${made} made, ${most} at once`);
  assert.equal(host.direct.hosting, true);
  together([host, heir, two].filter((p) => !p.direct.over));
});
test('a host that stood still for a moment isn\'t talked out of its game, and one who lies about hearing it stops nobody', async () => {
  const { w, host, guests, all } = await table(), [heir, bad] = guests, print = (p) => Uint8Array.from(p.me.match(/../g), (x) => parseInt(x, 16));
  host.direct.advance(5);
  for (const to of [heir, bad]) bad.direct.peers.get(host.me).line.send(new Writer(37).bytes(print(to)).done());
  await w.runs(3);
  assert.equal(host.direct.hosting, true);
  together(all);
  const three = await table(3), { line } = three.guests[1].direct.peers.get(three.guests[0].me), send = line.send;
  line.send = function (b) { if (b[0] === 35) { b = b.slice(); b[1] = 1; } send.call(this, b); };
  for (const g of three.guests) three.w.cut(three.host, g);
  three.w.all.splice(0, 1);
  await three.w.runs(20);
  assert.equal(three.guests[0].direct.hosting, true);
  together(three.guests);
});
test('whoever takes over has no more room for a newcomer in a long game, but for all who were there', async () => {
  const { w, host, guests } = await table(3, { whole: false });
  for (const g of guests) g.direct.follower.list[0] = Object.assign(g.direct.follower.list[0], {}), g.direct.follower.long = 9e6;
  const { length } = guests[0].direct.follower.list;
  assert.ok(length > 200);
  host.direct.leaves(); w.all.splice(0, 1);
  // the list is as long as its parts, so one of them has to be
  const reduce = Array.prototype.reduce;
  try { Array.prototype.reduce = function (...x) { const r = reduce.apply(this, x); return this.length > 200 && this[0] instanceof Uint8Array ? 9e6 : r; }; await w.runs(1); } finally { Array.prototype.reduce = reduce; }
  await w.runs(5);
  together(guests);
  const by = guests.find((g) => g.direct.hosting), late = w.joins(w.machine(9), by);
  await w.runs(2);
  assert.match(late.said.at(-1)[1], /too long/);
});
test('the host sends somebody away, and the same window doesn\'t come back', async () => {
  const { w, host, guests } = await table();
  host.direct.sendsAway(guests[2].me);
  await w.runs(1);
  assert.deepEqual(guests[2].said.at(-1), ['no', 'the host has sent you away']);
  const [x, y] = w.pair(guests[2].me, host.me);
  host.direct.adds(y);
  assert.ok(x && y.over);
  assert.equal(host.direct.keeper.seats[3].guest, null);
  // also when somebody else hosts
  await w.runs(1);
  host.direct.leaves();
  await w.runs(3);
  const by = guests.find((g) => g.direct.hosting), [, z] = w.pair(guests[2].me, by.me);
  by.direct.adds(z);
  assert.ok(z.over);
});

// ---- the texts that people copy
const known = (n, places) => ({ print: same(n), ufrag: 'aB3/', pwd: 'abcdefghijklmnopqrstuv+/', places });
const PLACES = [['203.0.113.7', 50001, true], ['2001:0db8:0000:0000:0000:0000:0000:0001', 50002, true], ['0f3a2b1c-1111-4222-8333-0123456789ab.local', 50003, false]];
test('an invitation for seven and an answer come back the same, and are short', () => {
  const them = Array.from({ length: 7 }, () => known(3, PLACES)), names = ['Ann', 'Ben', 'Zoë', '李', 'E', 'F', 'G'];
  const text = writeInvitation({ tag: 77, build: 'b1', names, them }), one = writeInvitation({ tag: 77, build: 'b1', names: ['Ann'], them: them.slice(0, 1) });
  assert.deepEqual(readInvitation(`Come and play: https://example.com/game/#${text}. See you`, 'b1'), { tag: 77, them, names });
  assert.match(readInvitation(text, 'b2').no, /another version/);
  assert.ok(text.length < 700 && one.length < 220, `${text.length} and ${one.length} signs`);
  const a = writeAnswer({ tag: 77, which: 2, known: known(4, PLACES) });
  assert.ok(a.length < 210, `${a.length} signs`);
  assert.deepEqual(readAnswers(`[16:02] Ann: here ${a}\n[16:03] Ben: "${a}", or answer-abc`), { answers: [{ tag: 77, which: 2, known: known(4, PLACES) }], bad: 1 });
});
test('a text that is cut off, changed or made up is refused and never throws', () => {
  const text = writeInvitation({ tag: 1, build: 'b', names: ['Ann'], them: [known(3, PLACES)] }), a = writeAnswer({ tag: 1, which: 0, known: known(4, PLACES) });
  assert.equal(readInvitation('hello', 'b'), null);
  for (let k = 8; k < text.length; k++) { for (const t of [text.slice(0, k), `${text.slice(0, k)}${text[k] === 'A' ? 'B' : 'A'}${text.slice(k + 1)}`]) { const r = readInvitation(t, 'b'); assert.ok(r === null || r.no, `${k}: ${t}`); } }
  for (let k = 8; k < a.length - 1; k++) assert.equal(readAnswers(a.slice(0, k)).answers.length, 0);
  // a browser takes no secret that is shorter, and says so in its own words
  for (const bad of [{ pwd: 'a'.repeat(21) }, { ufrag: 'abc' }]) assert.ok(readInvitation(writeInvitation({ tag: 1, build: 'b', names: ['Ann'], them: [{ ...known(3, PLACES), ...bad }] }), 'b').no);
  assert.equal(cleanName('  A\u202en\nn  '), 'A n n');
});
test('what a browser is told comes from the parts alone, and nothing else gets in', () => {
  const s = known(3, PLACES), sdp = toSdp(s, true);
  assert.deepEqual(fromSdp(sdp), { ...s, places: PLACES });
  assert.ok(sdp.split('\r\n').every((l) => /^[a-z]=[\x20-\x7e]*$/.test(l) || !l));
  assert.deepEqual(fromSdp(sdp.replace('203.0.113.7', 'somebody.example.com')).places.length, 2);
});
