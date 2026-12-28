// The parts under every command: options, the line, answers and exit codes. Needs no tools; takes a second.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { options } from '../lib/say.mjs';
import { APART, WINDOWS, importable, interrupt } from './windows.mjs';

const CLI = path.join(import.meta.dirname, '..'), ORC = path.join(CLI, 'orc.mjs');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orc-test-'));
const orc = (args, more = {}) => spawnSync(process.execPath, [ORC, ...args], { encoding: 'utf8', ...more });

test('options: values, switches, minus signs, and a hint for a wrong one', () => {
  const o = options(['a', '--from', '-3,2,5', '--film', '--at=60', 'b'], { from: true, film: false, at: true });
  assert.deepEqual(o, { named: { from: '-3,2,5', film: true, at: '60' }, plain: ['a', 'b'] });
  assert.throws(() => options(['--fro', '1'], { from: true }), (e) => e.name === 'Stopped' && /--from/.test(e.fix));
  assert.throws(() => options(['--from'], { from: true }), /needs a value/);
  assert.throws(() => options(['--from', '--film'], { from: true, film: false }), /needs a value/);
  assert.throws(() => options(['--film=yes'], { film: false }), /takes no value/);
});

test('an unknown command counts for nothing: exit code 2, as text and as JSON', () => {
  const a = orc(['dance']), b = orc(['dance', '--json']);
  assert.equal(a.status, 2);
  assert.match(a.stdout, /Do: It is one of: doctor/);
  assert.equal(b.status, 2);
  const j = JSON.parse(b.stdout);
  assert.equal(j.verdict, 'void');
  assert.equal(j.exit, 2);
});

test('--json anywhere, -h, help for what there isn\'t, and names that every object has', () => {
  assert.equal(JSON.parse(orc(['--json']).stdout).commands[0].command, 'doctor');
  assert.equal(JSON.parse(orc(['--json', 'dance']).stdout).verdict, 'void');
  for (const args of [['doctor', '-h'], ['help', 'doctor'], ['doctor', '--help']]) { const r = orc(args); assert.equal(r.status, 0); assert.match(r.stdout, /--install/); }
  const none = orc(['help', 'nope']);
  assert.equal(none.status, 2);
  assert.match(none.stdout, /WRONG {2}orc help: there is no command "nope"/);
  assert.equal(orc(['toString']).status, 2);
  assert.throws(() => options(['--toString'], {}), /there is no --toString/);
  assert.throws(() => options(['--at='], { at: true }), /needs a value/);
  assert.throws(() => options(['-x'], {}), /there is no -x/);
  assert.equal(JSON.parse(orc(['doctor', '--again', '--json']).stdout).problems[0].where, 'orc doctor');
});

