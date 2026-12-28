// Whose the files in assets/ are: which need a line in CREDITS.md, and that the starters bring theirs. The words of a line: sound-files.test.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { SOUNDS, nameless, uncredited } from '../lib/credits.mjs';
import { assemble } from '../lib/new.mjs';
import { game } from './kit.mjs';

const STARTERS = path.join(import.meta.dirname, '../../starters');

test('sounds, models and pictures need a line, and a folder is one thing to do', () => {
  const g = game(({ write }) => { for (let i = 0; i < 60; i++) write(`assets/steps/${i}.wav`, 'x'); for (const f of ['a.wav', 'b.glb', 'c.PNG', 'two/1.mp3', 'two/2.jpg', 'words.txt', 'level.json']) write(`assets/${f}`, 'x'); });
  try {
    const all = uncredited(g.at), of = (what) => all.filter((p) => what.test(p.what));
    assert.equal(all.length, 4, JSON.stringify(all));
    assert.ok(of(/the 60 files in assets\/steps\/ are/)[0].fix.includes('- assets/steps/: WHO'));
    assert.ok(of(/3 files right in assets\/ are/)[0].fix.includes('- assets/a.wav, assets/b.glb, assets/c.PNG: WHO'));
    assert.equal(of(/assets\/two\/[12]\.(mp3|jpg) is/).length, 2);
    assert.equal(uncredited(g.at, SOUNDS).length, 3, 'orc sound speaks of sounds only');
    // Each advice, followed word for word, is enough.
    fs.writeFileSync(g.file('CREDITS.md'), all.map((p) => /- assets.*?LICENCE/.exec(p.fix)[0].replace(/WHO.*/, 'Jo Doe, CC0')).join('\n'));
    assert.deepEqual(uncredited(g.at), []);
    // What comes later is asked for again, and nothing speaks for all of assets/.
    fs.writeFileSync(g.file('assets/new.glb'), 'x');
    assert.deepEqual(uncredited(g.at).map((p) => p.what), ['it doesn\'t say whose assets/new.glb is']);
    fs.writeFileSync(g.file('CREDITS.md'), '- assets/: all by Jo Doe, CC0\nAll models in `assets/` were made for it.\n');
    assert.equal(uncredited(g.at).length, 4);
  } finally { g.end(); }
});

test('a font needs a line like every file', () => {
  const g = game(({ write }) => write('assets/own.ttf', 'x'));
  try {
    assert.deepEqual(uncredited(g.at).map((p) => p.what), ['it doesn\'t say whose assets/own.ttf is']);
    fs.writeFileSync(g.file('CREDITS.md'), '- assets/own.ttf: Jo Doe, OFL\n');
    assert.deepEqual(uncredited(g.at), []);
  } finally { g.end(); }
});

test('one form of line is read, by the exact path', () => {
  const of = (text, ...files) => nameless(text, files);
  for (const yes of ['made by myself', 'Jo Doe, CC-BY 4.0', 'Jo Doe, https://x.example/Fox.glb, CC0', 'author unknown, CC0', 'unknown, CC0', 'bought from a shop, artist unknown', 'von mir selbst', '太郎, CC0', 'Jo Doe, MIT licence', 'Jo Doe, CC-BY 4.0 licence', 'unknown author, public domain', 'artist not known, CC0']) for (const l of [`- assets/a.glb: ${yes}`, `* \`assets/a.glb\`: ${yes}`, `# x\n\n- assets/b.glb, assets/a.glb: ${yes}\n`]) assert.deepEqual(of(l, 'a.glb'), [], l);
  for (const no of ['', 'unknown', 'Unknown.', 'TODO', 'TODO ask Jo', 'n/a', 'none', '?', 'placeholder', 'author unknown', 'licence unknown', 'a low-poly tree, source unknown', 'Jo Doe, licence unknown', "I don't know whose", 'WHO MADE IT, LICENCE', 'Jo Doe, LICENCE', 'Jo Doe, LICENCE.', 'Jo Doe, WHERE FROM, CC0', 'unknown author']) assert.deepEqual(of(`- assets/a.glb: ${no}`, 'a.glb'), ['a.glb'], no);
  // Everything else isn't read: then the message has the line to write.
  for (const no of ['made by Jo: assets/a.glb', '| assets/a.glb | Jo Doe | CC0 |', '### assets/a.glb\nby Jo Doe', '- a.glb: Jo Doe', '- assets/a.glb.bak: Jo Doe', '- old/assets/a.glb: Jo Doe', '- assets/A.glb: Jo Doe', 'All models in `assets/` were made for it.', '- assets/: Jo Doe, CC0']) assert.deepEqual(of(no, 'a.glb'), ['a.glb'], no);
  assert.deepEqual(nameless(null, ['a.glb']), ['a.glb']);
});

test('names with other letters are names, and a file does not speak for its neighbour', () => {
  for (const one of ['über.glb', '太郎.glb', '(old).glb', '+hero.glb', 'my fox, big.glb', '日本/tree.glb', 'unknown.glb']) assert.deepEqual(nameless(`- assets/chars/${one}: Jo Doe, CC0`, [`chars/${one}`, 'chars/other.glb']), ['chars/other.glb'], one);
  assert.deepEqual(nameless('- assets/u\u0308ber.glb: Jo Doe', ['\u00fcber.glb']), [], 'one letter, written in two ways');
  assert.deepEqual(nameless('- assets/steps/: Jo Doe, CC0', ['steps/1.wav', 'steps/wet/2.wav', 'steps2/1.wav', '1.wav']), ['steps2/1.wav', '1.wav']);
});

for (const s of fs.readdirSync(STARTERS).filter((d) => fs.existsSync(path.join(STARTERS, d, 'game/package.blood')))) test(`the starter ${s} names each of its files, and so does a game made from it`, () => {
  assert.deepEqual(uncredited(path.join(STARTERS, s)), [], `Write them into starters/${s}/CREDITS.md`);
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-credits-'));
  try {
    assemble(path.join(STARTERS, s), at, 'my-game');
    assert.deepEqual(uncredited(at), []);
    fs.writeFileSync(path.join(at, 'assets/mine.glb'), 'x');
    assert.equal(uncredited(at).length, 1, 'a file of one\'s own is asked for');
  } finally { fs.rmSync(at, { recursive: true, force: true }); }
});
