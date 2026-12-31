// orc make: a model out of a script in the game's folder models/. The script runs in a browser without a window (cli/maker/), and is never part of the game.
import fs from 'node:fs';
import path from 'node:path';
import { GENERATOR, isMade } from './glb.mjs';
import { inLine } from './line.mjs';
import { makeModel } from './maker.mjs';
import { model } from './model.mjs';
import { lookAtSurface } from './surface.mjs';
import { move, removeFile } from './move.mjs';
import { filesIn, findGame } from './project.mjs';
import { options, stopped, tell } from './say.mjs';

export const help = `orc make NAME [--draft] [--size 1024] [--triangles 9000] [--json]
  Makes assets/NAME.glb out of models/NAME.py: a short script that puts a thing together out of its parts, each worn, dirtied
  and painted, or carves it out of formulas, with joints and clips if it moves. Then it judges the file as orc model does, with
  eight pictures on a sheet. Look at the sheet, change the script, make it again.
      from kit import *
      def build():
          oak = material('oak', '#7A5230', 'wood', .6, base2='#2B190D', edge='#A98254')
          sculpt(box('seat', (.40, .30, .035), (0, 0, .43), oak), 'wood', .004)
  A lazy one fails: parts without sculpt(), one flat colour, no relief. If a thing is meant to be plain, the script says why:
      PLAIN = 'A sheet of tracing paper, new and clean, that lies under a lamp'
  Begin with a photo of a real one, models/NAME.photo.jpg, and build what it shows. orc judge NAME sets the two side by side.
  engine/docs/models.md has a whole one and everything it can use. No other program is needed: the first time brings what
  makes models, about 20 MB, once for all games. A script runs shut in, without files, network or programs.
  With surface() instead of build() a script makes a surface that repeats without a seam, such as concrete, stone or metal:
  assets/NAME.jpg, NAME_relief.jpg and NAME_surface.jpg for a kit.Covering, and a sheet of a wall with it.
      from kit import *
      def surface(): return concrete(2.4, boards=.15)
  --draft        pictures of 512 and a third of the triangles, for finding the shape. The file says that it is one, and
                 orc model fails it until it is made whole
  --size         points along one side of its pictures, 256 to 2048. A game shows 512 on low, 1024 on medium and 2048 on high.
                 A surface has 2048 without it
  --triangles    about so many: 1000 for a small thing, 9000 for a pillar that one stands before, 25000 for a figure.
                 Without it, TRIS in the script`;

/** What a photo beside a script may end with: models/NAME.photo.jpg. */
export const PHOTOS = ['.jpg', '.jpeg', '.png', '.webp'];
const kindOf = (f) => fs.lstatSync(f, { throwIfNoEntry: false });
/** Whether a model is one that orc make wrote. */
export const isOurs = (file) => { try { return isMade(fs.readFileSync(file)); } catch { return false; } };
// a part's name comes from the script: only what one can read of it goes to the terminal
const plainly = (text) => String(text).replace(/[^\P{C}\n]/gu, ' ');

/** The pictures of a surface, by what they are for, and how one knows that orc make wrote them: a comment behind a JPEG's first part. */
const PICTURES = { color: '', relief: '_relief', surface: '_surface' }, HEAD = 20, NOTE = Buffer.from([0xff, 0xfe, 0, GENERATOR.length + 2, ...Buffer.from(GENERATOR)]);
const signed = (jpg) => Buffer.concat([jpg.subarray(0, HEAD), NOTE, jpg.subarray(HEAD)]), isSigned = (file) => fs.readFileSync(file).subarray(HEAD, HEAD + NOTE.length).equals(NOTE);

