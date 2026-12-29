// The example of a polished floor and of liquids (docs/examples/still-room.blood) still builds, draws without an error and does what it says.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const PLAY = `# a hand in the wall, a drop in the basin, and both come to rest
expect wall_still = true
hold press 40
expect under_hand < -0.04
expect wall_still = false
tap drop
wait 2
expect drops = 1
expect basin_still = false
until wall_still = true within 60s
until basin_still = true within 60s
`;

test('the still room draws, gives way under a hand, ripples and comes to rest', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-still-')), from = path.join(at, 'from'), to = path.join(at, 'still');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    // a new game with only what the example says it needs
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    fs.copyFileSync(path.join(REPO, 'docs/examples/still-room.blood'), path.join(to, 'game/game.blood'));
    fs.writeFileSync(path.join(to, 'plays/still.play'), PLAY);
    const played = JSON.parse(orc(to, 'play', 'still', '--json').stdout);
    assert.equal(played.verdict, 'pass', JSON.stringify(played.problems));
    const checked = JSON.parse(orc(to, 'check', '--json').stdout);
    assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
    assert.equal(checked.hints, undefined, JSON.stringify(checked.hints));
  } finally { throwAway(at); }
});
