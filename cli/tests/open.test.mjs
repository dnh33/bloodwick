// orc open: the address, who gets a window and who doesn't, what is served and what not, building again, and the end.
// No test opens a window: the program that would do it is a stand-in, and PATH holds nothing else.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { wav } from '../lib/sound.mjs';
import { me, opener, quoted } from '../lib/open.mjs';
import { game, narrow } from './kit.mjs';
import { APART, WINDOWS, interrupt, link } from './windows.mjs';

const ORC = path.join(import.meta.dirname, '../orc.mjs'), running = new Set();
after(() => { for (const c of running) c.kill('SIGKILL'); });
/** `orc open` at work: { url, said(), end(signal) }. */
async function start(g, ...args) {
  const fake = g.file('fake');
  fs.mkdirSync(fake, { recursive: true });
  for (const name of ['xdg-open', 'open']) fs.writeFileSync(path.join(fake, name), `#!/bin/sh\necho "$1" >> '${g.file('opened')}'\n`, { mode: 0o755 });
  const c = spawn(process.execPath, [ORC, 'open', ...args, '--json'], { cwd: g.at, ...APART, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PATH: fake, DISPLAY: ':none', ORC_NO_BROWSER: '', CI: '', SSH_CONNECTION: '', SSH_TTY: '' } });
  running.add(c);
  let out = '', err = '';
  c.stderr.on('data', (d) => { err += d; });
  const over = new Promise((done) => { c.on('close', (code, signal) => { running.delete(c); done([code, signal]); }); });
  const first = await new Promise((done, fail) => { c.stdout.on('data', (d) => { out += d; try { done(JSON.parse(out)); } catch { /* not all of it yet */ } }); over.then((r) => fail(Error(`it ended: ${r} ${out} ${err}`))); });
  return { first, url: first.url, said: () => err, end: (signal) => { interrupt(c, signal); return over; } };
}
const ask = (url, more = {}) => new Promise((done, fail) => { const r = http.request(url, more, (a) => { let t = ''; a.on('data', (d) => { t += d; }); a.on('end', () => done({ code: a.statusCode, text: t, type: a.headers['content-type'] })); }); r.on('error', fail); r.end(); });
const until = async (what, long = 20000) => { for (const from = Date.now(); Date.now() - from < long;) { if (await what()) return true; await new Promise((r) => { setTimeout(r, 100); }); } return false; };
/** The game's words, once it has begun. They are there a little before that, behind the curtain, with the first picture, and what is pressed then is dropped. */
const wordsOf = (page) => page.evaluate(() => (document.querySelector('#loading') ? '' : document.querySelector('#words').innerText)).catch(() => '');
/** In the page: a graphics card that takes a second for the first picture. */
const slowCard = () => { const own = GPUQueue.prototype.onSubmittedWorkDone; let n = 0; GPUQueue.prototype.onSubmittedWorkDone = function done() { return n++ ? own.call(this) : own.call(this).then(() => new Promise((go) => { setTimeout(go, 1000); })); }; };

test('a window only for a person who sits there', () => {
  const at = { asked: false, tty: true, env: { DISPLAY: ':0' }, platform: 'linux' };
  assert.deepEqual(opener(at), { program: 'xdg-open' });
  assert.deepEqual(opener({ ...at, env: {}, platform: 'darwin' }), { program: 'open' });
  assert.equal(opener({ ...at, env: { SystemRoot: 'D:\\Win' }, platform: 'win32' }).program, 'D:\\Win\\System32\\rundll32.exe');
  for (const less of [{ asked: true }, { json: true }, { json: true, platform: 'darwin' }, { tty: false }, { env: {} }, { env: { DISPLAY: ':0', CI: '1' } }, { env: { DISPLAY: ':0', SSH_CONNECTION: 'x' } }, { env: { DISPLAY: ':0', ORC_NO_BROWSER: '1' } }, { platform: 'darwin', tty: false }, { platform: 'win32', tty: false }, { platform: 'win32', json: true }, { platform: 'darwin', env: { ORC_NO_BROWSER: '1' } }]) assert.ok(opener({ ...at, ...less }).why, JSON.stringify(less));
});

