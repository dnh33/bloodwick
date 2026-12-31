// Fingers in place of keys: where the actions lie, and both starters played through on a simulated phone held sideways by touch alone, from the
// title to the end and once more. The fingers are the browser's own (Input.dispatchTouchEvent), so they go the whole way a real one goes.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { throwAway } from '../lib/cache.mjs';
import { build } from '../lib/project.mjs';
import { Stage } from '../lib/stage.mjs';
import { readAbout } from '../web/game.js';
import { layout, playable } from '../web/touch.js';
import { game } from './kit.mjs';

const ORC = path.join(import.meta.dirname, '../orc.mjs'), SMALL = { width: 667, height: 331 };
const act = (name, ...keys) => ({ name, keys });
const WALK = [act('left', 'KeyA', 'ArrowLeft'), act('right', 'KeyD', 'ArrowRight'), act('ahead', 'KeyW', 'ArrowUp'), act('back', 'KeyS', 'ArrowDown')];
const lay = (actions, more = {}) => { const l = layout({ actions, mouse: 'none', ...more }); return { ...l, says: undefined }; };

test('where the actions lie is guessed from their keys', () => {
  const walks = { left: 'left', right: 'right', ahead: 'ahead', back: 'back' };
  assert.deepEqual(lay([...WALK, act('jump', 'Space'), act('restart', 'KeyR'), act('begin', 'Enter')]), { ways: walks, main: 'jump', sides: [], menu: ['restart'], points: null, mouse: 'none', begins: 'begin', says: undefined });
  const shooter = lay([...WALK, act('use', 'KeyE'), act('fire', 'Mouse0'), act('jump', 'Space'), act('reload', 'KeyR')], { mouse: 'look' });
  assert.deepEqual([shooter.main, shooter.sides, shooter.menu, shooter.begins], ['fire', ['use', 'jump', 'reload'], [], 'fire']);
  // W beside Space thrusts, D alone is no stick, and a racing game steers and gives gas without going back
  assert.deepEqual([lay([act('thrust', 'Space', 'KeyW'), WALK[0], WALK[1]])].map((l) => [l.ways, l.main])[0], [{ left: 'left', right: 'right' }, 'thrust']);
  assert.deepEqual([lay([act('drop', 'KeyD')])].map((l) => [l.ways, l.main])[0], [{}, 'drop']);
  assert.deepEqual(lay(WALK.slice(0, 3)).ways, { left: 'left', right: 'right', ahead: 'ahead' });
  const points = lay([act('shoot', 'Mouse0'), act('bomb', 'KeyB')], { mouse: 'point' });
  assert.deepEqual([points.points, points.main, points.sides, points.begins], ['shoot', null, ['bomb'], 'shoot']);
  // one action on two ways takes no other one with it
  const swap = lay([act('swap', 'ArrowUp', 'ArrowDown'), act('fire', 'KeyF'), act('bomb', 'Space')]);
  assert.deepEqual([swap.ways, swap.main, swap.sides], [{ ahead: 'swap', back: 'swap' }, 'bomb', ['fire']]);
  // what finds no room round the large button lies behind the pause sign, and nothing is lost
  const many = Array.from({ length: 12 }, (_, i) => act(`a${i}`, `Digit${i}`)), l = lay(many);
  assert.deepEqual([l.main, ...l.sides, ...l.menu], many.map((a) => a.name));
  assert.equal(l.sides.length, 7);
  assert.equal(playable(lay([])), false);
});

test('and a game says it by hand where the guess is not the best', () => {
  const thumbs = [{ action: 'ahead', place: 'main', says: 'Gas' }, { action: 'back', place: 'side' }, { action: 'debug', place: 'nowhere' }, { action: 'jump', place: 'menu' }];
  const l = layout({ actions: [...WALK, act('jump', 'Space'), act('debug', 'KeyB')], mouse: 'none', thumbs });
  assert.deepEqual([l.ways, l.main, l.sides, l.menu], [{ left: 'left', right: 'right' }, 'ahead', ['back'], ['jump']]);
  assert.deepEqual(['ahead', 'back'].map(l.says), ['Gas', 'Back']);
  const about = (t) => readAbout({ text: () => JSON.stringify({ name: 'A', mouse: 'none', actions: [act('jump', 'Space')], thumbs: t }) });
  assert.equal(about([{ action: 'jump', place: 'main' }]).thumbs.length, 1);
  assert.throws(() => about([{ action: 'hop', place: 'main' }]), /"hop" lies on a phone, and there is no such action/);
  assert.throws(() => about([{ action: 'jump', place: 'left thumb' }]), /form of the contract/);
});

