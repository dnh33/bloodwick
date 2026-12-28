#!/usr/bin/env node
// Runs the unit tests of the engine's own packages, with the pinned compiler that `orc doctor --install` brings.
// Usage: node tools/test-packages.mjs [NAME...]      kit, plain, model, ...; without names every package of the workspace
// They run as programs of this computer, so they need its own clang, 16 or newer. Exit code: 0 all right, 1 not, 2 nothing was tested.
import fs from 'node:fs';
import path from 'node:path';
import { inLine } from '../cli/lib/line.mjs';
import { bringPackages } from '../cli/lib/project.mjs';
import { runBlood, systemClang } from '../cli/lib/tools.mjs';

const root = path.join(import.meta.dirname, '..');
const stop = (what, fix) => { console.error(`test-packages: ${what}. ${fix}`); process.exit(2); };
if (systemClang() < 16) stop('this computer has no clang 16 or newer', 'Install it; `orc doctor` names the command for this computer');
// By its folder: a bare name may also be a function's, and then only the tests that reach that one run.
const folder = (name) => ['', 'kit/', 'packages/'].map((at) => at + name).find((at) => fs.existsSync(path.join(root, at, 'package.blood'))) ?? stop(`there is no package ${name}`, 'Name one of the workspace, or none for all of them');
const folders = process.argv.slice(2).map(folder);
try {
  const code = await inLine(root, 'test-packages', async () => {
    await bringPackages(root);
    let worst = 0;
    for (const name of folders.length ? folders : [null]) {
      const r = await runBlood(['test', ...(name ? [name] : [])], { cwd: root });
      process.stdout.write(r.out);
      process.stderr.write(r.err);
      if (r.code !== 0) worst = 1;
    }
    return worst;
  });
  process.exitCode = code;
} catch (e) { if (e.name !== 'Stopped') throw e; stop(e.message, e.fix); }
