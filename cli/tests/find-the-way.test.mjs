// The example of finding a way (docs/examples/find-the-way.blood) builds, and its three walkers come through the door while it stands open,
// and round over the ramp, the landing and the steps when it shuts before them.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const PLAYS = {
  open: `seed 1
hold right 130
wait 7s
expect through = 3
expect over = 0
expect arrived = 3
`,
  shut: `seed 1
wait 30
expect far.0 > 4
hold right 55
expect far.0 < 8
tap door
expect shut = true
hold right 70
expect far.0 > 12
wait 15s
expect through = 0
expect over = 3
expect arrived = 3
# and back: open again, everybody comes through it
tap door
hold left 200
wait 7s
expect through = 3
expect over = 3
expect arrived = 3
`,
};
const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-way-')), to = path.join(at, 'way');
const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8' });
before(() => {
  const from = path.join(at, 'from');
  assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
  for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
  fs.copyFileSync(path.join(REPO, 'docs/examples/find-the-way.blood'), path.join(to, 'game/game.blood'));
  for (const [name, text] of Object.entries(PLAYS)) fs.writeFileSync(path.join(to, `plays/${name}.play`), text);
});
after(() => throwAway(at));

for (const [name, what] of [['open', 'three walkers follow through an open door'], ['shut', 'the door shuts, and they find the way over the ramp and the steps']]) {
  test(what, () => {
    const r = orc(to, 'play', name);
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });
}