const run = (args, cwd) => new Promise((done, fail) => { const c = spawn(process.execPath, [ORC, ...args], { cwd, stdio: ['ignore', 'pipe', 'pipe'] }); let t = ''; for (const s of [c.stdout, c.stderr]) s.on('data', (d) => { t += d; }); c.on('close', (code) => (code ? fail(Error(t)) : done(t))); });

/** A game on its page in a simulated phone. The page's own clock waits for the test: `pass(n)` lets so many steps go by, one a picture. The card gets
 *  nothing to draw, for this is about the fingers, and a picture without a card takes a second. */
async function phone(browser, address, size = SMALL, more = {}) {
  const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true, ...more }), page = await context.newPage(), wire = await context.newCDPSession(page), wrong = [];
  page.on('pageerror', (e) => wrong.push(e.message));
  await page.addInitScript(() => {
    let next = [], now = 1000;
    window.requestAnimationFrame = (f) => next.push(f);
    const { port1, port2 } = new MessageChannel(), moment = () => new Promise((done) => { port1.onmessage = done; port2.postMessage(0); });      // in which the card says that it is done
    window.pass = async (n = 1) => { for (; n > 0; n--) { now += 1000 / 60 + 1e-6; const all = next; next = []; for (const f of all) f(now); await moment(); } };
    window.waiting = () => next.length > 0;
    window.filled = 0;
    Element.prototype.requestFullscreen = async () => { window.filled += 1; };      // a window that fills the screen can't be made another size
    GPUQueue.prototype.submit = () => {};
    GPUQueue.prototype.onSubmittedWorkDone = async () => {};
  });
  await page.route('**/game.js', async (r) => { const a = await r.fetch(), text = await a.text(), at = '    this.about = this.readAbout();'; assert.equal(text.split(at).length, 2); await r.fulfill({ response: a, body: text.replace(at, `${at}\n    globalThis.theGame = this;`) }); });
  await page.goto(address);
  await page.waitForFunction(() => window.waiting() && !document.querySelector('#loading:not(.gone)'), null, { polling: 100, timeout: 120000 });
  const down = new Map();
  const send = (type, points = down) => wire.send('Input.dispatchTouchEvent', { type, touchPoints: [...points].map(([id, [x, y]]) => ({ id, x, y })) });
  const p = {
    page, wrong,
    pass: (n = 1) => page.evaluate((k) => window.pass(k), n),
    numbers: () => page.evaluate(() => window.theGame.numbers()),
    words: () => page.evaluate(() => document.querySelector('#words').innerText),
    async press(id, x, y) { const was = down.has(id); down.set(id, [x, y]); await send(was ? 'touchMove' : 'touchStart'); },
    async lift(id) { const at = down.get(id); if (down.delete(id)) await send('touchEnd', [[id, at]]); },      // named are those that go up
    async tap(x, y) { await p.press(9, x, y); await p.lift(9); },
    middle: (what) => page.locator(what).evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }),
    close: () => context.close(),
  };
  await p.pass(3);
  return p;
}
const turns = async (p, size) => { await p.page.setViewportSize(size); await p.page.waitForFunction((w) => innerWidth === w, size.width, { polling: 50 }); await p.pass(1); };
const shown = (p, what) => p.page.locator(what).isVisible();

/** Plays with two thumbs what the game's own player would do, until it is over: the left one drags the stick, the right one holds the button. */
async function thumbs(p, main, most = 6000) {
  const at = [90, 240], button = await p.middle('#touch .main'), was = { way: '', held: false };
  for (let n = 0; n < most; n++) {
    const want = await p.page.evaluate(() => { const g = window.theGame, a = g.auto(); return { state: g.numbers().state, held: g.about.actions.filter((_, i) => a.held >> i & 1).map((x) => x.name) }; });
    if (want.state !== 'playing') return want.state;
    const has = (...names) => names.some((x) => want.held.includes(x)), x = has('right') - has('left'), y = has('back', 'down') - has('ahead', 'up'), way = `${x} ${y}`;
    if (way !== was.way) { if (x || y) { if (!was.way || was.way === '0 0') await p.press(1, ...at); await p.press(1, at[0] + x * 34, at[1] + y * 34); } else await p.lift(1); was.way = way; }
    if (has(main) !== was.held) { was.held = has(main); if (was.held) await p.press(2, ...button); else await p.lift(2); }
    await p.pass(1);
  }
  return 'playing';
}

