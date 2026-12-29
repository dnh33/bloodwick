// orc see with the test game: pictures without a window and without a graphics card. Needs the browser.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';
import { launch } from '../lib/browser.mjs';
import { cameras } from '../lib/see.mjs';
import { drawings } from '../lib/stage.mjs';
import { game, narrow, says } from './kit.mjs';
import { APART, WINDOWS, importable, interrupt } from './windows.mjs';

const g = game(({ write }) => {
  write('plays/smudge.play', 'wait 5\ntap smudge\nwait 5\n');
  write('plays/ask.play', 'tap ask\nwait 5\n');
  write('plays/crash.play', 'wait 5\ntap crash\n');
});
after(g.end);
const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)];
/** The colour of one place, 0 to 1 from the left and the top. */
async function colour(png, x, y) {
  const browser = await launch(), page = await browser.newPage();
  try {
    return await page.evaluate(async ([b64, x, y]) => {
      const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext('2d');
      c.drawImage(i, 0, 0);
      return [...c.getImageData(Math.floor(x * i.width), Math.floor(y * i.height), 1, 1).data.slice(0, 3)];
    }, [png.toString('base64'), x, y]);
  } finally { await browser.close(); }
}
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 3);
const SQUARE = [230, 77, 26], AIR = [13, 13, 51];

test('one picture: the square in the middle, the air around it, the words on top, and the numbers', async () => {
  const { code, json } = await g.orc('see', '--size', '640x360', '--json');
  assert.equal(code, 0, JSON.stringify(json.problems));
  assert.equal(json.file, '.orc/see/picture.png');
  assert.equal(json.step, 60);
  assert.deepEqual(json.camera.eye, [0, 0, 5]);
  assert.deepEqual(json.camera.ahead, [0, 0, -1]);
  assert.deepEqual(json.drawn, { passes: 1, draws: 1, instances: 1, triangles: 2, words: 3, width: 640, height: 360 });
  assert.equal(json.numbers.state, 'playing');
  const png = g.read(json.file);
  assert.deepEqual(size(png), [640, 360]);
  assert.ok(near(await colour(png, 0.5, 0.5), SQUARE), String(await colour(png, 0.5, 0.5)));
  assert.ok(near(await colour(png, 0.9, 0.2), AIR), String(await colour(png, 0.9, 0.2)));
  // Without the words the rest is the same, and far less is in the file.
  const bare = await g.orc('see', '--size', '640x360', '--no-words', '--out', 'bare.png', '--json'), without = g.read('bare.png');
  assert.ok(bare.code === 0 && without.length < png.length * 0.8 && near(await colour(without, 0.5, 0.5), SQUARE), `${without.length} of ${png.length}`);
});

