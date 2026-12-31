// A game's folder: where it is, what lies in it, and its module.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Game, lacks } from '../web/game.js';
import { wholeGame } from './aside.mjs';
import { inLine } from './line.mjs';
import { move, removeFile } from './move.mjs';
import { stopped, tell } from './say.mjs';
import { HOME, NO_GIT, bringsGit, folderOf, runBlood, systemGit } from './tools.mjs';

/** The game that the current folder belongs to, or the one in `from`. Not one whose upgrade was killed halfway, unless
 *  `halfway` says that this is what one came for. */
export function findGame(from = '.', { halfway = false } = {}) {
  const start = path.resolve(from);
  if (!fs.existsSync(start)) throw stopped(`there is no folder ${from}`, 'Name a game\'s folder, or run orc inside one.');
  for (let at = start; ; at = path.dirname(at)) {
    if (fs.existsSync(path.join(at, 'game/package.blood')) && fs.existsSync(path.join(at, 'workspace.blood'))) {
      if (!halfway) wholeGame(at);
      return at;
    }
    if (at === path.dirname(at)) throw stopped('here is no game: no folder with workspace.blood and game/package.blood', 'Go into the game\'s folder, or begin one with: orc new NAME');
  }
}
/** A path as people read it: from the game's folder. */
export const short = (game, file) => path.relative(game, path.resolve(game, file)).split(path.sep).join('/');
export const built = (game) => path.join(game, '.orc/game.wasm');

/** All files below a folder, sorted, as paths from it with / between them. Links are left out, to files and to folders:
 *  what they lead to is not the game's, and must neither be served nor published. Names that begin with a dot, too. */
