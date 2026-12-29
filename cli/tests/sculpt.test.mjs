// The sculptor's file: its numbers are rounded, and the bounds it names are exactly those of the rounded corners.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Model, ball, loft } from '../../starters/art/sculpt.mjs';

test('a sculpted .glb names the bounds of its corners as they are after rounding', (t) => {
  let glb;
  t.mock.method(fs, 'writeFileSync', (_, bytes) => { glb = bytes; });
  const m = new Model('pebble');
  // a name with letters of two bytes, so that the description's length is counted in bytes
  m.stuff('stone_größe', { color: 0x887766 }).sheet(ball([0.1234567, 0.7654321, -0.3141592], [0.3333333, 0.2222222, 0.1111111]), 12, 8);
  m.skin('pebble', 64).sheet(loft([[-0.1234567, 0, 0, 0.1, 0.1], [0, 0.7654321, 0, 0.07, 0.07]]), [8, 6], [48, 48], () => ({ c: [0.5, 0.4, 0.3], r: 0.8, m: 0, h: 0 }));
  m.save('nowhere');

  const long = glb.readUInt32LE(12), from = 28 + long;
  assert.equal(long % 4, 0, 'the description ends on a step of four');
  assert.equal(glb.readUInt32LE(8), glb.length, 'the whole length');
  assert.equal(from + glb.readUInt32LE(20 + long), glb.length, 'the length of the data');
  const doc = JSON.parse(glb.subarray(20, 20 + long)), bounded = doc.accessors.filter((a) => a.min);
  assert.equal(bounded.length, 5, 'lists with bounds');
  for (const a of bounded) {
    const v = doc.bufferViews[a.bufferView], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < a.count * 3; i++) {
      const x = glb.readFloatLE(from + v.byteOffset + i * 4);
      lo[i % 3] = Math.min(lo[i % 3], x); hi[i % 3] = Math.max(hi[i % 3], x);
    }
    assert.deepEqual([a.min, a.max], [lo, hi]);
  }
});
