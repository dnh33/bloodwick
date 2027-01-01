// A game that fell begins again by itself and goes on from its save, and never for ever.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { Again, PAUSES, STEADY, TRIES, findCard, seen } from '../web/again.js';
import { makeLink } from '../web/link.js';
import { game } from './kit.mjs';
import { APART, interrupt } from './windows.mjs';

const past = (state = null) => ({ state, replaceState(s) { this.state = structuredClone(s); } });

test('twice in a row and not a third time, and a minute of play clears the count', () => {
  const entry = past({ own: 1 });
  assert.equal(new Again(entry).came, 'visit');
  assert.deepEqual(entry.state, { own: 1 }, 'a game that never falls leaves nothing');
  for (let n = 1; n <= TRIES; n++) {
    assert.equal(new Again(entry).fell('card'), true);
    const next = new Again(entry);
    assert.deepEqual([next.came, next.falls], ['card', n]);
    assert.equal(new Again(entry).came, 'visit', 'it is told once');
  }
  const last = new Again(entry);
  assert.equal(last.fell('card'), false);
  last.played(STEADY - 1);
  assert.equal(last.fell('card'), false);
  last.played(STEADY);
  assert.equal(last.fell('software'), true);
  assert.equal(new Again(entry).came, 'software');
  assert.equal(entry.state.own, 1, 'what the page itself keeps there stays');
});

test('where nobody can count it doesn\'t begin again, and nonsense in the count is none', () => {
  assert.equal(new Again({ state: null, replaceState() { throw Error('no'); } }).fell('card'), false);
  for (const orcAgain of [1, 'x', null, { falls: -9, came: 'x' }, { falls: 0.5 }]) { const a = new Again(past({ orcAgain })); assert.deepEqual([a.falls, a.came], [0, 'visit']); }
});

test('a card that is away for a moment is asked for again, and one that stays away is told', async () => {
  const device = {}, good = { features: new Set(['timestamp-query']), requestDevice: async (o) => { assert.deepEqual(o.requiredFeatures, ['timestamp-query']); return device; } };
  const gpu = (...answers) => ({ asked: 0, async requestAdapter() { const a = answers[Math.min(this.asked++, answers.length - 1)]; if (a instanceof Error) throw a; return a; } });
  const late = gpu(null, Error('gone'), { requestDevice: async () => { throw Error('just gone'); } }, good);
  assert.equal((await findCard(late, {}, [1, 1, 1])).device, device);
  assert.equal(late.asked, 4);
  const none = gpu(null);
  assert.equal(await findCard(none, {}, [1, 1]), null);
  assert.equal(none.asked, 3);
  await assert.rejects(findCard(gpu(Error('broken')), {}, [1]), /broken/);
  assert.equal(PAUSES.reduce((a, b) => a + b), 5000);
});

test('a page that nobody sees waits', async () => {
  const page = Object.assign(new EventTarget(), { hidden: true });
  let done = false;
  const waits = seen(page).then(() => { done = true; });
  page.dispatchEvent(new Event('visibilitychange'));
  await new Promise((r) => { setTimeout(r, 5); });
  assert.equal(done, false);
  page.hidden = false;
  page.dispatchEvent(new Event('visibilitychange'));
  await waits;
});