test('the line to copy works where orc is on the path and where it isn\'t', () => {
  const g = game();
  try {
    assert.match(me({ PATH: '' }), /^node .*orc\.mjs['"]?$/);
    if (WINDOWS) {
      // As npm writes it, and as some that stand in for npm write one more before it.
      const put = (name, to) => { fs.mkdirSync(g.file(name)); fs.writeFileSync(g.file(`${name}/orc.cmd`), `@ECHO off\r\nSET dp0=%~dp0\r\n"%_prog%"  "${to}" %*\r\n`); return me({ PATH: g.file(name) }); };
      link(path.dirname(ORC), g.file('cli'));
      assert.equal(put('npm', '%dp0%\\..\\cli\\orc.mjs'), 'orc');
      assert.equal(put('before', `${g.file('npm')}\\orc.cmd`), 'orc');
      assert.match(put('another', '%dp0%\\gone\\orc.mjs'), /^node /);
    } else {
      fs.symlinkSync(ORC, g.file('orc'));
      assert.equal(me({ PATH: g.at }), 'orc');
    }
    assert.equal(quoted('/a b/it\'s', false), '\'/a b/it\'\\\'\'s\'');
    // Windows has a sh only where Git's own programs are on the path.
    const sh = !WINDOWS || spawnSync('sh', ['-c', 'exit 0']).status === 0;
    if (sh) assert.equal(spawnSync('sh', ['-c', `printf %s ${quoted('/a b/it\'s', false)}`], { encoding: 'utf8' }).stdout, '/a b/it\'s');
    assert.deepEqual(['game', 'C:\\a b\\it\'s', 'a/b'].map((f) => quoted(f, true)), ['game', '"C:/a b/it\'s"', '"a/b"']);
    // A $ in a name stays one, in both shells that would read it as the beginning of a variable.
    const odd = ['C:\\a\\$HOME `b', 'C:\\a\\$HOME it\'s', '$HOME/it\'s', '..\\$HOME\'s', '.$HOME\'s', '5$HOME\'s', '\\\\srv\\$HOME\'s', 'a b\\\'$HOME\''], meant = ['C:/a/$HOME `b', 'C:/a/$HOME it\'s', './$HOME/it\'s', '../$HOME\'s', './.$HOME\'s', './5$HOME\'s', '//srv/$HOME\'s', './a b/\'$HOME\''];
    fs.writeFileSync(g.file('said.mjs'), 'console.log(JSON.stringify(process.argv.slice(2)))');
    fs.writeFileSync(g.file('line.ps1'), `node said.mjs ${odd.map((f) => quoted(f, true)).join(' ')}\n`);
    for (const [shell, ...how] of [...(sh ? [['sh', 'line.ps1']] : []), ...(WINDOWS ? [['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'line.ps1']] : [])]) { const r = spawnSync(shell, how, { cwd: g.at, encoding: 'utf8' }); assert.deepEqual(JSON.parse(r.stdout || 'null'), meant, `${shell}: ${r.stderr}`); }
  } finally { g.end(); }
});

test('it serves this game to this computer and nothing else, opens nothing by itself, and ends cleanly', async () => {
  const g = game(({ write }) => write('elsewhere/secret.txt', 'secret'));
  try {
    link(g.file('elsewhere'), g.file('assets/linked'));
    link(g.file('elsewhere/secret.txt'), g.file('assets/secret.txt'));
    link(WINDOWS ? process.env.SystemRoot : '/etc', g.file('assets/etc'));
    const o = await start(g), second = await start(g, g.at);
    assert.match(o.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    assert.notEqual(o.url, second.url, 'two at once have an address each');
    assert.equal(o.first.name, 'Test square');
    assert.ok(o.first.keys.includes('right: ArrowRight or KeyD'));
    assert.match(o.first.browser, /^not opened/);
    assert.ok(!fs.existsSync(g.file('opened')), 'no window without a terminal');
    assert.match((await ask(o.url)).text, /orc-reload\.js/);
    assert.equal((await ask(`${o.url}game.wasm`)).type, 'application/wasm');
    for (const f of fs.readdirSync(path.join(import.meta.dirname, '../web'))) assert.notEqual((await ask(o.url + f)).type, 'application/octet-stream', `${f} has a type of its own`);
    assert.equal((await ask(`${o.url}assets/colours.txt`)).text, 'red\n');
    for (const p of ['workspace.blood', '..%2f..%2fetc%2fpasswd', 'assets/..%2fworkspace.blood', 'assets/../../workspace.blood', 'game/game.blood', '%E0%A4%A', 'assets/linked/secret.txt', 'assets/secret.txt', 'assets/etc/passwd', 'assets/etc/win.ini', '..%5c..%5cworkspace.blood', 'assets/..%5cworkspace.blood', 'assets/colours.txt::$DATA', 'assets/colours.txt.']) assert.ok((await ask(o.url + p)).code >= 400, p);
    assert.equal((await ask(o.url, { headers: { host: 'example.com' } })).code, 403, 'a foreign name that leads here');
    assert.equal((await ask(o.url, { method: 'POST' })).code, 405);
    const page = (site, mode, dest) => ({ headers: { 'sec-fetch-site': site, 'sec-fetch-mode': mode, 'sec-fetch-dest': dest } });
    for (const p of ['', 'assets/colours.txt', 'orc-events']) {
      assert.equal((await ask(o.url + p, { headers: { origin: 'https://example.com' } })).code, 403, `another page reads /${p}`);
      for (const r of [page('cross-site', 'no-cors', 'image'), page('same-site', 'cors', 'empty'), page('cross-site', 'navigate', 'iframe')]) assert.equal((await ask(o.url + p, r)).code, 403);
    }
    assert.equal((await ask(o.url, page('cross-site', 'navigate', 'document'))).code, 200, 'a link in a chat leads to the game');
    assert.deepEqual([(await ask(`${o.url}orc-events`, { method: 'HEAD' })).code, (await ask(o.url, { method: 'HEAD' })).text], [405, '']);
    assert.equal((await g.orc('play', 'win')).code, 0, 'the other commands go on beside it');
    assert.deepEqual(await o.end(), [0, null]);
    assert.deepEqual(await second.end('SIGTERM'), [0, null]);
    await assert.rejects(ask(o.url));
    assert.deepEqual(fs.readdirSync(g.file('.orc/line')), []);
  } finally { g.end(); }
});

test('assets/ that is a link itself: nothing behind it is served, and the game is told why', async () => {
  const g = game(({ write }) => write('elsewhere/colours.txt', 'secret'));
  fs.rmSync(g.file('assets'), { recursive: true });
  link(g.file('elsewhere'), g.file('assets'));
  const o = await start(g);
  try {
    assert.equal((await ask(`${o.url}assets/colours.txt`)).code, 404);
    const { json } = await g.orc('play', 'win', '--json');
    assert.match(json.problems[0].what, /behind a link/);
    assert.ok((await g.orc('publish', '--json')).code !== 0);
    assert.ok(!fs.existsSync(g.file('publish')));
  } finally { await o.end(); g.end(); }
});

test('at a terminal it hands the address to the system\'s browser, once', { skip: process.platform !== 'linux' || !fs.existsSync('/usr/bin/script') }, async () => {
  const g = game();
  try {
    fs.mkdirSync(g.file('fake'));
    fs.writeFileSync(g.file('fake/xdg-open'), `#!/bin/sh\necho "$1" >> '${g.file('opened')}'\n`, { mode: 0o755 });
    const c = spawn('/usr/bin/script', ['-qec', `exec '${process.execPath}' '${ORC}' open`, '/dev/null'], { cwd: g.at, stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, SHELL: '/bin/sh', PATH: g.file('fake'), DISPLAY: ':none', ORC_NO_BROWSER: '', CI: '', SSH_CONNECTION: '', SSH_TTY: '' } });
    running.add(c);
    let out = '';
    c.stdout.on('data', (d) => { out += d; });
    assert.ok(await until(() => fs.existsSync(g.file('opened'))), out);
    assert.match(fs.readFileSync(g.file('opened'), 'utf8'), /^http:\/\/127\.0\.0\.1:\d+\/\n$/);
    assert.match(out, /Your browser opens it\./);
    c.stdin.write('\x03');      // Ctrl+C, as a terminal sends it
    await new Promise((done) => { c.on('close', done); });
    running.delete(c);
    assert.match(out, /stopped/);
  } finally { g.end(); }
});

test('a change is built and the page begins anew; one that doesn\'t build is told, and the game stays', async () => {
  const g = game(), browser = await launch(), o = await start(g);
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 180 } }), change = (from, to, f = 'game/game.blood') => fs.writeFileSync(g.file(f), g.read(f).toString().replace(from, to));
    await page.goto(o.url);
    assert.ok(await until(async () => await page.title() === 'Test square'));
    change('"Test square"', '"Another name"');
    assert.ok(await until(async () => await page.title().catch(() => '') === 'Another name'), o.said());
    change('namespace game', 'namespace game\npub fn bad() -> u32 { missing }');
    assert.ok(await until(async () => (await page.locator('pre').allInnerTexts())[0]?.includes('missing')), o.said());
    assert.match((await page.locator('pre').innerText()), /game\/game\.blood:2/);
    assert.equal(await page.title(), 'Another name');
    // It builds, and can't begin: that doesn't take the running game's place either.
    change('\npub fn bad() -> u32 { missing }', '');
    change('pub fn c_abi() -> u32 { 1 }', 'pub fn c_abi() -> u32 { 9 }', 'game/web.blood');
    assert.ok(await until(async () => (await page.locator('pre').allInnerTexts())[0]?.includes('version 9')), o.said());
    assert.equal(await page.title(), 'Another name');
    change('pub fn c_abi() -> u32 { 9 }', 'pub fn c_abi() -> u32 { 1 }', 'game/web.blood');
    assert.ok(await until(async () => await page.locator('pre').count().catch(() => 1) === 0), o.said());
    const built = o.said().match(/building/g).length;
    fs.writeFileSync(g.file('assets/colours.txt'), 'blue and green\n');
    const began = o.said().length;
    assert.ok(await until(() => o.said().slice(began - 1).includes('begins anew')), o.said());
    assert.equal(o.said().match(/building/g).length, built, 'a picture or a sound needs no building');
  } finally { await browser.close(); await o.end(); g.end(); }
});

const TOOK = '@export("orc_took")\npub fn c_took(h: u64, between: f32, work: f32) {\n    let g = std.hot.box_take<Game>(h)\n    if between > 0.0 && between <= 1000.0 && work >= 0.0 { g.told += 1 }\n    std.hot.box_put(h, move g)\n}\n@export("orc_words")';
test('the page tells the game how long its pictures take, unless the address names a level', async () => {
  const g = game(({ swap }) => { swap('game/web.blood', '@export("orc_words")', TOOK); swap('game/web.blood', 'place ${g.x}', 'told ${g.told}'); swap('game/game.blood', '    pub got: u32 = 0\n', '    pub got: u32 = 0\n    pub told: u32 = 0\n'); }), browser = await launch(), o = await start(g);
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 180 } }), told = async () => Number(/told (\d+)/.exec(await page.locator('#words').innerText().catch(() => ''))?.[1] ?? -1);
    await page.goto(o.url);
    assert.ok(await until(async () => await told() > 3), await page.locator('body').innerText());
    assert.ok(await until(() => page.evaluate(() => window.orcTook.between > 0 && window.orcTook.work > 0)));
    // The page stands still for longer than a pause: neither that time nor what the card was asked before it is told.
    await page.evaluate(() => { window.longest = 0; let took = window.orcTook; Object.defineProperty(window, 'orcTook', { get: () => took, set: (t) => { took = t; window.longest = Math.max(window.longest, t.between, t.work); } }); for (const from = performance.now(); performance.now() - from < 2000;); });
    const before = await told();
    assert.ok(await until(async () => await told() > before + 5), 'it goes on being told');
    assert.ok(await page.evaluate(() => window.longest) < 1500, String(await page.evaluate(() => window.longest)));
    await page.goto(`${o.url}?level=low`);
    assert.ok(await until(() => page.evaluate(() => window.orcTook?.between > 0)), 'it is measured all the same');
    assert.equal(await told(), 0);
  } finally { await browser.close(); await o.end(); g.end(); }
});