test('an old Node is told so in plain words, by every command, before anything else is loaded', () => {
  // The number is changed before orc.mjs is read. That an old Node can read the file itself, a look at its words has to say.
  const old = (...args) => orc(args, { env: { ...process.env, NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent('Object.defineProperty(process.versions,"node",{value:"18.19.1"})')}` } });
  for (const [args, exit] of [[['doctor'], 1], [['new', 'x', '--from', 'arena'], 2], [['--version'], 2], [[], 2]]) {
    const a = old(...args), j = JSON.parse(old(...args, '--json').stdout);
    assert.equal(a.status, exit);
    assert.match(a.stdout, /^WRONG {2}node: this computer has Node 18\.19\.1, and orc needs 22 or newer\n {7}Do: Install a newer Node/);
    assert.equal(a.stderr, '');
    assert.equal(j.exit, exit);
    assert.equal(j.problems[0].where, 'node');
  }
  const words = fs.readFileSync(ORC, 'utf8').replace(/^\/\/.*$/gm, '');
  assert.ok(!/\?\.|\?\?|\bawait\b|^import\s/m.test(words), 'Node 12 can\'t read that');
});

test('doctor without any tools: fail, exit code 1, and each missing thing with the command that brings it', () => {
  const home = temp(), r = orc(['doctor', '--json'], { env: { ...process.env, ORC_HOME: home } }), j = JSON.parse(r.stdout);
  assert.equal(r.status, 1);
  assert.equal(j.verdict, 'fail');
  for (const name of ['blood', 'llvm', 'playwright', 'browser']) assert.match(j.problems.find((p) => p.where === name).fix, /orc doctor --install/);
  assert.ok(!j.checks.some((c) => ['builds', 'draws'].includes(c.name)), 'it can\'t have tried anything');
  fs.rmSync(home, { recursive: true });
});

test('doctor on a computer without Git: said with the way to get it, and the rest is looked at all the same', () => {
  const home = temp(), look = (PATH) => JSON.parse(orc(['doctor', '--json'], { env: { ...process.env, ORC_HOME: home, PATH } }).stdout), git = (j) => j.checks.find((c) => c.name === 'git');
  const without = look(home), problem = without.problems.find((p) => p.where === 'git');
  assert.equal(git(without).ok, false);
  assert.match(problem.what, /no Git/);
  assert.match(problem.fix, /git|xcode-select/i);
  assert.ok(without.problems.some((p) => p.where === 'blood'), 'it goes on after that');
  if (WINDOWS) { fs.rmSync(home, { recursive: true }); return; }      // no script can stand for a program there
  // One that only says that it isn't there, as on a Mac without Xcode's tools.
  fs.writeFileSync(path.join(home, 'git'), '#!/bin/sh\necho no developer tools >&2\nexit 1\n', { mode: 0o755 });
  assert.equal(git(look(home)).ok, false);
  fs.writeFileSync(path.join(home, 'git'), '#!/bin/sh\n[ "$1" = --version ] && echo git version 2.39.5\n', { mode: 0o755 });
  assert.deepEqual([git(look(home)).ok, git(look(home)).what], [true, 'Git 2.39.5']);
  fs.rmSync(home, { recursive: true });
});

const waiter = `import { inLine } from ${importable(path.join(CLI, 'lib/line.mjs'))}; import fs from 'node:fs'; import { setTimeout as wait } from 'node:timers/promises';
const [, folder, name, ms] = process.argv; await inLine(folder, name, async () => { fs.appendFileSync(folder + '/log', '(' ); await wait(+ms); fs.appendFileSync(folder + '/log', ')'); });`;
const run = (folder, name, ms) => { const c = spawn(process.execPath, ['--input-type=module', '-e', waiter, folder, name, String(ms)], { ...APART, stdio: ['ignore', 'ignore', 'pipe'] }); c.err = ''; c.stderr.on('data', (d) => { c.err += d; }); c.over = new Promise((r) => c.on('close', r)); return c; };

test('what to run is called as one calls it here: without an installed orc, node and the file', () => {
  const home = temp(), env = { ...process.env, ORC_HOME: home, PATH: home }, text = orc(['doctor'], { env }).stdout, short = JSON.parse(orc(['doctor', '--json'], { env }).stdout);
  assert.match(text, /Do: Run: node ['"]?(?:\/|[A-Z]:\/).*\/orc\.mjs['"]? doctor --install\n/);
  assert.ok(!/: orc doctor/.test(text));
  assert.equal(short.problems.find((p) => p.where === 'blood').fix, 'Run: orc doctor --install');
  if (WINDOWS) fs.writeFileSync(path.join(home, 'orc.cmd'), `"node"  "${ORC}" %*\r\n`); else fs.symlinkSync(ORC, path.join(home, 'orc'));
  assert.match(orc(['doctor'], { env }).stdout, /Do: Run: orc doctor --install\n/);
  fs.rmSync(home, { recursive: true });
});

test('the line: many at once, one at a time', async () => {
  const folder = temp(), all = Array.from({ length: 6 }, (_, i) => run(folder, `job ${i}`, 60));
  assert.deepEqual(await Promise.all(all.map((c) => c.over)), [0, 0, 0, 0, 0, 0]);
  assert.equal(fs.readFileSync(path.join(folder, 'log'), 'utf8'), '()()()()()()');
  assert.ok(all.some((c) => /waiting: job \d works/.test(c.err)));
  assert.deepEqual(fs.readdirSync(path.join(folder, '.orc/line')), []);
  fs.rmSync(folder, { recursive: true });
});

test('the line: who was killed at work holds nobody up', async () => {
  const folder = temp(), first = run(folder, 'first', 60000);
  while (!fs.existsSync(path.join(folder, 'log'))) await new Promise((r) => { setTimeout(r, 20); });
  first.kill('SIGKILL');
  await first.over;
  assert.equal(await run(folder, 'second', 10).over, 0);
  assert.equal(fs.readFileSync(path.join(folder, 'log'), 'utf8'), '(()');
  fs.rmSync(folder, { recursive: true });
});

test('the line: an empty file and many dead ones hold nobody up, and still one at a time', async () => {
  const folder = temp(), line = path.join(folder, '.orc/line'), dead = spawnSync(process.execPath, ['-e', '']).pid;
  fs.mkdirSync(line, { recursive: true });
  for (const [f, t] of [['works', ''], ['1', ''], ['2', `${dead} 2 gone`], ['clears', `${dead} 0.5`]]) fs.writeFileSync(path.join(line, f), t);
  const all = Array.from({ length: 5 }, (_, i) => run(folder, `job ${i}`, 30));
  assert.deepEqual(await Promise.all(all.map((c) => c.over)), [0, 0, 0, 0, 0]);
  assert.equal(fs.readFileSync(path.join(folder, 'log'), 'utf8'), '()()()()()');
  assert.deepEqual(fs.readdirSync(line), []);
  fs.rmSync(folder, { recursive: true });
});

test('the line: ended from outside it leaves, with the code everybody expects', async () => {
  for (const [signal, code] of WINDOWS ? [['SIGBREAK', 149]] : [['SIGTERM', 143], ['SIGINT', 130]]) {
    const folder = temp(), c = run(folder, 'long', 60000);
    while (!fs.existsSync(path.join(folder, 'log'))) await new Promise((r) => { setTimeout(r, 20); });
    interrupt(c, signal);
    assert.equal(await c.over, code);
    assert.deepEqual(fs.readdirSync(path.join(folder, '.orc/line')), []);
    fs.rmSync(folder, { recursive: true });
  }
});
