// Gamepads, changed keys and the settings: which button does what in a game that names none, sticks and triggers, what a player may choose, and the
// whole way in a browser with a pad that the test holds.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { Keys, called, unknown, withPad } from '../web/keys.js';
import { Pads, smooth } from '../web/pad.js';
import { Player, readPlay } from '../web/play.js';
import { game } from './kit.mjs';

const act = (o) => Object.entries(o).map(([name, keys]) => ({ name, keys }));
const box = (all = new Map()) => ({ all, getItem: (k) => all.get(k) ?? null, setItem: (k, v) => { all.set(k, v); }, removeItem: (k) => { all.delete(k); } });
const RUN = act({ left: ['KeyA', 'ArrowLeft'], ahead: ['KeyW', 'ArrowUp'], jump: ['Space'], use: ['KeyE', 'KeyF'], restart: ['KeyR'], begin: ['Enter'] });

test('a game that names no button gets them by what its keys usually are, and no button twice', () => {
  assert.deepEqual(withPad(RUN), [['KeyA', 'ArrowLeft', 'PadStickLeft', 'PadLeft'], ['KeyW', 'ArrowUp', 'PadStickUp', 'PadUp'], ['Space', 'PadA'], ['KeyE', 'KeyF', 'PadX'], ['KeyR', 'PadY'], ['Enter', 'PadStart']]);
  const odd = withPad(act({ fire: ['Mouse0'], one: ['Digit1'], two: ['Digit2'], jump: ['Space'], page: [] }));
  assert.deepEqual(withPad(act({ load: ['KeyR'], restart: ['Enter'] })), [['KeyR', 'PadX'], ['Enter', 'PadStart']]);
  assert.deepEqual(odd, [['Mouse0', 'PadR2'], ['Digit1', 'PadX'], ['Digit2', 'PadB'], ['Space', 'PadA'], []]);
  const many = withPad(act(Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`a${i}`, [`Key${String.fromCharCode(65 + i)}`]])))).flat().filter((c) => c.startsWith('Pad'));
  assert.equal(new Set(many).size, many.length);
  assert.deepEqual(withPad(act({ begin: ['Space', 'Enter'], jump: ['Space'], one: ['KeyT'], two: ['KeyT', 'KeyU'] })), [['Space', 'Enter', 'PadA'], ['Space', 'PadA'], ['KeyT', 'PadX'], ['KeyT', 'KeyU', 'PadX']], 'one key, one button');
  const named = act({ jump: ['Space', 'PadB'], use: ['KeyE'] });
  assert.deepEqual(withPad(named), [['Space', 'PadB'], ['KeyE']], 'who names one says all of them');
});

test('a player\'s keys: kept, checked, given back', () => {
  const kept = box(), k = new Keys({ name: 'Run', actions: RUN }, kept);
  assert.equal(k.change('jump', 'KeyJ'), undefined);
  assert.equal(k.change('jump', 'PadB'), undefined);
  assert.deepEqual(k.now[2], ['KeyJ', 'PadB']);
  assert.ok(k.known.has('KeyJ') && !k.known.has('Space'));
  assert.match(k.change('jump', 'Escape'), /Escape/);
  assert.match(k.change('jump', 'KeyM'), /sound/);
  assert.match(k.change('jump', 'ControlLeft'), /browser/);
  assert.match(k.change('jump', 'Mouse3'), /leaves the page/);
  assert.match(k.change('jump', 'PadBack'), /settings/);
  assert.equal(new Keys({ name: 'Film', actions: act({ skip: ['Enter', 'Escape'] }) }).change('skip', 'PadB'), undefined, 'a game that has Escape itself keeps it');
  assert.match(k.change('fly', 'KeyF'), /no action/);
  assert.match(k.set('jump', ['<b>']), /list/);
  assert.deepEqual(k.shared('jump', 'KeyR'), ['restart']);
  assert.deepEqual(new Keys({ name: 'Run', actions: RUN }, kept).now[2], ['KeyJ', 'PadB']);
  assert.deepEqual(JSON.parse(kept.all.get('orc keys Run')), { jump: ['KeyJ', 'PadB'] }, 'only what is another than the game has it');
  k.reset();
  assert.ok(k.now[2].includes('Space') && !kept.all.size);
  assert.equal(new Keys({ name: 'Run', actions: act({ mute: ['KeyM'], jump: ['Space'] }) }).why('KeyM'), undefined, 'a game that has M itself');
  for (const text of ['no json', '3', '[]', '{"jump":"KeyJ"}', '{"jump":["a b"]}', '{"gone":["KeyJ"],"__proto__":["KeyJ"]}', `{"jump":${JSON.stringify(Array(9).fill('KeyJ'))}}`]) {
    assert.deepEqual(new Keys({ name: 'Run', actions: RUN }, box(new Map([['orc keys Run', text]]))).now, withPad(RUN), text);
  }
  const no = () => { throw Error('no'); };
  const none = new Keys({ name: 'Run', actions: RUN }, { getItem: no, setItem: no, removeItem: no });
  none.change('jump', 'KeyJ');
  assert.equal(none.now[2][0], 'KeyJ', 'without a store it holds for this visit');
});

