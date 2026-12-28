// The engine's own pictures of surfaces: a game asks for engine/surfaces/NAME.glb, and they lie in its copy of the engine.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { after, test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { game, says } from './kit.mjs';

const BLOOD = 'game/game.blood', lie = ({ write }) => { for (const n of ['stone', 'sand', 'moss']) write(`engine/plain/surfaces/${n}.glb`, `the picture of ${n}`); write('engine/plain/surfaces/README.md', 'not for a game'); };
const wants = (...names) => ({ swap }) => swap(BLOOD, 'wants: ["colours.txt"]', `wants: [${['colours.txt', ...names].map((n) => `"${n}"`).join(', ')}]`);
/** The shape stands further to the right once a second file is there. */
const shows = ({ swap }) => swap(BLOOD, '* between - g.eye()', '* between - g.eye() + (if g.got > 1 { 0.5 } else { 0.0 })');
const late = ({ swap }) => swap(BLOOD, 'if g.peeks { g.x += 0.25 }', 'if g.wants.len() == 1 { g.wants.push("engine/surfaces/stone.glb") }');
const games = [], made = (...changes) => { const g = game((c) => { for (const f of [lie, ...changes]) f(c); }); games.push(g); return g; };
after(() => { for (const g of games) g.end(); });

test('what a game asks for below engine/ comes from its copy of the engine, in the plays and on the page', async () => {
  const { code, json } = await made(wants('engine/surfaces/stone.glb')).orc('check', '--json');
  assert.equal(code, 0, JSON.stringify(json.problems));
});

test('a name that the engine doesn\'t have, and a folder of the game that nobody would ever read', async () => {
  const [none, own] = await Promise.all([made(wants('engine/surfaces/ston.glb')).orc('check', '--json'), made(({ write }) => write('assets/engine/surfaces/stone.glb', 'mine')).orc('check', '--quick', '--json')]);
  assert.equal(none.code, 1);
  assert.match(says(none.json, /^assets\/engine\/surfaces\/ston\.glb$/, /the engine's own, and it has no such file/)?.fix ?? '', /^It has: engine\/surfaces\/moss\.glb, engine\/surfaces\/sand\.glb, engine\/surfaces\/stone\.glb\.$/, JSON.stringify(none.json.problems));
  assert.equal(own.code, 1);
  assert.ok(says(own.json, /^assets\/engine$/, /the engine's own/), JSON.stringify(own.json.problems));
});

test('a file that only the picture itself asks for is in that picture', async () => {
  const [first, only, without] = [made(shows, wants('engine/surfaces/stone.glb')), made(shows, late), made(shows)], small = ['see', '--at', '10', '--size', '320x180', '--no-words', '--json'];
  const said = await Promise.all([first, only, without].map((g) => g.orc(...small)));
  assert.deepEqual(said.map((r) => [r.code, r.json.numbers.files]), [[0, 2], [0, 2], [0, 1]], JSON.stringify(said.map((r) => r.json.problems)));
  const [a, b, c] = [first, only, without].map((g) => g.read('.orc/see/picture.png'));
  assert.ok(a.equals(b), 'the same as if it had been there from the start');
  assert.ok(!a.equals(c), 'and the file does show');
});

test('published: the folder has every surface, the one file only those that the game is known to want', async () => {
  const g = made(wants('engine/surfaces/stone.glb')), [folder, one] = await Promise.all([g.orc('publish', '--json'), g.orc('publish', '--one-file', '--json')]);
  assert.deepEqual([folder.code, one.code], [0, 0], JSON.stringify([folder.json.problems, one.json.problems]));
  assert.deepEqual(folder.json.files.map((f) => f.file).filter((f) => f.startsWith('assets/')), ['assets/colours.txt', 'assets/engine/surfaces/moss.glb', 'assets/engine/surfaces/sand.glb', 'assets/engine/surfaces/stone.glb']);
  assert.ok(folder.json.firstVisit.files.includes('assets/engine/surfaces/stone.glb') && !folder.json.firstVisit.files.includes('assets/engine/surfaces/moss.glb'));
  assert.ok(!folder.json.hints.some((h) => /surfaces/.test(h.what)));
  assert.deepEqual([...g.read('publish.html').toString().matchAll(/data-file="([^"]+)"/g)].map((m) => m[1]).sort(), ['assets/colours.txt', 'assets/engine/surfaces/stone.glb', 'game.wasm']);
  assert.match(one.json.hints.find((h) => /surfaces/.test(h.what))?.what ?? '', /^2 of the engine's surfaces are left out, .*: moss, sand$/);
  assert.ok(fs.existsSync(g.file('publish/assets/engine/surfaces/moss.glb')));
});

test('one file: surfaces that were left out are told only where the game may want one', async () => {
  // One name in game/, another in a package beside it.
  const says = ({ swap, write }) => { swap(BLOOD, 'namespace game\n', 'namespace game\n// a wall of Sand\n'); write('world/court.blood', 'namespace world\n// a roof of Moss\n'); }, model = ({ write }) => { write('assets/wall.glb', 'nobody asks for it'); write('CREDITS.md', '- assets/wall.glb: Jo Doe, CC0\n'); };
  const told = await Promise.all([made(), made(says), made(model)].map(async (g) => { const { code, json } = await g.orc('publish', '--one-file', '--json'); assert.equal(code, 0, JSON.stringify(json.problems)); return (json.hints ?? []).map((h) => /surfaces are left out.*: (.*)$/.exec(h.what)?.[1]).filter(Boolean); }));
  assert.deepEqual(told, [[], ['moss, sand'], ['moss, sand, stone']]);
});

test('one file: a surface that was left out is missed in silence, and the game goes on', async () => {
  // Far on the left it wants a second one, and neither the first visit nor a kept play gets there.
  const g = made(wants('engine/surfaces/stone.glb'), ({ swap }) => swap(BLOOD, '    if g.x >= 3.0 {', '    if g.x <= -2.0 && g.wants.len() == 2 { g.wants.push("engine/surfaces/moss.glb") }\n    if g.x >= 3.0 {'));
  const { code, json } = await g.orc('publish', '--one-file', '--json');
  assert.equal(code, 0, JSON.stringify(json.problems));
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 180 } }), said = [];
    page.on('console', (m) => { if (m.type() === 'error') said.push(m.text()); }); page.on('pageerror', (e) => said.push(e.message));
    await page.goto(pathToFileURL(g.file('publish.html')).href);
    await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 60000 });
    await page.keyboard.down('ArrowLeft');
    await page.waitForFunction(() => /place -3/.test(document.querySelector('#words').innerText), null, { timeout: 60000 });
    await page.waitForTimeout(500);
    assert.deepEqual([said, await page.evaluate(() => document.querySelector('#stop').hidden)], [[], true]);
  } finally { await browser.close(); }
});

