// orc judge and what orc publish makes of it: the verdict holds for one file, the first answer that says "good" isn't enough while something is open,
// and a new game goes online only with models that somebody else has seen. A made-up Claude answers here. The sheet itself needs the tools.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { withReason } from '../lib/finish.mjs';
import { fromBank, question } from '../lib/judge.mjs';
import { sum } from '../lib/project.mjs';
import { placeOf, readAnswer, roundsOf, unjudged } from '../lib/verdict.mjs';
import { block, glb } from './glb.mjs';
import { game } from './kit.mjs';
import { link } from './windows.mjs';

const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-judge-')), one = game();
after(() => { fs.rmSync(at, { recursive: true }); one.end(); });
const plain = (n) => withReason(glb([block([-n, 0, -n], [n, n, n])]), 'A bare block for the tests of the judge, which nobody ever plays with');
const three = (seen, more = '') => [`the handle is a bare pipe without any wear${more}`, `the feet end in the air above the floor${more}`, `the lid has the same rust picture twice${more}`].map((what, i) => ({ what, seen: seen[i] }));
const answer = (code, seen, mended = [], more = '') => JSON.stringify({ sheet: code, weakest: three(seen, more), mended });

test('an answer counts only for its own sheet, with three things that say something, and a word on each thing from before', () => {
  const read = (text, before = []) => readAnswer(text, { code: 'abcd1234', before });
  assert.match(read('It looks great!').wrong, /no JSON/);
  assert.match(read(answer('ffff0000', [false, false, false])).wrong, /another sheet/);
  assert.match(read(JSON.stringify({ sheet: 'abcd1234', weakest: [] })).wrong, /three times/);
  assert.match(read(JSON.stringify({ sheet: 'abcd1234', weakest: [1, 2, 3].map((n) => ({ what: `fine ${n}`, seen: false })) })).wrong, /in a sentence/);
  assert.match(read(answer('abcd1234', [false, false, false]), ['the roof is flat']).wrong, /1 times/);
  assert.match(readAnswer(answer('abcd1234', [false, false, false]).replace('{', '{"photo":false,'), { code: 'abcd1234', before: [], photo: true }).wrong, /something else/);
  const first = read(`Here it is:\n${answer('abcd1234', [true, false, true])}`).round;
  assert.equal(first.passed, false);
  assert.deepEqual(first.open, [three([])[0].what, three([])[2].what]);
  const second = read(answer('abcd1234', [false, false, false], [true, false], ', still'), first.open).round;
  assert.deepEqual([second.passed, second.open], [false, [first.open[1]]], 'what isn\'t mended stays open, whatever else is said');
  assert.equal(read(answer('abcd1234', [false, false, false], [true]), second.open).round.passed, true);
});

test('the question tells the judge what was open and why the thing is plain, and nothing of what was meant', () => {
  const text = question({ what: '"urn", a clay urn', reason: 'New enamel', code: 'abcd1234', photo: true, best: false, open: ['the rim is a perfect circle'] });
  for (const has of [/photo of a real one/, /no other model/, /New enamel/, /1\. the rim is a perfect circle/, /"sheet": "abcd1234"/, /"mended": \[true\]/, /"photo": true/]) assert.match(text, has);
});

test('the best model of a bank is found by the words in its name', () => {
  const bank = path.join(at, 'bank');
  for (const f of ['props/iron-lantern.glb', 'props/lantern_of_brass_large.glb', 'props/chair.glb']) { fs.mkdirSync(path.dirname(path.join(bank, f)), { recursive: true }); fs.writeFileSync(path.join(bank, f), ''); }
  assert.equal(fromBank(bank, 'old_iron_lantern'), path.join(bank, 'props/iron-lantern.glb'));
  assert.equal(fromBank(bank, 'spoon'), null);
  assert.equal(fromBank(undefined, 'chair'), null);
});

