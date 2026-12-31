// The sheet of orc judge in a whole game: its light is borrowed, a figure stands beside a stiff model, and the question goes with that very sheet.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';
import { pictureSize } from '../lib/glb.mjs';

const repo = path.join(import.meta.dirname, '../..'), home = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-stand-')), at = path.join(home, 'g');
after(() => throwAway(home));
const orc = (cwd, ...args) => { const r = spawnSync(process.execPath, [path.join(repo, 'cli/orc.mjs'), ...args, '--json'], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '1' } }); return { code: r.status, json: JSON.parse(r.stdout) }; };

test('a figure and a stiff model in the light of the space starter, during a play', () => {
  assert.equal(orc(home, 'new', 'g', '--from', 'space').code, 0);
  const born = JSON.parse(fs.readFileSync(path.join(at, 'engine/sums.json'), 'utf8')).models;
  assert.ok(born['shale.glb'] && Object.keys(born).every((f) => fs.existsSync(path.join(at, 'assets', f))), 'a new game knows its starter\'s models');
  fs.copyFileSync(path.join(repo, 'figure/files/strider.glb'), path.join(at, 'assets/strider.glb'));
  const { code, json } = orc(at, 'judge', 'strider', 'win', '--at', '2s', '--best', 'assets/shale.glb', '--tall', '1.9');
  assert.equal(code, 2, JSON.stringify(json));
  assert.match(json.problems[0].what, /nobody has judged it yet/);
  const png = fs.readFileSync(path.join(at, json.sheet));
  assert.deepEqual(pictureSize(png), [1572, 1212]);
  assert.match(fs.readFileSync(path.join(at, json.question), 'utf8'), /bare blocks that only the tests see/);
  assert.ok(!json.hints.some((h) => h.where === 'the light'), JSON.stringify(json.hints));
  assert.ok(!fs.readFileSync(path.join(at, 'game/web.blood'), 'utf8').includes('Stand'), 'the game itself stays as it is');
});
