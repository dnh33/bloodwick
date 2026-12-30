#!/usr/bin/env node
// Compiles every Blood code block in docs/blood.md with Blood 0.0.26.
// `blood` / `blood ok` blocks must pass `blood check`.
// `blood fail <expected>` blocks must fail `blood check` with a diagnostic containing `<expected>`.
// Set BLOOD=/path/to/blood if Blood 0.0.26 is not on PATH or in ORC_HOME.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLOOD, programOf } from '../cli/lib/tools.mjs';

const REQUIRED_VERSION = BLOOD;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const verbose = args.includes('--verbose');
const positional = args.filter((a) => !a.startsWith('-'));
const docPath = positional[0] ? path.resolve(positional[0]) : path.join(__dirname, 'blood.md');

function isExecutable(p) {
  try {
    fs.accessSync(p, fs.constants.X_OK);
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function findBlood() {
  const candidates = [];
  if (process.env.BLOOD) candidates.push(process.env.BLOOD);
  candidates.push(path.join(repoRoot, 'tools', 'blood'));
  candidates.push(path.join(repoRoot, '.toolchain', `blood-${REQUIRED_VERSION}`, 'blood'));
  candidates.push(programOf('blood'));
  if (process.env.HOME) {
    candidates.push(path.join(process.env.HOME, '.blood', 'bin', 'blood'));
    candidates.push(path.join(process.env.HOME, '.local', 'blood', 'blood'));
    candidates.push(path.join(process.env.HOME, '.cache', 'orc-blood', `blood-${REQUIRED_VERSION}`, 'blood'));
  }
  for (const c of candidates) {
    if (isExecutable(c)) return c;
  }
  const which = spawnSync('blood', ['--version'], { encoding: 'utf8' });
  if (which.status === 0) return 'blood';
  console.error(
    `Could not find Blood ${REQUIRED_VERSION}. Set BLOOD=/path/to/blood or put blood on PATH.`
  );
  process.exit(2);
}

function parseSnippets(markdown) {
  const lines = markdown.split(/\r?\n/);
  const snippets = [];
  let heading = '(top)';
  let inFence = false;
  let fenceInfo = '';
  let startLine = 0;
  let buf = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!inFence) {
      const h = line.match(/^#{1,6}\s+(.*)$/);
      if (h) heading = h[1].trim();
      const open = line.match(/^```(.*)$/);
      if (open) {
        if (open[1].includes('`')) {
          console.error(
            `Line ${i + 1}: backtick in fence info string breaks CommonMark parsing; remove backticks from expected text.`
          );
          process.exit(1);
        }
        inFence = true;
        fenceInfo = open[1].trim();
        startLine = i + 1;
        buf = [];
      }
    } else if (/^```\s*$/.test(line)) {
      snippets.push({
        index: snippets.length + 1,
        line: startLine,
        heading,
        info: fenceInfo,
        code: buf.join('\n') + '\n',
      });
      inFence = false;
      fenceInfo = '';
      buf = [];
    } else {
      buf.push(line);
    }
  }
  if (inFence) {
    throw new Error(`Unclosed code fence starting at line ${startLine}`);
  }
  return snippets;
}

const blood = findBlood();
const verRun = spawnSync(blood, ['--version'], { encoding: 'utf8' });
if (verRun.status !== 0) {
  console.error(`Failed to run ${blood} --version:\n${verRun.stderr || verRun.stdout}`);
  process.exit(2);
}
const versionText = (verRun.stdout || verRun.stderr).trim();
if (!versionText.includes(REQUIRED_VERSION)) {
  console.error(`Expected Blood ${REQUIRED_VERSION}, got: ${versionText}`);
  process.exit(2);
}
console.log(versionText);

const markdown = fs.readFileSync(docPath, 'utf8');
const allFences = parseSnippets(markdown);
const checks = [];

for (const s of allFences) {
  if (s.info === 'sh' || s.info === 'bash' || s.info === 'text') continue;
  if (s.info === 'blood' || s.info === 'blood ok') {
    checks.push({ ...s, expectPass: true, expectDiag: null });
  } else if (s.info === 'blood fail' || s.info.startsWith('blood fail ')) {
    const expectDiag = s.info.slice('blood fail'.length).trim();
    if (!expectDiag) {
      console.error(
        `Line ${s.line}: "blood fail" must include expected diagnostic text (e.g. "blood fail old_syntax").`
      );
      process.exit(1);
    }
    checks.push({ ...s, expectPass: false, expectDiag });
  } else {
    console.error(
      `Line ${s.line}: unrecognized fence "${s.info || '(bare)'}". Tag every fence as blood ok, blood fail <expected>, or sh.`
    );
    process.exit(2);
  }
}

if (checks.length === 0) {
  console.error(`No Blood snippets found in ${docPath}`);
  process.exit(2);
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-blood-snippets-'));
const cacheDir = path.join(tmpRoot, 'cache');
fs.mkdirSync(cacheDir, { recursive: true });

const env = {
  ...process.env,
  BLOOD_CACHE_DIR: cacheDir,
  BLOOD_TOOLCHAIN: 'local',
  BLOOD_CALLS: 'off',
  BLOOD_JOBS: process.env.BLOOD_JOBS || '2',
};

let failures = 0;
let okCount = 0;
let failCount = 0;

try {
  for (let i = 0; i < checks.length; i++) {
    const s = checks[i];
    const pkgDir = path.join(tmpRoot, `s_${String(i + 1).padStart(2, '0')}`);
    const srcDir = path.join(pkgDir, 'src');
    fs.mkdirSync(srcDir, { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'package.blood'), 'Package { name: "snippet" }\n');

    const hasNs = /^\s*namespace\s+/m.test(s.code);
    const source = hasNs ? s.code : `namespace snippet\n\n${s.code}`;
    fs.writeFileSync(path.join(srcDir, 'snippet.blood'), source);

    const run = spawnSync(blood, ['--json', 'check'], {
      cwd: pkgDir,
      env,
      encoding: 'utf8',
    });

    let parsed = null;
    try {
      parsed = JSON.parse((run.stdout || '').trim());
    } catch {
      parsed = null;
    }

    const passed = run.status === 0 && parsed?.ok === true;
    const compilerRejected =
      run.status === 1 && parsed?.ok === false && Array.isArray(parsed.diagnostics) && parsed.diagnostics.length > 0;

    if (s.expectPass) {
      okCount++;
      if (passed) {
        console.log(`ok   line ${String(s.line).padStart(3)}  [pass]  ${s.heading}`);
      } else {
        failures++;
        console.error(`FAIL line ${String(s.line).padStart(3)}  [expected pass, got exit ${run.status}]  ${s.heading}`);
        console.error(run.stdout || run.stderr);
      }
    } else {
      failCount++;
      const firstDiag = compilerRejected ? String(parsed.diagnostics[0]).split('\n')[0] : '';
      const normalizedDiag = firstDiag.replace(/`/g, '');
      if (compilerRejected && normalizedDiag.includes(s.expectDiag)) {
        console.log(`ok   line ${String(s.line).padStart(3)}  [fail]  ${s.heading}`);
        if (verbose) console.log(`     -> ${firstDiag}`);
      } else if (compilerRejected) {
        failures++;
        console.error(
          `FAIL line ${String(s.line).padStart(3)}  [wrong diagnostic]  ${s.heading}`
        );
        console.error(`     expected: ${s.expectDiag}`);
        console.error(`     actual:   ${firstDiag}`);
      } else {
        failures++;
        console.error(
          `FAIL line ${String(s.line).padStart(3)}  [expected compiler error, got exit ${run.status}]  ${s.heading}`
        );
        console.error(run.stdout || run.stderr);
      }
    }
  }
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`\n${failures} of ${checks.length} snippet checks failed.`);
  process.exit(1);
}
console.log(`\n${checks.length}/${checks.length} snippets verified (${okCount} pass, ${failCount} fail).`);
