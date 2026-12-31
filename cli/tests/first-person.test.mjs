// Somebody's own eyes: on the page a mouse, a stick and a finger that go up all look up, at once and not a step later, as fast and which way round the
// player chose. And `orc check` finds a game that does it wrong, however it is written.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { throwAway } from '../lib/cache.mjs';
import { feel, homemade, judged } from '../lib/feel.mjs';
import { build } from '../lib/project.mjs';
import { Stage } from '../lib/stage.mjs';
import { withPad } from '../web/keys.js';
import { Once } from '../web/once.js';
import { readPlay } from '../web/play.js';

const ORC = path.join(import.meta.dirname, '../orc.mjs'), at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-eyes-')), walk = path.join(at, 'walk');
let good;
before(async () => {
  const made = spawnSync(process.execPath, [ORC, 'new', walk, '--from', 'walk'], { encoding: 'utf8' });
  assert.equal(made.status, 0, made.stdout + made.stderr);
  const { bytes, problems } = await build(walk);
  assert.deepEqual(problems ?? [], []);
  good = bytes;
});
after(() => throwAway(at));

const NAMES = ['ahead', 'back', 'left', 'right', 'jump', 'crouch', 'run', 'lean_left', 'lean_right', 'fire', 'restart'];
test('one press does what holding does, and what can\'t be at once ends each other', () => {
  const bit = (...names) => names.reduce((all, n) => all | 1 << NAMES.indexOf(n), 0), names = (held) => NAMES.filter((_, k) => held >> k & 1).join(' ');
  const wants = new Set(['crouch', 'run', 'lean']), o = new Once(NAMES.map((name) => ({ name })), (kind) => wants.has(kind));
  const hold = (...n) => names(o.held(bit(...n)));
  assert.deepEqual(o.has, ['crouch', 'run', 'lean']);
  assert.deepEqual([hold('crouch'), hold('crouch'), hold(), hold('fire'), hold('crouch'), hold()], ['crouch', 'crouch', 'crouch', 'crouch fire', '', '']);
  // a jump and a run end crouching; running ends when he stops, and waits for him when he stands
  assert.deepEqual([hold('crouch'), hold('jump'), hold()], ['crouch', 'jump', '']);
  assert.deepEqual([hold('run'), hold(), hold('ahead'), hold('ahead'), hold(), hold('ahead')], ['run', 'run', 'ahead run', 'ahead run', '', 'ahead']);
  assert.deepEqual([hold('crouch'), hold('ahead', 'run'), hold('ahead', 'crouch'), hold('crouch'), hold(), hold('crouch')], ['crouch', 'ahead run', 'ahead crouch', 'crouch', 'crouch', '']);
  // to the other side at once, and back up with the same key
  assert.deepEqual([hold('lean_left'), hold(), hold('lean_right'), hold(), hold('lean_right'), hold()], ['lean_left', 'lean_left', 'lean_right', 'lean_right', '', '']);
  // a new game begins standing, but not when the key that shoots is also the one for it
  assert.deepEqual([hold('crouch'), hold('fire', 'restart'), hold(), hold('restart'), hold()], ['crouch', 'crouch fire restart', 'crouch', 'restart', '']);
  // nor when it is played again by any other key: the state says so. A pause or a place to walk before the game takes nothing away
  const after = (...states) => { hold('crouch'); hold(); const seen = states.map((s) => { o.after(() => s); return hold(); }); if (seen.at(-1)) hold('crouch'), hold(); return seen; };
  assert.deepEqual(after('playing', 'playing', 'lost', 'lost', 'playing'), ['crouch', 'crouch', 'crouch', 'crouch', '']);
  assert.deepEqual(after('playing', 'playing'), ['crouch', 'crouch']);
  assert.deepEqual(after('menu', 'menu'), ['crouch', 'crouch']);
  // a stick that is pushed a little walks, too
  assert.deepEqual([names(o.held(bit('run'), true)), names(o.held(0, true)), names(o.held(0))], ['run', 'run', '']);
  // whoever goes back to holding stands up, and nothing is changed for a game without any of it
  hold('crouch'); wants.clear();
  assert.deepEqual([hold(), hold('crouch', 'run'), hold()], ['', 'crouch run', '']);
  const none = new Once([{ name: 'steer' }, { name: 'fire' }], () => true);
  assert.deepEqual([none.has, none.held(3), none.held(0)], [[], 3, 0]);
});
test('leaning lies on both shoulder buttons of a gamepad, and running then on the left stick', () => {
  const pads = (...all) => withPad(all.map(([name, key]) => ({ name, keys: [key] }))).map((keys) => keys[1]);
  const first = [['jump', 'Space'], ['crouch', 'KeyC'], ['run', 'ShiftLeft']];
  assert.deepEqual(pads(...first, ['lean_left', 'KeyQ'], ['lean_right', 'KeyE'], ['use', 'KeyF']), ['PadA', 'PadB', 'PadL3', 'PadL1', 'PadR1', 'PadY']);
  assert.deepEqual(pads(...first, ['use', 'KeyE']), ['PadA', 'PadB', 'PadR1', 'PadX']);
});

