// A game's own sound files, with a module that has nothing of the kit and no sounds but these. The files are made here, by numbers. Needs the
// tools and the browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { cutOf, isWavOrMp3, judged, measure, measureAll, partOf, wav } from '../lib/sound.mjs';
import { nameless } from '../lib/credits.mjs';
import { readSounds } from '../web/game.js';
import { leads, RATE, Sounds, softened } from '../web/sound.js';
import { reader } from '../lib/project.mjs';
import { launch } from '../lib/browser.mjs';
import { game, says } from './kit.mjs';

const tone = (seconds, loud = 0.5, soft = 0.01) => Float32Array.from({ length: Math.round(RATE * seconds) }, (_, i) => Math.sin(2 * Math.PI * 300 * i / RATE) * loud * (soft ? Math.min(1, i / RATE / soft, (seconds - i / RATE) / soft) : 1));
const SOUNDS = [{ name: 'gate', loops: false, vary: 0, file: 'gate.wav' }, { name: 'rain', loops: true, vary: 0, file: 'sky/rain.wav' }];
const EXPORTS = `/// Sounds from files, and nothing else.
namespace game

@export("orc_sounds")
pub fn c_sounds(mut out: [u8]) -> u32 { copy_out(mut out, std.bytes.of_str("${JSON.stringify(SOUNDS).replaceAll('"', '\\"')}")) }
@export("orc_sound")
pub fn c_sound(_i: u32, mut _out: [f32]) -> u32 { 0 }
@export("orc_heard")
pub fn c_heard(_h: u64, mut out: [u8]) -> u32 { copy_out(mut out, std.bytes.of_str("hold rain 0.5 1\\n")) }
`;