test('a key that no browser sends is found, with the one that was meant', async () => {
  for (const k of ['KeyW', 'Digit4', 'ArrowUp', 'ShiftLeft', 'Mouse0', 'PadStickUp', 'Numpad4', 'NumpadEnter', 'F7', 'Space', 'BracketLeft', 'IntlBackslash']) assert.equal(unknown(k), null, k);
  assert.deepEqual(['MouseLeft', 'MouseRight', 'W', '3', 'Shift', ' ', 'arrowup', 'keyw', 'space', 'enter', 'Wheel', 'Mouse9', 'constructor'].map(unknown), ['Mouse0', 'Mouse2', 'KeyW', 'Digit3', 'ShiftLeft', 'Space', '', 'KeyW', 'Space', 'Enter', '', '', '']);
  const g = game(({ swap }) => swap('game/game.blood', '"keys": ["KeyR"]', '"keys": ["KeyR", "MouseLeft"]'));
  try {
    const { code, json } = await g.orc('check', '--json');
    assert.equal(code, 1);
    assert.match(json.problems.find((p) => /"restart"/.test(p.where)).fix, /Write "Mouse0"/);
  } finally { g.end(); }
});

test('what a key is called, and the game\'s words say it', () => {
  assert.deepEqual(['KeyW', 'Digit4', 'ArrowUp', 'ShiftLeft', 'Mouse0', 'PadA', 'PadL2', 'Numpad4', 'F7'].map((c) => called(c)), ['W', '4', 'Up arrow', 'Shift', 'Left click', 'A', 'L2', 'Num 4', 'F7']);
  assert.equal(called('KeyQ', { layout: new Map([['KeyQ', 'a']]) }), 'A', 'as it is printed on a French keyboard');
  assert.equal(called('PadA', { sony: true }), 'Cross');
  const k = new Keys({ name: 'Run', actions: RUN });
  assert.equal(k.said('text tl 1 1 1 ffffffff Press {key jump}, not {key fly} or {key}'), 'text tl 1 1 1 ffffffff Press Space, not {key fly} or {key}');
  k.pad = true;
  assert.equal(k.said('{key jump}'), 'A');
  assert.equal(k.said('{key settings}'), 'Back');
  k.opens = false;
  assert.equal(k.said('{key settings}'), '{key settings}', 'a page of the game\'s own opens them in its own way');
  k.set('jump', ['KeyJ']);
  assert.equal(k.said('{key jump}'), 'J', 'the key, when no button has it');
});

