// The example of a gun against creatures that jump (docs/examples/grey-hunt.blood): its own player shoots them out of the air and wins, whoever does
// nothing is lost, and two thumbs on a phone shoot one out of the air, too.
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
const PLAY = `# nobody shoots: they come onto the eye
seed 1
tap fire
wait 40s
expect state = lost
expect bites = 5
# whoever is still firing sees the end, and a later press begins anew
tap restart
until state = lost within 60s
tap fire
wait 5
tap fire
expect state = lost
wait 1s
tap fire
wait 2
expect state = playing
`;
const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-hunt-')), to = path.join(at, 'hunt');
const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
before(() => {
  const from = path.join(at, 'from');
  assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
  for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  fs.mkdirSync(path.join(to, 'plays'));
  for (const f of ['assets', 'CREDITS.md']) fs.cpSync(path.join(REPO, 'docs/examples/grey-hunt', f), path.join(to, f), { recursive: true });
  fs.copyFileSync(path.join(REPO, 'docs/examples/grey-hunt.blood'), path.join(to, 'game/game.blood'));
  fs.writeFileSync(path.join(to, 'plays/idle.play'), PLAY);
});
after(() => throwAway(at));

test('its own player wins and gets most of them in the air, and nobody wins by waiting', () => {
  const lost = JSON.parse(orc(to, 'play', 'idle', '--json').stdout);
  assert.equal(lost.verdict, 'pass', JSON.stringify(lost.problems));
  const won = orc(to, 'play', '--auto', '--for', '90s');
  assert.match(won.stdout, /: won/, won.stdout + won.stderr);
  assert.ok(Number(/in_air (\d+)/.exec(won.stdout)[1]) >= 6, won.stdout);
  const checked = JSON.parse(orc(to, 'check', '--json').stdout);
  assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
  // thumps, a heart and drops of water are meant to lie as low or as high as they do; no other hint may be there
  // but that it still turns the view by itself, which goes with the change to kit.Player
  assert.deepEqual((checked.hints ?? []).filter((h) => !/hardly play it|thin and sharp|by code of its own/.test(h.what)), [], JSON.stringify(checked.hints));
});

test('on a phone one thumb aims and the other shoots a creature out of the air', async () => {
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
    const pass = (n = 1) => page.evaluate((k) => { window.pass(k); return window.theGame.numbers(); }, n);
    const fire = page.locator('#touch .main');
    await fire.waitFor();
    const [x, y] = await fire.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    // the thumb on the button aims as well as it shoots: it comes down, is drawn towards the next creature, and lifts for the next shot
    const thumb = (type, dx = 0, dy = 0) => wire.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x: x + dx, y: y + dy }] });
    // the first tap only begins
    await pass(3); await thumb('touchStart'); await pass(2); await thumb('touchEnd');
    let seen = await pass(3), shots = 0;
    assert.equal(seen.shots, 0);
    // how far a drawn thumb turns the eye
    await thumb('touchStart'); await pass(); await thumb('touchMove', -40); const turned = await pass(); await thumb('touchEnd');
    const each = Math.abs(turned.aim_right - seen.aim_right) / 40;
    for (let n = 0; n < 60 && seen.in_air < 1 && seen.bites < 5; n++) {
      await thumb('touchStart');
      seen = await pass(2);
      const [dx, dy] = [seen.aim_right, -seen.aim_up].map((v) => Math.max(-90, Math.min(90, v / (each || 0.004))));
      await thumb('touchMove', dx, Math.min(dy, 30));
      await pass(1);
      await thumb('touchEnd');
      seen = await pass(12);
      shots = seen.shots;
    }
    assert.ok(seen.in_air >= 1, `${shots} shots and none was hit in the air: ${JSON.stringify(seen)}`);
    // the settings have a row for all sound and one for each kind the game has, and what is chosen there stays
    await page.keyboard.press('F1');
    const loud = () => page.locator('#settings .rows button').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')).filter((t) => /^(Sound|Effects|Music|Voices|Surroundings): /.test(t)));
    assert.deepEqual(await loud(), ['Sound: 100 %', 'Effects: 100 %', 'Surroundings: 100 %']);
    await page.getByRole('button', { name: /^Surroundings/ }).tap();
    assert.deepEqual(await loud(), ['Sound: 100 %', 'Effects: 100 %', 'Surroundings: 80 %']);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('orc comfort'))), { loud: { ambient: 0.8 } });
    assert.deepEqual(wrong, []);
  } finally { await browser?.close(); await stage?.close(); }
});
