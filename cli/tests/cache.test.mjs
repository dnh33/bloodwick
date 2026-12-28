// What Blood keeps for a folder goes with the folder, and the whole stays below its ceiling.
// Only made-up caches here; what Blood itself does with one is in cache-build.test.mjs.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { afterBuild, chosen, isOurs, limitOf, look, storesIn, throwAway, tidy, working } from '../lib/cache.mjs';
import { WINDOWS, importable, link } from './windows.mjs';

const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orc-cache-')));
after(() => fs.rmSync(base, { recursive: true, force: true }));
let n = 0;
/** A cache of made-up stores, one for each folder, as if orc had made them. */
const made = (...folders) => {
  const r = foreign(...folders), notes = `${r.cache}.orc/made`;
  fs.mkdirSync(notes, { recursive: true });
  for (const f of folders) fs.writeFileSync(path.join(notes, crypto.createHash('sha256').update(f).digest('hex').slice(0, 32)), f);
  return r;
};
/** The same, made by a Blood that orc knows nothing of. */
function foreign(...folders) {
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
}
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

const LIB = path.join(import.meta.dirname, '../lib/cache.mjs');
/** Makes a store large, and as if it had been left alone for some hours. */
const aged = (ws, i, kb, hours) => {
  const at = path.join(ws, String(i).padStart(32, '0')), then = new Date(Date.now() - hours * 3600e3);
  fs.writeFileSync(path.join(at, 'f36/k2/objects'), Buffer.alloc(kb * 1024, 7));
  for (const f of ['f36/k2/objects', 'f36/k2', 'f36', 'origin', '.']) fs.utimesSync(path.join(at, f), then, then);
};
const HALF = 5e-4;      // GB: 500 kB

test('the limit is a number of GB, or off', () => {
  const file = path.join(base, 'cache-gb'), says = (t) => { fs.writeFileSync(file, t); return limitOf('', file); };
  assert.equal(limitOf('', path.join(base, 'no such file')), 5);
  assert.equal(says('100\n'), 100);
  assert.equal(says('off'), Infinity);
  for (const bad of ['', 'much', '-3', '5\n6']) assert.equal(says(bad), 5);
  assert.equal(limitOf('', base), 5);      // a folder can't be read
  says('100');
  assert.equal(limitOf('7', file), 7);
  assert.equal(limitOf('100'), 100);
  assert.equal(limitOf('0.5'), 0.5);
  for (const none of ['0', 'off', 'OFF']) assert.equal(limitOf(none), Infinity);
  for (const bad of ['5GB', '-1', 'much']) assert.throws(() => limitOf(bad), /is no size/);
});

test('over the limit, stores of deleted folders go first, then those not used for longest, and no more than needed', () => {
  const { cache, ws } = made(folder('t/old'), folder('t/older'), path.join(base, 't/deleted'), folder('t/fresh'), folder('t/mine'));
  aged(ws, 0, 200, 5); aged(ws, 1, 200, 9); aged(ws, 2, 200, 1); aged(ws, 3, 200, 0.01); aged(ws, 4, 200, 99);
  assert.deepEqual(tidy({ cache, limit: 1 }).removed, []);
  assert.equal(left(cache).length, 5);
  const keep = path.join(base, 't/mine');
  // 1000 kB are there and two have to go for 760, and the fresh one and mine are never taken.
  assert.deepEqual(tidy({ cache, limit: 7.6e-4, keep }).removed.map((s) => path.basename(s.folder)), ['deleted', 'older']);
  assert.deepEqual(tidy({ cache, limit: 1e-4, keep }).removed.map((s) => path.basename(s.folder)), ['old']);
  assert.deepEqual(left(cache), ['t/fresh', 't/mine']);
});