test('on a phone a game whose page refuses the controls says that it needs a keyboard, and a tap goes on', async () => {
  const g = game(({ write }) => write('assets/page/page.js', 'export default async () => ({ look: { x: 1, y: 1 }, live() {}, held: () => [], show() {}, touch: false });')), browser = await launch(), o = await start(g);
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage(), begun = () => page.evaluate(() => (window.orcTook?.between ?? 0) > 0);
    await page.goto(o.url);
    assert.ok(await until(() => page.locator('#stop').isVisible(), 5000));
    assert.match(await page.locator('#stop').innerText(), /needs a keyboard/);
    assert.equal(await begun(), false, 'nothing runs meanwhile');
    await page.touchscreen.tap(100, 100);
    assert.ok(await until(begun, 10000));
    assert.equal(await page.locator('#stop').isVisible(), false);

    // The card is lost while the notice is there: that is what stays to be read, also after a tap.
    const lost = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
    await lost.addInitScript(() => { const own = GPUAdapter.prototype.requestDevice; GPUAdapter.prototype.requestDevice = async function device(...a) { const d = await own.apply(this, a); Object.defineProperty(d, 'lost', { value: new Promise((done) => { window.lose = () => done({ reason: 'unknown', message: 'gone' }); }) }); return d; }; });
    await lost.goto(o.url);
    assert.ok(await until(async () => /keyboard/.test(await lost.locator('#stop').innerText()), 5000));
    await lost.evaluate(() => window.lose());
    assert.ok(await until(async () => /stopped responding/.test(await lost.locator('#stop').innerText()), 5000));
    await lost.touchscreen.tap(100, 100);
    await new Promise((done) => { setTimeout(done, 500); });
    assert.match(await lost.locator('#stop').innerText(), /stopped responding/);
    assert.equal(await lost.locator('#loading').count(), 0);
  } finally { await browser.close(); await o.end(); g.end(); }
});

test('with even the game hears the arrow and a finger in halves of the height, in a window of any shape', async () => {
  const g = game(({ swap }) => { swap('game/game.blood', '"mouse": "none"', '"mouse": "point", "even": true'); swap('game/game.blood', '["KeyR"]', '["Mouse0", "KeyR"]'); swap('game/game.blood', '    pub got: u32 = 0\n', '    pub got: u32 = 0\n    pub px: f32 = 0.0\n    pub py: f32 = 0.0\n'); swap('game/web.blood', '_point_x: f32, _point_y: f32', 'point_x: f32, point_y: f32'); swap('game/web.blood', 'g.step(held)', 'g.step(held)\n    g.px = point_x\n    g.py = point_y'); swap('game/web.blood', 'place ${g.x}', 'point ${g.px} ${g.py}'); }), browser = await launch(), o = await start(g);
  try {
    const page = await browser.newPage(), told = async () => (/point (\S+) (\S+)/.exec(await page.locator('#words').innerText().catch(() => '')) ?? []).slice(1).map(Number);
    await page.goto(o.url);
    for (const [width, height] of [[640, 360], [300, 300], [240, 480]]) {
      await page.setViewportSize({ width, height });
      assert.ok(await until(async () => { await page.mouse.move(width / 4, height / 4); await page.mouse.move(width * 0.75, height / 4); const [x, y] = await told(); return Math.abs(x - width / height / 2) < 0.001 && Math.abs(y - 0.5) < 0.001; }), `${width} x ${height}: ${await told()}`);
    }
    // and a finger on a phone held sideways, with controls of the page's own
    const phone = await (await browser.newContext({ viewport: { width: 667, height: 331 }, hasTouch: true, isMobile: true })).newPage(), at = async () => (/point (\S+) (\S+)/.exec(await phone.locator('#words').innerText().catch(() => '')) ?? []).slice(1).map(Number);
    await phone.goto(o.url);
    // left of the middle, too: the first row of a keypad isn't the stick's
    for (const left of [500, 280]) {
      const want = [(left * 2 - 667) / 331, 1 - 100 / 331 * 2];
      assert.ok(await until(async () => { await phone.touchscreen.tap(left, 100); const [x, y] = await at(); return Math.abs(x - want[0]) < 0.01 && Math.abs(y - want[1]) < 0.01; }), `a finger: ${await at()}, and not ${want}`);
    }
  } finally { await browser.close(); await o.end(); g.end(); }
});

