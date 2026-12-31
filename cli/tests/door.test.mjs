// The example of a door (docs/examples/door.blood) builds, its own player peeks, slams it and holds it shut, and whoever only holds the handle doesn't.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const PLAY = `# a slow hand opens it a little and it stays there; seen, the other one comes; a hand alone is too weak
seed 1
hold ahead 68
wait 30 look -18 0
expect angle = 0
hold hand 60 look 0 -20
expect holds = true
expect angle < -0.2
expect angle > -0.5
expect me.tilt = 0
expect mood = waits
wait 20
expect holds = false
expect speed = 0
expect angle < -0.2
expect sound.creak >= 5
hold hand 20 look 0 -9
until mood = comes within 3s
hold hand 10 look 0 60
until angle = 0 within 1s hold hand
expect slams = 1
expect sound.slam = 1
until mood = pushes within 6s hold hand
until state = lost within 8s hold hand
expect angle < -0.5
`;
const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-door-')), to = path.join(at, 'door');
const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
before(() => {
  const from = path.join(at, 'from');
  assert.equal(orc(at, 'new', from, '--from', 'walk').status, 0);
  for (const f of ['engine', 'assets', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  fs.mkdirSync(path.join(to, 'plays'));
  fs.copyFileSync(path.join(REPO, 'docs/examples/door.blood'), path.join(to, 'game/game.blood'));
  assert.equal(spawnSync(process.execPath, [path.join(REPO, 'docs/examples/own-pictures.mjs'), path.join(to, 'assets')]).status, 0);
  fs.writeFileSync(path.join(to, 'plays/door.play'), PLAY);
});
after(() => throwAway(at));

test('a hand opens the door, slams it, and holds it shut only with a shoulder against it', () => {
  const door = orc(to, 'play', 'door');
  assert.equal(door.status, 0, door.stdout + door.stderr);
  const auto = orc(to, 'play', '--auto', '--write', 'plays/auto.play');
  assert.equal(auto.status, 0, auto.stdout + auto.stderr);
});
