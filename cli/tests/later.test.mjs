// A game names parts, models and sounds, that may come while one plays (`.later` in `about`). The page begins without them, stands still only for one
// that the player is in (`p.here`), and shows each model once it is here whole; `orc see --late` counts what a picture had to leave out; a file that isn't there fails in `orc check` and stops nobody who plays.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { parted } from '../lib/publish.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const MODELS = ['ship.glb', 'gate.glb', 'rock.glb'], env = { ...process.env, ORC_WARM: '2' };
// A floor, the first model on it, and from two seconds on three of the second. The third is never shown.
const GAME = (about, near = '', does = 'if i.holds(30) { s.play(.Pass, kit.How {}) }') => `namespace game
pub struct Play { steps: u64 }
impl kit.Game for Play {
    fn about() -> kit.About { kit.about("Later").add_models([${MODELS.map((m) => `"${m}"`).join(', ')}])${about} }
    fn meshes(_level: u32) -> Vec<kit.Mesh> { [] }
    fn start(_seed: u64, _detail: u32) -> Self { Play { steps: 0 } }
    fn step(mut g: Self, i: kit.Input, mut s: kit.Sound) { g.steps += 1 ; ${does} }
    fn draw(g: Self, mut p: kit.Picture) {
        p.camera = kit.camera(kit.vec3(0.0, 4.0, 12.0), kit.vec3(0.0, 1.0, 0.0), 50.0)
        p.box(kit.vec3(0.0, -0.1, 0.0), kit.vec3(20.0, 0.2, 20.0), kit.rgb(0x605040))
        p.add(kit.Thing { shape: .Model(0), at: kit.vec3(-3.0, 1.0, 0.0) })
        ${near}
        if g.steps >= 120 { for k in 0..3u64 { p.add(kit.Thing { shape: .Model(1), at: kit.vec3(k.to_f32() * 2.0, 1.0, 0.0) }) } }
        p.words.text(.TopLeft, 2.0, 2.0, 5.0, kit.rgb(0xFFFFFF), if g.steps >= 120 { "second" } else { "first" })
    }
    fn draw_place(_g: Self, _name: str, mut p: kit.Picture) { p.add(kit.Thing { shape: .Model(1), at: kit.Vec3 {} }) }
    fn state(_g: Self) -> kit.State { .Playing }
    fn numbers(g: Self, mut n: kit.Numbers) { n.count("steps", g.steps.to_i64()) }
    fn auto(_g: Self) -> Option<kit.Moves> { .None }
}
`;
const LATER = '.later("rest", ["rock.glb", "gate.glb", "ship.glb"])', PLACE = `${LATER}.place("yard")`;
// The gate and a sound are a part by themselves, behind the rock, and the player is in it from two seconds on.
const PARTS = '.sound_file("drip", "drip.wav").sound_file("walk", "step.wav").action("fire", ["KeyF"]).later("far", ["rock.glb"]).later("yard", ["gate.glb", "drip.wav"])', HERE = 'if g.steps >= 120 { p.here("yard") }';
let at, to;
const orc = (...args) => { const r = spawnSync(process.execPath, [ORC, ...args, '--json'], { cwd: to, encoding: 'utf8', env }); try { return { code: r.status, ...JSON.parse(r.stdout) }; } catch { throw Error(r.stdout + r.stderr); } };
const plays = (...how) => fs.writeFileSync(path.join(to, 'game/game.blood'), GAME(...how));
const see = (...how) => orc('see', '--late', '--at', '2.5s', '--size', '160x90', ...how);

