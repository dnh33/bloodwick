// What is there again on the next visit: when it is written, what happens where it can't be, a save that stops the game, and the whole way in a browser.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { Saves } from '../web/saves.js';
import { game, says } from './kit.mjs';

const box = (more = {}) => { const all = new Map(); return { all, getItem: (k) => all.get(k) ?? null, setItem: (k, v) => { all.set(k, String(v)); }, removeItem: (k) => { all.delete(k); }, ...more }; };
/** A game that keeps one word. */
const toy = (word = 'a', has = true) => ({ word, steps: 0, about: { name: 'Toy' }, i: { has: () => has }, saved() { return this.word; }, load(t) { if (t === 'bad') throw Error('it stopped'); this.word = t; return true; } });

test('only what changed is written, about once a second and at once when the player leaves', () => {
  const kept = box(), g = toy(), s = new Saves(g, kept);
  assert.equal(s.give(), false);
  g.steps = 100; s.look(); s.look(true);
  assert.equal(kept.all.size, 0, 'who only looks in leaves nothing behind');
  g.word = 'b'; g.steps = 159; s.look();
  assert.equal(kept.all.size, 0, 'not in every step');
  g.steps = 160; s.look();
  assert.deepEqual([...kept.all], [['orc save Toy', 'b']]);
  g.word = 'c'; s.look(true);
  assert.equal(kept.all.get('orc save Toy'), 'c');
  const next = toy(), t = new Saves(next, kept);
  assert.ok(t.give() && next.word === 'c' && t.any);
  t.forget();
  assert.ok(!t.any);
  next.word = 'd'; t.look(true);
  assert.ok(t.any, 'and what changes after that is kept again');
  next.word = ''; t.look(true);
  assert.equal(kept.all.size, 0, 'a game that keeps nothing any more has no save');
});
test('another window\'s save isn\'t written over by one where nothing happens', () => {
  const kept = box({}), one = toy(), two = toy(), a = new Saves(one, kept), b = new Saves(two, kept);
  a.give(); b.give();
  one.word = 'far'; a.look(true); b.look(true);
  assert.equal(kept.all.get('orc save Toy'), 'far');
});
test('no store, one that throws, one that is full, a save without end: the game goes on', () => {
  const no = () => { throw Error('no'); };
  for (const kept of [null, box({ getItem: no, setItem: no, removeItem: no }), box({ setItem: no })]) {
    const g = toy(), said = [], s = new Saves(g, kept, (t) => said.push(t));
    assert.equal(s.give(), false);
    g.word = 'b'; s.look(true); s.forget(); s.broke();
    assert.equal(said.length, kept ? 1 : 0);
  }
  const kept = box(), g = toy(), said = [], s = new Saves(g, kept, (t) => said.push(t));
  s.give(); g.word = 'x'.repeat(200001); s.look(true);
  assert.ok(kept.all.size === 0 && /200001/.test(said[0]));
  const old = new Saves(toy('a', false), box());
  assert.ok(!old.give() && !old.any, 'a game from before this keeps nothing');
  old.look(true);
});
test('a game that stops right after it got a save is left in peace by it on the next visit, one that stops later keeps it', () => {
  for (const [steps, left] of [[3, false], [500, true]]) {
    const kept = box(), g = toy();
    kept.setItem('orc save Toy', 'b');
    const s = new Saves(g, kept);
    s.give(); g.steps = steps; s.broke(); g.word = 'z'; s.look(true);
    assert.equal(kept.all.get('orc save Toy'), left ? 'b' : undefined);
    assert.equal(kept.all.get('orc save Toy (put aside)'), left ? undefined : 'b');
  }
});

const EXPORTS = `
@export("orc_save")
pub fn c_save(h: u64, mut out: [u8]) -> u32 { let g = std.hot.box_take<Game>(h) ; let text = "orc save 1\\nx \${g.x}\\n" ; std.hot.box_put(h, move g) ; copy_out(mut out, text) }
@export("orc_load")
pub fn c_load(h: u64, data: [u8]) -> u32 {
    let .Ok(text) = (try std.text.from_utf8_slice(data)) else { return 0 }
    let lines = text.lines()
    let x: Option<f64> = try std.num.parse_f64(lines[1][2..lines[1].len()])
    let g = std.hot.box_take<Game>(h)
    g.x = (x ?? 0.0).to_f32()
    std.hot.box_put(h, move g)
    1
}
`;
const PAGE = 'export default async () => (window.mine = { look: { x: 1, y: 1 }, holds: [], live(has) { this.saves = has.saves; }, held() { return this.holds; }, show(now) { this.now = now; } });\n';
const saving = (more = () => {}) => game((it) => { it.swap('game/web.blood', '@export("orc_abi")', `${EXPORTS}@export("orc_abi")`); it.write('assets/page/page.js', PAGE); it.write('plays/short.play', 'hold right 0.5s\nexpect x > 0\n'); more(it); });

