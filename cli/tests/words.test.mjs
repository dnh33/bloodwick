// The readers of written things: plays, numbers, words, and the film file. Needs no tools.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromBlood } from '../lib/project.mjs';
import { opusHead, webm } from '../lib/webm.mjs';
import { Game, readAbout, readNumbers } from '../web/game.js';
import { Player, longest, readPlay, steps, writePlay } from '../web/play.js';
import { readWords } from '../web/words.js';

/** A game in JavaScript: x goes right while `right` is held, and it has won at 5. */
class Fake {
  constructor() { this.x = 0; this.steps = 0; this.turned = 0; this.log = []; this.about = { actions: [{ name: 'right' }, { name: 'jump' }] }; }
  held(names) { return names.reduce((b, n) => { const k = this.about.actions.findIndex((a) => a.name === n); if (k < 0) throw Object.assign(new Error(n), {}); return b | (1 << k); }, 0); }
  step(i) { this.steps += 1; this.x += i.held & 1; this.turned += i.look[0]; this.log.push(i); }
  numbersText() { return `state ${this.x >= 5 ? 'won' : 'playing'}\nx ${this.x}\n`; }
  told() { return { ...Object.fromEntries(readNumbers(this.numbersText())), 'sound.step': this.x }; }      // it steps with each metre
}
const run = (text) => { const g = new Fake(), play = readPlay(text), p = new Player(g, play); assert.deepEqual(play.wrong, []); while (p.next()); return { g, p }; };

test('times: steps and seconds', () => {
  assert.deepEqual(['60', '1s', '1.5s', '0.5', '0', '-3', 'x', undefined, '99999999'].map(steps), [60, 60, 90, null, null, null, null, null, null]);
});

test('a play: hold, tap, look, until and expect', () => {
  const { g, p } = run('seed 7\nhold right 3 look 90 0   # turn\ntap right+jump\nexpect x = 4\nuntil state = won within 10 hold right\nexpect x >= 5\nexpect state != lost\n');
  assert.equal(g.x, 5);
  assert.ok(Math.abs(g.turned - Math.PI / 2) < 1e-9);
  assert.deepEqual(g.log.map((i) => i.held), [1, 1, 1, 3, 0, 1]);
  assert.deepEqual(p.judged.map((j) => j.ok), [true, true, true, true]);
});

test('a play: an until that never comes true fails and ends it', () => {
  const { g, p } = run('until state = won within 4\nexpect x = 99\n');
  assert.equal(g.steps, 4);
  assert.deepEqual(p.judged.map((j) => [j.ok, j.got]), [[false, 'playing']]);
});

test('a play: see checkpoints take zero steps and record exact reached steps', () => {
  const text = 'see start\nhold right 2\nsee mid\nuntil state = won within 20 hold right\nsee won\nsee at 0s zero\nsee at 3\nexpect state = won\n';
  const play = readPlay(text);
  assert.deepEqual(play.wrong, []);
  assert.equal(longest(play), 22, 'see directives add 0 steps to longest()');
  const { g, p } = run(text);
  assert.equal(g.steps, 5);
  assert.deepEqual(p.sees, [
    { line: 1, step: 0, label: 'start' },
    { line: 3, step: 2, label: 'mid' },
    { line: 5, step: 5, label: 'won' },
    { line: 6, step: 0, label: 'zero', at: true },
    { line: 7, step: 3, at: true },
  ]);
  const failed = run('until state = won within 2\nsee never\n');
  assert.deepEqual(failed.p.sees, [], 'see after a failed until is not reached');
  const bad = readPlay('see at\nsee at nope\nsee two words\nsee at 10 two words\nsee bad/label\n');
  assert.deepEqual(bad.wrong.map((w) => w.line), [1, 2, 3, 4, 5]);
});