test('orc publish counts what comes later by itself, but for what the first picture shows', () => {
  const files = [['index.html', 1], ['assets/a.glb', 10], ['assets/b.glb', 20], ['assets/c.glb', 40]].map(([file, bytes]) => ({ file, bytes }));
  const seen = { bytes: 31, asked: ['assets/a.glb', 'assets/b.glb', 'index.html'], first: ['assets/a.glb'] };
  assert.deepEqual(parted(seen, files, ['a.glb', 'b.glb', 'c.glb']), { visited: { bytes: 11, files: ['assets/a.glb', 'index.html'] }, later: { bytes: 60, files: ['assets/b.glb', 'assets/c.glb'] } });
  // a piece that two later models have in common comes later, one that the first picture needs as well doesn't
  const more = [...files, { file: 'packed/x', bytes: 100 }, { file: 'packed/y', bytes: 200 }], has = { 'assets/a.glb': ['y'], 'assets/b.glb': ['x', 'y'], 'assets/c.glb': ['x'] };
  const both = parted({ bytes: 331, asked: [...seen.asked, 'packed/x', 'packed/y'], first: seen.first }, more, ['a.glb', 'b.glb', 'c.glb'], has);
  assert.deepEqual([both.visited, both.later], [{ bytes: 211, files: ['assets/a.glb', 'index.html', 'packed/y'] }, { bytes: 160, files: ['assets/b.glb', 'assets/c.glb', 'packed/x'] }]);
  assert.deepEqual(parted(seen, files), { visited: { bytes: 31, files: seen.asked }, later: { bytes: 0, files: [] } });
});