/** The starter on its page. The test holds the page's clock, `pass(n, part)` takes n pictures that come `part` of a step after each other, and nothing
 *  is drawn: this is about the way from the hand to the camera. */
async function played(options, work, from = walk) {
  const stage = await Stage.open(from, good, { width: 667, height: 331 }), browser = await launch(), wrong = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 667, height: 331 }, ...options })).newPage(), wire = await page.context().newCDPSession(page);
    page.on('pageerror', (e) => wrong.push(e.message));
    await page.addInitScript(() => {
      window.pad = { connected: true, mapping: 'standard', id: 'Pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => (window.holdsPad ? [window.pad] : []);
      let next = [], now = 1000;
      window.requestAnimationFrame = (f) => next.push(f);
      const { port1, port2 } = new MessageChannel(), moment = () => new Promise((done) => { port1.onmessage = done; port2.postMessage(0); });
      window.pass = async (n = 1, part = 1 + 1e-4) => { for (; n > 0; n--) { now += 1000 / 60 * part; const all = next; next = []; for (const f of all) f(now); await moment(); } };
      window.moved = 0;
      window.addEventListener('mousemove', () => { window.moved += 1; });
      window.waiting = () => next.length > 0;
      Element.prototype.requestFullscreen = async () => {};
      GPUQueue.prototype.submit = () => {};
      GPUQueue.prototype.onSubmittedWorkDone = async () => {};
    });
    await page.route('**/game.js', async (r) => { const a = await r.fetch(), text = await a.text(), line = '    this.about = this.readAbout();'; assert.equal(text.split(line).length, 2); await r.fulfill({ response: a, body: text.replace(line, `${line}\n    globalThis.theGame = this;`) }); });
    await page.goto(`${stage.address}/`);
    await page.waitForFunction(() => window.waiting() && !document.querySelector('#loading:not(.gone)'), null, { polling: 100, timeout: 120000 });
    const p = {
      page,
      pass: (n = 1, part) => page.evaluate(([k, x]) => window.pass(k, x ?? undefined), [n, part]),
      /** Which way it looks: right and up, degrees, and how many steps there were. */
      view: () => page.evaluate(() => { const { ahead: [x, y, z] } = window.drawn, d = 180 / Math.PI; return { right: Math.atan2(x, -z) * d, up: Math.asin(y) * d, steps: window.theGame.steps, state: window.theGame.numbers().state }; }),
      touch: (type, x, y) => wire.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x, y }] }),
      row: (name) => page.getByRole('button', { name }),
      /** How far the view goes while `does` goes on, and `n` steps after it. */
      by: async (does, n = 2) => { const a = await p.view(); await does(); await p.pass(n); const b = await p.view(); return { right: b.right - a.right, up: b.up - a.up }; },
    };
    // the camera of what is drawn: asked later it would be that of the last step, for the words are asked for without what was turned since
    await page.evaluate(() => { const g = window.theGame, draw = g.draw; g.draw = function (...a) { const c = draw.apply(this, a); window.drawn = this.camera(); return c; }; });
    await p.pass(3);
    await work(p);
    assert.deepEqual(wrong, []);
  } finally { await browser.close(); await stage.close(); }
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.05, `${what}: ${a}, not ${b}`);
const COUNT = 0.0022 * 180 / Math.PI;      // degrees for each point that the mouse goes