test('a play: each look knows what belongs into its picture, and one that nobody can draw is known', () => {
  const played = (text, looks) => {
    const game = { steps: 0, a: 0, held: () => 0, value: (name, word) => ({ name, number: Number(word) }), put(_, number) { this.a = number; }, told() { return { a: this.a, late: this.steps >= 3 }; }, step() { this.steps += 1; } };
    const play = readPlay(text), player = new Player(game, { ...play, looks }), seen = { 0: game.a };
    assert.deepEqual(play.wrong, []);
    while (player.next()) seen[game.steps] = game.a;
    return { seen, looks: [...player.looks], unseen: player.unseen };
  };
  // what each step's picture shows of `a`, once it is known where the looks are, and what is told as not looked at
  const shows = (text) => { const { looks, unseen } = played(text); return [played(text, looks).seen, unseen.map((s) => [s.line, s.by])]; };
  assert.deepEqual(shows('wait 2\nset a 5\nsee one\nset a 4\nexpect a = 4\nsee two\nwait 1\n'), [{ 0: 0, 2: 4, 1: 0, 3: 4 }, [[3, 4]]]);
  assert.deepEqual(shows('wait 2\nsee end\nset a 6\nset a 7\n'), [{ 0: 0, 1: 0, 2: 0 }, []], 'what is set after the last look stays out of it');
  assert.deepEqual(shows('see one\nsee two\nwait 1\nsee three\nset a 1\nwait 1\nsee four\n'), [{ 0: 0, 1: 0, 2: 1 }, []], 'the same picture twice, and one before the next value');
  // an `until` that is true at once takes no step
  assert.deepEqual(shows('wait 2\nuntil a = 0 within 9\nset a 5\nsee tile\nwait 1\n'), [{ 0: 0, 1: 0, 2: 5, 3: 5 }, []]);
  assert.deepEqual(shows('until a = 0 within 9\nset a 5\nuntil a = 5 within 9\nsee start\nwait 1\n'), [{ 0: 5, 1: 5 }, []]);
  assert.deepEqual(shows('wait 2\nsee one\nuntil a = 0 within 9\nset a 5\nsee two\nwait 1\n'), [{ 0: 0, 1: 0, 2: 5, 3: 5 }, [[2, 4]]]);
  assert.deepEqual(shows('wait 2\nsee one\nset a 5\nuntil late = true within 9\nsee two\n'), [{ 0: 0, 1: 0, 2: 0, 3: 5 }, []], 'and one that waits takes some');
});

test('a play: each line that can\'t be read says its number and what to write', () => {
  const { wrong } = readPlay('hold right\nexpect score\njump 3\nuntil x > 3\nwait 5 look 3\nexpect state > won\nwait 1\nseed 3\nhold right 10 hold left\nwait 3 look 1 2 look 3 4\n');
  assert.deepEqual(wrong.map((w) => w.line), [1, 2, 3, 4, 5, 6, 8, 9, 10]);
  for (const w of wrong) assert.ok(w.fix.length > 10, w.what);
});

test('a play: numbers, words and true or false are not compared with each other', () => {
  for (const line of ['expect state != 3', 'expect x = won', 'expect x != true']) assert.throws(() => run(`${line}\n`), (e) => e.name === 'GameError' && e.line === 1 && /Compare it with/.test(e.fix), line);
});

test('a play can expect sounds', () => {
  const { p } = run('hold right 3\nexpect sound.step = 3\nexpect sound.step < 3');
  assert.deepEqual(p.judged.map((j) => j.ok), [true, false]);
});
test('a play that is written down does the same again', () => {
  const inputs = [...Array(5).fill({ held: 1, look: [0.02, 0], point: [0, 0], wheel: 0 }), { held: 3, look: [0, 0], point: [0.5, 0], wheel: 1 }, { held: 0, look: [0, 0], point: [0, 0], wheel: 0 }];
  const text = writePlay(new Fake(), inputs, { seed: 7n, level: 1, title: 'test', last: ['expect state = won'] }), again = run(text);
  assert.match(text, /hold right 5 look 5\.729578 0\nhold right\+jump 1 point 0\.5 0 wheel 1\nwait 1 point 0 0\n/);
  assert.equal(readPlay(text).seed, 7n);
  assert.deepEqual(again.g.log.map((i) => [i.held, i.point, i.wheel]), inputs.map((i) => [i.held, i.point, i.wheel]));
  assert.equal(longest(readPlay(text)), 7);
});

test('numbers: the rules of the contract', () => {
  assert.deepEqual(readNumbers('state won\nship.x -1.25\nok true\nwhere cave\n'), [['state', 'won'], ['ship.x', -1.25], ['ok', true], ['where', 'cave']]);
  for (const bad of ['x 1\nstate won\n', 'state winning\n', 'state won\nx nan\n', 'state won\nx 1e-5\n', 'state won\nx 1.5E+3\n', 'state won\nx 0.12345\n', 'state won\nx 1\nx 2\n', 'state won\ntwo words here\n', '']) assert.throws(() => readNumbers(bad), (e) => e.name === 'GameError' && e.fix.length > 10, bad);
});

/** What the page makes of an orc_about with `more` in it. */
const about = (more) => Game.prototype.readAbout.call({ i: { text: () => JSON.stringify({ name: 'A', mouse: 'point', actions: [], ...more }) } });

test('a font: a .ttf in assets/, and nothing else', () => {
  assert.deepEqual([about({}).font, about({ font: 'a/own.ttf' }).font], [undefined, 'a/own.ttf']);
  for (const font of ['../own.ttf', '/own.ttf', 'a\\own.ttf', 'own.woff2', 'own', '', 3, null]) assert.throws(() => about({ font }), (e) => e.name === 'GameError' && /has to be a \.ttf/.test(e.fix), String(font));
});