for (const [name, main, title, tapped, again] of [['space', 'go', 'Tap to fly', 'Left thumb: steer', /Tap to (fly|try) again/], ['arena', 'jump', 'Tap to begin', 'Left thumb: run', /Tap to (play|try the morning) again/]]) test(`${name}: played through by touch alone at 667 x 331`, async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-touch-')), folder = path.join(at, name);
  let browser, stage;
  try {
    await run(['new', folder, '--from', name], at);
    const { bytes, problems } = await build(folder);
    assert.deepEqual(problems ?? [], []);
    stage = await Stage.open(folder, bytes, SMALL);      // only for its server
    browser = await launch();
    const p = await phone(browser, `${stage.address}/?seed=1`);
    await p.pass(100);
    assert.match(await p.words(), new RegExp(title));
    assert.match(await p.words(), new RegExp(tapped));
    assert.doesNotMatch(await p.words(), /SPACE|Space|press|key|\bM:/i);
    // a game that begins anew within the page, as before and after one for two, still knows of the thumbs
    await p.page.evaluate(() => window.theGame.two(1, 2));
    await p.pass(100);
    assert.match(await p.words(), new RegExp(tapped));
    assert.equal((await p.numbers()).state, 'menu');
    await p.tap(500, 120);
    await p.pass(5);
    assert.equal((await p.numbers()).state, 'playing');
    assert.equal(await thumbs(p, main), 'won', JSON.stringify(await p.numbers()));
    for (const id of [1, 2]) await p.lift(id);
    await p.pass(130);
    assert.match(await p.words(), again);
    // and once more: a new game, and then a restart from behind the pause sign
    await p.tap(330, 100);
    await p.pass(60);
    let n = await p.numbers();
    assert.deepEqual([n.state, n.score], ['playing', 0]);
    await p.page.locator('#touch .hold').tap();
    await p.pass(30);
    const before = await p.numbers();
    await p.pass(30);
    assert.deepEqual(await p.numbers(), before, 'nothing goes on behind the sheet');
    await p.page.getByRole('button', { name: 'Restart' }).tap();
    await p.pass(2);
    n = await p.numbers();
    assert.deepEqual([n.state, n.score], ['playing', 0]);
    assert.ok(name === 'space' ? n.time < 0.1 : n.seconds > 11.9, JSON.stringify(n));
    assert.equal(await p.page.evaluate(() => window.filled), 1, 'it asks for the whole screen once');
    // lost by doing nothing, or by going the wrong way: a tap tries again
    if (name === 'space') await p.press(1, 90, 240).then(() => p.press(1, 40, 200));
    for (let i = 0; i < 100 && (await p.numbers()).state === 'playing'; i++) await p.pass(60);
    await p.lift(1);
    assert.equal((await p.numbers()).state, 'lost');
    await p.pass(130);
    assert.match(await p.words(), again);
    await p.tap(330, 300);
    await p.pass(3);
    assert.equal((await p.numbers()).state, 'playing');
    assert.deepEqual(p.wrong, []);
  } finally { await browser?.close(); await stage?.close(); throwAway(at); }
});

/** The test game with what it was told to hold in its words, and served. */
async function held(change) {
  const g = game(({ write, swap }) => { swap('game/game.blood', '    pub got: u32 = 0\n', '    pub got: u32 = 0\n    pub held: u32 = 0\n'); swap('game/web.blood', 'g.step(held)', 'g.step(held)\n    g.held = held'); swap('game/web.blood', 'place ${g.x}', 'held ${g.held}.'); change?.({ write, swap }); });
  const { bytes } = await build(g.at), stage = await Stage.open(g.at, bytes, SMALL), browser = await launch();
  return { g, stage, browser, end: async () => { await browser.close(); await stage.close(); g.end(); } };
}
const holds = async (p) => { await p.pass(1); return Number(/held (\d+)/.exec(await p.words())?.[1]); };

