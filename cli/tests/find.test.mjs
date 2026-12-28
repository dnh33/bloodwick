// Which program is started on Windows: never one that lies in the folder one stands in.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { ofWindows, program } from '../lib/find.mjs';
import { WINDOWS, importable } from './windows.mjs';

const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-find-'));
after(() => fs.rmSync(at, { recursive: true, force: true }));

test('the first on the path counts, and no folder that depends on where one stands', () => {
  const env = { SystemRoot: 'D:\\Win', PATH: '.;;tools;C:here;"C:\\with ; in it";C:\\one;C:\\two' }, asked = [];
  const find = (there) => program('git', env, { windows: true, has: (f) => { asked.push(f); return there.includes(f); } });
  assert.equal(find(['git.exe', 'C:\\one\\git.exe', 'C:\\two\\git.exe']), 'C:\\one\\git.exe');
  assert.equal(find([]), 'D:\\Win\\System32\\git.exe');
  assert.ok(asked.includes('C:\\with ; in it\\git.exe'), asked.join());
  assert.ok(asked.every((f) => path.win32.isAbsolute(f)), asked.join());
  assert.equal(program('git', env, { windows: false }), 'git');
  assert.equal(ofWindows('tar', {}), 'C:\\Windows\\System32\\tar.exe');
});

test('a git.exe and a clang.exe in the folder one stands in are not run', { skip: !WINDOWS }, () => {
  // whoami stands for a program that somebody put there: it doesn't know what it is asked and says so.
  for (const f of ['git', 'clang']) fs.copyFileSync(ofWindows('whoami'), path.join(at, `${f}.exe`));
  const text = `import { spawnSync } from 'node:child_process'; import { program } from ${importable(path.join(import.meta.dirname, '../lib/find.mjs'))};
    console.log(JSON.stringify([spawnSync('git', ['--version']).status, String(spawnSync(program('git'), ['--version']).stdout), program('clang')]));`;
  // Some shells tell Windows not to look there. Most don't.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'nodefaultcurrentdirectoryinexepath'));
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', text], { cwd: at, env, encoding: 'utf8' }), [bare, git, clang] = JSON.parse(r.stdout);
  assert.notEqual(bare, 0, 'the test itself: by its bare name the wrong one runs');
  assert.match(git, /^git version/);
  assert.notEqual(path.dirname(clang).toLowerCase(), at.toLowerCase());
});
