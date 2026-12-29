// What a shader does that cards answer differently. Chrome writes its own smoothstep and hides the first of these; Safari hands it to
// Metal, which leaves it open, and both may take it that no number is ever NaN. So a picture that is right here can have holes on an
// iPhone, and no test in Chromium shows it. This reads the text instead, and speaks only of what it can work out.

// A range is [least, most, loose]. `loose`: one end only says that nobody knows, as for abs(x) of any x. Nothing is blamed for that.
const ALL = [-Infinity, Infinity, false], UP = [0, Infinity, false], ANY = [0, Infinity, true];
const span = (...n) => (n.some(Number.isNaN) ? null : [Math.min(...n), Math.max(...n), false]);
const both = (a, b, work) => { const out = a && b ? work(a, b) : null; return out && [out[0], out[1], a[2] || b[2]]; };
// Nothing times infinity is nothing here: the ends are only ever approached.
const times = (x, y) => (x === 0 || y === 0 ? 0 : x * y);
const OPS = {
  '+': (a, b) => both(a, b, () => span(a[0] + b[0], a[1] + b[1])),
  '-': (a, b) => both(a, b, () => span(a[0] - b[1], a[1] - b[0])),
  '*': (a, b) => both(a, b, () => span(times(a[0], b[0]), times(a[0], b[1]), times(a[1], b[0]), times(a[1], b[1]))),
  '/': (a, b) => both(a, b, () => (b[0] > 0 || b[1] < 0 ? span(a[0] / b[0], a[0] / b[1], a[1] / b[0], a[1] / b[1]) : null)),
};
const abs = (a) => (!a ? ANY : a[0] >= 0 ? a : a[1] <= 0 ? [-a[1], -a[0], a[2]] : [0, Math.max(-a[0], a[1]), a[2]]);
// A side that isn't known may be anything, and the other one still holds it.
const max = (a, b) => (a || b ? [Math.max(a?.[0] ?? -Infinity, b?.[0] ?? -Infinity), a && b ? Math.max(a[1], b[1]) : Infinity, !a || !b || a[2] || b[2]] : null);
const min = (a, b) => (a || b ? [a && b ? Math.min(a[0], b[0]) : -Infinity, Math.min(a?.[1] ?? Infinity, b?.[1] ?? Infinity), !a || !b || a[2] || b[2]] : null);
const ends = (a) => [a[0], a[1]], part = () => [0, 1, false], wave = () => [-1, 1, false];
const CALLS = {
  saturate: part, fract: part, step: part, smoothstep: part, sin: wave, cos: wave, dot: () => ALL, length: () => UP, distance: () => UP, exp: () => ANY, exp2: () => ANY, sqrt: () => ANY, pow: () => ANY, abs, max, min,
  // between two numbers that are there it doesn't matter what x is
  clamp: (x, a, b) => { const out = min(max(x, a), b); return out && a && b ? [out[0], out[1], a[2] || b[2]] : out; },
  mix: (a, b, t) => both(a, b, () => (t && t[0] >= 0 && t[1] <= 1 ? span(...ends(a), ...ends(b)) : null)), select: (a, b) => both(a, b, () => span(...ends(a), ...ends(b))),
};

/** Whether these are the same text twice, with a comma between. */
const twice = (text) => { const t = text.replace(/\s/g, ''), half = (t.length - 1) / 2; return half > 0 && t[half] === ',' && t.slice(0, half) === t.slice(half + 1); };

