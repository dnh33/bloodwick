// What Blood keeps for a folder goes with the folder, and nothing else does. The last test needs what `orc doctor
// --install` brings.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { storesIn, throwAway } from '../lib/cache.mjs';
import { game } from './kit.mjs';
import { importable, link } from './windows.mjs';

const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orc-cache-')));
after(() => fs.rmSync(base, { recursive: true, force: true }));
let n = 0;
/** A cache of made-up stores, one for each folder. */
const made = (...folders) => {
  const cache = path.join(base, `cache${++n}`), ws = path.join(cache, 'v1/ws');
  fs.mkdirSync(path.join(cache, 'v1/locks'), { recursive: true });
  folders.forEach((folder, i) => {
    const key = String(i).padStart(32, '0'), at = path.join(ws, key);
    fs.mkdirSync(path.join(at, 'f36/k2'), { recursive: true });
    fs.writeFileSync(path.join(at, 'f36/k2/objects'), 'x');
    fs.writeFileSync(path.join(at, 'origin'), JSON.stringify({ version: 1, physical_path: folder }));
    fs.writeFileSync(path.join(cache, 'v1/locks', `${key}.lock`), '');
  });
  return { cache, ws };
};
const folder = (name) => { const at = path.join(base, name); fs.mkdirSync(at, { recursive: true }); return at; };
const left = (cache) => storesIn(cache).map((s) => path.relative(base, s.folder)).sort();

test('a folder goes with its stores and those of the folders in it; its neighbours stay', () => {
  const at = folder('game'), { cache } = made(at, path.join(at, 'one/two'), folder('game-2'), base, path.join(base, 'long gone'));
  throwAway(at, cache);
  assert.ok(!fs.existsSync(at));
  assert.deepEqual(left(cache), ['', 'game-2', 'long gone']);
  assert.equal(fs.readdirSync(path.join(cache, 'v1/locks')).length, 3);
  throwAway(at, cache);      // a second time does nothing
  assert.equal(left(cache).length, 3);
});

test('a folder named through a link: the real one is meant in the store, and a link itself is left alone', () => {
  const at = folder('real/game'), { cache } = made(at), way = path.join(base, 'way');
  link(path.join(base, 'real'), way);
  link(at, path.join(base, 'straight'));
  throwAway(path.join(base, 'straight'), cache);
  assert.equal(left(cache).length, 1);
  assert.ok(fs.existsSync(at));
  throwAway(path.join(way, 'game'), cache);
  assert.equal(left(cache).length, 0);
});

test('what is no store of Blood is not touched, and no link is followed', () => {
  const at = folder('mine'), { cache, ws } = made(at), other = made(at);
  const outside = folder('outside');
  fs.writeFileSync(path.join(outside, 'origin'), JSON.stringify({ physical_path: at }));
  link(outside, path.join(ws, 'a'.repeat(32)));                       // a store that is a link
  link(outside, path.join(ws, '0'.repeat(32), 'f36/link'));           // a link inside a store
  for (const [name, note] of [['notes', JSON.stringify({ physical_path: at })], ['b'.repeat(32), 'half a no'], ['c'.repeat(32), '{}']]) { fs.mkdirSync(path.join(ws, name)); fs.writeFileSync(path.join(ws, name, 'origin'), note); }
  // A cache whose stores lie elsewhere, behind a link.
  const bent = path.join(base, 'bent');
  fs.mkdirSync(path.join(bent, 'v1'), { recursive: true });
  link(other.ws, path.join(bent, 'v1/ws'));
  assert.deepEqual(storesIn(bent), []);
  throwAway(at, cache);
  assert.deepEqual(fs.readdirSync(ws).sort(), ['a'.repeat(32), 'b'.repeat(32), 'c'.repeat(32), 'notes']);
  assert.ok(fs.existsSync(path.join(outside, 'origin')));
  assert.equal(left(other.cache).length, 1);
});

test('ended halfway, it can be done again: the folder is the last to go, and half a store is still known', () => {
  const at = folder('half'), { cache, ws } = made(at, path.join(at, 'in')), rm = fs.rmSync;
  let left = 2;
  fs.rmSync = (...a) => { if (left-- === 0) throw Error('ended here'); return rm(...a); };
  try { assert.throws(() => throwAway(at, cache), /ended here/); } finally { fs.rmSync = rm; }
  assert.ok(fs.existsSync(at));
  assert.ok(fs.readdirSync(ws).length > 0);
  throwAway(at, cache);
  assert.ok(!fs.existsSync(at));
  assert.deepEqual(fs.readdirSync(ws), []);
});

test('a note with .. in it is nobody\'s, and locks behind a link stay', () => {
  const at = folder('dots'), { cache } = made(`${at}${path.sep}..${path.sep}precious`, at), locks = path.join(cache, 'v1/locks'), outside = folder('locks outside');
  fs.rmSync(locks, { recursive: true });
  link(outside, locks);
  fs.writeFileSync(path.join(outside, `${'1'.padStart(32, '0')}.lock`), '');
  throwAway(at, cache);
  assert.deepEqual(fs.readdirSync(path.join(cache, 'v1/ws')), ['0'.repeat(32)]);
  assert.equal(fs.readdirSync(outside).length, 1);
});

test('stores that somebody else removes at the same moment disturb nobody', async () => {
  const mine = Array.from({ length: 4 }, (_, i) => folder(`side/${i}`)), { cache, ws } = made(...Array.from({ length: 200 }, (_, i) => path.join(mine[i % 4], String(i))));
  const run = (at) => new Promise((done) => { let err = ''; const c = spawn(process.execPath, ['--input-type=module', '-e', `(await import(${importable(path.join(import.meta.dirname, '../lib/cache.mjs'))})).throwAway(${JSON.stringify(at)}, ${JSON.stringify(cache)})`]); c.stderr.on('data', (d) => { err += d; }); c.on('close', (code) => done({ code, err })); });
  for (const r of await Promise.all([...mine, ...mine].map(run))) assert.equal(r.code, 0, r.err);
  assert.deepEqual(fs.readdirSync(ws), []);
});

test('a test game leaves nothing in the cache', async () => {
  const g = game(), real = fs.realpathSync.native(g.at), its = () => storesIn().filter((s) => s.folder === real).length;
  try {
    await g.orc('blood', 'map', '--json');
    assert.equal(its(), 1, 'Blood keeps a store for each folder. If it no longer does, or notes the folder in another way, cli/lib/cache.mjs is out of date');
  } finally { g.end(); }
  assert.equal(its(), 0);
});
