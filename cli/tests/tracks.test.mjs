// The example of ground that keeps its tracks (docs/examples/tracks.blood) still builds, draws without an error and does what it says.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const PLAY = `# it sinks in, rolls on, and its track stays
wait 0.1s
expect track > 0.09
hold left 1s
expect x < -1
expect track > 0.08
`;

test('a ball leaves a track in the sand, and it stays', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-tracks-')), from = path.join(at, 'from'), to = path.join(at, 'tracks');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    // a new game with only what the example says it needs
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    fs.copyFileSync(path.join(REPO, 'docs/examples/tracks.blood'), path.join(to, 'game/game.blood'));
    fs.writeFileSync(path.join(to, 'plays/tracks.play'), PLAY);
    const played = JSON.parse(orc(to, 'play', 'tracks', '--json').stdout);
    assert.equal(played.verdict, 'pass', JSON.stringify(played.problems));
    const checked = JSON.parse(orc(to, 'check', '--json').stdout);
    assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
    assert.equal(checked.hints, undefined, JSON.stringify(checked.hints));
    // the marks reach the surface of the game's own: without them the same track looks another way
    const game = path.join(to, 'game/game.blood'), text = fs.readFileSync(game, 'utf8'), [on, off] = [text, text.replace('was.max((much * 3.0).min(1.0))', '0.0')].map((t, i) => {
      fs.writeFileSync(game, t);
      const seen = JSON.parse(orc(to, 'see', 'tracks', '--size', '320x200', '--json', '--out', `${i}.png`).stdout);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      return fs.readFileSync(path.join(to, `${i}.png`));
    });
    assert.ok(text.includes('was.max((much * 3.0).min(1.0))') && !on.equals(off), 'the track looks the same without its marks');
  } finally { throwAway(at); }
});