const pad = (o = {}) => ({ connected: true, mapping: 'standard', id: 'Pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), ...o });
test('sticks and triggers as keys, and the right one as a mouse', () => {
  const p = pad(), pads = new Pads(() => [null, p]);
  assert.deepEqual(pads.poll(), { pressed: [], released: [] });
  p.buttons[0] = { pressed: true, value: 1 }; p.buttons[7] = { pressed: false, value: 0.6 }; p.axes = [0.1, -0.9, 0.2, 0.1];
  assert.deepEqual(pads.poll(), { pressed: ['PadA', 'PadR2', 'PadStickUp'], released: [] });
  assert.deepEqual(pads.look, [0, 0], 'a worn stick that rests beside its middle turns nothing');
  p.axes = [0, -0.4, 1, -1];
  assert.deepEqual(pads.poll(), { pressed: [], released: [] }, 'it doesn\'t flutter at its limit');
  assert.ok(pads.look[0] > 0.7 && pads.look[1] > 0.7 && Math.hypot(...pads.look) < 1.001, 'up is up, and across a corner it isn\'t faster');
  p.axes = [0, -0.3, 0, 0];
  assert.deepEqual(pads.poll().released, ['PadStickUp']);
  assert.deepEqual(pads.poll(true), { pressed: [], released: ['PadA', 'PadR2'] }, 'in the background nothing is held');
  p.buttons[0] = p.buttons[7] = p.buttons[9];
  p.axes = [0.2, 0.1, 0.1, 0.2];
  assert.deepEqual([pads.poll().pressed, pads.walk, pads.plays], [[], [0, 0], false], 'and nobody plays with one that only rests there');
  p.buttons[0] = { pressed: true, value: 1 }; p.buttons[7] = { pressed: true, value: 1 };
  p.axes = [0.3, -0.4, 0, 0];
  pads.poll();
  const [side, up] = [pads.far(['KeyD', 'PadStickRight']), pads.far(['PadStickUp'])];
  assert.ok(side > 0.2 && side < up && up < 0.5 && pads.far(['PadStickDown']) === 0 && pads.far(['KeyW', 'PadUp']) === 0, `pushed partly: ${side} ${up}`);
  p.axes = [1, 0, 0, 0]; pads.poll();
  assert.equal(pads.far(['PadStickRight']), 1);
  p.mapping = ''; p.axes = [0, 0, -1, -1];
  assert.deepEqual([pads.poll(), pads.look, pads.there], [{ pressed: [], released: ['PadA', 'PadR2', 'PadStickRight'] }, [0, 0], false], 'one that nobody knows is left alone');
  assert.deepEqual(new Pads(() => { throw Error('not here'); }).poll(), { pressed: [], released: [] });
  assert.deepEqual(new Pads(() => undefined).poll(), { pressed: [], released: [] });
  for (const odd of [NaN, undefined]) assert.deepEqual(smooth(odd, 0), [0, 0]);
  assert.ok(smooth(0.3, 0, 1.8)[0] < 0.1 && smooth(1, 0)[0] === 1, 'fine near the middle');
});

test('a written play pushes a stick only so far, and a game that can\'t be told says so', async () => {
  const play = readPlay('hold right 4 lean 0.25\nhold right 2 lean 0.75\nhold right 1');
  assert.deepEqual(play.wrong, []);
  assert.equal(readPlay('wait 4 lean 0.5\nhold right 4 lean 2').wrong.length, 2);
  const got = [], about = { actions: [{ name: 'left' }, { name: 'right' }] }, one = { about, leans: true, steps: 0, held: () => 2, step: (x) => got.push([x.held, x.leans]) };
  const p = new Player(one, play);
  while (p.next());
  assert.deepEqual(got, [...Array(4).fill([0, [[1, 0.25]]]), ...Array(2).fill([2, [[1, 0.75]]]), [2, undefined]]);
  assert.throws(() => new Player({ ...one, leans: false }, play), /how far a stick is pushed/);
  // the tools write orders themselves and say nothing of a stick: any game can take those
  const bare = new Player({ ...one, leans: false }, { orders: [{ kind: 'hold', held: ['right'], look: [0, 0], point: [0, 0], wheel: 0, steps: 1 }] });
  got.length = 0; while (bare.next()); assert.deepEqual(got, [[2, undefined]]);
});

/** The test game in a browser, with a pad that the test holds. It says in its words what it was told. */
const LEAN = `@export("orc_lean")
pub fn c_lean(h: u64, action: u32, far: f32) { let g = std.hot.box_take<Game>(h) ; if action == 0 { g.x += 0.0625 * far } ; std.hot.box_put(h, move g) }
@export("orc_hands")
pub fn c_hands(h: u64, which: u32) { let g = std.hot.box_take<Game>(h) ; g.hands = which ; std.hot.box_put(h, move g) }
@export("orc_asks")
pub fn c_asks(h: u64) -> u32 { let g = std.hot.box_take<Game>(h) ; let wants = g.x > 2.0 ; std.hot.box_put(h, move g) ; if wants { 1 } else { 0 } }
@export("orc_words")`;
async function played(change, work) {
  const g = game((o) => { o.swap('game/web.blood', 'place ${g.x}', 'place {key right} ${g.x} hands ${g.hands}'); o.swap('game/web.blood', '@export("orc_words")', LEAN); o.swap('game/game.blood', '    pub got: u32 = 0\n', '    pub got: u32 = 0\n    pub hands: u32 = 0\n'); change?.(o); });
  const c = spawn(process.execPath, [path.join(import.meta.dirname, '../orc.mjs'), 'open', '--json'], { cwd: g.at, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, ORC_NO_BROWSER: '1' } });
  let browser = null;
  try {
    const url = await new Promise((done, fail) => { let out = ''; c.stdout.on('data', (d) => { out += d; try { done(JSON.parse(out).url); } catch { /* not all yet */ } }); c.on('close', () => fail(Error(out))); });
    browser = await launch();
    const page = await browser.newPage({ viewport: { width: 640, height: 400 } }), wrong = [];
    page.on('pageerror', (e) => wrong.push(e.message));
    await page.addInitScript(() => { window.pad = { connected: true, mapping: 'standard', id: 'Pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.pad]; });
    const p = {
      page, box: page.locator('#settings'),
      begun: async () => { await page.goto(url); await page.waitForFunction(() => window.orcTook?.between > 0, null, { timeout: 60000 }); },
      told: async () => { const [, key, x, hands] = /place (.*?) (-?[\d.]+) hands (\d)/.exec(await page.evaluate(() => document.querySelector('#words').textContent)) ?? []; return { key, x: Number(x), hands: Number(hands) }; },
      until: async (ok, what) => { for (let n = 0; n < 200; n++) { const t = await p.told(); if (ok(t)) return t; await rest(25); } assert.fail(`${what ?? ok}: ${JSON.stringify(await p.told())}`); },
      stick: (x, y = 0) => page.evaluate((a) => { window.pad.axes.splice(0, 2, ...a); }, [x, y]),
      press: async (i) => { for (const on of [true, false]) { await page.evaluate(([k, o]) => { window.pad.buttons[k] = { pressed: o, value: o ? 1 : 0 }; }, [i, on]); await pictures(); } },
    };
    const rest = (ms) => new Promise((done) => { setTimeout(done, ms); }), pictures = () => page.evaluate(async () => { for (let i = 0; i < 3; i++) await new Promise((done) => { requestAnimationFrame(done); }); });
    await work(p);
    assert.deepEqual(wrong, []);
  } finally { await browser?.close(); c.kill('SIGINT'); g.end(); }
}

test('in a browser: a pad plays, a key is changed, the words follow, and it is there again', () => played(null, async ({ page, box, begun, told, until, stick, press }) => {
  await begun();
  assert.deepEqual([(await told()).key, (await told()).hands], ['Right arrow', 0]);
  // a worn stick, which doesn't come back to its middle, is nobody who plays
  await stick(0.2);
  await page.keyboard.press('ArrowLeft', { delay: 100 });
  const rests = await until((t) => t.x < 0);
  assert.equal(rests.hands, 0);
  await stick(0.6);
  await until((t) => t.hands === 2 && t.key === 'Left stick right');
  // a little is slow
  await stick(0.4);
  const from = await told();
  await until((t) => t.x > from.x + 0.1);
  await stick(0);
  // F1, the row of `right`, another key
  await page.keyboard.press('F1');
  const row = page.getByRole('button', { name: /^Right: / });
  assert.equal(await row.getAttribute('aria-label'), 'Right: Right arrow or D or Left stick right or D-pad right');
  await until((t) => t.hands === 0 && t.key === 'Right arrow');
  const still = (await told()).x;
  await row.click();
  await page.keyboard.press('KeyL');
  await row.click();
  await press(5);
  assert.equal(await row.getAttribute('aria-label'), 'Right: L or R1');
  await row.click();
  await page.keyboard.press('F5');
  assert.match(await box.innerText(), /can.t be taken/);
  await row.click();
  await page.evaluate(() => addEventListener('contextmenu', (e) => { window.menu = e.defaultPrevented; }));
  await page.mouse.click(8, 8, { button: 'right' });
  assert.equal(await row.getAttribute('aria-label'), 'Right: Right click or R1');
  assert.equal(await page.evaluate(() => window.menu), true, 'the browser\'s menu stays away');
  await row.click();
  await page.keyboard.press('KeyL');
  await row.click();
  await page.keyboard.press('Escape');
  assert.equal(await box.count(), 1, 'Escape leaves the key as it is, and only the next one closes');
  assert.equal((await told()).x, still, 'the game waits meanwhile');
  if (process.env.ORC_KEEP) await page.screenshot({ path: `${process.env.ORC_KEEP}-settings.png` });
  await page.keyboard.press('Escape');
  await box.waitFor({ state: 'detached' });
  await begun();
  await page.keyboard.press('ArrowRight', { delay: 200 });
  assert.deepEqual(await told(), { key: 'L', x: 0, hands: 0 }, 'the old key does nothing any more, and the new one is told');
  await page.keyboard.press('KeyL', { delay: 200 });
  const { x } = await until((t) => t.x > 0);
  await press(5);
  await until((t) => t.x > x && t.key === 'R1');
}));

test('the settings by a pad alone, and out of the game\'s own menu', () => played(null, async ({ page, box, begun, told, until, stick, press }) => {
  await begun();
  await press(8);
  assert.equal(await box.count(), 1);
  const at = () => page.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent);
  assert.equal(await at(), 'Larger words: Off');
  for (let i = 0; i < 3; i++) await press(13);
  assert.match(await at(), /^Left:/);
  await stick(0, -1);
  await page.waitForFunction(() => /^Right:/.test(document.activeElement.getAttribute('aria-label')));
  await stick(0);
  // the button that chooses the row is not the one it gets
  await press(0);
  assert.match(await box.innerText(), /Press the key or button for Right/);
  await press(3);
  assert.match(await at(), /or Y$/);
  const { x } = await told();
  await press(1);
  assert.equal(await box.count(), 0);
  assert.equal((await told()).x, x, 'nothing of all that got to the game');
  // the game asks for them itself, once: whoever closes them is not locked in, though it still says so
  await page.keyboard.down('ArrowRight');
  await box.waitFor();
  await page.keyboard.up('ArrowRight');
  const there = (await told()).x;
  await page.getByRole('button', { name: 'Done' }).click();
  await page.keyboard.press('ArrowLeft', { delay: 60 });
  await until((t) => t.x < there);
}));

test('a page of the game\'s own keeps F1, gets the keys, and opens the settings itself', () => played(({ write }) => write('assets/page/page.js', 'export default async () => ({ look: { x: 1, y: 1 }, live(o) { window.mine = o; }, held() { return []; }, show({ texts }) { document.querySelector("#words").textContent = texts.filter((t) => t.says).map((t) => t.says).join(" "); } });\n'), async ({ page, box, begun, until, stick }) => {
  await begun();
  await page.keyboard.press('F1');
  assert.equal(await box.count(), 0);
  assert.deepEqual(await page.evaluate(() => { const { keys } = window.mine, no = keys.change('right', 'F5'); keys.change('right', 'KeyL'); return [!!no, keys.label('right'), keys.shared('left', 'KeyL')]; }), [true, 'L', ['right']]);
  await page.evaluate(() => { window.next = window.mine.keys.next(); });
  await page.keyboard.press('KeyJ');
  assert.equal(await page.evaluate(() => window.next), 'KeyJ');
  await page.evaluate(() => window.mine.settings.open());
  assert.equal(await box.count(), 1);
  await page.keyboard.press('F1');
  assert.equal(await box.count(), 0);
  await stick(1);
  await until((t) => t.x > 0.1);
}));