test('each button of the mouse is held for as long as it is down, whatever the others do', async () => {
  const g = game(({ swap }) => {
    swap('game/game.blood', '"mouse": "none"', '"mouse": "point"'); swap('game/game.blood', '"ArrowRight", ', '"Mouse0", "ArrowRight", '); swap('game/game.blood', '"ArrowLeft", ', '"Mouse2", "ArrowLeft", '); swap('game/game.blood', '["KeyR"]', '["Mouse1", "KeyR"]');
    swap('game/game.blood', '    pub got: u32 = 0\n', '    pub got: u32 = 0\n    pub held: u32 = 0\n    pub first: u32 = 0\n    pub second: u32 = 0\n');
    swap('game/web.blood', 'g.step(held)', 'g.step(held)\n    g.held = held\n    if held & 1 != 0 { g.first += 1 }\n    if held & 2 != 0 { g.second += 1 }'); swap('game/web.blood', 'place ${g.x}', 'held ${g.held} for ${g.first} ${g.second}.');
  }), browser = await launch(), o = await start(g);
  const LEFT = 1, RIGHT = 2, MIDDLE = 4, bits = { left: LEFT, right: RIGHT, middle: MIDDLE };
  /** The same game, but it looks with the mouse; `refuse`: the page never gets the mouse for itself; `begin`: what the left button does is called so. */
  const open = async ({ look = false, refuse = false, begin = false } = {}) => {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    if (refuse) await page.addInitScript(() => { Element.prototype.requestPointerLock = async () => { throw Error('not here'); }; });
    if (look) await page.route('**/game.js', async (r) => { const a = await r.fetch(), text = await a.text(); assert.equal(text.split('return a;').length, 2); await r.fulfill({ response: a, body: text.replace('return a;', `a.mouse = "look"; ${begin ? 'a.actions[0].name = "begin"; ' : ''}return a;`) }); });
    await page.goto(o.url);
    const told = async () => /held (\d+) for (\d+) (\d+)\./.exec(await wordsOf(page))?.slice(1).map(Number);
    const holds = async (want, what) => assert.ok(await until(async () => (await told())?.[0] === want, 5000), `${what}: ${want} should be held, and it is ${await told()}`);
    const still = () => new Promise((done) => { setTimeout(done, 300); });
    await holds(0, 'at the beginning');
    await page.mouse.move(300, 200);
    return { page, told, holds, still };
  };
  /** Two buttons in every order they can go down and up in, and all three. */
  const orders = async ({ page, holds }, where) => {
    const all = [];
    for (const [a, b] of [['left', 'right'], ['right', 'left']]) for (const [c, d] of [[a, b], [b, a]]) all.push([`+${a}`, `+${b}`, `-${c}`, `-${d}`]);
    all.push(['+left', '+middle', '+right', '-left', '-right', '-middle'], ['+left', '+right', '-right', '+right', '-left', '+left', '-right', '-left']);
    for (const order of all) {
      let want = 0;
      for (const one of order) {
        const button = one.slice(1);
        if (one[0] === '+') { await page.mouse.down({ button }); want |= bits[button]; } else { await page.mouse.up({ button }); want &= ~bits[button]; }
        await holds(want, `${where}, ${order.join(' ')}, after ${one}`);
        await page.mouse.move(300 + want, 200);
        await holds(want, `${where}, ${order.join(' ')}, moved after ${one}`);
      }
    }
  };
  try {
    const point = await open(), { page, told, holds, still } = point;
    await orders(point, 'pointing');
    // Down and up before the next step: held for that one step, the second button like the first.
    const quick = (...all) => page.evaluate((all) => { for (const [type, button, buttons] of all) document.querySelector('canvas').dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', pointerId: 1, isPrimary: true, button, buttons, clientX: 300, clientY: 200, bubbles: true })); }, all);
    let [, first, second] = await told();
    await quick(['pointerdown', 0, 1], ['pointerup', 0, 0]);
    await still();
    assert.deepEqual(await told(), [0, first + 1, second], 'a short click');
    await quick(['pointerdown', 0, 1], ['pointermove', 2, 3], ['pointermove', 0, 2], ['pointerup', 2, 0]);
    await still();
    assert.deepEqual(await told(), [0, first + 2, second + 1], 'two short ones, one in the other');
    // Nobody told that they went up: the next time the mouse moves they aren't down any more.
    await quick(['pointerdown', 0, 1], ['pointermove', 2, 3]);
    await holds(LEFT | RIGHT, 'both');
    await quick(['pointermove', -1, 2]);
    await holds(RIGHT, 'the left one went up unseen');
    await quick(['pointermove', -1, 0]);
    await holds(0, 'the right one, too');
    // A finger beside the mouse stays down when the mouse moves.
    await page.evaluate(() => document.querySelector('canvas').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', pointerId: 71, isPrimary: true, buttons: 1, bubbles: true })));
    await holds(LEFT, 'a finger');
    await page.mouse.move(310, 210);
    await still();
    await holds(LEFT, 'a finger, and the mouse moves');
    await page.evaluate(() => document.querySelector('canvas').dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', pointerId: 71, isPrimary: true, bubbles: true })));
    await holds(0, 'the finger goes up');
    for (const [what, away] of [['another window', () => dispatchEvent(new Event('blur'))], ['another tab', () => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }]]) {
      await page.mouse.down({ button: 'left' }); await page.mouse.down({ button: 'right' }); await page.keyboard.down('KeyR');
      await holds(LEFT | RIGHT | MIDDLE, `before ${what}`);
      await page.evaluate(away);
      await holds(0, what);
      await page.mouse.move(320, 220);
      await still();
      await holds(0, `${what}, and the mouse moves`);
      await page.mouse.up({ button: 'left' }); await page.mouse.up({ button: 'right' }); await page.keyboard.up('KeyR');
      await page.mouse.down({ button: 'right' });
      await holds(RIGHT, `back from ${what}`);
      await page.mouse.up({ button: 'right' });
      await holds(0, `back from ${what}, and up`);
    }
    // It went up while the page was away, and the very next thing is a click, without a move before it.
    for (const [what, ...back] of [['the other one first', ['pointerdown', 2, 2], ['pointermove', 0, 3]], ['the other one still down', ['pointermove', 0, 3]]]) {
      await quick(['pointerdown', 0, 1], ['pointermove', 2, 3]);
      await holds(LEFT | RIGHT, `before going away, ${what}`);
      await page.evaluate(() => dispatchEvent(new Event('blur')));
      await holds(0, `away, ${what}`);
      await quick(...back);
      await holds(back.length > 1 ? LEFT | RIGHT : LEFT, `back, ${what}`);
      await quick(['pointerup', 0, 0]);
      await holds(0, `back and up, ${what}`);
    }
    await quick(['pointerdown', 0, 1]);
    await holds(LEFT, 'the left one');
    await quick(['pointerdown', 2, 2]);
    await holds(RIGHT, 'the left one went up unseen, and the right one comes down');
    await quick(['pointerup', 2, 0]);
    await holds(0, 'and up');
    await page.close();

    const free = await open({ look: true, refuse: true });
    await free.page.mouse.down(); await free.still();
    assert.deepEqual(await free.told(), [0, 0, 0], 'the first click asks for the mouse');
    await free.page.mouse.up();
    await orders(free, 'looking without having the mouse');
    await free.page.close();

    const taken = await open({ look: true }), has = () => taken.page.evaluate(() => document.pointerLockElement !== null);
    await taken.page.mouse.down();
    assert.ok(await until(has, 5000), 'the page has the mouse');
    await taken.page.mouse.move(310, 210); await taken.still();
    assert.deepEqual(await taken.told(), [0, 0, 0], 'the click that takes the mouse is no more than that');
    await taken.page.mouse.down({ button: 'right' });
    await taken.holds(RIGHT, 'the right one while the first click is still down');
    await taken.page.mouse.up(); await taken.page.mouse.up({ button: 'right' });
    await taken.holds(0, 'both up');
    await orders(taken, 'looking');
    await taken.page.mouse.down(); await taken.page.mouse.down({ button: 'right' });
    await taken.holds(LEFT | RIGHT, 'both, before Escape');
    await taken.page.evaluate(() => document.exitPointerLock());
    await taken.holds(0, 'without the mouse nothing is held');
    await taken.page.mouse.move(330, 230); await taken.still();
    await taken.holds(0, 'nor when it moves');
    await taken.page.close();

    // A game that says "click to begin" begins with the first click, which takes the mouse as well. After Escape a click only takes it back.
    const begins = await open({ look: true, begin: true }), mine = () => begins.page.evaluate(() => document.pointerLockElement !== null), { mouse } = begins.page;
    await mouse.down({ button: 'right' }); await begins.still();
    assert.deepEqual(await begins.told(), [0, 0, 0], 'the button that begins nothing only takes the mouse');
    await mouse.up({ button: 'right' });
    await begins.page.reload(); await begins.holds(0, 'loaded anew'); await mouse.move(320, 200);
    await mouse.down();
    await begins.holds(LEFT, 'the first click begins');
    assert.ok(await until(mine, 5000), 'and takes the mouse');
    await mouse.up(); await begins.holds(0, 'and up');
    await begins.page.evaluate(() => document.exitPointerLock());
    assert.ok(await until(async () => !await mine(), 5000), 'the mouse is given back');
    const [, so] = await begins.told();
    await mouse.down();
    assert.ok(await until(mine, 5000), 'taken again');
    await begins.still(); await mouse.up(); await begins.still();
    assert.deepEqual(await begins.told(), [0, so, 0], 'the click that takes the mouse back is no more than that');
    await mouse.down(); await begins.holds(LEFT, 'the next one counts'); await mouse.up();
    await begins.page.close();
    const without = await open({ look: true, begin: true, refuse: true });
    await without.page.mouse.down(); await without.holds(LEFT, 'it begins where the mouse can\'t be had, too'); await without.page.mouse.up(); await without.holds(0, 'and up');
  } finally { await browser.close(); await o.end(); g.end(); }
});

test('letters of the game\'s own are there with its first words, and without them it begins in ours', async () => {
  const g = game(({ write, swap }) => { swap('game/game.blood', '"keys": []}]}', '"keys": []}], "font": "own.ttf"}'); write('assets/own.ttf', narrow()); }), browser = await launch(), o = await start(g);
  // How wide the second line is in the very first picture that has words.
  const watch = () => addEventListener('DOMContentLoaded', () => new MutationObserver((_, me) => { const t = document.querySelectorAll('#words > .text')[1]; if (t) { window.wide = t.offsetWidth; me.disconnect(); } }).observe(document.querySelector('#words'), { childList: true }));
  const first = async (then) => { const page = await browser.newPage({ viewport: { width: 640, height: 360 } }), said = []; page.on('console', (m) => said.push(m.text())); await page.addInitScript(watch); await then?.(page); await page.goto(o.url); return { page, said, wide: async () => { assert.ok(await until(() => page.evaluate(() => window.wide).catch(() => null)));      // it may be loading anew, since a file has changed
    return page.evaluate(() => window.wide); } }; };
  try {
    let go;
    const own = await first((page) => page.route('**/assets/own.ttf', async (r) => { await new Promise((done) => { go = done; }); await r.continue(); }));
    assert.ok(await until(() => go));
    await new Promise((done) => { setTimeout(done, 700); });
    assert.equal(await own.page.evaluate(() => window.wide ?? null), null, 'no words before the letters are there');
    go();
    const narrower = await own.wide();
    fs.writeFileSync(g.file('assets/own.ttf'), 'no font');
    const broken = await first(), ours = await broken.wide();
    assert.ok(narrower < ours * 0.6, `${narrower} and ${ours}`);
    assert.ok(broken.said.some((s) => s.includes("assets/own.ttf can't be read as a font")), broken.said.join('\n'));
    const gone = await first((page) => page.route('**/assets/own.ttf', (r) => r.fulfill({ status: 404 })));
    assert.equal(await gone.wide(), ours);
    assert.ok(gone.said.some((s) => s.includes("assets/own.ttf didn't come")), gone.said.join('\n'));
  } finally { await browser.close(); await o.end(); g.end(); }
});

test('a page of the game\'s own shows the words, holds actions and pauses', async () => {
  const mine = 'export default async ({ phone }) => (window.mine = { look: { x: 1, y: 1 }, holds: [], phone, live(has) { this.has = Object.keys(has); has.sound.loud(0.5); }, held() { return this.holds; }, show(now) { this.now = now; } });\n';
  const g = game(({ write }) => { write('assets/page/page.js', mine); write('assets/light/colours.txt', 'light'); }), browser = await launch(), o = await start(g);
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await page.goto(o.url);
    assert.ok(await until(() => page.evaluate(() => window.mine?.now?.texts.length > 0)), 'it is told the words');
    assert.equal(await page.evaluate(() => document.querySelector('#words').childElementCount), 0, 'the usual page writes none');
    assert.deepEqual(await page.evaluate(() => [window.mine.phone, window.mine.has]), [false, ['sound', 'two', 'many', 'friends', 'values', 'keys', 'settings', 'comfort', 'resume', 'locked']]);
    await page.evaluate(() => { window.mine.holds = ['right']; });
    assert.ok(await until(() => page.evaluate(() => Number(window.mine.now.numbers.x) > 0)), 'an action that it holds');
    const steps = () => page.evaluate(() => Number(window.mine.now.numbers.steps)), rest = (ms) => new Promise((done) => { setTimeout(done, ms); });
    await page.evaluate(() => { window.mine.paused = true; });
    await rest(300);
    const then = await steps();
    await rest(500);
    assert.equal(await steps(), then, 'nothing goes on while it says so');
    await page.evaluate(() => { window.mine.paused = false; });
    assert.ok(await until(async () => await steps() > then));
    // the lighter copy of a file is for phones alone
    for (const [touch, want] of [['0', 'assets/colours.txt'], ['1', 'assets/light/colours.txt']]) {
      const other = await browser.newPage({ viewport: { width: 640, height: 360 } }), asked = [];
      other.on('request', (r) => { if (r.url().endsWith('colours.txt')) asked.push(new URL(r.url()).pathname.slice(1)); });
      await other.goto(`${o.url}${o.url.includes('?') ? '&' : '?'}touch=${touch}`);
      assert.ok(await until(() => other.evaluate(() => window.mine?.now)));
      assert.deepEqual([asked, await other.evaluate(() => window.mine.phone)], [[want], touch === '1']);
      await other.close();
    }
    // A page that got lost is asked for again. One with a fault in it says so at once and isn't taken for a poor line.
    const poor = await browser.newPage({ viewport: { width: 640, height: 360 } });
    let asked = 0, loads = 0;
    poor.on('framenavigated', () => { loads++; });
    await poor.route('**/assets/page/page.js*', (r) => (asked++ ? r.continue() : r.abort()));
    await poor.goto(o.url);
    assert.ok(await until(() => poor.evaluate(() => window.mine?.now).catch(() => null)));
    assert.deepEqual([asked, loads], [2, 1]);
    await poor.unroute('**/assets/page/page.js*');
    asked = 0;
    await poor.route('**/assets/page/page.js*', (r) => { asked++; return r.fulfill({ contentType: 'text/javascript', body: 'throw new Error("my own fault");' }); });
    await poor.reload();
    assert.ok(await until(() => poor.locator('#stop h1').isVisible().catch(() => false)));
    assert.match(await poor.locator('#stop').innerText(), /can’t start here[\s\S]*my own fault/);
    assert.deepEqual([asked, loads], [1, 2]);
    await poor.unroute('**/assets/page/page.js*');
    await poor.route('**/assets/page/page.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: `// import { old } from './old.js';\nimport { words } from './wrods.js';\n${mine}` }));
    await poor.reload();
    assert.ok(await until(() => poor.locator('#stop h1').isVisible().catch(() => false)));
    assert.match(await poor.locator('#stop').innerText(), /assets\/page\/page\.js imports assets\/page\/wrods\.js, and that isn't there/);
    assert.equal(loads, 3);
    await poor.close();
  } finally { await browser.close(); await o.end(); g.end(); }
});

test('the loading page fills the game\'s logo with colour, never back, until the first picture is there', async () => {
  const svg = (colour) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100" width="400" height="100"><rect width="400" height="100" fill="${colour}"/></svg>`;
  const write = (at, text) => fs.writeFileSync(g.file(at), text), g = game(({ write }) => { write('assets/page/logo.svg', svg('#e01010')); write('assets/page/logo.png', 'a second one is left alone'); }), browser = await launch(), o = await start(g);
  // every value that it shows, and whether the page was still there with the whole of it
  const watch = () => addEventListener('DOMContentLoaded', () => { window.parts = []; window.states = []; new MutationObserver(() => { const m = document.querySelector('#loading .mark'); if (!m) return; const v = Number(m.getAttribute('aria-valuenow')); if (window.parts.at(-1) !== v) window.parts.push(v); window.states.push(m.parentNode.className); }).observe(document.body, { childList: true, subtree: true, attributes: true }); });
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    let go;
    await page.addInitScript(watch);
    await page.addInitScript(slowCard);
    await page.route('**/assets/colours.txt', async (r) => { await new Promise((done) => { go = done; }); await r.continue(); });
    await page.goto(o.url);
    assert.ok(await until(() => page.locator('#loading .drawn .grey img').isVisible().catch(() => false)), 'the logo stands there');
    assert.equal(await page.locator('#loading img').count(), 3);
    assert.equal(await page.locator('#loading .mark').getAttribute('aria-label'), 'Test square');
    // Half of it, looked at: colour below, none above, and what is coloured stands where the grey one does.
    assert.ok(await until(() => go));
    const red = async (part) => {
      await page.evaluate((p) => { document.querySelector('#loading .mark').style.setProperty('--part', p); }, part);
      await page.addStyleTag({ content: '#loading * { transition: none !important; }' });
      const box = await page.locator('#loading .grey').boundingBox(), shot = (await page.screenshot({ type: 'png' })).toString('base64');
      return page.evaluate(async ([at, b]) => { const i = new Image(); i.src = `data:image/png;base64,${at}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return [0.1, 0.9].map((y) => { const [r, green] = c.getImageData(b.x + b.width / 2, b.y + b.height * y, 1, 1).data; return r - green > 100; }); }, [shot, box]);
    };
    await page.evaluate(() => { for (let i = 1; i < 99999; i++) clearInterval(i); });      // it says no more by itself
    assert.deepEqual([await red(0), await red(0.5), await red(1)], [[false, false], [false, true], [true, true]]);
    go();
    await page.close();

    const whole = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await whole.addInitScript(watch);
    await whole.addInitScript(slowCard);
    await whole.goto(o.url);
    assert.ok(await until(async () => await whole.evaluate(() => window.parts?.length).catch(() => 0) && await whole.locator('#loading').count() === 0));
    const parts = await whole.evaluate(() => window.parts), states = await whole.evaluate(() => window.states);
    assert.deepEqual(parts, [...parts].sort((a, b) => a - b), 'never back');
    assert.equal(parts.at(-1), 100);
    assert.ok(parts.at(-2) < 100, `the first picture is a part of it: ${parts}`);
    assert.ok(states.indexOf('glides') >= 0 && states.indexOf('glides') < states.indexOf('full'), 'it moves on by itself while the first picture is made');
    assert.ok(states.indexOf('full') >= 0 && states.indexOf('full') < states.indexOf('full gone'), 'whole first, and then it goes');
    await whole.close();

    // The logo comes last, when the name of the game is known already: nothing of the name stays behind it.
    const last = await browser.newPage({ viewport: { width: 640, height: 360 } });
    let come;
    await last.route('**/assets/page/logo.svg', async (r) => { await new Promise((done) => { come = done; }); await r.continue(); });
    await last.route('**/assets/colours.txt', () => {});
    await last.goto(o.url, { waitUntil: 'commit' });
    assert.ok(await until(async () => come && await last.locator('#loading .rise [data-name]').count() === 1));
    come();
    assert.ok(await until(() => last.locator('#loading .drawn .rise img').count()));
    assert.equal(await last.locator('#loading [data-name]').count(), 0);
    await last.close();

    // The game itself is nearly all that comes, and then its programs are still to be made: until the card is asked, half is the most. The game's
    // own page hears the same, and 1 only once the loading page goes.
    write('assets/page/page.js', "export default async () => ({ look: { x: 1, y: 1 }, live() {}, held: () => [], show() {}, comes(part) { window.told.push([part, document.querySelector('#loading')?.className ?? 'none']); } });\n");
    const long = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await long.addInitScript(watch);
    await long.addInitScript(slowCard);
    await long.addInitScript(() => { window.told = []; const compile = WebAssembly.compile; WebAssembly.compile = async (b) => { await new Promise((done) => { setTimeout(done, 400); }); window.before = window.parts.at(-1); return compile(b); }; });
    await long.goto(o.url);
    assert.ok(await until(() => long.evaluate(() => window.told.at(-1)?.[0] === 1).catch(() => false)));
    assert.ok(await long.evaluate(() => window.before) <= 50, `before the card is asked: ${await long.evaluate(() => window.before)}`);
    const told = await long.evaluate(() => window.told);
    assert.deepEqual(told.map(([p]) => p), told.map(([p]) => p).sort((a, b) => a - b));
    assert.ok(told.some(([, how]) => how === 'full') && told.every(([p, how]) => p < 1 || how === 'full gone' || how === 'full'), JSON.stringify(told));
    assert.equal(told.filter(([p]) => p === 1).length, 1, 'said once, when the game begins');
    await long.close();
    fs.rmSync(g.file('assets/page/page.js'));

    // A logo that is no picture stops nothing: the name stands there instead.
    fs.writeFileSync(g.file('assets/page/logo.svg'), 'no picture');
    const broken = await browser.newPage({ viewport: { width: 640, height: 360 } }), said = [];
    broken.on('console', (m) => said.push(m.text()));
    await broken.route('**/assets/colours.txt', () => {});
    await broken.goto(o.url);
    assert.ok(await until(async () => (await broken.locator('#loading').innerText().catch(() => '')).trim() === 'Test square'));
    assert.ok(said.some((s) => s.includes("assets/page/logo.svg can't be shown as a picture")), said.join('\n'));
    await broken.close();
  } finally { await browser.close(); await o.end(); g.end(); }
});

const JOBS = `@export("orc_job")
pub fn c_job(h: u64, mut out: [u8]) -> u32 {
    let g = std.hot.box_take<Game>(h)
    let n = 0u32
    if g.jobs == 0 && g.got > 0 { n = copy_out(mut out, "work"); if out.len() >= 4 { g.jobs = 1 } }
    std.hot.box_put(h, move g)
    n
}
@export("orc_run_job")
pub fn c_run_job(job: [u8], mut out: [u8]) -> u32 { copy_out(mut out, job) }
@export("orc_job_done")
pub fn c_job_done(h: u64, _result: [u8]) {
    let g = std.hot.box_take<Game>(h)
    g.jobs = 2
    std.hot.box_put(h, move g)
}
@export("orc_words")`;
test('the game begins when its files are there and what is made of them, and what was pressed before is dropped', async () => {
  const g = game(({ swap }) => { swap('game/web.blood', '@export("orc_words")', JOBS); swap('game/web.blood', 'place ${g.x}', 'place ${g.x} files ${g.got} jobs ${g.jobs} steps ${g.steps}'); swap('game/game.blood', '    pub got: u32 = 0\n', '    pub got: u32 = 0\n    pub jobs: u32 = 0\n'); }), browser = await launch(), o = await start(g);
  // The very first words that are shown, which come with the very first picture.
  const watch = () => addEventListener('DOMContentLoaded', () => new MutationObserver((_, me) => { const t = document.querySelector('#words').innerText; if (t) { window.first = t; me.disconnect(); } }).observe(document.querySelector('#words'), { childList: true }));
  const first = (page) => until(() => page.evaluate(() => window.first)).then(() => page.evaluate(() => window.first));
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await page.addInitScript(watch);
    let go;
    await page.route('**/assets/**', async (r) => { await new Promise((done) => { go = done; }); await r.continue(); });
    await page.goto(o.url);
    assert.ok(await until(() => page.locator('#loading').isVisible(), 5000));
    assert.equal((await page.locator('#loading').innerText()).trim(), 'Test square');
    await page.keyboard.down('ArrowRight');
    await new Promise((done) => { setTimeout(done, 700); });
    assert.equal(await page.evaluate(() => window.first ?? window.orcTook ?? null), null, 'no picture yet');
    go();
    assert.match(await first(page), /place 0(\.0)? files 1 jobs 2 steps 0/);
    assert.ok(await until(async () => await page.locator('#loading').count() === 0));
    await new Promise((done) => { setTimeout(done, 300); });
    assert.match(await page.locator('#words').innerText(), /place 0(\.0)? /, 'the key was pressed for a game that was not there yet');

    // The first picture takes the card a second, for all its shaders: the curtain stays, a tap is dropped, nobody is told.
    const late = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await late.addInitScript(watch);
    await late.addInitScript(slowCard);
    await late.addInitScript(() => { let took; window.longest = 0; Object.defineProperty(window, 'orcTook', { get: () => took, set: (t) => { took = t; window.longest = Math.max(window.longest, t.between, t.work); } }); });
    await late.goto(o.url);
    assert.match(await first(late), /steps 0/);
    assert.equal(await late.locator('#loading').count(), 1, 'the first picture is not done yet');
    await late.keyboard.press('ArrowRight');
    assert.ok(await until(() => late.evaluate(() => window.orcTook?.between > 0)));
    assert.match(await late.locator('#words').innerText(), /place 0(\.0)? /);
    assert.ok(await late.evaluate(() => window.longest) < 900, 'the long first picture is told to nobody');
    await late.close();

    // Whoever presses as soon as the curtain is gone presses in time, however slow the card is: here in the very moment in which it goes.
    const soon = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await soon.addInitScript(slowCard);
    await soon.addInitScript(() => addEventListener('DOMContentLoaded', () => { let there = !!document.querySelector('#loading'); new MutationObserver((_, me) => { const now = !!document.querySelector('#loading'); if (there && !now) { me.disconnect(); window.pressed = true; dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' })); } there ||= now; }).observe(document.body, { childList: true }); }));
    await soon.goto(o.url);
    assert.ok(await until(() => soon.evaluate(() => window.pressed)), 'the curtain goes');
    assert.ok(await until(async () => Number(/place (\S+)/.exec(await wordsOf(soon))?.[1]) > 0, 5000), `the first press counts: ${await wordsOf(soon)}`);
    await soon.close();

    // A slow line whose host doesn't say how long a file is, as those that pack on the way: 45 seconds in all. As long as something comes, the game waits for it.
    let line = null;
    // Beside it an empty file, and one that isn't there: neither may stop the line.
    fs.writeFileSync(g.file('assets/colours.txt'), 'x'.repeat(60000));
    fs.writeFileSync(g.file('assets/empty.txt'), '');
    fs.writeFileSync(g.file('game/game.blood'), g.read('game/game.blood').toString().replace('"colours.txt"', '"colours.txt", "gone.txt", "empty.txt"'));
    assert.ok(await until(async () => (await ask(`${o.url}game.wasm`)).text.includes('gone.txt') && (await ask(o.url)).text.includes('"assets/empty.txt":0')), o.said());
    const code = Number((await ask(`${o.url}game.wasm`)).text.length > 0 && fs.statSync(g.file('.orc/game.wasm')).size);
    const slow = http.createServer((ask, answer) => { http.request(o.url + ask.url.slice(1), { headers: { host: new URL(o.url).host } }, (r) => { const { 'content-length': _, ...head } = r.headers; answer.writeHead(r.statusCode, head); if (ask.url === '/assets/colours.txt') { answer.flushHeaders(); line = answer; r.resume(); } else r.pipe(answer); }).on('error', () => answer.destroy()).end(); });
    await new Promise((done) => { slow.listen(0, '127.0.0.1', done); });
    try {
      const p = await browser.newPage({ viewport: { width: 640, height: 360 } });
      await p.addInitScript(watch);
      await p.clock.install();
      await p.goto(`http://127.0.0.1:${slow.address().port}/`);
      assert.ok(await until(async () => line && await p.locator('#loading').isVisible()));
      const widths = [];
      for (const piece of ['x', 'y', 'z'].map((c) => c.repeat(20000))) {
        await new Promise((done) => { line.write(piece, done); });
        await new Promise((done) => { setTimeout(done, 150); });
        await p.clock.runFor(15000);
        assert.equal(await p.evaluate(() => window.first ?? null), null, `still waiting after ${widths.length + 1} pieces`);
        widths.push(await p.evaluate(() => 100 * parseFloat(document.querySelector('#loading .mark').style.getPropertyValue('--part'))));
      }
      line.end();
      for (const [i, w] of widths.entries()) assert.ok(w > (widths[i - 1] ?? 0) && w <= 20.1 + 80 * (code + Math.min((i + 1) * 20000, 59400)) / (code + 60000), `the colour goes on with each piece, and no further than the bytes: ${widths}`);
      await new Promise((done) => { setTimeout(done, 150); });
      await p.clock.runFor(1000);
      assert.match(await first(p) ?? '', /files 1 jobs 2 steps 0/);
      await p.close();
    } finally { slow.close(); slow.closeAllConnections(); }

    // The name is there before the game itself.
    const early = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await early.route('**/game.wasm', () => {});
    await early.goto(o.url);
    assert.ok(await until(async () => (await early.locator('#loading').innerText().catch(() => '')).trim() === 'Test square', 5000));
    await early.close();

    // A file that fails is asked for again. When it doesn't come at all, the page loads itself anew once and then says so, with a button.
    const poor = await browser.newPage({ viewport: { width: 640, height: 360 } });
    let loads = 0, asked = 0, fails = Infinity;
    poor.on('framenavigated', () => { loads++; });
    await poor.addInitScript(watch);
    await poor.route('**/assets/**', (r) => (asked++ < fails ? r.abort() : r.continue()));
    await poor.goto(o.url);
    assert.ok(await until(() => poor.locator('#stop button').isVisible().catch(() => false), 20000));
    assert.match(await poor.locator('#stop').innerText(), /didn’t load completely[\s\S]*Try again/);
    await new Promise((done) => { setTimeout(done, 1500); });
    assert.equal(loads, 2, 'once anew, and not in circles');
    assert.equal(asked % 8, 0, 'each file four times on each of the two pages');
    fails = asked + 2;
    await poor.click('#stop button');
    assert.match(await first(poor) ?? '', /files 1/);
    assert.equal(loads, 3);
    await poor.close();
    // More ways to lose something, and each ends with a message: a line gone silent, a browser that keeps nothing, and each of the engine's own files.
    // A script of somebody else's that is blocked is none of them.
    await Promise.all([['silent', 1], ['keeps nothing', 1], ['unpack.js', 2], ['game.wasm', 2], ['worker.js', 2], ['main.js', 2], ['every script', 1], ['not ours', 1]].map(async ([how, times]) => {
      const page = await browser.newPage({ viewport: { width: 640, height: 360 } }), before = (src) => page.route(o.url, async (r) => { const answer = await r.fetch(); await r.fulfill({ response: answer, body: (await answer.text()).replace('<script type="module" src="main.js">', `<script type="module" src="${src}"></script>$&`) }); });
      let loaded = 0, pages = 0;
      page.on('framenavigated', () => { loaded++; });
      await page.addInitScript(watch);
      if (how === 'unpack.js') await before('unpack.js');
      if (how === 'not ours') await before('counts-visitors.js');
      await page.route(how === 'every script' ? '**/*.js' : how === 'not ours' ? '**/counts-*.js' : /\.(js|wasm)$/.test(how) ? `**/${how}` : '**/assets/**', (r) => r.abort());
      if (how === 'silent') await page.route(o.url, (r) => (pages++ ? null : r.continue()));
      if (how === 'keeps nothing') await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
      await page.goto(o.url);
      if (how === 'not ours') {
        assert.match(await first(page) ?? '', /files 1/);
        assert.ok(await until(async () => await page.locator('#loading').count() === 0, 20000));
        await page.evaluate(() => { const s = document.createElement('script'); s.src = 'counts-more.js'; document.body.append(s); });
      } else assert.ok(await until(() => page.locator(how === 'every script' ? '#late a' : '#stop button').isVisible().catch(() => false), 30000), how);
      await new Promise((done) => { setTimeout(done, 1000); });
      if (how === 'not ours') assert.equal(await page.locator('#stop').isVisible(), false);
      else { assert.equal(await page.evaluate(() => window.first ?? null), null, how); if (how !== 'every script') assert.match(await page.locator('#stop').innerText(), /didn’t load completely/, how); }
      assert.equal(loaded, times, how);
      await page.close();
    }));
    // One that never comes, not a byte of it, holds the game up for 20 seconds and no longer.
    for (const [how, wait] of [[() => {}, 21000]]) {
      const other = await browser.newPage({ viewport: { width: 640, height: 360 } });
      await other.addInitScript(watch);
      if (wait) await other.clock.install();
      await other.route('**/assets/**', how);
      await other.goto(o.url);
      if (wait) { assert.ok(await until(() => other.locator('#loading').isVisible(), 5000)); await other.clock.runFor(19000); assert.equal(await other.evaluate(() => window.first ?? null), null); await other.clock.runFor(2500); }
      assert.match(await first(other) ?? '', /files 0/);
      // Well under another 20 seconds: nobody waits twice for the same file.
      assert.ok(await until(async () => await other.locator('#loading').count() === 0, 8000), 'the curtain is gone, too');
      await other.close();
    }
  } finally { await browser.close(); await o.end(); g.end(); }
});

test('without WebGPU the page says in plain words what to do', async () => {
  const g = game(), browser = await launch(), o = await start(g);
  try {
    for (const [what, how] of [
      [/no WebGPU.*current Chrome or Edge/, () => Object.defineProperty(Navigator.prototype, 'gpu', { value: undefined })],
      [/no graphics card.*hardware acceleration/, () => { GPU.prototype.requestAdapter = async () => null; }],
      [/only from a safe address.*https/, () => Object.defineProperty(globalThis, 'isSecureContext', { value: false })],
    ]) {
      const page = await browser.newPage();
      await page.addInitScript(how);
      await page.goto(o.url);
      // a browser without a card is asked for five seconds, for after a crash it has one again by then
      assert.ok(await until(() => page.locator('#stop').isVisible(), 10000), String(what));
      assert.match((await page.locator('#stop').innerText()).replaceAll('\n', ' '), what);
      await page.close();
    }
  } finally { await browser.close(); await o.end(); g.end(); }
});

test('a game that doesn\'t build is not opened', async () => {
  const g = game(({ write }) => write('game/bad.blood', 'namespace game\npub fn bad() -> u32 { missing }\n'));
  try {
    const { code, json } = await g.orc('open', '--json');
    assert.equal(code, 1);
    assert.match(json.problems[0].where, /bad\.blood:2/);
    fs.writeFileSync(g.file('game/bad.blood'), 'namespace game\n');
    fs.writeFileSync(g.file('game/web.blood'), g.read('game/web.blood').toString().replace('-> u32 { 1 }', '-> u32 { 9 }'));
    const old = await g.orc('open', '--json');
    assert.equal(old.code, 1, 'a game that can\'t begin is a fault of the game and not of orc');
    assert.match(old.json.problems[0].what, /version 9/);
    assert.equal((await g.orc('open', '--port', '80', '--json')).code, 2);
  } finally { g.end(); }
});

test('without JavaScript the page says so, in the middle, and otherwise nobody sees it', async () => {
  const browser = await launch(), page = new URL('../web/index.html', import.meta.url).href;
  try {
    const off = await (await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 700 } })).newPage(), on = await browser.newPage();
    await off.goto(page);
    assert.match(await off.locator('body').innerText(), /can’t start here\s+It needs JavaScript.*Safari 26 or newer/s);
    const { x, y, width, height } = await off.locator('noscript h1').boundingBox();
    assert.ok(Math.abs(x + width / 2 - 195) < 3 && y > 200 && y + height < 500, JSON.stringify({ x, y, width, height }));
    await on.goto(page);
    assert.doesNotMatch(await on.locator('body').innerText(), /JavaScript/);
  } finally { await browser.close(); }
});

test('a preloaded sound is waited for behind the loading page, the others aren\'t, and one that is missing stops no game', async () => {
  const s = (name, more) => ({ name, loops: false, vary: 0, file: `${name}.wav`, ...more }), list = JSON.stringify([s('early', { preload: true }), s('gone', { preload: true }), s('late')]);
  const g = game(({ write, swap }) => {
    write('game/sounds.blood', `/// Sounds from files, and nothing else.
namespace game

@export("orc_sounds")
pub fn c_sounds(mut out: [u8]) -> u32 { copy_out(mut out, std.bytes.of_str("${list.replaceAll('"', '\\"')}")) }
@export("orc_sound")
pub fn c_sound(_i: u32, mut _out: [f32]) -> u32 { 0 }
@export("orc_heard")
pub fn c_heard(_h: u64, mut out: [u8]) -> u32 { copy_out(mut out, std.bytes.of_str("play early 0.5 1\\n")) }
`);
    swap('game/web.blood', 'priv fn copy_out', 'fn copy_out');
  });
  const sound = wav(Float32Array.from({ length: 4800 }, (_, i) => Math.sin(i / 25) * 0.3));
  for (const n of ['early', 'late']) fs.writeFileSync(g.file(`assets/${n}.wav`), sound);
  const browser = await launch(), o = await start(g);
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } }), held = { early: Promise.withResolvers(), late: Promise.withResolvers() }, asked = [];
    for (const n of ['early', 'late']) await page.route(`**/${n}.wav`, async (r) => { asked.push(n); await held[n].promise; await r.continue(); });
    await page.goto(o.url);
    assert.ok(await until(() => asked.includes('early')), 'it is asked for before the game begins');
    await new Promise((done) => { setTimeout(done, 1000); });
    assert.equal(await page.locator('#loading').count(), 1, 'the page waits for it');
    assert.deepEqual(asked, ['early'], 'and for no other');
    held.early.resolve();
    assert.ok(await until(async () => await page.locator('#loading').count() === 0), 'the game begins without the missing one and without the late one');
    assert.ok(await until(() => asked.includes('late')), 'which comes once the game stands');
    await page.mouse.click(300, 200);
    const told = () => page.evaluate(() => window.orcSound.stats());
    assert.ok(await until(async () => (await told()).byName.early?.started > 0), JSON.stringify(await told()));
    assert.deepEqual((await told()).preloaded, ['early', 'gone']);
    assert.equal(await page.locator('#stopped').isVisible(), false);
  } finally { await browser.close(); await o.end(); g.end(); }
});

