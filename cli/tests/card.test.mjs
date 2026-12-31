// The painter's shaders in a real browser: a shader or a pipeline that the card refuses shows nowhere else. Needs what
// `orc doctor --install` brings, the browser too.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';
import { BLOOD } from '../lib/tools.mjs';

const REPO = path.join(import.meta.dirname, '../..'), at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-shaders-'));
after(() => throwAway(at));

/** The kit's example as a game, with a figure whose file is nowhere: enough for the painter of figures to make all it needs. */
function made() {
  const take = (from, to) => { fs.mkdirSync(to, { recursive: true }); for (const f of fs.readdirSync(from)) if (f.endsWith('.blood') && !f.endsWith('_tests.blood')) fs.copyFileSync(path.join(from, f), path.join(to, f)); };
  for (const p of fs.readdirSync(path.join(REPO, 'packages'))) if (fs.existsSync(path.join(REPO, 'packages', p, 'package.blood'))) take(path.join(REPO, 'packages', p), path.join(at, 'engine', p));
  take(path.join(REPO, 'kit'), path.join(at, 'engine/kit'));
  take(path.join(REPO, 'kit/plain'), path.join(at, 'engine/plain'));
  take(path.join(REPO, 'figure'), path.join(at, 'engine/figure'));
  take(path.join(REPO, 'bones'), path.join(at, 'engine/bones'));
  take(path.join(REPO, 'echo'), path.join(at, 'engine/echo'));
  take(path.join(REPO, 'kit/example/game'), path.join(at, 'game'));
  fs.copyFileSync(path.join(REPO, 'package.lock'), path.join(at, 'package.lock'));
  fs.writeFileSync(path.join(at, 'workspace.blood'), `Workspace {\n    toolchain: "${BLOOD}"\n    members: ["game", "engine/*"]\n}\n`);
  const file = path.join(at, 'game/game.blood'), text = fs.readFileSync(file, 'utf8'), head = 'impl kit.Game for Play {\n';
  assert.ok(text.includes(head), 'the example has another head: change it here too');
  fs.writeFileSync(file, text.replace(head, `${head}    fn figures() -> Vec<str> { ["nobody.glb"] }\n`));
}
const orc = (...args) => new Promise((done, fail) => {
  const c = spawn(process.execPath, [path.join(REPO, 'cli/orc.mjs'), ...args], { cwd: at, stdio: ['ignore', 'pipe', 'pipe'] }), out = [];
  c.stdout.on('data', (d) => out.push(d));
  c.on('close', () => { const text = Buffer.concat(out).toString(); try { done(JSON.parse(text)); } catch { fail(Error(`no JSON: ${text}`)); } });
});

test('the card takes every shader and pipeline of the painter, those of figures too', async () => {
  made();
  const said = await orc('see', '--size', '320x180', '--level', 'medium', '--json');
  assert.ok(Array.isArray(said.problems), JSON.stringify(said));
  // the file that isn't there is the only thing to say
  assert.deepEqual(said.problems.filter((p) => p.kind === 'shader' || p.kind === 'card'), []);
  assert.ok(said.problems.some((p) => /nobody\.glb/.test(`${p.where} ${p.what}`)), JSON.stringify(said.problems));
});
