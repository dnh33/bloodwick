// What Blood really keeps, and tidying while it builds. In an ORC_HOME of its own with the tools of this computer, so that
// the cache of everybody's games is never filled or tidied by a test. Needs what `orc doctor --install` brings.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { importable, link } from './windows.mjs';

// Asked in another process: once tools.mjs is loaded here, its ORC_HOME stays.
const tools = execFileSync(process.execPath, ['--input-type=module', '-e', `console.log((await import(${importable(path.join(import.meta.dirname, '../lib/tools.mjs'))})).HOME)`], { encoding: 'utf8' }).trim();
const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orc-home-')));
after(() => fs.rmSync(home, { recursive: true, force: true }));
for (const f of fs.readdirSync(tools)) if (/^(blood-\d|llvm-|chrome-|playwright-|packages$)/.test(f)) link(path.join(tools, f), path.join(home, f));
process.env.ORC_HOME = home;
process.env.ORC_CACHE_GB = 'off';
const cache = path.join(home, 'cache', fs.readdirSync(home).find((f) => f.startsWith('blood-')));
const { game } = await import('./kit.mjs'), { storesIn, tidy } = await import('../lib/cache.mjs'), { bloodEnv } = await import('../lib/tools.mjs');
assert.equal(bloodEnv().BLOOD_CACHE_DIR, cache, 'these tests must never reach the real cache');

const file = path.join(import.meta.dirname, '../lib/project.mjs');
/** Builds the game for the browser, in a process of its own as orc does it: { code, out, bytes }. */
const builds = (g) => new Promise((done) => {
  let out = '';
  const c = spawn(process.execPath, ['--input-type=module', '-e', `const r = await (await import(${importable(file)})).build(process.cwd()); console.log(JSON.stringify({ problems: r.problems, bytes: r.bytes?.length ?? 0 }));`], { cwd: g.at });
  for (const s of [c.stdout, c.stderr]) s.on('data', (d) => { out += d; });
  c.on('close', (code) => { let r = {}; try { r = JSON.parse(out.trim().split('\n').at(-1)); } catch { /* out says it */ } done({ ok: code === 0 && r.problems?.length === 0 && r.bytes > 0, bytes: r.bytes, out }); });
});

test('a build goes on while the cache is tidied; another game\'s store goes, and that game builds again', async () => {
  const a = game(), b = game(), at = fs.realpathSync.native(a.at), has = (g) => storesIn(cache).some((s) => s.folder === fs.realpathSync.native(g.at));
  try {
    const first = await builds(b);
    assert.ok(first.ok, first.out);
    assert.ok(has(b));
    let works = true, met = 0;
    const build = builds(a).finally(() => { works = false; }), marks = path.join(`${cache}.orc`, 'running');
    while (works) {
      // Only its mark protects it here: no limit is kept, and nothing is too fresh.
      const before = has(a), marked = fs.existsSync(marks) && fs.readdirSync(marks).some((f) => !f.startsWith('.'));
      const r = tidy({ cache, limit: 1e-9, rests: -1e6 });
      if (before && marked && !r.removed.some((s) => s.folder === at)) met++;
      await new Promise((r) => setTimeout(r, 25));
    }
    const r = await build;
    assert.ok(r.ok, r.out);
    assert.equal(r.bytes, first.bytes);
    assert.ok(met > 3, `the build was met only ${met} times, so this tried nothing`);
    assert.ok(!has(b));
    const again = await builds(b);
    assert.ok(again.ok, again.out);
    assert.equal(again.bytes, first.bytes);
  } finally { a.end(); b.end(); }
});

test('a test game leaves nothing in the cache', async () => {
  const g = game(), at = fs.realpathSync.native(g.at), its = () => storesIn().filter((s) => s.folder === at).length;
  try {
    await g.orc('blood', 'map', '--json');
    assert.equal(its(), 1, 'Blood keeps a store for each folder. If it no longer does, or notes the folder in another way, cli/lib/cache.mjs is out of date');
  } finally { g.end(); }
  assert.equal(its(), 0);
});

test('orc doctor says what the builds take and what could go, and only --clean removes it', async () => {
  const here = game(), gone = game(), there = fs.realpathSync.native(here.at), was = fs.realpathSync.native(gone.at);
  try {
    for (const r of await Promise.all([here, gone].map(builds))) assert.ok(r.ok, r.out);
    // Deleted some hours ago, as far as its files say, and nobody has looked at it yet.
    fs.rmSync(gone.at, { recursive: true });
    const store = storesIn().find((s) => s.folder === was), then = new Date(Date.now() - 3 * 3600e3);
    for (const f of [...fs.readdirSync(store.at, { recursive: true }), '.']) fs.lutimesSync(path.join(store.at, f), then, then);
    fs.rmSync(path.join(`${cache}.orc/stores`, store.key), { force: true });
    const a = await here.orc('doctor', '--json');
    assert.equal(a.code, 0, JSON.stringify(a.json.problems));
    assert.deepEqual(a.json.cache.goes.map((s) => [s.folder, s.gone]), [[was, true]]);
    assert.ok(a.json.cache.bytes > a.json.cache.goes[0].bytes);
    assert.match(a.json.checks.find((c) => c.name === 'cache').what, /orc doctor --clean would remove .* of 1 folders/);
    assert.ok(fs.existsSync(store.at));
    // The same Blood, used in this cache without orc: its store is nobody's business here.
    const own = path.join(home, 'somebody'), { programOf } = await import('../lib/tools.mjs');
    fs.cpSync(path.join(import.meta.dirname, 'fixture'), own, { recursive: true });
    execFileSync(programOf('blood'), ['check'], { cwd: own, env: bloodEnv(), stdio: 'ignore' });
    const theirs = storesIn().find((s) => s.folder === own);
    fs.rmSync(own, { recursive: true });
    for (const f of [...fs.readdirSync(theirs.at, { recursive: true }), '.']) fs.lutimesSync(path.join(theirs.at, f), then, then);
    const b = await here.orc('doctor', '--clean', '--json');
    assert.equal(b.code, 0, JSON.stringify(b.json.problems));
    assert.deepEqual(b.json.cache.removed.map((s) => s.folder), [was]);
    assert.deepEqual(b.json.cache.goes, []);
    assert.equal(b.json.cache.others, 1);
    // As hard as it can: orc's own proof of the doctor goes, theirs doesn't.
    assert.deepEqual(tidy({ cache, limit: 1e-9, all: true, rests: 0, keep: there }).removed.map((s) => s.folder), [path.join(home, 'proof')]);
    assert.ok(!fs.existsSync(store.at));
    assert.deepEqual(storesIn().map((s) => s.folder).sort(), [there, own].sort());
  } finally { here.end(); gone.end(); }
});
