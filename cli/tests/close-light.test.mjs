// The example of small shadows, a clear layer and truer metal (docs/examples/close-light.blood) still builds, draws without an error and does what it says.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const PLAY = `# each of the three goes off by itself
expect touch = true
wait 0.2s
tap touch
wait 0.2s
expect touch = false
tap coat
tap metal
wait 0.2s
expect coat = false
expect metal = false
`;

test('the close light draws with small shadows, a clear layer and truer metal, and without them', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-close-')), from = path.join(at, 'from'), to = path.join(at, 'close');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    // a new game with only what the example says it needs
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    fs.copyFileSync(path.join(REPO, 'docs/examples/close-light.blood'), path.join(to, 'game/game.blood'));
    fs.writeFileSync(path.join(to, 'plays/close.play'), PLAY);
    const played = JSON.parse(orc(to, 'play', 'close', '--json').stdout);
    assert.equal(played.verdict, 'pass', JSON.stringify(played.problems));
    const checked = JSON.parse(orc(to, 'check', '--json').stdout);
    assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
    // its three switches have nothing to do with each other; no other hint may be there
    assert.deepEqual((checked.hints ?? []).filter((h) => !/bools in one struct: Play \(3\)$/.test(h.what)), [], JSON.stringify(checked.hints));
  } finally { throwAway(at); }
});
