// Gamepads and changed keys: which button does what in a game that names none, sticks and triggers, what a player may choose, and the whole way in a browser.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { Keys, called, withPad } from '../web/keys.js';
import { Pads, smooth } from '../web/pad.js';
import { game } from './kit.mjs';

const act = (o) => Object.entries(o).map(([name, keys]) => ({ name, keys }));
const box = (all = new Map()) => ({ all, getItem: (k) => all.get(k) ?? null, setItem: (k, v) => { all.set(k, v); }, removeItem: (k) => { all.delete(k); } });
const RUN = act({ left: ['KeyA', 'ArrowLeft'], ahead: ['KeyW', 'ArrowUp'], jump: ['Space'], use: ['KeyE', 'KeyF'], restart: ['KeyR'], begin: ['Enter'] });

test('a game that names no button gets them by what its keys usually are, and no button twice', () => {
  assert.deepEqual(withPad(RUN), [['KeyA', 'ArrowLeft', 'PadStickLeft', 'PadLeft'], ['KeyW', 'ArrowUp', 'PadStickUp', 'PadUp'], ['Space', 'PadA'], ['KeyE', 'KeyF', 'PadX'], ['KeyR', 'PadBack'], ['Enter', 'PadStart']]);
  const odd = withPad(act({ fire: ['Mouse0'], one: ['Digit1'], two: ['Digit2'], jump: ['Space'], page: [] }));
  assert.deepEqual(odd, [['Mouse0', 'PadR2'], ['Digit1', 'PadX'], ['Digit2', 'PadB'], ['Space', 'PadA'], []]);
  const many = withPad(act(Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`a${i}`, [`Key${String.fromCharCode(65 + i)}`]])))).flat().filter((c) => c.startsWith('Pad'));
  assert.equal(new Set(many).size, many.length);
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

test('what a key is called, and the game\'s words say it', () => {
  assert.deepEqual(['KeyW', 'Digit4', 'ArrowUp', 'ShiftLeft', 'Mouse0', 'PadA', 'PadL2', 'Numpad4', 'F7'].map((c) => called(c)), ['W', '4', 'Up arrow', 'Shift', 'Left click', 'A', 'L2', 'Num 4', 'F7']);
  assert.equal(called('KeyQ', { layout: new Map([['KeyQ', 'a']]) }), 'A', 'as it is printed on a French keyboard');
  assert.equal(called('PadA', { sony: true }), 'Cross');
  const k = new Keys({ name: 'Run', actions: RUN });
  assert.equal(k.said('text tl 1 1 1 ffffffff Press {key jump}, not {key fly} or {key}'), 'text tl 1 1 1 ffffffff Press Space, not {key fly} or {key}');
  k.pad = true;
  assert.equal(k.said('{key jump}'), 'A');
  k.set('jump', ['KeyJ']);
  assert.equal(k.said('{key jump}'), 'J', 'the key, when no button has it');
});