test('the mouse: up looks up, before the next step, and only the player turns that round', () => played({}, async (p) => {
  const { page } = p;
  let x = 300, y = 160;
  // a browser may hold a move back until its next picture
  const move = async (dx, dy) => { const n = await page.evaluate(() => window.moved); await page.mouse.move(x += dx, y += dy); await page.waitForFunction((k) => window.moved > k, n, { polling: 20 }); };
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
  await page.waitForFunction(() => !!document.pointerLockElement, null, { polling: 20 });
  await p.pass(2);
  assert.equal((await p.view()).state, 'playing');
  let went = await p.by(() => move(0, -100));
  near(went.up, 100 * COUNT, 'mouse up');
  near(went.right, 0, 'and not aside');
  went = await p.by(() => move(50, 40));
  near(went.up, -40 * COUNT, 'mouse down');
  near(went.right, 50 * COUNT, 'mouse right');
  // a screen that shows more pictures than there are steps: the next picture has it already, and the step after it doesn't add it again
  await p.pass(1);
  const still = await p.view();
  await move(30, -30);
  await p.pass(1, 0.2);
  const shown = await p.view();
  assert.equal(shown.steps, still.steps, 'no step yet');
  near(shown.up - still.up, 30 * COUNT, 'up at once');
  near(shown.right - still.right, 30 * COUNT, 'right at once');
  await p.pass(2);
  const later = await p.view();
  assert.ok(later.steps > still.steps);
  near(later.up, shown.up, 'once and not twice');
  near(later.right, shown.right, 'once and not twice');

  await page.keyboard.press('F1');
  assert.equal(await p.row(/^Finger look|^Gamepad look/).count(), 0, 'no rows for what isn\'t there');
  await p.row(/^Mouse look speed: 1 times/).click();
  await p.row(/^Mouse look speed: 1.25 times/).click();
  await p.row(/^Mouse look upside down: Off/).click();
  if (process.env.ORC_KEEP) await page.screenshot({ path: `${process.env.ORC_KEEP}-look.png` });
  const was = await p.view();
  await move(0, 25);
  await p.pass(3);
  near((await p.view()).up, was.up, 'nothing turns behind the settings');
  await page.keyboard.press('F1');
  if (!await page.evaluate(() => !!document.pointerLockElement)) { await page.mouse.click(x, y); await page.waitForFunction(() => !!document.pointerLockElement, null, { polling: 20 }); }
  await p.pass(2);
  went = await p.by(() => move(20, -20));
  near(went.up, -20 * COUNT * 1.5, 'upside down as chosen, and half as fast again');
  near(went.right, 20 * COUNT * 1.5, 'right stays right');
  assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('orc comfort'))), { mouse: 1.5, mouse_over: true });
}));

