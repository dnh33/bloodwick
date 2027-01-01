// The largest drawing program is there up to three times: for things, for glass, and for the small pictures of a room's mirror. A game that opens
// without glass and without a room waits for the first alone. The other two are made while it goes on, one after the other, and glass and a room
// that come then find them there. A game that opens with both has all three before its loading page goes.
// And what comes by surprise, such as frost, holds no picture up: until its program is there the thing is drawn without it.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { block, glb } from './glb.mjs';

const ORC = path.join(import.meta.dirname, '../orc.mjs');
// Space goes inside, where there is a room and a pane of glass, and so does step `after`.
const GAME = (inside, after = 0) => `namespace game
pub struct Play { inside: bool, steps: u32 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Opening").model("pane.glb").action("in", ["Space"]) }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play { inside: ${inside}, steps: 0 } }
    fn step(mut g: Self, i: kit.Input, mut _s: kit.Sound) { g.steps += 1 ; if i.pressed(0) || g.steps == ${after} { g.inside = true } }
    fn draw(g: Self, mut p: kit.Picture) {
        p.camera = kit.camera(kit.vec3(0.0, 1.5, 3.0), kit.vec3(0.0, 0.8, 0.0), 50.0)
        p.sun = kit.vec3(0.3, 0.6, 0.8)
        p.box(kit.vec3(0.0, -0.1, 0.0), kit.vec3(8.0, 0.2, 8.0), kit.rgb(0x605040))
        p.box(kit.vec3(0.0, 0.5, -1.0), kit.vec3(1.0, 1.0, 1.0), kit.rgb(0xB04030))
        if g.inside {
            p.room = .Some(kit.Room { low: kit.vec3(-4.0, 0.0, -4.0), high: kit.vec3(4.0, 3.0, 4.0), middle: kit.vec3(0.0, 1.5, 0.0) })
            p.lamps.push(kit.Lamp { at: kit.vec3(1.0, 2.0, 1.0), reach: 8.0, color: kit.rgb(0xFFE0B0), bright: 4.0 })
            p.add(kit.Thing { shape: .Model(0), at: kit.vec3(0.0, 0.0, 0.6) })
        }
        p.words.text(.TopLeft, 2.0, 2.0, 5.0, kit.rgb(0xFFFFFF), if g.inside { "inside" } else { "outside" })
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(g: Self, mut n: kit.Numbers) { n.count("inside", if g.inside { 1 } else { 0 }) }
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
let at, browser;
before(async () => {
  at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-opening-'));
  assert.equal(spawnSync(process.execPath, [ORC, 'new', path.join(at, 'from'), '--from', 'space']).status, 0);
  browser = await launch();
});
after(async () => { await browser?.close(); fs.rmSync(at, { recursive: true, force: true }); });

function made(name, text) {
  const from = path.join(at, 'from'), to = path.join(at, name);
  for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
  fs.writeFileSync(path.join(to, 'assets/pane.glb'), glb([block([-0.5, 0, -0.02], [0.5, 1.2, 0.02], { colour: [0.6, 0.9, 1, 0.3] })], (json) => { json.materials[0].alphaMode = 'BLEND'; }));
  fs.writeFileSync(path.join(to, 'game/game.blood'), text);
  return to;
}
/** Opens the game as a player does and notes when each copy of the large program was asked for and when it was there. */
async function opened(name, inside, look, userAgent, text = GAME(inside)) {
  const to = made(name, text);
  const server = spawn(process.execPath, [ORC, 'open', '--json'], { cwd: to, env: { ...process.env, ORC_NO_BROWSER: '1' } });
  const page = await browser.newPage({ viewport: { width: 320, height: 180 }, userAgent }), wrong = [];
  try {
    const url = await new Promise((done, fails) => { let said = ''; server.stdout.on('data', (d) => { said += d; const u = /http:\/\/127\.0\.0\.1:\d+[^\s"]*/.exec(said); if (u) done(u[0]); }); server.on('exit', () => fails(new Error(said))); });
    page.on('pageerror', (e) => wrong.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') wrong.push(m.text()); });
    await page.addInitScript(() => {
      const card = GPUDevice.prototype, shader = card.createShaderModule, texts = new WeakMap(), large = window.large = [];
      card.createShaderModule = function (d) { const m = shader.call(this, d); texts.set(m, d.code); return m; };
      for (const how of ['createRenderPipeline', 'createRenderPipelineAsync']) {
        const make = card[how];
        card[how] = function (d) {
          const text = d.fragment && texts.get(d.fragment.module), made = make.call(this, d);
          if (!text?.includes('fn made_of(') || !text.includes('const THIN = false;')) return made;
          // `open`: the loading page was gone by then
          const one = { glass: !!d.fragment.targets[0].blend, waits: how === 'createRenderPipeline', open: !!window.orcLate, from: performance.now(), to: null };
          large.push(one);
          if (one.waits) one.to = performance.now(); else made.then(() => { one.to = performance.now(); });
          return made;
        };
      }
    });
    await page.goto(url);
    await page.waitForFunction(() => window.orcLate, null, { timeout: 120000, polling: 100 });
    await look(page);
    assert.equal(await page.locator('#stopped').isVisible(), false);
    assert.deepEqual(wrong, []);
  } finally { await page.close(); server.kill(); }
}

test('a game that opens without glass and without a room waits for one large program, and finds the others when they come', () => opened('outside', false, async (page) => {
  await page.waitForFunction(() => window.large.length === 3 && window.large.every((x) => x.to), null, { timeout: 120000, polling: 100 });
  const [things, second, third] = await page.evaluate(() => window.large);
  assert.deepEqual([things.open, things.glass, second.open, third.open], [false, false, true, true]);
  assert.deepEqual([second.glass, third.glass].sort(), [false, true]);
  assert.deepEqual([second.waits, third.waits], [false, false], 'no picture waits for them');
  assert.ok(third.from >= second.to, `the third was asked for at ${third.from}, the second was there at ${second.to}`);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => document.querySelector('#words').textContent.includes('inside'), null, { timeout: 60000, polling: 100 });
  await page.keyboard.up('Space');
  const [many, late] = await page.evaluate(() => [window.large.length, window.orcLate]);
  // the lamp may bring programs of its own, but none of these
  assert.equal(many, 3, 'nothing is made again for the glass and the room');
  assert.deepEqual(late, []);
}));

test('a game that opens with glass and a room has all three before it begins', () => opened('inside', true, async (page) => {
  const all = await page.evaluate(() => window.large);
  assert.deepEqual([all.length, all.filter((x) => x.glass).length, all.some((x) => x.open || x.waits)], [3, 1, false], JSON.stringify(all));
}));

test('a browser that stands still for each program has them all before the game begins', () => opened('other', false, async (page) => {
  await page.waitForTimeout(1000);
  const all = await page.evaluate(() => window.large);
  assert.deepEqual([all.length, all.some((x) => x.open)], [3, false], JSON.stringify(all));
}, 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0'));

test('orc see --late tells of glass and a room that come before their programs can be there', () => {
  const to = made('soon', GAME(false, 30)), see = (at) => { const r = spawnSync(process.execPath, [ORC, 'see', '--late', '--at', at, '--size', '160x90', '--json'], { cwd: to, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } }); return { code: r.status, ...JSON.parse(r.stdout) }; };
  const soon = see('1s'), later = see('25s');
  assert.deepEqual([soon.code, soon.late.map((m) => [m.behind, m.meanwhile ?? 'waits']).sort()], [1, [[true, 'left out'], [true, 'waits']]], 'glass is left out, but without its mirror a room would be dark: ' + JSON.stringify(soon));
  assert.deepEqual([later.code, later.late], [0, []], JSON.stringify(later));
});

// Space brings frost on a box that was there before.
const FROST = (about = '', at) => GAME(false, at).replace('.model("pane.glb")', () => `.model("pane.glb")${about}`).replace(/if g\.inside \{\n[\s\S]*?\n {8}\}\n/, 'p.add(kit.Thing { shape: .Box, at: kit.vec3(1.2, 0.5, 0.0), size: kit.vec3(0.8, 0.8, 0.8), color: kit.rgb(0x4060B0), frost: if g.inside { 0.9f32 } else { 0.0 } })\n')
  .replace('    fn state(', () => '    fn draw_place(_g: Self, name: str, mut p: kit.Picture) { p.add(kit.Thing { shape: .Box, at: kit.Vec3 {}, frost: if name == "wet" { 0.0f32 } else { 0.9 }, coat: if name == "wet" { 1.0f32 } else { 0.0 } }) }\n    fn state(');

test('orc see --late tells of frost that a player sees too late', () => {
  const to = made('unseen', FROST('', 30)), r = spawnSync(process.execPath, [ORC, 'see', '--late', '--at', '1s', '--size', '160x90', '--json'], { cwd: to, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } }), { late, problems } = JSON.parse(r.stdout);
  assert.deepEqual([r.status, late.some((m) => !m.behind && m.meanwhile === 'like another')], [1, true], r.stdout);
  assert.match(problems.map((p) => p.what).join('\n'), /an effect is missing meanwhile/);
});

test('frost that comes by surprise is first left away, no picture waits for its program, and then it is there', () => opened('surprise', false, async (page) => {
  await page.waitForFunction(() => window.large.every((x) => x.to), null, { timeout: 120000, polling: 100 });
  const before = await page.evaluate(() => window.large.length);
  await page.keyboard.down('Space');
  await page.waitForFunction((n) => window.large.length >= n + 1, before, { timeout: 60000, polling: 50 });
  await page.keyboard.up('Space');
  await page.waitForFunction(() => window.large.every((x) => x.to), null, { timeout: 120000, polling: 100 });
  const [all, late] = await page.evaluate(() => [window.large, window.orcLate]);
  assert.deepEqual(all.filter((x) => x.waits), [], 'no picture waited');
  assert.ok(late.length && late.every((l) => l.meanwhile === 'like another'), JSON.stringify(late));
}, undefined, FROST()));

test('the programs of a part that comes later are made beside the game, and hold the opening up for nothing', () => opened('ahead', false, async (page) => {
  const first = await page.evaluate(() => window.large.filter((x) => !x.open).length);
  assert.equal(first, 1, 'only what the first picture needs');
  await page.waitForFunction(() => window.large.length >= 5 && window.large.every((x) => x.to), null, { timeout: 120000, polling: 100 });
  await page.keyboard.down('Space');
  await page.waitForFunction(() => document.querySelector('#words').textContent.includes('inside'), null, { timeout: 60000, polling: 100 });
  await page.keyboard.up('Space');
  assert.deepEqual(await page.evaluate(() => [window.large.filter((x) => x.waits), window.orcLate]), [[], []], 'the frost finds its program there');
}, undefined, FROST('.later("cold", ["pane.glb"]).place("cold")')));

test('a browser that stands still for each program has those of all later parts, too, before the game begins', () => opened('all-first', false, async (page) => {
  // things, glass, the mirror of a room, frost and frosted glass, a wet layer
  await page.waitForTimeout(2000);
  const all = await page.evaluate(() => window.large);
  assert.deepEqual([all.length, all.filter((x) => x.open).length], [6, 0], JSON.stringify(all));
}, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', FROST('.later("cold", ["pane.glb"]).place("cold").later("wet", ["pane.glb"]).place("wet")')));
