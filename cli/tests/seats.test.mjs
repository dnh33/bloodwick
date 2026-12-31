// A game for many (docs/examples/grey-four.blood): four machines go by one list of presses, each looks from a seat of its own, and all have the same game.
// Somebody leaves, the game plays on that seat, and whoever comes back has it again.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { launch } from '../lib/browser.mjs';
import { throwAway } from '../lib/cache.mjs';
import { room } from '../lib/room.mjs';
import { Game } from '../web/game.js';
import { Many } from '../web/many.js';
import { Timekeeper } from '../lib/timekeeper.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-seats-')), to = path.join(at, 'four');
const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8' });
let module;
const machine = (seat, many = 4, seed = 7n) => { const g = new Game(module, { seed: 1n, level: 0 }); g.many(seed, many, seat); return g; };
/** What the player on this machine's seat would press. */
const wants = (g) => { const a = g.auto(); return [a.held, Math.fround(a.look[0]), Math.fround(a.look[1])]; };
const plays = (g) => ({ begin: ({ seed, many, seat }) => g.many(seed, many, seat), keep: () => g.keep(), back: (n) => g.back(n), drop: (n) => g.drop(n), mark: (n) => g.mark(n), whole: () => g.whole(), from: (b, k) => g.from(b, k), step: ({ seats, told }) => g.stepAll(seats, told) });
const mark = (g) => { const kept = g.keep(), m = g.mark(kept); g.drop(kept); return m; };
before(() => {
  const from = path.join(at, 'from');
  assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
  for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
  fs.copyFileSync(path.join(REPO, 'docs/examples/grey-four.blood'), path.join(to, 'game/game.blood'));
  // alone, with three that go by themselves
  fs.writeFileSync(path.join(to, 'plays/alone.play'), 'seed 1\nwait 20s\nexpect there0 = true\nexpect there3 = false\nexpect taken0 > 0\n');
  const r = orc(to, 'play', 'alone');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  module = new WebAssembly.Module(fs.readFileSync(path.join(to, '.orc/game.wasm')));
});
after(() => throwAway(at));