export function filesIn(folder) {
  const out = [], walk = (at, name) => {
    let all;
    try { all = fs.readdirSync(at, { withFileTypes: true }); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
    for (const e of all) {
      if (e.name.startsWith('.')) continue;
      if (e.isDirectory()) walk(path.join(at, e.name), `${name}${e.name}/`); else if (e.isFile()) out.push(name + e.name);
    }
  };
  if (!fs.lstatSync(folder, { throwIfNoEntry: false })?.isSymbolicLink()) walk(folder, '');      // nor when it is one itself
  return out.sort();
}

/** What Blood's own guide says to do for each of its error codes: a table in the pinned release. */
let fixes = null;
function fixFor(code) {
  if (!fixes) {
    fixes = new Map();
    try {
      // Blood's archive for Windows is laid out a little differently.
      const at = ['share/skill', 'share/blood/skill'].map((d) => path.join(folderOf('blood'), d, 'references/errors.md')).find((f) => fs.existsSync(f));
      for (const l of fs.readFileSync(at, 'utf8').split(/\r?\n/)) {
        const m = /^\| `(\w+)` \| (.*) \| (.*) \|$/.exec(l);
        if (m) fixes.set(m[1], m[3]);
      }
    } catch { /* then without */ }
  }
  return fixes.get(code);
}

/** What Blood calls a mistake of the form: names that such a file declares are then missing everywhere else. */
const FORM = ['syntax_error', 'unclosed_delimiter', 'unterminated_string', 'old_syntax'];
/** The mistakes of form first, and behind the last of them that the missing names may only follow from it. */
function causesFirst(problems) {
  const form = problems.filter((p) => FORM.includes(p.code)), rest = problems.filter((p) => !FORM.includes(p.code)), missing = rest.filter((p) => p.code === 'unbound_name').length;
  if (form.length && missing) form.push({ ...form.pop(), after: missing });
  return [...form, ...rest].map(({ after, ...p }) => (after ? { ...p, fix: `${p.fix.replace(/[.]$/, '')}. Then check again before you mend anything below: ${after === 1 ? 'a name that is' : `${after} names that are`} said to be missing there may only follow from this` } : p));
}

const DEPTH_FIX = 'Split long fluent chains (such as kit.about(..).model(..)) every ~200 calls: `let a = kit.about(..).model(..)` then `a = a.model(..)`. Positional .Model(n) and .Own(n) indices stay the same.';

/** Blood's messages in our form. They come as text: `[stage] rejected code: what (file) at file:line:column`, then the
 *  line of the program and sometimes help. */
export function fromBlood(game, r) {
  let list = null, said = '';
  for (const text of [r.out, ...r.out.split('\n')]) try { const j = JSON.parse(text); said = j.message ?? j.error ?? ''; list = j.diagnostics; if (list || said) break; } catch { /* not this one */ }
  const problems = (list ?? []).map(String).map((d) => {
    const [head, ...more] = d.split('\n'), m = /^(?:\[\w+\] )?(?:rejected )?([a-z][a-z0-9_]*): (.*)$/.exec(head);
    const at = / at ([^\s:]+):(\d+):\d+/.exec(head) ?? /--> ([^\s:]+):(\d+)/.exec(d);
    const what = (m?.[2] ?? head).replace(/ at [^\s:]+:\d+:\d+.*$/, '').replace(/ \([\w.:/]+\)$/, '');
    const help = more.filter((l) => /^\s*=?\s*(help|hint|fix|note)\b/i.test(l)).map((l) => l.trim().replace(/^=\s*/, ''));
    const depth = /nesting exceeds maximum resolve depth/i.test(d) ? DEPTH_FIX : null;
    const fix = [...help, depth ?? fixFor(m?.[1])].filter(Boolean).join('. ');
    const near = more.map((l) => /^\s*\d+\s*\|\s?(.*)$/.exec(l)?.[1]?.trim()).find(Boolean);
    return { ...(at && { where: `${short(game, at[1])}:${at[2]}` }), what: `${what}${near ? `, in: ${near}` : ''}`, ...(m && { code: m[1] }), fix: fix ? fix[0].toUpperCase() + fix.slice(1) : 'Read the message; `orc blood guide traps` explains the common ones.' };
  });
  if (!problems.length && r.code !== 0) {
    const tail = (said || r.err || r.out).trim().split('\n').slice(-6).join('\n').slice(0, 1200);
    problems.push({ what: `Blood stopped: ${tail}`, fix: /nesting exceeds maximum resolve depth/i.test(tail) ? DEPTH_FIX : 'Read its message. If it speaks of a missing tool, run: orc doctor' });
  }
  return causesFirst(problems);
}

/** Some of the engine's packages use one of Blood's own, which is fetched once for all games of a computer. package.lock
 *  names it with its sum. After that no network is needed. */
export async function bringPackages(game) {
  if (!fs.existsSync(path.join(game, 'package.lock'))) return;
  if ((await runBlood(['pkg', 'fetch', '--offline'], { cwd: game })).code === 0) return;
  // All games share the place it goes to, so two of them don't fetch at once.
  const r = await inLine(HOME, 'fetching packages', async () => {
    const there = await runBlood(['pkg', 'fetch', '--offline'], { cwd: game });
    if (there.code === 0) return there;
    tell('fetching what package.lock names, once for this computer');
    return runBlood(['pkg', 'fetch'], { cwd: game });
  });
  if (r.code !== 0 && !systemGit()) throw stopped(NO_GIT, bringsGit(), 'package.lock');
  if (r.code !== 0) throw stopped(`what package.lock names can't be fetched: ${(r.err || r.out).trim().split('\n').at(-1)}`, 'Check the network and run the same command again. It is needed only this once.', 'package.lock');
}

/** Builds the browser's module. { module, bytes, problems }; `module` is missing when it didn't work. */
export async function build(game) {
  const file = built(game), next = `${file}.new`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  removeFile(next);
  await bringPackages(game);
  const r = await runBlood(['--json', '--all-errors', 'build', 'game', '--release', '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '-o', next], { cwd: game, wasm: true });
  if (r.code !== 0 || !fs.existsSync(next)) return { problems: fromBlood(game, { ...r, code: r.code || 1 }) };
  move(next, file);
  const bytes = fs.readFileSync(file), module = new WebAssembly.Module(bytes);
  const wrong = lacks(module).map((w) => ({ ...w, where: 'game/web.blood' }));
  return wrong.length ? { problems: wrong, bytes } : { module, bytes, problems: [] };
}

/** Every file a game may ask for: its name to the place where it lies. Its own are in assets/. Those whose name begins with
 *  engine/ are the engine's pictures of surfaces, from the game's copy of the engine; on the web both lie below assets/. */
const SURFACES = 'engine/plain/surfaces';
export const assetsOf = (game) => new Map([
  ...filesIn(path.join(game, 'assets')).filter((f) => !f.startsWith('engine/')).map((f) => [f, path.join(game, 'assets', f)]),
  ...filesIn(path.join(game, SURFACES)).filter((f) => /\.(glb|png|jpe?g)$/.test(f)).map((f) => [`engine/surfaces/${f}`, path.join(game, SURFACES, f)]),
]);

/** The line that names a game's own page module, if it has one. */
export const ownPage = (names) => {
  const logo = ['svg', 'webp', 'png'].map((e) => `page/logo.${e}`).find((n) => names.includes(n));
  return (names.includes('page/page.js') ? '<meta name="orc-page" content="assets/page/page.js">\n' : '') + (logo ? `<meta name="orc-logo" content="assets/${logo}">\n` : '');
};

/** The page of a game with its name and the size of each file that it will load: { 'game.wasm': bytes, 'assets/..': bytes }. */
/** `pages`: the sites that the game listens to. */
export function pageOf(page, name, sizes, more = '', pages = []) {
  const html = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const out = page.replace(/<title>[^<]*<\/title>/, () => `<title>${html(name)}</title>\n${more}${pages.length ? `<meta name="orc-listens" content="${html(pages.join(' '))}">\n` : ''}${ownPage(Object.keys(sizes).map((n) => n.slice(7)))}<script type="application/json" id="orc-files">${JSON.stringify(sizes).replaceAll('<', '\\u003c')}</script>`);
  if (out === page) throw stopped('the page has no title to write the game\'s name into', 'This is a fault of orc. Please report it.');
  return out;
}
export const sizesOf = (game, wasm) => ({ 'game.wasm': wasm.length, ...Object.fromEntries([...assetsOf(game)].map(([f, at]) => [`assets/${f}`, fs.statSync(at, { throwIfNoEntry: false })?.size ?? 0])) });

/** Reads what the game asks for. Capitals count here, also on a Mac, because they do on the web. */
export function reader(game) {
  const names = assetsOf(game);
  const missing = [];
  return {
    missing,
    names,
    read(name) {
      if (names.has(name)) return new Uint8Array(fs.readFileSync(names.get(name)));
      if (!missing.includes(name)) missing.push(name);
      return null;
    },
    problems() {
      return missing.map((name) => {
        if (name.startsWith('engine/')) { const all = [...names.keys()].filter((n) => n.startsWith('engine/')); return { where: `assets/${name}`, what: 'names that begin with engine/ are the engine\'s own, and it has no such file', fix: all.length ? `It has: ${all.slice(0, 12).join(', ')}${all.length > 12 ? `, and ${all.length - 12} more` : ''}.` : 'This engine brings none. Give a file of your own another name.' }; }
        // One of the folders on the way may be the link, and not the file itself.
        const parts = ['assets', ...name.split('/')], link = parts.some((_, i) => fs.lstatSync(path.join(game, ...parts.slice(0, i + 1)), { throwIfNoEntry: false })?.isSymbolicLink());
        if (link) return { where: `assets/${name}`, what: 'the game asks for this file, and it lies behind a link', fix: 'Put the file itself there. Links are not followed, because what they lead to is not a part of the game.' };
        if (name.startsWith('assets/') && names.has(name.slice(7))) return { where: name, what: 'the game asks for it as if there were a second folder assets/ in assets/', fix: `Names begin below assets/: write "${name.slice(7)}".` };
        const near = [...names.keys()].find((n) => n.toLowerCase() === name.toLowerCase()) ?? [...names.keys()].find((n) => path.posix.basename(n) === path.posix.basename(name));
        return { where: `assets/${name}`, what: 'the game asks for this file, and it is not there', fix: near ? `There is assets/${near}. Give both the same name.` : 'Put the file there, or take its name out of the game.' };
      });
    },
  };
}

/** An error of a game in our form. */
export const asProblem = (e, where) => ({ what: e.message, fix: e.fix ?? 'Look at what the game does there.', ...(where && { where }) });
export const isGameError = (e) => e?.name === 'GameError';

export const newGame = (module, play) => new Game(module, { seed: play.seed, level: play.level });
export const sum = (bytes, letters) => crypto.createHash('sha256').update(bytes, letters).digest('hex');
