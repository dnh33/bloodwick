// What a second pair of eyes said of a model, kept beside its script as models/NAME.judged.json. It holds for the very file that was looked at: one
// byte of the model changed, and it needs a new one. orc judge writes these, orc publish reads them.
import fs from 'node:fs';
import path from 'node:path';
import { finish } from './finish.mjs';
import { flatten, readGlb } from './glb.mjs';
import { filesIn, sum } from './project.mjs';

/** Where the verdict of a model stands, by its place below assets/. Not in there: all of assets/ goes online. */
export const placeOf = (file) => `models/${file.replace(/\.glb$/i, '')}.judged.json`;
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
/** The rounds so far: [{ model, sheet, by, weakest: [{ what, seen }], open: [..], passed }], the newest last. */
export const roundsOf = (game, file) => { const r = read(path.join(game, placeOf(file)))?.rounds; return Array.isArray(r) ? r.filter((x) => x && typeof x.model === 'string' && Array.isArray(x.weakest) && Array.isArray(x.open)) : []; };

const words = (t) => new Set(String(t).toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []);
/** Reads an answer to the question of orc judge: { round } or { wrong }. `code`: what the question asks to be said again, so that no answer to
 *  another sheet is taken for one to this. `before`: what the last round left open. A photo of something else is no measure. */
export function readAnswer(text, { code, before, photo = false }) {
  const at = text.indexOf('{'), end = text.lastIndexOf('}');
  let a;
  try { a = JSON.parse(text.slice(at, end + 1)); } catch { return { wrong: 'it is no JSON' }; }
  if (a.sheet !== code) return { wrong: `it says sheet ${JSON.stringify(a.sheet ?? null)}, and this one is "${code}": it was given for another sheet` };
  if (photo && a.photo !== true) return { wrong: a.photo === false ? 'it says that the photo shows something else than the model: bring another one, and draw the sheet again' : 'photo has to be true or false' };
  const { weakest, mended = [] } = a;
  if (!Array.isArray(weakest) || weakest.length !== 3 || weakest.some((w) => typeof w?.what !== 'string' || typeof w.seen !== 'boolean')) return { wrong: 'weakest has to be three times { "what": "..", "seen": true or false }' };
  if (weakest.some((w) => words(w.what).size < 5) || new Set(weakest.map((w) => w.what.trim().toLowerCase())).size < 3) return { wrong: 'each of the three has to say in a sentence of its own what is weak, and where' };
  if (!Array.isArray(mended) || mended.length !== before.length || mended.some((m) => typeof m !== 'boolean')) return { wrong: `mended has to be ${before.length} times true or false, one for each thing that was named before` };
  const said = weakest.map(({ what, seen }) => ({ what: what.trim().slice(0, 400), seen })), open = [...before.filter((_, i) => !mended[i]), ...said.filter((w) => w.seen).map((w) => w.what)];
  return { round: { weakest: said, open, passed: !open.length } };
}

/** What stands against each model in assets/, worst first: [{ file, why, open, bad }]. A model of the starter that nobody changed is left out and
 *  counted, for it is not this game's work. `born`: engine/sums.json's `models`, or undefined for a game from before all this. */
export function unjudged(game, born = {}) {
  const out = [], starters = [];
  for (const file of filesIn(path.join(game, 'assets')).filter((f) => /\.glb$/i.test(f))) {
    const bytes = fs.readFileSync(path.join(game, 'assets', file)), is = sum(bytes);
    if (born[file] === is) { starters.push(file); continue; }
    const last = roundsOf(game, file).at(-1), fresh = last?.model === is;
    if (fresh && last.passed) continue;
    let bad = 9, lazy = [];
    try { const glb = readGlb(bytes), r = finish(glb, flatten(glb)); lazy = r.problems.map((p) => p.where); bad = lazy.length; } catch { /* it can't even be read: that is worst */ }
    const why = [...(bad === 9 ? ['it can\'t be read'] : lazy.length ? [`orc model fails it: ${lazy.join(', ')}`] : []), !last ? 'nobody has judged it' : !fresh ? 'it was changed since it was judged' : `still open: ${last.open.join('; ')}`];
    out.push({ file, why: why.join('; '), bad: bad + (last ? 0 : 0.5) });
  }
  return { left: out.sort((a, b) => b.bad - a.bad || a.file.localeCompare(b.file)), starters };
}
