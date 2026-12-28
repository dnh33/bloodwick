// Moving, taking away and reading while others hold the same files.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { move, patiently, remove } from '../lib/move.mjs';
import { WINDOWS } from './windows.mjs';

const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-move-')), file = (...f) => path.join(at, ...f);
after(() => fs.rmSync(at, { recursive: true, force: true }));
const refuses = (times, code) => { let n = 0; return () => { if (n++ < times) throw Object.assign(Error(code), { code }); return n; }; };

test('what Windows refuses for a moment is tried again; what stays refused, and everything else, is told', () => {
  assert.equal(patiently(refuses(3, 'EPERM'), { windows: true }), 4);
  assert.throws(() => patiently(refuses(1, 'EPERM'), { windows: false }), /EPERM/);
  assert.throws(() => patiently(refuses(1, 'ENOENT'), { windows: true }), /ENOENT/);
  assert.throws(() => patiently(refuses(1e9, 'EBUSY'), { windows: true, patience: 60 }), /EBUSY/);
  assert.throws(() => patiently(refuses(1, 'EPERM'), { windows: true, never: () => true }), /EPERM/);
});

test('a file takes the place of another, a folder never that of a full one, and that is said at once', () => {
  for (const f of ['a', 'b']) { fs.writeFileSync(file(f), f); fs.mkdirSync(file(`${f}s`)); fs.writeFileSync(file(`${f}s`, 'x'), f); }
  move(file('a'), file('b'));
  assert.equal(fs.readFileSync(file('b'), 'utf8'), 'a');
  const from = performance.now();
  assert.throws(() => move(file('as'), file('bs')));
  assert.throws(() => move(file('gone'), file('c')), { code: 'ENOENT' });
  assert.ok(performance.now() - from < 1000);
  assert.equal(fs.readFileSync(file('bs', 'x'), 'utf8'), 'b');
});

test('a file that somebody has open can be replaced as soon as it is let go', { skip: !WINDOWS }, async () => {
  const { spawn } = await import('node:child_process');
  fs.writeFileSync(file('held'), 'old');
  fs.writeFileSync(file('new'), 'new');
  const c = spawn(process.execPath, ['-e', `const h = require('fs').openSync(${JSON.stringify(file('held'))}); console.log('has it'); setTimeout(() => require('fs').closeSync(h), 700)`]);
  await new Promise((done) => { c.stdout.once('data', done); });
  assert.throws(() => fs.renameSync(file('new'), file('held')), { code: 'EPERM' });
  move(file('new'), file('held'));
  assert.equal(fs.readFileSync(file('held'), 'utf8'), 'new');
  remove(file('held'));
  remove(file('held'));      // nothing there is no mistake
});
