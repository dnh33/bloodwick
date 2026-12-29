// Two players: the same game on two machines over a bad line, and what is put by is given back.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Pair } from '../web/pair.js';

/** A small game: every press changes all that comes after it. */
function toy() {
  const kept = new Map();
  let state = 1, next = 1;
  return { kept, get state() { return state; }, keep: () => { kept.set(next, state); return next++; }, back: (n) => { assert.ok(kept.has(n)); state = kept.get(n); }, mark: (n) => kept.get(n) >>> 0,
    drop: (n) => { assert.ok(kept.delete(n), 'dropped twice'); }, step([a, x], [b, y]) { state = Math.imul(state ^ (a * 31 + b * 17 + x * 1000 + y * 3000), 0x01000193) >>> 0; } };
}
/** Plays `seconds` with two of them. `line`: thousandths of a second on the way, how much that varies, and which part gets lost. */
function played({ lag, varies, lost, sleeps = false, seconds = 30, spoils = 0, mend = true, strange = false }) {
  let chance = 7, now = 0;
  const random = () => (chance = (chance * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, way = [], said = [];
  const two = [0, 1].map((seat) => { const game = toy(); if (strange && seat) { const mark = game.mark; game.mark = (n) => (mark(n) ^ 1) >>> 0; } return { game, pair: new Pair({ mend, seat, game, say: (w) => said.push(w), read: () => [random() < 0.1 ? 1 << (random() * 8) : 0, Math.fround(random() * 0.01), 0], send: (b) => { if (random() >= lost) way.push({ at: now + (lag + random() * varies) / 1000, to: 1 - seat, b }); } }) }; });
  for (let f = 0; f < seconds * 60; f++) {
    now = f / 60;
    for (let i = way.length; i--;) if (way[i].at <= now) { const [m] = way.splice(i, 1); two[m.to].pair.receive(m.b); }
    if (spoils && f === spoils) two[0].pair.his[two[0].pair.his.length - 1] = [99, 0, 0];
    two[0].pair.advance(1 / 60);
    if (!sleeps || now < 5 || now > 7) two[1].pair.advance(1 / 60);
  }
  return { two, said };
}
for (const [name, line] of Object.entries({ near: { lag: 10, varies: 5, lost: 0 }, far: { lag: 90, varies: 30, lost: 0.03 }, bad: { lag: 140, varies: 80, lost: 0.15 }, 'asleep for two seconds': { lag: 40, varies: 10, lost: 0.01, sleeps: true } })) test(`both have the same game on a line that is ${name}`, () => {
  const { two, said } = played(line);
  assert.deepEqual(said, []);
  for (const { pair, game } of two) {
    assert.ok(pair.key.at >= 1500, `the same up to step ${pair.key.at}`);
    assert.ok(game.kept.size < 40, `${game.kept.size} are put by`);
    pair.close();
    assert.equal(game.kept.size, 0, 'all was dropped');
  }
  assert.equal(two[0].pair.key.inputs, two[1].pair.key.inputs);
});
test('a press that came wrong is found and mended', () => {
  const { two, said } = played({ lag: 30, varies: 5, lost: 0, spoils: 600 });
  assert.ok(said.includes('apart') && said.includes('mended'), said.join(' '));
  assert.ok(two[0].pair.key.at >= 1500);
});
test('two that can\'t be brought together any more put nothing more by', () => {
  for (const mend of [true, false]) {
    // the second one's game goes its own way at every step
    const { two, said } = played({ lag: 30, varies: 5, lost: 0, seconds: 90, mend, strange: true });
    assert.equal(said.filter((w) => w === (mend ? 'lost' : 'apart')).length, 2, said.join(' '));
    for (const { pair, game } of two) { assert.ok(game.kept.size < 40, `${game.kept.size} are put by`); pair.close(); assert.equal(game.kept.size, 0); }
  }
});
test('messages that no friend would send change nothing', () => {
  const game = toy(), pair = new Pair({ seat: 0, game, read: () => [0, 0, 0], send() {} });
  for (const b of [new Uint8Array(0), new Uint8Array(5), new Uint8Array(37).fill(255), new Uint8Array(400).fill(7)]) assert.equal(pair.receive(b), false);
  assert.equal(pair.stats.bad, 4);
});