test('sound files are read as the page reads them, and what is wrong with one is told', async () => {
  const g = game(({ write, swap }) => { write('game/sounds.blood', EXPORTS); swap('game/web.blood', 'priv fn copy_out', 'fn copy_out'); });
  const put = (name, bytes) => { fs.mkdirSync(path.dirname(g.file(`assets/${name}`)), { recursive: true }); fs.writeFileSync(g.file(`assets/${name}`), bytes); }, ask = async (...a) => (await g.orc('sound', ...a, '--json')).json;
  try {
    put('Gate.wav', wav(tone(0.5)));
    let r = await ask();
    assert.ok(says(r, /assets\/gate\.wav/, /not there/)?.fix.includes('assets/Gate.wav'), JSON.stringify(r)); assert.ok(says(r, /rain/, /not there/));
    fs.rmSync(g.file('assets/Gate.wav')); put('gate.wav', wav(tone(0.5))); put('sky/rain.wav', wav(tone(1, 0.5, 0)));
    r = await ask();
    assert.equal(r.hints.filter((h) => h.where === 'CREDITS.md').length, 2, JSON.stringify(r.hints));
    assert.deepEqual([r.verdict, r.problems, r.sounds.map((s) => [s.name, s.seconds, s.peak, s.channels])], ['pass', [], [['gate', 0.5, 0.5, 1], ['rain', 1, 0.5, 1]]]);
    put('gate.wav', Buffer.from('no sound')); put('sky/rain.wav', wav(tone(1.0008, 0.5, 0)));
    r = await ask();
    assert.ok(says(r, /assets\/gate\.wav/, /can't be read/)); assert.ok(!r.hints.some((h) => /neither a \.wav/.test(h.what)), 'once is enough'); assert.ok(r.hints.some((h) => h.where === 'rain' && /doesn't fit/.test(h.what)), JSON.stringify(r.hints)); assert.equal(r.problems.length, 1, JSON.stringify(r.problems));
    r = (await g.orc('check', '--json')).json;
    assert.ok(says(r, /assets\/gate\.wav/, /can't be read/)); assert.equal(r.checks.find((c) => c.name === 'sounds').ok, false);
    // orc check says the hints themselves, with the sound they are about, and not only how many there are
    assert.ok(r.hints.some((h) => h.where === 'the sound rain' && /doesn't fit/.test(h.what) && h.fix), JSON.stringify(r.hints));
    assert.match((await g.orc('check')).text, /LOOK {3}the sound rain: .*doesn't fit.*\n +If it isn't meant so: /);
    // cut off in the middle of a wave, it comes softly; and what nobody names goes online, too
    put('gate.wav', wav(tone(0.5, 0.5, 0).map((v) => v + 0.004))); put('sky/rain.wav', wav(tone(1, 0.5, 0))); put('left/OVER.WAV', wav(tone(0.1)));
    r = (await g.orc('check', '--json')).json;
    assert.deepEqual([r.verdict, r.problems], ['pass', []]); assert.equal(r.unchecked.filter((u) => /whose a file is/.test(u)).length, 3);
    r = (await g.orc('publish', '--json')).json;
    assert.equal(r.verdict, 'fail'); assert.equal(r.problems.length, 3); assert.ok(r.problems.every((p) => p.where === 'CREDITS.md' && /don't guess/.test(p.fix))); assert.ok(!fs.existsSync(g.file('publish')));
    fs.writeFileSync(g.file('CREDITS.md'), '# Credits\n- `assets/gate.wav`: by numbers\n- assets/sky/: Jo Doe, CC0\n- assets/left/OVER.WAV: Jo Doe, CC0\n');
    r = (await g.orc('publish', '--json')).json;
    assert.equal(r.verdict, 'pass', JSON.stringify(r.problems)); assert.ok(['assets/gate.wav', 'assets/sky/rain.wav'].every((f) => r.firstVisit.files.includes(f)), JSON.stringify(r.firstVisit)); assert.ok(r.unchecked.some((u) => /licences/.test(u)));
    // In the folder they are packed, and the first visit above read them as sounds all the same: the page put them together.
    assert.ok(r.packed.after < r.packed.before, JSON.stringify(r.packed));
    assert.equal(g.read('publish/assets/gate.wav').readUInt16BE(0), 0x1f8b);
    r = (await g.orc('publish', '--no-pack', '--json')).json;
    assert.equal(r.verdict, 'pass', JSON.stringify(r.problems)); assert.equal(r.packed, undefined);
    assert.ok(g.read('publish/assets/gate.wav').equals(fs.readFileSync(g.file('assets/gate.wav'))));
  } finally { g.end(); }
});
test('only files that every browser reads, and only from assets/', () => {
  const of = (file) => readSounds({ has: () => true, text: () => JSON.stringify([{ name: 'a', loops: false, file }]) });
  for (const file of ['a.wav', 'b/c.MP3']) assert.equal(of(file)[0].file, file);
  for (const file of ['a.ogg', '../a.wav', '/a.wav', 'b\\a.wav', 'a', '', 7]) assert.throws(() => of(file), /comes from the file/, String(file));
});
test('a whole buffer is played as it is', async () => {
  const buffer = { length: 9 }, s = new Sounds(SOUNDS, async () => ({ buffer }), { store: null, page: null });
  s.begins(new Set()); await new Promise((d) => setTimeout(d));
  assert.equal(s.buffer('gate'), buffer); assert.equal(s.buffer('gate'), buffer); assert.equal(s.ready.size, 1);
});
test('what is wrong in one channel only is found', () => {
  const good = tone(0.5), cut = tone(0.5, 0.6), late = tone(0.5, 0.5, 0), knock = tone(0.5).map((v) => v + 0.05);
  cut.fill(1, 9000, 9010); late[0] = 0.4;
  assert.ok(measureAll([good, cut]).m.clipped >= 10); assert.ok(measureAll([good, late]).m.begins > 0.3); assert.ok(measureAll([good, knock]).m.offset > 0.04);
  const flip = measureAll([good, good.map((v) => -v)]).m; assert.ok(flip.loud > -12 && flip.peak === 0.5); assert.equal(flip.channels, 2);
  const seam = tone(1, 0.5, 0), torn = tone(1.0008, 0.5, 0); assert.ok(measureAll([seam, torn], true).m.seam > 0.3); assert.ok(measureAll([seam, seam], true).m.seam < 0.03);
});
test('a name and a file that changed places are told so', () => {
  assert.throws(() => readSounds({ has: () => true, text: () => JSON.stringify([{ name: 'gate.wav', loops: false, file: 'gate' }]) }), (e) => /name comes first/.test(e.fix));
});
test('assets/ before a name that is below assets/ already is told', () => {
  const g = game(({ write }) => write('assets/gate.wav', 'x')), r = reader(g.at);
  try { r.read('assets/gate.wav'); assert.match(r.problems()[0].fix, /write "gate\.wav"/); assert.ok(r.read('gate.wav')); } finally { g.end(); }
});
test('a file comes and goes softly where it was cut, and nothing else of it changes', () => {
  const x = Float32Array.from({ length: 1000 }, () => 0.5), y = Float32Array.from({ length: 1000 }, (_, i) => (i === 0 || i === 999 ? 0 : 0.5));
  softened(x); softened(y);
  assert.deepEqual([x[0], x[72], x[500], x[999]], [0, 0.25, 0.5, 0]); assert.deepEqual([y[1], y[998]], [0.5, 0.5]); softened(new Float32Array(0)); softened(new Float32Array(1));
});
test('what a new game writes into CREDITS.md credits nothing', () => {
  const text = fs.readFileSync(path.join(import.meta.dirname, '../lib/new.mjs'), 'utf8').split('What is by others')[1].split('What it began from')[0].replaceAll('\\`', '`');
  assert.deepEqual(nameless(text, ['NAME.glb', 'rain.wav', 'a/b.png']), ['NAME.glb', 'rain.wav', 'a/b.png']); assert.ok(text.includes('assets/NAME.glb'));
});
test('the advice for a file is something one can do with a file', () => {
  const told = [tone(0.5), new Float32Array(4800), Float32Array.from({ length: 24000 }, (_, i) => Math.sin(2 * Math.PI * 60 * i / RATE) * 0.5), Float32Array.from({ length: 24000 }, (_, i) => Math.sin(2 * Math.PI * 9000 * i / RATE) * 0.5)]
    .flatMap((x) => { const { problems, hints } = judged('a', measure(x), false, 'a.wav'); return [...problems, ...hints]; });
  assert.ok(told.length >= 4); for (const { what, fix } of told) assert.doesNotMatch(fix, /like|body|rough|bright/, what);
});
test('a buffer with nothing in it is no sound', async () => {
  const s = new Sounds(SOUNDS, async () => ({ buffer: { length: 0 } }), { store: null, page: null });
  s.begins(new Set()); await new Promise((d) => setTimeout(d)); assert.equal(s.ready.size, 0);
});
test('what is inside a file is told by its first bytes', () => {
  assert.ok(isWavOrMp3(wav(tone(0.01)))); for (const b of ['ID3\x04', '\xff\xfb\x90', '\xff\xf3\x40']) assert.ok(isWavOrMp3(Buffer.from(b, 'latin1')));
  for (const b of ['\xff\xf1\x50', '\xff\xf9\x50', 'OggS\0', 'fLaC', '\0\0\0\x20ftypM4A', 'RIFF1234AVI ', '']) assert.ok(!isWavOrMp3(Buffer.from(b, 'latin1')), b);
});
test('a part of a file goes round, and its two numbers have to be some', () => {
  const of = (more) => readSounds({ has: () => true, text: () => JSON.stringify([{ name: 'music', loops: true, file: 'music.mp3', ...more }]) });
  assert.deepEqual([of({ from: 0.12, long: 2 })[0].from, of({ from: 0, long: 2 })[0].long, of({})[0].long], [0.12, 2, undefined]);
  for (const more of [{ from: 0.12 }, { long: 2 }, { from: -1, long: 2 }, { from: 0, long: 0 }, { from: 0.02, long: 0.08 }, { from: 0.12, long: 0.19 }, { from: null, long: 2 }, { from: 0, long: 2, file: undefined }]) assert.throws(() => of(more), /goes round/, JSON.stringify(more));
});
test('one of many in a file is cut out, played once and measured alone', async () => {
  const of = (more) => readSounds({ has: () => true, text: () => JSON.stringify([{ name: 'step1', loops: false, file: 'steps.wav', ...more }]) });
  assert.equal(of({ from: 0.5, long: 0.05 })[0].long, 0.05);
  for (const more of [{ from: 0.5 }, { from: 0.5, long: 0.001 }, { from: -1, long: 1 }]) assert.throws(() => of(more), /is played/);
  assert.throws(() => of({ from: 0.5, long: 0.001 }), (e) => /\.cut\(.*0\.01 s/.test(e.fix) && !/loop/.test(e.fix));
  const x = Float32Array.from({ length: RATE }, (_, i) => i / RATE);
  assert.deepEqual([cutOf([x], { from: 0.5, long: 0.25 }).channels[0].length, cutOf([x], { from: 0.5, long: 0.25 }).channels[0][0]], [12000, 0.5]);
  assert.match(cutOf([x], { from: 0.9, long: 0.25 }).wrong.what, /file ends at 1 s/);
});
test('the page lets exactly that part go round, and other loops whole', async () => {
  for (const [duration, want] of [[2.24, [true, 0.12, 2.12, [0, 0.12]]], [2.1, [true, undefined, undefined, [0, 0]]]]) {
  const made = [], node = () => new Proxy({}, { get: (t, k) => t[k] ??= ['gain', 'frequency', 'pan', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release'].includes(k) ? { setTargetAtTime() {} } : () => {} });
  class Context { state = 'running'; currentTime = 1; createGain = node; createDynamicsCompressor = node; createBiquadFilter = node; createStereoPanner = node; createBufferSource() { const n = { playbackRate: { setTargetAtTime() {} }, connect: (x) => x, start(...a) { this.began = a; } }; made.push(n); return n; } }
  const s = new Sounds([{ name: 'music', loops: true, file: 'm.mp3', from: 0.12, long: 2 }, { name: 'rain', loops: true, file: 'r.wav' }], async () => ({ buffer: { length: 9, duration } }), { Context, store: null, page: null, user: null });
  s.begins(new Set()); await new Promise((d) => setTimeout(d)); s.wake();
  s.hear('hold music 0.2 1\nhold rain 1 1\n', 1, () => null);
  assert.deepEqual(made.map((n) => [n.loop, n.loopStart, n.loopEnd, n.began]), [want, [true, undefined, undefined, [0, 0]]]);
  }
});
test('a cut at the very beginning of a file is measured as the page plays it: not softened, so a tick is told', async () => {
  const cut = [{ name: 'step1', loops: false, vary: 0, file: 'steps.wav', from: 0, long: 0.3 }], text = (x) => JSON.stringify(x).replaceAll('"', '\\"');
  const g = game(({ write, swap }) => { write('game/sounds.blood', EXPORTS.replace(text(SOUNDS), text(cut)).replace('hold rain 0.5 1', 'play step1 0.5 1')); swap('game/web.blood', 'priv fn copy_out', 'fn copy_out'); });
  try {
    fs.mkdirSync(g.file('assets'), { recursive: true }); fs.writeFileSync(g.file('assets/steps.wav'), wav(tone(1, 0.5, 0).map((_, i) => 0.5 * Math.cos(2 * Math.PI * 300 * i / RATE))));
    const r = (await g.orc('sound', '--json')).json;
    assert.ok([...r.problems, ...r.hints].some((h) => /step1/.test(h.where) && /tick/.test(h.what + h.fix)), JSON.stringify(r));
  } finally { g.end(); }
});
test('the last one in a file is cut out as well, though its numbers come rounded, and never all of the file', async () => {
  const made = [], node = () => new Proxy({}, { get: (t, k) => t[k] ??= ['gain', 'frequency', 'pan', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release'].includes(k) ? { setTargetAtTime() {} } : () => {} });
  class Context { state = 'running'; currentTime = 1; createGain = node; createDynamicsCompressor = node; createBiquadFilter = node; createStereoPanner = node; createBufferSource() { const n = { playbackRate: { setTargetAtTime() {} }, connect: (x) => x, start(...a) { this.began = a; } }; made.push(n); return n; } }
  const from = Math.fround(5.65), long = Math.fround(0.35), s = new Sounds([{ name: 'last', loops: false, file: 's.wav', from, long }, { name: 'gate', loops: false, file: 'g.wav' }], async () => ({ buffer: { length: 9, duration: 6 } }), { Context, store: null, page: null, user: null });
  assert.ok(from + long > 6);
  s.begins(new Set()); await new Promise((d) => setTimeout(d)); s.wake();
  s.hear('play last 1 1\nplay gate 1 1\n', 1, () => null);
  assert.deepEqual(made.map((n) => n.began), [[0, from, long], [0, 0]]);
});
test('only the part is measured; a file that ends too soon and one that goes on otherwise are told', () => {
  // 300 Hz, two seconds round, with a tenth more on both sides and a silence before it, as an .mp3 gets one
  const whole = (late) => Float32Array.from({ length: Math.round(RATE * 2.24) }, (_, i) => (i < late ? 0 : Math.sin(2 * Math.PI * 300 * (i - late) / RATE) * 0.5));
  for (const late of [0, 1105, 2257]) { const p = partOf([whole(late), whole(late)], { from: 0.12, long: 2 }); assert.deepEqual(p.hints, []); assert.equal(p.channels[1].length, RATE * 2); const { m } = measureAll(p.channels, true); assert.ok(m.seam <= m.step * 1.5 + 0.002, `${late}: ${m.seam}`); }
  assert.match(partOf([whole(0)], { from: 0.12, long: 2.2 }).wrong.what, /begins at 0\.12 s and is 2\.2 s long, and the file ends at 2\.24 s/);
  assert.match(partOf([whole(0)], { from: 0.02, long: 2 }).hints[0].what, /more before the part/); assert.match(partOf([whole(0)], { from: 0.22, long: 2 }).hints[0].what, /more behind the part/);
  assert.match(partOf([whole(0)], { from: 0.12, long: 2.0016 }).hints[0].what, /before it isn't what it ends with, and what lies behind it isn't/);
  const { m } = measureAll([whole(0)], true); assert.ok(judged('a', m, true, 'a.mp3').hints.some((h) => /gap/.test(h.what))); assert.ok(!judged('a', m, true, 'a.mp3', true).hints.some((h) => /gap/.test(h.what)));
  // a bass whose part is 1 ms too short: the pieces around it still look alike, and the jump leads to the numbers and not to a .wav
  const bass = Float32Array.from({ length: Math.round(RATE * 2.24) }, (_, i) => Math.sin(2 * Math.PI * 60 * (i / RATE - 0.12)) * 0.5), p = partOf([bass], { from: 0.12, long: 1.999 });
  assert.deepEqual(p.hints, []); const told = judged('a', measureAll(p.channels, true).m, true, 'a.mp3', true).hints.find((h) => /doesn't fit/.test(h.what)); assert.match(told.fix, /two numbers in \.loop_part/); assert.doesNotMatch(told.fix, /\.wav/);
  assert.match(partOf([whole(0)], { from: 0.02, long: 2 }).hints[0].fix, /-ss 1\.88 -t 2\.24 /);
  // for the shortest part there may be, the line for ffmpeg begins inside the loop's three rounds and ends there
  const [, ss, t] = /-ss (\S+) -t (\S+) /.exec(partOf([whole(0)], { from: 0.02, long: 0.2 }).hints[0].fix).map(Number); assert.ok(ss >= 0 && ss + t <= 0.6, `${ss} ${t}`);
});
test('a preloaded sound file is read once before begins, and unknown preload names stay in odd', async () => {
  const list = readSounds({ has: () => true, text: () => JSON.stringify([{ name: 'radio', loops: false, file: 'radio.wav', preload: true }, { name: 'rain', loops: true, file: 'rain.wav' }, { name: 'missing', wrong: 'preload' }]) });
  assert.deepEqual(list.map((s) => [s.name, s.preload]), [['radio', true], ['rain', undefined]]);
  assert.deepEqual(list.odd, [{ name: 'missing', wrong: 'preload' }]);
  const seen = [], buffer = { length: 9, duration: 1 };
  const s = new Sounds(list, async (i) => { seen.push(list[i].name); return { buffer }; }, { store: null, page: null });
  await Promise.all(s.preload());
  assert.deepEqual([seen, s.used, s.buffer('radio') === buffer], [['radio'], false, true]);
  s.begins(new Set(['radio']));
  await new Promise((d) => setTimeout(d));
  assert.deepEqual(seen, ['radio', 'rain'], 'preloaded file is not fetched or decoded a second time');
});

test('only a sound with a file of its own stays packed', () => {
  const read = (s) => readSounds({ has: () => true, text: () => JSON.stringify([{ name: 'radio', loops: false, ...s }]) });
  assert.equal(read({ file: 'radio.mp3', packed: true })[0].packed, true);
  assert.equal(read({ file: 'radio.mp3', loops: true, from: 0.1, long: 5, packed: true })[0].packed, true);
  for (const s of [{ packed: true }, { file: 'a.wav', from: 0, long: 1, packed: true }, { file: 'a.wav', packed: 1 }]) assert.throws(() => read(s), /can't stay packed/);
});
test('a film that begins late plays along from where whatever is still heard began', () => {
  const list = ['music', 'speech', 'step'].map((name) => ({ name })), made = new Map([['music', 60], ['speech', 20], ['step', 0.4]].map(([name, s]) => [name, { samples: { length: s * RATE * 2 }, channels: 2 }]));
  const log = (at) => ({ steps: Array.from({ length: 3000 }, (_, step) => ({ step, text: at(step).join('\n') })) }), from = (at) => leads(log(at), { list, made, begin: 2400 });
  assert.equal(from(() => []), 2400 - 8 * 60, 'eight seconds for the echoes');
  assert.equal(from((n) => (n >= 30 ? ['hold music 1 1'] : [])), 30, 'music that has been held since then');
  assert.equal(from((n) => (n >= 30 && n < 900 ? ['hold music 1 1'] : [])), 1920, 'music that ended before');
  assert.equal(from((n) => (n >= 30 && n !== 1000 ? ['hold music 1 1'] : [])), 1001, 'music that was let go and held again');
  assert.equal(from((n) => (n === 1300 ? ['play speech 1 1'] : [])), 1300, 'words that are still being said');
  assert.equal(from((n) => (n === 1000 || n % 30 === 0 ? [n === 1000 ? 'play speech 1 1' : 'play step 1 1'] : [])), 1920, 'words and steps that are over');
  assert.equal(leads(log(() => []), { list, made, begin: 100 }), 0, 'never before the game');
  made.set('speech', { buffer: { duration: 20 } });
  assert.equal(from((n) => (n === 1300 ? ['play speech 1 1'] : [])), 1300, 'words from a file, which the browser has unpacked');
});
/** What a browser hears in a film: [seconds, the loudest]. */
async function heard(film) {
  const browser = await launch(), page = await browser.newPage();
  try {
    return await page.evaluate(async (b64) => {
      const b = await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(await (await fetch(`data:video/webm;base64,${b64}`)).arrayBuffer());
      return [b.duration, b.getChannelData(0).reduce((m, x) => Math.max(m, Math.abs(x)), 0)];
    }, film.toString('base64'));
  } finally { await browser.close(); }
}
test('a film with sound has what the game asks to be heard, as long as its pictures, and says what is missing', async () => {
  const g = game(({ write, swap }) => { write('game/sounds.blood', EXPORTS); swap('game/web.blood', 'priv fn copy_out', 'fn copy_out'); });
  try {
    fs.mkdirSync(g.file('assets/sky'), { recursive: true }); fs.writeFileSync(g.file('assets/sky/rain.wav'), wav(tone(1, 0.5, 0)));
    const film = (...a) => g.orc('see', 'win', '--film', '--size', '160x90', '--level', 'low', '--json', ...a);
    const loud = await film('--sound', '--out', 'loud.webm'), mute = await film('--out', 'mute.webm');
    assert.deepEqual([loud.code, mute.code], [0, 0], JSON.stringify([loud.json, mute.json]));
    assert.ok(!g.read('mute.webm').includes('A_OPUS'));
    const [seconds, peak] = await heard(g.read('loud.webm'));
    assert.ok(Math.abs(seconds - loud.json.pictures / 30) < 0.1, `${seconds}s of sound for ${loud.json.pictures} pictures`);
    assert.ok(peak > 0.02 && peak <= 1, `the loudest is ${peak}`);
    fs.rmSync(g.file('assets/sky/rain.wav'));
    const without = await film('--sound', '--out', 'without.webm');
    assert.match(JSON.stringify(without.json), /rain/, 'a sound that is not there is named');
    const wrong = await g.orc('see', 'win', '--sound', '--json');
    assert.ok(wrong.code !== 0 && /only with --film/.test(JSON.stringify(wrong.json)), JSON.stringify(wrong.json));
  } finally { g.end(); }
});