test('four machines have one game, also while somebody is gone', () => {
  const all = [0, 1, 2, 3].map((k) => machine(k));
  for (let step = 0; step < 3600; step++) {
    // the third is away from 20 s to 35 s, and his machine only watches
    const list = all.map((g, k) => (k === 2 && step >= 1200 && step < 2100 ? null : wants(g)));
    for (const g of all) g.stepAll(list);
    if (step % 60 === 0) { const marks = all.map(mark); assert.ok(marks.every((m) => m === marks[0]), `step ${step}: ${marks}`); }
    if (step === 1200 || step === 2100) assert.equal(all[0].numbers().there2, step === 2100);
  }
  const told = all.map((g) => g.numbers());
  told.forEach((n, k) => { assert.equal(n.seat, k); assert.deepEqual({ ...n, seat: 0 }, told[0]); });
  for (let k = 0; k < 4; k++) assert.ok(told[0][`given${k}`] > 0, `nobody was hit by ${k}`);
  assert.equal(all[0].problem(), '');
});
test('a blow is heard by the one who strikes as his own, and by the others from where he stands', () => {
  const all = [0, 1, 2, 3].map((k) => machine(k)), blow = [all[0].held(['strike']), 0, 0], still = [0, 0, 0];
  for (const g of all) g.stepAll([still, blow, still, still]);
  const [mine, theirs] = [all[1], all[0]].map((g) => g.heard.split('\n').filter((l) => l.startsWith('play pass')));
  assert.equal(mine.length, 1);
  assert.equal(mine[0].split(' ').length, 4);
  assert.deepEqual(theirs[0].split(' ').slice(4, 7).map(Number), [4, 0, -4]);
  assert.equal(all[3].heard, all[0].heard);
});
test('one press that is not the same on one machine is found', () => {
  const [a, b] = [machine(0), machine(1)], go = [a.held(['ahead']), 0, 0], still = [0, 0, 0];
  for (let k = 0; k < 30; k++) { a.stepAll([go, still, still, still]); b.stepAll([k === 9 ? still : go, still, still, still]); }
  assert.notEqual(mark(a), mark(b));
});
test('what was put by is the whole game, with who held what', () => {
  const g = machine(3), other = machine(0);
  const plays = (h, from, n) => { for (let k = from; k < from + n; k++) h.stepAll([0, 1, 2, 3].map((s) => (s === 1 && k % 90 > 50 ? null : [(k >> 3) + s & 1 ? h.held(['ahead', 'strike']) : h.held(['ahead']), Math.fround(0.01 * s), 0]))); };
  plays(g, 0, 200); const kept = g.keep(); plays(g, 200, 100); const there = mark(g); plays(g, 300, 40);
  g.back(kept); plays(g, 200, 100); g.drop(kept);
  plays(other, 0, 300);
  assert.equal(mark(g), there);
  assert.equal(mark(other), there);
  assert.equal(g.numbers().seat, 3);
});
test('a seat that the game hasn\'t is refused, and after it one can play alone again', () => {
  const g = machine(0);
  for (const [many, seat] of [[5, 0], [0, 0], [4, 4], [4, -1], [2.5, 0]]) assert.throws(() => g.many(1n, many, seat), /was asked for/);
  g.two(1n, 2);
  g.step();
  assert.equal(g.numbers().there0, true);
});
test('the whole game goes to another machine as bytes, and is the same game there from then on', () => {
  const g = machine(0), late = machine(3), run = (all, n) => { for (let k = 0; k < n; k++) { const list = [0, 1, 2].map(() => wants(g)); for (const m of all) m.stepAll([...list, null]); } };
  run([g], 1500);
  const whole = g.whole();
  assert.ok(whole.length > 100 && whole.length < 5000, `${whole.length} bytes`);
  assert.equal(late.from(whole, 1500), true);
  assert.equal(late.steps, 1500);
  assert.deepEqual(late.whole(), whole);
  run([g, late], 600);
  assert.equal(mark(late), mark(g));
  assert.deepEqual(late.whole(), g.whole());
  assert.equal(late.numbers().seat, 3);
  const was = mark(late);
  for (const bad of [new Uint8Array(0), whole.slice(1), whole.slice(0, -1), new Uint8Array(300).fill(255)]) assert.equal(late.from(bad, 9), false);
  assert.deepEqual([mark(late), late.steps, late.problem()], [was, 2100, '']);
});
test('whoever comes after a minute gets the whole game and what was pressed since, and all have one game', () => {
  const keeper = new Timekeeper({ seed: 7, many: 4, build: 'four' }), all = [];
  const comes = () => { const p = { g: new Game(module, { level: 0 }), got: [], said: [] }, guest = keeper.comes({ send: (b) => p.got.push(b), close() {} }); p.many = new Many({ build: 'four', read: () => wants(p.g), say: (...s) => p.said.push(s), send: (b) => guest.receive(b), game: plays(p.g) }); all.push(p); return p; };
  const runs = (steps) => { for (let k = 0; k < steps; k++) { keeper.advance(1 / 60); for (const p of all) { for (const b of p.got.splice(0)) p.many.receive(b); p.many.advance(1 / 60); } } };
  comes(); comes(); comes(); runs(3700);
  assert.equal(keeper.from, 3600);
  const late = comes(); runs(1);
  assert.ok(late.many.ready && late.g.steps >= 3690);
  runs(1900);
  assert.deepEqual([keeper.from, keeper.stats.wholes, keeper.stats.apart, keeper.stats.bad], [5400, 3, 0, 0]);
  for (const p of all) { assert.deepEqual(p.said, [['ready', p.many.seat]]); assert.equal(p.g.problem(), ''); }
});
/** Somebody who plays by a real connection. */
function player(url, who) {
  const g = new Game(module, { level: 0 }), line = new WebSocket(url), p = { g, said: [], line };
  line.binaryType = 'arraybuffer';
  line.onopen = () => {
    p.many = new Many({ who, build: 'four', say: (...s) => p.said.push(s), send: (b) => { if (line.readyState === 1) line.send(b); }, read: () => wants(g),
      game: plays(g) });
    let was = performance.now();
    p.clock = setInterval(() => { const now = performance.now(); p.many.advance((now - was) / 1000); was = now; }, 16);
  };
  line.onmessage = ({ data }) => p.many.receive(new Uint8Array(data));
  p.leaves = () => { clearInterval(p.clock); line.close(); p.many.close(); };
  return p;
}
test('four play over real connections to a timekeeper on this computer', async () => {
  const here = await room({ seed: 7, many: 4, build: 'four' }), all = ['a', 'b', 'c', 'd'].map((who) => player(here.url, who));
  try {
    await wait(4000);
    here.keeper.tells('dark');
    all[2].leaves();
    await wait(1500);
    assert.equal(all[0].g.numbers().there2, false);
    all[2] = player(here.url, 'c');
    await wait(3000);
    const { stats, now } = here.keeper, seats = all.map((p) => p.many.seat);
    assert.ok(now > 400, `${now} steps`);
    assert.deepEqual([...seats].sort(), [0, 1, 2, 3]);
    assert.deepEqual([stats.apart, stats.bad], [0, 0]);
    for (const p of all) {
      assert.deepEqual(p.said, [['ready', p.many.seat]]);
      assert.ok(p.many.stats.marks > 1 && p.many.now - p.many.sure < 30);
      assert.deepEqual([p.g.numbers().dark, p.g.numbers().there2, p.g.problem()], [true, true, '']);
    }
  } finally { all.forEach((p) => p.leaves()); here.close(); }
});
test('only pages and tools of this computer get in to it', async () => {
  const here = await room({ seed: 7, many: 4, build: 'four' }), { port } = new URL(here.url);
  const asks = (headers, path_ = '/orc-room') => new Promise((done) => { http.get({ port, host: '127.0.0.1', path: path_, headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...headers } }, (r) => done(r.statusCode)).on('upgrade', (r, s) => { s.destroy(); done(r.statusCode); }).on('error', () => done('cut')); });
  try {
    assert.equal(await asks({}), 101);
    assert.equal(await asks({ origin: `http://127.0.0.1:${port}` }), 101);
    for (const bad of [{ origin: 'https://www.example.com' }, { origin: 'http://127.0.0.1.example.com' }, { origin: 'null' }, { host: 'www.example.com' }, { 'sec-websocket-version': '8' }, { 'sec-websocket-key': 'x' }]) assert.equal(await asks(bad), 403, JSON.stringify(bad));
    assert.equal(await asks({}, '/other'), 403);
    assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 404);
  } finally { here.close(); }
});
test('one who breaks off doesn\'t end it, also while he is refused, and one who only sends pings is sent away', async () => {
  const here = await room({ seed: 7, many: 4, build: 'four' }), { port } = new URL(here.url);
  const comes = (path_) => new Promise((done) => { const s = net.connect(port, '127.0.0.1', () => { s.write(`GET ${path_} HTTP/1.1\r\nhost: 127.0.0.1:${port}\r\nconnection: Upgrade\r\nupgrade: websocket\r\nsec-websocket-version: 13\r\nsec-websocket-key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`); done(s); }); s.on('error', () => {}); });
  try {
    for (const path_ of ['/x', '/orc-room']) for (let k = 0; k < 20; k++) { const s = await comes(path_); if (k % 2) await wait(2); s.resetAndDestroy(); }
    const s = await comes('/orc-room'), ping = Buffer.concat([Buffer.from([0x89, 0xfe, 0xff, 0xff, 0, 0, 0, 0]), Buffer.alloc(65535)]);
    s.pause();
    for (let k = 0; k < 100 && here.keeper.guests.size !== 1; k++) await wait(50);
    assert.equal(here.keeper.guests.size, 1);
    for (let k = 0; k < 2000 && here.keeper.guests.size; k++) if (!s.write(ping)) await Promise.race([new Promise((done) => { s.once('drain', done); }), wait(1000)]);
    await wait(100);
    assert.equal(here.keeper.guests.size, 0);
    assert.equal(await new Promise((done) => { http.get(`http://127.0.0.1:${port}/`, (r) => done(r.statusCode)); }), 404);
    s.destroy();
  } finally { here.close(); }
});
test('orc open --together: every window has a seat in one game, and one that is loaded again gets its own back', async () => {
  const c = spawn(process.execPath, [ORC, 'open', '--together', '--json'], { cwd: to, stdio: ['ignore', 'pipe', 'inherit'] });
  const browser = await launch();
  try {
    const { url } = await new Promise((done) => { let out = ''; c.stdout.on('data', (d) => { out += d; try { done(JSON.parse(out)); } catch { /* not all of it yet */ } }); });
    assert.match(url, /\?together$/);
    const pages = [], wrong = [];
    for (let k = 0; k < 2; k++) {
      const page = await (await browser.newContext({ viewport: { width: 160, height: 90 } })).newPage();
      page.on('console', (m) => { if (/orc: (apart|no|there)/.test(m.text())) wrong.push(m.text()); });
      page.on('pageerror', (e) => wrong.push(e.message));
      await page.goto(`${url}&level=low`);
      pages.push(page);
    }
    // each line is a seat: how often it won, and `you` or `by itself` behind it
    const seats = (page) => page.evaluate(() => (document.querySelector('#loading') ? '' : document.querySelector('#words').innerText)).then((t) => t.split('\n').filter((l) => /^\d+( |$)/.test(l) && !/left$/.test(l)).map((l) => l.replace(/^\d+\s*/, '')));
    const until = async (page, what) => { let is; for (const from = Date.now(); Date.now() - from < 90000; await wait(200)) if (JSON.stringify(is = await seats(page).catch(() => [])) === JSON.stringify(what)) return; assert.deepEqual(is, what, wrong.join('\n')); };
    const mine = async (page) => { for (;;) { const k = (await seats(page)).indexOf('you'); if (k >= 0) return k; await wait(200); } };
    await until(pages[0], (await mine(pages[0])) ? ['', 'you', 'by itself', 'by itself'] : ['you', '', 'by itself', 'by itself']);
    const [first, second] = [await mine(pages[0]), await mine(pages[1])];
    assert.deepEqual([first, second].sort(), [0, 1]);
    await pages[1].reload();
    await until(pages[1], second ? ['', 'you', 'by itself', 'by itself'] : ['you', '', 'by itself', 'by itself']);
    // a copied window has a copy of what the first one keeps, and still a seat of its own
    const [copy] = await Promise.all([pages[1].context().waitForEvent('page'), pages[1].evaluate(() => { window.open(location.href); })]);
    const sits = async (page, k) => { for (const from = Date.now(); await mine(page) !== k; await wait(200)) assert.ok(Date.now() - from < 120000, `it never sat on seat ${k}`); };
    await sits(copy, 2);
    assert.equal(await mine(pages[1]), second);
    assert.deepEqual(wrong, []);
    // whoever is thrown out sees it
    await pages[1].context().addInitScript(() => sessionStorage.setItem('orc seat', 'the same'));
    await copy.reload(); await sits(copy, 3); await pages[1].reload();
    await copy.waitForFunction(() => !document.querySelector('#stop').hidden && /you play somewhere else now/.test(document.querySelector('#stop').textContent), null, { timeout: 90000 });
  } finally { await browser.close(); c.kill('SIGINT'); }
});
