// Values that a page sets: what may be one, what is left out and why, who is heard, and the whole way from a slider through a frame into the picture.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { throwAway } from '../lib/cache.mjs';
import { Player, readPlay } from '../web/play.js';
import { Values, isSite, listen, readValues } from '../web/values.js';

const bits = (x) => { const f = new Float32Array([x]); return new Uint32Array(f.buffer)[0].toString(16).toUpperCase().padStart(8, '0'); };
const ABOUT = { pages: ['https://shop.example.com'], values: [
  { name: 'door_width', kind: 'number', low: bits(0.6), high: bits(1.4), first: bits(0.78) }, { name: 'guests', kind: 'whole', low: bits(1), high: bits(200), first: bits(60) },
  { name: 'fabric', kind: 'choice', of: ['linen', 'wool'], first: bits(0) }, { name: 'curtain', kind: 'color', first: bits(0x8a3b2c) }, { name: 'bar', kind: 'flag', first: bits(1) }] };
/** A game that only writes down what it is given. */
const toy = () => { const got = []; return { got, values: readValues(ABOUT).list, put: (name, number) => got.push([name, number]) }; };

test('what a game may name, as people write it', () => {
  const { list, pages } = readValues(ABOUT);
  assert.deepEqual(list, [{ name: 'door_width', kind: 'number', low: 0.6, high: 1.4, first: 0.78 }, { name: 'guests', kind: 'whole', low: 1, high: 200, first: 60 }, { name: 'fabric', kind: 'choice', of: ['linen', 'wool'], first: 'linen' }, { name: 'curtain', kind: 'color', first: '#8a3b2c' }, { name: 'bar', kind: 'flag', first: true }]);
  assert.deepEqual(pages, ABOUT.pages);
  assert.deepEqual(readValues({}), { list: [], pages: [] });
  const [door, , fabric, curtain] = ABOUT.values;
  for (const [values, what] of [[[door, door], /two values/], [[{ ...door, name: 'Door' }], /is called/], [[{ ...door, name: '__proto__' }], /is called/], [[{ ...door, low: bits(2) }], /goes from/], [[{ ...door, first: bits(NaN) }], /goes from/], [[{ ...door, high: bits(Infinity) }], /goes from/],
    [[{ ...door, kind: 'file' }], /of the kind/], [[{ ...fabric, of: [] }], /has the words/], [[{ ...fabric, of: ['<b>'] }], /has the words/], [[{ ...fabric, first: bits(2) }], /begins with/], [[{ ...curtain, first: bits(-1) }], /begins as/], [[null], /is called/], [Array.from({ length: 65 }, (_, i) => ({ ...door, name: `v${i}` })), /65 values/]]) assert.match(readValues({ values }).wrong?.what ?? '', what);
});

test('only whole, safe sites can be named, and never everybody', () => {
  for (const good of ['https://www.example.com', 'https://example.com:8443', 'http://localhost:4321', 'http://127.0.0.1:8000', 'http://[::1]:80'.replace(':80', ':8080')]) assert.ok(isSite(good), good);
  for (const bad of ['*', '', 'null', 'example.com', 'https://', 'https://*.example.com', 'https://example.com/', 'https://example.com/shop', 'https://EXAMPLE.com', 'https://example.com:443', 'http://example.com', 'http://localhost.example.com', 'file://', 'data:text/html,x', 'javascript:alert(1)', 'https://a@example.com', ' https://example.com']) {
    assert.ok(!isSite(bad), bad);
    assert.match(readValues({ ...ABOUT, pages: [bad] }).wrong.what, /listens to/);
  }
  assert.match(readValues({ pages: ABOUT.pages }).wrong.what, /no value/);
});

