// orc bones: the joints and clips of a figure as a part of the game's own code, so that its rules can ask where a joint is. The engine reads the
// file and gives them as the painter will have them, number for number; here they only become a text in game/.
import fs from 'node:fs';
import path from 'node:path';
import { Instance } from '../web/game.js';
import { readGlb } from './glb.mjs';
import { inLine } from './line.mjs';
import { viewer } from './model.mjs';
import { move } from './move.mjs';
import { filesIn, findGame, sum } from './project.mjs';
import { options, stopped } from './say.mjs';
import { HOME } from './tools.mjs';

export const help = `orc bones FILE.glb [FILE.glb ...] [--json]
  For rules that have to know where a joint is: which limb a blow meets, where a blade in a hand is. Writes the joints and clips of a
  figure in assets/ into game/NAME_bones.blood, without its shape and its pictures, and names the package bones in game/package.blood.
  Then the game has them from its first step, the same in every replay and on every computer: engine/kit/README.md, "Where a joint is".
  Run it again when the file has changed; orc check says when.`;

/** The form of the bytes, as FORM in bones/pack.blood. */
const FORM = 2;
/** Form 1 has no feet in it. That does as long as the game asks for none. */
const FEET = /\.(stride|stands|ground)\s*\(/;
const HEAD = /^\/\/\/ orc bones assets\/(.+), form (\d+), SHA-256 ([0-9a-f]{64})$/m;

/** The files in game/ that orc bones wrote: [{ file, name, form, sha }]. `name`: the figure's, below assets/. */
const written = (game) => filesIn(path.join(game, 'game')).filter((f) => f.endsWith('_bones.blood')).flatMap((f) => {
  const m = HEAD.exec(fs.readFileSync(path.join(game, 'game', f), 'utf8').slice(0, 2000));
  return m ? [{ file: `game/${f}`, name: m[1], form: Number(m[2]), sha: m[3] }] : [];
});
/** What orc check says of them: { many, problems }. */
export function outdated(game) {
  const asks = filesIn(path.join(game, 'game')).some((f) => f.endsWith('.blood') && !f.endsWith('_bones.blood') && FEET.test(fs.readFileSync(path.join(game, 'game', f), 'utf8').replace(/\/\/.*$/gm, '')));
  const all = written(game), problems = all.flatMap(({ file, name, form, sha }) => {
    const at = path.join(game, 'assets', name), again = `Run: orc bones assets/${name}`;
    if (!fs.existsSync(at)) return [{ where: file, what: `it holds the bones of assets/${name}, and that file is not there`, fix: 'Bring the figure back, or take this file away.' }];
    if (form === 1 && asks) return [{ where: file, what: 'its bones were written before figures had feet that stay on the ground (stride, stands, ground), so the rules would find the legs elsewhere than the picture', fix: again }];
    if (form !== FORM && form !== 1) return [{ where: file, what: 'its bones were written for another version of the engine', fix: again }];
    return sum(fs.readFileSync(at)) === sha ? [] : [{ where: file, what: `assets/${name} has changed since its bones were written, so the rules would hit another body than the one that is drawn`, fix: again }];
  });
  return { many: all.length, problems };
}

export async function bones(argv) {
  const { plain } = options(argv, {});
  if (!plain.length) throw stopped('it needs a figure\'s file', 'For example: orc bones assets/fox.glb');
  const game = findGame(), assets = path.join(game, 'assets'), there = filesIn(assets), problems = [], lines = [], made = [], list = [];
  if (!fs.existsSync(path.join(game, 'engine/bones/package.blood'))) throw stopped('the game\'s engine has no package bones yet', 'Run: orc upgrade', 'engine');
  for (const given of plain) {
    const name = [path.relative(assets, path.resolve(given)).split(path.sep).join('/'), given].find((n) => there.includes(n));
    if (!name) throw stopped(`there is no file ${given} in the game's assets/`, 'Name one that lies there, for example: orc bones assets/fox.glb');
    if (/["$\\\p{Cc}]/u.test(name)) throw stopped(`the name of assets/${name} has a sign that can't stand in the game's code`, 'Give the file a name without ", $ and \\, for example fox.glb.', `assets/${name}`);
    const word = path.posix.basename(name).replace(/\.glb$/i, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase(), call = `${/^[a-z]/.test(word) ? '' : 'the_'}${word}_bones`, file = `game/${call}.blood`, bytes = fs.readFileSync(path.join(assets, name));
    const now = fs.existsSync(path.join(game, file)) ? HEAD.exec(fs.readFileSync(path.join(game, file), 'utf8'))?.[1] ?? '' : name;
    if (now !== name || list.some((l) => l.file === file)) throw stopped(`${file} is there already and ${now && now !== name ? `holds the bones of assets/${now}` : 'isn\'t from orc bones'}`, 'Give the figure\'s file another name, or move that file away.', file);
    if (!readGlb(bytes).json.skins?.length) throw stopped(`assets/${name} has no bones`, 'Only a figure has joints. A stiff model stands where the game puts it.', `assets/${name}`);
    list.push({ name, call, file, bytes });
  }
  await inLine(path.join(HOME, 'viewer'), 'orc bones', async () => {
    const { module } = await viewer('figure');
    for (const { name, call, file, bytes } of list) {
      const ask = (what, read) => { const i = new Instance(module), at = i.alloc(bytes.length); i.bytes(at, bytes.length).set(bytes); return read(i, what, at, bytes.length); };
      const raw = Buffer.from(ask('orc_bones', (i, ...a) => Uint8Array.from(i.receive(...a))));
      if (!raw.length) { const { what, fix } = JSON.parse(ask('orc_card', (i, ...a) => i.text(...a))); problems.push({ where: `assets/${name}`, what, fix }); continue; }
      const next = path.join(game, `${file}.new`);
      fs.writeFileSync(next, `/// The joints and clips of a figure, for the rules. Nobody changes this by hand: the next line says how it is made.\n/// orc bones assets/${name}, form ${FORM}, SHA-256 ${sum(bytes)}\nnamespace game\n\npub fn ${call}() -> bones.Bones { bones.from_text("${name}", ${call.toUpperCase()}) }\npriv const ${call.toUpperCase()}: str = "${raw.toString('base64')}"\n`);
      move(next, path.join(game, file));
      made.push({ figure: `assets/${name}`, file, call: `${call}()`, bytes: raw.length });
      lines.push(`${file}: ${call}(), ${Math.ceil(raw.length / 1024)} KB of joints and clips`);
    }
  });
  const manifest = path.join(game, 'game/package.blood'), text = fs.readFileSync(manifest, 'utf8'), bare = text.replace(/\/\/.*$/gm, (m) => ' '.repeat(m.length)), deps = /deps:\s*\[/.exec(bare);
  if (made.length && !/Dep\s*\{\s*name:\s*"bones"/.test(bare)) {
    if (deps) { const at = deps.index + deps[0].length; fs.writeFileSync(manifest, `${text.slice(0, at)}Dep { name: "bones" }, ${text.slice(at)}`); lines.push('game/package.blood: names the package bones now'); } else problems.push({ where: 'game/package.blood', what: 'it has no list of packages that orc can read', fix: 'Write: deps: [Dep { name: "kit" }, Dep { name: "plain" }, Dep { name: "bones" }]' });
  }
  return { verdict: problems.length ? 'fail' : 'pass', made, problems, unchecked: made.length ? ['whether the game builds with it: orc check'] : [], lines };
}