test('a verdict holds for the very file: worst first, the starter\'s own left out, and a changed model needs a new one', () => {
  const home = path.join(at, 'list'), put = (f, b) => { fs.mkdirSync(path.dirname(path.join(home, f)), { recursive: true }); fs.writeFileSync(path.join(home, f), b); return sum(b); };
  const born = { 'theirs.glb': put('assets/theirs.glb', plain(1)) }, good = put('assets/in/good.glb', plain(2)), rounds = (model, passed, open = []) => JSON.stringify({ rounds: [{ model, by: 'a second Claude', weakest: three([false, false, false]), open, passed }] });
  put('assets/lazy.glb', glb([block([-1, 0, -1], [1, 1, 1])])); put('assets/broken.glb', 'nothing'); put('assets/open.glb', plain(3)); put('assets/never.glb', plain(4));
  put(placeOf('in/good.glb'), rounds(good, true)); put(placeOf('open.glb'), rounds(sum(plain(3)), false, ['the lid floats above it']));
  const { left, starters } = unjudged(home, born);
  assert.deepEqual(left.map((l) => l.file), ['broken.glb', 'lazy.glb', 'never.glb', 'open.glb']);
  assert.deepEqual(starters, ['theirs.glb']);
  assert.match(left[1].why, /orc model fails it: surface.*nobody has judged it/);
  assert.match(left[3].why, /still open: the lid floats/);
  put('assets/in/good.glb', plain(5)); put('assets/theirs.glb', plain(6));
  assert.match(unjudged(home, born).left.find((l) => l.file === 'in/good.glb').why, /changed since it was judged/);
  assert.ok(unjudged(home, born).left.some((l) => l.file === 'theirs.glb'), 'a starter\'s model that was changed is this game\'s own');
});

test('the command: lazy ones get no sheet, nothing to set it beside is told, and an answer is kept beside the script', async () => {
  const g = { ...one, write: (f, b) => { fs.mkdirSync(path.dirname(one.file(f)), { recursive: true }); fs.writeFileSync(one.file(f), b); } }, sheetOf = (name) => { const is = sum(g.read(`assets/${name}.glb`)); g.write(`.orc/see/judge-${name}.json`, JSON.stringify({ model: is, code: 'abcd1234', sheet: 'x' })); };
  g.write('assets/lazy.glb', glb([block([-1, 0, -1], [1, 1, 1])]));
  const lazy = await g.orc('judge', 'lazy', '--json');
  assert.equal(lazy.code, 1); assert.ok(lazy.json.problems.some((p) => p.where === 'surface'));
  g.write('assets/urn.glb', plain(1));
  const alone = await g.orc('judge', 'urn', '--json');
  assert.equal(alone.code, 2); assert.match(alone.json.problems[0].what, /nothing to set it beside/);
  g.write('models/urn.photo.jpg', '<!doctype html> too many requests');
  assert.match((await g.orc('judge', 'urn', '--json')).json.problems[0].what, /is no picture/);
  g.write('a.json', answer('abcd1234', [true, false, false]));
  assert.match((await g.orc('judge', 'urn', '--answer', 'a.json', '--json')).json.problems[0].what, /no sheet of assets\/urn\.glb as it is now/);
  sheetOf('urn');
  const first = await g.orc('judge', 'urn', '--answer', 'a.json', '--json');
  assert.equal(first.code, 1); assert.match(first.json.problems[0].what, /bare pipe/);
  g.write('a.json', answer('abcd1234', [false, false, false], [true]));
  const again = await g.orc('judge', 'urn', '--answer', 'a.json', '--json');
  assert.equal(again.code, 1, 'nobody asks about the same file until somebody says yes'); assert.equal(roundsOf(g.at, 'urn.glb').length, 1);
  g.write('assets/urn.glb', plain(2)); sheetOf('urn');
  assert.equal((await g.orc('judge', 'urn', '--answer', 'a.json', '--json')).code, 0);
  assert.equal(roundsOf(g.at, 'urn.glb').length, 2);
  // what may be asked of the names of files
  assert.match((await g.orc('judge', 'lazy.glb', '--answer', '.', '--json')).json.problems[0].what, /no file \./);
  g.write('assets/Rock.GLB', plain(3));
  assert.match((await g.orc('judge', 'Rock', '--best', 'assets/Rock.GLB', '--json')).json.problems[0].what, /is this very model/);
  g.write('assets/sub/r.glb', plain(4)); fs.mkdirSync(path.join(at, 'outside')); link(path.join(at, 'outside'), g.file('models/sub'));
  assert.match((await g.orc('judge', 'sub/r', '--answer', 'a.json', '--json')).json.problems[0].what, /models\/sub is a link/);
  fs.rmSync(g.file('models/sub')); fs.rmSync(g.file('assets/sub'), { recursive: true }); fs.rmSync(g.file('assets/Rock.GLB'));
  assert.deepEqual(unjudged(g.at).left.map((l) => l.file), ['lazy.glb']);
});