test('stores that orc did not make are never touched, however far over the limit and with --clean', async () => {
  const mine = path.join(base, 's/orc deleted'), theirs = [path.join(base, 's/theirs deleted'), folder('s/theirs')], { cache, ws } = foreign(mine, ...theirs);
  for (const i of [0, 1, 2]) aged(ws, i, 300, 900);
  const left = () => fs.readdirSync(ws).length;
  for (const how of [{ limit: 1e-9 }, { limit: 1e-9, all: true }, { limit: Infinity, all: true }]) assert.deepEqual(tidy({ cache, rests: 0, ...how }).removed, []);
  assert.equal(left(), 3);
  assert.deepEqual([look({ cache }).stores, look({ cache }).others], [[], 3]);
  // Now orc runs Blood in one of the folders. Only that one is orc's, not the other two and not what lies above it.
  fs.mkdirSync(mine);
  (await working(mine, cache)).ends();
  assert.deepEqual([mine, ...theirs, path.dirname(mine)].map((f) => isOurs(f, cache)), [true, false, false, false]);
  fs.rmSync(mine, { recursive: true });
  assert.deepEqual(tidy({ cache, limit: 1e-9, all: true, rests: 0 }).removed.map((s) => s.folder), [mine]);
  assert.equal(left(), 2);
  assert.ok(!isOurs(mine, cache));      // and if somebody else works there one day, it is theirs
});

test('a cache that is a link to another one is left alone', () => {
  const { cache, ws } = made(path.join(base, 'l/deleted')), house = folder('l/house/cache'), way = path.join(house, 'blood-0'), far = path.join(base, 'l/far');
  aged(ws, 0, 100, 50);
  link(cache, way);
  fs.cpSync(`${cache}.orc`, `${way}.orc`, { recursive: true });      // even with orc's notes beside it
  assert.deepEqual(tidy({ cache: way, limit: 1e-9, all: true, rests: 0 }).removed, []);
  link(path.dirname(cache), far);
  assert.deepEqual(tidy({ cache: path.join(far, path.basename(cache)), limit: 1e-9, all: true, rests: 0 }).removed, []);
  // Also not for a folder to be thrown away, and nothing is written there.
  const at = folder('l/thrown'), other = made(at), bent = path.join(house, 'blood-1');
  link(other.cache, bent);
  look({ cache: bent, anew: at });
  throwAway(at, bent);
  assert.ok(!fs.existsSync(at) && !fs.existsSync(`${bent}.orc`));
  assert.equal(fs.readdirSync(other.ws).length, 1);
  assert.equal(tidy({ cache, limit: 1e-9, all: true, rests: 0 }).removed.length, 1);
});

test('--clean takes everything of deleted folders, also below the limit, and only looking takes nothing', () => {
  const { cache, ws } = made(folder('u/here'), path.join(base, 'u/deleted'), path.join(base, 'u/just deleted'));
  aged(ws, 0, 100, 50); aged(ws, 1, 100, 50); aged(ws, 2, 100, 0.01);
  assert.deepEqual(chosen(look({ cache }), 5, { all: true }).map((s) => path.basename(s.folder)), ['deleted']);
  assert.equal(left(cache).length, 3);
  const r = tidy({ cache, limit: Infinity, all: true });
  assert.deepEqual(r.removed.map((s) => [path.basename(s.folder), s.gone]), [['deleted', true]]);
  assert.deepEqual(left(cache), ['u/here', 'u/just deleted']);
});

test('a folder that may not be looked at counts as there', { skip: WINDOWS ? 'a folder has no such mark there' : process.getuid() === 0 && 'root may look everywhere' }, () => {
  const shut = folder('shut'), { cache, ws } = made(path.join(shut, 'game'));
  aged(ws, 0, 100, 50);
  fs.chmodSync(shut, 0);
  try { assert.deepEqual(look({ cache }).stores.map((s) => s.gone), [false]); } finally { fs.chmodSync(shut, 0o700); }
});

