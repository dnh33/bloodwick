// What orc check says of code that is hard to follow.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { partsOf, tangles, wordsOf } from '../lib/simple.mjs';

const looks = (...texts) => tangles(texts.map((text, i) => ({ file: `game/${i ? 'b' : 'a'}.blood`, text }))).map((h) => `${h.where} ${h.what}`), branches = (text) => partsOf(wordsOf(text)).fns.map((f) => [f.name, f.branches, f.deep]);

test('it counts ifs, arms, loops and what joins questions, and no closures, remarks or texts', () => {
  assert.deepEqual(branches(`fn Hero.step(mut h: Hero) {
    // if a && b
    let many = h.list.map { x => x + 1 } ; h.says = "if \${if a { "{" } else { "b" }} => "
    match h.at { .Here => 1, .There if a => 2, _ => 3 }
    for k in 0..3 { if a && b || c { while d {} } }
    let c = '{' ; let raw = r#"" if {"#
}
impl kit.Game for Hero { fn start(seed: u64) -> Self { Hero {} } }`), [['step', 10, 3], ['start', 0, 0]]);
});

test('each kind is said once, with its worst three', () => {
  const ifs = (n) => 'if a { b() } '.repeat(n), branchy = looks(`pub fn one() { ${ifs(21)} two() three() four() }\nfn two() { ${ifs(30)} }\n`, `fn three() { ${ifs(22)} }\nfn four() { ${ifs(23)} }\nfn b() { one() }`).filter((l) => /branches/.test(l));
  assert.deepEqual(branchy, ['game/a.blood:2 more than 20 branches in one function: two (30), game/b.blood:2 four (23), game/b.blood:1 three (22), and 1 more']);
});

test('a rest in a match counts only for an enum of the game', () => {
  const text = 'enum Mood { Calm, Wild }\nfn a(m: Mood) { match m { .Calm => b(), _ => {} } }\nfn b() { match x { .Some(k) => a(k), _ => {} } ; match n { 1 => 2, _ => 3 } }';
  assert.deepEqual(looks(text), ['game/a.blood:2 a match on an enum of the game takes the rest with _: a']);
  assert.deepEqual(looks('enum Mood { Calm, Wild }\nfn a(n: u32) { match n { 0 => .Calm, _ => .Wild } ; a(1) }'), [], 'an enum that comes out is another thing than one that goes in');
  for (const arm of ['Mood.Calm => 1, _', '\nMood.Calm => 1\n_', 'game.Mood.Wild | game.Mood.Calm => 1, _']) assert.equal(looks(`enum Mood { Calm, Wild }\nfn a(m: Mood) { match m { ${arm} => 2 } ; a(m) }`).length, 1, arm);
  for (const arm of ['0 =>\n.Calm, _ => .Wild', '0 => Mood.Calm, _ => Mood.Wild']) assert.deepEqual(looks(`enum Mood { Calm, Wild }\nfn a(n: u32) { match n { ${arm} } ; a(1) }`), [], arm);
});

test('bools, depth, what nothing calls, and what stands there twice', () => {
  const block = Array.from({ length: 20 }, (_, i) => `k${i} = ${i}`).join('\n');
  assert.deepEqual(looks(`struct Door { pub open: bool, pub shut: bool = true, stuck: bool, at: f32 }\n@export("x")\npub fn out(wet: bool, cold: bool) { deep() }\nfn deep() { if a { if a { if a { if a { if a {} } } } } }\nfn lone() {}`, `fn p() {\n${block}\n}\nfn q() {\n${block}\np() q()\n}`), [
    'game/a.blood:4 blocks in blocks, more than 4 deep: deep (5)',
    'game/a.blood:1 3 or more bools in one struct: Door (3)',
    'game/a.blood:3 a function with several bools, which nobody can read where it is called: out (2)',
    'game/a.blood:5 nothing in the game calls it: lone',
    'game/b.blood:23 the same 50 words or more in two places: 63 words as in game/b.blood:1',
  ]);
  assert.deepEqual(looks('test "x" { assert lone() }\nfn lone() -> bool { true }'), []);
});

test('a file that somebody is still typing, and a table of numbers', () => {
  for (const text of ['fn half<T', 'fn a<', 'fn a.', 'fn', '}', 'match', '"${', 'struct', "fn a() { 'x"]) assert.doesNotThrow(() => looks(text), text);
  assert.deepEqual(looks(`const ZEROS: [f32] = [${'0.0, '.repeat(120)}]`), []);
  const bools = partsOf(wordsOf('fn a<T: fn(u32) -> Vec<u32>>(x: bool, y: bool) { match x { true if y => { if x {} } _ => 0 } }')).fns[0];
  assert.deepEqual([bools.bools, bools.deep], [2, 2]);
});
