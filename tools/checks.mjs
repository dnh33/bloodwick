#!/usr/bin/env node
// Every test of this repo in parts that can run side by side, each on a computer of its own. GitHub runs them so for each pull request
// (.github/workflows/checks.yml), and the same line runs one part here.
// Usage: node tools/checks.mjs PART [--out FOLDER]    one part. FOLDER gets PART.json, the whole output of what failed, and pictures
//        node tools/checks.mjs --list                 the parts as JSON
// What fails is run once more, alone: a few tests measure time and can fail on a crowded computer. A test that passes only then
// counts as passed and is named as such, so that nobody has to guess and nothing is hidden. More than three failures: no second try.
// Exit code: 0 all right, 1 something failed, 2 there is no such part.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..'), node = process.execPath, orc = path.join(root, 'cli/orc.mjs');
const MACHINES = 4;                            // how many share orc's other tests
// The longest of those, dealt out first so that no computer gets them all. Measured on GitHub, in rounds of four: longest first,
// then the other way round, and so on. A new test that takes over a minute belongs in here. Only the time hangs on this list, never whether a test runs.
const SLOW = ['views', 'marks', 'frost', 'own-pictures', 'places', 'close-light', 'own-surface', 'clear-water', 'faces', 'every-lamp', 'values', 'tracks', 'sun-closeup', 'modelbench', 'figures', 'open', 'hidden-walls', 'bones', 'publish', 'card', 'still-room', 'see', 'wax', 'surfaces', 'smooth-metal', 'corners', 'railing', 'short-film', 'gun', 'jumpers', 'hunt', 'saves', 'eyes', 'stand', 'first-person', 'seats'];
// These take a computer each, or two: then the first runs the tests whose names match, and the second all the others.
const LONG = { make: null, model: 'bones|clip|from anywhere' };
const OLD = 'deb49f5';                         // version 0.1.0: a hash is in every clone, a tag isn't
const all = fs.readdirSync(path.join(root, 'cli/tests')).filter((f) => f.endsWith('.test.mjs')).map((f) => f.slice(0, -9)).sort();
const own = (name, ...how) => ({ name: `orc: ${name}`, run: [node, '--test', ...how, `cli/tests/${name}.test.mjs`] });
const tool = (name, ...run) => ({ name, run: [node, ...run] });

/** A small game made new, and then checked, drawn or both. */
const starter = (name, check = true, see = true) => ({ name: `starter: ${name}${check ? ', checked' : ''}${see ? ', drawn' : ''}`, run: ['bash', '-euc', `
  game=$(mktemp -d)/${name}
  "$0" "$1" new "$game" --from ${name}
  cd "$game"
  ${check ? '"$0" "$1" check' : ''}
  ${see ? `"$0" "$1" see --at 2s --out "$2/${name}.png"` : ''}`, node, orc, '{out}'] });

const parts = {
  engine: { side: 2, tests: [
    tool('the kit\'s shaders are the ones written', 'kit/plain/make-shader.mjs', '--check'),
    tool('copies in packages/', 'tools/check-copied.mjs'),
    tool('the check of copies, its tests', 'tools/check-copied-test.mjs'),
    tool('the language guide\'s examples', 'docs/check-snippets.mjs'),
    tool('the packages\' tests', 'tools/test-packages.mjs'),
  ] },
  guard: { side: 2, tests: [
    tool('the guard over the whole history', 'tools/guard.mjs'),
    tool('the guard\'s own tests', 'tools/guard-test.mjs'),
    tool('the release script\'s tests', 'tools/release-test.mjs'),
  ] },
  upgrade: { side: 1, tests: [tool('old games get here', 'tools/try-upgrade.mjs', OLD)] },
  space: { side: 1, tests: [starter('space')] },
  'arena-1': { side: 1, tests: [starter('arena', true, false)] },
  'arena-2': { side: 1, tests: [starter('arena', false, true)] },
  walk: { side: 1, tests: [starter('walk')] },
};
for (const [name, half] of Object.entries(LONG)) {
  if (!half) parts[name] = { side: 1, tests: [own(name)] };
  else ['name', 'skip'].forEach((which, i) => { parts[`${name}-${i + 1}`] = { side: 1, tests: [own(name, `--test-${which}-pattern=${half}`)] }; });
}
const others = all.filter((n) => !Object.hasOwn(LONG, n)), dealt = [...SLOW.filter((n) => others.includes(n)), ...others.filter((n) => !SLOW.includes(n))];
for (let i = 0; i < MACHINES; i++) parts[`orc-${i + 1}`] = { side: 2, tests: dealt.filter((_, n) => n % MACHINES === i).map((n) => own(n)) };

