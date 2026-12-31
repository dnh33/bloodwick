// The example of a gun (docs/examples/grey-range.blood) builds, does what it says, and answers a finger on a phone in the very next picture.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { throwAway } from '../lib/cache.mjs';
import { build } from '../lib/project.mjs';
import { Stage } from '../lib/stage.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs'), PHONE = { width: 667, height: 331 };
const PLAY = `# the shot falls in the step of the press, what was hit waits for a moment, and a shot breaks loading off
seed 1
wait 10
expect shots = 0
hold fire 1
expect shots = 1
expect left = 5
expect met >= 5
expect sound.shot = 1
expect yaw = 0.12
expect tilt = -0.12
wait 1
expect stands = true
wait 8
expect stands = false
expect sound.pump = 0
wait 15
expect sound.pump = 1
wait 30
hold fire 1
wait 50
expect left = 4
tap load
wait 35
expect left = 5
expect loading = true
hold fire 1
expect shots = 3
expect left = 4
expect loading = false
wait 60
expect left = 4
`;
const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-gun-')), to = path.join(at, 'range');
const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
before(() => {
  const from = path.join(at, 'from');
  assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
  for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
  fs.copyFileSync(path.join(REPO, 'docs/examples/grey-range.blood'), path.join(to, 'game/game.blood'));
  fs.writeFileSync(path.join(to, 'plays/shot.play'), PLAY);
});
after(() => throwAway(at));

test('the range does what it says, and its own player breaks every box', () => {
  const played = JSON.parse(orc(to, 'play', 'shot', '--json').stdout);
  assert.equal(played.verdict, 'pass', JSON.stringify(played.problems));
  const won = orc(to, 'play', '--auto', '--for', '30s');
  assert.match(won.stdout, /: won/, won.stdout + won.stderr);
  const checked = JSON.parse(orc(to, 'check', '--json').stdout);
  assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
  assert.equal(checked.hints, undefined, JSON.stringify(checked.hints));
});

test('on a phone the picture after the touch has the shot and its light, and the same thumb goes on to aim', async () => {
  const { bytes, problems } = await build(to);
  assert.deepEqual(problems ?? [], []);
  let stage, browser;
  try {
    stage = await Stage.open(to, bytes, PHONE);      // only for its server
    browser = await launch();
    const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true }), page = await context.newPage(), wire = await context.newCDPSession(page), wrong = [];
    page.on('pageerror', (e) => wrong.push(e.message));
    // the page's clock waits for the test, one step a picture, and the card gets nothing to draw: this is about when, and not about how it looks
    await page.addInitScript(() => {
      let next = [], now = 1000;
      window.requestAnimationFrame = (f) => next.push(f);
      window.pass = (n) => { for (; n > 0; n--) { now += 1000 / 60 + 1e-6; const all = next; next = []; for (const f of all) f(now); } };
      window.waiting = () => next.length > 0;
      Element.prototype.requestFullscreen = async () => {};
      GPUQueue.prototype.submit = () => {};
      GPUQueue.prototype.onSubmittedWorkDone = async () => {};
    });
    await page.route('**/game.js', async (r) => { const a = await r.fetch(), text = await a.text(), line = '    this.about = this.readAbout();'; assert.equal(text.split(line).length, 2); await r.fulfill({ response: a, body: text.replace(line, `${line}\n    globalThis.theGame = this;`) }); });
    await page.goto(`${stage.address}/?seed=1`);
    await page.waitForFunction(() => window.waiting() && !document.querySelector('#loading:not(.gone)'), null, { polling: 100, timeout: 120000 });
    const pass = (n = 1) => page.evaluate((k) => { window.pass(k); return { ...window.theGame.numbers(), lights: window.theGame.drawn().lights.all }; }, n);
    const finger = (type, x, y) => wire.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x, y }] });
    await page.locator('#touch .main').waitFor();
    assert.equal(await page.locator('#touch .main').innerText(), 'Fire');
    assert.equal(await page.locator('#touch [data-act=load]').innerText(), 'Load');
    const [x, y] = await page.locator('#touch .main').evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    const rest = await pass(3);
    assert.equal(rest.shots, 0);
    await finger('touchStart', x, y);
    const shot = await pass();
    assert.deepEqual([shot.shots, shot.lights, shot.yaw], [1, rest.lights + 1, rest.yaw], 'the shot, or its light, is not in the next picture');
    await finger('touchMove', x - 60, y);
    const turned = await pass();
    assert.ok(turned.yaw > rest.yaw + 0.2, `it turned from ${rest.yaw} to ${turned.yaw}`);
    await finger('touchEnd');
    assert.equal((await pass(60)).shots, 1);
    assert.deepEqual(wrong, []);
  } finally { await browser?.close(); await stage?.close(); }
});