test('what can\'t be is left out and told, the rest counts, once a step and the last of many', () => {
  const game = toy(), v = new Values(game);
  for (const [name, wrong] of Object.entries({ door_width: ['0.78', NaN, Infinity, -Infinity, 0.5999, 1.4001, null, undefined, true, {}, [0.78], 1n, Object(0.78), { valueOf: () => 0.78 }], guests: [60.5, 0, 201, '60'], fabric: ['silk', 0, 'Wool', '', 'constructor', ['wool'], null], curtain: ['red', '#fff', '8a3b2c', '#8a3b2c80', 0x8a3b2c, 'url(https://example.com)', '#8a3b2g'], bar: [1, 0, 'true', null], nothing: [1], __proto_: [1], constructor: [1], toString: [1] })) {
    for (const x of wrong) { const out = v.set({ [name]: x }); assert.equal(out.length, 1, `${name} ${String(x)}`); assert.equal(out[0].name, name); assert.ok(out[0].why); }
  }
  assert.equal(v.set(JSON.parse('{"__proto__": 1}')).length, 1);
  for (const odd of [null, undefined, 1, 'door_width', [], ['door_width']]) assert.equal(v.set(odd).length, 1);
  v.apply();
  assert.deepEqual(game.got, [], 'nothing of it got to the game');

  for (let i = 0; i < 1000; i++) assert.deepEqual(v.set({ door_width: 0.6 + i * 0.0005 }), []);
  assert.deepEqual(v.set({ guests: 200, fabric: 'wool', curtain: '#FFffFF', door_width: 1.4, bar: false, silk: 1 }).map((r) => r.name), ['silk'], 'one that is wrong keeps no other away');
  assert.deepEqual(v.list().map((x) => x.now), [1.4, 200, 'wool', '#ffffff', false]);
  v.apply();
  v.apply();
  assert.deepEqual(game.got, [['door_width', Math.fround(1.4)], ['guests', 200], ['fabric', 1], ['curtain', 0xffffff], ['bar', 0]]);
  const much = v.set(Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`x${i}`, 1])));
  assert.ok(much.length === 65 && /5000/.test(much.at(-1).why));
  v.list()[2].of.push('silk');
  assert.equal(v.set({ fabric: 'silk' }).length, 1, 'the list that a page gets is a copy');
});

test('while two play nobody sets anything, and afterwards what was set counts again', () => {
  const game = toy();
  let two = false;
  const v = new Values(game, () => two);
  v.set({ guests: 100 });
  v.apply();
  two = true;
  v.set({ guests: 5 });
  assert.match(v.set({ guests: 5 })[0].why, /two are playing/);
  assert.equal(v.list()[1].now, 60);
  v.apply();
  assert.equal(game.got.length, 1);
  two = false;
  v.again();
  v.apply();
  assert.deepEqual(game.got, [['guests', 100], ['guests', 100]]);
});

test('only the page around the frame is heard, and only from a site that the game names or its own', () => {
  const run = (own, pages = ABOUT.pages) => {
    const game = toy(), v = new Values(game), told = [], sent = [], parent = { postMessage: (data, to) => sent.push([data, to]) };
    let hears = null;
    const time = { now: 0 };
    const w = { origin: own, parent, addEventListener: (_, f) => { hears = f; }, removeEventListener() {} };
    listen(v, pages, { told: (t) => told.push(t), numbers: () => ({ score: 3 }), w, now: () => time.now });
    return { v, time, told, sent, parent, w, hears: (e) => hears(e), say: (origin, data = { orc: 1, id: 1, set: { guests: 7 } }, source = parent) => { sent.length = 0; time.now += 200; v.waiting.clear(); hears({ origin, data, source }); return v.waiting.size; } };
  };
  const a = run('https://games.example.com');
  assert.equal(a.say('https://shop.example.com'), 1);
  assert.deepEqual(a.sent, [[{ orc: 1, id: 1, refused: [] }, 'https://shop.example.com']], 'the answer goes to that site alone');
  assert.equal(a.say('https://games.example.com'), 1, 'its own site');
  for (const bad of ['https://evil.example.com', 'http://shop.example.com', 'https://shop.example.com.evil.example.com', 'https://shop.example.com:8443', 'null', '', 'file://']) { assert.equal(a.say(bad), 0, bad); assert.equal(a.sent.length, 0, 'and it isn\'t answered'); }
  for (let i = 0; i < 50; i++) a.say(`https://e${i}.example.com`);
  assert.equal(a.told.length, 5, 'strangers can\'t fill the console');
  assert.equal(a.say('https://shop.example.com', undefined, {}), 0, 'another window of the right site');
  assert.equal(a.say('https://shop.example.com', undefined, a.w), 0);
  for (const odd of [null, 1, 'set', [], { set: { guests: 7 } }, { orc: '1', set: { guests: 7 } }, { orc: 2, set: { guests: 7 } }, { orc: 1 }]) { assert.equal(a.say('https://shop.example.com', odd), 0); assert.equal(a.sent.length, 0); }
  a.say('https://shop.example.com', { orc: 1, id: { much: 'x' }, set: { guests: 'seven' } });
  assert.deepEqual(a.sent[0][0], { orc: 1, refused: [{ name: 'guests', why: 'guests is a number, and this is string' }] });
  a.say('https://shop.example.com', { orc: 1, id: 'q', ask: 'values' });
  assert.equal(a.sent[0][0].values.length, 5);
  a.say('https://shop.example.com', { orc: 1, id: 2, ask: 'numbers' });
  assert.deepEqual(a.sent[0][0], { orc: 1, id: 2, numbers: { score: 3 } });
  a.told.length = a.sent.length = 0;
  a.time.now += 200;
  for (let i = 0; i < 1000; i++) a.hears({ origin: 'https://shop.example.com', data: { orc: 1, ask: 'numbers' }, source: a.parent });
  assert.deepEqual([a.sent.length, a.told.length], [64, 1], 'one that never stops is passed over');
  assert.equal(a.say('https://shop.example.com'), 1, 'and heard again a little later');
  for (const nowhere of ['null', undefined, 'file://']) { const b = run(nowhere, []); for (const o of ['null', 'undefined', undefined, 'file://']) assert.equal(b.say(o), 0, `${nowhere} ${o}`); }
});

