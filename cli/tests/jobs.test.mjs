// What finished jobs leave in a game: large pictures have to reach the graphics card before they fill the game's memory.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { Game, WAITING } from '../web/game.js';
import { Host } from '../web/host.js';
import { game as folder } from './kit.mjs';

/** A game whose module only keeps what it is given, until `orc_clear`. */
function game() {
  const g = Object.create(Game.prototype), held = [];
  g.i = {
    send: (name, bytes) => { assert.equal(name, 'orc_job_done'); held.push(bytes.length); },
    receive: (name) => { assert.equal(name, 'orc_commands'); return new Uint8Array([held.length]); },
    call: (name) => { if (name === 'orc_commands') return 0; assert.equal(name, 'orc_clear'); held.length = 0; },
    slim: () => {},
  };
  return { g, waits: () => held.reduce((n, b) => n + b, 0) };
}
const picture = { length: WAITING / 4 };

test('many large pictures go to the card while the game still loads', () => {
  const { g, waits } = game(), flushed = [];
  g.flush = (stream) => flushed.push(stream[0]);
  for (let i = 0; i < 10; i++) { g.jobDone(picture); assert.ok(waits() < WAITING, `${waits()} bytes wait`); }
  assert.deepEqual(flushed, [4, 4]);
  assert.equal(waits(), 2 * picture.length, 'the rest waits for the first picture');
});

test('with no card and nobody who looks they are let go', () => {
  const { g, waits } = game();
  g.drops = true;
  for (let i = 0; i < 10; i++) g.jobDone(picture);
  assert.equal(waits(), 2 * picture.length);
});

test('without a card they stay where they are', () => {
  const { g, waits } = game();
  for (let i = 0; i < 5; i++) g.jobDone(picture);
  assert.equal(waits(), 5 * picture.length);
});

/** The test game with four jobs whose results are 100 MB together, so that they reach the card while it loads. The first one
 *  makes a buffer with the number `made`. */
const heavy = (made) => folder(({ swap }) => {
  swap('game/game.blood', '    pub got: u32 = 0\n', '    pub got: u32 = 0\n    pub asked: u32 = 0\n    pub jobs: u32 = 0\n');
  swap('game/web.blood', '@export("orc_words")', `@export("orc_job")
pub fn c_job(h: u64, mut out: [u8]) -> u32 {
    let g = std.hot.box_take<Game>(h)
    let n = 0u32
    if g.asked < 4 { n = copy_out(mut out, "work"); g.asked += 1 }
    std.hot.box_put(h, move g)
    n
}
@export("orc_run_job")
pub fn c_run_job(_job: [u8], mut _out: [u8]) -> u32 { 25000000 }
@export("orc_job_done")
pub fn c_job_done(h: u64, _result: [u8]) {
    let g = std.hot.box_take<Game>(h)
    if g.jobs == 0 { for word in [1u32, 3, ${made}, 16, 0x40] { g.out.push_u32_le(word) } }
    g.jobs += 1
    std.hot.box_put(h, move g)
}
@export("orc_words")`);
});

test('a strip of a play begins anew on an empty card', async () => {
  const g = heavy(50);
  try {
    const { code, json } = await g.orc('see', 'win', '--strip', '2', '--size', '160x90', '--json');
    assert.equal(code, 0, JSON.stringify(json.problems));
    assert.equal(json.pictures, 2);
  } finally { g.end(); }
});

test('commands that make no sense stop the page while it loads, too', async () => {
  const g = heavy(0), browser = await launch(), o = spawn(process.execPath, [path.join(import.meta.dirname, '../orc.mjs'), 'open', '--json'], { cwd: g.at, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, ORC_NO_BROWSER: '1' } });
  const over = new Promise((done) => { o.on('close', done); });
  try {
    let said = '';
    const url = await new Promise((done, fail) => { o.stdout.on('data', (d) => { said += d; try { done(JSON.parse(said).url); } catch { /* not all of it yet */ } }); over.then(() => fail(Error(`it ended: ${said}`))); });
    const page = await browser.newPage();
    await page.goto(url);
    await page.locator('#stop').waitFor({ timeout: 20000 });
    assert.match(await page.locator('#stop').innerText(), /The game stopped[\s\S]*the object number 0 is out of range/);
  } finally { await browser.close(); o.kill(); await over; g.end(); }
});

/** A host on a card that makes a pipeline only when it is told to, and says in which way it was asked. */
function host() {
  const h = Object.create(Host.prototype), asked = [], waits = [];
  h.aside = null;
  h.device = {
    createRenderPipeline: (d) => { asked.push(`now ${d}`); return `${d} at once`; },
    createRenderPipelineAsync: (d) => { asked.push(`aside ${d}`); return new Promise((done, fails) => { waits.push({ done: () => done(`${d} aside`), fails: () => fails(Error('no')) }); }); },
  };
  return { h, asked, waits };
}

test('behind the loading page pipelines are made side by side, and it waits for all of them', async () => {
  const { h, asked, waits } = host();
  h.sideBySide(true);
  const all = ['a', 'b', 'c'].map((d) => h.making(d));
  assert.deepEqual(asked, ['aside a', 'aside b', 'aside c'], 'none waits for another');
  assert.deepEqual(all.map((o) => o.pipeline), [null, null, null]);
  let there = false;
  const ready = h.ready().then(() => { there = true; });
  waits[0].done(); waits[2].done();
  await new Promise((done) => { setTimeout(done, 5); });
  assert.equal(there, false, 'one is still to come');
  // the one that can't be made is asked for in the usual way, which tells its fault
  waits[1].fails();
  await ready;
  assert.deepEqual(all.map((o) => o.pipeline), ['a aside', 'b at once', 'c aside']);
  assert.equal(asked.at(-1), 'now b');
});

