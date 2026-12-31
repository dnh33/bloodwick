// Many players and a timekeeper: all have the same game over bad lines, presses that come late count, whoever comes later or comes back is in the same
// game, the house's messages come to all in the same step, and nobody gets in or changes anything who shouldn't.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Timekeeper } from '../web/timekeeper.js';
import { Many } from '../web/many.js';
import { APART, GIVE, HELLO, MARKED, MOST_WHOLE, NO, PART, PRESSES, Reader, VERSION, Writer, nobody, readTurn, sum, writeTurn } from '../web/turns.js';

/** A small game: every press, every seat and every text changes all that comes after it. `whole`: it can give itself as so many bytes. */
function toy(whole = 0) {
  const kept = new Map(), all = [], mix = (h, x) => Math.imul(h ^ (x | 0), 0x01000193) >>> 0;
  let state = 1, next = 1, steps = 0;
  return { kept, all, fresh: [], get state() { return state; }, get steps() { return steps; }, begin(how) { this.how = how; state = Number(how.seed & 0xffffn) + how.many; steps = 0; },
    keep: () => { kept.set(next, [state, steps]); return next++; }, back: (n) => { assert.ok(kept.has(n)); [state, steps] = kept.get(n); },
    ...(whole && { whole: () => Uint8Array.from([steps & 255, steps >> 8, state >> 24 & 255, state >> 16 & 255, state >> 8 & 255, state & 255, ...Array(whole - 6).fill(9)]), from(b, k) { steps = b[0] | b[1] << 8; assert.equal(steps, k); state = (b[2] << 24 | b[3] << 16 | b[4] << 8 | b[5]) >>> 0; return b.length === whole; } }),
    drop: (n) => { assert.ok(kept.delete(n), 'dropped twice'); }, mark: (n) => kept.get(n)[0],
    step({ seats, told }, k, fresh) {
      assert.equal(k, steps++); if (fresh) this.fresh.push(k);
      for (const s of seats) state = s ? mix(mix(mix(state, s[0] + 1), s[1] * 1e6), s[2] * 1e6) : mix(state, 7);
      for (const t of told) for (const c of t) state = mix(state, c.charCodeAt(0));
    } };
}
/** A world without a clock of its own: lines that take `lag` and up to `varies` more thousandths of a second, in order. */
function world({ many = 4, lag = 40, varies = 10, seed = 7, build = 'toy 1', each = 3 } = {}) {
  let chance = seed, now = 0;
  const random = () => (chance = (chance * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, way = [], players = [];
  const keeper = new Timekeeper({ seed: 5n, many, build, each });
  const later = (last, work) => { const at = Math.max(last.at, now + (lag + random() * varies) / 1000); last.at = at; way.push({ at, work }); };
  const w = { keeper, players, random, get now() { return now; },
    comes({ who = '', game = toy(), read = () => [random() < 0.2 ? 1 << (random() * 8) : 0, random() * 0.01, -random() * 0.01], build: mine = build, delay } = {}) {
      const up = { at: 0 }, down = { at: 0 }, p = { game, said: [], cut: false, asleep: false };
      const guest = keeper.comes({ send: (b) => { p.got = b; later(down, () => { if (!p.cut && !p.asleep) p.many.receive(b); else if (p.asleep) p.waits.push(b); }); }, close: () => { p.closed = true; } });
      p.waits = []; p.guest = guest;
      p.many = new Many({ game, read, who, build: mine, delay, say: (...s) => p.said.push(s), send: (b) => later(up, () => { if (!p.cut) guest.receive(b); }) });
      p.leaves = () => { p.cut = true; p.many.close(); guest.leaves(); };
      players.push(p);
      return p;
    },
    runs(seconds, each = () => {}) {
      for (const end = now + seconds; now < end; now += 1 / 60) {
        const ready = way.filter((m) => m.at <= now).sort((a, b) => a.at - b.at);
        for (const m of ready) { way.splice(way.indexOf(m), 1); m.work(); }
        keeper.advance(1 / 60);
        for (const p of players) if (!p.cut && !p.asleep) { for (const b of p.waits.splice(0)) p.many.receive(b); p.many.advance(1 / 60); }
        each(now);
      }
    } };
  return w;
}
/** The game after each sure step, played by the list alone. */
function truth(keeper) {
  const game = toy(), out = [];
  game.begin({ seed: 5n, many: keeper.many });
  let was = nobody(keeper.many).seats;
  keeper.list.forEach((b, k) => { const t = readTurn(new Reader(b), was); was = t.seats; game.step(t, k); out.push(game.state); });
  return out;
}
/** What is put by on this machine is the game of the list. */
const right = (p, all) => { const { base, kept } = p.many; assert.ok(base > 0); assert.equal(p.game.kept.get(kept)[0], all[base - 1]); };

for (const [name, line] of Object.entries({ near: { lag: 3, varies: 2 }, far: { lag: 60, varies: 30 }, bad: { lag: 120, varies: 150 }, 'with sixteen': { lag: 50, varies: 40, many: 16 } })) test(`all have the same game on lines that are ${name}`, () => {
  const w = world(line);
  for (let k = 0; k < w.keeper.many; k++) w.comes();
  w.runs(20);
  const all = truth(w.keeper);
  assert.equal(new Set(w.players.map((p) => p.many.seat)).size, w.keeper.many);
  w.players.forEach((p) => {
    assert.deepEqual(p.said, [['ready', p.many.seat]]);
    right(p, all);
    assert.ok(w.keeper.now - p.many.base < 60 + 45, 'it keeps up');
    assert.ok(p.game.kept.size === 1, `${p.game.kept.size} are put by`);
    assert.ok(p.many.stats.marks >= 15);
    assert.deepEqual(p.game.fresh, [...new Set(p.game.fresh)], 'a step is new once');
    p.many.close();
    assert.equal(p.game.kept.size, 0);
  });
  assert.equal(w.keeper.stats.apart, 0);
  assert.equal(w.keeper.stats.bad, 0);
  // nearly all presses come in time once the machines have found out how far ahead to be
  assert.ok(w.keeper.stats.late < w.keeper.now * w.keeper.many * (name === 'bad' ? 0.1 : 0.02), `${w.keeper.stats.late} of ${w.keeper.now * w.keeper.many} came late`);
});
test('one\'s own press shows at once, and the picture is ahead of the list no more than the line is long', () => {
  const w = world({ lag: 50, varies: 0 });
  w.comes(); w.runs(10);
  const { many } = w.players[0], ahead = [];
  w.runs(2, () => ahead.push(many.now - many.sure));
  // there and back is six steps, three go in one message each way
  assert.ok(Math.max(...ahead) <= 14 && Math.min(...ahead) >= 2, `${Math.min(...ahead)} to ${Math.max(...ahead)} steps`);
});
test('a press that comes too late counts in the next step, also a short one, and no turn of the mouse is lost', () => {
  const keeper = new Timekeeper({ seed: 1, many: 1, build: 'b', each: 1 }), g = keeper.comes({ send() {}, close() {} });
  g.receive(new Writer(HELLO).u8(VERSION).text('b').text('').done());
  keeper.advance(10 / 60);
  const w = new Writer(PRESSES).u32(0).u8(4);
  for (const [h, x] of [[1, 0.25], [2, 0.5], [0, 0.125], [4, 0]]) w.u32(h).f32(x).f32(0);
  g.receive(w.done());
  keeper.advance(2.01 / 60);
  assert.deepEqual(keeper.stats.late, 4);
  let was = nobody(1).seats; const turns = keeper.list.map((b) => { const t = readTurn(new Reader(b), was); was = t.seats; return t.seats[0]; });
  assert.deepEqual(turns.slice(-3), [[0, 0, 0], [7, 0.875, 0], [4, 0, 0]]);
});
test('whoever comes later plays the list from its beginning and is in the same game, and whoever comes back has the seat again', () => {
  const w = world();
  w.comes({ who: 'ana' }); w.runs(1); w.comes({ who: 'ben' }); w.runs(7);
  const late = w.comes({ who: 'cem' }); w.runs(6);
  assert.equal(late.many.seat, 2);
  assert.ok(late.game.fresh[0] > 400, 'the time before is not heard');
  w.players[1].leaves(); w.runs(4);
  assert.equal(w.keeper.last.seats[1], null);
  // a new one gets the seat that nobody had
  const other = w.comes({ who: 'dia' }), ben = w.comes({ who: 'ben' }); w.runs(5);
  assert.deepEqual([other.many.seat, ben.many.seat], [3, 1]);
  assert.ok(w.keeper.last.seats.every(Boolean));
  const fifth = w.comes({ who: 'eva' }); w.runs(1);
  assert.deepEqual(fifth.said, [['no', 'all seats are taken']]);
  const all = truth(w.keeper);
  for (const p of [w.players[0], late, other, ben]) right(p, all);
});
test('the same one from a new connection takes over from the old, which may be dead', () => {
  const w = world(), old = w.comes({ who: 'ana' }); w.runs(3);
  const again = w.comes({ who: 'ana' }); w.runs(2);
  assert.equal(again.many.seat, 0);
  assert.deepEqual(old.said.at(-1), ['no', 'you play somewhere else now']);
  assert.ok(old.closed);
});
test('a machine that slept is gone after three seconds, and back in the same game when it wakes', () => {
  const w = world(), p = w.comes(); w.runs(1); w.comes(); w.runs(5);
  p.asleep = true; w.runs(5);
  assert.equal(w.keeper.last.seats[0], null);
  p.asleep = false; w.runs(5);
  assert.ok(w.keeper.last.seats[0]);
  right(p, truth(w.keeper));
  assert.ok(p.many.now - p.many.sure < 20);
});
test('what the house tells comes to all in the same step, and no player can say it', () => {
  const w = world(), heard = [[], []];
  for (const k of [0, 1]) { const game = toy(), step = game.step; game.step = function (t, n, f) { for (const x of t.told) heard[k].push([n, x]); step.call(this, t, n, f); }; w.comes({ game }); }
  w.runs(3); w.keeper.tells('lift 3'); w.runs(1); for (let k = 0; k < 20; k++) w.keeper.tells(`light ${k}`); w.runs(3);
  const once = heard.map((l) => [...new Map(l.map((x) => [x[1], x])).values()]);
  assert.equal(once[0].length, 21);
  assert.deepEqual(once[0], once[1]);
  assert.equal(once[0][20][0] - once[0][1][0], 1, 'sixteen in a step, and the others in the next');
  assert.equal(w.keeper.tells('x'.repeat(1025)), false);
});
test('a machine whose game went its own way is told, and the others are not', () => {
  const w = world();
  w.comes(); w.comes(); const p = w.comes(); w.runs(3);
  const step = p.game.step; p.game.step = function (t, k, f) { step.call(this, k === 400 ? { ...t, seats: t.seats.map((s) => s && [s[0] ^ 1, s[1], s[2]]) } : t, k, f); };
  w.runs(8);
  assert.equal(p.said[1][0], 'apart');
  assert.ok(w.players.slice(0, 2).every((o) => o.said.length === 1));
});
test('a list that has grown too long lets nobody in, and says why', () => {
  const w = world(); w.comes(); w.keeper.most = 2000; w.runs(5);
  assert.ok(w.keeper.long === w.keeper.list.reduce((n, b) => n + b.length, 0) && w.keeper.long > 2000);
  const p = w.comes(); w.runs(1);
  assert.equal(p.said[0][0], 'no'); assert.match(p.said[0][1], /too long/);
  assert.equal(w.players[0].said.length, 1);
});
test('whoever comes later begins with the last whole game and what was pressed since, and nobody keeps what was before', () => {
  const w = world(), marks = [];
  for (let k = 0; k < 3; k++) w.comes({ game: toy(40000) });
  w.runs(100);
  const { keeper } = w;
  assert.deepEqual([keeper.stats.wholes, keeper.from, keeper.whole.length, keeper.list.length], [3, 5400, 40000, keeper.now - 5400]);
  const bytes = keeper.stats.bytes, late = w.comes({ game: toy(40000) }), all = w.players;
  late.game.mark = ((mark) => (n) => { const m = mark(n); marks.push(m); return m; })(late.game.mark);
  w.runs(1);
  assert.deepEqual(late.said, [['ready', 3]]);
  assert.ok(keeper.stats.bytes - bytes < 80000, `${keeper.stats.bytes - bytes} bytes`);
  assert.ok(late.game.fresh[0] >= 6000);
  w.runs(40);
  assert.ok(marks.length > 30);
  assert.equal(keeper.long, keeper.list.reduce((n, b) => n + b.length, 0));
  assert.deepEqual([keeper.stats.apart, keeper.stats.bad, keeper.stats.wholes, keeper.from], [0, 0, 4, 7200]);
  // all go, and the game waits for them
  for (const p of all) p.leaves();
  w.runs(1); const { now } = keeper; w.runs(60);
  assert.equal(keeper.now, now);
  const again = [w.comes({ game: toy(40000) }), w.comes({ game: toy(40000) })]; w.runs(5);
  for (const p of again) assert.equal(p.said[0][0], 'ready');
  assert.equal(keeper.stats.apart, 0);
});
test('a machine that went apart gets the right game again', () => {
  const w = world();
  w.comes({ game: toy(50) }); w.comes({ game: toy(50) }); const p = w.comes({ game: toy(50) });
  // the same fault each time that he plays this step
  const step = p.game.step; p.game.step = function (t, k, f) { step.call(this, k === 1900 ? { ...t, seats: t.seats.map((s) => s && [s[0] ^ 1, s[1], s[2]]) } : t, k, f); };
  const said = () => p.said.map(([what]) => what);
  w.runs(34);
  assert.deepEqual(said().slice(0, 4), ['ready', 'apart', 'ready', 'apart']);
  // the next time is after a minute, from a later game
  w.runs(62);
  assert.equal(said().filter((what) => what === 'ready').length, 3);
  const { apart } = w.keeper.stats; w.runs(10);
  assert.equal(w.keeper.stats.apart, apart);
  assert.equal(p.said.at(-1)[0], 'ready');
  assert.equal(p.game.kept.size, 1);
});
test('one who gives a false whole game is not believed', () => {
  const w = world();
  for (let k = 0; k < 3; k++) w.comes({ game: toy(20000) });
  const send = w.players[1].guest.receive;
  // the right number, and other bytes behind it
  w.players[1].guest.receive = (b) => send(b[0] === PART ? b.map((x, k) => (k === 9 ? x ^ 1 : x)) : b);
  w.runs(95);
  const { keeper } = w;
  // of three times two are asked: he is among them twice
  assert.equal(keeper.stats.wholes, 1);
  for (const b of keeper.whole.slice(6)) assert.equal(b, 9);
  assert.equal(keeper.stats.bad, 0);
});
/** One who writes messages by hand. `gives`: the bytes that he gives when he is asked. */
function forger(w, gives) {
  const f = { asked: [], got: [] }, g = w.keeper.comes({ send(b) { f.got.push(b[0]); if (b[0] === GIVE) { f.asked.push(new Reader(b.subarray(1)).u32()); if (gives) f.gives(); } }, close() {} });
  f.gives = () => g.receive(new Writer(PART).u32(f.asked.at(-1)).bytes(gives ?? FALSE).done());
  f.marks = (at, bytes = null, n = 5) => g.receive(new Writer(MARKED).u32(at).u32(bytes ? sum(bytes) : n).u32(bytes?.length ?? 0).done());
  f.there = () => g.receive(new Writer(PRESSES).u32(w.keeper.now).u8(1).u32(0).f32(0).f32(0).done());
  g.receive(new Writer(HELLO).u8(VERSION).text('toy 1').text('').done());
  return f;
}
const FALSE = new Uint8Array(50).fill(0xee);
test('one who votes twice, or votes and comes again, gives nobody a false game', () => {
  const w = world({ many: 6 });
  for (let k = 0; k < 3; k++) w.comes({ game: toy(50) });
  w.runs(5);
  let f = forger(w, FALSE), last = 0;
  w.runs(45, () => {
    const { now } = w.keeper, at = Math.floor(now / 1800) * 1800;
    if (now % 60 === 0) f.there();
    if (at && now >= at && now < at + 400) { f.marks(at, null, now); f.marks(at, FALSE); }
    if (at && now > at + 20 && last !== at) { last = at; f = forger(w, FALSE); f.marks(at, FALSE); }
  });
  assert.equal(w.keeper.stats.wholes, 1);
  assert.notEqual(w.keeper.whole[10], 0xee);
  assert.deepEqual(f.asked, []);
  const late = w.comes({ game: toy(50) }); w.runs(2);
  const at = (p) => p.game.kept.get(p.many.kept)[0]; assert.equal(late.many.base, w.players[0].many.base); assert.equal(at(late), at(w.players[0]));
  for (const p of w.players) assert.ok(p.said.every(([what]) => what === 'ready'));
});
test('of two who differ nobody is believed, and nobody gets the other\'s game', () => {
  const w = world(), f = forger(w, FALSE), p = w.comes({ game: toy(50) });
  w.runs(70, () => { const { now } = w.keeper; if (now % 60 === 0) { f.there(); if (now) f.marks(now, FALSE); } });
  assert.deepEqual([f.asked, w.keeper.from, w.keeper.whole], [[], 0, null]);
  assert.ok(f.got.includes(APART) && p.said.some(([what]) => what === 'apart'));
  assert.equal(p.said.filter(([what]) => what === 'ready').length, 1);
});
test('an answer that comes much too late counts for nothing, and people still get in', () => {
  const w = world(), f = forger(w);
  w.runs(110, () => { const { now } = w.keeper; if (now % 60 === 0) f.there(); if (now === 1800) f.marks(1800, FALSE); });
  assert.deepEqual(f.asked, [1800]);
  f.gives();
  assert.equal(w.keeper.whole, null);
  const p = w.comes({ game: toy(50) }); w.runs(1);
  assert.deepEqual(p.said, [['ready', 1]]);
});
test('messages that would end beside a compared step are refused', () => {
  for (const each of [0, 7, 1.5, 120, -1]) assert.throws(() => new Timekeeper({ seed: 1, many: 1, each }), /can't be sent/);
});
test('a whole game that is too long isn\'t asked for, and one says so', () => {
  const w = world(), p = w.comes({ game: toy(MOST_WHOLE + 1) }); w.runs(65);
  assert.deepEqual(p.said, [['ready', 0], ['large', MOST_WHOLE + 1]]);
  assert.deepEqual([w.keeper.from, w.keeper.stats.wholes], [0, 0]);
});
test('messages that no player would send end the connection and change nothing', () => {
  const press = (from, n, ...x) => { const w = new Writer(PRESSES).u32(from).u8(n); for (const v of x) w.f32(v); return w.done(); };
  const bad = { empty: new Uint8Array(0), unknown: new Uint8Array([99]), cut: press(0, 3, 0, 0, 0), long: press(0, 0, 1), many: press(0, 255), 'far ahead': press(4e9, 1, 0, 0, 0), 'no number': press(0, 1, 0, NaN, 0), endless: press(0, 1, 0, 0, Infinity), 'hello again': new Writer(HELLO).u8(VERSION).text('b').text('').done() };
  for (const [name, b] of Object.entries(bad)) {
    const keeper = new Timekeeper({ seed: 1, many: 2, build: 'b' }), out = []; let closed = 0;
    const g = keeper.comes({ send: (x) => out.push(x), close: () => { closed++; } });
    g.receive(new Writer(HELLO).u8(VERSION).text('b').text('').done());
    g.receive(b); g.receive(b);
    assert.deepEqual([out.at(-1)[0], closed, keeper.guests.size], [NO, 1, 0], name);
    keeper.advance(1);
    assert.equal(keeper.now, 0);
  }
  for (const hello of [new Writer(HELLO).u8(1).text('b').text(''), new Writer(HELLO).u8(VERSION).text('other').text(''), new Writer(HELLO).u8(VERSION).text('b').text('x'.repeat(65)), new Writer(PRESSES).u32(0).u8(0)]) {
    const keeper = new Timekeeper({ seed: 1, many: 2, build: 'b' }), out = [], g = keeper.comes({ send: (x) => out.push(x), close() {} });
    g.receive(hello.done());
    assert.equal(out[0][0], NO);
  }
  const keeper = new Timekeeper({ seed: 1, many: 1, build: 'b' }), out = [], g = keeper.comes({ send: (x) => out.push(x), close() {} });
  g.receive(new Writer(HELLO).u8(VERSION).text('b').text('').done());
  for (let k = 0; k < 300; k++) g.receive(new Writer(MARKED).u32(0).u32(k).done());
  assert.equal(out.at(-1)[0], NO, 'too many messages');
});
test('a long message is written right wherever in it the room runs out', () => {
  for (let before = 245; before < 260; before++) {
    const w = new Writer().bytes(new Uint8Array(before)).u8(1).u16(2).u32(3).u64(4n).f32(0.5), r = new Reader(w.done());
    r.bytes(before);
    assert.deepEqual([r.u8(), r.u16(), r.u32(), r.u64(), r.f32(), r.over], [1, 2, 3, 4n, 0.5, true]);
  }
});
test('a turn is written and read the same, and only what is new takes room', () => {
  let was = nobody(16).seats, read = was;
  for (const seats of [[[5, 0.5, -0.25], ...Array(15).fill(null)], [[5, 0, 0], ...Array(15).fill([1, 0, 0])], Array(16).fill([0, 0, 1]), Array(16).fill([0, 0, 0]), Array(16).fill(null)]) {
    const w = new Writer(); writeTurn(w, { seats, told: ['ü', ''] }, was); was = seats;
    const r = new Reader(w.done()), t = readTurn(r, read); read = t.seats;
    assert.ok(r.over); assert.deepEqual(t, { seats, told: ['ü', ''] });
  }
  const still = Array(16).fill([3, 0, 0]), w = new Writer(); writeTurn(w, { seats: still, told: [] }, still);
  assert.equal(w.n, 4);
});
test('a seat is kept for whoever sat there a while, as long as others play', () => {
  const keeper = new Timekeeper({ seed: 1n, many: 2, build: 'toy', keeps: 3600 });
  const comes = (who) => { const g = keeper.comes({ send() {}, close() {} }); g.receive(new Writer(HELLO).u8(VERSION).text('toy').text(who).done()); return g; }, runs = (s) => { for (let k = 0; k < s * 4; k++) keeper.advance(0.25); };
  const a = comes('a'); let b = comes('b');
  runs(11); b.leaves();
  assert.equal(comes('c').seat, null);
  b = comes('b'); assert.equal(b.seat, 1);
  b.leaves(); assert.equal(comes('c').seat, null);    // twice in a row, too
  b = comes('b'); assert.equal(b.seat, 1);
  b.leaves(); runs(61); b = comes('x'); assert.equal(b.seat, 1);
  runs(2); b.leaves();
  const c = comes('c'); assert.equal(c.seat, 1);      // two seconds are no while
  runs(11); c.leaves(); runs(61);
  const d = comes('d'); assert.equal(d.seat, 1);      // and it isn't for ever
  runs(11); d.leaves(); a.leaves();
  assert.notEqual(comes('e').seat, null);             // nobody plays: whoever comes gets one
});
