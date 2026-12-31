// orc publish: what is in the folder, what keeps a game from being published, and what a first visit finds.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { launch } from '../lib/browser.mjs';
import { NOBODY } from '../lib/new.mjs';
import { privacy } from '../lib/publish.mjs';
import { BLOOD, folderOf } from '../lib/tools.mjs';
import { visit } from '../lib/visit.mjs';
import { sum } from '../lib/project.mjs';
import { block, glb } from './glb.mjs';
import { game, narrow, says } from './kit.mjs';
import { WINDOWS, below, link } from './windows.mjs';

// The whole heading: the engine's own notices name a version of Blood, too.
const INSIDE = new RegExp(`Blood ${BLOOD.replaceAll('.', '\\.')}, the language`);

const files = (g) => fs.readdirSync(g.file('publish'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => below(g.file('publish'), path.join(e.parentPath, e.name))).sort();

test('a game without a fault: the folder, its licences, and what others put there stays', async () => {
  const g = game(({ write, swap }) => { swap('game/game.blood', '"Test square"', '"Test <square> & more"'); write('CREDITS.md', 'Made by <nobody> & friends, me@example.com.'); write('assets/extra.txt', 'x'); });
  try {
    fs.mkdirSync(g.file('elsewhere/deep'), { recursive: true });
    fs.writeFileSync(g.file('elsewhere/deep/secret.txt'), 'secret');
    link(g.file('elsewhere'), g.file('assets/linked'));      // what is behind a link never goes along
    const { code, json } = await g.orc('publish', '--json');
    assert.equal(code, 0, JSON.stringify(json.problems));
    const web = fs.readdirSync(path.join(import.meta.dirname, '../web'));
    assert.deepEqual(files(g), [...web, 'game.wasm', 'licences.html', 'assets/colours.txt', 'assets/extra.txt'].sort());
    const page = g.read('publish/index.html').toString(), licences = g.read('publish/licences.html').toString();
    assert.match(page, /<title>Test &lt;square&gt; &amp; more<\/title>/);
    const sizes = JSON.parse(/id="orc-files">(.*?)<\/script>/.exec(page)[1]);
    assert.deepEqual(sizes, Object.fromEntries(['game.wasm', 'assets/colours.txt', 'assets/extra.txt'].map((f) => [f, g.read(`publish/${f}`).length])));
    assert.match(page, /rel="license" href="licences\.html"/);
    for (const what of [/Made by &lt;nobody&gt; &amp; friends/, /The engine, ORC BLOOD/, /Apache License/, INSIDE, /Unicode/]) assert.match(licences, what);
    // The guard's list and the texts name the same addresses: no more, and none is missing.
    const mails = (t) => [...new Set(t.match(/[\p{L}\p{N}._%+-]+@(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}/gu))].filter((m) => !/@(users\.noreply\.github|example)\.com$/.test(m)).sort();
    assert.deepEqual(mails(licences), JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../tools/files.json'), 'utf8'))['publish/licences.html'].addresses);
    const shown = licences.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
    assert.ok(shown.includes(fs.readFileSync(path.join(folderOf('blood'), 'THIRD-PARTY-NOTICES.md'), 'utf8').trim()), 'the notices are word for word');
    assert.ok(json.unchecked.some((u) => /your web host/.test(u)));
    assert.ok(json.firstVisit.files.includes('game.wasm') && !json.firstVisit.files.includes('licences.html'));

    fs.writeFileSync(g.file('publish/CNAME'), 'example.com');
    assert.ok(!(json.hints ?? []).some((h) => h.where === 'CREDITS.md'));
    fs.writeFileSync(g.file('CREDITS.md'), NOBODY);
    fs.rmSync(g.file('assets/extra.txt'));
    const again = await g.orc('publish', '--json');
    assert.equal(again.code, 0, JSON.stringify(again.json.problems));
    assert.deepEqual(again.json.leftAlone, ['CNAME']);
    assert.ok(says({ problems: again.json.hints }, /CREDITS\.md/, /doesn't say yet who made/));
    assert.ok(!files(g).includes('assets/extra.txt'), 'what the game has no more is gone');
    assert.ok(files(g).includes('CNAME'));

    // A fault later: the good one stays as it is.
    const before = g.read('publish/game.wasm');
    fs.writeFileSync(g.file('game/more.blood'), 'namespace game\npub fn more() -> u32 { missing }\n');
    const bad = await g.orc('publish', '--json');
    assert.equal(bad.code, 1);
    assert.ok(says(bad.json, /more\.blood/, /missing/));
    assert.ok(before.equals(g.read('publish/game.wasm')));
  } finally { g.end(); }
});

test('not published: a folder of somebody\'s computer in it, a game that stops when played, and a place that holds something else', async () => {
  const [secret, stops, taken] = [
    game(({ write }) => write('assets/model.txt', `made in ${path.posix.join('/', 'home', 'somebody', 'secret')}/file`)),
    // Without its unit test, which would find it before.
    game(({ swap, remove }) => { swap('game/game.blood', 'if held & RIGHT != 0 { g.x += 0.0625 }', 'if held & RIGHT != 0 { g.over = g.wants[9].len().to_u32() }'); remove('game/game_tests.blood'); }),
    game(({ write }) => write('site/diary.txt', 'mine')),
  ];
  try {
    const [a, b, c] = await Promise.all([secret.orc('publish', '--json'), stops.orc('publish', '--json'), taken.orc('publish', '--out', 'site', '--json')]);
    assert.equal(a.code, 1);
    assert.ok(says(a.json, /^assets\/model\.txt$/, /somebody's computer/));
    assert.ok(!JSON.stringify(a.json).includes('secret'), 'and it doesn\'t repeat it');
    assert.equal(b.code, 1);
    assert.ok(says(b.json, /the page/, /stops while somebody plays.*index past the end/), JSON.stringify(b.json.problems));
    assert.equal(c.code, 2);
    assert.match(c.json.problems[0].what, /holds something else/);
    for (const g of [secret, stops]) assert.ok(!fs.existsSync(g.file('publish')));
    assert.deepEqual(fs.readdirSync(taken.file('site')), ['diary.txt']);
  } finally { for (const g of [secret, stops, taken]) g.end(); }
});

test('a new game waits for the verdict of each model, an older one is told, worst first', async () => {
  const sums = (models) => JSON.stringify({ from: 'ORC BLOOD', version: '0.1.1', made: {}, files: {}, ...(models && { models }) }), theirs = glb([block([-1, 0, -1], [1, 1, 1])]);
  const g = game(({ write }) => { write('assets/theirs.glb', theirs); write('assets/lazy.glb', glb([block([-2, 0, -1], [1, 1, 1])])); write('CREDITS.md', '- assets/theirs.glb, assets/lazy.glb: the tests, MIT\n'); write('engine/sums.json', sums({ 'theirs.glb': sum(theirs) })); });
  try {
    const stops = await g.orc('publish', '--json');
    assert.equal(stops.code, 1, JSON.stringify(stops.json));
    assert.deepEqual(stops.json.unjudged, ['lazy.glb']);
    assert.match(stops.json.problems[0].what, /no verdict: orc model fails it: surface.*nobody has judged it/);
    assert.ok(!fs.existsSync(g.file('publish')));
    fs.writeFileSync(g.file('engine/sums.json'), sums());
    const older = await g.orc('publish', '--json');
    assert.equal(older.code, 0, JSON.stringify(older.json.problems));
    assert.deepEqual(older.json.hints.filter((h) => /no verdict/.test(h.what)).map((h) => h.where), ['assets/lazy.glb', 'assets/theirs.glb']);
  } finally { g.end(); }
});

test('--out never writes into the game itself, through a link, or over something else', async () => {
  const g = game(({ write }) => write('elsewhere/x', 'x'));
  try {
    link(g.file('elsewhere'), g.file('link'));
    fs.mkdirSync(g.file('empty'));
    for (const [to, what] of [['.orc/publish', /part of the game/], ['plays', /part of the game/], ['assets/site', /part of the game/], ['Game', /part of the game/], ['.', /own folder/], ['..', /own folder/], ['link', /is a link/], ['elsewhere', /holds something else/]]) {
      const { code, json } = await g.orc('publish', '--out', to, '--json');
      assert.equal(code, 2, to);
      assert.match(json.problems[0].what, what, to);
    }
    assert.deepEqual(fs.readdirSync(g.file('elsewhere')), ['x']);
  } finally { g.end(); }
});

test('private things: folders, keys, and words packed into a picture, each by its place and never repeated', async () => {
  const chunk = (kind, data) => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length, 0); b.write(kind, 4, 'latin1'); data.copy(b, 8); return b; }, folder = (...p) => path.posix.join('/', ...p, 'model.blend');
  const g = game(() => {});
  try {
    const put = (f, b) => fs.writeFileSync(g.file(`assets/${f}`), b);
    fs.writeFileSync(g.file('CREDITS.md'), '- assets/words.png: Jo Doe, CC0\n');
    put('low.txt', folder('users', 'alice', 'work'));
    put('umlaut.txt', folder('users', 'Ünal'));
    put('kana.txt', `C:${folder('Users', '花子').replaceAll('/', '\\')}`);
    put('kana.bin', Buffer.from(folder('home', '花子'), 'utf16le'));
    put('wide.bin', Buffer.from(folder('home', 'alice'), 'utf16le'));
    put('key.txt', `-----BEGIN ${'PRIVATE KEY'}-----`);
    put('token.txt', `gh${'p_'}${'a1B2'.repeat(9)}`);
    put('mail.txt', 'alice@example.com');
    put('words.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('zTXt', Buffer.concat([Buffer.from('from\0\0'), zlib.deflateSync(Buffer.from(folder('home', 'alice')))])), chunk('IEND', Buffer.alloc(0))]));
    const { code, json } = await g.orc('publish', '--json');
    assert.equal(code, 1);
    assert.deepEqual(json.problems.map((p) => p.where).sort(), ['assets/kana.bin', 'assets/kana.txt', 'assets/key.txt', 'assets/low.txt', 'assets/token.txt', 'assets/umlaut.txt', 'assets/wide.bin', 'assets/words.png']);
    assert.ok(json.hints.some((h) => h.where === 'assets/mail.txt'));
    assert.ok(!/alice|Ünal|花子|a1B2/.test(JSON.stringify(json)));
  } finally { g.end(); }
});

test('a shader that breaks only while somebody plays keeps a game from being published', async () => {
  const g = game(({ swap }) => swap('game/game.blood', 'if held & SMUDGE != 0 { g.smudge = true }', 'if held & (SMUDGE | RIGHT) != 0 && g.steps > 1 && !g.peeks { g.smudge = true; g.peeks = true }'));
  try {
    const { code, json } = await g.orc('publish', '--json');
    assert.equal(code, 1);
    assert.ok(says(json, /the page/, /colour_of_nothing/), JSON.stringify(json.problems));
  } finally { g.end(); }
});

test('a first visit finds other places, addresses from the top, missing files and a page that shows nothing', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-visit-'));
  const page = (script) => fs.writeFileSync(path.join(at, 'index.html'), `<!doctype html><canvas width="640" height="360"></canvas><div id="words"></div><div id="stop" hidden></div><script>const g = document.querySelector('canvas').getContext('2d'); const draw = () => { g.fillStyle = 'red'; g.fillRect(0, 0, 99, 99); }; ${script}</script>`);
  try {
    page('draw();');
    assert.deepEqual((await visit(at)).problems, []);
    page('fetch("https://example.com/x").catch(() => {}); draw();');
    assert.match((await visit(at)).problems[0].what, /asks another place: example\.com/);
    page('fetch("/top.txt"); fetch("gone.txt"); setTimeout(draw, 500);');
    assert.deepEqual((await visit(at)).problems.map((p) => p.where).sort(), ['/top.txt', 'gone.txt']);
  } finally { fs.rmSync(at, { recursive: true }); }
});

// Windows allows no " in a name.
const ODD = WINDOWS ? 'a \'b\' & c.png' : 'a "b" & c.png';
test('--one-file: the whole game in one page, by a double click and inside somebody else\'s page that can\'t hold the mouse', async () => {
  const g = game(({ write, swap }) => {
    swap('game/game.blood', '"mouse": "none"', '"mouse": "look"');
    swap('game/web.blood', '_look_x: f32', 'look_x: f32'); swap('game/web.blood', 'g.step(held)', 'g.step(held)\n    if look_x > 0.0 { g.x += 0.5 }');
    swap('game/game.blood', '"Test square"', '"Test </script> <!-- square"');
    swap('game/game.blood', '"keys": []}]}', '"keys": []}], "font": "own.ttf"}'); write('assets/own.ttf', narrow());
    write('CREDITS.md', `Made by <nobody> & friends.\n- assets/${ODD}: Jo Doe, CC0\n- assets/own.ttf: Jo Doe, OFL\n`); write(`assets/${ODD}`, 'x');
  });
  let server = null, browser = null;
  try {
    const [r, wrong] = await Promise.all([g.orc('publish', '--one-file', '--json'), g.orc('publish', '--one-file', '--out', 'site', '--json')]);
    assert.equal(r.code, 0, JSON.stringify(r.json.problems)); assert.deepEqual([r.json.file, fs.existsSync(g.file('publish'))], ['publish.html', false]);
    assert.equal(wrong.code, 2); assert.match(wrong.json.problems[0].what, /no name for a page/);
    const page = g.read('publish.html').toString();
    assert.equal(r.json.bytes, Buffer.byteLength(page));
    // Nothing is asked for beside it, and everybody whose work is in it stands in it in plain words.
    assert.ok(!/(?:src|href)="(?!#|data:)[^"]*"/.test(page.replace(/<section[\s\S]*?<\/section>/, '')), 'nothing beside it');
    for (const what of [/Made by &lt;nobody&gt; &amp; friends/, /The engine, ORC BLOOD/, /Apache License/, INSIDE, /Unicode/, /<link rel="license" href="#licences">/]) assert.match(page, what);
    fs.appendFileSync(g.file('mine.html'), 'my own page');
    const [again, mine] = [await g.orc('publish', '--one-file', '--json'), await g.orc('publish', '--one-file', '--out', 'mine.html', '--json')];
    assert.equal(again.code, 0, 'its own page is written anew'); assert.equal(mine.code, 2); assert.match(mine.json.problems[0].what, /isn't a page that orc/); assert.equal(g.read('mine.html').toString(), 'my own page');

    server = http.createServer((ask, answer) => { answer.writeHead(200, { 'content-type': 'text/html' }); answer.end(ask.url === '/game' ? page : '<!doctype html><body style="margin:0"><iframe sandbox="allow-scripts" src="/game" style="border:0;width:400px;height:200px"></iframe>'); });
    await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
    browser = await launch();
    const view = await browser.newPage({ viewport: { width: 400, height: 260 } }), asked = [], faults = [];
    view.on('request', (q) => { if (!/^(?:data|blob):/.test(q.url())) asked.push(new URL(q.url()).pathname); }); view.on('pageerror', (e) => faults.push(e.message));
    await view.goto(`http://127.0.0.1:${server.address().port}/`);
    const inner = view.frames().find((f) => f.url().endsWith('/game')), shot = () => view.screenshot(), wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
    await inner.waitForFunction(() => !document.querySelector('#loading') || !document.querySelector('#stop').hidden, null, { timeout: 60000 });
    assert.equal(await inner.evaluate(() => document.querySelector('#stop').hidden ? '' : document.querySelector('#stop').innerText), '');
    assert.ok(await inner.evaluate(() => [...document.fonts].some((f) => f.family === 'Own' && f.status === 'loaded')), 'its own letters come out of the page too');
    await view.mouse.move(100, 100); await view.mouse.move(140, 100); await wait(300);
    const before = await shot(); await view.mouse.move(180, 100); await wait(300);
    assert.ok(before.equals(await shot()), 'before the first click the mouse turns nothing');
    await view.mouse.click(180, 100); await wait(500); await view.mouse.move(200, 100); await wait(500);
    assert.ok(!before.equals(await shot()), 'after it, moving over the picture turns the view, though the mouse can\'t be held');
    const there = await shot(); await view.mouse.move(200, 230); await wait(100); await view.mouse.move(380, 230); await wait(100); await view.mouse.move(380, 100); await wait(500);
    assert.ok(there.equals(await shot()), 'the way outside the picture is no turn');
    assert.deepEqual([asked.sort(), faults], [['/', '/game'], []]);
    // The licences, for whoever asks for them.
    await inner.evaluate(() => { location.hash = '#licences'; }); assert.equal(await inner.evaluate(() => getComputedStyle(document.querySelector('#licences')).display), 'block');
    // They stay while one goes to a part of them, and the way back leads to the game.
    const after = (to) => inner.evaluate((to) => { document.querySelector(`#licences a[href="${to}"]`).click(); return new Promise((done) => { setTimeout(() => done([location.hash, getComputedStyle(document.querySelector('#licences')).display]), 100); }); }, to);
    const part = await inner.evaluate(() => [...document.querySelectorAll('#licences a[href^="#"]')].map((a) => a.getAttribute('href')).find((h) => h.length > 1));
    assert.deepEqual(await after(part), [part, 'block']); assert.deepEqual(await after('#'), ['', 'none']);
    assert.ok(!fs.existsSync(g.file('.orc/one-file')) && !fs.existsSync(g.file('.orc/publish')));
  } finally { await browser?.close(); server?.close(); server?.closeAllConnections(); g.end(); }
});

test('--one-file takes a page of the game\'s own along: its scripts, styles, letters, pictures and what it fetches', async () => {
  const PAGE = `// import { gone } from './gone.js';
import { sheet } from './parts/sheet.js';
import { LATE } from './parts/late.js';
export const WORD = 'round';
export default async () => {
  sheet(new URL('page.css', import.meta.url).href);
  const far = await (await fetch(new URL('../words.json', import.meta.url))).json(), near = await (await fetch('assets/words.json')).json(), other = (await import('./parts/other.js')).other();
  document.body.insertAdjacentHTML('beforeend', '<p id="mine">here</p>');
  // what the game shares with the page lies above it, and a worker is named by its address alone
  const picture = new Image(); picture.src = new URL('../shared%20dot.svg', import.meta.url).href; await picture.decode();
  const work = new Worker(new URL('work.js', import.meta.url), { type: 'module' }), said = await new Promise((yes, no) => { work.onmessage = (e) => yes(e.data); work.onerror = () => no(new Error('no worker')); });
  await new OfflineAudioContext(1, 128, 44100).audioWorklet.addModule(new URL('tone.mjs', import.meta.url));
  window.mine = { wide: picture.naturalWidth, said, far, near, other, late: LATE, away: new URL('/x', 'https://example.com/y').href };
  return { look: { x: 1, y: 1 }, live() {}, held: () => [], show() {} };
};
`;
  const g = game(({ write }) => {
    write('assets/page/page.js', PAGE); write('assets/words.json', '{"a":"</script> 1"}');
    write('assets/page/parts/sheet.js', "import './late.js';\nexport const sheet = (href) => document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href }));\n");
    write('assets/page/parts/late.js', "export const LATE = 'late';\n");
    // the two know each other
    write('assets/page/parts/other.js', "import { WORD } from '../page.js';\nexport const other = () => WORD;\n");
    write('assets/page/page.css', "@import 'parts/more.css';\n@font-face { font-family: Mine; src: url(mine.ttf); }\n@font-face { font-family: Shared; src: url('../shared.ttf'); }\n#mine { position: fixed; z-index: 3; inset: 0; margin: 0; font-family: Mine; background: rgb(9, 8, 7); }\n");
    write('assets/page/parts/more.css', '#mine { color: rgb(1, 2, 3); border-image: url("../dot.svg") 1; }\n');
    write('assets/shared.ttf', narrow()); write('assets/shared dot.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="6" height="6"/>'); write('assets/page/work.js', "postMessage('work');\n"); write('assets/page/tone.mjs', "registerProcessor('tone', class extends AudioWorkletProcessor { process() { return false; } });\n");
    write('assets/page/mine.ttf', narrow()); write('assets/page/dot.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>');
    write('assets/page/logo.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"/>');
    write('CREDITS.md', '- assets/page/logo.svg: Jo Doe, CC0\n- assets/shared.ttf: Jo Doe, OFL\n- assets/shared dot.svg: Jo Doe, CC0\n- assets/page/mine.ttf: Jo Doe, OFL\n- assets/page/dot.svg: Jo Doe, CC0\n');
  });
  let browser = null;
  try {
    const r = await g.orc('publish', '--one-file', '--json');
    assert.equal(r.code, 0, JSON.stringify(r.json.problems));
    browser = await launch();
    const page = await browser.newPage({ viewport: { width: 400, height: 260 } }), asked = [], faults = [];
    page.on('request', (q) => { if (!/^(?:data|blob):/.test(q.url())) asked.push(q.url()); }); page.on('pageerror', (e) => faults.push(e.message));
    const file = pathToFileURL(g.file('publish.html')).href;
    // the logo on the loading page comes from inside as well
    await page.addInitScript(() => { const id = setInterval(() => { const i = document.querySelector('#loading .drawn .grey img'); if (i) { window.logo = [i.naturalWidth, i.src.slice(0, 5)]; clearInterval(id); } }, 5); });
    await page.goto(file);
    await page.waitForFunction(() => window.mine && (!document.querySelector('#loading') || !document.querySelector('#stop').hidden), null, { timeout: 60000 });
    assert.deepEqual(await page.evaluate(() => window.mine), { wide: 6, said: 'work', far: { a: '</script> 1' }, near: { a: '</script> 1' }, other: 'round', late: 'late', away: 'https://example.com/x' });
    assert.deepEqual(await page.evaluate(() => window.logo), [300, 'blob:']);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#mine')).backgroundColor === 'rgb(9, 8, 7)');
    assert.deepEqual(await page.evaluate(async () => { await document.fonts.load('16px Mine'); await document.fonts.load('16px Shared'); const s = getComputedStyle(document.querySelector('#mine')); return [s.color, /^url\("blob:/.test(s.borderImageSource), ['Mine', 'Shared'].every((n) => [...document.fonts].some((f) => f.family.includes(n) && f.status === 'loaded'))]; }), ['rgb(1, 2, 3)', true, true]);
    assert.deepEqual([asked, faults], [[file], []]);
    // what such a page lays over the game is left out as well
    const see = async (...more) => { const s = await g.orc('see', '--size', '320x180', '--json', '--out', 'seen.png', ...more); assert.equal(s.code, 0, JSON.stringify(s.json.problems)); return g.read('seen.png'); };
    const [all, bare] = [await see(), await see('--no-words')];
    fs.rmSync(g.file('assets/page'), { recursive: true });
    assert.ok(!all.equals(bare) && bare.equals(await see('--no-words')), 'a picture without words is the game alone');
    fs.mkdirSync(g.file('assets/page')); fs.writeFileSync(g.file('assets/page/page.js'), "import './gone.js';\nexport default async () => ({});\n");
    const gone = await g.orc('publish', '--one-file', '--json');
    assert.ok(gone.code !== 0 && JSON.stringify(gone.json).includes('assets/page/gone.js'), JSON.stringify(gone.json));
  } finally { await browser?.close(); g.end(); }
});

test('what is packed and can\'t be opened, or not all of it, is never passed over', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-packed-')), told = path.posix.join('/', 'home', 'alice', 'model.blend'), pack = (b, times = 1) => (times ? pack(zlib.gzipSync(b), times - 1) : b);
  const said = (b, most) => { fs.writeFileSync(path.join(at, 'thing.glb'), b); return privacy(at, most).problems.map((p) => p.what); };
  try {
    assert.deepEqual(said(pack('fine'.repeat(500))), []);
    assert.match(said(pack(told)).join(), /the name of a folder/);
    assert.match(said(pack(told, 3)).join(), /the name of a folder/);
    assert.match(said(pack(told.padEnd(3000)), 2000).join(), /can't look into all of it/, 'more than fits');
    assert.match(said(pack(told).subarray(0, -9)).join(), /can't look into all of it/, 'broken off');
    assert.match(said(pack(told, 9)).join(), /can't look into all of it/, 'packed again and again');
    assert.deepEqual(said(Buffer.from([0x1f, 0x8b, 0, 1, 2])), [], 'it only begins like something packed');
    // the same for words packed inside a picture
    const chunk = (kind, data) => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length, 0); b.write(kind, 4, 'latin1'); data.copy(b, 8); return b; };
    const picture = (kind, head, packed) => Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk(kind, Buffer.concat([Buffer.from(head), packed])), chunk('IEND', Buffer.alloc(0))]), words = zlib.deflateSync(told.padEnd(3000));
    for (const [kind, head] of [['zTXt', 'from\0\0'], ['iTXt', 'from\0\x01\0en\0from\0']]) {
      assert.match(said(picture(kind, head, words)).join(), /the name of a folder/);
      assert.match(said(picture(kind, head, words.subarray(0, -9))).join(), /can't look into all of it/, `${kind} broken off`);
      assert.match(said(picture(kind, head, words), 2000).join(), /can't look into all of it/, `${kind} with more than fits`);
    }
  } finally { fs.rmSync(at, { recursive: true }); }
});
