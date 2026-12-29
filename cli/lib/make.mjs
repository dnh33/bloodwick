// orc make: a model out of a script in the game's folder models/. The script runs in a browser without a window (cli/maker/), and is never part of the game.
import fs from 'node:fs';
import path from 'node:path';
import { readGlb } from './glb.mjs';
import { inLine } from './line.mjs';
import { makeModel } from './maker.mjs';
import { model } from './model.mjs';
import { move, removeFile } from './move.mjs';
import { filesIn, findGame } from './project.mjs';
import { options, stopped, tell } from './say.mjs';

export const GENERATOR = 'Bloodwick, orc make';
export const help = `orc make NAME [--draft] [--size 1024] [--triangles 9000] [--json]
  Makes assets/NAME.glb out of models/NAME.py: a short script that puts a thing together out of its parts, each worn, dirtied
  and painted, or carves it out of formulas, with joints and clips if it moves. Then it judges the file as orc model does, with
  eight pictures on a sheet. Look at the sheet, change the script, make it again.
      from kit import *
      def build():
          oak = material('oak', '#7A5230', 'wood', .6, base2='#2B190D', edge='#A98254')
          sculpt(box('seat', (.40, .30, .035), (0, 0, .43), oak), 'wood', .004)
  engine/docs/models.md has a whole one and everything it can use. No other program is needed: the first time brings what
  makes models, about 20 MB, once for all games. A script runs shut in, without files, network or programs.
  --draft        pictures of 512 and a third of the triangles, for finding the shape
  --size         points along one side of its pictures, 256 to 2048. A game shows 512 on low, 1024 on medium and 2048 on high
  --triangles    about so many: 1000 for a small thing, 9000 for a pillar that one stands before, 25000 for a figure.
                 Without it, TRIS in the script`;

const kindOf = (f) => fs.lstatSync(f, { throwIfNoEntry: false });
/** Whether a model is one that orc make wrote. */
export const isOurs = (file) => { try { return readGlb(fs.readFileSync(file)).json.asset.generator === GENERATOR; } catch { return false; } };
// a part's name comes from the script: only what one can read of it goes to the terminal
const plainly = (text) => String(text).replace(/[^\P{C}\n]/gu, ' ');

/** Stops if the model of this name isn't one that orc make may write: a link that leads elsewhere, or somebody else's file. */
export function mayMake(game, name) {
  const target = path.join(game, 'assets', `${name}.glb`);
  for (const f of ['.orc', '.orc/see', `.orc/see/model-${name}.png`, 'assets', `assets/${name}.glb`]) if (kindOf(path.join(game, f))?.isSymbolicLink()) throw stopped(`${f} is a link to somewhere else`, 'orc make writes only inside the game. Put a real folder or file there.', f);
  if (kindOf(target) && !(kindOf(target).isFile() && isOurs(target))) throw stopped(`assets/${name}.glb is there already, and orc make didn't make it`, 'It writes only over its own models. Give the script another name, or move that file elsewhere.', `assets/${name}.glb`);
}
/** Writes a file of the game whole or not at all. */
export function write(game, name, bytes) {
  const to = path.join(game, name), fresh = path.join(game, '.orc', `make-${path.basename(name)}`);
  for (const f of ['.orc', path.dirname(name)]) fs.mkdirSync(path.join(game, f), { recursive: true });
  try { removeFile(fresh); fs.writeFileSync(fresh, bytes); move(fresh, to); } finally { removeFile(fresh); }
  return to;
}

export async function make(argv) {
  const { named, plain } = options(argv, { draft: false, size: true, triangles: true }), game = findGame(), [name] = plain;
  const there = filesIn(path.join(game, 'models')).filter((f) => /^[a-z][a-z0-9_-]*\.py$/.test(f)).map((f) => f.slice(0, -3));
  if (plain.length !== 1) throw stopped('it needs the name of one script', there.length ? `models/ has: ${there.join(', ')}. For example: orc make ${there[0]}` : 'Write one first: models/urn.py. engine/docs/models.md shows how.');
  if (!/^[a-z][a-z0-9_-]*$/.test(name)) throw stopped(`${name} is no name for a model`, 'Small letters, digits, _ and -, as in roof_beam. Without .py.');
  if (!there.includes(name)) throw stopped(`there is no models/${name}.py`, there.length ? `models/ has: ${there.join(', ')}.` : 'Write it first. engine/docs/models.md shows how.');
  const whole = (k, from, to, other) => { const n = named[k] === undefined ? other : Number(named[k]); if (!Number.isInteger(n) || n < from || n > to) throw stopped(`--${k} is a whole number from ${from} to ${to}`, `For example: --${k} ${other || 9000}`); return n; };
  const triangles = named.triangles === undefined ? 0 : whole('triangles', 400, 50000, 9000), size = whole('size', 256, 2048, named.draft ? 512 : 1024);

  // refused before anything is made: what orc would have to follow, or write over
  const own = () => mayMake(game, name); own();
  const where = `models/${name}.py`, code = fs.readFileSync(path.join(game, where), 'utf8'), from = performance.now();
  const made = await inLine(game, 'orc make', () => makeModel(code, { name, size, triangles, draft: !!named.draft }));
  const said = (made.said ?? []).map((l) => plainly(l)), heard = said.map((l) => `it says: ${l}`);
  if (made.wrong) {
    const problems = made.wrong.map(({ text, line, inside, held }) => { const at = line && code.split('\n')[line - 1]?.trim(); return { where: line ? `${where}:${line}` : where, what: `${plainly(text)}${inside ? `, in ${inside}()` : ''}`, fix: `${at ? `The line is: ${plainly(at)}. ` : ''}${held ? `There, ${plainly(held)}. ` : ''}engine/docs/models.md says what each word of the kit takes.` }; });
    return { verdict: 'fail', lines: heard, ...(said.length && { said }), problems };
  }
  own();      // once more, for making it took a while
  const target = write(game, `assets/${name}.glb`, made.bytes);
  tell(`made assets/${name}.glb in ${((performance.now() - from) / 1000).toFixed(1)}s`);
  const names = (list) => `${list.slice(0, 6).map(plainly).join(', ')}${list.length > 6 ? ` and ${list.length - 6} more` : ''}`;
  const lines = [...heard, `${made.parts} parts of ${made.fine} triangles, made into ${made.triangles}, ${Math.round(made.bytes.length / 1000)} kB`,
    ...(made.open.length ? [`not closed: ${names(made.open)}. Fine for cloth, leaves and paper; a solid thing shows its inside there`] : [])];
  // its own turn in the line: it draws with the viewer
  const answer = await model([target]);
  return { ...answer, file: `assets/${name}.glb`, floating: made.floating, open: made.open, ...(made.joints && { joints: made.joints, clips: made.clips }), ...(said.length && { said }), lines: [...lines, ...(answer.lines ?? [])],
    hints: [...(made.floating.length ? [{ where, what: `touching nothing: ${names(made.floating)}`, fix: 'Move it to what holds it.' }] : []),
      ...(made.triangles > made.asked * 1.1 ? [{ where, what: `${made.triangles} triangles, and ${made.asked} were asked for`, fix: 'Every part keeps a few, and glass and leaves are never thinned: make fewer or simpler ones.' }] : []), ...(answer.hints ?? [])] };
}