test('sizes are kept from the last look, and use counts, also when Blood wrote nothing', () => {
  const { cache, ws } = made(folder('v/a'), folder('v/b'));
  aged(ws, 0, 300, 9); aged(ws, 1, 300, 5);
  const first = look({ cache }).bytes;
  assert.ok(first > 600e3);
  fs.writeFileSync(path.join(ws, '1'.padStart(32, '0'), 'f36/more'), Buffer.alloc(300 * 1024, 7));
  assert.equal(look({ cache }).bytes, first);
  assert.ok(look({ cache, anew: path.join(base, 'v/b') }).bytes > first + 250e3);
  aged(ws, 1, 300, 20);      // now b is the older one by its files, and was used just now
  assert.deepEqual(tidy({ cache, limit: HALF, rests: 0 }).removed.map((s) => path.basename(s.folder))[0], 'a');
});

test('without time to look, the size from before stays', () => {
  const at = folder('v/late'), { cache, ws } = made(at);
  aged(ws, 0, 300, 9);
  const before = look({ cache }).bytes, late = look({ cache, anew: at, until: 0 });
  assert.equal(late.whole, false);
  assert.equal(look({ cache }).bytes, before);
});

test('a mark that can\'t be written or removed stops no build', async () => {
  const at = folder('w/full'), { cache } = made(at), m = await working(at, cache), { writeFileSync, rmSync } = fs;
  fs.writeFileSync = fs.rmSync = () => { throw Error('no space left'); };
  try { m.runs(process.pid); m.ends(); } finally { Object.assign(fs, { writeFileSync, rmSync }); }
  assert.deepEqual(tidy({ cache, limit: 1e-9, rests: -1e6 }).removed, []);      // and the first mark still holds
  m.ends();
  // Numbers that are no process hold nothing: 0 would mean all of this group.
  fs.writeFileSync(path.join(`${cache}.orc/running`, 'zero'), `0\n${at}`);
  assert.equal(tidy({ cache, limit: 1e-9, rests: -1e6 }).removed.length, 1);
});

test('a store that somebody works with stays, also for a folder inside it; a dead program\'s mark holds nothing', async () => {
  const at = folder('w/game'), { cache, ws } = made(at);
  aged(ws, 0, 100, 50);
  fs.mkdirSync(path.join(at, 'game'));
  const m = await working(path.join(at, 'game'), cache);
  assert.deepEqual(tidy({ cache, limit: 1e-6 }).removed, []);
  m.ends();
  const dead = spawnSync(process.execPath, ['-e', '']).pid;
  fs.writeFileSync(path.join(`${cache}.orc/running`, `${dead}-1`), `${dead}\n${at}`);
  // Its own process is dead, and the Blood it started goes on: that one still counts.
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)']);
  fs.writeFileSync(path.join(`${cache}.orc/running`, `${dead}-2`), `${dead} ${child.pid}\n${at}`);
  try { assert.deepEqual(tidy({ cache, limit: 1e-6 }).removed, []); } finally { child.kill('SIGKILL'); await new Promise((r) => child.once('close', r)); }
  assert.equal(tidy({ cache, limit: 1e-6 }).removed.length, 1);
  assert.deepEqual(fs.readdirSync(`${cache}.orc/running`), []);
});

test('whoever begins while its store is being taken waits; a note of a dead program stops nobody', async () => {
  const at = folder('x/game'), { cache } = made(at), notes = `${cache}.orc/going`;
  fs.mkdirSync(notes, { recursive: true });
  fs.writeFileSync(path.join(notes, 'one'), `${process.pid}\n${at}`);
  let began = false;
  const begins = working(at, cache).then((m) => { began = true; return m; });
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(began, false);
  fs.rmSync(path.join(notes, 'one'));
  (await begins).ends();
  fs.writeFileSync(path.join(notes, 'two'), `${spawnSync(process.execPath, ['-e', '']).pid}\n${at}`);
  (await working(at, cache)).ends();
});