test('the first picture a player sees has the file that only the picture asked for', async () => {
  const g = made(late), { code, json } = await g.orc('publish', '--json');
  assert.equal(code, 0, JSON.stringify(json.problems));
  // The file comes slowly, as on a slow line.
  const sent = [], server = http.createServer((ask, answer) => { const name = ask.url.slice(1) || 'index.html', file = g.file(`publish/${name}`), there = fs.existsSync(file); setTimeout(() => { if (name.endsWith('stone.glb')) sent.push(name); answer.writeHead(there ? 200 : 404, { 'content-type': name.endsWith('.js') ? 'text/javascript' : name.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); answer.end(there ? fs.readFileSync(file) : ''); }, name.endsWith('stone.glb') ? 700 : 0); });
  let browser = null;
  try {
    await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
    browser = await launch();
    const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 60000, polling: 20 });
    assert.deepEqual([sent, await page.evaluate(() => document.querySelector('#stop').hidden)], [['assets/engine/surfaces/stone.glb'], true]);

    // When it never comes, the game begins without it after 20 seconds, and not after 40.
    const other = await browser.newPage({ viewport: { width: 320, height: 180 } });
    await other.clock.install();
    await other.route('**/stone.glb', () => {});
    await other.goto(`http://127.0.0.1:${server.address().port}/`);
    await other.waitForFunction(() => /place/.test(document.querySelector('#words').innerText), null, { timeout: 60000 });
    await other.waitForTimeout(500);
    assert.equal(await other.locator('#loading').count(), 1, 'it waits for the file');
    await other.clock.runFor(21000);
    // Asked from here, because the page's own clock may stand still after runFor.
    let gone = false;
    for (const from = Date.now(); !gone && Date.now() - from < 8000; await new Promise((done) => { setTimeout(done, 100); })) gone = await other.locator('#loading').count() === 0;
    assert.ok(gone, 'nobody waits twice for the same file');
  } finally { await browser?.close(); server.close(); server.closeAllConnections(); }
});

test('a file that only a play\'s very last picture asks for is looked for, too', async () => {
  // Won after 68 steps: past the first second, and not one of the steps that are drawn on the way.
  const g = made(({ swap, write }) => { swap(BLOOD, 'if g.peeks { g.x += 0.25 }', 'if g.over == 1 && g.wants.len() == 1 { g.wants.push("engine/surfaces/nope.glb") }'); write('plays/last.play', 'hold left 10\nuntil state = won within 5s hold right\n'); });
  const { code, json } = await g.orc('play', 'last', '--json');
  assert.equal(json.plays?.[0]?.steps, 68, JSON.stringify(json));
  assert.equal(code, 1);
  assert.ok(says(json, /^assets\/engine\/surfaces\/nope\.glb$/, /it has no such file/), JSON.stringify(json.problems));
});
