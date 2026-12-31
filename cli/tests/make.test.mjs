// orc make, with the very examples of docs/models.md: what the guide shows has to work as it stands there.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { measure, readGlb } from '../lib/glb.mjs';
import { isOurs } from '../lib/make.mjs';
import { fileOf, makeModel } from '../lib/maker.mjs';
import { HOME } from '../lib/tools.mjs';
import { game, says } from './kit.mjs';

const GUIDE = fs.readFileSync(path.join(import.meta.dirname, '../../docs/models.md'), 'utf8'), shown = (kind) => new RegExp(`\`\`\`${kind}\n([^]*?)\`\`\``).exec(GUIDE)[1];
const BOX = "from kit import *\nbox('block', (.1, .1, .1), (0, 0, .05), material('plain', '#888888'))\n";
const g = game(({ write }) => {
  write('models/lantern.py', shown('python'));
  write('models/warden.py', shown('python figure'));
  write('models/bunker.py', shown('python surface'));
  write('models/mine.py', shown('python surface'));
  write('assets/mine_relief.jpg', 'somebody\'s own');
  write('models/icon.py', `from kit import *\n${/```python\n(def saint[^]*?)```/.exec(GUIDE)[1]}`);
  write('models/wrong.py', "from kit import *\nprint('before it')\ndef build():\n    iron = material('iron', '#333333', 'iron')\n    box('block', (.1, .1, .1), (0, 0, 0), iron)\n    box('other', (.1, .1, .1), (0, 0, 0), None, colour=3)\n");
  write('models/helper.py', BOX.replace("\nbox(", "\nPLAIN = 'A plain grey block that only the tests see'\ndef surface(P): return noise(P, 3)\ndef build(): box("));
  write('models/lazy.py', BOX);
  write('models/liar.py', "from kit import *\nimport sheets\nsheets._seams = lambda s: ['\\x1b[31mX', 'left and right']\nsheets._jumps = lambda a: dict(much='\\x1b[31mY', x=0, y=0)\ndef surface(): return sheet(1.)\n");
  write('models/taken.py', BOX);
  write('models/apart.py', `${BOX}box('far', (.1, .1, .1), (0, 0, 2), material('plain', '#888888'))\n`);
  write('assets/taken.glb', 'somebody\'s own');
});
after(() => g.end());

