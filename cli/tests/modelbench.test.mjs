// orc bench, with a made-up Claude Code that writes one small model with a mistake in it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, test } from 'node:test';
import { ask, keeper, putInto, reach, serve, theirs } from '../lib/bench.mjs';
import { launch } from '../lib/browser.mjs';
import { GENERATOR } from '../lib/make.mjs';
import { bringMaker } from '../lib/maker.mjs';
import { game } from './kit.mjs';

const SCRIPT = `from kit import *
TRIS = {'game': 600}
def build(level):
    oak = material('oak', '#7A5230', 'wood', .6)
    box('body', (.2, .1, .1), (0, 0, .05), oak)
    box('knob', (.02, .02, .02), (0, 0, .11), oak, colour=1)
`;
const g = game(({ write }) => {
  write('claude.mjs', `import fs from 'node:fs';
const [first] = process.argv.slice(2), say = (x) => process.stdout.write(JSON.stringify(x) + '\\n');
if (first === 'auth') { console.log(JSON.stringify({ loggedIn: !process.env.OUT })); process.exit(); }
const { content } = JSON.parse(fs.readFileSync(0, 'utf8')).message, text = content.at(-1).text;
fs.appendFileSync(process.env.HEARD, JSON.stringify({ args: process.argv.slice(2), files: fs.readdirSync('.'), text, pictures: content.length - 1 }) + '\\n');
if (/WRONG MODEL/.test(text)) { say({ type: 'result', is_error: true, result: 'There is an issue with the selected model (nope)' }); process.exit(1); }
if (/OVER THE LIMIT/.test(text)) { say({ type: 'result', is_error: true, result: 'You have reached your usage limit' }); process.exit(1); }
const slow = /SLOW/.test(text) ? 'for _ in range(12_000_000): pass\\n' : '', named = (n, script) => '<say>Here.</say>\\n<name>' + n + '</name>\\n<script>\\n' + script + '</script>';
const answer = /BROKEN|build\\(:/.test(text) ? named('Broken chest', 'def build(:\\n') : /CHECK YOUR OWN WORK/.test(text) ? '<say>fine</say>' : /LINES OF YOUR SCRIPT FAILED/.test(text) ? "<say>Mended.</say>\\n<edit>\\n<<<<<<< FIND\\n    box('knob', (.02, .02, .02), (0, 0, .11), oak, colour=1)\\n=======\\n    box('knob', (.02, .02, .02), (0, 0, .11), oak)\\n>>>>>>> END\\n</edit>" : named('Oak box', ${JSON.stringify(SCRIPT)} + slow);
for (let i = 0; i < answer.length; i += 50) say({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: answer.slice(i, i + 50) } } });
say({ type: 'result', is_error: false, result: answer, stop_reason: 'end_turn' });
`);
  write('assets/oak_chest.glb', 'somebody\'s own');
});
after(() => g.end());
const heard = g.file('heard.txt'), claude = [process.execPath, g.file('claude.mjs')], env = { ...process.env, HEARD: heard }, all = () => fs.readFileSync(heard, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
process.env.HEARD = heard;
/** The smallest file that says orc made it. */
const glb = (() => { const json = Buffer.from(JSON.stringify({ asset: { version: '2.0', generator: GENERATOR } }).padEnd(80)), b = Buffer.alloc(20 + json.length); b.write('glTF'); b.writeUInt32LE(2, 4); b.writeUInt32LE(b.length, 8); b.writeUInt32LE(json.length, 12); b.write('JSON', 16); json.copy(b, 20); return b.toString('base64'); })();

test('it says whether Claude Code is here and signed in', async () => {
  assert.deepEqual(await reach(claude, env), { claude: true });
  assert.match((await reach(claude, { ...env, OUT: '1' })).why, /nobody is signed in/);
  assert.match((await reach(g.file('no-such-program'), env)).why, /not here/);
});

test('npm on Windows leaves a claude.cmd: what stands behind it is started', () => {
  const at = g.file('npm'), pack = 'npm/node_modules/@anthropic-ai/claude-code', put = (f, t) => { fs.mkdirSync(path.dirname(g.file(f)), { recursive: true }); fs.writeFileSync(g.file(f), t); }, seen = () => theirs({ PATH: at, USERPROFILE: g.at }, { windows: true });
  assert.match(seen()[0], /claude\.exe$/);
  put('npm/claude.cmd', ''); put(`${pack}/package.json`, '{"bin":{"claude":"cli.js"}}'); put(`${pack}/cli.js`, ''); assert.deepEqual(seen(), [process.execPath, g.file(`${pack}/cli.js`)]);
  put(`${pack}/package.json`, '{"bin":{"claude":"bin/claude.exe"}}'); put(`${pack}/bin/claude.exe`, ''); assert.deepEqual(seen(), [g.file(`${pack}/bin/claude.exe`)]);
});

test('it asks without tools, in an empty folder, and tells every piece as it comes', async () => {
  const said = [], end = await ask({ messages: [{ role: 'user', content: 'An oak box' }, { role: 'assistant', content: '<say>A sm' }, { role: 'user', content: 'Go on' }], pictures: [{ type: 'image/jpeg', data: 'AAAA' }] }, { claude, env }, (t) => said.push(t));
  assert.deepEqual(end, { truncated: false });
  assert.ok(said.length > 3 && said.join('').endsWith('</script>'));
  const { args, files, text, pictures } = all().at(-1);
  assert.ok(['--tools=', '--strict-mcp-config', '--setting-sources='].every((a) => args.includes(a)), args.join(' '));
  assert.deepEqual([files, pictures], [['system.txt'], 1]);
  assert.match(text, /An oak box[^]*<sofar><say>A sm<\/sofar>[^]*Go on/);
  assert.equal((await ask({ messages: [{ content: 'OVER THE LIMIT' }] }, { claude, env }, () => {})).code, 'rate_limited');
  assert.deepEqual(await ask({ messages: [{ content: 'WRONG MODEL' }] }, { claude, env }, () => {}), { code: 'told', message: 'There is an issue with the selected model (nope)' });
  assert.equal((await ask({ messages: [{ content: 'x' }] }, { claude: g.file('no-such-program'), env }, () => {})).code, 'session_expired');
});

test('a model goes into the game under a name of its own, and never over somebody else\'s', () => {
  const put = (id, name) => putInto(g.at, { id, name, script: SCRIPT, glb }).name;
  assert.deepEqual([put('a-1', 'Brass key!'), put('b-2', 'Brass key'), put('a-1', 'Brass key'), put('c-3', 'Oak chest')], ['brass_key', 'brass_key_2', 'brass_key', 'oak_chest_2']);
  assert.equal(g.read('assets/oak_chest.glb').toString(), 'somebody\'s own');
  assert.equal(g.read('models/brass_key.py').toString(), SCRIPT);
  fs.appendFileSync(g.file('models/brass_key.py'), '# mine\n');
  assert.deepEqual(putInto(g.at, { id: 'a-1', name: 'Brass key', script: SCRIPT, glb }), { name: 'brass_key_3', kept: 'brass_key' }, 'a script that somebody went on with stays');
  assert.match(g.read('models/brass_key.py').toString(), /# mine/); assert.equal(put('a-1', 'Brass key'), 'brass_key_3');
  assert.throws(() => putInto(g.at, { id: 'd-4', name: 'x', script: '', glb: 'AAAA' }), /no \.glb/);
  const kept = keeper(g.at); kept({ at: 'models/a-1', data: { name: 'a' } }); kept({ at: 'models/a-1', data: { bank: 1 }, part: true });
  assert.deepEqual(kept({ at: 'models/' }), [{ id: 'a-1', data: { name: 'a', bank: 1 } }]);
  for (const at of ['../x', 'models/../../x', 'models/A', '/etc/x', '']) assert.throws(() => kept({ at, data: {} }), /no such place/, at);
});

test('only its own page, with its key, gets anything from it', async () => {
  await bringMaker(); const { server, key } = await serve(g.at, { can: { claude: true }, claude }), { port } = server.address();
  const get = (at, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => { const q = http.request({ port, host: '127.0.0.1', path: at, method, headers }, (r) => { r.resume(); r.on('end', () => ok(r.statusCode)); }); q.on('error', no); q.end(body); });
  try {
    assert.deepEqual(await Promise.all(['/', '/js/app.js', '/js/bake.js', '/lib/OrbitControls.js', '/js/one.mjs', '/../package.json', '/js/%2e%2e/%2e%2e/package.json', '/heard.txt', '//'].map((a) => get(a))), [200, 200, 200, 200, 404, 404, 404, 404, 400]);
    const post = (headers) => get('/can', { method: 'POST', body: '{}', headers });
    assert.deepEqual([await post({}), await post({ 'x-orc-key': 'x'.repeat(key.length) }), await post({ 'x-orc-key': key, origin: 'https://example.com' }), await post({ 'x-orc-key': key, host: 'example.com' }), await post({ 'x-orc-key': key })], [403, 403, 403, 403, 200]);
  } finally { server.close(); server.closeAllConnections(); }
});

test('said, written, built, mended, looked at and put into the game', async () => {
  const { server, key } = await serve(g.at, { can: { claude: true }, claude }), browser = await launch(), before = all().length;
  try {
    const page = await browser.newPage({ viewport: { width: 700, height: 500 } }), wrong = []; page.on('pageerror', (e) => wrong.push(e.message));
    await page.addInitScript(() => { globalThis.benchQuick = true; });
    await page.goto(`http://127.0.0.1:${server.address().port}/#${key}`); await page.waitForFunction(() => globalThis.bench?.s.now >= 0, null, { timeout: 180000 });
    assert.equal(await page.evaluate(() => { bench.stage.off = true; return location.hash; }), '', 'the key is out of the address');
    await page.fill('#text', 'Make me a small oak box'); await page.press('#text', 'Enter');
    await page.waitForFunction(() => bench.s.name === 'Oak box' && !bench.s.busy && !bench.s.doing, null, { timeout: 180000 });
    assert.deepEqual(await page.evaluate(() => bench.s.model.parts.map((p) => p.name)), ['body', 'knob'], 'the line with the mistake was mended');
    await page.click('#export'); await page.waitForFunction(() => /It is in the game as assets\/oak_box\.glb/.test(document.querySelector('#note').textContent), null, { timeout: 180000 });
    assert.deepEqual(wrong, []);
    assert.equal(g.read('assets/oak_box.glb').toString('latin1', 0, 4), 'glTF');
    assert.ok(!g.read('models/oak_box.py').toString().includes('colour'));
    const asks = all().slice(before); assert.deepEqual(asks.map((a) => [/THE PERSON SAYS NOW/.test(a.text), /FAILED/.test(a.text), /CHECK YOUR/.test(a.text)].indexOf(true)), [0, 1, 2]);
    assert.ok(asks.at(-1).pictures === 1, 'it looks at a picture of what it made');
  } finally { await browser.close(); server.close(); server.closeAllConnections(); }
});

test('what went wrong on the way costs nothing: a closed page, a model that never builds, another game', async () => {
  const other = game(), { server, key } = await serve(g.at, { can: { claude: true }, claude }), { port } = server.address(), browser = await launch(); let second;
  try {
    const context = await browser.newContext({ viewport: { width: 500, height: 400 } }), page = await context.newPage(), wrong = []; page.on('pageerror', (e) => wrong.push(e.message));
    await page.addInitScript(() => { globalThis.benchQuick = true; const t = setInterval(() => { if (globalThis.bench) { bench.stage.off = true; clearInterval(t); } }, 50); });      // no pictures between: they are slow without a graphics card
    const ready = async () => { await page.waitForFunction(() => globalThis.bench?.s.now >= 0, null, { timeout: 180000 }); }, idle = () => page.waitForFunction(() => !bench.s.busy && !bench.s.doing, null, { timeout: 180000 }), say = async (t) => { await page.fill('#text', t); await page.press('#text', 'Enter'); };
    await page.goto(`http://127.0.0.1:${port}/#${key}`); await ready();
    const oak = await page.evaluate(() => bench.s.name); if (oak !== 'Iron lantern') { await page.click('[data-panel=models]'); await page.click('text=Start something new'); assert.equal(await page.evaluate(() => { document.querySelector('#export').click(); return document.querySelector('#note').textContent; }), 'There is no model yet.'); }
    await say('Make me a SLOW box'); await page.waitForFunction(() => bench.s.doing?.had?.whole && bench.s.busy, null, { timeout: 60000, polling: 20 }); await page.reload(); await ready(); await page.waitForFunction(() => bench.s.name === 'Oak box' && bench.s.versions.length, null, { timeout: 180000 }); await idle();
    assert.ok(!/broke off/.test(await page.innerText('#log')), 'a page that was closed while a finished answer was being built goes on'); assert.equal(await page.evaluate(() => bench.s.model.parts.length), 2);
    await say('Make me a BROKEN chest'); await page.waitForFunction(() => /still stops|could not/.test(document.querySelector('#log').innerText), null, { timeout: 180000 }); await idle();
    assert.deepEqual(await page.evaluate(() => [bench.s.name, bench.s.model.name, bench.s.versions.length > 0]), ['Oak box', 'Oak box', true], 'the old model keeps its name and its versions');
    server.close(); server.closeAllConnections(); second = await serve(other.at, { port, can: { claude: false }, claude }); assert.equal(second.server.address().port, port);
    await page.goto('about:blank'); await page.goto(`http://127.0.0.1:${port}/#${second.key}`); await ready(); assert.equal(await page.evaluate(() => bench.s.name), 'Iron lantern', 'another game has a table of its own'); assert.deepEqual(wrong, []);
  } finally { await browser.close(); for (const x of [server, second?.server]) { x?.close(); x?.closeAllConnections(); } other.end(); }
});

test('it begins with the lantern of the guide', () => {
  const guide = fs.readFileSync(path.join(import.meta.dirname, '../../docs/models.md'), 'utf8');
  assert.equal(fs.readFileSync(path.join(import.meta.dirname, '../bench/start.py'), 'utf8'), /```python\n([^]*?)```/.exec(guide)[1]);
});