test('three that build and one that tidies, all the time: nobody ever loses a store at work', async () => {
  const { cache, ws } = made(), folders = [0, 1, 2].map((i) => folder(`y/${i}`));
  fs.mkdirSync(ws, { recursive: true });
  const builder = `
    import fs from 'node:fs'; import path from 'node:path';
    const { working } = await import(${importable(LIB)}), [, cache, folder, key] = process.argv, at = path.join(cache, 'v1/ws', key), until = Date.now() + 3000;
    let made = 0, turns = 0;
    for (; Date.now() < until; turns++) {
      const m = await working(folder, cache);
      if (!fs.existsSync(at)) { made++; fs.mkdirSync(at + '/f36', { recursive: true }); for (const f of ['origin', 'f36/a', 'f36/b']) fs.writeFileSync(path.join(at, f), f === 'origin' ? JSON.stringify({ physical_path: folder }) : 'x'); }
      for (let i = 0; i < 3; i++) { for (const f of ['origin', 'f36/a', 'f36/b']) if (!fs.existsSync(path.join(at, f))) { console.log('LOST ' + f); process.exit(1); } await new Promise((r) => setTimeout(r, 1)); }
      m.ends();
      await new Promise((r) => setTimeout(r, Math.random() * 4));
    }
    console.log(JSON.stringify({ made, turns }));`;
  const run = (f, i) => new Promise((done) => { let out = ''; const c = spawn(process.execPath, ['--input-type=module', '-e', builder, cache, f, String(i).repeat(32)]); c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (code) => done({ code, out })); });
  let works = true, taken = 0;
  const all = Promise.all(folders.map(run)).finally(() => { works = false; });
  while (works) { taken += tidy({ cache, limit: 1e-9, rests: -1e6 }).removed.length; await new Promise((r) => setTimeout(r, 1)); }
  for (const r of await all) assert.equal(r.code, 0, r.out);
  assert.ok(taken > 10, `only ${taken} were taken, so this tried nothing`);
});

test('a tidying that is killed leaves only whole stores, and the next one takes away the rest', async () => {
  const names = Array.from({ length: 150 }, (_, i) => path.join(base, 'z', String(i))), { cache, ws } = made(...names);
  names.forEach((_, i) => { const at = path.join(ws, String(i).padStart(32, '0')); for (let k = 0; k < 40; k++) fs.writeFileSync(path.join(at, 'f36', `o${k}`), 'x'); aged(ws, i, 20, 50); });
  const c = spawn(process.execPath, ['--input-type=module', '-e', `(await import(${importable(LIB)})).tidy({ cache: ${JSON.stringify(cache)}, limit: Infinity, all: true, rests: 0 })`]);
  const over = new Promise((r) => c.once('close', (code, signal) => r(signal)));
  while (fs.readdirSync(ws).length > 145) await new Promise((r) => setTimeout(r, 0));
  c.kill('SIGKILL');
  assert.equal(await over, 'SIGKILL', 'it was done before it could be killed, so this tried nothing');
  const rest = fs.readdirSync(ws);
  assert.ok(rest.length > 0 && rest.length < 150);
  for (const key of rest) assert.equal(fs.readdirSync(path.join(ws, key, 'f36')).length, 41, key);
  tidy({ cache, limit: Infinity, all: true, rests: 0 });
  for (const there of [ws, `${cache}.orc/gone`, `${cache}.orc/going`]) assert.deepEqual(fs.readdirSync(there), [], there);
});

test('tidying follows no link, and a cache behind one is left alone', () => {
  const at = path.join(base, 'q/deleted'), { cache, ws } = made(at), outside = folder('q/outside'), bent = path.join(base, 'bent2');
  fs.writeFileSync(path.join(outside, 'precious'), 'x');
  link(outside, path.join(ws, '0'.repeat(32), 'f36/link'));
  aged(ws, 0, 100, 50);
  fs.mkdirSync(path.join(bent, 'v1'), { recursive: true });
  link(ws, path.join(bent, 'v1/ws'));
  assert.deepEqual(tidy({ cache: bent, limit: 1e-6, all: true, rests: 0 }).removed, []);
  assert.equal(tidy({ cache, limit: 1e-6, all: true, rests: 0 }).removed.length, 1);
  assert.ok(fs.existsSync(path.join(outside, 'precious')));
});