test('orc play gives a new game what the old one kept, and says what doesn\'t come back or can\'t be kept', async () => {
  const run = async (more) => { const g = saving(more); try { return (await g.orc('play', 'plays/short.play', '--json')).json; } finally { g.end(); } };
  const [good, lost, wrong, stops] = await Promise.all([run(), run(({ swap }) => swap('game/web.blood', 'g.x = (x ?? 0.0).to_f32()', 'let _ = x')),
    run(({ swap }) => swap('game/web.blood', 'x ${g.x}\\n"', 'x ${g.x}\\n! two words\\n"')), run(({ swap }) => swap('game/web.blood', 'lines[1][2..', 'lines[7][2..'))]);
  assert.equal(good.verdict, 'pass', JSON.stringify(good.problems));
  assert.deepEqual([good.plays[0].saves.names, good.plays[0].saves.lost], [['x'], []]);
  assert.deepEqual([lost.verdict, lost.plays[0].saves.lost], ['pass', ['x']]);
  assert.ok(wrong.verdict === 'fail' && says(wrong, /two words/, /can't be kept/), JSON.stringify(wrong.problems));
  assert.ok(stops.verdict === 'fail' && says(stops, null, /stops when it is given its own save/), JSON.stringify(stops.problems));
});

test('in a browser: there again after loading the page anew, not with a seed, gone when the page says so, and a bad one stops nobody', async () => {
  const g = saving(), c = spawn(process.execPath, [path.join(import.meta.dirname, '../orc.mjs'), 'open', '--json'], { cwd: g.at, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, ORC_NO_BROWSER: '1' } });
  let browser = null;
  try {
    const url = await new Promise((done, fail) => { let out = ''; c.stdout.on('data', (d) => { out += d; try { done(JSON.parse(out).url); } catch { /* not all yet */ } }); c.on('close', () => fail(Error(out))); });
    browser = await launch();
    const page = await browser.newPage({ viewport: { width: 320, height: 180 } }), said = [];
    page.on('console', (m) => said.push(m.text()));
    const x = () => page.evaluate(() => Number(window.mine.now.numbers.x)), begun = async (at = url) => { await page.goto(at); await page.waitForFunction(() => window.mine?.now && !document.querySelector('#loading'), null, { timeout: 60000 }); };
    const kept = () => page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('orc save')));
    await begun();
    assert.deepEqual(await kept(), []);
    await page.evaluate(() => { window.mine.holds = ['right']; });
    await page.waitForFunction(() => Number(window.mine.now.numbers.x) > 0.5);
    await page.evaluate(() => { window.mine.holds = []; });
    await page.waitForFunction(() => { const a = window.mine.now.numbers.x; return window.last === a || (window.last = a, false); }, null, { polling: 300 });
    const there = await x();
    // it leaves within the second in which nothing would have been written yet
    await begun();
    assert.equal(await x(), there);
    const with_seed = new URL(url); with_seed.searchParams.set('seed', '5');
    await begun(with_seed.href);
    assert.deepEqual([await x(), await page.evaluate(() => window.mine.saves.any)], [0, false], 'who names a seed gets that game');
    await begun();
    assert.equal(await x(), there, 'and it touched nothing');
    await page.evaluate(() => { window.mine.saves.forget(); });
    await begun();
    assert.equal(await x(), 0);
    await page.evaluate(() => localStorage.setItem('orc save Test square', 'no line'));
    await begun();
    assert.equal(await x(), 0, 'it begins all the same');
    assert.deepEqual(await kept(), [['orc save Test square (put aside)', 'no line']]);
    assert.ok(said.some((s) => /stopped over its own save/.test(s)), said.join('\n'));
  } finally { await browser?.close(); c.kill('SIGINT'); g.end(); }
});
