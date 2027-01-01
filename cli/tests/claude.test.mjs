// The second Claude of orc judge --ask, with a made-up Claude Code.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';
import { ask, reach, theirs } from '../lib/claude.mjs';
import { game } from './kit.mjs';

const g = game(({ write }) => write('claude.mjs', `import fs from 'node:fs';
const args = process.argv.slice(2), say = (x) => process.stdout.write(JSON.stringify(x) + '\\n');
if (args[0] === 'auth') { console.log(JSON.stringify({ loggedIn: !process.env.OUT })); process.exit(); }
const { content } = JSON.parse(fs.readFileSync(0, 'utf8')).message;
if (/LIMIT/.test(content[1].text)) { say({ type: 'result', is_error: true, result: 'You have reached your usage limit' }); process.exit(1); }
if (/NOTHING/.test(content[1].text)) { console.error('it broke'); process.exit(1); }
say({ type: 'system' });
say({ type: 'result', is_error: false, result: JSON.stringify({ args, files: fs.readdirSync('.'), system: fs.readFileSync('system.txt', 'utf8'), content }) });
`));
after(() => g.end());
const claude = [process.execPath, g.file('claude.mjs')], put = (f, t) => { fs.mkdirSync(path.dirname(g.file(f)), { recursive: true }); fs.writeFileSync(g.file(f), t); };

test('it says whether Claude Code is here and signed in', async () => {
  assert.deepEqual(await reach(claude), { claude: true });
  assert.match((await reach(claude, { ...process.env, OUT: '1' })).why, /nobody is signed in/);
  assert.match((await reach(g.file('no-such-program'))).why, /not here/);
});

test('npm on Windows leaves a claude.cmd: what stands behind it is started', () => {
  const pack = 'npm/node_modules/@anthropic-ai/claude-code', seen = () => theirs({ PATH: g.file('npm'), USERPROFILE: g.at }, { windows: true });
  assert.match(seen()[0], /claude\.exe$/);
  put('npm/claude.cmd', ''); put(`${pack}/package.json`, '{"bin":{"claude":"cli.js"}}'); put(`${pack}/cli.js`, '');
  assert.deepEqual(seen(), [process.execPath, g.file(`${pack}/cli.js`)]);
  put(`${pack}/package.json`, '{"bin":{"claude":"bin/claude.exe"}}'); put(`${pack}/bin/claude.exe`, '');
  assert.deepEqual(seen(), [g.file(`${pack}/bin/claude.exe`)]);
});

test('it asks with one picture, without tools and in an empty folder, and says why there is no answer', async () => {
  const of = (text, who = claude) => ask({ text, picture: Buffer.from('a picture'), system: 'Judge it.', model: 'sonnet', claude: who }), { args, files, system, content } = JSON.parse((await of('Which is real?')).answer);
  for (const a of ['--tools=', '--strict-mcp-config', '--setting-sources=', '--model=sonnet']) assert.ok(args.includes(a), a);
  assert.deepEqual([files, system, content[1].text], [['system.txt'], 'Judge it.', 'Which is real?']);
  assert.equal(Buffer.from(content[0].source.data, 'base64').toString(), 'a picture');
  assert.deepEqual(await of('OVER THE LIMIT'), { why: 'You have reached your usage limit' });
  assert.deepEqual(await of('NOTHING'), { why: 'it broke' });
  assert.match((await of('x', g.file('no-such-program'))).why, /ENOENT/);
});