// --- the real page ---
const until = async (what, long = 20000) => { for (const from = Date.now(); Date.now() - from < long;) { if (await what()) return true; await new Promise((r) => { setTimeout(r, 50); }); } return false; };
async function serve(g) {
  const c = spawn(process.execPath, [path.join(import.meta.dirname, '../orc.mjs'), 'open', '--json'], { cwd: g.at, ...APART, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, ORC_NO_BROWSER: '1' } });
  let out = '';
  const over = new Promise((done) => { c.on('close', done); });
  const { url } = await new Promise((done, fail) => { c.stdout.on('data', (d) => { out += d; try { done(JSON.parse(out)); } catch { /* not all of it yet */ } }); over.then(() => fail(Error(out))); });
  return { url, end: () => { interrupt(c); return over; } };
}
const SAVES = `
@export("orc_save")
pub fn c_save(h: u64, mut out: [u8]) -> u32 {
    let g = std.hot.box_take<Game>(h)
    let text = if g.mark > 0 { "\${g.mark}" } else { "" }
    std.hot.box_put(h, move g)
    copy_out(mut out, text)
}
@export("orc_load")
pub fn c_load(h: u64, bytes: [u8]) -> u32 {
    let g = std.hot.box_take<Game>(h)
    let taken: u32 = 0
    if (try std.text.from_utf8_slice(bytes)) is .Ok(text) {
        let parsed: Option<u64> = try std.num.parse_u64(text.clone())
        if parsed is .Some(n) { g.mark = n.to_u32() ; taken = 1 }
    }
    std.hot.box_put(h, move g)
    taken
}
`;
/** Right counts up, and R is a crash. */
const faller = (saves) => game(({ swap }) => {
  swap('game/game.blood', '    pub got: u32 = 0\n', '    pub got: u32 = 0\n    pub mark: u32 = 0\n');
  swap('game/game.blood', 'if held & RIGHT != 0 { g.x += 0.0625 }', 'if held & RIGHT != 0 { g.mark += 1 }\n    if held != 0 && held & RIGHT == 0 { g.over = g.wants[7].len().to_u32() }');
  swap('game/web.blood', 'place ${g.x}', 'mark ${g.mark}');
  if (!saves) return;
  swap('game/game.blood', '{"name": "Test square",', '{"name": "Test square", "saves": "square", "link": true,');
  swap('game/web.blood', '\n    6\n}', `\n    6\n}\n${SAVES}`);
});
const mark = (page) => page.evaluate(() => (document.querySelector('#loading') || !document.querySelector('#stop').hidden ? NaN : Number(/mark (\d+)/.exec(document.querySelector('#words').innerText)?.[1] ?? NaN))).catch(() => NaN);
const text = (page, id) => page.locator(id).innerText().catch(() => '');
const walks = async (page, to) => { await page.keyboard.down('ArrowRight'); assert.ok(await until(async () => await mark(page) >= to), 'it goes on'); await page.keyboard.up('ArrowRight'); const at = await mark(page); assert.ok(await until(async () => await page.evaluate(() => Object.entries(localStorage).some(([k, v]) => /[ab]$/.test(k) && v.endsWith(`\n${/mark (\d+)/.exec(document.querySelector('#words').innerText)[1]}`)))), 'it is kept'); return Math.max(at, await mark(page)); };
/** As `orc publish` makes the page: without the word that somebody is making the game. */
const released = (page, url) => page.route((u) => u.href.split('?')[0] === url, async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace(/<meta name="orc-making"[^>]*>/, '') }); });
const played = async (page, url, link = url) => {
  await released(page, url);
  await page.goto(link);
  assert.ok(await until(async () => await mark(page) >= 0), await text(page, 'body'));
};
/** Presses until the page that is there now is gone. */
const crash = async (page) => {
  await page.evaluate(() => { window.before = true; });
  await page.keyboard.press('KeyR', { delay: 150 });
  assert.ok(await until(async () => await page.evaluate(() => !window.before || !document.querySelector('#stop').hidden).catch(() => false)));
};

test('a real page: a crash goes on from the last save, and one that comes again and again ends with a word and a button', async () => {
  const g = faller(true), browser = await launch(), o = await serve(g);
  try {
    const page = await browser.newPage({ viewport: { width: 420, height: 240 } });
    await played(page, o.url);
    assert.equal(await page.locator('#again').isVisible(), false);
    const at = await walks(page, 3);
    await crash(page);
    assert.ok(await until(async () => await mark(page) === at), `it goes on at ${at}: ${await text(page, 'body')}`);
    assert.match(await text(page, '#again'), /had stopped and goes on from your last save\.$/);
    await page.reload();
    assert.ok(await until(async () => await mark(page) === at));
    assert.equal(await page.locator('#again').isVisible(), false, 'somebody loaded it');
    await crash(page);
    assert.ok(await until(async () => await mark(page) === at), 'and once more');
    await crash(page);
    assert.match(await text(page, '#stop'), /The game stopped[\s\S]*twice in a row soon after your save[\s\S]*Start again/);
    assert.equal(await page.locator('#again').isVisible(), false, 'nothing says any more that it goes on');
    await page.getByRole('button', { name: 'Start again' }).click();
    assert.ok(await until(async () => await mark(page) === 0), 'without that save');
  } finally { await browser.close(); await o.end(); g.end(); }
});

test('a real page: a game without saves begins anew and says so, and whoever makes one reads why it fell', async () => {
  const g = faller(false), browser = await launch(), o = await serve(g);
  try {
    const page = await browser.newPage({ viewport: { width: 420, height: 240 } });
    await played(page, o.url);
    await crash(page);
    assert.ok(await until(async () => await mark(page) === 0), await text(page, 'body'));
    assert.match(await text(page, '#again'), /had stopped and has begun again\.$/);
    await crash(page);
    assert.ok(await until(async () => await mark(page) === 0), await text(page, 'body'));
    await crash(page);
    assert.match(await text(page, '#stop'), /The game stopped[\s\S]*Start again/);
    const maker = await browser.newPage({ viewport: { width: 420, height: 240 } });
    await maker.goto(o.url);
    assert.ok(await until(async () => await mark(maker) === 0));
    await crash(maker);
    assert.match(await text(maker, '#stop'), /The game stopped[\s\S]*Start again/);
  } finally { await browser.close(); await o.end(); g.end(); }
});

