// What an agent reads first has to be true: every command is named, every link leads somewhere, every way in ends at AGENTS.md. Needs no tools.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { readPlay } from '../web/play.js';

const repo = path.join(import.meta.dirname, '../..'), read = (f) => fs.readFileSync(path.join(repo, f), 'utf8'), SKILL = 'skills/orc-blood/SKILL.md';
const commands = JSON.parse(spawnSync(process.execPath, [path.join(repo, 'cli/orc.mjs'), 'help', '--json'], { encoding: 'utf8' }).stdout).commands.map((c) => c.command);

test('CLAUDE.md and GEMINI.md only lead to AGENTS.md', () => {
  assert.equal(read('CLAUDE.md'), '@AGENTS.md\n');
  assert.equal(read('GEMINI.md'), '@./AGENTS.md\n');
});

test('the skill has the head that agents look for', () => {
  const [, head, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(read(SKILL)), is = Object.fromEntries(head.split('\n').map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));
  assert.deepEqual(Object.keys(is), ['name', 'description', 'license']);
  assert.equal(is.name, path.basename(path.dirname(SKILL)));
  assert.equal(is.license, 'MIT OR Apache-2.0');
  assert.ok(is.description.length <= 1024 && !/: |[<>]/.test(is.description), 'one plain line of YAML');
  assert.ok(body.split('\n').length < 250);
});

test('skill and llms.txt name every command of orc and no other', () => {
  assert.ok(commands.length >= 10);
  const skill = read(SKILL), rows = [...skill.matchAll(/^\| `(\w+)` \|/gm)].map((m) => m[1]).slice(1);      // the first is the table's head
  assert.deepEqual(rows.toSorted(), commands.toSorted());
  assert.deepEqual(/The commands are ([^.]*)\./.exec(read('llms.txt'))[1].split(/, | and /).toSorted(), commands.toSorted());
  for (const f of [SKILL, 'llms.txt']) for (const [, c] of read(f).matchAll(/\borc(?:\.mjs)? ([a-z]+)\b/g)) if (c !== 'help') assert.ok(commands.includes(c), `${f} speaks of orc ${c}`);
});

test('every link in llms.txt leads to a file, and every starter that is named is there', () => {
  const links = [...read('llms.txt').matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]);
  assert.ok(links.includes(SKILL) && links.includes('AGENTS.md'));
  for (const l of links) assert.ok(fs.existsSync(path.join(repo, l)), l);
  for (const f of [SKILL, 'llms.txt']) for (const [, s] of read(f).matchAll(/--from (\w+)/g)) assert.ok(fs.existsSync(path.join(repo, 'starters', s, 'game')), `${f}: ${s}`);
});

test('the guide of a new game: its play can be read, and it says how a starter becomes another game', () => {
  const guide = read('docs/AGENTS.template.md'), example = /```\n(# plays\/win\.play\n[\s\S]*?)```/.exec(guide)[1], play = readPlay(example);
  assert.deepEqual([play.wrong, play.orders.map((o) => o.kind)], [[], ['wait', 'until', 'expect', 'see']]);
  assert.match(guide, /\n## Make the starter your own\n/);
  assert.match(read(SKILL), /"Make the starter your own"/);
  for (const c of commands) if (c !== 'new') assert.match(guide, new RegExp(`^orc ${c}\\b`, 'm'), `the guide doesn't name orc ${c}`);
});