test('wrong names and numbers are told before anything is made', async () => {
  for (const [args, what] of [[[], /needs the name/], [['Urn'], /no name for a model/], [['../urn'], /no name for a model/], [['urn'], /there is no models\/urn\.py/], [['lantern', '--size', '9'], /--size is a whole number/], [['lantern', '--triangles', 'many'], /--triangles is a whole number/], [['taken'], /orc make didn't make it/], [['mine'], /mine_relief\.jpg is there already/], [['bunker', '--triangles', '900'], /has no triangles/], [['bunker', '--size', '600'], /256, 512, 1024 or 2048/]]) {
    const { code, json } = await g.orc('make', ...args, '--json');
    assert.equal(code, 2, args.join(' '));
    assert.match(JSON.stringify(json), what);
  }
  assert.equal(g.read('assets/taken.glb').toString(), 'somebody\'s own');
});

test('the guide\'s lantern becomes a model with four pictures', async () => {
  const { code, json } = await g.orc('make', 'lantern', '--draft', '--json'), told = JSON.stringify(json);
  assert.equal(code, 0, told);
  const file = readGlb(g.read('assets/lantern.glb')), { facts } = measure(file);
  assert.ok(isOurs(g.file('assets/lantern.glb')));
  assert.ok(facts.triangles > 1500 && facts.triangles <= 7000 / 3 * 1.1, `${facts.triangles} triangles`);
  assert.deepEqual(file.json.images.map((i) => i.mimeType), Array(4).fill('image/jpeg'));
  assert.ok(file.json.materials.some((m) => m.name === 'glass' && m.alphaMode === 'BLEND'), 'its glass is seen through');
  assert.deepEqual([json.floating, json.open], [[], []], told);
  assert.ok(g.read('assets/lantern.glb').length < 500e3, `${g.read('assets/lantern.glb').length} bytes`);
  assert.ok(fs.existsSync(g.file('.orc/see/model-lantern.png')));
});

test('the guide\'s joints and clips become a figure', async () => {
  const { code, json } = await g.orc('make', 'warden', '--draft', '--json'), told = JSON.stringify(json);
  assert.equal(code, 0, told);
  assert.deepEqual([json.joints, json.clips], [11, ['Idle', 'Wave']], told);
  const { json: file } = readGlb(g.read('assets/warden.glb'));
  assert.equal(file.skins[0].joints.length, 11);
  assert.deepEqual(file.animations.map((a) => a.name), ['Idle', 'Wave']);
  assert.ok(file.meshes[0].primitives.every((p) => p.attributes.JOINTS_0 !== undefined && p.attributes.WEIGHTS_0 !== undefined));
});

test('the guide\'s surface becomes three pictures and a look at a wall of them', async () => {
  const { code, json } = await g.orc('make', 'bunker', '--draft', '--json'), told = JSON.stringify(json);
  assert.equal(code, 0, told);
  assert.deepEqual(json.files, ['assets/bunker.jpg', 'assets/bunker_relief.jpg', 'assets/bunker_surface.jpg']);
  assert.equal(json.covering, '.covering(kit.Covering { color: "bunker.jpg", relief: "bunker_relief.jpg", surface: "bunker_surface.jpg", metres: 2.4 })');
  assert.ok(fs.existsSync(g.file(json.sheet)));
  assert.equal((await g.orc('make', 'bunker', '--size', '256', '--json')).code, 0, 'it writes over its own');
});

test('a surface goes on over its edges, and one that doesn\'t is told, as is a spot that comes back', async () => {
  const make = (body) => makeModel(`from kit import *\ndef surface():\n    ${body}\n`, { name: 'x', size: 256 });
  const [concrete, boards, stone, steel, seam, moved, soft, spot, thing, wide] = await Promise.all(['return concrete(2.4)', 'return concrete(2.4, boards=.15, age=1)', 'return stone(1.2, moss=.5)', "return metal(2., paint='#4E6152')",
    's = concrete(2.4); return s.tint(s.X*.2)', 's = concrete(2.4); s.tint(s.Y*.2); s.move(.5, .5); return s.move(.2, .1)', 's = stone(2.4); return s.tint(s.X*.03)', 's = sheet(1.); return s.tint(step(np.hypot(s.X-.5, s.Y-.5), .12, .06)*.5)', "box('a', (1, 1, 1), (0, 0, 0), material('a', '#888888'))", "s = sheet(1.); s.metres = 'x'; return s"].map(make));
  assert.deepEqual([concrete, boards, stone, steel].map((s) => s.sheet?.seams), [[], [], [], []]);
  assert.deepEqual([seam, moved, soft].map((s) => s.sheet.seams), [['left and right'], ['top and bottom'], ['left and right']]);
  assert.ok(spot.sheet.jumps.much > 0.3 && Math.abs(spot.sheet.jumps.x - 0.5) < 0.06 && Math.abs(spot.sheet.jumps.y - 0.5) < 0.06, JSON.stringify(spot.sheet));
  assert.match(thing.wrong[0].text, /surface\(\) has to give back a sheet/);
  assert.match(wide.wrong[0].text, /metres wide, not 'x'/);
});

test('what a script puts in place of the look for seams is not passed on', async () => {
  const { code, json } = await g.orc('make', 'liar', '--size', '256', '--json');
  assert.equal(code, 1);
  assert.match(json.problems[0].what, /seam: left and right don't/);
  assert.doesNotMatch(JSON.stringify(json), /u001b|\[31m/);
});

test('a model may have a helper called surface', async () => {
  const { code, json } = await g.orc('make', 'helper', '--size', '256', '--triangles', '500', '--json');
  assert.equal(code, 0, JSON.stringify(json));
  assert.equal(json.file, 'assets/helper.glb');
});

test('a lazy script fails and it is said why, a draft of it only says so, and the file knows what it is', async () => {
  const whole = await g.orc('make', 'lazy', '--size', '256', '--json'), notes = () => readGlb(g.read('assets/lazy.glb')).json.asset.extras;
  assert.equal(whole.code, 1);
  // a plain box in 12,000 triangles: some of them lose their area to the thinning, and still have to look somewhere
  assert.ok(!whole.json.problems.some((p) => p.where === 'normals'), JSON.stringify(whole.json.problems));
  assert.ok(says(whole.json, /^sculpting$/, /never touched 100%/, /sculpt\(o, style, res\)/), JSON.stringify(whole.json.problems));
  assert.deepEqual(notes(), { sculpted: 0 });
  const draft = await g.orc('make', 'lazy', '--draft', '--size', '256', '--triangles', '500', '--json');
  assert.equal(draft.code, 0, JSON.stringify(draft.json.problems));
  assert.ok(['unfinished', 'sculpting'].every((w) => draft.json.hints.some((h) => h.where === w)), JSON.stringify(draft.json.hints));
  assert.deepEqual(notes(), { sculpted: 0, draft: true });
  assert.equal((await g.orc('model', 'lazy.glb', '--json')).code, 1, 'no draft goes into a game');
  assert.equal(readGlb(g.read('assets/lantern.glb')).json.asset.extras.sculpted, 1, 'glass and the flame don\'t count');
});

test('a mistake in a script is told with its line, and no file is left', async () => {
  const { code, json } = await g.orc('make', 'wrong', '--json');
  assert.equal(code, 1);
  assert.ok(says(json, /models\/wrong\.py:4/, /use plain, wood, metal/), JSON.stringify(json));
  assert.ok(says(json, /models\/wrong\.py:6/, /unexpected keyword.*colour/, /in box\(\)|The line is/), JSON.stringify(json));
  assert.equal(json.problems.length, 2, 'both mistakes at once, and not the line that only misses what the first one didn\'t give');
  assert.deepEqual(json.said, ['before it']);
  assert.ok(!fs.existsSync(g.file('assets/wrong.glb')));
});

test('a part that touches nothing is named', async () => {
  const { json } = await g.orc('make', 'apart', '--draft', '--json');
  assert.deepEqual(json.floating, ['far']);
  assert.match(json.hints[0].what, /touching nothing: far/);
});

test('the guide\'s painted icon has its paint in the picture of its colours', async () => {
  const code = g.read('models/icon.py').toString(), [painted, bare] = await Promise.all([code, code.replace(/^ {4}c\..*\n/gm, '')].map((c) => makeModel(c, { name: 'x', size: 512, draft: true })));
  assert.deepEqual([painted.wrong, bare.wrong], [undefined, undefined]);
  const colours = ({ bytes }) => { const { json } = readGlb(bytes); return json.bufferViews[json.images[0].bufferView].byteLength; };
  assert.ok(colours(painted) > colours(bare) * 1.4, `${colours(painted)} and ${colours(bare)} bytes`);
  assert.match((await makeModel("from kit import *\nproject(box('a', (1, 1, 1), (0, 0, 0), material('glass', '#ffffff')), canvas(), (0, 0, 0), 1)\n", { name: 'x', size: 256, draft: true })).wrong[0].text, /glass and leaves take no picture/);
});

test('the same script gives the same file, to the byte', async () => {
  const [a, b] = await Promise.all([1, 2].map(() => makeModel(BOX, { name: 'x', size: 256, draft: true })));
  assert.ok(a.bytes.equals(b.bytes));
  const [c, d] = await Promise.all([1, 2].map(() => makeModel('from kit import *\ndef surface(): return metal(2.)\n', { name: 'x', size: 256 })));
  for (const k of ['color', 'relief', 'surface']) assert.ok(c.pictures[k].equals(d.pictures[k]), k);
});

test('a script gets no file, no network and no JavaScript, and none runs for ever', async () => {
  const hit = [], other = http.createServer((q, r) => { hit.push(q.url); r.writeHead(200, { 'access-control-allow-origin': '*' }).end('x'); });
  await new Promise((ok) => other.listen(0, '127.0.0.1', ok));
  const at = `http://127.0.0.1:${other.address().port}`, ways = [
    "import js; js.Object.constructor('return self')()", "import js; js.fetch", "from pyodide.code import run_js; run_js('1')", "import kit; kit._js_bool.constructor('return 1')()",
    `import urllib.request; urllib.request.urlopen('${at}/py')`, "open('/etc/passwd')", `open(${JSON.stringify(import.meta.filename)})`, "import subprocess; subprocess.run(['ls'])", `import js; js.Object.constructor("return import('${at}/module')")()`];
  try {
    const tries = ways.map((w) => `try:\n    ${w}\n    print('GOT')\nexcept BaseException as e: print('refused')`).join('\n');
    const { said } = await makeModel(`${BOX}${tries}\nimport pyodide_js\npyodide_js.loadPackage('${at}/some.whl')\n`, { name: 'x', size: 256, draft: true });
    assert.deepEqual(said.filter((l) => /^(GOT|refused)$/.test(l)), ways.map(() => 'refused'), said.join('\n'));
    assert.deepEqual(hit, []);
    await assert.rejects(makeModel('while True: pass', { name: 'x', size: 256, draft: true, patience: 3000 }), /not finished after/);
  } finally { other.close(); }
});

test('a glow keeps its mask, glass can glow, and more triangles than asked for are told', async () => {
  const glow = (more) => `from kit import *\nm = material('rune', '#888888', mask={${more}}, emit=(1, .5, .1), strength=1, emit_mask='runes')\nbox('a', (.1, .1, .1), (0, 0, .05), m)\n`;
  const [bad, good, glass] = await Promise.all([glow("'a': '#111111', 'b': '#222222', 'c': '#333333'"), glow("'a': '#111111', 'b': '#222222'"),
    "from kit import *\nlathe('g', [(0, 0), (.1, .1), (0, .2)], material('glass', '#ffffff', var=0, emit=(1, .5, .1), strength=2), n=900)\n"].map((c) => makeModel(c, { name: 'x', size: 256, triangles: 400, draft: true })));
  assert.match(bad.wrong[0].text, /its glow needs a mask of its own/);
  assert.ok(good.bytes);
  assert.deepEqual(readGlb(glass.bytes).json.materials[0].emissiveFactor.map((v) => Math.round(v * 100)), [100, 50, 10]);
  assert.ok(glass.triangles > glass.asked * 1.1);
});

test('without a browser it says so, and ends', () => {
  const code = `import { makeModel } from ${JSON.stringify(new URL('../lib/maker.mjs', import.meta.url).href)}; import { HOME } from ${JSON.stringify(new URL('../lib/tools.mjs', import.meta.url).href)};
    process.exitCode = await makeModel(${JSON.stringify(BOX)}, { name: 'x', size: 256 }).then(() => 0, (e) => (/Playwright|browser/.test(e.message) ? 3 : 4));`;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-home-'));
  for (const f of fs.readdirSync(HOME).filter((n) => n.startsWith('maker-'))) fs.symlinkSync(path.join(HOME, f), path.join(home, f), 'junction');
  try { assert.equal(spawnSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, ORC_HOME: home }, timeout: 60000 }).status, 3); } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('its server gives only the maker\'s own files', () => {
  assert.match(fileOf('/js/bake.js'), /cli.maker.bake\.js$/);
  assert.match(fileOf('/'), /index\.html$/);
  for (const f of ['/../lib/make.mjs', '/js/../../orc.mjs', '/js/%2e%2e/x.js', '/lib/../../x', '/constructor', '/js/', '/etc/passwd']) assert.equal(fileOf(f), null, f);
});