test('a real page: what fails in the very first step stays down at once, and a save that does it is put aside', async () => {
  const broken = faller(false), g = faller(true), browser = await launch();
  const first = (one, when) => { const at = one.file('game/game.blood'); fs.writeFileSync(at, fs.readFileSync(at, 'utf8').replace('    if held & RIGHT != 0 { g.mark += 1 }', `    if ${when} { g.over = g.wants[7].len().to_u32() }\n$&`)); };
  first(broken, 'g.mark == 0');
  first(g, 'g.mark == 77');
  const [o, p] = await Promise.all([serve(broken), serve(g)]);
  try {
    const page = await browser.newPage({ viewport: { width: 420, height: 240 } }), down = () => until(() => page.locator('#stop').isVisible().catch(() => false));
    let loads = 0;
    page.on('domcontentloaded', () => { loads += 1; });
    await released(page, o.url);
    await page.goto(o.url);
    assert.ok(await down());
    assert.match(await text(page, '#stop'), /may not help/);
    assert.equal(loads, 1);
    await released(page, p.url);
    await page.route(`${p.url}empty`, (r) => r.fulfill({ contentType: 'text/html', body: '' }));
    await page.goto(`${p.url}empty`);
    await page.evaluate(() => { localStorage.setItem('orc save square', '77'); });
    loads = 0;
    await page.goto(p.url);
    assert.ok(await down());
    assert.match(await text(page, '#stop'), /twice in a row soon after your save/);
    assert.equal(loads, 2);
    await page.getByRole('button', { name: 'Start again' }).click();
    assert.ok(await until(async () => await mark(page) === 0), await text(page, 'body'));
  } finally { await browser.close(); await Promise.all([o.end(), p.end()]); broken.end(); g.end(); }
});

test('a real page: the browser\'s graphics process dies, and the game goes on from its save', async () => {
  const g = faller(true), browser = await launch(), o = await serve(g);
  try {
    const page = await browser.newPage({ viewport: { width: 420, height: 240 } });
    await played(page, o.url);
    const at = await walks(page, 3);
    await page.evaluate(() => { window.before = true; });
    await (await browser.newBrowserCDPSession()).send('Browser.crashGpuProcess');
    assert.ok(await until(async () => !await page.evaluate(() => window.before).catch(() => true)), await text(page, 'body'));
    assert.ok(await until(async () => await mark(page) === at), `it goes on at ${at}: ${await text(page, 'body')}`);
    assert.match(await text(page, '#again'), /goes on from your last save/);
  } finally { await browser.close(); await o.end(); g.end(); }
});

test('a real page: somebody else\'s progress out of a link is gone after a crash, so the page says so and waits', async () => {
  const g = faller(true), browser = await launch(), o = await serve(g);
  try {
    const page = await browser.newPage({ viewport: { width: 420, height: 240 } }), looks = page.getByRole('button', { name: 'Look at it' });
    page.on('domcontentloaded', () => looks.click().catch(() => {}));
    await played(page, o.url, await makeLink('square', '7', o.url));
    assert.equal(await mark(page), 7);
    await crash(page);
    assert.match(await text(page, '#stop'), /somebody’s progress: open their link again[\s\S]*Start again/);
  } finally { await browser.close(); await o.end(); g.end(); }
});

test('a real page: a scene in a page begins again in its frame, and the page around it stays', async () => {
  const g = faller(true), browser = await launch(), o = await serve(g);
  try {
    const page = await browser.newPage({ viewport: { width: 420, height: 400 } }), events = [];
    await page.exposeFunction('tells', (x) => { events.push(x); });
    await page.route(`${o.url}blog`, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><script>for (const what of ["ready", "failed"]) addEventListener(what, () => tells(what), true);</script><script type="module" src="embed.js"></script><orc-scene src="./"><b>cover</b></orc-scene>' }));
    await released(page, o.url);
    await page.goto(`${o.url}blog`);
    const ready = (n) => until(async () => events.filter((e) => e === 'ready').length === n, 60000);
    assert.ok(await ready(1));
    await page.locator('orc-scene').click();
    await page.keyboard.press('KeyR', { delay: 150 });
    assert.ok(await ready(2), events.join());
    assert.deepEqual(events, ['ready', 'ready'], 'and it never failed');
    assert.equal(page.url(), `${o.url}blog`);
  } finally { await browser.close(); await o.end(); g.end(); }
});
