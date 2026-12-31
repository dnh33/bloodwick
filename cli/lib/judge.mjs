// orc judge: whoever made a model sees what was meant and not what is there. So a model is done only when a second pair of eyes has seen it beside a
// photo and beside the best model there is, in the game's own light, has named the three weakest things, and they are mended.
import fs from 'node:fs';
import path from 'node:path';
import { ask, reach } from './bench.mjs';
import { finish, reasonIn } from './finish.mjs';
import { flatten, readGlb } from './glb.mjs';
import { inLine } from './line.mjs';
import { PHOTOS, write } from './make.mjs';
import { filesIn, findGame, sum } from './project.mjs';
import { badLines, loadPlay } from './play.mjs';
import { STEPS } from '../web/game.js';
import { steps as readSteps } from '../web/play.js';
import { drawSheet, FAR, standing } from './stand.mjs';
import { options, stopped, tell } from './say.mjs';
import { placeOf, readAnswer, roundsOf } from './verdict.mjs';

export const help = `orc judge NAME [--ask] [--photo FILE] [--best FILE.glb] [PLAY --at 3s] [--json]
orc judge NAME --answer FILE.json
  Is assets/NAME.glb good enough beside the real thing? It draws one sheet, .orc/see/judge-NAME.png: a photo of a real one, the
  best model there is of something like it, and yours, in this game's own light, at ${FAR.join(', ')} m. Then somebody else than
  its maker looks at it, names the three weakest things, and says of each whether a player would see it. Mend those, make the
  model again and judge it again: it has passed when nothing is left open. orc publish wants that of every model in a new game.
  --ask       lets a second Claude judge, by the Claude Code that is signed in on this computer. It gets the sheet and the
              question: the model's name, why it is plain if its file says so, and what was open before
  --answer    takes the answer of somebody else, such as a fresh agent: give it the sheet and .orc/see/judge-NAME.txt, and
              nothing else. Don't answer yourself what you made yourself
  The photo   is models/NAME.photo.jpg (.png, .webp), or --photo. Bring it before you begin the model. It never goes online
  The best    is models/NAME.best.glb, or --best, or the file that fits best by its name in the folder ORC_BANK.
              One of the two has to be there
  PLAY --at   the moment whose light it is, from a play in plays/. Without it one second after the start
  --stand X,Y,Z   where it stands. Without it two metres before the player's eyes
  --near X,Y,Z    what the picture from ${FAR[0]} m looks at, metres in the model, such as a face
  --tall M        how tall a figure stands, 1.75 without it
  What was said is kept in models/NAME.judged.json and holds for this very file: a changed model needs a new one.`;

/** A picture by its first bytes: what a web site sends in the place of a photo is often a page that says no. */
const isPhoto = (b) => (b[0] === 0xff && b[1] === 0xd8) || b.toString('latin1', 1, 4) === 'PNG' || b.toString('latin1', 8, 12) === 'WEBP';
const KINDS = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const SYSTEM = 'You are a strict art director for 3D games. You see one sheet of pictures and answer with one JSON object and nothing else. You did not make this model and owe its maker nothing but the truth.';
const isFile = (f) => !!fs.statSync(f, { throwIfNoEntry: false })?.isFile();
const parts = (name) => name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2);

/** The file in a bank of models whose path has most of the words of a name, or null. */
export function fromBank(bank, name) {
  if (!bank || !fs.existsSync(bank)) return null;
  const words = parts(name), fits = filesIn(bank).filter((f) => /\.glb$/i.test(f)).map((f) => ({ f, n: words.filter((w) => parts(f).includes(w)).length })).filter((x) => x.n);
  return fits.length ? path.join(bank, fits.sort((a, b) => b.n - a.n || a.f.length - b.f.length || a.f.localeCompare(b.f))[0].f) : null;
}

/** What the judge is asked. `open`: what the last round left open. */
export const question = ({ what, reason, code, photo, best, open }) => `The sheet shows a model for a 3D game: ${what}. ${photo ? 'On the left is a photo of a real one' : 'There was no photo, so the left column is empty'}. ${best ? 'In the middle is the best model we have of something like it' : 'There was no other model to set beside it'}. The column on the right is the model that you judge, from ${FAR.join(', ')} m, in the light of the game. The light, the grey floor and the background are not the model: don't judge them.
${reason ? `\nIts maker says why it is plain: "${reason}". Judge whether that is true.\n` : ''}
${photo ? 'Say first whether the photo shows the same kind of thing as the model is meant to be: "photo": true or false.\n\n' : ''}Name its three weakest things beside ${photo ? 'the photo' : 'the best model'}: wrong shape or proportions first, then materials that one can't name, one flat colour, shine like plastic, edges like knives, parts that float or are missing, blurred or repeated pictures, noise in the place of detail. Say of each where it is and what is there instead, so that its maker can mend it.
Say "seen": true when a player who passes at 1.5 m, or holds it at 0.5 m, would notice it and think that the game looks cheap or unfinished. Say false when only somebody who looks for faults would find it. There are always three weakest things, also in very good work: then they are false. Don't be kind, and don't invent.
${open.length ? `\nIt was judged before, and these things had to be mended:\n${open.map((o, i) => `${i + 1}. ${o}`).join('\n')}\nSay for each, in this order, whether it is mended now.\n` : ''}
Answer with this JSON and nothing else:
{"sheet": "${code}", ${photo ? '"photo": true, ' : ''}"weakest": [{"what": "..", "seen": true}, {"what": "..", "seen": true}, {"what": "..", "seen": false}], "mended": [${open.map(() => 'true').join(', ')}]}
`;

