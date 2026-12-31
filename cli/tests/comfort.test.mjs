// Larger words, a dark ground behind them and less motion: what is kept, that larger words never get into each other's way, that a game hears of the
// wish and its rules don't, and all of it on the page, with keys and on a phone.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { build } from '../lib/project.mjs';
import { Stage } from '../lib/stage.mjs';
import { Comfort } from '../web/comfort.js';
import { game, says } from './kit.mjs';

const box = (all = new Map()) => ({ all, getItem: (k) => all.get(k) ?? null, setItem: (k, v) => { all.set(k, v); }, removeItem: (k) => { all.delete(k); } });
test('what the player chose is kept, and the system\'s wish for less motion counts until then', () => {
  const kept = box(), system = { matches: true }, c = new Comfort(kept, system);
  assert.deepEqual([c.letters, c.ground, c.calm], [1, false, true]);
  system.matches = false;
  assert.equal(c.calm, false);
  c.set('letters', 1.25); c.set('calm', false);
  system.matches = true;
  const again = new Comfort(kept, system);
  assert.deepEqual([again.letters, again.ground, again.calm], [1.25, false, false]);
  again.reset();
  assert.deepEqual([again.letters, again.calm, kept.all.size], [1, true, 0]);
  for (const text of ['no json', '3', 'null', '{"letters":40,"ground":"yes","calm":1}']) { const o = new Comfort(box(new Map([['orc comfort', text]]))); assert.deepEqual([o.letters, o.ground, o.calm], [1, false, false], text); }
  const no = () => { throw Error('no'); }, none = new Comfort({ getItem: no, setItem: no, removeItem: no });
  none.set('ground', true);
  assert.equal(none.ground, true, 'without a store it holds for this visit');
});

test('how loud each kind of sound is, is kept, and nothing that can\'t be is read', () => {
  const kept = box(), c = new Comfort(kept);
  assert.deepEqual(['all', 'music'].map((k) => c.loud(k)), [1, 1]);
  c.makes('music', 0.4); c.makes('all', 0);
  const again = new Comfort(kept);
  assert.deepEqual(['all', 'music', 'speech'].map((k) => again.loud(k)), [0, 0.4, 1]);
  again.makes('effects', 0);
  assert.deepEqual([['effects'], ['effects', 'music']].map((has) => again.loudIn(has)('effects')), [1, 0], 'a game of one kind has no row for it');
  assert.equal(again.loudIn(['effects'])('all'), 0);
  assert.equal(again.loudIn([])('all'), 1, 'nor has a game whose page makes every sound itself');
  again.reset();
  assert.equal(new Comfort(kept).loud('all'), 1);
  const o = new Comfort(box(new Map([['orc comfort', '{"loud":{"music":7,"speech":"no","effects":0.5,"else":0}}']])));
  assert.deepEqual(['music', 'speech', 'effects'].map((k) => o.loud(k)), [1, 1, 0.5]);
});