test('off clears nothing after a build, from the file as well as from ORC_CACHE_GB; a number does', async () => {
  const home = folder('off/me'), file = path.join(home, '.config/orc-blood/cache-gb'), mine = folder('off/game');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  /** What is left of three stores, far over any limit, after orc has built in one of the folders. */
  const after = async (inFile, inShell) => {
    const { cache, ws } = made(mine, path.join(base, 'off/deleted'), folder('off/old')), { ORC_CACHE_GB: _, ...env } = process.env;
    for (const i of [0, 1, 2]) aged(ws, i, 300, 900);
    if (inFile === null) fs.rmSync(file, { force: true }); else fs.writeFileSync(file, inFile);
    const c = spawn(process.execPath, ['--input-type=module', '-e', `(await import(${importable(LIB)})).afterBuild(${JSON.stringify(mine)}, ${JSON.stringify(cache)})`], { env: { ...env, HOME: home, USERPROFILE: home, ...(inShell !== null && { ORC_CACHE_GB: inShell }) } });
    let said = '';
    c.stderr.on('data', (d) => { said += d; });
    assert.equal(await new Promise((r) => c.once('close', r)), 0, said);
    return { stores: fs.readdirSync(ws).length, said, looked: fs.existsSync(path.join(`${cache}.orc`, 'stores')) };
  };
  const nothing = { stores: 3, said: '', looked: false };
  assert.deepEqual(await after('off\n', null), nothing);
  assert.deepEqual(await after(null, 'off'), nothing);
  assert.deepEqual(await after('0.0001', 'off'), nothing);      // the shell's word wins
  // The same with a number: so there was something to clear.
  for (const [inFile, inShell] of [['0.0001', null], [null, '0.0001'], ['off', '0.0001']]) {
    const r = await after(inFile, inShell);
    assert.equal(r.stores, 1);
    assert.match(r.said, /2 of its stores removed/);
  }
});

test('on Windows a store that somebody holds open stays, the others go, and nobody waits long for it', async () => {
  const { cache, ws } = made(...[0, 1, 2].map((i) => path.join(base, 'held', String(i)))), first = '0'.repeat(32);
  for (const i of [0, 1, 2]) aged(ws, i, 300, 900);
  // Another system's name and its refusal, so that this can be tried everywhere.
  const c = spawn(process.execPath, ['--input-type=module', '-e', `
    Object.defineProperty(process, 'platform', { value: 'win32' });
    const { default: fs } = await import('node:fs'), rename = fs.renameSync;
    fs.renameSync = (from, to) => { if (String(from).endsWith(${JSON.stringify(first)})) throw Object.assign(Error('held'), { code: 'EPERM' }); rename(from, to); };
    const { tidy } = await import(${importable(LIB)}), began = Date.now(), { removed } = tidy({ cache: ${JSON.stringify(cache)}, limit: 1e-6 });
    console.log(JSON.stringify({ removed: removed.length, ms: Date.now() - began }));`]);
  let out = '', err = '';
  c.stdout.on('data', (d) => { out += d; });
  c.stderr.on('data', (d) => { err += d; });
  assert.equal(await new Promise((r) => c.once('close', r)), 0, err);
  const r = JSON.parse(out);
  assert.equal(r.removed, 2);
  assert.ok(r.ms < 3000, `${r.ms} ms`);
  assert.deepEqual(fs.readdirSync(ws), [first]);
  assert.deepEqual(fs.readdirSync(`${cache}.orc/going`), []);      // or the next build would wait for the note
});

test('what goes wrong in tidying fails no build', (t) => {
  const was = process.env.ORC_CACHE_GB;
  t.after(() => { if (was === undefined) delete process.env.ORC_CACHE_GB; else process.env.ORC_CACHE_GB = was; });
  process.env.ORC_CACHE_GB = '5';      // with off it wouldn't even try
  const { cache } = made(folder('r/game'));
  fs.rmSync(`${cache}.orc`, { recursive: true });
  fs.writeFileSync(`${cache}.orc`, 'a file where the folder should be');
  afterBuild(path.join(base, 'r/game'), cache);
  assert.equal(left(cache).length, 1);
});
