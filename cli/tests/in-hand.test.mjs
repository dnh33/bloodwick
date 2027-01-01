// The example of things one turns (docs/examples/in-hand.blood) builds and plays: who holds something neither walks nor looks, it comes back, and the
// next one can be taken. Lanterns stand in for its two models, which take minutes to make.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const PLAY = `# the letter, then the padlock
seed 1
hold ahead 2s
wait 1s look -3.5 -49.5
expect holds = nothing
tap use
wait 1s
expect holds = letter
expect me.speed = 0
wait 1s look 180 0
wait 30
wait 1s look -140 20
wait 30
tap use
wait 1s
expect holds = nothing
wait 30 look 27.6 0
tap use
wait 1s
expect holds = padlock
wait 1s look 20 10
wait 1s look 165 -10
wait 1s
hold ahead 1s
tap use
wait 1s
expect holds = nothing
hold back 1s
expect me.z > 0.8
`;
const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-in-hand-')), to = path.join(at, 'bench');
const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
before(() => {
  const from = path.join(at, 'from');
  assert.equal(orc(at, 'new', from, '--from', 'walk').status, 0);
  for (const f of ['engine', 'assets', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  fs.mkdirSync(path.join(to, 'plays'));
  fs.copyFileSync(path.join(REPO, 'docs/examples/in-hand.blood'), path.join(to, 'game/game.blood'));
  for (const name of ['letter', 'padlock']) fs.copyFileSync(path.join(to, 'assets/lantern.glb'), path.join(to, `assets/${name}.glb`));
  assert.equal(spawnSync(process.execPath, [path.join(REPO, 'docs/examples/own-pictures.mjs'), path.join(to, 'assets')]).status, 0);
  fs.writeFileSync(path.join(to, 'plays/hand.play'), PLAY);
});
after(() => throwAway(at));

test('one thing after the other is taken, turned and laid back, and he stands still meanwhile', () => {
  const hand = orc(to, 'play', 'hand');
  assert.equal(hand.status, 0, hand.stdout + hand.stderr);
});