test('held upright it asks to be turned, stands still, and goes on with the next touch', async () => {
  const { stage, browser, end } = await held();
  try {
    const p = await phone(browser, `${stage.address}/`, { width: 375, height: 667 }), steps = () => p.page.evaluate(() => window.theGame.steps);
    assert.ok(await shown(p, '#turn'));
    assert.match(await p.page.locator('#turn').innerText(), /Turn your phone sideways/);
    const none = await steps();
    await p.pass(20);
    assert.equal(await steps(), none);
    await turns(p, SMALL);
    await p.pass(5);
    assert.equal(await shown(p, '#turn'), false);
    if (await shown(p, '#touch .again')) await p.tap(300, 100);
    await p.pass(5);
    const some = await steps();
    assert.ok(some > none);
    // in the middle of the game: a held stick is let go, and turning back alone doesn't throw anybody into it
    await p.press(1, 90, 240); await p.press(1, 130, 240);
    assert.notEqual(await holds(p), 0);
    await turns(p, { width: 375, height: 667 });
    await p.pass(10);
    await p.lift(1);
    await turns(p, SMALL);
    const kept = await steps();
    await p.pass(10);
    assert.equal(await steps(), kept);
    assert.ok(await shown(p, '#touch .again'));
    await p.tap(330, 60);
    await p.pass(3);
    assert.equal(await shown(p, '#touch .again'), false);
    assert.ok(await steps() > kept);
    assert.equal(await holds(p), 0);
    // a key instead of that touch: the sign doesn't come back with the next finger
    await turns(p, { width: 375, height: 667 });
    await turns(p, SMALL);
    assert.ok(await shown(p, '#touch .again'));
    await p.page.keyboard.press('ArrowRight');
    await p.pass(1);
    await p.tap(330, 60);
    await p.pass(1);
    assert.deepEqual([await shown(p, '#touch'), await shown(p, '#touch .again')], [true, false]);
    // a tablet has room enough upright
    const tablet = await phone(browser, `${stage.address}/`, { width: 768, height: 1024 });
    assert.equal(await shown(tablet, '#turn'), false);
    assert.deepEqual([...p.wrong, ...tablet.wrong], []);
  } finally { await end(); }
});

test('where one points, the stick keeps its own place and leaves the middle to the finger', async () => {
  const { stage, browser, end } = await held(({ swap }) => { swap('game/game.blood', '"mouse": "none"', '"mouse": "point"'); swap('game/game.blood', '["KeyR"]', '["Mouse0", "KeyR"]'); });
  try {
    // on a tablet held upright the drawn stick reaches into the middle: a thumb on its right half still walks, and doesn't click
    for (const [size, left, middle] of [[SMALL, 200, 280], [{ width: 768, height: 1024 }, 170, 300]]) {
      const p = await phone(browser, `${stage.address}/`, size), [resting] = await p.middle('#touch .stick'), y = size.height - 90, click = await p.page.evaluate(() => 1 << window.theGame.about.actions.findIndex((a) => a.keys.includes('Mouse0')));
      if (size !== SMALL) assert.ok(left > resting && left < resting + 82, `the stick rests round ${resting}`);
      await p.press(1, left, y); await p.press(1, left + 60, y);
      const way = await holds(p);
      assert.ok(way !== 0 && (way & click) === 0, `${size.width}: the stick held ${way}`);
      await p.lift(1); await p.pass(1);
      await p.press(1, middle, 100);
      assert.equal(await holds(p), click, `${size.width}: a finger in the middle clicks`);
      await p.lift(1);
      assert.deepEqual(p.wrong, []);
      await p.close();
    }
  } finally { await end(); }
});

test('a computer has none of it; with both, whatever was used last counts', async () => {
  const { stage, browser, end } = await held();
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await page.goto(`${stage.address}/`);
    await page.waitForFunction(() => window.orcTook?.between > 0);
    assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('#touch, #turn').length, document.querySelector('#words').className, document.querySelector('meta[name=viewport]').content]), [0, '', 'width=device-width, initial-scale=1']);
    const p = await phone(browser, `${stage.address}/`);
    assert.ok(await shown(p, '#touch'));
    await p.page.keyboard.down('ArrowRight');
    assert.notEqual(await holds(p), 0);
    assert.equal(await shown(p, '#touch'), false);
    await p.page.keyboard.up('ArrowRight');
    assert.equal(await holds(p), 0);
    await p.tap(330, 60);
    assert.ok(await shown(p, '#touch'));
    assert.deepEqual(p.wrong, []);
  } finally { await end(); }
});

test('a page of the game\'s own keeps it, brings its own, or wants none', async () => {
  const mine = 'export default async ({ params }) => ({ look: { x: 1, y: 1 }, ...(params.has("own") && { touch: true }), ...(params.has("none") && { touch: false }), live() {}, held() { return []; }, show() {}, get paused() { return !!window.stands; } });\n';
  const { stage, browser, end } = await held(({ write }) => write('assets/page/page.js', mine));
  try {
    const p = await phone(browser, `${stage.address}/`);
    assert.ok(await shown(p, '#touch'));
    await p.page.evaluate(() => { window.stands = true; });
    await p.pass(2);
    assert.equal(await shown(p, '#touch'), false, 'its own menu lies there now');
    const own = await phone(browser, `${stage.address}/?own`);
    assert.equal(await own.page.locator('#touch').count(), 0);
    const none = await (await browser.newContext({ viewport: SMALL, hasTouch: true, isMobile: true })).newPage();
    await none.goto(`${stage.address}/?none`);
    await none.waitForFunction(() => /needs a keyboard/.test(document.querySelector('#stop').innerText));
    assert.equal(await none.locator('#touch').count(), 0);
  } finally { await end(); }
});