const CALM = (does) => `@export("orc_calm")
pub fn c_calm(h: u64, on: u32) { let g = std.hot.box_take<Game>(h) ; ${does} ; std.hot.box_put(h, move g) }
@export("orc_words")`;
test('orc play finds a game whose rules follow the wish for less motion', async () => {
  const g = game(({ swap }) => swap('game/web.blood', '@export("orc_words")', CALM('if on != 0 { g.x += 0.25 }')));
  try {
    const { code, json } = await g.orc('play', '--auto', '--write', 'plays/auto.play', '--json');
    assert.equal(code, 1);
    assert.match(says(json, null, /isn't the same every time/).fix, /orc_calm/);
  } finally { g.end(); }
});

test('on the page: larger words keep out of each other\'s way, the ground is dark, the game is told, and a phone has it too', async () => {
  // in the corner two that stand close, one that reaches for the edge, and one with room
  const words = ['text tl 5 5 5 ffffffff calm ${g.calm}', 'text l 5 0 5 ffffff80 close', 'text l 5 5.8 5 ffffffff by', 'text b 0 4 6 ffcc00ff ' + 'wide '.repeat(12), 'box r 0 0 30 20 0 000000ff', 'text r 5 0 5 ffffffff behind', 'box r 0 0 40 30 0 000000ff'].join('\\n');
  const g = game(({ swap }) => { swap('game/web.blood', '@export("orc_words")', CALM('g.calm = on')); swap('game/web.blood', 'text tl 5 5 5 ffffffff place ${g.x}\\ntext b 0 4 6 ffcc00ff <b>not bold</b>', words); swap('game/game.blood', '    pub got: u32 = 0\n', '    pub got: u32 = 0\n    pub calm: u32 = 0\n'); });
  const { bytes, problems } = await build(g.at);
  assert.deepEqual(problems ?? [], []);
  const stage = await Stage.open(g.at, bytes, { width: 640, height: 400 }), browser = await launch();
  try {
    const wrong = [], open = async (more) => { const page = await (await browser.newContext({ viewport: { width: 640, height: 400 }, ...more })).newPage(); page.on('pageerror', (e) => wrong.push(e.message)); await page.goto(`${stage.address}/`); await page.waitForFunction(() => window.orcTook?.between > 0); return page; };
    const sizes = (page) => page.evaluate(() => [...document.querySelectorAll('#words .text')].map((e) => parseFloat(e.style.fontSize)));
    const page = await open({ reducedMotion: 'reduce' }), told = (n) => page.waitForFunction((k) => document.querySelector('#words').textContent.includes(`calm ${k}`), n);
    await told(1);
    assert.equal(await page.locator('#words [aria-hidden]').count(), 0);
    const row = (name, on = page) => on.getByRole('button', { name });
    assert.deepEqual(await sizes(page), [20, 20, 20, 24, 20]);
    await page.keyboard.press('F1');
    await row(/^Less motion: On/).click();
    await told(0);
    await row(/^Larger words: Off/).click();
    await page.waitForFunction(() => document.querySelector('#words .text').style.fontSize !== '20px');
    assert.deepEqual(await sizes(page), [25, 25, 25, 24, 25], 'the wide one has no room');
    await row(/^Larger words: 1.25/).click();
    await page.waitForFunction(() => document.querySelector('#words .text').style.fontSize === '30px');
    assert.deepEqual(await sizes(page), [30, 25, 25, 24, 30], 'lines that stand close grow until they would touch');
    const within = await page.evaluate(() => [...document.querySelectorAll('#words .text')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
    assert.ok(within, 'none leaves the picture');
    await row(/^Dark ground behind words: Off/).click();
    await page.waitForFunction(() => document.querySelectorAll('#words [aria-hidden]').length === 5);
    const dark = await page.evaluate(() => [...document.querySelectorAll('#words [aria-hidden]')].map((e) => Number(/([\d.]+)\)$/.exec(e.style.backgroundColor)?.[1])));
    assert.ok(Math.abs(dark[0] - 0.8) < 0.01 && Math.abs(dark[1] - 0.4) < 0.01, `a ground fades with its words: ${dark}`);
    // a ground lies below the texts beside it, and what the game puts over its words still covers them
    const order = await page.evaluate(() => [...document.querySelector('#words').children].map((e) => (e.ariaHidden ? 'g' : e.classList.contains('text') ? 't' : 'b')).join(''));
    assert.equal(order, 'bggggttttbgtb');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('#words > *')].every((e) => getComputedStyle(e).zIndex === 'auto')));
    if (process.env.ORC_KEEP) { await page.keyboard.press('F1'); await page.screenshot({ path: `${process.env.ORC_KEEP}-larger.png` }); await page.keyboard.press('F1'); }
    await row('As they were').click();
    await told(1);
    assert.deepEqual(await sizes(page), [20, 20, 20, 24, 20]);
    // on a phone behind the pause sign, without the keys
    const phone = await open({ viewport: { width: 667, height: 331 }, hasTouch: true, isMobile: true });
    await phone.locator('#touch .hold').tap();
    await row('Settings', phone).tap();
    await row(/^Larger words: Off/, phone).tap();
    await row(/^Larger words: 1.25/, phone).waitFor();
    assert.equal(await row(/^Right:/, phone).count(), 0);
    if (process.env.ORC_KEEP) await phone.screenshot({ path: `${process.env.ORC_KEEP}-phone.png` });
    await row('Done', phone).tap();
    assert.ok(await phone.locator('#touch .sheet').isVisible(), 'back where it was opened');
    assert.deepEqual(wrong, []);
  } finally { await browser.close(); await stage.close(); g.end(); }
});