test('actions: 24 pass, 25+ name action #25 and the limit, duplicates and bad names say which', () => {
  const mk = (names) => ({ text: () => JSON.stringify({ name: 'A', mouse: 'none', actions: names.map((name) => ({ name, keys: [] })) }) });
  const twentyFour = Array.from({ length: 24 }, (_, i) => `a${i}`);
  assert.equal(readAbout(mk(twentyFour)).actions.length, 24);
  assert.throws(() => readAbout(mk([...twentyFour, 'aux18'])), (e) => e.name === 'GameError'
    && /25 actions/.test(e.message) && /24/.test(e.message) && /#25/.test(e.message) && /"aux18"/.test(e.message)
    && !/more/.test(e.message) && /24/.test(e.fix));
  assert.throws(() => readAbout(mk([...twentyFour, 'aux18', 'aux19', 'aux20'])), (e) => e.name === 'GameError'
    && /27 actions/.test(e.message) && /24/.test(e.message) && /"aux18"/.test(e.message) && /2 more/.test(e.message));
  assert.throws(() => readAbout(mk(['jump', 'fire', 'jump'])), (e) => e.name === 'GameError'
    && /two actions are called "jump"/.test(e.message) && e.fix.length > 10);
  assert.throws(() => readAbout(mk(['Jump'])), (e) => e.name === 'GameError'
    && /"Jump"/.test(e.message) && /small letter/.test(e.fix));
});

test('words: boxes and texts, and nothing else', () => {
  assert.deepEqual(readWords('box tr 3 4 20 5 1 ff0000aa\ntext c 0 -5 8 ffffffff a <b> c\n'), [
    { corner: 'tr', x: 3, y: 4, w: 20, h: 5, round: 1, colour: '#ff0000aa' }, { corner: 'c', x: 0, y: -5, size: 8, colour: '#ffffffff', says: 'a <b> c' }]);
  assert.throws(() => readWords('text c 0 0 8 white hello'), /can't be read/);
});

test('a film with sound: a second track, and its parts lie among the pictures in the order of time', () => {
  const pictures = [{ at: 0, key: true, data: Buffer.from('P0') }, { at: 33, key: false, data: Buffer.from('P1') }], about = { width: 64, height: 48, long: 66 };
  const b = webm(pictures, { ...about, audio: { packets: [{ at: 0, data: Buffer.from('S0') }, { at: 20, data: Buffer.from('S1') }, { at: 40, data: Buffer.from('S2') }] } });
  assert.ok(b.includes('A_OPUS') && b.includes('OpusHead'));
  const order = ['P0', 'S0', 'S1', 'P1', 'S2'].map((x) => b.indexOf(x));
  assert.deepEqual(order, order.toSorted((x, y) => x - y));
  assert.ok(!order.includes(-1));
  const own = opusHead(2, 48000, 777);
  assert.ok(webm(pictures, { ...about, audio: { packets: [], codecPrivate: own } }).includes(own), 'the head that the coder gives is kept');
  assert.ok(!webm(pictures, about).includes('A_OPUS'), 'a film without sound has one track');
});
test('a film: the parts of the file are as long as they say', () => {
  const b = webm([{ at: 0, key: true, data: Buffer.from('abc') }, { at: 33, key: false, data: Buffer.from('d') }, { at: 4000, key: true, data: Buffer.from('e') }], { width: 64, height: 48, long: 4033 });
  const read = (at, end) => { const out = []; while (at < end) { let n = 1; while (!(b[at] & (0x80 >> (n - 1)))) n += 1; const id = b.toString('hex', at, at + n), size = Number(b.readBigUInt64BE(at + n) & 0xffffffffffffffn); out.push([id, at + n + 8, size]); at += n + 8 + size; } assert.equal(at, end); return out; };
  const top = read(0, b.length);
  assert.deepEqual(top.map((t) => t[0]), ['1a45dfa3', '18538067']);
  assert.doesNotThrow(() => webm([{ at: 0, key: true, data: Buffer.from('a') }, { at: 90000, key: false, data: Buffer.from('b') }], { width: 64, height: 48, long: 90033 }), 'a long time without a key picture');
  assert.deepEqual(read(top[1][1], top[1][1] + top[1][2]).map((t) => t[0]), ['1549a966', '1654ae6b', '1f43b675', '1f43b675']);
});

test('fromBlood attaches a split-chain hint for resolve-depth errors', () => {
  const out = JSON.stringify({
    ok: false,
    diagnostics: [
      '[resolve] rejected syntax_error: nesting exceeds maximum resolve depth at game/game.blood:12:9\n  12 | kit.about("Big")',
    ],
  });
  const [p] = fromBlood(process.cwd(), { code: 1, out, err: '' });
  assert.equal(p.where, 'game/game.blood:12');
  assert.match(p.what, /nesting exceeds maximum resolve depth/);
  assert.match(p.fix, /let a = kit\.about/);
  assert.match(p.fix, /a = a\.model/);
  assert.match(p.fix, /\.Model\(n\)/);
  assert.doesNotMatch(p.fix, /Fix the form at the caret/);
});