const triple = (k, t) => { if (t === undefined) return null; const v = t.split(',').map(Number); if (v.length !== 3 || !v.every(Number.isFinite)) throw stopped(`--${k} is three numbers`, `For example: --${k} 0,1.2,0`); return v; };

export async function judgeModel(argv, { claude, model: which } = {}) {
  const { named, plain } = options(argv, { ask: false, answer: true, photo: true, best: true, at: true, stand: true, near: true, tall: true }), game = findGame(), name = (plain[0] ?? '').replace(/^assets\//, '').replace(/\.glb$/i, '');
  const all = filesIn(path.join(game, 'assets')).filter((f) => /\.glb$/i.test(f)), file = all.find((f) => f === `${name}.glb`) ?? all.find((f) => f.replace(/\.glb$/i, '') === name), where = `assets/${file}`;
  if (!file) throw stopped(plain.length ? `there is no assets/${name}.glb` : 'it needs the name of a model', all.length ? `assets/ has: ${all.slice(0, 12).join(', ')}${all.length > 12 ? ', ..' : ''}. For example: orc judge ${all[0].replace(/\.glb$/i, '')}` : 'Make one first: orc make NAME');
  if (named.answer !== undefined && named.ask) throw stopped('--ask and --answer don\'t go together', 'Use one of them.');
  const bytes = fs.readFileSync(path.join(game, where)), is = sum(bytes), flatName = name.replaceAll('/', '-'), sheet = `.orc/see/judge-${flatName}.png`, asked = `.orc/see/judge-${flatName}.txt`, notes = `.orc/see/judge-${flatName}.json`, glb = readGlb(bytes);
  const rounds = roundsOf(game, file), last = rounds.at(-1), said = (r) => r.weakest.map((w) => `${w.seen ? 'to mend' : 'may stay'}: ${w.what}`);
  if (last?.model === is) {
    // the same file asked about until somebody says yes would be worth nothing
    return { verdict: last.passed ? 'pass' : 'fail', file: where, rounds: rounds.length, lines: [`${where} was judged as it is, by ${last.by}`, ...said(last)], problems: last.open.map((what) => ({ where, what, fix: 'Mend it, make the model again, and judge it again.' })) };
  }
  const steps = (f) => f.split('/').map((_, i, all) => all.slice(0, i + 1).join('/'));
  for (const f of [placeOf(file), asked, notes, sheet].flatMap(steps)) if (fs.lstatSync(path.join(game, f), { throwIfNoEntry: false })?.isSymbolicLink()) throw stopped(`${f} is a link to somewhere else`, 'orc judge writes only inside the game.');
  const open = last?.open ?? [];

  const conclude = (text, by) => {
    let about = null;
    try { about = JSON.parse(fs.readFileSync(path.join(game, notes), 'utf8')); } catch { /* then there is no sheet */ }
    if (about?.model !== is) throw stopped(`there is no sheet of ${where} as it is now`, `Draw it first: orc judge ${name}`);
    const { round, wrong } = readAnswer(text, { code: about.code, before: open, photo: !!about.photo });
    if (wrong) throw stopped(`the answer can't be taken: ${wrong}`, `It has to be the JSON that ${asked} asks for.`, 'the answer');
    const next = { model: is, sheet: about.sheet, ...(about.photo && { photo: about.photo }), ...(about.best && { best: about.best }), by, ...round };
    write(game, placeOf(file), `${JSON.stringify({ about: 'What others than its maker said of this model, by orc judge. Each round holds for the very file with that SHA-256.', rounds: [...rounds, next] }, null, 1)}\n`);
    return { verdict: round.passed ? 'pass' : 'fail', file: where, sheet, rounds: rounds.length + 1, lines: [`sheet: ${sheet}`, `judged by ${by}, round ${rounds.length + 1}; kept in ${placeOf(file)}`, ...said(round)], problems: round.open.map((what) => ({ where, what, fix: 'Mend it, make the model again, and judge it again.' })), unchecked: ['whether the judge was right: look at the sheet yourself'] };
  };
  if (named.answer !== undefined) {
    if (!isFile(named.answer)) throw stopped(`there is no file ${named.answer}`, 'Write the answer there first.');
    return conclude(fs.readFileSync(named.answer, 'utf8'), 'somebody else than its maker');
  }

  const lazy = finish(glb, flatten(glb)).problems;
  if (lazy.length) return { verdict: 'fail', file: where, problems: lazy, lines: ['No sheet was drawn: first the model has to pass orc model.'] };
  const beside = (end) => path.join(game, 'models', name + end), found = (list) => list.find((f) => fs.existsSync(f)), given = (k) => { if (named[k] !== undefined && !isFile(named[k])) throw stopped(`there is no file ${named[k]}`, `--${k} names a file.`); return named[k]; };
  const photo = given('photo') ?? found(PHOTOS.map((e) => beside(`.photo${e}`))), best = given('best') ?? found([beside('.best.glb')]) ?? fromBank(process.env.ORC_BANK, name);
  if (photo && !KINDS[path.extname(photo).toLowerCase()]) throw stopped(`${photo} is no picture that is read here`, 'A .jpg, .png or .webp.');
  if (!photo && !best) throw stopped('there is nothing to set it beside', `Bring a photo of a real one, or of the nearest real thing: models/${name}.photo.jpg. Or a finished model of something like it: --best FILE.glb`, where);
  const at = named.at === undefined ? STEPS : readSteps(named.at), play = plain[1] ? loadPlay(game, plain[1]) : null, tall = named.tall === undefined ? 1.75 : Number(named.tall);
  if (at === null) throw stopped(`--at ${named.at} is no time`, 'For example: --at 3s');
  if (!(tall > 0 && tall < 100)) throw stopped('--tall is metres', 'For example: --tall 1.8');
  if (play?.wrong.length) return { verdict: 'fail', problems: badLines(play), lines: [] };
  const more = { stand: triple('stand', named.stand), near: triple('near', named.near) }, bestBytes = best ? fs.readFileSync(best) : null, photoBytes = photo ? fs.readFileSync(photo) : null;
  if (best && sum(bestBytes) === is) throw stopped(`${best} is this very model`, 'Set it beside a better one, or only beside a photo: models/NAME.photo.jpg.');
  if (photo && !isPhoto(photoBytes)) throw stopped(`${photo} is no picture, whatever it is called`, 'Look into it: many sites answer with a page of text. Fetch it again, or take another photo.');
  const ours = await standing(bytes, tall), other = bestBytes && await standing(bestBytes, tall);
  const drawn = await inLine(game, 'orc judge', () => drawSheet(game, { ours, best: other, photo: photo && { bytes: photoBytes, type: KINDS[path.extname(photo).toLowerCase()] }, play, at, ...more, names: ['OURS', 'THE BEST'] }));
  if (drawn.problems) return { verdict: 'fail', file: where, problems: drawn.problems, lines: ['No sheet was drawn.'] };
  const code = sum(drawn.png).slice(0, 8);
  const text = question({ what: `"${path.posix.basename(name).replace(/[_-]+/g, ' ')}"`, reason: reasonIn(glb.json), code, photo, best, open });
  write(game, sheet, drawn.png); write(game, asked, text);
  write(game, notes, JSON.stringify({ model: is, code, sheet: sum(drawn.png), ...(photo && { photo: sum(photoBytes) }), ...(best && { best: sum(bestBytes) }) }));
  const lines = [`sheet: ${sheet}`, `light: from the game after ${(at / STEPS).toFixed(1)} s${play ? ` of ${play.name}` : ''}, at ${drawn.where.join(', ')}`], hints = [
    ...(drawn.light < 0.02 ? [{ where: 'the light', what: 'the model is nearly black there', fix: 'Take another moment with PLAY --at, or say where a lamp is with --stand X,Y,Z.' }] : []),
    ...(!photo ? [{ where, what: 'there is no photo beside it', fix: `Better with one: models/${name}.photo.jpg` }] : [])];
  if (named.ask) {
    const can = await reach(claude);
    if (!can.claude) return { verdict: 'void', file: where, sheet, lines, hints, problems: [{ where: '--ask', what: can.why, fix: `Or give ${sheet} and ${asked} to a fresh agent, and its answer to --answer FILE.json` }] };
    tell('a second Claude looks at it');
    let answer = '';
    const end = await ask({ messages: [{ content: text }], pictures: [{ type: 'image/png', data: drawn.png.toString('base64') }], effort: 'medium' }, { ...(claude && { claude }), model: which, system: SYSTEM }, (t) => { answer += t; });
    if (end.code) return { verdict: 'void', file: where, sheet, lines, hints, problems: [{ where: '--ask', what: `the second Claude didn't answer: ${end.message}`, fix: 'Try it again a little later.' }] };
    const r = conclude(answer, 'a second Claude');
    return { ...r, lines: [...lines, ...r.lines.slice(1)], hints };
  }
  return { verdict: 'void', file: where, sheet, question: asked, lines: [...lines, `the question: ${asked}`], hints, problems: [{ where, what: 'nobody has judged it yet', fix: `orc judge ${name} --ask lets a second Claude do it. Or give a fresh agent only ${sheet} and ${asked}, write what it answers into a file, and: orc judge ${name} --answer FILE.json` }] };
}