const args = process.argv.slice(2), at = args.indexOf('--out');
const out = path.resolve(at < 0 ? fs.mkdtempSync(path.join(os.tmpdir(), 'checks-')) : args.splice(at, 2)[1]);
if (args[0] === '--list') { console.log(JSON.stringify(Object.keys(parts))); process.exit(0); }
const part = Object.hasOwn(parts, args[0] ?? '') ? parts[args[0]] : null;
if (!part) { console.error(`checks: there is no part ${args[0] ?? '(none named)'}. The parts are: ${Object.keys(parts).join(', ')}`); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

// No graphics card there: drawing takes its time.
const env = { ORC_PATIENCE: '600', ORC_STEP_PATIENCE: '300', ORC_SIDE: '2', ...process.env };
const run = ({ name, run: [command, ...rest] }) => new Promise((done) => {
  const from = Date.now(), heard = [];
  const child = spawn(command, rest.map((a) => (a === '{out}' ? out : a)), { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => heard.push(d));
  const end = (code) => done({ name, ok: code === 0, seconds: Math.round((Date.now() - from) / 1000), text: Buffer.concat(heard).toString() });
  child.on('error', (e) => { heard.push(Buffer.from(String(e))); end(1); });
  child.on('close', end);
});
/** Of a failed test what tells most: from the first line that says so, else its end. */
const telling = (text) => {
  const lines = text.split('\n'), first = lines.findIndex((l) => /^\s*(✖|not ok|FAIL|WRONG|error|Error|AssertionError)/.test(l));
  return lines.slice(first < 0 ? -40 : Math.max(0, first - 2)).slice(0, 60).join('\n').slice(0, 4000);
};

const waiting = [...part.tests], results = [];
await Promise.all(Array.from({ length: part.side }, async () => {
  for (let t = waiting.shift(); t; t = waiting.shift()) {
    const r = await run(t);
    results.push({ ...r, test: t, tries: 1 });
    console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name} ${r.seconds}s`);
  }
}));
const failed = results.filter((r) => !r.ok);
if (failed.length <= 3) {
  for (const r of failed) {
    const again = await run(r.test);
    r.tries = 2;
    r.first = telling(r.text);
    if (again.ok) r.ok = true; else r.text = again.text;
    console.log(`${again.ok ? 'ok  ' : 'FAIL'} ${r.name} ${again.seconds}s, second try, alone`);
  }
}
for (const r of results.filter((x) => !x.ok)) {
  fs.writeFileSync(path.join(out, `${r.name.replace(/[^a-z0-9]+/gi, '-')}.log`), r.text);
  console.log(`\n===== ${r.name}\n${r.text.slice(-20000)}`);
}
const said = results.map(({ name, ok, seconds, tries, text, first }) => ({ name, ok, seconds, tries, ...(ok ? {} : { why: telling(text) }), ...(first ? { first } : {}) }));
fs.writeFileSync(path.join(out, `${args[0]}.json`), JSON.stringify({ part: args[0], tests: said }, null, 1));
if (process.env.GITHUB_STEP_SUMMARY) {
  const row = (r) => `| ${r.ok ? (r.tries > 1 ? '⚠️ passed at the second try' : '✅') : '❌ failed'} | ${r.name} | ${r.seconds} s |`;
  const why = said.filter((r) => r.why).map((r) => `\n<details open><summary>${r.name}</summary>\n\n\`\`\`text\n${r.why.replaceAll('```', '` ` `')}\n\`\`\`\n</details>\n`);
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `| | Test | |\n|---|---|---|\n${said.map(row).join('\n')}\n${why.join('')}`);
  for (const r of said) if (!r.ok || r.tries > 1) console.log(`::${r.ok ? 'warning' : 'error'} title=${r.name}::${r.ok ? 'Passed only at the second try, alone' : 'Failed'}`);
}
process.exitCode = said.some((r) => !r.ok) ? 1 : 0;