test('crouching by one press, as the player chose it in the settings', () => played({}, async (p) => {
  const { page } = p, high = () => page.evaluate(() => window.theGame.numbers()['me.eyes'] ?? window.theGame.numbers());
  await page.keyboard.press('Enter');
  await p.pass(10);
  const press = async () => { await page.keyboard.down('KeyC'); await p.pass(3); await page.keyboard.up('KeyC'); await p.pass(40); return high(); };
  const stands = await high();
  assert.ok(Math.abs(await press() - stands) < 0.01, 'he gets up again when the key goes up');
  await page.keyboard.press('F1');
  assert.equal(await p.row(/^Lean by/).count(), 0, 'no row for what this game has not');
  await p.row(/^Crouch by: Holding/).click();
  assert.equal(await p.row(/^Crouch by: Pressing once/).count(), 1);
  if (process.env.ORC_KEEP) await page.screenshot({ path: `${process.env.ORC_KEEP}-once.png` });
  await page.keyboard.press('F1');
  await p.pass(2);
  assert.ok(await press() < stands - 0.5, 'he stays down');
  // a look into the settings leaves him where he is
  await page.keyboard.press('F1'); await p.pass(3); await page.keyboard.press('F1'); await p.pass(10);
  assert.ok(await high() < stands - 0.5);
  assert.ok(Math.abs(await press() - stands) < 0.01, 'and up with the next press');
  // his lantern burns out while he crouches, and the next game begins standing
  assert.ok(await press() < stands - 0.5);
  for (let n = 0; n < 12 && (await p.view()).state === 'playing'; n++) await p.pass(600);
  assert.equal((await p.view()).state, 'lost');
  await p.pass(60);
  await page.keyboard.press('Enter');
  await p.pass(40);
  assert.equal((await p.view()).state, 'playing');
  assert.ok(Math.abs(await high() - stands) < 0.01, 'a new game begins standing');
  assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('orc comfort'))), { crouch_once: true });
}));

test('a gamepad: the right stick up looks up, and has a speed of its own', () => played({}, async (p) => {
  const { page } = p, stick = (x, y) => page.evaluate((a) => { window.holdsPad = true; window.pad.axes.splice(2, 2, ...a); }, [x, y]);
  const press = async (i) => { for (const on of [1, 0]) { await page.evaluate(([k, v]) => { window.holdsPad = true; window.pad.buttons[k] = { pressed: !!v, value: v }; }, [i, on]); await p.pass(3); } };
  await press(9);
  assert.equal((await p.view()).state, 'playing');
  const push = async (x, y) => { await stick(x, y); const went = await p.by(() => p.pass(10)); await stick(0, 0); await p.pass(3); return went; };
  const up = await push(0, -1);
  assert.ok(up.up > 5 && Math.abs(up.right) < 0.1, JSON.stringify(up));
  await push(0, 1);
  assert.ok((await push(1, 0)).right > 5);
  await page.keyboard.press('F1');
  await p.row(/^Gamepad look speed: 1 times/).click();
  await p.row(/^Gamepad look upside down: Off/).click();
  await page.keyboard.press('F1');
  await p.pass(2);
  const turned = await push(0, -1);
  assert.ok(Math.abs(turned.up + up.up * 1.25) < 0.3, `${turned.up} against ${up.up}`);
}));

test('a finger: up looks up, with its own rows in the settings', () => played({ hasTouch: true, isMobile: true }, async (p) => {
  await p.touch('touchStart', 500, 100);
  await p.pass(2);
  await p.touch('touchEnd');
  await p.pass(3);
  assert.equal((await p.view()).state, 'playing');
  const drag = (dx, dy) => p.by(async () => { await p.touch('touchStart', 420, 120); await p.pass(1); for (let n = 1; n <= 8; n++) { await p.touch('touchMove', 420 + dx * n / 8, 120 + dy * n / 8); await p.pass(1); } await p.touch('touchEnd'); });
  const up = await drag(0, -80);
  assert.ok(up.up > 3 && Math.abs(up.right) < 0.1, JSON.stringify(up));
  await drag(0, 80);
  assert.ok((await drag(60, 0)).right > 3);
  await p.page.locator('#touch .hold').tap();
  await p.row('Settings').tap();
  assert.equal(await p.row(/^Mouse look/).count(), 0);
  await p.row(/^Finger look upside down: Off/).tap();
  if (process.env.ORC_KEEP) await p.page.screenshot({ path: `${process.env.ORC_KEEP}-look-phone.png` });
  await p.row('Done').tap();
  await p.row(/^(Go on|Back|Continue)/).tap();
  await p.pass(3);
  const turned = await drag(0, -80);
  assert.ok(Math.abs(turned.up + up.up) < 0.3, `${turned.up} against ${up.up}`);
}));

