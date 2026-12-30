// A game names two places (`.place` in `about`, `draw_place`), each with something that needs a drawing program of its own. Then no program is made
// after the loading page is gone, in `orc see --late` and on the page as a player has it. Without the names some are.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { launch } from '../lib/browser.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
// The start is a floor and a box. After half a second one is in the cellar, frost on the box; after a second in the chapel, with a polished floor.
const GAME = (names) => `namespace game
pub struct Play { steps: u64 }
fn shows(mut p: kit.Picture, where: u32) {
    p.camera = kit.camera(kit.vec3(0.0, 1.5, 4.0), kit.vec3(0.0, 0.5, 0.0), 50.0)
    p.sun = kit.vec3(0.3, 0.6, 0.8)
    p.box(kit.vec3(0.0, -0.1, 0.0), kit.vec3(8.0, 0.2, 8.0), kit.rgb(0x605040))
    p.add(kit.Thing { shape: .Box, at: kit.vec3(0.0, 0.5, 0.0), color: kit.rgb(0x8090A0), frost: if where == 1 { 0.8 } else { 0.0 } })
    if where == 2 { p.polish = .Some(kit.Polish { level: 0.0 }) }
    p.words.text(.TopLeft, 2.0, 2.0, 5.0, kit.rgb(0xFFFFFF), if where == 2 { "chapel" } else if where == 1 { "cellar" } else { "start" })
}
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Places")${names} }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play { steps: 0 } }
    fn step(mut g: Self, _i: kit.Input, mut _s: kit.Sound) { g.steps += 1 }
    fn draw(g: Self, mut p: kit.Picture) { shows(mut p, if g.steps >= 60 { 2 } else if g.steps >= 30 { 1 } else { 0 }) }
    fn draw_place(_g: Self, name: str, mut p: kit.Picture) { shows(mut p, if name == "cellar" { 1 } else { 2 }) }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(g: Self, mut n: kit.Numbers) { n.count("steps", g.steps.to_i64()) }
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
const NAMED = '.place("cellar").place("chapel")';
const env = { ...process.env, ORC_WARM: '2' };

test('a game that names its places makes no drawing program after loading', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-places-')), from = path.join(at, 'from'), to = path.join(at, 'places');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env });
  const see = (names, how = ['--at', '0.75s', '--at', '1.25s']) => { fs.writeFileSync(path.join(to, 'game/game.blood'), GAME(names)); const r = orc(to, 'see', '--late', ...how, '--size', '320x180', '--json'); return { code: r.status, ...JSON.parse(r.stdout) }; };
  let server = null, browser = null;
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));

    // The page as a player has it: programs are made side by side behind the loading page there, and nothing waits for one that isn't there yet.
    const onPage = async (names) => {
      fs.writeFileSync(path.join(to, 'game/game.blood'), GAME(names));
      server = spawn(process.execPath, [ORC, 'open', '--json'], { cwd: to, env });
      const url = await new Promise((done, fails) => { let said = ''; server.stdout.on('data', (d) => { said += d; const u = /http:\/\/127\.0\.0\.1:\d+[^\s"]*/.exec(said); if (u) done(u[0]); }); server.on('exit', () => fails(new Error(said))); });
      const page = await browser.newPage({ viewport: { width: 320, height: 180 } }), wrong = [];
      page.on('pageerror', (e) => wrong.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') wrong.push(m.text()); });
      await page.goto(url);
      // the game plays by the clock: wait until it has come into the last place
      await page.waitForFunction(() => window.orcLate && document.querySelector('#words').textContent.includes('chapel'), null, { timeout: 900000, polling: 500 });
      assert.equal(await page.locator('#stopped').isVisible(), false);
      const late = await page.evaluate(() => window.orcLate);
      assert.deepEqual(wrong, []);
      await page.close();
      server.kill();
      return late;
    };
    const without = see('');
    assert.ok(without.late?.length > 0, JSON.stringify(without));
    assert.equal(without.code, 1);
    // a strip of a play begins the game anew for its pictures: the new one is got ready and counted, too
    fs.writeFileSync(path.join(to, 'plays/walk.play'), 'seed 1\nwait 75\n');
    const strip = see('', ['walk', '--strip', '3']);
    assert.ok(strip.late?.length > 0, JSON.stringify(strip));
    const withThem = see(NAMED);
    assert.deepEqual(withThem.late, [], JSON.stringify(withThem.problems));
    assert.equal(withThem.code, 0);

    browser = await launch();
    const paged = await onPage(''), pagedWith = await onPage(NAMED);
    console.log(`programs made after loading: orc see ${without.late.length} without the places, ${withThem.late.length} with them; the page ${paged.length} and ${pagedWith.length}`);
    assert.ok(paged.length > 0);
    assert.deepEqual(pagedWith, []);
  } finally { await browser?.close(); server?.kill(); fs.rmSync(at, { recursive: true, force: true }); }
});