test('words that run out of their box or out of the picture are named, and those that fit are not', async () => {
  const written = [
    'box tl 3 3 40 9 1 000000aa', 'text tl 5 5 5 ffffffff fits ${g.x}',
    'box tl 3 20 20 9 1 000000aa', 'text tl 5 22 5 ffffffff left and far too long', 'text tl 5 22 5 ffffff00 nobody sees this one, long as it is',
    'box tr 3 3 20 9 1 000000aa', 'text tr 5 5 5 ffffffff right and far too long',
    'box c 0 30 20 9 1 000000aa', 'text c 0 30 5 ffffffff middle and far too long',
    'box tl 3 40 40 6 1 101418aa', 'box tl 3 40 8 6 1 ff0000ff', 'text tl 4 40.5 4 ffffffff on a bar',
    'text tl 170 60 5 ffffffff over the edge',
    'box tl 3 70 10 7 1 000000aa', 'text tl 13 71 5 ffffffff beside its key, and long', 'box tr 3 70 10 7 1 000000aa', 'text tr 13 71 5 ffffffff beside the other key', 'text tl 5 71 5 ffffffff             ',
    // Out of both: its box ends at 150, and the picture at 177.8, far apart, so that the two numbers can't be taken for each other.
    'box tl 145 85 5 7 1 000000aa', 'text tl 145.5 86 5 ffffffff both, and far enough',
  ];
  const h = game(({ swap }) => swap('game/web.blood', '"box tl 3 3 40 9 1 000000aa\\ntext tl 5 5 5 ffffffff place ${g.x}\\ntext b 0 4 6 ffcc00ff <b>not bold</b>\\n"', `"${written.join('\\n')}\\n"`));
  try {
    const { code, json } = await h.orc('see', '--at', '10', '--at', '20', '--size', '640x360', '--json'), told = (json.hints ?? []).map((x) => x.what);
    assert.equal(code, 0, JSON.stringify(json));
    assert.deepEqual(told.map((t) => /^the words "(\w+).* run [\d.]+ out of (the box|the picture)/.exec(t)?.slice(1).join(' ')), ['left the box', 'right the box', 'middle the box', 'over the picture', 'both the picture'], JSON.stringify(told));
    const both = / run ([\d.]+) /.exec(told.at(-1))[1];
    assert.ok(both > 0.3 && both < 27, `${both}: out of the picture, and not out of its box, which ends 27.8 before it`);
    assert.equal((await h.orc('see', '--no-words', '--size', '640x360', '--json')).json.hints, undefined);
  } finally { h.end(); }
  assert.equal((await g.orc('see', '--size', '640x360', '--json')).json.hints, undefined, 'the test game\'s own words fit');
});

test('after a play the square is where the play brought it, and the same call gives the same picture', async () => {
  const a = await g.orc('see', 'win', '--at', '30', '--size', '640x360', '--out', 'a.png', '--json'), b = await g.orc('see', 'win', '--at', '30', '--size', '640x360', '--out', 'b.png', '--json');
  assert.equal(a.json.numbers.x, 1.875);
  assert.ok(g.read('a.png').equals(g.read('b.png')), 'two runs, one picture');
  // x 1.875, half of 360/640 each: 0.53 of half the width right of the middle
  assert.ok(near(await colour(g.read('a.png'), 0.5 + 1.875 * 0.28125 / 2, 0.5), SQUARE));
});

test('letters of the game\'s own are in the picture, and one that is missing or broken is told', async () => {
  const own = game(({ write, swap }) => { swap('game/game.blood', '"keys": []}]}', '"keys": []}], "font": "own.ttf"}'); write('assets/own.ttf', narrow()); });
  try {
    const see = async () => { const { json } = await own.orc('see', '--size', '640x360', '--json'); return { json, png: own.read('.orc/see/picture.png') }; }, good = await see();
    assert.deepEqual(good.json.problems, []);
    fs.writeFileSync(own.file('assets/own.ttf'), 'no font');
    const broken = await see();
    assert.ok(says(broken.json, null, /assets\/own\.ttf can't be read as a font/), JSON.stringify(broken.json.problems));
    fs.rmSync(own.file('assets/own.ttf'));
    const gone = await see();
    assert.ok(says(gone.json, /^assets\/own\.ttf$/, /not there/), JSON.stringify(gone.json.problems));
    assert.ok(broken.png.equals(gone.png) && !broken.png.equals(good.png), 'without it the words are in our letters');
  } finally { own.end(); }
});

test('a free camera moves the picture and not the game', async () => {
  const { json } = await g.orc('see', '--from', '1,0,5', '--to', '1,0,0', '--lens', '50', '--size', '640x360', '--json');
  assert.equal(json.camera.eye[0], 1);
  assert.equal(json.numbers.x, 0);
  assert.ok(near(await colour(g.read(json.file), 0.5 - 0.28125 / 2, 0.5), SQUARE));
});

test('a shader with a mistake: the line in the game\'s own file', async () => {
  const { code, json } = await g.orc('see', 'smudge', '--json');
  assert.equal(code, 1);
  const p = says(json, /^game\/game\.blood:\d+$/, /colour_of_nothing/);
  assert.ok(p, JSON.stringify(json.problems));
  assert.equal(json.problems.length, 1, 'only the mistake, and not all that follows from it');
  const line = Number(p.where.split(':')[1]);
  assert.match(g.read('game/game.blood').toString().split('\n')[line - 1], /colour_of_nothing/);
});

test('a missing file and a crash are told, with what to do', async () => {
  const [ask, crash] = [await g.orc('see', 'ask', '--json'), await g.orc('see', 'crash', '--json')];
  assert.equal(ask.code, 1);
  assert.ok(says(ask.json, /^assets\/not\/there\.png$/, /asks for this file, and it is not there/), JSON.stringify(ask.json.problems));
  assert.equal(crash.code, 1);
  assert.ok(says(crash.json, null, /stopped inside orc_step/));
});

test('a strip is one sheet, from the beginning to the end', async () => {
  const { code, json } = await g.orc('see', 'win', '--strip', '4', '--size', '160x90', '--json');
  assert.equal(code, 0, JSON.stringify(json.problems));
  assert.equal(json.pictures, 4);
  assert.equal(json.step, 50, 'the last picture is the very end');
  assert.deepEqual(json.expected.map((e) => e.ok), Array(5).fill(true));
  assert.deepEqual(size(g.read(json.file)), [2 * 164 - 4, 2 * 94 - 4]);
});

test('a strip and a film begin where --at says', async () => {
  const [strip, film, late, plain] = await Promise.all([['win', '--strip', '3', '--at', '20', '--for', '10', '--out', 'at.png'], ['win', '--film', '--at', '20', '--for', '10', '--out', 'at.webm'], ['win', '--strip', '3', '--at', '9s'], ['--strip', '2', '--at', '30', '--for', '6', '--out', 'plain.png']].map((a) => g.orc('see', ...a, '--size', '160x90', '--json')));
  for (const [r, step, pictures] of [[strip, 30, 3], [film, 30, 6], [plain, 36, 2]]) assert.deepEqual([r.code, r.json.step, r.json.pictures], [0, step, pictures], JSON.stringify(r.json));
  assert.match((await g.orc('see', 'win', '--strip', '2', '--at', '20', '--for', '10', '--size', '160x90', '--out', 'said.png')).text, /2 pictures of 160 x 90, from step 20 \(0\.33s\) on, the last one after 30 steps/);
  assert.equal(late.code, 2);
  const [zero, none] = await Promise.all([['--at', '0s', '--out', 'zero.png'], ['--strip', '3', '--for', '0s']].map((a) => g.orc('see', 'win', ...a, '--size', '160x90', '--json')));
  assert.deepEqual([zero.code, zero.json.step, none.code], [0, 0, 2], JSON.stringify([zero.json.problems, none.json.problems]));
  assert.match(JSON.stringify(late.json), /the play is over after 0\.83s, and --at is 9\.00s/);
});

test('several moments and cameras in one run: each camera takes each moment', async () => {
  const all = await g.orc('see', ...Array(61).fill(['--from', 'eyes']).flat(), '--json');
  assert.deepEqual([all.code, all.json.problems[0].what], [2, 'that is 61 pictures']);
  const small = ['--size', '160x90'], eyes = ['--from', 'eyes', '--from', '1,2,8', '--to', '0,0,0'];
  const [r, one, only, past, out] = await Promise.all([['win', '--at', '30', '--at', '10', ...eyes, ...small, '--json'], ['win', '--at', '30', '--out', 'one.png', ...small, '--json'], ['win', '--from', 'eyes', '--from', '0,2,8', '--to', '0,0,0', '--from', '0,9,1', '--to', '0,0,0', '--lens', '40', '--lens', '50', ...small, '--out', 'only.png', '--json'], ['win', '--at', '10', '--at', '9s', '--at', '10s', ...small, '--json'], ['--at', '10', '--at', '20', '--out', 'mine/out.png', ...small]].map((a) => g.orc('see', ...a)));
  assert.equal(r.code, 0, JSON.stringify(r.json));
  assert.deepEqual(r.json.looks.map((l) => [l.step, l.file]), [[10, '.orc/see/picture-0.17s-eyes.png'], [10, '.orc/see/picture-0.17s-camera1.png'], [30, '.orc/see/picture-0.50s-eyes.png'], [30, '.orc/see/picture-0.50s-camera1.png']]);
  assert.deepEqual([r.json.pictures, r.json.width], [4, 160]);
  // The player's eyes come back after the free camera, and the picture is the one that a run of its own takes.
  assert.ok(g.read('.orc/see/picture-0.50s-eyes.png').equals(g.read(one.json.file))); assert.ok(!g.read('.orc/see/picture-0.50s-camera1.png').equals(g.read(one.json.file)));
  assert.deepEqual([one.json.step, one.json.numbers, one.json.looks], [30, r.json.looks[2].numbers, undefined]);
  assert.deepEqual(only.json.looks.map((l) => [l.step, path.basename(l.file)]), [[50, 'only-0.83s-eyes.png'], [50, 'only-0.83s-camera1.png'], [50, 'only-0.83s-camera2.png']]);
  // Each --to and --lens belongs to the --from of the same place in the row, and the player's eyes count for neither.
  assert.deepEqual(cameras({ from: ['0,2,8', 'eyes', '0,9,1'], to: ['0,0,0', '1,1,1'], lens: ['40', '50'] }), [[[0, 2, 8], [0, 0, 0], 40], null, [[0, 9, 1], [1, 1, 1], 50]]);
  assert.deepEqual([cameras({}), cameras({ from: ['0,2,8', '0,3,8'], to: ['0,0,0', '0,0,0'], lens: ['40'] }).map((c) => c[2]), cameras({ from: ['0,2,8'], to: ['0,0,0'] })[0][2]], [[null], [40, 40], 60]);
  assert.deepEqual([past.code, past.json.looks.map((l) => l.step)], [0, [10, 50]]); assert.deepEqual(past.json.hints.map((h) => h.where), ['--at 9s', '--at 10s']); assert.match(past.json.hints[0].what, /over after 0\.83s/);
  assert.match(out.text, /mine\/out-0\.17s\.png: 160 x 90, after 10 steps[\s\S]*mine\/out-0\.33s\.png/); assert.ok(fs.existsSync(g.file('mine/out-0.33s.png')));
});
test('what doesn\'t go together is said before anything runs', async () => {
  for (const [a, why] of [[['--strip', '3', '--at', '1s', '--at', '2s'], /one beginning/], [['--film', '--from', 'eyes', '--from', '0,2,8', '--to', '0,0,0'], /one camera/], [['--from', '0,2,8', '--from', '0,3,8', '--to', '0,0,0'], /go together/], [['--to', '0,0,0'], /go together/], [['--from', '0,2,8', '--to', '0,0,0', '--lens', '50', '--lens', '60'], /2 --lens for 1/], [['--at', '1s', '--at', 'soon'], /soon is no time/], [Array.from({ length: 61 }, (_, i) => ['--at', String(i + 1)]).flat(), /61 pictures/], [['win', '--seed', '3'], /its own seed/]]) {
    const r = await g.orc('see', ...a, '--json');
    assert.equal(r.code, 2, a.join(' ')); assert.match(r.json.problems[0].what, why);
  }
});

/** What a browser says of a film: [width, height, seconds]. */
async function played(film) {
  const browser = await launch(), page = await browser.newPage();
  try {
    return await page.evaluate(async (b64) => {
      const v = document.createElement('video');
      v.src = URL.createObjectURL(await (await fetch(`data:video/webm;base64,${b64}`)).blob());
      await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(Error(v.error.message)); });
      return [v.videoWidth, v.videoHeight, v.duration];
    }, film.toString('base64'));
  } finally { await browser.close(); }
}
/** Begins orc see in a group of its own, sends `signal` as soon as `when` says so, and gives what it said until then. */
const ended = (args, signal, when, whole) => new Promise((done) => {
  const c = spawn(process.execPath, [path.join(import.meta.dirname, '../orc.mjs'), 'see', ...args], { cwd: g.at, stdio: ['ignore', 'pipe', 'pipe'], ...(WINDOWS ? APART : { detached: true }) });
  let out = '', err = '', sent = false;
  const look = setInterval(() => { if (!sent && when(err)) { sent = true; if (WINDOWS) { if (signal === 'SIGKILL') c.kill(); else interrupt(c).catch(() => {}); } else if (whole) process.kill(-c.pid, signal); else c.kill(signal); } }, 20);
  c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { err += d; });
  c.on('close', (code) => { clearInterval(look); done({ code, out, err }); });
});
test('a film says how long it takes, and one that is ended early stays as a film', async () => {
  const long = (name) => ['--film', '--for', '300s', '--size', '160x90', '--level', 'low', '--out', name, '--json'], told = (err) => /pictures in/.test(err);
  // one alone, the whole group with its browser (as `timeout` does it), and a kill that nobody hears
  const [term, int, group, hard] = await Promise.all([ended(long('term.webm'), 'SIGTERM', told), ended(long('int.webm'), 'SIGINT', told), ended(long('group.webm'), 'SIGTERM', told, true), ended(long('hard.webm'), 'SIGKILL', () => fs.existsSync(g.file('hard.webm')), true)]);
  assert.match(term.err, /10 pictures in \d+s: 8991 more, about \d+(s| minutes)\. term\.webm grows as it goes/);
  for (const [r, name] of [[term, 'term'], [int, 'int'], [group, 'group']]) {
    const json = JSON.parse(r.out);
    assert.deepEqual([r.code, json.verdict, json.cut, json.file, json.problems], [2, 'void', true, `${name}.webm`, []], r.out + r.err);
    const [w, h, seconds] = await played(g.read(`${name}.webm`));
    assert.deepEqual([w, h], [160, 90]); assert.ok(json.pictures >= 5 && Math.abs(seconds - json.pictures / 30) < 0.05, `${seconds} ${json.pictures}`);
  }
  assert.equal(hard.out, ''); assert.equal((await played(g.read('hard.webm')))[0], 160);
  assert.equal((await g.orc('see', 'win', '--size', '160x90', '--json')).code, 0, 'and the next one doesn\'t wait for them');
});
test('a film that is ended while its last pictures are written is cut or whole, and never broken', async () => {
  // 13 pictures, of which it speaks after the tenth. From there on the end comes a little later each time; ORC_ENDS=40 tries more moments.
  const many = Number(process.env.ORC_ENDS) || 8;
  await Promise.all(Array.from({ length: many }, async (_, i) => {
    let from = 0;
    const name = `end${i}.webm`, r = await ended(['--film', '--for', '24', '--size', '160x90', '--level', 'low', '--out', name, '--json'], i % 4 < 2 ? 'SIGTERM' : 'SIGINT', (err) => /pictures in/.test(err) && performance.now() - (from ||= performance.now()) >= i * 400 / many, i % 2 === 1), said = `${i}: ${r.code} ${r.out} ${r.err}`;
    assert.ok(!/broke/.test(r.out + r.err), said);
    const json = r.out ? JSON.parse(r.out) : null;      // killed after the film was whole, it says nothing more
    // The end can also come between its last word and its leaving: then there is no code, and all it said is still true.
    if (json) assert.deepEqual([r.code ?? (json.cut ? 2 : 0), json.verdict, json.problems], json.cut ? [2, 'void', []] : [0, 'pass', []], said);
    assert.ok(!json || json.cut || json.pictures === 13, said); assert.ok(!fs.existsSync(g.file(`${name}.new`)), said);
    const seconds = (await played(g.read(name)))[2];
    assert.ok(Math.abs(seconds - (json?.pictures ?? 13) / 30) < 0.02, `${seconds} ${said}`);
  }));
});
test('a level goes together with a play', async () => {
  const [low, own] = await Promise.all([['--level', 'low', '--out', 'low.png'], ['--out', 'own.png']].map((a) => g.orc('see', 'win', ...a, '--size', '160x90', '--json')));
  assert.deepEqual([low.code, low.json.step, low.json.expected.every((e) => e.ok)], [0, own.json.step, true]);
});

test('a film plays in a browser and is as long as the play', async () => {
  const { code, json } = await g.orc('see', 'win', '--film', '--size', '160x90', '--json');
  assert.equal(code, 0, JSON.stringify(json.problems));
  const got = await played(g.read(json.file));
  assert.deepEqual(got.slice(0, 2), [160, 90]);
  assert.ok(Math.abs(got[2] - json.pictures / 30) < 0.05, String(got));
});

test('a black picture under words is still a finding, and so is a strip that begins with nothing', async () => {
  const black = game(({ swap }) => swap('game/game.blood', 'g.put(17, [6, 1, 0, 0])', '')), late = game(({ swap }) => swap('game/game.blood', 'g.put(17, [6, 1, 0, 0])', 'if g.steps >= 30 { g.put(17, [6, 1, 0, 0]) }'));
  try {
    const a = await black.orc('see', '--size', '320x180', '--json'), b = await late.orc('see', 'win', '--strip', '4', '--size', '160x90', '--json');
    assert.equal(a.code, 1);
    assert.ok(says(a.json, /^the picture after 60 steps$/, /drew nothing/), JSON.stringify(a.json.problems));
    assert.equal(b.code, 1);
    assert.ok(says(b.json, /^2 of the pictures, first after 0 steps$/, /drew nothing/), JSON.stringify(b.json.problems));
  } finally { black.end(); late.end(); }
});

test('how many times a moment is drawn: ORC_WARM goes before what is usual, and nonsense counts for nothing', () => {
  const before = process.env.ORC_WARM;
  try {
    for (const [given, usual, is] of [[undefined, 12, 12], [undefined, 4, 4], ['1', 4, 1], ['20', 4, 20], ['many', 4, 4], ['-3', 4, 1]]) {
      if (given === undefined) delete process.env.ORC_WARM; else process.env.ORC_WARM = given;
      assert.equal(drawings(usual), is, `${given}`);
    }
  } finally { if (before === undefined) delete process.env.ORC_WARM; else process.env.ORC_WARM = before; }
});

test('without a browser it says so and ends', async () => {
  const { spawnSync } = await import('node:child_process'), path = await import('node:path');
  const text = `import { Stage } from ${importable(path.join(import.meta.dirname, '../lib/stage.mjs'))}; await Stage.open('.', new Uint8Array(0), { width: 64, height: 64 }).catch((e) => console.log(e.name));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', text], { encoding: 'utf8', timeout: 10000, env: { ...process.env, ORC_HOME: g.at } });
  assert.equal(r.signal, null, 'it ended by itself');
  assert.equal(r.stdout, 'Stopped\n');
});

test('a game that never comes back holds nobody: orc see and orc check say so once and end', async () => {
  const { spawn } = await import('node:child_process'), path = await import('node:path');
  await Promise.all(['see', 'check'].map(async (command) => {
    // Without the unit test: it would run into the same loop, and Blood stops it only after 30 seconds.
    const h = game(({ swap, remove }) => { swap('game/game.blood', 'if g.steps >= 1000000 { return }', 'while g.steps == 3 { g.got = g.got ^ 1 }'); remove('game/game_tests.blood'); });
    try {
      const c = spawn(process.execPath, [path.join(import.meta.dirname, '../orc.mjs'), command, '--json'], { cwd: h.at, stdio: ['ignore', 'pipe', 'ignore'], timeout: 25000, env: { ...process.env, ORC_PATIENCE: '4' } });
      let out = '';
      c.stdout.on('data', (d) => { out += d; });
      assert.deepEqual(await new Promise((done) => { c.on('close', (code, signal) => done([code, signal])); }), [1, null], `${command} ended by itself`);
      assert.ok(says(JSON.parse(out), null, /no answer for 4 seconds/), out);
    } finally { h.end(); }
  }));
});

test('orc see says how many lights found room, and a game that tells it wrongly is told so', async () => {
  const says = (text) => game(({ swap }) => swap('game/web.blood', '@export("orc_words")', `@export("orc_drawn")\npub fn c_drawn(_h: u64, mut out: [u8]) -> u32 { copy_out(mut out, std.bytes.of_str("${text.replaceAll('"', '\\"')}")) }\n@export("orc_words")`));
  const g = says('{"lights": {"all": 6, "used": 4, "room": 4, "casting": 3, "cast": 2}}');
  try {
    const r = await g.orc('see', '--size', '320x180', '--json');
    assert.deepEqual(r.json.drawn.lights, { all: 6, used: 4, room: 4, casting: 3, cast: 2 }, JSON.stringify(r.json));
    assert.match((await g.orc('see', '--size', '320x180')).text, /4 of 6 lights \(there is room for 4 on this level, the others light nothing\), 2 of 3 with `casts`;/);
  } finally { g.end(); }
  const bad = says('{"lights": {"all": -1}}');
  try { const r = await bad.orc('see', '--size', '320x180', '--json'); assert.equal(r.code, 1); assert.match(JSON.stringify(r.json.problems), /orc_drawn does not have the form/); } finally { bad.end(); }
});
