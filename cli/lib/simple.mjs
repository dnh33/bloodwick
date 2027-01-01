// What makes code hard to follow, as far as a program can count it. Nothing here is a mistake: orc check says LOOK, and only about game/.
import fs from 'node:fs';
import path from 'node:path';
import { filesIn } from './project.mjs';

const BRANCHES = 20, NESTED = 4, BOOLS = 3, ASKED = 2, SAME = 50, MIXED = 12;
const WORD = /\s+|\/\/.*|(?<raw>\br(#*)"[^]*?"\2)|'(?:\\[^']+|[^'\\])'|"|\w+|=>|&&|\|\||[^]/y, SPLITS = new Set(['if', 'for', 'while', 'loop', '&&', '||', 'catch', 'guard']), OPENS = new Set(['if', 'else', 'for', 'while', 'loop', 'match']);

/** The words of a text in Blood, without remarks: [{ word, line }]. A text in quotes is one word, `""`, and the code that stands in its ${} follows it. */
export function wordsOf(source) {
  const out = []; let line = 1, at = 0;
  const count = (from, to) => { for (let i = from; i < to; i++) if (source[i] === '\n') line++; };
  const code = (ends) => {
    for (let deep = 0; at < source.length;) {
      WORD.lastIndex = at;
      const m = WORD.exec(source), word = m[0];
      if (ends && word === '}' && !deep--) { at++; return; }
      if (word === '{') deep++;
      if (word === '"') { quoted(); continue; }
      if (m.groups.raw || word.length > 1 && word[0] === "'") out.push({ word: '""', line, text: word });
      else if (!/^(\s|\/\/)/.test(word)) out.push({ word, line });
      count(at, at += word.length);
    }
  };
  const quoted = () => {
    const from = at, text = { word: '""', line };
    out.push(text);
    for (at++; at < source.length && source[at] !== '"';) {
      if (source.startsWith('${', at)) { at += 2; code(true); } else { const long = source[at] === '\\' ? 2 : 1; count(at, at += long); }
    }
    text.text = source.slice(from, ++at);
  };
  code(false);
  return out;
}

/** Where the > stands that closes this <, or the last word of an unfinished file. */
function closed(words, at) {
  for (let open = 0, k = at; k < words.length; k++) {
    if (words[k].word === '<') open++;
    if (words[k].word === '>' && words[k - 1].word !== '-' && !--open) return k;
  }
  return words.length - 1;
}

/** Whether the dot of `.Calm` or `Mood.Calm` stands at the beginning of an arm, and not in what an arm gives. */
function inPattern(words, dot) {
  let first = dot;
  while (words[first].word === '.' && /^\w+$/.test(words[first - 1].word) && words[first - 1].line === words[dot].line) first -= words[first - 2].word === '.' ? 2 : 1;
  const before = words[first - 1];
  return /^[{},|]$/.test(before.word) || (before.line < words[dot].line && before.word !== '=>');
}

/** What stands in one file: functions, structs, enums and the matches that take a rest. */
export function partsOf(words) {
  const fns = [], structs = [], enums = [], rests = [], stack = [];
  let next = null, round = 0;      // what the next { opens, and how many ( and [ are open
  const fn = () => stack.findLast((b) => b.kind === 'fn')?.of;
  words.forEach(({ word, line }, i) => {
    const top = stack.at(-1), after = words[i + 1]?.word, before = words[i - 1]?.word;
    if ('(['.includes(word)) round++;
    else if (')]'.includes(word)) round--;
    else if (word === '{') {
      const b = next && next.round === round ? next : { kind: 'plain' };
      if (b === next) next = null;
      stack.push({ kind: b.kind, of: b.of, was: round, deep: (b.kind === 'fn' ? 0 : top?.deep ?? 0) + (b.kind === 'block' || b.kind === 'match' ? 1 : 0), arms: [] });
      if (fn()) fn().deep = Math.max(fn().deep, stack.at(-1).deep);
      round = 0;
    } else if (word === '}') {
      const b = stack.pop();
      round = b?.was ?? 0;
      if (b?.kind === 'match' && b.rest) rests.push({ name: fn()?.name, line: b.rest, names: b.arms });
      if (b?.kind === 'fn') b.of.end = i;
    } else if (word === 'fn' && /^[A-Za-z_]/.test(after ?? '') && round === 0) {
      let k = i + 1, name = after;
      for (;;) {
        if (words[k + 1]?.word === '<') k = closed(words, k + 1);
        else if (words[k + 1]?.word === '.' && words[k + 2]) { k += 2; name = words[k].word; } else break;
      }
      const f = { name, line, from: i, end: i, top: !stack.length, out: words.slice(Math.max(0, i - 6), i).some((w) => w.word === '@'), branches: 0, deep: 0, bools: 0 };
      if (words[k + 1]?.word === '(') for (let q = k + 2, open = 1; q < words.length && open; q++) { if (words[q].word === '(') open++; if (words[q].word === ')') open--; if (open === 1 && words[q].word === ':' && words[q + 1]?.word === 'bool') f.bools++; }
      fns.push(f); next = { kind: 'fn', of: f, round };
    } else if ((word === 'struct' || word === 'enum') && !stack.length) {
      const s = { name: after, line, fields: 0, bools: 0, names: [] };
      (word === 'struct' ? structs : enums).push(s); next = { kind: word, of: s, round };
    } else if (OPENS.has(word) && before !== '.' && !(word === 'for' && !fn())) next = { kind: word === 'match' ? 'match' : 'block', round };
    if (top?.kind === 'struct' && round === 0 && word === ':' ) { top.of.fields++; if (after === 'bool') top.of.bools++; }
    if (top?.kind === 'enum' && round === 0 && /^[A-Z]/.test(word)) top.of.names.push(word);
    if (top?.kind === 'match' && round === 0 && word === '=>') { next = null; if (fn()) fn().branches++; if (before === '_' && /^(""|[},{]|\w+|\))$/.test(words[i - 2]?.word ?? '')) top.rest = line; }
    if (top?.kind === 'match' && round === 0 && before === '.' && /^[A-Z]/.test(word) && inPattern(words, i - 1)) top.arms.push(word);
    if (SPLITS.has(word) && before !== '.' && fn()) fn().branches++;
  });
  return { fns, structs, enums, rests };
}

/** Blocks of words that stand in two places, to the letter: [{ where, also, many }]. */
function twice(files) {
  const seen = new Map(), out = [];
  for (const { file, words } of files) {
    const said = words.map((w) => w.text ?? w.word);
    for (let i = 0; i + SAME <= said.length; i++) {
      const block = said.slice(i, i + SAME), key = block.join(' '), had = seen.get(key);
      if (new Set(block).size < MIXED) continue;      // a table of numbers
      if (!had) { seen.set(key, { file, line: words[i].line, said, i }); continue; }
      if (had.said === said && i - had.i < SAME) continue;
      let many = SAME;
      while (i + many < said.length && had.said[had.i + many] === said[i + many]) many++;
      out.push({ where: `${file}:${words[i].line}`, also: `${had.file}:${had.line}`, many });
      i += many - 1;
    }
  }
  return out;
}

/** texts: [{ file, text }]. One LOOK for each kind, with its worst three places. */
export function tangles(texts) {
  const files = texts.map(({ file, text }) => ({ file, words: wordsOf(text) })), own = files.filter((f) => !f.file.endsWith('_tests.blood')).map((f) => ({ ...f, ...partsOf(f.words) }));
  const said = new Map(); for (const { words } of files) for (const { word } of words) said.set(word, (said.get(word) ?? 0) + 1);
  const all = (kind) => own.flatMap((f) => f[kind].map((x) => ({ ...x, where: `${f.file}:${x.line}` }))), fns = all('fns'), variants = new Set(all('enums').flatMap((e) => e.names)), hints = [];
  const look = (found, by, one, what, fix) => {
    if (!found.length) return;
    const worst = [...found].sort((a, b) => by(b) - by(a)), names = worst.slice(0, 3).map((x, i) => (i ? `${x.where} ${one(x)}` : one(x)));
    hints.push({ where: worst[0].where, what: `${what}: ${names.join(', ')}${found.length > 3 ? `, and ${found.length - 3} more` : ''}`, fix });
  };
  look(fns.filter((f) => f.branches > BRANCHES), (f) => f.branches, (f) => `${f.name} (${f.branches})`, `more than ${BRANCHES} branches in one function`, 'Cut it where it changes its subject, or let one list or one enum say what the branches say.');
  look(fns.filter((f) => f.deep > NESTED), (f) => f.deep, (f) => `${f.name} (${f.deep})`, `blocks in blocks, more than ${NESTED} deep`, 'Leave early with return or continue, or give the inner block a function of its own.');
  look(all('rests').filter((r) => r.names.some((n) => variants.has(n))), () => 0, (r) => r.name ?? 'a constant', 'a match on an enum of the game takes the rest with _', 'Name every case. Then Blood shows each place to look at when the enum gets another one.');
  look(all('structs').filter((s) => s.bools >= BOOLS), (s) => s.bools, (s) => `${s.name} (${s.bools})`, `${BOOLS} or more bools in one struct`, 'If only some of their mixtures can be, make them one enum with a case for each.');
  look(fns.filter((f) => f.bools >= ASKED), (f) => f.bools, (f) => `${f.name} (${f.bools})`, 'a function with several bools, which nobody can read where it is called', 'Take an enum, or a struct with names.');
  look(fns.filter((f) => f.top && !f.out && said.get(f.name) === 1), (f) => f.end - f.from, (f) => f.name, 'nothing in the game calls it', 'Take it out.');
  look(twice(own), (d) => d.many, (d) => `${d.many} words as in ${d.also}`, `the same ${SAME} words or more in two places`, 'Make one function of both.');
  return hints;
}
export const tangled = (game) => tangles(filesIn(path.join(game, 'game')).filter((f) => f.endsWith('.blood')).map((f) => ({ file: `game/${f}`, text: fs.readFileSync(path.join(game, 'game', f), 'utf8') })));
