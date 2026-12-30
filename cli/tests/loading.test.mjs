// How evenly the loading page fills: the guess of cli/web/main.js, played through with made-up lines and cards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const main = fs.readFileSync(new URL('../web/main.js', import.meta.url), 'utf8'), from = main.indexOf('const FILES ='), to = main.indexOf('/** The bytes of an answer');
const fresh = () => new Function('document', 'performance', `${main.slice(from, to)}; return coming;`)({ querySelector: () => ({ textContent: '{"game.wasm":2,"assets/a":98}' }) }, { now: () => 0 });
const within = (x) => Math.max(0, Math.min(1, x));
/** What it shows every 50 ms. Times in seconds: when the first byte and the last file come, when the game itself runs, and how many of its programs are there at t. */
function visit({ first, last, runs, programs, end }) {
  const c = fresh(), shown = [];
  let host = null;
  for (let t = 0; t <= end; t += 0.05) {
    const there = within((t - first) / (last - first));
    c.got.set('assets/a', 98 * there);
    if (there === 1) c.done.add('assets/a');
    if (t >= runs) { c.done.add('game.wasm'); host ??= { asked: 100, made: 0 }; c.host = host; c.wanted = ['assets/a']; host.made = Math.floor(100 * within(programs(t - runs))); }
    shown.push(c.part(t * 1000));
  }
  return shown;
}

test('the colour rises evenly on a fast line and on a slow one, never back and never in a jump', () => {
  const visits = {
    // As measured: the files are there soon, most programs soon after, and the last few take most of the time.
    'fast line, large programs': { first: 0.3, last: 2.4, runs: 2.8, programs: (t) => (t < 2.4 ? 0.775 * t / 2.4 : 0.775 + 0.225 * (t - 2.4) / 7.5), end: 13 },
    'fast line, even programs': { first: 0.3, last: 2.4, runs: 2.8, programs: (t) => t / 9.5, end: 13 },
    'slow line': { first: 0.3, last: 45, runs: 2, programs: (t) => t / 3, end: 45.5 },
    'slow line, slow card': { first: 0.3, last: 20, runs: 2, programs: (t) => t / 28, end: 31 },
  };
  for (const [name, v] of Object.entries(visits)) {
    const shown = visit(v), n = shown.length - 1;
    for (let i = 1; i <= n; i++) assert.ok(shown[i] >= shown[i - 1] && shown[i] - shown[i - 1] < 0.02, `${name}: from ${shown[i - 1]} to ${shown[i]}`);
    for (const at of [0.25, 0.5, 0.75]) assert.ok(Math.abs(shown[Math.round(n * at)] - at) < 0.25, `${name}: ${shown[Math.round(n * at)]} after ${at} of the time`);
    assert.ok(shown[n] > 0.9 && shown[n] < 1, `${name}: ${shown[n]} at the end`);
  }
});

test('a line on which nothing comes, and a first picture that takes long, don\'t look finished', () => {
  let shown = visit({ first: 1e6, last: 2e6, runs: 1e6, programs: () => 0, end: 60 });
  assert.ok(shown.at(-1) <= 0.2, `${shown.at(-1)}`);
  // A first picture that takes long: it goes on, but is never full by itself.
  shown = visit({ first: 0.1, last: 2, runs: 1, programs: (t) => t / 4, end: 40 });
  assert.ok(shown[140] < 0.95 && shown.at(-1) > shown[140] && shown.at(-1) < 0.995, `${shown[140]} ${shown.at(-1)}`);
});