test('a page hears how far the game is and lets it rest from the first moment on, and only one that may', () => {
  const parent = { postMessage: (data, to) => sent.push([data, to]) }, sent = [], rests = [], told = [];
  let hears = null, values = null, pages = null;
  const w = { origin: 'https://games.example.com', parent, addEventListener: (_, f) => { hears = f; }, removeEventListener() {} };
  listen(() => values, () => pages, { told: (t) => told.push(t), numbers: () => ({ score: 3 }), state: () => ({ is: 'loading', part: 0.25 }), rest: (on) => rests.push(on), w, now: () => 0 });
  const say = (origin, data) => { sent.length = 0; hears({ origin, data: { orc: 1, id: 1, ...data }, source: parent }); return sent[0]?.[0]; };
  assert.deepEqual(say('https://games.example.com', { ask: 'state' }), { orc: 1, id: 1, state: { is: 'loading', part: 0.25 } });
  assert.equal(say('https://games.example.com', { set: { guests: 7 } }), undefined, 'nothing is there that it could set, and it isn\'t told that it did');
  assert.equal(say('https://shop.example.com', { ask: 'state' }), undefined, 'nobody knows yet whom it listens to');
  assert.equal(told.length, 0, 'and so nobody is called a stranger');
  pages = ABOUT.pages;
  assert.ok(say('https://shop.example.com', { rest: true }).state);
  assert.equal(say('https://evil.example.com', { rest: true }), undefined);
  for (const odd of ['true', 1, null, {}]) assert.equal(say('https://shop.example.com', { rest: odd }), undefined);
  assert.deepEqual([rests, told.length], [[true], 1]);
  values = new Values(toy());
  assert.deepEqual(say('https://shop.example.com', { set: { guests: 7 } }).refused, []);
});