test('a page of the game\'s own that turns the view is asked once a step, however many pictures there are', async () => {
  const mine = path.join(at, 'mine');
  fs.cpSync(walk, mine, { recursive: true });
  fs.mkdirSync(path.join(mine, 'assets/page'), { recursive: true });
  fs.writeFileSync(path.join(mine, 'assets/page/page.js'), 'export default async () => ({ look: { x: 1, y: 1 }, touch: true, live(o) { window.mine = o; }, held() { return ["begin"]; }, show() {}, turned() { return window.turns ? [0, 0.01] : [0, 0]; } });\n');
  await played({}, async (p) => {
    const a = await p.view();
    assert.equal(a.state, 'playing');
    await p.page.evaluate(() => { window.turns = true; });
    await p.pass(20, 0.5);
    const b = await p.view();
    assert.ok(b.steps - a.steps >= 9, `${b.steps - a.steps} steps`);
    near(b.up - a.up, (b.steps - a.steps) * 0.01 * 180 / Math.PI, 'as much as it said for each step');
    await p.page.evaluate(() => window.mine.settings.open());
    assert.equal(await p.row(/^Finger look upside down: Off/).count(), 1, 'its fingers have their rows, too');
  }, mine);
});

const PLAY = readPlay('seed 1\ntap begin\nwait 20\nhold ahead 40\nwait 2s\nexpect state = playing', { actions: ['ahead', 'back', 'left', 'right', 'jump', 'crouch', 'run', 'use', 'begin', 'restart'].map((name) => ({ name })) });
/** What is measured in the starter when a part of the kit in it is written wrong. */
async function spoilt(name, ...changes) {
  const g = path.join(at, name);
  fs.cpSync(walk, g, { recursive: true });
  for (const [file, from, to] of changes) {
    const text = fs.readFileSync(path.join(g, file), 'utf8');
    assert.ok(text.includes(from), `${file} has no ${from}`);
    fs.writeFileSync(path.join(g, file), text.replace(from, to));
  }
  const { bytes, problems } = await build(g);
  assert.deepEqual(problems ?? [], []);
  return feel(g, new WebAssembly.Module(bytes), [PLAY]);
}
test('orc check measures it: right in the starter', async () => {
  assert.deepEqual(PLAY.wrong ?? [], []);
  const f = await feel(walk, new WebAssembly.Module(good), [PLAY]);
  assert.deepEqual([f.problems, f.hints, f.what], [[], [], 'mouse up looks up, right looks right, the keys go where one looks, who lets go stands']);
  assert.deepEqual(homemade(walk), []);
  const none = await feel(walk, new WebAssembly.Module(good), [readPlay('seed 1\nwait 2s\nexpect state = menu', { actions: [] })]);
  assert.deepEqual([none.problems, none.what], [[], null]);
  assert.match(none.note, /none of the kept plays/, 'what wasn\'t measured is said');
});
test('and wrong where it is wrong: a view that is upside down', async () => {
  // the game's own code before the kit's: what the player does is turned round on its way there
  const wrong = await spoilt('wrong', ['game/game.blood', '        g.me.step(i, g.level)', '        let odd = i\n        odd.now.look_y = -i.now.look_y\n        g.me.step(odd, g.level)']);
  assert.equal(wrong.problems.length, 1);
  assert.match(wrong.problems[0].what, /upside down/);
  assert.match(wrong.problems[0].fix, /kit\.Player/);
  assert.match(homemade(path.join(at, 'wrong'))[0].where, /^game\/game\.blood:\d+$/);
});
test('a craft that loops hangs upside down and is right all the same, keys that steer a hull are left alone, and a stop keeps what was found', async () => {
  // up and right are by the craft's own axes
  const loops = await spoilt('loops', ['game/game.blood', '        g.me.step(i, g.level)', '        let over = i\n        over.now.look_x = -i.now.look_x\n        over.now.look_y = -i.now.look_y\n        g.me.acts.left = 3\n        g.me.acts.right = 2\n        g.me.step(over, g.level)'],
    ['game/picture.blood', '    p.camera = g.me.seen(p)', '    let seen = g.me.seen(p)\n    p.camera = kit.Camera { up: seen.up.times(-1.0), ..seen }']);
  assert.deepEqual([loops.problems, loops.what], [[], 'mouse up looks up, right looks right, the keys go where one looks, who lets go stands']);
  // walks to the south whatever he looks at: no key is said to be the wrong one
  const hull = await spoilt('hull', ['game/game.blood', '        g.me.step(i, g.level)', '        let yaw = g.me.eyes.yaw - i.now.look_x\n        g.me.eyes.yaw = std.f32.PI\n        g.me.step(kit.Input { now: kit.Moves { held: i.now.held, look_y: i.now.look_y }, before: i.before, step: i.step }, g.level)\n        g.me.eyes.yaw = yaw']);
  assert.deepEqual(hull.problems, []);
  assert.match(hull.note, /whether each key goes/);
  const stops = await spoilt('stops', ['game/game.blood', '        g.me.step(i, g.level)', '        let odd = i\n        odd.now.look_y = -i.now.look_y\n        if i.holds(2) { let none: Vec<u32> = [] ; g.steps = none[3] }\n        g.me.step(odd, g.level)']);
  assert.match(stops.problems[0].what, /upside down/);
  assert.match(stops.note, /stopped meanwhile/);
});
test('a call over several lines is no code of the game\'s own, and neither is a question', () => {
  const g = path.join(at, 'lines'), write = (t) => { fs.mkdirSync(path.join(g, 'game'), { recursive: true }); fs.writeFileSync(path.join(g, 'game/game.blood'), t); return homemade(g).length; };
  assert.equal(write('g.eyes.step(g.hero,\n    i.now.look_x, i.now.look_y,\n    g.level)\nif i.now.look_y != 0.0 { g.moved = true }\n'), 0);
  assert.equal(write('let mine = kit.Moves { look_x: i.now.look_x, look_y: i.now.look_y }\ng.me.step(kit.Input { now: mine, ..i }, g.level)\n'), 0);
  assert.equal(write('g.tilt = (g.tilt + i.now.look_y).clamp(-1.0, 1.0)\n'), 1);
});
test('what several places say together', () => {
  assert.deepEqual(judged([]), { problems: [], hints: [], what: null, left: ['whether mouse up looks up', 'whether mouse right looks right', 'whether each key goes where one looks'] });
  const f = judged([{ up: 1, right: -1, inside: true, 'goes ahead': -1, slides: 0.3 }, { up: 0, right: -1, 'goes ahead': -1, slides: 0.2 }]);
  assert.deepEqual(f.problems.map((p) => p.what), ['the view turns the wrong way: with the mouse to the right it looks left', 'one goes back with the key for ahead']);
  assert.match(f.hints[0].what, /slides 0\.20 m/);
  assert.deepEqual(f.left, []);
  const one = judged([{ up: 0, right: 1, 'goes back': -1 }, { up: 0, right: 1 }]);
  assert.deepEqual([one.problems, one.left], [[], ['whether mouse up looks up', 'whether each key goes where one looks']], 'one odd place says nothing, and what is left is named');
  assert.equal(judged([{ up: 1, right: 1, slides: 0.2 }, { up: 1, right: 1, slides: 0 }]).hints.length, 0, 'a wall may push once');
});