before(() => {
  at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-later-'));
  const from = path.join(at, 'from');
  to = path.join(at, 'later');
  assert.equal(spawnSync(process.execPath, [ORC, 'new', from, '--from', 'space'], { env }).status, 0);
  for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
  const glb = fs.readdirSync(path.join(from, 'assets')).filter((f) => f.endsWith('.glb'))[0];
  for (const m of MODELS) fs.copyFileSync(path.join(from, 'assets', glb), path.join(to, 'assets', m));
  // a tenth of a second of silence
  const wav = Buffer.alloc(44 + 9600);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + 9600, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(48000, 24); wav.writeUInt32LE(96000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(9600, 40);
  for (const f of ['drip.wav', 'step.wav']) fs.writeFileSync(path.join(to, 'assets', f), wav);
});
after(() => fs.rmSync(at, { recursive: true, force: true }));

test('orc see --late counts what a picture leaves out, and a place that is near makes up for it', () => {
  const size = fs.statSync(path.join(to, 'assets/gate.glb')).size;
  // so slow that the first of them takes a second and a half, and the next one is late
  const line = ['--line', String(size * 8 / 1.5 / 1e6)];
  plays(LATER);
  const holes = see(...line);
  assert.equal(holes.code, 1, JSON.stringify(holes));
  assert.deepEqual(holes.lacks.map((l) => [l.file, l.things, l.from]), [['gate.glb', 3, 120]], JSON.stringify(holes));
  assert.match(holes.problems[0].fix, /near_place/);
  plays(PLACE, 'p.near_place("yard")');
  const near = see(...line);
  assert.deepEqual([near.code, near.lacks, near.stood], [0, [], []], JSON.stringify(near));
  // one stands in it at once and nobody said that it is near: no holes, and the time that the picture stands still is told. No step is lost
  plays(PARTS, HERE);
  const stood = see(...line);
  assert.deepEqual([stood.code, stood.lacks, stood.stood.map((s) => [s.part, s.from]), stood.numbers.steps], [1, [], [['yard', 120]], 150], JSON.stringify(stood));
  assert.ok(stood.stood[0].steps > 20 && stood.stood[0].steps < 200, JSON.stringify(stood.stood));
  assert.match(JSON.stringify(stood.problems), /the part yard.*near_place/);
  // its sound alone, which nobody waits for
  plays(PARTS, '', 'if g.steps == 100 { s.play(.Own(0), kit.How {}) ; s.play(.Own(1), kit.How {}) }');
  const silent = see(...line);
  assert.deepEqual(silent.lacks.filter((l) => l.file.endsWith('.wav')).map((l) => [l.file, l.things, l.from, l.steps]), [['drip.wav', 1, 100, 1]], JSON.stringify(silent));
});

test('the picture and the numbers are the same with later models and without', () => {
  const shot = (about) => { plays(about); const r = orc('see', '--at', '0s', '--at', '2.5s', '--size', '320x180'); assert.equal(r.code, 0, JSON.stringify(r)); return r.looks.map((p) => [p.numbers, p.look, fs.readFileSync(path.join(to, p.file)).toString('base64')]); };
  const plain = shot('');
  assert.deepEqual(shot(LATER), plain);
  plays(PARTS, HERE);
  const r = orc('see', '--at', '0s', '--at', '2.5s', '--size', '320x180');
  assert.deepEqual(r.looks.map((p) => [p.numbers.steps, fs.readFileSync(path.join(to, p.file)).toString('base64')]), plain.map((p) => [p[0].steps, p[2]]));
});

test('a later model that is not there or broken fails in orc check, and a wrong name says so', () => {
  const good = fs.readFileSync(path.join(to, 'assets/rock.glb'));
  try {
    plays(LATER);
    fs.writeFileSync(path.join(to, 'plays/wait.play'), 'seed 1\nwait 30\nexpect steps = 30\n');
    fs.writeFileSync(path.join(to, 'assets/rock.glb'), 'no model');
    const broken = orc('play', 'wait');
    assert.equal(broken.code, 1);
    assert.match(JSON.stringify(broken), /rock\.glb can't be used/);
    fs.rmSync(path.join(to, 'assets/rock.glb'));
    assert.match(JSON.stringify(orc('play', 'wait')), /rock\.glb didn't come/);
  } finally { fs.writeFileSync(path.join(to, 'assets/rock.glb'), good); }
  plays('.later("rest", ["rok.glb"])');
  assert.match(JSON.stringify(orc('play', 'wait')), /names rok\.glb, and no/);
  // an entry file from before, which nobody brought up to date
  const entry = path.join(to, 'game/web.blood'), now = fs.readFileSync(entry, 'utf8');
  try {
    fs.writeFileSync(entry, now.replace(/@export\("orc_late"\)\n.*\n/, ''));
    plays(LATER);
    assert.match(JSON.stringify(orc('play', 'wait')), /does not export orc_read_model and orc_late/);
  } finally { fs.writeFileSync(entry, now); }
});

/** Opens the game as built last and gives `work` the page, with what was asked for, and `held`: what waits until it is let go. `way(name)`: 'never' (the line
 *  is down), 'absent' (the site says so), 'holds', or nothing. */
async function opened(way, work, { params = '' } = {}) {
  const server = spawn(process.execPath, [ORC, 'open', '--json'], { cwd: to, env }), browser = await launch();
  try {
    const url = await new Promise((done, fails) => { let said = ''; server.stdout.on('data', (d) => { said += d; const u = /http:\/\/127\.0\.0\.1:\d+[^\s"]*/.exec(said); if (u) done(u[0]); }); server.on('exit', () => fails(new Error(said))); });
    const page = await browser.newPage({ viewport: { width: 160, height: 90 } }), asked = [], held = [], wrong = [];
    page.on('pageerror', (e) => wrong.push(e.message));
    await page.route(/\.(glb|wav)$/, async (route) => {
      const name = path.basename(new URL(route.request().url()).pathname), how = way(name);
      asked.push(name);
      if (how === 'never') return route.abort();
      if (how === 'absent') return route.fulfill({ status: 404, body: '' });
      if (how === 'holds') await new Promise((done) => { held.push(done); });
      return route.continue();
    });
    // how many triangles each picture draws, and how many pictures there were
    await page.addInitScript(() => {
      const { prototype: pass } = GPURenderPassEncoder, draws = pass.drawIndexed;
      let sum = 0;
      window.pictures = 0;
      pass.drawIndexed = function (many, copies = 1, ...more) { sum += many * copies / 3; return draws.call(this, many, copies, ...more); };
      const frame = () => { if (sum) { window.triangles = sum; window.pictures += 1; sum = 0; } requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
    });
    // 'breaks': it begins to come and breaks off, each time at the same place
    if (way('gate.glb') === 'breaks') await page.addInitScript(() => {
      const real = window.fetch;
      window.fetch = async (what, ...more) => {
        const answer = await real(what, ...more);
        if (!String(what).endsWith('gate.glb')) return answer;
        const some = new Uint8Array(await answer.arrayBuffer()).slice(0, 3000);
        let sent = false;
        return new Response(new ReadableStream({ pull(c) { if (sent) c.error(new TypeError('the line broke off')); else { sent = true; c.enqueue(some); } } }));
      };
    });
    // 'again': it breaks off twice, further on the second time, and the third try takes longer than the page's patience to get as far. 'shared': so long nothing comes of it but the
    // signs that a piece that other files have, too, is on its way (unpack.js)
    const slow = way('gate.glb');
    if (slow === 'again' || slow === 'shared') await page.addInitScript((how) => {
      const real = window.fetch;
      let tries = 0;
      window.fetch = async (what, ...more) => {
        const answer = await real(what, ...more);
        if (!String(what).endsWith('gate.glb')) return answer;
        const all = new Uint8Array(await answer.arrayBuffer()), part = how === 'again' ? [3000, 6000][tries] : 0;
        tries += 1;
        let at = 0, n = 0;
        return new Response(new ReadableStream({ async pull(c) {
          if (part) { if (n++) c.error(new TypeError('the line broke off')); else c.enqueue(all.slice(0, part)); return; }
          if (n++ === 32) { c.enqueue(all.slice(at)); c.close(); return; }
          await new Promise((done) => { setTimeout(done, 1000); });
          c.enqueue(how === 'again' ? all.slice(at, at += 100) : new Uint8Array(0));
        } }));
      };
    }, slow);
    await page.goto(url + params);
    await page.waitForFunction(() => window.orcFirst, null, { timeout: 120000, polling: 50 });
    await work({ page, asked, held, until: (f, arg) => page.waitForFunction(f, arg, { timeout: 120000, polling: 50 }) });
    assert.deepEqual(wrong, []);
    assert.equal(await page.locator('#stop').isVisible(), false);
  } finally { await browser.close(); server.kill(); }
}

test('on the page the game begins without them, goes on while they come, and shows them whole', async () => {
  plays(LATER);
  await opened((name) => ({ 'rock.glb': 'never', 'gate.glb': 'holds' })[name], async ({ page, asked, held, until }) => {
    // only what the first picture shows was asked for behind the loading page
    assert.deepEqual((await page.evaluate(() => window.orcFirst)).filter((f) => f.endsWith('.glb')), ['assets/ship.glb']);
    await until(() => window.orcLacks['gate.glb'] === 3);
    const without = await page.evaluate(() => window.triangles);
    assert.ok(asked.includes('gate.glb') && asked.includes('rock.glb'));
    for (const go of held) go();
    await until(() => window.orcLacking === 0);
    // three more of the same model, in the shadows as in the light
    await until((n) => window.triangles > n * 2, without);
  });
});

test('where the player stands in a part that is not here, the picture stands still, says so, and goes on whole', async () => {
  plays(PARTS, HERE, 'if g.steps >= 130 && g.steps % 20 == 0 { s.play(.Own(0), kit.How {}) } ; if g.steps > 100 && i.pressed(0) { s.play(.Own(1), kit.How {}) }');
  await opened((name) => ({ 'gate.glb': 'holds', 'drip.wav': 'holds' })[name], async ({ page, asked, held, until }) => {
    await page.keyboard.press('KeyX');      // sound may begin only after a key
    assert.deepEqual((await page.evaluate(() => window.orcFirst)).filter((f) => /glb|wav/.test(f)), ['assets/ship.glb']);
    await until(() => !document.querySelector('#moment').hidden);
    assert.equal(await page.locator('#moment').innerText(), 'One moment');
    // neither a picture nor a step while it waits
    const words = () => page.evaluate(() => [window.pictures, document.querySelector('#words').innerText]), still = await words();
    await new Promise((done) => { setTimeout(done, 1500); });
    // what is pressed meanwhile, by a key or a thumb, doesn't count afterwards
    await page.keyboard.press('KeyF');
    await page.evaluate(() => { const b = document.querySelector('[data-act=fire]'), r = b.getBoundingClientRect(), one = { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 5, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }; for (const e of ['pointerdown', 'pointerup']) b.dispatchEvent(new PointerEvent(e, one)); });
    await new Promise((done) => { setTimeout(done, 500); });
    assert.deepEqual(await words(), still);
    assert.match(still[1], /first/);
    assert.ok(asked.includes('drip.wav') && asked.includes('step.wav'));
    for (const go of held) go();
    await until(() => window.orcStood.yard > 1000);
    await until(() => /second/.test(document.querySelector('#words').innerText));
    assert.equal(await page.locator('#moment').isVisible(), false);
    // its sound is heard from then on
    await until(() => window.orcSound.stats().byName.drip?.started > 0);
    assert.equal(await page.evaluate(() => window.orcSound.stats().byName.walk?.requested), undefined);
    // nothing was ever left out
    assert.deepEqual(await page.evaluate(() => window.orcLacks), {});
  }, { params: '?touch=1' });
});

test('a part that the site does not have, or that never comes, does not hold the picture for ever', async () => {
  plays(PARTS, HERE);
  const goes = ({ until }) => until(() => window.orcLacks['gate.glb'] === undefined && /second/.test(document.querySelector('#words').innerText));
  let down = true;
  await Promise.all([
    // the line is down for longer than that, and back again: then it is there whole, without a page loaded anew
    opened((name) => (name === 'gate.glb' && down ? 'never' : null), async (o) => { await o.until(() => window.orcStood.yard > 19000); await o.until(() => window.orcLacking === 1); down = false; await o.until(() => window.orcLacking === 0); }),
    opened((name) => (name === 'gate.glb' ? 'absent' : null), async (o) => { await goes(o); assert.ok((await o.page.evaluate(() => window.orcStood.yard ?? 0)) < 15000); }),
    opened(() => 'breaks', async (o) => { await o.until(() => window.orcStood.yard > 19000); await o.until(() => /second/.test(document.querySelector('#words').innerText)); }),
    // slow, but something comes all the time: it is waited for until it is whole
    ...['again', 'shared'].map((how) => opened((name) => (name === 'gate.glb' ? how : null), async (o) => { await o.until(() => window.orcStood.yard > 0); assert.ok((await o.page.evaluate(() => window.orcStood.yard)) > 21000, how); await o.until(() => /second/.test(document.querySelector('#words').innerText)); assert.deepEqual(await o.page.evaluate(() => window.orcLacks), {}, how); })),
    // the line hangs: nothing comes, and nothing says so
    opened((name) => (name === 'gate.glb' ? 'holds' : null), async (o) => { await o.until(() => window.orcStood.yard > 19000); await o.until(() => /second/.test(document.querySelector('#words').innerText)); }),
  ]);
});

test('a packed sound is unpacked ahead when the game says so, and let go after it was heard', async () => {
  const wait = '.sound_file("walk", "step.wav").sound_file("one", "drip.wav").sound_file("two", "drip.wav").packed("one").packed("two").action("fire", ["KeyF"])';
  // one is announced half a second ahead and comes once, two comes every second, and nobody announces it
  plays(wait, '', 'if g.steps % 20 == 0 { s.play(.Own(0), kit.How {}) } ; if g.steps == 300 { s.soon(.Own(1)) } ; if g.steps == 330 { s.play(.Own(1), kit.How {}) } ; if g.steps >= 400 && g.steps % 60 == 0 { s.play(.Own(2), kit.How {}) }');
  await opened(() => null, async ({ page, asked, until }) => {
    await page.keyboard.press('KeyX');
    const told = () => page.evaluate(() => window.orcSound.stats());
    await until(() => window.orcSound.stats().byName.two?.started > 0);
    const both = await told();
    assert.deepEqual([both.byName.one, both.byName.two.droppedLate], [{ requested: 1, started: 1, droppedLate: 0, unavailable: 0 }, 0], JSON.stringify(both));
    assert.ok(both.byName.two.waitedMs >= 0, 'how late it came');
    // a tenth of a second of it, 48,000 numbers a second: nothing else was let go
    await until((n) => window.orcSound.stats().unpacked.now === n - 4800 * 4, both.unpacked.now);
    assert.deepEqual(asked.filter((n) => n === 'drip.wav').length, 1, 'unpacked from what is here, not fetched again');
  });
});
test('what can\'t stay packed is told', () => {
  plays('.sound_file("one", "drip.wav").packed("one").packed("hit")');
  const all = JSON.stringify(orc('sound'));
  assert.match(all, /`\.packed` names it, and only a sound with a file of its own/);
  assert.doesNotMatch(all, /"where":"one"[^}]*packed/);
});
