// An effect that comes by surprise, while its drawing program isn't there yet: everything has to look as it did before, and no picture may wait.
// Here those programs are held back for as long as it takes to look.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { launch } from '../lib/browser.mjs';

const ORC = path.join(import.meta.dirname, '../orc.mjs'), STRIDER = path.join(import.meta.dirname, '../../figure/files/strider.glb');
// Each key brings one effect that stays. Nothing moves, so two pictures of the same things are alike.
const GAME = `namespace game
pub struct Play { men: Vec<kit.Actor>, worn: kit.Worn, mark: bool, frost: bool, wet: bool }
impl kit.Game for Play {
    fn figures() -> Vec<str> { ["strider.glb"] }
    fn about() -> kit.About { kit.about("Meanwhile").action("wound", ["KeyQ"]).action("wear", ["KeyW"]).action("mark", ["KeyE"]).action("frost", ["KeyR"]).action("wet", ["KeyT"]).action("cut", ["KeyY"]) }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self {
        let men: Vec<kit.Actor> = [kit.actor("strider.glb", 1.8, kit.vec3(-0.9, 0.0, 0.0)), kit.actor("strider.glb", 1.8, kit.vec3(0.2, 0.0, 0.0))]
        men[0].color = kit.rgb(0x60A0FF)
        men[1].color = kit.rgb(0xFFA050)
        Play { men, worn: kit.Worn {}, mark: false, frost: false, wet: false }
    }
    fn step(mut g: Self, i: kit.Input, mut _s: kit.Sound) {
        if i.pressed(0) { g.men[1].mark(kit.BodyMark { joint: "neck", mark: kit.Mark { at: kit.Vec3 {}, wide: 0.5, high: 0.5, deep: 0.5 } }) }
        if i.pressed(1) { g.worn.mark(kit.Mark { at: kit.vec3(0.0, 0.0, 0.4), wide: 0.6, high: 0.6 }, 0.0, 0.0) }
        if i.pressed(2) { g.mark = true }
        if i.pressed(3) { g.frost = true }
        if i.pressed(4) { g.wet = true }
        if i.pressed(5) { g.men[0].cut(kit.Cut { joint: "elbow.R", out: kit.vec3(0.0, -1.0, 0.0), flesh: .Forearm }) }
    }
    fn draw(g: Self, mut p: kit.Picture) {
        // from above, for the clouds move
        p.camera = kit.camera(kit.vec3(0.3, 3.2, 3.6), kit.vec3(0.3, 0.75, 0.0), 42.0)
        p.sun = kit.vec3(0.3, 0.6, 0.8)
        p.box(kit.vec3(0.0, -0.1, 0.0), kit.vec3(40.0, 0.2, 40.0), kit.rgb(0x807060))
        p.add_worn(kit.Thing { shape: .Cylinder, at: kit.vec3(1.4, 0.4, 0.0), size: kit.vec3(0.8, 0.8, 0.8), color: kit.rgb(0x40A040) }, g.worn)
        p.add(kit.Thing { shape: .Box, at: kit.vec3(1.4, 1.1, 0.0), size: kit.vec3(0.5, 0.5, 0.5), color: kit.rgb(0xB04030), frost: if g.frost { 0.9f32 } else { 0.0 }, coat: if g.wet { 1.0f32 } else { 0.0 } })
        if g.mark { p.mark(kit.Mark { at: kit.vec3(-0.3, 0.0, 1.2), turn: kit.facing(kit.UP), wide: 0.9, high: 0.9 }) }
        for m in g.men { p.actor(m) }
    }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(_g: Self, mut _n: kit.Numbers) {}
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
let at, browser, server, page;
const wrong = [];
before(async () => {
  at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-meanwhile-'));
  const to = path.join(at, 'game'), from = path.join(at, 'from');
  assert.equal(spawnSync(process.execPath, [ORC, 'new', from, '--from', 'space']).status, 0);
  for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
  fs.copyFileSync(STRIDER, path.join(to, 'assets/strider.glb'));
  fs.writeFileSync(path.join(to, 'game/game.blood'), GAME);
  browser = await launch();
  server = spawn(process.execPath, [ORC, 'open', '--json'], { cwd: to, env: { ...process.env, ORC_NO_BROWSER: '1' } });
  const url = await new Promise((done, fails) => { let said = ''; server.stdout.on('data', (d) => { said += d; const u = /http:\/\/127\.0\.0\.1:\d+[^\s"]*/.exec(said); if (u) done(u[0]); }); server.on('exit', () => fails(new Error(said))); });
  page = await browser.newPage({ viewport: { width: 320, height: 180 } });
  page.on('pageerror', (e) => wrong.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') wrong.push(m.text()); });
  await page.addInitScript(() => {
    const card = GPUDevice.prototype, later = card.createRenderPipelineAsync, now = card.createRenderPipeline, shader = card.createShaderModule, run = GPUQueue.prototype.submit, texts = new WeakMap();
    Object.assign(window, { held: null, stood: 0, busy: 0, pictures: 0 });
    card.createShaderModule = function (d) { const m = shader.call(this, d); texts.set(m, d.code); return m; };
    card.createRenderPipelineAsync = function (d) {
      window.busy += 1;
      const go = () => later.call(this, d).finally(() => { window.busy -= 1; });
      return window.held ? new Promise((done) => { window.held.push(done); }).then(go) : go();
    };
    // only the large ones take a card long
    card.createRenderPipeline = function (d) { if (window.held && d.fragment && texts.get(d.fragment.module).length > 40000) window.stood += 1; return now.call(this, d); };
    GPUQueue.prototype.submit = function (...a) { window.pictures += 1; return run.apply(this, a); };
  });
  await page.goto(url);
  await page.waitForFunction(() => window.orcLate, null, { timeout: 120000, polling: 100 });
  await settled();
});
after(async () => { await browser?.close(); server?.kill(); fs.rmSync(at, { recursive: true, force: true }); });

const pictures = async (n) => { const from = await page.evaluate(() => window.pictures); await page.waitForFunction((to) => window.pictures >= to, from + n, { timeout: 120000, polling: 50 }); };
/** All programs are there, and the light has come together over some pictures. */
const settled = async () => { await pictures(3); await page.waitForFunction(() => !window.busy, null, { timeout: 120000, polling: 50 }); await pictures(10); };
const shot = async (name) => { const b = await page.screenshot(); if (process.env.ORC_KEEP) fs.writeFileSync(`${process.env.ORC_KEEP}-${name}.png`, b); return b.toString('base64'); };
/** How far the two pictures are from each other where they differ most, 0 to 255, in 48 by 27 squares: their edges are never quite still. */
const apart = (a, b) => page.evaluate(async (two) => {
  const [x, y] = await Promise.all(two.map(async (b64) => { const i = new Image(); i.src = `data:image/png;base64,${b64}`; await i.decode(); const c = new OffscreenCanvas(48, 27), to = c.getContext('2d'); to.imageSmoothingQuality = 'high'; to.drawImage(i, 0, 0, 48, 27); return to.getImageData(0, 0, 48, 27).data; }));
  return x.reduce((most, v, i) => Math.max(most, Math.abs(v - y[i])), 0);
}, [a, b]);

for (const [key, what, many] of [['q', 'a first wound on one of two figures', 1], ['w', 'a first mark that a thing wears', 1], ['e', 'a first mark on the ground outdoors', 1], ['t', 'a wet layer where marks are', 1], ['r', 'frost on what is wet, where marks are', 1], ['y', 'a first cut', 1]]) {
  test(`${what} changes nothing until its program is there, and no picture waits for it`, async () => {
    const was = await shot(`${key}-1-before`);
    const said = await page.evaluate(() => { window.held = []; window.stood = 0; return window.orcLate.length; });
    await page.keyboard.down(key);
    await page.waitForFunction((n) => window.held.length >= n, many, { timeout: 60000, polling: 50 });
    await page.keyboard.up(key);
    await pictures(10);
    const meanwhile = await shot(`${key}-2-meanwhile`), late = await page.evaluate((n) => window.orcLate.slice(n), said);
    assert.equal(await page.evaluate(() => window.stood), 0, 'a picture waited');
    await page.evaluate(() => { for (const go of window.held) go(); window.held = null; });
    await settled();
    const then = await shot(`${key}-3-then`), [still, comes] = [await apart(was, meanwhile), await apart(was, then)];
    if (process.env.ORC_KEEP) console.log(key, { still, comes, late });
    assert.ok(late.length && late.every((l) => l.meanwhile || l.characters < 40000), JSON.stringify(late));
    // what comes off is off at once, with plain flesh where it was
    if (key === 'y') { const after = await apart(meanwhile, then); assert.ok(still >= 25 && after <= 40, `the arm is off at once (${still}), and its flesh a little plainer (${after})`); return; }
    assert.ok(still <= 12, `the picture changed by ${still} before the program was there`);
    assert.ok(comes >= 18, `the effect is to be seen in the end: ${comes}`);
    assert.deepEqual(wrong, []);
  });
}
