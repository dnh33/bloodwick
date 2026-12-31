// The example of jumping and crouching (docs/examples/low-way.blood) builds, its own player gets through, and standing one doesn't.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const PLAY = `# falls into the pit and jumps out, stops at the duct, goes in crouching, and doesn't stand up in there
seed 1
hold ahead 90
wait 20
expect me.y < -0.9
expect landings = 1
hold ahead+jump 40
hold ahead 2s
expect me.z < -6
expect me.z > -6.7
expect me.eyes > 1.6
hold ahead+crouch 65
expect me.z < -7.5
expect me.eyes < 1.0
wait 40
expect kept = true
expect me.eyes < 1.0
hold ahead 2s
wait 20
expect me.z < -10.5
expect me.down = false
expect me.eyes > 1.6
`;
const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-crouch-')), to = path.join(at, 'low');
const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
before(() => {
  const from = path.join(at, 'from');
  assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
  for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
  fs.copyFileSync(path.join(REPO, 'docs/examples/low-way.blood'), path.join(to, 'game/game.blood'));
  fs.writeFileSync(path.join(to, 'plays/low.play'), PLAY);
});
after(() => throwAway(at));

test('one jumps out of the pit, crouches through the duct, and its own player gets to the end', () => {
  const low = orc(to, 'play', 'low');
  assert.equal(low.status, 0, low.stdout + low.stderr);
  const auto = orc(to, 'play', '--auto', '--write', 'plays/auto.play');
  assert.equal(auto.status, 0, auto.stdout + auto.stderr);
  assert.match(fs.readFileSync(path.join(to, 'plays/auto.play'), 'utf8'), /crouch/);
});