/** Reads one expression from `at` on: { range, end }. `range` is null where the text doesn't tell. `named(name, at)` looks a name up. */
function reader(code, at, named) {
  const blank = () => { while (/\s/.test(code[at] ?? '')) at += 1; };
  const word = (re) => { blank(); re.lastIndex = at; const m = re.exec(code); if (m) at = re.lastIndex; return m?.[0]; };
  const args = (close) => { const out = []; for (blank(); at < code.length && code[at] !== close; blank()) { const from = at; out.push(sum()); blank(); if (code[at] === ',') at += 1; else if (code[at] !== close) { skip(close); out[out.length - 1] = null; } if (at === from) break; } at += 1; return out; };
  // Over what isn't understood, to the next comma or the end of these brackets.
  const skip = (close) => { for (let deep = 0; at < code.length; at += 1) { const c = code[at]; if (deep === 0 && (c === close || c === ',')) { if (c === ',') at += 1; return; } if ('([{'.includes(c)) deep += 1; if (')]}'.includes(c)) deep -= 1; } };
  const one = () => {
    blank();
    let out = null;
    const here = at, n = word(/(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?[fhiu]?/y);
    if (n) { const v = parseFloat(n); out = [v, v, false]; } else if (code[at] === '-') { at += 1; const v = one(); return v && [-v[1], -v[0], v[2]]; } else if (code[at] === '(') { at += 1; const all = args(')'); out = all.length === 1 ? all[0] : null; } else {
      const name = word(/[A-Za-z_]\w*(?:<[\w\s,]+>)?/y);
      if (!name) return null;
      blank();
      if (code[at] === '(') {
        at += 1;
        const from = at, all = args(')');
        if (/^(vec[234]|f32$)/.test(name)) out = all.length && all.every(Boolean) ? [Math.min(...all.map((x) => x[0])), Math.max(...all.map((x) => x[1])), all.some((x) => x[2])] : null;
        // a sum of squares is never below 0, as x * x isn't
        else if (name === 'dot' && twice(code.slice(from, at - 1))) out = ANY;
        else out = Object.hasOwn(CALLS, name) ? CALLS[name](...all) : null;
      } else out = named(name, here);
    }
    // A part of something keeps within what the whole keeps within.
    for (blank(); code[at] === '.' || code[at] === '['; blank()) { if (code[at] === '.') { at += 1; if (!/^[xyzwrgba]+$/.test(word(/\w+/y) ?? '')) out = null; } else { at += 1; args(']'); out = null; } }
    return out;
  };
  const row = (ops, next) => () => {
    blank();
    let from = at, a = next(), was = code.slice(from, at).trim();
    for (blank(); ops.includes(code[at]) && code[at + 1] !== '='; blank()) {
      const op = code[at];
      at += 1;
      from = at;
      const b = next(), now = code.slice(from, at).trim();
      // x * x is never below 0, whatever x is
      a = op === '*' && was === now ? (a ? [0, Math.max(a[0] ** 2, a[1] ** 2), a[2]] : ANY) : OPS[op] ? OPS[op](a, b) : null;
      was = null;
    }
    return a;
  };
  const sum = row('+-', row('*/%', one));
  return { sum, args, at: () => at };
}

const short = (n) => String(Number(n.toFixed(6)));
/** What in a shader's text Metal may answer differently: [{ line, near, what, fix }]. */
export function shaky(text) {
  // As long as it was, so that places and lines stay.
  const code = text.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')), lines = text.split('\n'), out = [];
  const named = (deep) => (name, at) => {
    if (deep > 8) return null;
    // The nearest `let` before it in the same function, or a `const` of the whole text. A `var` may be anything by now.
    const from = Math.max(0, code.slice(0, at).search(/\bfn\b(?![\s\S]*\bfn\b)/)), said = new RegExp(`\\b(let|var|const)\\s+${name}\\s*(?::[^=;]+)?=`, 'g');
    let last = null;
    for (const [part, start, here] of [[code.slice(from, at), from, true], [code, 0, false]]) {
      for (const m of part.matchAll(said)) if (here || m[1] === 'const') last = { kind: m[1], end: start + m.index + m[0].length };
      if (last) break;
    }
    // A parameter of the function hides a constant of its name.
    if (!last || last.kind === 'var' || (last.end <= from && new RegExp(`[(,]\\s*${name}\\s*:`).test(code.slice(from, at)))) return null;
    return reader(code, last.end, named(deep + 1)).sum();
  };
  for (const m of code.matchAll(/(?<![\w.])(smoothstep|pow|sqrt|log|log2|acos|asin)\s*\(/g)) {
    if (/\bfn\s+$/.test(code.slice(0, m.index))) continue;
    const [name, all] = [m[1], reader(code, m.index + m[0].length, named(0)).args(')')], [a, b] = all, line = code.slice(0, m.index).split('\n').length;
    const tell = (what, fix) => out.push({ line, near: lines[line - 1].trim().slice(0, 160), what, fix });
    if (name === 'smoothstep') { if (a && b && !a[2] && !b[2] && a[0] >= b[1]) tell(`smoothstep from ${short(a[0])} ${a[0] === b[1] ? 'to' : 'down to'} ${short(b[1])}: Metal says nothing about edges in that order, so it may come out differently on an iPhone or a Mac`, a[0] === b[1] ? 'Give it two different edges, or use step.' : `Write it the right way round: 1.0 - smoothstep(${short(b[1])}, ${short(a[0])}, x).`); continue; }
    if (!a || a[2]) continue;
    if (/^a/.test(name)) { if (a[0] < -1 || a[1] > 1) tell(`${name} of a number that can be a hair beyond 1 or -1 by rounding: some cards make NaN of it, which leaves holes or spots`, `Keep it inside: ${name}(clamp(x, -1.0, 1.0)).`); } else if (a[0] < 0) tell(`${name} of a number that can be below 0, if only by rounding: some cards make NaN of it, which leaves holes or spots`, `Keep it above: ${name}(max(x, 0.0)${name === 'pow' ? ', ..' : ''}).`);
  }
  return [...out, ...late(code, lines)];
}
/** Loops that run after a `discard`. Safari puts a counter into every loop, and with a discard before it Apple's compiler has made NaN of
 *  what the shader gives (WebKit's MetalFunctionWriter.cpp, rdar://187997601): bright dots of any colour where nothing should be drawn. */
function late(code, lines) {
  const does = new Map(), out = [];
  for (const m of code.matchAll(/\bfn\s+(\w+)\s*\(/g)) {
    let at = code.indexOf('{', m.index), deep = 0, end = at;
    for (; end < code.length; end += 1) { if (code[end] === '{') deep += 1; else if (code[end] === '}' && (deep -= 1) === 0) break; }
    const all = [...code.slice(at, end).matchAll(/\bdiscard\b|\b(?:for|while)\s*\(|\bloop\s*\{|\b(\w+)\s*\(/g)].map((w) => ({ at: at + w.index, kind: w[0] === 'discard' ? 'discard' : w[1] ? 'call' : 'loop', name: w[1] }));
    does.set(m[1], { all, entry: /@fragment\b[^{};]*$/.test(code.slice(0, m.index)) });
  }
  // Walks in the order of the text. A discard in a loop comes before the loop's next round, and is found when that round is a loop of its own.
  const walk = (name, gone, tell, on = []) => {
    if (on.includes(name)) return gone;
    for (const w of does.get(name).all) {
      if (w.kind === 'discard') gone = true;
      else if (w.kind === 'loop') { if (gone) tell(w.at); } else if (does.has(w.name)) gone = walk(w.name, gone, gone ? () => tell(w.at) : tell, [...on, name]);
    }
    return gone;
  };
  for (const [name, f] of does) {
    if (!f.entry) continue;
    let first = null;
    walk(name, false, (at) => { first ??= at; });
    if (first === null) continue;
    const line = code.slice(0, first).split('\n').length;
    out.push({ line, near: lines[line - 1].trim().slice(0, 160), what: 'a loop after `discard`: Safari on an iPhone or a Mac can make NaN of it, which shows as bright dots of any colour where nothing should be drawn', fix: 'Discard last: work everything out in a function of its own, and let the @fragment function call it, then discard, then return.' });
  }
  return out;
}
