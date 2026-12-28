// The benchmark of the page, with a made-up card: what it adds up, and that it lets go of the card's clock.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bench } from '../web/bench.js';

const shadow = { targets: [], depth: 900, layer: 0, mip: 0, width: 1024, height: 1024, draws: 3, triangles: 2e6, ms: 1.5 };
const light = { targets: [50], depth: 51, layer: 0, mip: 0, width: 1920, height: 1080, draws: 10, triangles: 1e6, ms: 4.5 };
/** Measures 40 pictures of 20 milliseconds, after those that don't count. `times`: whether the card gives any. */
function measured(times) {
  const page = { style: {}, remove() { this.gone = true; } }, before = [globalThis.document, performance.now, console.log];
  let now = 0, told = null;
  globalThis.document = { createElement: () => page, body: { append() {} } };
  performance.now = () => now;
  console.log = () => {};
  try {
    const host = { context: { canvas: { width: 1920, height: 1080 } }, time(f) { told = times ? f : null; return !f || times; } }, bench = new Bench(host, () => [960, 540]);
    bench.start();
    for (let i = 0; i < 60 + 40; i++) {
      now += 20;
      // the last one comes when enough time has gone by
      if (i === 99) now += 6000;
      told?.([shadow, light]);
      if (i === 70) told?.([{ ...shadow, ms: null }, light]);
      bench.picture(20, 2, { passes: 2, draws: 13, triangles: 3e6 });
    }
    assert.equal(told, null, 'the clock stands when it is done');
    const text = page.textContent;
    bench.toggle();
    assert.ok(page.gone);
    return text;
  } finally { [globalThis.document, performance.now, console.log] = before; }
}

test('the passes are added up, the dearest first, and a picture that the card could not time is left out', () => {
  const text = measured(true), rows = text.split('\n').filter((l) => /%/.test(l));
  assert.match(text, /50\.0 pictures a second: 20\.0 ms each/);
  assert.match(text, /light 960 x 540/);
  assert.match(text, /graphics card {3}6\.0 ms a picture/);
  assert.match(rows[0], /4\.50 +75% +1 +10 +1\.00 M +1 picture 1920 x 1080/);
  assert.match(rows[1], /1\.50 +25% +1 +3 +2\.00 M +depth only \(shadows\) 1024 x 1024/);
});

test('a card that gives no times is said to give none, and the rest still stands', () => {
  assert.match(measured(false), /no times[^]*2 passes, 13 draws, 3\.00 M triangles/);
});