const pad = (o = {}) => ({ connected: true, mapping: 'standard', id: 'Pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), ...o });
test('sticks and triggers as keys, and the right one as a mouse', () => {
  const p = pad(), pads = new Pads(() => [null, p]);
  assert.deepEqual(pads.poll(), { pressed: [], released: [] });
  p.buttons[0] = { pressed: true, value: 1 }; p.buttons[7] = { pressed: false, value: 0.6 }; p.axes = [0.1, -0.9, 0.1, 0.05];
  assert.deepEqual(pads.poll(), { pressed: ['PadA', 'PadR2', 'PadStickUp'], released: [] });
  assert.deepEqual(pads.look, [0, 0], 'a worn stick that rests beside its middle turns nothing');
  p.axes = [0, -0.4, 1, -1];
  assert.deepEqual(pads.poll(), { pressed: [], released: [] }, 'it doesn\'t flutter at its limit');
  assert.ok(pads.look[0] > 0.7 && pads.look[1] > 0.7 && Math.hypot(...pads.look) < 1.001, 'up is up, and across a corner it isn\'t faster');
  p.axes = [0, -0.3, 0, 0];
  assert.deepEqual(pads.poll().released, ['PadStickUp']);
  assert.deepEqual(pads.poll(true), { pressed: [], released: ['PadA', 'PadR2'] }, 'in the background nothing is held');
  p.mapping = ''; p.axes = [0, 0, -1, -1];
  assert.deepEqual([pads.poll(), pads.look, pads.there], [{ pressed: [], released: [] }, [0, 0], false], 'one that nobody knows is left alone');
  assert.deepEqual(new Pads(() => { throw Error('not here'); }).poll(), { pressed: [], released: [] });
  assert.deepEqual(new Pads(() => undefined).poll(), { pressed: [], released: [] });
  for (const odd of [NaN, undefined]) assert.deepEqual(smooth(odd, 0), [0, 0]);
  assert.ok(smooth(0.3, 0)[0] < 0.1 && smooth(1, 0)[0] === 1, 'fine near the middle');
});

test('in a browser: a pad plays, F1 changes a key, the words follow, and it is there again', async () => {
  const g = game(({ swap }) => swap('game/web.blood', 'place ${g.x}', 'place {key right} ${g.x}'));
  const c = spawn(process.execPath, [path.join(import.meta.dirname, '../orc.mjs'), 'open', '--json'], { cwd: g.at, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, ORC_NO_BROWSER: '1' } });
  let browser = null;
  try {
    const url = await new Promise((done, fail) => { let out = ''; c.stdout.on('data', (d) => { out += d; try { done(JSON.parse(out).url); } catch { /* not all yet */ } }); c.on('close', () => fail(Error(out))); });
    browser = await launch();
    const page = await browser.newPage({ viewport: { width: 640, height: 400 } }), wrong = [];
    page.on('pageerror', (e) => wrong.push(e.message));
    await page.addInitScript(() => { window.pad = { connected: true, mapping: 'standard', id: 'Pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.pad]; });
    const begun = async () => { await page.goto(url); await page.waitForFunction(() => /place/.test(document.querySelector('#words').innerText) && !document.querySelector('#loading'), null, { timeout: 60000 }); };
    const place = () => page.evaluate(() => /place (.*?) (-?[\d.]+)/.exec(document.querySelector('#words').innerText).slice(1)), over = (x) => page.waitForFunction((much) => Number(/(-?[\d.]+)(?=\s|$)/.exec(document.querySelector('#words').innerText.replace(/^.*?place \D*/s, ''))?.[1]) > much, x);
    const press = (i, on) => page.evaluate(([k, p]) => { window.pad.buttons[k] = { pressed: p, value: p ? 1 : 0 }; }, [i, on]);
    await begun();
    assert.equal((await place())[0], 'Right arrow');
    await page.evaluate(() => { window.pad.axes[0] = 1; });
    await over(0.2);
    await page.evaluate(() => { window.pad.axes[0] = 0; });
    assert.equal((await place())[0], 'Left stick right', 'the words speak of what is in the hands');
    // F1, the row of `right`, another key
    await page.keyboard.press('F1');
    const row = page.getByRole('button', { name: /^Right: / });
    assert.equal(await row.innerText(), 'Right arrow or D or Left stick right or D-pad right');
    const still = (await place())[1];
    await row.click();
    await page.keyboard.press('KeyL');
    assert.equal(await row.innerText(), 'L or Left stick right or D-pad right');
    await row.click();
    await press(5, true);
    await page.waitForFunction(() => /L or R1/.test(document.querySelector('[role=dialog]').innerText));
    await press(5, false);
    await row.click();
    await page.keyboard.press('F5');
    await page.waitForFunction(() => /can.t be taken/.test(document.querySelector('[role=dialog]').innerText));
    if (process.env.ORC_KEEP) await page.screenshot({ path: `${process.env.ORC_KEEP}-keys.png` });
    assert.equal((await place())[1], still, 'the game waits meanwhile');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('[role=dialog]').count(), 0);
    await begun();
    await page.keyboard.down('ArrowRight');
    await new Promise((done) => { setTimeout(done, 400); });
    await page.keyboard.up('ArrowRight');
    assert.deepEqual(await place(), ['L', '0.0'], 'the old key does nothing any more, and the new one is told');
    await page.keyboard.down('KeyL'); await over(0.2); await page.keyboard.up('KeyL');
    const from = Number((await place())[1]);
    await press(5, true); await over(from + 0.2); await press(5, false);
    assert.equal((await place())[0], 'R1');
    assert.deepEqual(wrong, []);
  } finally { await browser?.close(); c.kill('SIGINT'); g.end(); }
});
