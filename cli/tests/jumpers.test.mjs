// The example of creatures that jump (docs/examples/jumpers.blood) still builds, and they land on everything there is: what stands, a car that
// drives, a man who walks and the eye itself; they carry his hat on, and can be knocked out of the air.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
// `see` lets orc check draw that moment and look for faults in it
const PLAY = `seed 1
wait 5s
see
wait 35s
expect stands > 10
expect car > 0
expect man > 0
expect eye > 0
expect carried > 0
expect low > 0.1
`;

test('creatures land on walls, car, man and eye, carry the hat on, and are knocked out of the air', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-jumpers-')), from = path.join(at, 'from'), to = path.join(at, 'jumpers');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    // a new game with only what the example says it needs
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    fs.copyFileSync(path.join(REPO, 'docs/examples/jumpers.blood'), path.join(to, 'game/game.blood'));
    fs.writeFileSync(path.join(to, 'plays/jumpers.play'), PLAY);
    const played = JSON.parse(orc(to, 'play', 'jumpers', '--json').stdout);
    assert.equal(played.verdict, 'pass', JSON.stringify(played.problems));
    // its own player looks at whoever flies and knocks: what it pressed, as a play that says what has to come of it
    orc(to, 'play', '--auto', '--for', '20s', '--write', 'plays/knock.play');
    fs.appendFileSync(path.join(to, 'plays/knock.play'), 'expect knocked > 3\n');
    const knocked = JSON.parse(orc(to, 'play', 'knock', '--json').stdout);
    assert.equal(knocked.verdict, 'pass', JSON.stringify(knocked.problems));
    const checked = JSON.parse(orc(to, 'check', '--json').stdout);
    assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
    assert.equal(checked.hints, undefined, JSON.stringify(checked.hints));
  } finally { throwAway(at); }
});