test('a pipeline that was made meanwhile is not taken away, and in play they are made as they are asked for', async () => {
  const { h, asked, waits } = host();
  h.sideBySide(true);
  const o = h.making('a');
  o.pipeline = 'drawn with already';
  waits[0].done();
  await h.ready();
  assert.equal(o.pipeline, 'drawn with already');
  h.sideBySide(false);
  assert.equal(h.making('b').pipeline, 'b at once');
  assert.deepEqual(asked, ['aside a', 'now b']);
  await h.ready();
});

test('what comes while the game goes on and isn\'t drawn with is made behind it, one after the other', async () => {
  const { h, asked, waits } = host(), soon = () => new Promise((done) => { setTimeout(done, 5); });
  h.runId = 0;
  const all = ['a', 'b', 'c'].map((d) => ({ asked: d, pipeline: null }));
  for (const o of all) h.makeBehind(o);
  await soon();
  assert.deepEqual(asked, ['aside a'], 'the second waits for the first');
  // a picture needs the second before its turn: it is not asked for again
  all[1].pipeline = 'b at once';
  waits[0].done();
  await soon();
  assert.deepEqual(asked, ['aside a', 'aside c']);
  // one that can't be made is asked for in the usual way, which tells its fault
  waits[1].fails();
  await h.behind;
  assert.deepEqual([all.map((o) => o.pipeline), asked.at(-1)], [['a aside', 'b at once', 'c at once'], 'now c']);
  // not even that way: the ones after it come all the same
  const make = h.device.createRenderPipeline, [bad, good] = ['bad', 'good'].map((d) => ({ asked: d, pipeline: null }));
  h.device.createRenderPipeline = () => { throw Error('no such thing'); };
  h.makeBehind(bad);
  h.makeBehind(good);
  await soon();
  waits[2].fails();
  await soon();
  waits[3].done();
  await h.behind;
  assert.deepEqual([bad.pipeline, good.pipeline], [null, 'good aside']);
  h.device.createRenderPipeline = make;
  // a new game on the same card wants nothing of the old one
  const old = { asked: 'old', pipeline: null };
  h.makeBehind(old);
  h.runId += 1;
  await h.behind;
  assert.deepEqual([old.pipeline, asked.length], [null, 5]);
});

test('a program that isn\'t there yet is stood in for as its shader says, and no picture waits for it', async () => {
  const { h, asked, waits } = host(), one = (id, pipeline = null) => { const o = { kind: 'pipeline', asked: id, pipeline, which: { pipeline: id } }; h.objects.set(id, o); return o; };
  Object.assign(h, { runId: 0, late: [], objects: new Map(), until: new Map(), named: new Set(), looking: [], goes: true });
  h.device.createShaderModule = () => ({ getCompilationInfo: async () => ({ messages: [] }) });
  // 30 is frost with marks: 20 marks alone, 3 frost alone, 2 neither
  h.shader(1, '// until 30 is made: 20 unless 3\n// until 30 is made: 3 or 2 without 7 8 unless 20\n// until 40 is made: nothing\nfn vs() {}\n// until 50 is made: 2\n');
  assert.deepEqual([[...h.named], h.until.has(50)], [[7, 8], false], 'only the first lines say it, for a game may write the rest');
  one(2, 'plain');
  const marks = one(20), frost = one(3);
  const by = () => h.instead(one(30), 30);
  assert.deepEqual(by(), { pipeline: 'plain', without: [7, 8] });
  marks.pipeline = 'marks';
  assert.deepEqual(by(), { pipeline: 'marks', without: [] }, 'the frost is what is new');
  frost.pipeline = 'frost';
  assert.equal(by(), null, 'a thing may have been either: the picture waits rather than lose the frost or the marks');
  marks.pipeline = null;
  assert.deepEqual(by(), { pipeline: 'frost', without: [7, 8] }, 'the marks are what is new');
  const both = one(30), blood = one(40);
  h.makeBehind(one(70));
  h.makeBehind(both);
  await Promise.resolve();
  for (const o of [both, blood, both]) h.wants(o);
  marks.pipeline = 'marks';
  assert.deepEqual([h.instead(both, 30).pipeline, h.instead(blood, 40).pipeline, h.instead(one(60), 60)], ['frost', null, null], 'it stays the same one');
  assert.deepEqual([...asked].sort(), ['aside 30', 'aside 40', 'aside 70'], 'each is asked for once, and what is wanted doesn\'t wait for its turn');
  assert.deepEqual(h.late.map((l) => [l.pipeline, l.meanwhile]), [[30, 'like another'], [40, 'left out']]);
  h.goes = false;
  assert.equal(h.told(both).meanwhile, undefined, 'a browser that waits says nothing else');
  for (const w of waits) w.done();
  await h.behind;
  assert.deepEqual([both.pipeline, blood.pipeline, asked.length], ['30 aside', '40 aside', 3]);
});