test('what a play sets after its last step is in that step\'s picture, and what waits for something is not cut short', () => {
  const after = (text, steps, at = 99) => {
    const game = { steps: 0, puts: [], held: () => 0, value: (name, word) => ({ name, number: Number(word) }), put(name, number) { this.puts.push([this.steps, number]); }, told() { return { score: this.steps >= at ? 1 : 0 }; }, step() { this.steps += 1; } };
    const player = new Player(game, readPlay(text));
    for (let i = 0; i < steps; i++) assert.ok(player.next(), `${text} ${i}`);
    return { puts: [...game.puts], over: player.next() === null, all: game.puts.length, judged: player.judged.map((j) => j.ok) };
  };
  assert.deepEqual(after('wait 3\nset a 5\nexpect score = 0\nset a 6', 3), { puts: [[3, 5], [3, 6]], over: true, all: 2, judged: [true] });
  assert.deepEqual(after('wait 3\nset a 5', 2).puts, [], 'not before');
  assert.deepEqual(after('until score = 1 within 9\nset a 5', 4, 4), { puts: [[4, 5]], over: true, all: 1, judged: [true] });
  assert.deepEqual(after('until score = 1 within 9\nset a 5', 9), { puts: [], over: true, all: 0, judged: [false] }, 'what comes after a wait in vain means nothing');
  assert.deepEqual(after('tap jump\nset a 5\nwait 1', 2).puts, [], 'one that goes on sets it before its next step');
  assert.deepEqual(after('wait 2\nset a 5\nsee here\nset a 6\nwait 1', 2).puts, [[2, 5]], 'but before a look at that moment, and no more than stands before it');
  assert.deepEqual(after('wait 2\nset a 5\nsee here\nset a 6\nwait 1', 3), { puts: [[2, 5], [2, 6]], over: true, all: 2, judged: [] }, 'each once');
  assert.deepEqual(after('set a 5\nsee first\nwait 1', 0).puts, [[0, 5]], 'also before the first step');
  assert.deepEqual(after('wait 3\nset a 5\nsee end', 3).puts, [[3, 5]]);
});

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const PLAY = `# the page asks for another room
expect room = 96
expect tables = 5
set room_width 12
set room_depth 10
set bar false
expect room = 120
set guests 60
see oak
set door_width 1.2
set floor tile
set cloth 8a3b2c
see tile
expect door = 1.2
wait 5
expect tables = 8
expect all_seated = true
expect cloth = 8A3B2CFF
set guests 200
set room_width 4
wait 1
expect all_seated = false
see small
set room_width 12
expect room = 120
`;
test('a scene whose game stopped with a button to go on shows it, and sets the next game as the first one was; and a game may copy', async () => {
  // no game but a page that answers like one: what it is, how often it began, and what it was set to
  const game = `<!doctype html><button onclick="is = { is: 'failed', why: 'gone on elsewhere', asks: true }">stop</button><a href="" onclick="location.reload(); return false">go on</a><script>
    let is = { is: 'loading', part: 0.5 }; window.given = {}; window.rests = false; window.deaf = 0; const slow = location.search === '?slow', began = performance.now(); setTimeout(() => { is = { is: 'playing', part: 1 }; }, slow ? 12000 : 2500);
    onmessage = ({ data: { id, set, rest }, source, origin }) => { if (rest !== undefined) { if (deaf-- > 0) return; rests = rest; } const now = performance.now() - began; if (slow && now > 9000 && now < 11500) return; if (set && (!slow || now > 12000)) Object.assign(given, set); source.postMessage({ orc: 1, id, state: { ...is, rests, since: performance.timeOrigin }, ...(set && (!slow || now > 12000) && { refused: [] }) }, origin); };</script>`;
  const kinds = { '/': ['<!doctype html><script type="module" src="embed.js"></script><orc-scene><b>cover</b></orc-scene><p></p>', 'text/html'], '/mute': ['nothing here hears', 'text/html'], '/game': [game, 'text/html'], '/embed.js': [fs.readFileSync(path.join(REPO, 'cli/web/embed.js')), 'text/javascript'] };
  const s = http.createServer((ask, a) => { const f = kinds[new URL(ask.url, 'http://x').pathname]; a.writeHead(f ? 200 : 404, { 'content-type': f?.[1] ?? 'text/plain' }); a.end(f?.[0]); });
  await new Promise((done) => { s.listen(0, '127.0.0.1', done); });
  const browser = await launch();
  try {
    const page = await browser.newPage(), port = s.address().port, is = (state) => page.waitForFunction((x) => document.querySelector('orc-scene').state === x, state, { timeout: 20000 }), inside = () => page.frames()[1];
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(`http://127.0.0.1:${port}/`);
    // under another name it is another site, and that needs the frame's leave to copy, such as a link to the progress
    await page.evaluate((src) => { document.querySelector('orc-scene').src = src; }, `http://localhost:${port}/game`);
    await is('playing');
    await inside().locator('body').click();
    assert.equal(await inside().evaluate(() => navigator.clipboard.writeText('my progress').then(() => 'copied', (e) => e.message)), 'copied');
    assert.deepEqual(await page.evaluate(() => document.querySelector('orc-scene').set({ floor: 'tile' })), []);
    await inside().getByText('stop').click();
    await is('failed');
    assert.ok(await page.getByText('cover').isHidden());
    await inside().getByText('go on').click({ timeout: 5000 });
    await is('loading');
    await page.getByText('cover').waitFor({ timeout: 5000 });
    await is('playing');
    await inside().waitForFunction(() => given.floor === 'tile', null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => document.querySelector('orc-scene').hasAttribute('asks')), false);
    // one that misses the word to rest is told again
    await inside().evaluate(() => { deaf = 1; });
    await page.evaluate(() => { document.querySelector('orc-scene').pause(); });
    await inside().waitForFunction(() => rests, null, { timeout: 12000 });
    await page.evaluate(() => { document.querySelector('orc-scene').play(); });
    await inside().waitForFunction(() => !rests, null, { timeout: 5000 });
    // one that loads itself anew while it plays, as to go back to earlier progress
    await inside().getByText('go on').click();
    await is('loading');
    await is('playing');
    await inside().waitForFunction(() => given.floor === 'tile', null, { timeout: 5000 });
    // moved in the page while a value is on its way: the newest counts
    assert.deepEqual(await page.evaluate(() => { const s = document.querySelector('orc-scene'), said = s.set({ floor: 'wood' }); document.querySelector('p').append(s); return said; }), []);
    assert.equal(await inside().evaluate(() => given.floor), 'wood');
    // a game that answers while it loads and is busy for some seconds in the end: that is no silence
    const late = await page.evaluate((src) => { const s = document.querySelector('orc-scene'); s.src = src; return Promise.race([s.set({ floor: 'late' }).then((r) => [r, s.hasAttribute('bare')]), new Promise((d) => { setTimeout(d, 20000, 'nothing'); })]); }, `http://localhost:${port}/game?slow`);
    assert.deepEqual(late, [[], false]);
    // a game that never answers is shown as it is, and nobody waits for it for ever
    const said = await page.evaluate((src) => { const s = document.querySelector('orc-scene'); s.src = src; return Promise.race([s.set({ floor: 'tile' }), new Promise((d) => { setTimeout(d, 15000, 'nothing'); })]); }, `http://localhost:${port}/mute`);
    assert.match(said[0]?.why ?? said, /does not answer/);
  } finally { await browser.close(); s.close(); }
});