/** Stops if the model of this name isn't one that orc make may write: a link that leads elsewhere, or somebody else's file. */
export function mayMake(game, name, files = [`${name}.glb`], ours = isOurs) {
  for (const f of ['.orc', '.orc/see', `.orc/see/model-${name}.png`, 'assets', ...files.map((n) => `assets/${n}`)]) if (kindOf(path.join(game, f))?.isSymbolicLink()) throw stopped(`${f} is a link to somewhere else`, 'orc make writes only inside the game. Put a real folder or file there.', f);
  for (const n of files) { const target = path.join(game, 'assets', n); if (kindOf(target) && !(kindOf(target).isFile() && ours(target))) throw stopped(`assets/${n} is there already, and orc make didn't make it`, 'It writes only over its own files. Give the script another name, or move that file elsewhere.', `assets/${n}`); }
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
  const triangles = named.triangles === undefined ? 0 : whole('triangles', 400, 50000, 9000), where = `models/${name}.py`, code = fs.readFileSync(path.join(game, where), 'utf8');
  const repeats = /^def surface\s*\(\s*\)/m.test(code) && !/^(def\s+)?build\b/m.test(code), size = whole('size', 256, 2048, named.draft ? 512 : repeats ? 2048 : 1024);
  if (repeats && triangles) throw stopped('a surface has no triangles', 'Leave --triangles out.');
  if (repeats && Math.log2(size) % 1) throw stopped('--size of a surface is 256, 512, 1024 or 2048', 'For example: --size 1024');

  // refused before anything is made: what orc would have to follow, or write over
  const own = () => (repeats ? mayMake(game, name, Object.values(PICTURES).map((k) => `${name}${k}.jpg`), isSigned) : mayMake(game, name)); own();
  const from = performance.now();
  const made = await inLine(game, 'orc make', () => makeModel(code, { name, size, triangles, draft: !!named.draft }));
  const said = (made.said ?? []).map((l) => plainly(l)), heard = said.map((l) => `it says: ${l}`);
  if (made.wrong) {
    const problems = made.wrong.map(({ text, line, inside, held }) => { const at = line && code.split('\n')[line - 1]?.trim(); return { where: line ? `${where}:${line}` : where, what: `${plainly(text)}${inside ? `, in ${inside}()` : ''}`, fix: `${at ? `The line is: ${plainly(at)}. ` : ''}${held ? `There, ${plainly(held)}. ` : ''}engine/docs/models.md says what each word of the kit takes.` }; });
    return { verdict: 'fail', lines: heard, ...(said.length && { said }), problems };
  }
  own();      // once more, for making it took a while
  if (repeats && !made.sheet) throw stopped('the script makes parts, and has a surface(), too', 'For a thing, put its parts into def build():. For a surface that repeats, take them out.', where);
  if (!repeats && made.sheet) throw stopped('the script has a surface() that orc make doesn\'t see at its beginning of a line', 'Write def surface(): with nothing before it.', where);
  if (repeats) return surface(game, name, made, { size, where, heard, said, from });
  const target = write(game, `assets/${name}.glb`, made.bytes);
  tell(`made assets/${name}.glb in ${((performance.now() - from) / 1000).toFixed(1)}s`);
  const names = (list) => `${list.slice(0, 6).map(plainly).join(', ')}${list.length > 6 ? ` and ${list.length - 6} more` : ''}`;
  const lines = [...heard, `${made.parts} parts of ${made.fine} triangles, made into ${made.triangles}, ${Math.round(made.bytes.length / 1000)} kB`,
    ...(made.open.length ? [`not closed: ${names(made.open)}. Fine for cloth, leaves and paper; a solid thing shows its inside there`] : [])];
  // its own turn in the line: it draws with the viewer
  const answer = await model([target], { trial: !!named.draft });
  return { ...answer, file: `assets/${name}.glb`, floating: made.floating, open: made.open, ...(made.joints && { joints: made.joints, clips: made.clips }), ...(said.length && { said }), lines: [...lines, ...(answer.lines ?? [])],
    hints: [...(made.floating.length ? [{ where, what: `touching nothing: ${names(made.floating)}`, fix: 'Move it to what holds it.' }] : []),
      ...(made.triangles > made.asked * 1.1 ? [{ where, what: `${made.triangles} triangles, and ${made.asked} were asked for`, fix: 'Every part keeps a few, and glass and leaves are never thinned: make fewer or simpler ones.' }] : []), ...(answer.hints ?? []),
      // last, because what is wrong with this very model comes first: a thing made out of one's head looks like it, so the photo comes before the script
      ...(PHOTOS.some((e) => fs.existsSync(path.join(game, 'models', `${name}.photo${e}`))) ? [] : [{ where, what: 'no photo of a real one lies beside it', fix: `Bring one before you go on, and build what it shows: models/${name}.photo.jpg. orc judge ${name} sets it beside the model.` }])] };
}

/** Writes the three pictures of a surface, looks at a wall of it, and says what one has to know to use it. */
async function surface(game, name, { sheet, pictures }, { size, where, heard, said, from }) {
  // the script could have put something else in their place: only what is known goes on from here
  const { metres } = sheet, seams = ['left and right', 'top and bottom'].filter((s) => Array.isArray(sheet.seams) && sheet.seams.includes(s)), jumps = ['much', 'x', 'y'].every((k) => Number.isFinite(sheet.jumps?.[k])) ? sheet.jumps : null;
  if (!Number.isFinite(metres) || metres < 0.05 || metres > 20) throw stopped('the sheet doesn\'t say how many metres it is wide', 'Leave its metres as sheet(..) or concrete(..) set them.', where);
  const files = Object.entries(PICTURES).map(([k, end]) => { const file = `assets/${name}${end}.jpg`; write(game, file, signed(pictures[k])); return file; }), dot = metres / size * 1000, whole = (x) => (Number.isInteger(x) ? `${x}.0` : String(+x.toFixed(4)));
  tell(`made ${files.join(', ')} in ${((performance.now() - from) / 1000).toFixed(1)}s`);
  const covering = `.covering(kit.Covering { color: "${name}.jpg", relief: "${name}_relief.jpg", surface: "${name}_surface.jpg", metres: ${whole(metres)} })`;
  const look = `.orc/see/model-${name}.png`, problems = await lookAtSurface(pictures, metres, path.join(game, look));
  const lines = [...heard, `${metres} m each way in ${size} points, ${dot.toFixed(1)} mm each, ${Math.round(Object.values(pictures).reduce((n, b) => n + b.length, 0) / 1000)} kB`, `in about(): ${covering}`, ...(problems.length ? [] : [`sheet: ${look}`])];
  if (seams.length) problems.push({ where, what: `it has a seam: ${seams.join(', and ')} don't go on into each other`, fix: 'Something laid on it by hand ends at the edge. The words of a sheet, such as s.clouds and s.pits, go round it by themselves.' });
  const hints = jumps ? [{ where, what: `one spot comes back in every repeat: ${Math.abs(jumps.much * 100).toFixed(0)}% ${jumps.much > 0 ? 'lighter' : 'darker'} than the rest, ${(jumps.x * metres).toFixed(2)} m from the left and ${(jumps.y * metres).toFixed(2)} m up`, fix: 'Another seed, end with s.calm(), or make more such spots so that none is the only one.' }] : [];
  return { verdict: problems.length ? 'fail' : 'pass', files, covering, ...(!problems.length && { sheet: look }), metres, size, ...(said.length && { said }), lines, problems, hints, unchecked: ['whether it looks like what you wanted: look at the sheet'] };
}
