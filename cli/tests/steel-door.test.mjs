// The example of a steel door (docs/examples/steel-door.blood) builds: a bar let go falls back, a blow shakes the leaves and opens nothing, and only
// with everything off do they open. Its own player listens, opens and walks out.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const PLAY = `# a bar let go falls back, nothing opens under a blow, and then all of it one after the other
seed 1
hold ahead 75
hold hand 30
expect bar < 0.6
wait 40
expect bar = 1
expect sound.clang = 1
hold listen 60
expect ear = 1
until shakes > 0.5 within 4s
expect sound.bang = 1
expect angle = 0
wait 30
expect shakes = 0
expect angle = 0
until bar = 0 within 1s hold hand
until key = 0 within 3s hold hand
expect angle = 0
hold back+hand 35
until angle < -1.3 within 4s hold hand
expect sound.groan >= 10
`;
const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-steel-door-')), to = path.join(at, 'door');
const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
before(() => {
  const from = path.join(at, 'from');
  assert.equal(orc(at, 'new', from, '--from', 'walk').status, 0);
  for (const f of ['engine', 'assets', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  fs.mkdirSync(path.join(to, 'plays'));
  fs.copyFileSync(path.join(REPO, 'docs/examples/steel-door.blood'), path.join(to, 'game/game.blood'));
  // any surface will do for the walls
  for (const end of ['', '_relief', '_surface']) fs.copyFileSync(path.join(to, `assets/wall${end}.jpg`), path.join(to, `assets/bunker${end}.jpg`));
  fs.writeFileSync(path.join(to, 'plays/door.play'), PLAY);
});
after(() => throwAway(at));

test('bar, bolts and key come off by hand, a blow shakes the leaves and opens nothing, and then they open', () => {
  const door = orc(to, 'play', 'door');
  assert.equal(door.status, 0, door.stdout + door.stderr);
  const auto = orc(to, 'play', '--auto', '--write', 'plays/auto.play');
  assert.equal(auto.status, 0, auto.stdout + auto.stderr);
});