test('made to measure: a play sets values, and a page of another site does it through a frame', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-values-')), from = path.join(at, 'from'), to = path.join(at, 'measure'), servers = [];
  let shows = () => null;
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  const serve = (answer) => new Promise((done) => { const s = http.createServer((ask, a) => { const f = answer(new URL(ask.url, 'http://x').pathname); a.writeHead(f ? 200 : 404, { 'content-type': f?.[1] ?? 'text/plain' }); a.end(f?.[0]); }); servers.push(s); s.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${s.address().port}`)); });
  let browser = null;
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    fs.writeFileSync(path.join(to, 'plays/sizes.play'), PLAY);
    fs.writeFileSync(path.join(to, 'plays/wrong.play'), 'set door_width 9\nwait 1\nexpect tables = 5\n');
    fs.writeFileSync(path.join(to, 'plays/none.play'), 'set window 1\nwait 1\nexpect tables = 5\n');

    // the shop is a site of its own, and the game names it
    const kinds = { html: 'text/html', js: 'text/javascript', wasm: 'application/wasm', ttf: 'font/ttf' }, page = fs.readFileSync(path.join(REPO, 'docs/examples/made-to-measure.html'), 'utf8');
    const games = await serve((p) => { const f = path.join(to, 'publish', p.endsWith('/') ? `${p}index.html` : p); return fs.existsSync(f) && [fs.readFileSync(f), kinds[f.split('.').pop()]]; });
    const around = () => [page.replace('src="publish/"', `src="${games}/?level=low&seed=1"`), 'text/html'], shop = await serve((p) => (p === '/' ? around() : shows(p))), stranger = await serve((p) => p === '/' && around());
    const example = fs.readFileSync(path.join(REPO, 'docs/examples/made-to-measure.blood'), 'utf8');
    assert.ok(example.includes('.listens_to("https://www.example.com")'));
    // for the part about embed.js it also has a key, a sound that Space rings, and, when ?keys asks for it, a page of its own without anything for fingers
    const ringing = [['https://www.example.com', shop], ['kit.about("Made to Measure")', 'kit.about("Made to Measure").action("ring", ["Space"]).sound("bell", kit.Tone { like: .Break })'], ['fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) { g.steps += 1 }', 'fn step(mut g: Self, i: kit.Input, mut s: kit.Sound) { g.steps += 1 ; if i.pressed(0) { s.play(.Own(0), kit.How {}) } }']];
    for (const [was] of ringing) assert.ok(example.includes(was), was);
    fs.writeFileSync(path.join(to, 'game/game.blood'), ringing.reduce((t, [was, is]) => t.replace(was, is), example));
    fs.mkdirSync(path.join(to, 'assets/page'));
    fs.writeFileSync(path.join(to, 'assets/page/page.js'), "export default async ({ params }) => (params.has('keys') ? { look: { x: 1, y: 1 }, live() {}, held: () => [], show() {}, touch: false } : null);\n");

    const played = JSON.parse(orc(to, 'play', 'sizes', 'wrong', 'none', '--json').stdout);
    assert.deepEqual(played.plays.map((p) => p.verdict), ['pass', 'fail', 'fail'], JSON.stringify(played.problems));
    assert.match(JSON.stringify(played.problems), /door_width goes from 0\.6 to 1\.8.*no value called window.*It has: room_width/);
    assert.equal(played.plays[0].numbers.room, 120, 'what was set after the last step is told at the end');
    for (const f of ['wrong', 'none']) fs.rmSync(path.join(to, `plays/${f}.play`));
    // a look that a later value of the same moment comes into is told by its name, and never passed off as a picture of it
    const looked = JSON.parse(orc(to, 'check', '--save-shots', '--json').stdout);
    assert.deepEqual([looked.verdict, looked.shots.length], ['pass', 2], JSON.stringify(looked.problems));
    assert.deepEqual(looked.shots.map((s) => /-(\w+)\.png$/.exec(s)[1]), ['tile', 'small']);
    assert.deepEqual(looked.hints.filter((h) => /was not looked at/.test(h.what)).map((h) => /^see (\w+) .* line (\d+) /.exec(h.what).slice(1)), [['oak', '10']], JSON.stringify(looked.hints));
    const published = JSON.parse(orc(to, 'publish', '--json').stdout);
    assert.equal(published.verdict, 'pass', JSON.stringify(published.problems));

    browser = await launch();
    const view = await browser.newPage({ viewport: { width: 640, height: 300 } }), said = [];
    view.on('console', (m) => said.push(m.text()));
    view.on('pageerror', (e) => said.push(e.message));
    await view.goto(shop);
    await view.waitForFunction(() => 'ready' in document.documentElement.dataset, null, { timeout: 120000 });
    const inner = view.frames().find((f) => f.url().startsWith(games)), tell = (data) => view.evaluate(([d, site]) => new Promise((done) => { const hears = (e) => { if (e.data?.id === d.id) { removeEventListener('message', hears); done(e.data); } }; addEventListener('message', hears); document.querySelector('#scene').contentWindow.postMessage({ orc: 1, ...d }, site); setTimeout(() => done(null), 60000); }), [data, games]);
    const shot = () => view.locator('#scene').screenshot({ timeout: 120000 }), rest = (ms) => new Promise((done) => { setTimeout(done, ms); });
    await inner.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 120000 });
    await rest(1500);
    const before = await shot();
    await view.locator('[name=room_width]').fill('15');
    await view.locator('[name=cloth]').fill('#8a1010');
    const now = async () => Object.fromEntries((await tell({ id: `n${Math.random()}`, ask: 'values' })).values.map((v) => [v.name, v.now]));
    assert.deepEqual(await now(), { room_width: 15, room_depth: 12, door_width: 0.78, guests: 40, floor: 'oak', cloth: '#8a1010', bar: true });
    for (let i = 0; i < 100 && (await tell({ id: `t${i}`, ask: 'numbers' })).numbers.room !== 180; i++) await rest(100);
    assert.equal((await tell({ id: 'told', ask: 'numbers' })).numbers.room, 180, 'and what the game says of itself comes back');
    await rest(2500);
    if (process.env.ORC_KEEP) { fs.writeFileSync(`${process.env.ORC_KEEP}-before.png`, before); fs.writeFileSync(`${process.env.ORC_KEEP}-after.png`, await shot()); }
    assert.ok(!before.equals(await shot()), 'the picture shows it');
    await view.locator('[name=guests]').fill('900');
    await view.waitForFunction(() => /guests goes from 0 to 200/.test(document.querySelector('#said').textContent), null, { timeout: 120000 });
    assert.equal((await now()).guests, 40);
    assert.equal(await inner.evaluate(() => document.querySelector('#stop').hidden), true);
    // a question that comes before the frame has loaded is held back by the browser, which notes it
    assert.deepEqual(said.filter((t) => !/target origin provided .* does not match the recipient/.test(t)), []);

    // the same page on a site that the game doesn't name, and in a sandbox, where the game has no site at all
    const other = await browser.newPage({ viewport: { width: 640, height: 300 } }), warned = [];
    other.on('console', (m) => warned.push(m.text()));
    await other.goto(stranger);
    for (const till = Date.now() + 60000; Date.now() < till && !warned.some((t) => t.includes('isn\'t listened to'));) await rest(200);
    assert.ok(warned.some((t) => t.includes(`.listens_to("${stranger}")`)), warned.join('\n'));
    await rest(1000);
    assert.equal(await other.evaluate(() => 'ready' in document.documentElement.dataset), false, 'it never gets an answer');
    await other.close();
    await view.close();

    // embed.js: two scenes in one ordinary page, on the shop's site and with the game's files on the other one
    const ordinary = fs.readFileSync(path.join(REPO, 'docs/examples/on-a-page.html'), 'utf8').replaceAll('src="publish/"', `src="${games}/?level=low&seed=1"`);
    const blog = [ordinary.replace('src="publish/embed.js"', 'src="embed.js"'), 'text/html'], own = [fs.readFileSync(path.join(to, 'publish/embed.js')), 'text/javascript'];
    shows = (p) => (p === '/blog' ? blog : p === '/embed.js' && own);
    const text = await browser.newPage({ viewport: { width: 640, height: 400 } }), heard = [];
    await text.addInitScript(() => { if (location.search.includes('card=none')) Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined }); });
    await text.addInitScript(() => { const Real = window.AudioContext; window.AudioContext = class extends Real { constructor(...a) { super(...a); window.heardBy = this; } }; });
    text.on('console', (m) => heard.push(m.text()));
    text.on('pageerror', (e) => heard.push(e.message));
    const is = (id, state) => text.waitForFunction(([i, s]) => document.getElementById(i).state === s, [id, state], { timeout: 240000 }), scene = (id, work) => text.evaluate(([i, w]) => new Function('s', `return ${w}`)(document.getElementById(i)), [id, work]);
    await text.goto(`${shop}/blog`);
    await is('party', 'playing');
    assert.equal(await scene('dinner', 's.state'), 'waiting', 'what is far down has not begun to load');
    assert.equal(text.frames().length, 2);
    assert.deepEqual(await scene('party', "s.set({ guests: 900, floor: 'tile' })"), [{ name: 'guests', why: 'guests goes from 0 to 200' }]);
    assert.equal((await scene('party', 's.values()')).find((v) => v.name === 'floor').now, 'tile');
    // Space begins its sound, which is there while it is seen
    await text.locator('#party').click();
    await text.keyboard.press('Space');
    for (let i = 0; i < 100 && await text.frames()[1].evaluate(() => window.heardBy?.state) !== 'running'; i++) await rest(100);
    assert.equal(await text.frames()[1].evaluate(() => window.heardBy?.state), 'running');
    await scene('dinner', 's.scrollIntoView()');
    await is('dinner', 'playing');
    assert.deepEqual((await scene('dinner', 's.values()')).map((v) => v.now), [6, 6, 0.78, 8, 'stone', '#7a2020', true], 'what was set before it was there');
    assert.equal((await scene('dinner', 's.numbers()')).room, 36, 'and its first picture has it');
    // the one that nobody sees stands still, and goes on when it is seen again
    const steps = (k) => text.frames()[k].evaluate(() => new Promise((done) => { let n = 0; const was = GPUQueue.prototype.submit; GPUQueue.prototype.submit = function (...a) { n += 1; return was.apply(this, a); }; setTimeout(() => { GPUQueue.prototype.submit = was; done(n); }, 3000); }));
    // whether it comes to draw, or to stand still: a slow computer takes its time
    const comes = async (k, draws) => { for (let i = 0; i < 20; i++) if (await steps(k) > 0 === draws) return true; return false; };
    assert.ok(await comes(1, false), 'out of sight it draws nothing');
    const sounds = (k) => text.frames()[k].evaluate(() => window.heardBy?.state);
    assert.equal(await sounds(1), 'suspended', 'and its sound stops, though a browser asks it for no picture any more');
    assert.ok(await comes(2, true));
    await scene('dinner', 's.pause()');
    assert.ok(await comes(2, false));
    await scene('dinner', 's.play()');
    await scene('party', 's.scrollIntoView()');
    assert.ok(await comes(1, true), 'seen again it draws');
    if (process.env.ORC_KEEP) fs.writeFileSync(`${process.env.ORC_KEEP}-page.png`, await text.screenshot({ timeout: 120000 }));
    // taken out and put back it is as it was set
    await text.evaluate(() => { const s = document.querySelector('#party'); document.querySelector('h1').after(s); });
    await is('party', 'playing');
    assert.equal((await scene('party', 's.values()')).find((v) => v.name === 'floor').now, 'tile');
    // a card that is lost, and an address with nothing there
    const [, gone] = await Promise.all([is('party', 'failed'), scene('party', "new Promise((d) => { s.addEventListener('failed', (e) => d(e.detail), { once: true }); s.setAttribute('src', s.src.replace('?', '?card=none&')); })")]);
    assert.match(gone, /no WebGPU/);
    assert.deepEqual(await scene('party', 's.set({ guests: 1 })'), [{ name: '', why: 'the scene has failed' }]);
    assert.ok(await text.locator('#party .soon').isVisible(), 'and what stands between the tags is seen');
    // an address that is none: also who asked before that was known gets an answer
    assert.deepEqual(await text.evaluate(() => { const s = document.createElement('orc-scene'); s.setAttribute('src', 'https://'); const said = s.set({ guests: 1 }); document.querySelector('h1').after(s); s.scrollIntoView(); return Promise.race([said, new Promise((d) => { setTimeout(d, 5000, 'nothing'); })]); }), [{ name: '', why: 'the scene has failed' }]);
    assert.deepEqual(heard.filter((t) => !/target origin provided .* does not match the recipient/.test(t) && !/WebGPU/.test(t)), []);
    await text.close();

    // On a phone a game for keys says so and waits for a tap. That is seen and can be tapped, and the other scene doesn't wait for it.
    const phone = await (await browser.newContext({ viewport: { width: 640, height: 900 }, hasTouch: true, isMobile: true })).newPage();
    shows = (p) => p === '/embed.js' ? own : p === '/blog' && [`<!doctype html><meta name="viewport" content="width=device-width"><script type="module" src="embed.js"></script><orc-scene id="a" src="${games}/?level=low&keys"></orc-scene><orc-scene id="b" quiet src="${games}/?level=low&keys"></orc-scene>`, 'text/html'];
    await phone.goto(`${shop}/blog`);
    await phone.waitForFunction(() => [...document.querySelectorAll('orc-scene')].every((s) => s.hasAttribute('asks')), null, { timeout: 120000 });
    const inA = phone.frames().find((f) => f.parentFrame() && !f.url().includes('none'));
    assert.match(await inA.locator('#stop h1').textContent(), /needs a keyboard/);
    await phone.locator('#a').tap();
    await phone.waitForFunction(() => document.querySelector('#a').state === 'playing' && !document.querySelector('#a').hasAttribute('asks'), null, { timeout: 240000 });
  } finally { await browser?.close(); for (const s of servers) s.close(); throwAway(at); }
});