test('the view turns as far as the mouse moved: the page asks for its raw movement, which has no false jumps, and takes the plain one where there is no raw', async () => {
  const g = game(({ swap }) => {
    swap('game/game.blood', '"mouse": "none"', '"mouse": "look"');
    swap('game/game.blood', '    pub got: u32 = 0\n', '    pub got: u32 = 0\n    pub turned: f32 = 0.0\n');
    swap('game/web.blood', '_look_x: f32, _look_y', 'look_x: f32, _look_y'); swap('game/web.blood', 'g.step(held)', 'g.step(held)\n    g.turned += look_x'); swap('game/web.blood', 'place ${g.x}', 'turned ${(g.turned * 1000.0).round().to_i32()}.');
  }), browser = await launch(), o = await start(g);
  /** A browser as Chrome is on Windows: under a plain lock it sets the hidden pointer back to the middle now and then, and tells of
   *  that as if the hand had done it (Chromium's issue 40547981). With raw movement it doesn't. `raw`: whether it knows how. */
  const windows = (raw) => {
    const at = window.mouse = { asked: [], held: null, plain: false, move(x) { dispatchEvent(new MouseEvent('mousemove', { movementX: x, movementY: 0 })); }, jumps() { if (at.plain) at.move(-1400); } };
    Object.defineProperty(document, 'pointerLockElement', { get: () => at.held });
    document.exitPointerLock = () => { at.held = null; document.dispatchEvent(new Event('pointerlockchange')); };
    Element.prototype.requestPointerLock = async function lock(how) {
      at.asked.push(how?.unadjustedMovement === true ? 'raw' : 'plain');
      await null;
      if (how?.unadjustedMovement && raw !== true) { document.dispatchEvent(new Event('pointerlockerror')); throw new DOMException('no', raw); }
      at.plain = !how?.unadjustedMovement; at.held = this;
      document.dispatchEvent(new Event('pointerlockchange'));
    };
  };
  try {
    for (const [raw, asked, has] of [[true, ['raw'], true], ['NotSupportedError', ['raw', 'plain'], true], ['SecurityError', ['raw'], false]]) {
      const page = await browser.newPage({ viewport: { width: 640, height: 360 } }), told = async () => Number(/turned (-?\d+)\./.exec(await wordsOf(page))?.[1] ?? NaN);
      const turns = async (want, what) => assert.ok(await until(async () => await told() === want, 5000), `${raw}, ${what}: ${want} thousandths, and it is ${await told()}`);
      await page.addInitScript(windows, raw);
      await page.goto(o.url);
      await turns(0, 'at the beginning');
      await page.mouse.click(300, 200);
      assert.ok(await until(() => page.evaluate((n) => window.mouse.asked.length >= n, asked.length), 5000));
      await new Promise((done) => { setTimeout(done, 200); });
      assert.deepEqual(await page.evaluate(() => window.mouse.asked), asked);
      assert.equal(await page.evaluate(() => window.mouse.held !== null), has);
      if (raw === true) {
        await page.evaluate(() => { for (let i = 0; i < 20; i++) { window.mouse.move(5); if (i === 10) window.mouse.jumps(); } });
        await turns(220, 'a slow turn to the right, in which a plain lock jumps back');
      }
      if (has) {
        const was = await told();
        await page.evaluate(() => { for (const x of [40, 600, 1200, 90]) window.mouse.move(x); });
        await turns(was + 4246, 'a fast real turn arrives whole');
      }
      await page.close();
    }
  } finally { await browser.close(); await o.end(); g.end(); }
});
