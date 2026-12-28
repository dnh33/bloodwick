// What finished jobs leave in a game: large pictures have to reach the graphics card before they fill the game's memory.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game, WAITING } from '../web/game.js';

/** A game whose module only keeps what it is given, until `orc_clear`. */
function game() {
  const g = Object.create(Game.prototype), held = [];
  g.i = {
    send: (name, bytes) => { assert.equal(name, 'orc_job_done'); held.push(bytes.length); },
    receive: (name) => { assert.equal(name, 'orc_commands'); return new Uint8Array([held.length]); },
    call: (name) => { assert.equal(name, 'orc_clear'); held.length = 0; },
  };
  return { g, waits: () => held.reduce((n, b) => n + b, 0) };
}
const picture = { length: WAITING / 4 };

test('many large pictures go to the card while the game still loads', () => {
  const { g, waits } = game(), flushed = [];
  g.flush = (stream) => flushed.push(stream[0]);
  for (let i = 0; i < 10; i++) { g.jobDone(picture); assert.ok(waits() < WAITING, `${waits()} bytes wait`); }
  assert.deepEqual(flushed, [4, 4]);
  assert.equal(waits(), 2 * picture.length, 'the rest waits for the first picture');
});

test('without a card they stay where they are', () => {
  const { g, waits } = game();
  for (let i = 0; i < 5; i++) g.jobDone(picture);
  assert.equal(waits(), 5 * picture.length);
});
