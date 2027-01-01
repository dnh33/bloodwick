// The sounds of a game: what the measuring finds, how the page reads and places them, and that nothing there ever throws.
import assert from 'node:assert/strict';
import test from 'node:test';
import { judged, measure, picture, wav } from '../lib/sound.mjs';
import { Game, makeSound, readSounds } from '../web/game.js';
import { MOST, RATE, Sounds, counted, leads, placed, readHeard, Retold, varied } from '../web/sound.js';

const tone = (hz, seconds, loud = 0.5, ends = 0.01) => Float32Array.from({ length: RATE * seconds }, (_, i) => Math.sin(2 * Math.PI * hz * i / RATE) * loud * Math.min(1, i / RATE / ends, (seconds - (i + 1) / RATE) / ends));
const faults = (x, loops) => judged('it', measure(x, loops), loops);

test('a measured tone is what it was made of', () => {
  const m = measure(tone(1000, 1));
  assert.equal(m.seconds, 1);
  assert.ok(Math.abs(m.peak - 0.5) < 0.005 && Math.abs(m.tones[0] - 1000) < 24 && m.middle > 98, JSON.stringify(m));
  assert.ok(Math.abs(m.loud - 20 * Math.log10(0.5 / Math.SQRT2)) < 0.2, `${m.loud} dB`);
});
test('it tells what the small speakers of a laptop hardly play', () => {
  const deep = tone(70, 1), both = deep.map((v, i) => v * 0.7 + Math.sin(2 * Math.PI * 500 * i / RATE) * 0.3 * Math.min(1, i / 480, (RATE - 1 - i) / 480));
  assert.ok(measure(deep).carried < 5 && measure(tone(500, 1)).carried > 95, 'the share from 150 to 1500 Hz');
  assert.match(faults(deep).hints[0].what, /laptop/);
  assert.deepEqual(faults(both).hints, []);
});
test('it finds silence, clipping, ticks, bad seams, beeps and numbers that are none', () => {
  assert.match(faults(new Float32Array(9600)).problems[0].what, /nothing is to be heard/);
  assert.match(faults(tone(100, 0.5, 3).map((v) => Math.max(-1, Math.min(1, v)))).problems[0].what, /clipped/);
  assert.match(faults(tone(100, 0.5).subarray(0, 9000)).problems[0].what, /tick/);
  assert.match(faults(tone(1000, 1)).hints[0].what, /beep/);
  assert.match(faults(Float32Array.of(0, NaN, 0)).problems[0].what, /no number/);
  const whole = Float32Array.from({ length: RATE }, (_, i) => Math.sin(2 * Math.PI * 100 * i / RATE) * 0.5);
  assert.equal(faults(whole, true).problems.length, 0);
  assert.match(faults(whole.subarray(0, RATE - 120), true).problems[0].what, /doesn't fit/);
});
test('the files begin as such files do', () => {
  const x = tone(440, 0.2);
  assert.equal(wav(x).toString('latin1', 0, 4), 'RIFF');
  assert.equal(wav(x).length, 44 + x.length * 2);
  assert.equal(picture(x).readUInt32BE(0), 0x89504e47);
});

// The page's player, with a browser made of cardboard.
class Param { constructor() { this.value = 0; this.calls = []; } setTargetAtTime(v, t, s) { assert.ok([v, t, s].every(Number.isFinite)); this.to = v; this.calls.push(v); } cancelScheduledValues() {} }
class Node_ { constructor() { for (const k of ['gain', 'frequency', 'Q', 'pan', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release']) this[k] = new Param(); } connect() {} disconnect() {} start() { this.started = true; } stop(t) { this.stops = t; } }
class Fake { constructor() { this.state = 'suspended'; this.currentTime = 1; this.made = []; } resume() { this.state = 'running'; return Promise.resolve(); } suspend() { this.state = 'suspended'; return Promise.resolve(); }
  createGain() { return new Node_(); } createDynamicsCompressor() { return new Node_(); } createBiquadFilter() { return new Node_(); } createStereoPanner() { return new Node_(); } createBufferSource() { const n = new Node_(); this.made.push(n); return n; } createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; } }
const cam = { eye: [0, 0, 0], ahead: [0, 0, -1], up: [0, 1, 0] }, list = [{ name: 'hit' }, { name: 'engine', loops: true }], make = async () => ({ samples: new Float32Array(100) });
const ready = async (o = {}) => { const s = new Sounds(list, make, { Context: Fake, page: { hidden: false }, store: null, ...o }); if (!o.cold) s.begins(new Set()); await new Promise((d) => setTimeout(d)); await new Promise((d) => setTimeout(d)); return s; };
test('places: right is right, far is faint and dull', () => { assert.ok(placed(cam, [10, 0, 0]).side > 0.5); assert.ok(placed(cam, [-10, 0, 0]).side < -0.5); assert.equal(placed(cam, [0, 0, -2]).loud, 1); assert.ok(Math.abs(placed(cam, [0, 0, -25]).loud - 0.1) < 1e-9 && placed(cam, [0, 0, -51]).loud === 0 && placed(cam, [0, 0, -51], 200).loud > 0.3); assert.ok(placed(cam, [0, 0, -600]).open < 2000); assert.equal(placed(cam, [0, 0, 0]).side, 0); });
test('lines: two loops of a name stay two; odd lines are passed over', () => { const r = readHeard('play hit 0.9 1\nhold engine 1 1\nhold engine 1 2 1 2 3 25\nwrong hit\nplay x\n'); assert.equal(r.length, 3); assert.equal(r[0].loud, 0.9); assert.deepEqual([r[1].key, r[2].key], ['engine 0', 'engine 1']); });
test('nothing before a key, then it plays; a loop that is not held any more ends', async () => { const s = await ready(); s.hear('play hit 1 1\n', 1, () => cam); assert.equal(s.ctx, null); s.wake(); s.hear('play hit 1 1\nhold engine 1 1\n', 2, () => cam); assert.equal(s.ctx.made.length, 2); assert.equal(s.held.size, 1); s.hear('hold engine 0.5 2\n', 3, () => cam); assert.equal(s.ctx.made.length, 2); const [v] = s.held.values(); assert.equal(v.gain.gain.to, 0.5); s.hear('', 4, () => cam); assert.equal(s.held.size, 0); assert.ok(v.source.stops > 1); });
test('never more than so many at once', async () => { const s = await ready(); s.wake(); for (let i = 0; i < 100; i++) s.hear('play hit 1 1\n', i, () => cam); assert.equal(s.voices.size, MOST); });
test('a broken browser, no browser, a camera that throws: silence', async () => { for (const Context of [undefined, class { constructor() { throw Error('no'); } }]) { const s = await ready({ Context: Context ?? null }); s.wake(); s.hear('play hit 1 1\n', 1, () => cam); s.mute(); s.sleep(true); s.close(); } const s = await ready(); s.wake(); s.hear('play hit 1 1 1 2 3 25\n', 1, () => { throw Error('x'); }); });
test('mute is kept, and a hidden page sleeps', async () => { const kept = new Map(), store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }; const s = await ready({ store }); s.wake(); assert.equal(s.mute(), true); assert.equal((await ready({ store })).off, true); s.sleep(true); assert.equal(s.ctx.state, 'suspended'); });
test('an iPhone whose switch is on silence plays it all the same, but not a muted game, and what a page chose stays', async () => {
  const session = { type: 'auto' }, s = await ready({ session });
  assert.equal(session.type, 'auto', 'nothing before the first key or touch');
  s.wake(); assert.equal(session.type, 'playback');
  s.mute(); assert.equal(session.type, 'auto');
  s.mute(); assert.equal(session.type, 'playback');
  const own = { type: 'play-and-record' }, o = await ready({ session: own });
  o.wake(); o.mute(); o.mute(); assert.equal(own.type, 'play-and-record');
  (await ready({ session: undefined })).wake();
});
test('the same step varies the same', () => { assert.equal(varied(7), varied(7)); for (let i = 0; i < 999; i++) assert.ok(Math.abs(varied(i) - 1) <= 0.03 + 1e-9); });

test('twice in a step is once, the louder as it is heard from here', async () => {
  const s = await ready(); s.wake();
  s.hear('play hit 0.5 1\nplay hit 0.9 1\n', 1, () => cam);
  assert.equal(s.ctx.made.length, 1); assert.equal([...s.voices][0].level, 0.9);
  s.hear('play hit 0.9 1 0 0 -40 25\nplay hit 0.8 1 0 0 -2 25\n', 2, () => cam);
  assert.equal(s.ctx.made.length, 2); assert.equal([...s.voices][1].level, 0.8);
});
test('what goes wrong with one sound leaves the others alone, and loops still end', async () => {
  const many = [{ name: 'none' }, { name: 'bad' }, ...list], s = await ready();
  const t = new Sounds(many, async (i) => ({ samples: new Float32Array(many[i].name === 'none' ? 0 : 100) }), { Context: Fake, page: { hidden: false }, store: null });
  t.begins(new Set()); await new Promise((d) => setTimeout(d)); t.wake(); let tries = 0; const make = t.ctx.createBuffer; t.ctx.createBuffer = (c, n, r) => { if (tries++ === 1) throw Error('no'); return make(c, n, r); };
  t.hear('hold engine 1 1\n', 1, () => cam); assert.equal(t.held.size, 1);
  t.hear('play none 1 1\nplay bad 1 1\nplay hit 1 1\n', 2, () => cam);
  assert.equal(t.voices.size, 1); assert.equal(t.held.size, 0); t.hear('play bad 1 1\n', 3, () => cam); assert.equal(tries, 3);
  s.wake(); s.hear('hold engine 1 1\n', 1); s.hear('play hit 1 1 1 2 3 0\n', 2, () => { throw Error('x'); }); assert.equal(s.held.size, 0); assert.equal(s.voices.size, 1);
  s.camera = cam; s.hear('play hit NaN 1 1 2 3 0\n', 3, () => cam); for (const v of s.voices) assert.ok(Number.isFinite(v.level));
});
test('the camera is asked once a picture, and only when sounds have places', async () => {
  const s = await ready(); let asked = 0; const camera = () => { asked += 1; return cam; };
  s.wake(); s.hear('play hit 1 1\n', 1, camera); s.look(camera); assert.equal(asked, 0);
  for (let i = 0; i < 6; i++) s.hear('play hit 1 1 1 2 3 25\n', i, camera); assert.equal(asked, 1); s.look(camera); assert.equal(asked, 2);
});
test('Escape opens nothing, a broken start is tried again, and who can\'t unmute isn\'t muted', async () => {
  const user = { hasBeenActive: false }, s = await ready({ user }); s.wake(); assert.equal(s.ctx, null); user.hasBeenActive = true; s.wake(); assert.ok(s.ctx);
  let first = true; const t = await ready({ Context: class extends Fake { createGain() { if (first) { first = false; throw Error('no'); } return super.createGain(); } } }); t.wake(); assert.equal(t.ctx, null); t.wake(); assert.ok(t.ctx && t.out);
  const store = { getItem: () => 'off', setItem() {} }; assert.equal((await ready({ store })).off, true); assert.equal((await ready({ store, keep: false })).off, false);
});

// What the tools make of a module's words, with a module made of cardboard.
const module_ = (sounds) => ({ has: (n) => n !== 'orc_took', text: () => JSON.stringify(sounds) });
test('a wrong name is told by its name', () => {
  const s = (name) => ({ name, loops: false });
  assert.throws(() => readSounds(module_([s('hit'), s('hit')])), (e) => /two sounds are called hit/.test(e.message) && /retune/.test(e.fix));
  assert.throws(() => readSounds(module_([s('Gate')])), /"Gate"/);
  const list = readSounds(module_([s('hit'), { name: 'hit', wrong: 'loop' }])); assert.equal(list.length, 1); assert.deepEqual(list.odd, [{ name: 'hit', wrong: 'loop' }]);
});
test('sounds are counted as they are heard, and every line that can\'t be is told', () => {
  let says = ''; const g = Object.assign(Object.create(Game.prototype), { sounds: [{ name: 'hit', loops: false }, { name: 'engine', loops: true }], begun: { hit: 0, engine: 0 }, heard: '', unheard: new Map(), steps: 1, i: { text: () => says } });
  const step = (text) => { says = text; g.listen(); };
  step('play hit 1 1\nplay hit 0.5 1\n'); assert.equal(g.begun.hit, 1);
  step('hold engine 1 1\n'); step('hold engine 1 1\nhold engine 0.5 2\n'); assert.equal(g.begun.engine, 2); step('hold engine 1 1\n'); step(''); step('hold engine 1 1\n'); assert.equal(g.begun.engine, 3);
  assert.equal(g.unheard.size, 0);
  for (const [line, why] of [['plya hit 1 1', 'form'], ['play hit', 'form'], ['play hit NaN 1', 'number'], ['play engine 1 1', 'play'], ['hold hit 1 1', 'hold'], ['play moo 1 1', 'unknown'], ['wrong own.3 none', 'none']]) { g.unheard.clear(); step(`${line}\n`); assert.equal([...g.unheard.values()][0]?.why, why, line); }
  assert.equal(g.begun.hit, 1);
});
test('a room, its echo, what stands between, and what is heard past it', async () => {
  const heard = readHeard('room hall 0.5 400\nplay hit 1 1 1 0 0 10 0.5\nplay breath 1 1\n');
  assert.deepEqual([heard.room, heard.length, heard[0].behind, heard[1].behind], [{ name: 'hall', wet: 0.5, open: 400 }, 2, 0.5, 0]); assert.equal(readHeard('play hit 1 1\n').room, null);
  const free = placed(cam, [0, 0, -5], 25), wall = placed(cam, [0, 0, -5], 25, 0.8), back = placed(cam, [0, 0, 5], 25);
  assert.ok(wall.loud < free.loud && wall.open < free.open / 4 && back.open < free.open && back.loud === free.loud);
  // far off it is the room that is heard: it gets less of the sound itself, and as much of the echo
  const near = placed(cam, [0, 0, -2.5], 25), far = placed(cam, [0, 0, -12], 25); assert.ok(far.loud < near.loud / 3 && far.room === near.room);
  const list = [{ name: 'hit' }, { name: 'breath', near: true }, { name: 'hall', echo: true }, { name: 'pool', echo: true }], folded = [];
  class Rooms extends Fake { constructor() { super(); for (const k of ['createGain', 'createDynamicsCompressor', 'createBiquadFilter', 'createStereoPanner', 'createConvolver', 'createBufferSource']) this[k] = () => { const n = new Node_(); n.kind = k; n.to = new Set(); n.connect = (x) => n.to.add(x); n.disconnect = (x) => (x ? n.to.delete(x) : n.to.clear()); this.made.push(n); return n; }; this.destination = {}; this.createBuffer = (c, n) => { const all = Array.from({ length: c }, () => new Float32Array(n)); if (c === 2) folded.push(all); return { length: n, getChannelData: (i) => all[i] }; }; } } 
  const s = new Sounds(list, async (i) => (list[i].echo ? { samples: Float32Array.of(1, 2, 3, 4), channels: 2 } : { samples: new Float32Array(100) }), { Context: Rooms, page: { hidden: false }, store: null });
  s.begins(new Set()); for (let i = 0; i < 4; i++) await new Promise((d) => setTimeout(d)); s.wake();
  s.hear('room hall 0.5 400\nplay hit 1 1 1 0 0 10\nplay breath 1 1\n', 1, () => cam);
  assert.deepEqual(folded.map((b) => b.map((x) => [...x])), [[[1, 3], [2, 4]]]);
  const hall = s.rooms.get('hall'), [hit, breath] = [...s.voices];
  assert.ok(s.sent.to.has(hall.folds) && hall.gain.gain.to === 0.5 && s.world.frequency.to === 400 && hall.folds.normalize === false);
  const all = s.bus('effects'); assert.ok(all.world.to.has(s.world) && all.sent.to.has(s.sent) && all.out.to.has(s.out)); assert.ok(hit.side.to.has(all.world) && hit.room.to.has(all.sent)); assert.ok(breath.side.to.has(all.out) && breath.room === null);
  s.hear('room pool 1 20000\n', 2, () => cam); assert.equal(hall.gain.gain.to, 0); assert.ok(hall.on, 'it rings out first');
  s.ctx.currentTime += 5; s.hear('room pool 1 20000\n', 3, () => cam); assert.ok(!hall.on && !s.sent.to.has(hall.folds)); assert.ok(s.rooms.get('pool').on);
  const g = Object.assign(Object.create(Game.prototype), { sounds: [{ name: 'hall', echo: true, loops: false }], begun: {}, heard: '', unheard: new Map(), steps: 1, i: { text: () => 'room hall 1 20000\nplay hall 1 1\nroom moo 1 1\n' } });
  g.listen(); assert.deepEqual([...g.unheard.values()].map((u) => u.why), ['echo', 'form']);
});
test('one that plays already is told anew: a voice clears while the door opens', async () => {
  const s = await ready(), high = (v) => v.dull.frequency.to ?? v.dull.frequency.value;
  s.wake(); s.hear('play hit 1 1 0 0 -2 25 0.85\n', 1, () => cam); s.hear('play hit 1 1 0 0 -2 25 0.85\n', 2, () => cam);
  const [old, v] = [...s.voices], was = high(v), rate = v.source.playbackRate.value, began = s.report().started, until = v.until;
  let last = was;
  for (const behind of [0.7, 0.5, 0.3, 0]) { s.hear(`follow hit 0.8 1 0 0 -2 25 ${behind}\n`, 3, () => cam); assert.ok(high(v) > last); last = high(v); }
  assert.equal(high(old), was, 'only the youngest'); assert.equal(s.voices.size, 2); assert.equal(s.report().started, began);
  assert.ok(Math.abs(v.gain.gain.to - 0.8) < 1e-9 && v.source.playbackRate.to === rate && v.until === until);
  s.hear('follow hit 1 2 0 0 -2 25\n', 4, () => cam); assert.ok(Math.abs(v.source.playbackRate.to - 2 * rate) < 1e-9);
  s.voices.clear(); s.hear('follow hit 1 1\nfollow engine 1 1\nfollow moo 1 1\n', 5, () => cam); assert.equal(s.voices.size, 0);
  // the youngest was cut off for louder ones: the older one of its name stays as it is
  s.hear('play hit 1 1 0 0 -2 25\n', 6, () => cam); const [stays] = s.voices; s.hear('play hit 0.01 1 0 0 -2 25\n', 7, () => cam); s.voices.delete([...s.voices][1]);
  s.hear('follow hit 0 1 0 0 -2 25\n', 8, () => cam); assert.equal(stays.level, 1);
  // a film that begins in the middle of a voice that was made slower plays it from its beginning
  const log = { steps: [{ step: 0, text: 'play hit 1 1\n' }, { step: 1, text: 'follow hit 1 0.5\n' }, { step: 900, text: '' }] }, film = { list: [{ name: 'hit', vary: 0 }], made: new Map([['hit', { buffer: { duration: 10 } }]]), begin: 900 };
  assert.equal(leads(log, film), 0); assert.equal(leads({ steps: [log.steps[0], log.steps[2]] }, film), 420);
  assert.equal(leads({ steps: [{ step: 0, text: 'play hit 1 2\n' }, { step: 1, text: 'follow hit 1 1\n' }, { step: 590, text: '' }] }, { ...film, begin: 590 }), 0);
  // still on its way: it begins as it was told last
  const cold = await ready({ cold: true }); cold.wake(); cold.hear('play hit 1 1 0 0 -2 25 0.85\n', 1, () => cam); cold.hear('follow hit 0.5 1 0 0 -2 25 0\n', 2, () => cam);
  for (let i = 0; i < 4; i++) await new Promise((d) => setTimeout(d)); assert.equal([...cold.voices][0].gain.gain.value, 0.5);
  // and the tools count it as no new sound
  const g = Object.assign(Object.create(Game.prototype), { sounds: [{ name: 'hit', loops: false }, { name: 'engine', loops: true }], begun: { hit: 0 }, heard: '', unheard: new Map(), steps: 1, i: { text: () => 'follow hit 1 1 0 0 1 9 0.5\nfollow engine 1 1\n' } });
  g.listen(); assert.deepEqual([g.begun.hit, [...g.unheard]], [0, [['engine', { step: 1, why: 'follow' }]]]);
});
test('a room answers on a device with 44,100 samples a second, too, and as loudly', async () => {
  const x = Float32Array.from({ length: 4800 }, (_, i) => Math.exp(-i / 960) * (i % 2 ? 1 : 2)), y = counted(x, 2, 44100), all = (v, c) => v.reduce((s, a, i) => (i % 2 === c ? s + a : s), 0);
  for (const c of [0, 1]) assert.ok(Math.abs(all(y, c) / all(x, c) - 1) < 0.01, `${all(y, c)} ${all(x, c)}`); assert.equal(y.length % 2, 0);
  const asked = [], s = new Sounds([{ name: 'hall', echo: true }], null, { store: null, page: null }); s.ctx = { sampleRate: 44100, createBuffer: (c, n, rate) => { asked.push([c, rate]); return { getChannelData: () => new Float32Array(n) }; } };
  s.ready.set('hall', { samples: x, channels: 2, echo: true }); s.buffer('hall'); s.ready.set('hit', { samples: x }); s.buffer('hit'); assert.deepEqual(asked, [[2, 44100], [1, RATE]]);
});
test('channels: music sinks under speech and comes back, a step and a setting make one quieter, and a voice is never the one that goes', async () => {
  const all = [{ name: 'hit' }, { name: 'bang', hush: [0.2, 0.5] }, { name: 'word', channel: 'speech' }, { name: 'theme', loops: true, channel: 'music', under: 0.4 }, { name: 'rain', loops: true, channel: 'ambient', under: 0.4 }];
  class Timed extends Fake { createBuffer(c, n) { return { duration: 2, length: n, getChannelData: () => new Float32Array(n) }; } }
  const s = new Sounds(all, make, { Context: Timed, page: { hidden: false }, store: null }), loud = (c) => s.bus(c).out.gain.to ?? s.bus(c).out.gain.value;
  s.begins(new Set()); for (let i = 0; i < 4; i++) await new Promise((d) => setTimeout(d)); s.wake();
  const on = 'hold theme 1 1\nhold rain 1 1\n';
  s.hear(`${on}play hit 1 1\n`, 1, () => cam);
  assert.deepEqual(['music', 'ambient', 'effects', 'speech'].map(loud), [1, 1, 1, 1]);
  s.hear(`${on}play word 0.3 1\n`, 2, () => cam);
  assert.deepEqual(['music', 'ambient', 'effects', 'speech'].map(loud), [0.4, 0.4, 1, 1]);
  for (let i = 3; i < 60; i++) s.hear(`${on}play hit 1 1\n`, i, () => cam);
  assert.equal(s.voices.size, MOST); assert.equal([...s.voices].filter((v) => v.speech).length, 1, 'louder ones came, and it is still there');
  s.hear(`${on}mix music 0.5\n`, 60, () => cam); assert.equal(loud('music'), 0.2);
  s.ctx.currentTime += 1.9; s.hear(on, 61, () => cam); assert.equal(loud('music'), 0.4, 'nothing says 0.5 any more, and somebody still speaks');
  s.ctx.currentTime += 0.2; s.hear(on, 62, () => cam); assert.deepEqual([loud('music'), loud('ambient')], [1, 1]);
  s.loud(0.25, 'music'); assert.equal(loud('music'), 0.25); s.loud(1, 'music');
  // the page of the game and the player each say how loud, and neither forgets what the other said
  const all_ = () => s.out.gain.to ?? s.out.gain.value, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} and ${b}`);
  s.loud(0.5); s.loud(0.5, 'music'); s.chosen((kind) => ({ all: 0.8, music: 0.4 })[kind] ?? 1);
  near(all_(), 0.9 * 0.4); near(loud('music'), 0.2);
  s.chosen(() => 1); near(all_(), 0.45); near(loud('music'), 0.5); s.loud(1); s.loud(1, 'music');
  // nor is one that the player has turned off, and the same goes for a shot
  s.chosen((kind) => (kind === 'speech' || kind === 'effects' ? 0 : 1)); s.hear(`${on}play word 1 1\nplay bang 1 1\n`, 63, () => cam); assert.equal(loud('music'), 1); assert.equal(s.hushed, undefined);
  s.chosen(() => 1); s.hear(`${on}play bang 1 1\n`, 64, () => cam); assert.equal(loud('music'), 0.4, 'the word still goes on, and is heard now'); assert.ok(s.hushed.low < 0.3);
  s.ctx.currentTime += 3; s.hear(on, 65, () => cam); assert.equal(loud('music'), 1);
  // one that is spoken far away is no reason
  s.hear(`${on}play word 1 1 0 0 -600 25\n`, 66, () => cam); assert.equal(loud('music'), 1);
});
test('a line for a channel is read, and one for none is told', () => {
  assert.deepEqual([...readHeard('mix music 0.5\nmix music 0.25\nmix x\n').mix], [['music', 0.25]]);
  const g = Object.assign(Object.create(Game.prototype), { sounds: [], begun: {}, heard: '', unheard: new Map(), steps: 1, i: { text: () => 'mix music 0.5\nmix musik 1\nmix speech nan\nwrong ambient mix\n' } });
  g.listen(); assert.deepEqual([...g.unheard], [['mix musik 1', { step: 1, why: 'form' }], ['mix speech nan', { step: 1, why: 'form' }], ['ambient', { step: 1, why: 'mix' }]]);
  const read = (more) => readSounds({ has: () => true, text: () => JSON.stringify([{ name: 'a', loops: false, ...more }]) });
  assert.equal(read({ channel: 'music', under: 0 })[0].channel, 'music'); assert.throws(() => read({ channel: 'musik' }), /belongs to the channel/); assert.throws(() => read({ under: 2 }), /while somebody speaks/);
});
test('a number called sound.on is a game\'s own when it has no sounds', () => {
  const g = (sounds) => Object.assign(Object.create(Game.prototype), { sounds, begun: {}, numbers: () => ({ 'sound.on': 1 }) });
  assert.deepEqual(g([]).told(), { 'sound.on': 1 }); assert.throws(() => g([{ name: 'hit' }]).told(), /sound\.on/);
});
test('short, odd and nearly seamless sounds are judged fairly', () => {
  assert.deepEqual(faults(tone(1000, 0.004, 0.5, 0.001)).problems, []);
  const one = tone(300, 0.5); one[9000] = 1; assert.deepEqual(faults(one).problems, []);
  const none = tone(300, 0.5); none[50] = NaN; none[60] = Infinity; const m = measure(none); assert.equal(m.odd, 2); assert.ok([m.loud, m.offset, m.low, m.one].every(Number.isFinite), JSON.stringify(m));
  const wave = Float32Array.from({ length: RATE }, (_, i) => Math.sin(2 * Math.PI * 50 * i / RATE) * 0.5); assert.deepEqual(faults(wave, true).problems, []);
  assert.match(faults(wave.subarray(0, RATE - 200), true).problems[0].what, /doesn't fit/);
});
test('a game that asks for no sound is left alone, and the first one asked for is made first and still heard', async () => {
  const asked = [], told = []; let give; const s = new Sounds(list, (i) => { asked.push(list[i].name); return new Promise((d) => { if (list[i].name === 'engine') give = d; else d({ samples: new Float32Array(9) }); }); }, { Context: Fake, page: { hidden: false }, store: null, used: () => told.push(1) });
  s.wake(); s.hear('', 1, () => cam); s.hear('wrong hit hold\n', 2, () => cam); await new Promise((d) => setTimeout(d)); assert.deepEqual([asked, told, s.used], [[], [], false]);
  s.hear('hold engine 1 1\n', 3, () => cam); await new Promise((d) => setTimeout(d)); assert.deepEqual([asked, told], [['engine', 'hit'], [1]]);
  give({ samples: new Float32Array(9) }); await new Promise((d) => setTimeout(d)); s.hear('hold engine 1 1\n', 4, () => cam); assert.equal(s.held.size, 1); assert.equal(told.length, 1);
  for (const [after, voices] of [[0.1, 1], [0.6, 0]]) { const t = await ready({ cold: true }), before = t.voices.size; t.wake(); t.hear('play hit 1 1\n', 1, () => cam); assert.equal(t.voices.size, before); t.ctx.currentTime += after; await new Promise((d) => setTimeout(d)); assert.equal(t.voices.size, voices, `${after} s late`); }
});
test('a sound that gets longer each time doesn\'t go on for ever', () => {
  let n = 1 << 20; assert.throws(() => makeSound({ alloc: () => 0, call: (name) => (name === 'orc_sound' ? (n += 9) : 0), e: { memory: { buffer: new ArrayBuffer(8) } } }, 0), /longer each time/);
});

test('late one-shot drops at 250 ms are counted, and preloaded cues play on the step requested', async () => {
  // Controlled-delay repro: 100 ms & 249 ms start once; 250 ms & 350 ms drop and are counted.
  for (const [delay, started, droppedLate] of [[0.1, 1, 0], [0.249, 1, 0], [0.25, 0, 1], [0.35, 0, 1]]) {
    let give;
    const s = new Sounds([{ name: 'radio' }], () => new Promise((d) => { give = d; }), { Context: Fake, page: { hidden: false }, store: null });
    s.wake();
    s.hear('play radio 1 1\n', 1, () => cam);
    await Promise.resolve();
    s.ctx.currentTime += delay;
    give({ buffer: { length: 100, duration: 1 } });
    await new Promise((d) => setTimeout(d));
    const r = s.report();
    assert.deepEqual([s.ctx.made.length, r.requested, r.started, r.droppedLate, r.unavailable], [started, 1, started, droppedLate, 0], `delay ${delay}s`);
    if (droppedLate) {
      assert.equal(r.byName.radio.droppedLate, 1);
      assert.equal(r.recentDrops.at(-1)?.name, 'radio');
      assert.equal(r.recentDrops.at(-1)?.reason, 'late');
      assert.ok(r.recentDrops.at(-1)?.waitMs >= 250);
    }
  }

  // Preloaded cue with slow decoder: primed before hear() without triggering `used`, fetched once, starts synchronously.
  const calls = [], told = [];
  let giveRadio;
  const both = [{ name: 'radio', preload: true }, { name: 'hit' }];
  const p = new Sounds(both, (i) => {
    calls.push(both[i].name);
    if (both[i].name === 'radio') return new Promise((d) => { giveRadio = d; });
    return Promise.resolve({ samples: new Float32Array(100) });
  }, { Context: Fake, page: { hidden: false }, store: null, used: () => told.push(1) });
  const waiting = p.preload();
  assert.equal(waiting.length, 1);
  await Promise.resolve();
  assert.deepEqual([p.used, told.length, calls], [false, 0, ['radio']]);
  giveRadio({ buffer: { length: 100, duration: 1 } });
  await Promise.all(waiting);
  assert.deepEqual([p.used, told.length], [false, 0]);
  p.wake();
  p.hear('play radio 1 1\n', 5, () => cam);
  await Promise.resolve();
  assert.deepEqual([p.ctx.made.length, p.used, told.length, calls], [1, true, 1, ['radio', 'hit']]);
  assert.deepEqual([p.report().requested, p.report().started, p.report().droppedLate, p.report().unavailable], [1, 1, 0, 0]);
});

test('hidden tab, overwritten late cues, missing files and locked first click are counted and never fire stale', async () => {
  // Hidden tab clears pending late cues so frozen ctx.currentTime never replays stale speech later.
  let give;
  const hidden = new Sounds([{ name: 'radio' }], () => new Promise((d) => { give = d; }), { Context: Fake, page: { hidden: false }, store: null });
  hidden.wake();
  hidden.hear('play radio 1 1\n', 1, () => cam);
  await Promise.resolve();
  hidden.sleep(true);
  assert.equal(hidden.report().droppedLate, 1);
  assert.equal(hidden.report().recentDrops[0].reason, 'hidden');
  hidden.sleep(false);
  give({ buffer: { length: 100, duration: 1 } });
  await new Promise((d) => setTimeout(d));
  assert.equal(hidden.ctx.made.length, 0);
  assert.equal(hidden.report().started, 0);

  // Overwritten late cue: second request while first is still loading counts the first as dropped.
  let giveTwo;
  const over = new Sounds([{ name: 'radio' }], () => new Promise((d) => { giveTwo = d; }), { Context: Fake, page: { hidden: false }, store: null });
  over.wake();
  over.hear('play radio 1 1\n', 1, () => cam);
  await Promise.resolve();
  over.ctx.currentTime += 0.05;
  over.hear('play radio 1 1\n', 4, () => cam);
  assert.equal(over.report().droppedLate, 1);
  assert.equal(over.report().recentDrops[0].reason, 'replaced');
  giveTwo({ buffer: { length: 100, duration: 1 } });
  await new Promise((d) => setTimeout(d));
  assert.deepEqual([over.ctx.made.length, over.report().requested, over.report().started, over.report().droppedLate], [1, 2, 1, 1]);

  // Missing / failed file: waiting cue is counted as unavailable, and subsequent calls do not stay in `late`.
  let giveNone;
  const miss = new Sounds([{ name: 'radio' }], () => new Promise((d) => { giveNone = d; }), { Context: Fake, page: { hidden: false }, store: null });
  miss.wake();
  miss.hear('play radio 1 1\n', 1, () => cam);
  await Promise.resolve();
  giveNone(null);
  await new Promise((d) => setTimeout(d));
  assert.deepEqual([miss.late.size, miss.report().unavailable], [0, 1]);
  assert.equal(miss.report().recentDrops[0].reason, 'unavailable');
  miss.hear('play radio 1 1\n', 2, () => cam);
  assert.deepEqual([miss.late.size, miss.report().unavailable], [0, 2]);

  // Async resume on first click: context is still suspended at the step; counted as unavailable and never fires late.
  let finishResume;
  class SlowResume extends Fake { resume() { return new Promise((d) => { finishResume = () => { this.state = 'running'; d(); }; }); } }
  let now = 0;
  const first = async () => {
    now = 0;
    const x = new Sounds([{ name: 'radio', preload: true }], async () => ({ buffer: { length: 100, duration: 1 } }), { Context: SlowResume, page: { hidden: false }, store: null, clock: () => now });
    await Promise.all(x.preload());
    x.wake();
    assert.equal(x.ctx.state, 'suspended');
    x.hear('play radio 1 1\n', 1, () => cam);
    assert.deepEqual([x.ctx.made.length, x.report().requested, x.report().started], [0, 1, 0]);
    return x;
  };
  const soon = await first();
  now = 0.1;
  finishResume();
  await new Promise((d) => setTimeout(d));
  assert.deepEqual([soon.ctx.made.length, soon.report().started, soon.report().unavailable], [1, 1, 0], 'the click that begins the game also lets its first word through');
  soon.hear('', 2, () => cam);
  assert.equal(soon.ctx.made.length, 1, 'once');
  const slow = await first();
  now = 0.3;
  finishResume();
  await new Promise((d) => setTimeout(d));
  assert.deepEqual([slow.ctx.made.length, slow.report().recentDrops[0].reason], [0, 'late'], 'no stale speech after leaving the moment');
  const never = await first();
  now = 0.3;
  never.hear('', 20, () => cam);
  assert.deepEqual([never.report().unavailable, never.report().recentDrops[0].reason], [1, 'locked']);
  // One at a place is heard from there, and in its room, as if the sound had been on already.
  now = 0;
  const placedOne = new Sounds([{ name: 'radio', preload: true }], async () => ({ buffer: { length: 100, duration: 1 } }), { Context: SlowResume, page: { hidden: false }, store: null, clock: () => now }), rooms = [];
  await Promise.all(placedOne.preload());
  placedOne.wake();
  placedOne.enter = (room) => { rooms.push([room?.name, placedOne.ctx.made.length]); };
  placedOne.hear('room hall 0.5 400\nplay radio 1 1 10 0 0 25\n', 1, () => cam);
  finishResume();
  await new Promise((d) => setTimeout(d));
  const [there] = placedOne.voices, expected = placed(cam, [10, 0, 0], 25);
  assert.ok(Math.abs(there.level - expected.loud) < 1e-9 && there.level < 0.5 && there.side.pan.value > 0.3, JSON.stringify([there.level, expected]));
  assert.deepEqual(rooms, [['hall', 0]], 'the room first');
  // Coming on late and being decoded late are one wait, not two.
  now = 0;
  let decoded;
  const both = new Sounds([{ name: 'radio' }], () => new Promise((d) => { decoded = () => d({ buffer: { length: 100, duration: 1 } }); }), { Context: SlowResume, page: { hidden: false }, store: null, clock: () => now });
  both.wake();
  both.hear('play radio 1 1\n', 1, () => cam);
  now = 0.2;
  finishResume();
  await new Promise((d) => setTimeout(d));
  both.ctx.currentTime += 0.1;
  decoded();
  await new Promise((d) => setTimeout(d));
  assert.deepEqual([both.ctx.made.length, both.report().droppedLate], [0, 1]);
});

test('readSounds checks optional preload flag', () => {
  assert.equal(readSounds(module_([{ name: 'radio', loops: false, preload: true }]))[0].preload, true);
  assert.equal(readSounds(module_([{ name: 'hit', loops: false, preload: false }]))[0].preload, false);
  assert.equal(readSounds(module_([{ name: 'hit', loops: false }]))[0].preload, undefined);
  for (const preload of ['yes', 1, null]) assert.throws(() => readSounds(module_([{ name: 'radio', loops: false, preload }])), /preload/);
});

test('a one-time throw in a late strike does not silence later calls, and a locked loop counts once when it starts', async () => {
  // Bug 1: one transient throw on the late strike must not poison `failed` for later strikes.
  let breaks = 1;
  class Flaky extends Fake {
    createBufferSource() { if (breaks-- > 0) throw Error('once'); return super.createBufferSource(); }
  }
  const flaky = new Sounds([{ name: 'radio' }], async () => ({ buffer: { length: 100, duration: 1 } }), { Context: Flaky, page: { hidden: false }, store: null });
  flaky.wake();
  flaky.hear('play radio 1 1\n', 1, () => cam);
  await new Promise((d) => setTimeout(d));
  for (let i = 2; i < 5; i++) flaky.hear('play radio 1 1\n', i, () => cam);
  assert.equal(flaky.ctx.made.length, 3);
  assert.deepEqual(flaky.report().byName.radio, { requested: 4, started: 3, droppedLate: 0, unavailable: 1 });

  // Bug 2: a loop held before the first key is waiting, not unavailable, and sums cleanly when it starts.
  const loop = new Sounds([{ name: 'music', loops: true }], async () => ({ buffer: { length: 100, duration: 1 } }), { Context: Fake, page: { hidden: false }, store: null });
  for (let i = 1; i < 3; i++) { loop.hear('hold music 1 1\n', i, () => cam); await new Promise((d) => setTimeout(d)); }
  assert.deepEqual(loop.report().byName.music, { requested: 1, started: 0, droppedLate: 0, unavailable: 0 });
  loop.wake();
  loop.hear('hold music 1 1\n', 3, () => cam);
  assert.equal(loop.ctx.made.length, 1);
  assert.deepEqual(loop.report().byName.music, { requested: 1, started: 1, droppedLate: 0, unavailable: 0 });

  // A loop released while still locked (never heard) counts as unavailable once it is no longer waiting.
  const gone = new Sounds([{ name: 'music', loops: true }], async () => ({ buffer: { length: 100, duration: 1 } }), { Context: Fake, page: { hidden: false }, store: null });
  gone.hear('hold music 1 1\n', 1, () => cam);
  assert.deepEqual(gone.report().byName.music, { requested: 1, started: 0, droppedLate: 0, unavailable: 0 });
  gone.hear('', 2, () => cam);
  assert.deepEqual(gone.report().byName.music, { requested: 1, started: 0, droppedLate: 0, unavailable: 1 });
});

test('a packed sound is unpacked when it is wanted, stays while it is, and is let go some seconds after it was heard', async () => {
  const line = { length: 144000, numberOfChannels: 1, duration: 3 }, asked = [], waits = [], nap = () => new Promise((d) => setTimeout(d));
  const list = [{ name: 'step', file: 'step.wav' }, { name: 'one', file: 'one.mp3', packed: true }, { name: 'two', file: 'two.mp3', packed: true }, { name: 'gone', file: 'gone.mp3', packed: true }, { name: 'theme', loops: true, file: 'theme.mp3', packed: true }];
  const s = new Sounds(list, (i) => { asked.push(list[i].name); return i === 3 ? null : i === 2 ? new Promise((d) => { waits.push(() => d({ buffer: { ...line } })); }) : { buffer: { ...line } }; }, { Context: Fake, page: { hidden: false }, store: null });
  let n = 0;
  const steps = (many, text = '') => { for (let k = 0; k < many; k++) s.hear(text, ++n, () => cam); }, here = (name) => s.buffers.has(name) || s.ready.has(name), made = () => s.ctx.made.length;
  s.wake();
  steps(1, 'play step 1 1\n'); await nap();
  assert.deepEqual([asked, s.report().unpacked.now], [['step'], 144000 * 4], 'the others stay packed, and the step is there as ever');
  // said a second ahead, it begins in its step
  steps(1, 'soon one\n'); await nap();
  steps(59);
  steps(1, 'play one 1 1\n');
  assert.deepEqual([made(), s.report().byName.one.started, s.report().byName.one.waitedMs], [2, 1, undefined]);
  // as long as it sounds it stays, then ten seconds more
  steps(1000); assert.ok(here('one'));
  for (const node of s.ctx.made) node.onended();
  steps(599); assert.ok(here('one'));
  steps(1); assert.ok(!here('one') && here('step')); assert.ok(!s.youngest.has('one'), 'nor does anything else hold on to it');
  assert.deepEqual(s.report().unpacked, { now: 144000 * 4, most: 2 * 144000 * 4 });
  // wanted again, it is unpacked again
  steps(1, 'soon one\n'); await nap(); steps(1, 'play one 1 1\n');
  assert.deepEqual([made(), asked.filter((x) => x === 'one').length], [3, 2]);
  // nobody said it: words come as late as unpacking takes, up to a second, and it is told how late. Nothing is unpacked twice meanwhile
  steps(1, 'play two 1 1\n'); steps(20); await nap(); assert.equal(waits.length, 1);
  s.ctx.currentTime += 0.6; waits[0](); await nap();
  assert.deepEqual([made(), s.report().byName.two.waitedMs], [4, 600]);
  for (const node of s.ctx.made) node.onended?.();
  steps(601); steps(1, 'play two 1 1\n'); await nap(); s.ctx.currentTime += 1; waits[1](); await nap();
  assert.deepEqual([made(), s.report().byName.two.droppedLate], [4, 1], 'later than that it isn\'t played any more');
  // one that isn't there is silent, and asked for once
  steps(3, 'play gone 1 1\n'); await nap(); steps(3, 'soon gone\nplay gone 1 1\n'); await nap();
  assert.deepEqual([asked.filter((x) => x === 'gone').length, s.report().byName.gone.started], [1, 0]);
  // a loop is unpacked for as long as it is held
  steps(1, 'hold theme 1 1\n'); await nap(); steps(2000, 'hold theme 1 1\n'); assert.ok(here('theme')); assert.equal(made(), 5);
  steps(601); assert.ok(!here('theme'));
});
test('in a game for several all that began since the last picture is heard once, and what was announced in any of its steps', () => {
  const r = new Retold();
  r.step(5, 'soon one\nplay hit 1 1\nhold engine 1 1\nmix music 0.5\n', true); r.step(6, 'hold engine 1 2\n', true);
  assert.equal(r.take('hold engine 1 2\n'), 'soon one\nplay hit 1 1\nhold engine 1 2');
  r.step(8, 'play hit 1 1\n', false); assert.equal(r.take(''), '', 'played again, a moment later');
  r.step(30, 'play hit 1 1\n', false); assert.equal(r.take('play hit 1 1\n'), 'play hit 1 1');
});
test('a packed sound that is preloaded waits for its first time, and one said before any sound is unpacked', async () => {
  const buffer = { length: 9, duration: 1 }, asked = [], list = [{ name: 'radio', preload: true, packed: true }, { name: 'next', packed: true }, { name: 'hit' }];
  const s = new Sounds(list, async (i) => { asked.push(list[i].name); return { buffer }; }, { Context: Fake, page: { hidden: false }, store: null });
  await Promise.all(s.preload());
  s.wake();
  for (let k = 0; k < 2000; k++) s.hear(k ? '' : 'soon next\n', k, () => cam);
  await new Promise((d) => setTimeout(d));
  assert.deepEqual([asked, s.used], [['radio', 'next'], false]);
  s.hear('play radio 1 1\n', 2001, () => cam);
  assert.equal(s.ctx.made.length, 1);
  // asked for before the first click, when nothing may be heard yet: it is let go all the same. Steps count, also when several come at once
  const o = new Sounds(list, async () => ({ buffer }), { Context: Fake, page: { hidden: false }, store: null }), nap = () => new Promise((d) => setTimeout(d));
  o.hear('play next 1 1\n', 1, () => cam); await nap();
  assert.ok(o.ready.has('next'));
  for (let k = 3; k < 600; k += 2) o.hear('', k, () => cam);
  assert.ok(o.ready.has('next'));
  o.hear('', 602, () => cam);
  assert.ok(!o.ready.has('next'));
  // many cuts of one file are one buffer, and count once
  const c = new Sounds([{ name: 'a' }, { name: 'b' }], async () => ({ buffer }), { Context: Fake, page: { hidden: false }, store: null });
  c.begins(new Set()); await nap();
  assert.equal(c.report().unpacked.now, 36);
});
