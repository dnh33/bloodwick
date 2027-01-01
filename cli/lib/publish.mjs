// orc publish: the finished game as a plain folder that any web host takes, with the page of licences, and tried once as a
// visitor finds it. It puts nothing online: that is the user's own step.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { Game, laterFiles } from '../web/game.js';
import { CLI } from './browser.mjs';
import { judge } from './check.mjs';
import { inLine } from './line.mjs';
import { remove, removeFile } from './move.mjs';
import { NOBODY } from './new.mjs';
import { oneFile, SIGN } from './onefile.mjs';
import { namedIn, pack } from './pack.mjs';
import { assetsOf, filesIn, findGame, pageOf, short, sizesOf } from './project.mjs';
import { options, stopped } from './say.mjs';
import { uncredited, WHOSE } from './credits.mjs';
import { unjudged } from './verdict.mjs';
import { BLOOD, folderOf } from './tools.mjs';
import { visit } from './visit.mjs';

export const help = `orc publish [--out FOLDER] [--no-pack] [--json]
orc publish --one-file [--out FILE.html]     the whole game as one page: publish.html
  Checks the game (all of orc check), puts it into the folder publish/ as plain files, and opens it once like a visitor who
  has never been there. A game with a fault is not published.
  In the folder: the page, the game, its assets, and licences.html with everybody whose work is in it. Write into
  CREDITS.md in the game's folder who made the game and what in assets/ is by others: it comes first on that page.
  Every sound, model, picture and font in assets/ needs a line there, or the game isn't published. One form is read, for a
  file or for a folder below assets/:  - assets/rain.wav: WHO MADE IT, LICENCE
  Every model in assets/ needs a verdict by orc judge, or a new game isn't published. A game from before orc judge is, and
  its models without one are listed, the worst first.
  Nothing is put online. Upload what is in the folder to any web host that has https, for example Vercel, Netlify or
  GitHub Pages; no special settings are needed.
  Models and sounds in the folder are packed: hosts send them as they are, so what several of them have in common is kept
  once, in packed/, and all is gzipped. The page puts every file together again, to the byte, before the game sees it.
  --no-pack    the files as they are in assets/, for example to look into them or to serve them to something else
  --one-file   everything in one .html, the licences too: it opens by a double click, without a web host, and can be shown inside
               another page. Where that page may not hold the mouse, moving it over the picture turns the view. The folder is
               better for a game of its own on the web: its pieces load one by one and are kept.`;

const html = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const MB = (n) => `${(n / 1e6).toFixed(n < 1e6 ? 2 : 1)} MB`;

/** The page of licences. `parts`: [title, text]. The notices stay word for word, with the addresses in them: tools/files.json
 *  names each one that may stand here. */
const licences = (name, parts) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Licences of ${html(name)}</title>
<style>:root { color-scheme: light dark; } body { max-width: 80ch; margin: 0 auto; padding: 24px 16px; font: 16px/1.5 system-ui, sans-serif; } pre { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; }</style>
<h1>Licences of ${html(name)}</h1>
<p><a href="./">Back to the game</a></p>
<nav><ul>
${parts.map(([title], i) => `<li><a href="#part${i}">${html(title)}</a></li>`).join('\n')}
</ul></nav>
${parts.map(([title, text], i) => `<h2 id="part${i}">${html(title)}</h2>\n<pre>${html(text.trim())}</pre>`).join('\n')}
</html>
`;

function writeFolder(game, to, bytes, about) {
  const put = (f, b) => { fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true }); fs.writeFileSync(path.join(to, f), b); }, web = path.join(CLI, 'web'), hints = [];
  const named = pageOf(fs.readFileSync(path.join(web, 'index.html'), 'utf8'), about.name, sizesOf(game, bytes), '<link rel="license" href="licences.html">\n<link rel="icon" href="data:,">\n', about.pages ?? []);
  for (const f of filesIn(web)) if (f !== 'index.html') put(f, fs.readFileSync(path.join(web, f)));
  put('index.html', named);
  put('game.wasm', bytes);
  // All of the engine's surfaces, too: which of them a later level wants, nobody here can know, and a visitor loads only what is asked for.
  for (const [f, at] of assetsOf(game)) put(`assets/${f}`, fs.readFileSync(at));
  const assets = filesIn(path.join(game, 'assets'));

  const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } }, credits = read(path.join(game, 'CREDITS.md')), engine = (f) => {
    // The page comes from this orc and the packages from the game's own copy: where the two differ, both count.
    const [ours, theirs] = [read(path.join(CLI, '..', f)), read(path.join(game, 'engine', f))];
    return ours && theirs && ours !== theirs ? `${ours}\n\n--- As it came with the game's copy of the engine ---\n\n${theirs}` : ours ?? theirs;
  }, blood = (f) => read(path.join(folderOf('blood'), f)), parts = [];
  if (credits) parts.push([`${about.name}: who made it`, credits]);
  if (credits?.includes(NOBODY)) hints.push({ where: 'CREDITS.md', what: 'it doesn\'t say yet who made the game', fix: 'Write the name you want to be known by, or that you want none, and name every file in assets/ that is by others.' });
  if (!credits) hints.push({ where: 'CREDITS.md', what: `nobody says who made the game${assets.length ? ` and its ${assets.length} files in assets/` : ''}`, fix: 'Write it into CREDITS.md in the game\'s folder, with the licence of everything that is by others. It comes first on the page of licences.' });
  const own = [['The engine, ORC BLOOD: MIT or Apache 2.0, as you like. MIT', engine('LICENSE-MIT')], ['The engine: Apache 2.0', engine('LICENSE-APACHE')], ['What the engine has from others', engine('THIRD-PARTY-NOTICES.md')], [`Blood ${BLOOD}, the language, whose library is in the game: MIT`, blood('LICENSE')], ['What Blood has from others', blood('THIRD-PARTY-NOTICES.md')], ['Unicode\'s tables, in Blood\'s library', blood('UNICODE-LICENSE.txt')]];
  for (const [title, text] of own) { if (!text) throw stopped(`the licence for "${title}" is not to be found`, 'Bring engine/ back from Git, or run: orc doctor --install --again'); parts.push([title, text]); }
  // Packages that Blood fetched. Its own are in its repository and under its licence, above.
  const others = [...(read(path.join(game, 'package.lock')) ?? '').matchAll(/name: "([^"]+)"\s+url: "([^"]+)"/g)].filter((m) => m[2] !== 'https://github.com/anomalyco/blood.git');
  if (others.length) hints.push({ where: 'package.lock', what: `packages of others are in the game: ${others.map((m) => `${m[1]} (${m[2]})`).join(', ')}`, fix: 'Look their licences up and put them into CREDITS.md.' });
  put('licences.html', licences(about.name, parts));
  return hints;
}

// Names of people are in every script, and a letter beyond ASCII is two or more signs here: see readable.
const PRIVATE = [
  ['the name of a folder on somebody\'s computer', /(?<![\w.-])(?:\/home|\/users|[a-z]:[\\/]{1,2}users)[\\/]{1,2}[\w.\u0080-\uffff-]{2,}/i],
  ['a private key', /-----BEGIN [A-Z ]{0,40}PRIVATE KEY/],
  ['a key to some service', /gh[pousr]_[A-Za-z0-9]{20}|github_pat_[A-Za-z0-9_]{20}|npm_[A-Za-z0-9]{36}|xox[abeoprs]-[A-Za-z0-9-]{10}|AIza[A-Za-z0-9_-]{30}|(?<![A-Za-z0-9])(?:AKIA|ASIA)[0-9A-Z]{16}|(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{20}/],
];
const MAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/i;
/** What can be read in a file: its bytes as text, letters of two bytes, the packed words inside a PNG, and what is packed whole.
 *  It throws when it can't open such a one, or not all of it: then nobody knows what is in there. */
function readable(b, most, deep = 0) {
  const out = [b.toString('latin1'), b.toString('utf16le'), b.subarray(1).toString('utf16le')], open = (x) => zlib.inflateSync(x, { maxOutputLength: most }).toString('latin1');
  if (b.length > 8 && b.readUInt32BE(0) === 0x89504e47) for (let at = 8; at + 12 <= b.length;) {
    const long = b.readUInt32BE(at), kind = b.toString('latin1', at + 4, at + 8), data = b.subarray(at + 8, at + 8 + long), zero = data.indexOf(0);
    if (kind === 'zTXt') out.push(open(data.subarray(zero + 2)));
    if (kind === 'iTXt' && data[zero + 1] === 1) out.push(open(data.subarray(data.indexOf(0, data.indexOf(0, zero + 3) + 1) + 1)));
    if (kind === 'IEND') break;
    at += 12 + long;
  }
  if (b[0] === 0x1f && b[1] === 0x8b && b[2] === 8) { if (deep > 3) throw Error('packed too often'); out.push(...readable(zlib.gunzipSync(b, { maxOutputLength: most }), most, deep + 1)); }
  return out;
}
/** Nothing of this computer goes along: folders of whoever made it, keys. It says where, and never repeats what.
 *  `most`: so many bytes a packed file may have when it is unpacked. Longer texts Node can't hold. */
export function privacy(folder, most = 1 << 29) {
  const problems = [], hints = [], home = os.homedir();
  for (const f of filesIn(folder)) {
    let texts;
    try { texts = readable(fs.readFileSync(path.join(folder, f)), most); } catch { problems.push({ where: f, what: 'orc can\'t look into all of it, so nobody knows whether something private is in it', fix: `Make it smaller: unpacked, a file may have ${Math.floor(most / 1e6)} MB here. If it is packed with gzip, look whether it is whole, or put it there unpacked.` }); continue; }
    for (const [what, re] of PRIVATE) if (texts.some((t) => re.test(t) || (re === PRIVATE[0][1] && home.length > 4 && t.includes(home)))) problems.push({ where: f, what: `${what} stands in it`, fix: 'Everybody who plays could read it. Take it out of the game, or export the file anew without it.' });
    // On the page of licences addresses belong to the notices.
    if (f !== 'licences.html' && MAIL.test(texts[0]) && !/\.(png|jpe?g|glb|wav|mp3|wasm|ttf|woff2?)$/i.test(f)) hints.push({ where: f, what: 'there is a mail address in it', fix: 'Everybody who plays can read it. Take it out.' });
  }
  return { problems, hints };
}

/** Puts the new files in place and takes away those that orc wrote the last time and that are gone now. What somebody else
 *  put there stays: a CNAME, a .git folder. index.html comes last, so that a half-copied game is never opened. */
function bringOver(stage, to, files, record) {
  let before = {};
  try { before = JSON.parse(fs.readFileSync(record, 'utf8')); } catch { /* the first time */ }
  const old = before.folder === to ? before.files : [];
  for (const f of old) if (!files.includes(f)) removeFile(path.join(to, f));
  for (const f of [...files.filter((x) => x !== 'index.html'), 'index.html']) { fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true }); fs.copyFileSync(path.join(stage, f), path.join(to, f)); }
  fs.writeFileSync(record, JSON.stringify({ folder: to, files }));
  remove(stage);
  return fs.readdirSync(to, { withFileTypes: true }).map((e) => e.name).filter((f) => !files.some((x) => x === f || x.startsWith(`${f}/`)));
}

/** What a visitor waits for, and what comes while somebody plays: `later` are the files of the parts in `about`, and of those the page did wait for what the first
 *  picture shows. `has`: the pieces in packed/ that each file is put together from; one comes later if only later files have it. Each is { bytes, files }. */
export function parted(seen, files, later = [], has = {}) {
  const size = (f) => files.find((x) => x.file === f)?.bytes ?? 0, sum = (list) => list.reduce((n, f) => n + size(f), 0);
  const own = [...new Set(later)].map((f) => `assets/${f}`).filter((f) => !seen.first?.includes(f));
  const pieces = (names) => names.flatMap((f) => (has[f] ?? []).map((id) => `packed/${id}`)), at_first = new Set(pieces(Object.keys(has).filter((f) => !own.includes(f))));
  const after = [...own, ...new Set(pieces(own).filter((p) => !at_first.has(p)))];
  return { visited: { bytes: seen.bytes - sum(after.filter((f) => seen.asked.includes(f))), files: seen.asked.filter((f) => !after.includes(f)) }, later: { bytes: sum(after), files: after } };
}

export async function publish(argv) {
  const { named, plain } = options(argv, { out: true, 'one-file': false, 'no-pack': false }), one = named['one-file'];
  if (plain.length) throw stopped(`publish takes no "${plain[0]}"`, 'Another folder: orc publish --out FOLDER');
  const game = findGame(), to = path.resolve(named.out ?? path.join(game, one ? 'publish.html' : 'publish')), stage = path.join(game, '.orc/publish'), record = path.join(game, '.orc/published.json');
  const inside = path.relative(game, to).split(path.sep), name = named.out ?? (one ? 'publish.html' : 'publish/'), another = 'Name another one with --out, or leave --out away.';
  if (inside.every((p) => p === '..' || p === '')) throw stopped(`${name} is the game's own folder, or one around it`, another);
  if (inside[0] !== '..' && !path.isAbsolute(inside[0]) && (inside[0].startsWith('.') || ['game', 'engine', 'assets', 'plays'].includes(inside[0].toLowerCase()))) throw stopped(`${name} is a part of the game itself`, another);
  const there = fs.lstatSync(to, { throwIfNoEntry: false });
  if (there?.isSymbolicLink()) throw stopped(`${name} is a link to somewhere else`, `Name the ${one ? 'file' : 'folder'} itself.`);
  if (one) {
    if (!/\.html?$/i.test(to)) throw stopped(`${name} is no name for a page`, 'With --one-file, --out names the file: --out my-game.html');
    if (there && !(there.isFile() && fs.readFileSync(to, 'utf8').slice(0, 2000).includes(SIGN))) throw stopped(`${name} is there and isn't a page that orc publish --one-file wrote`, 'Name another file with --out, or clear it yourself.');
  }
  // Only a folder of our own is written into.
  if (!one && there && (!there.isDirectory() || (fs.readdirSync(to).length && !['index.html', 'game.wasm', 'licences.html'].every((f) => fs.existsSync(path.join(to, f)))))) throw stopped(`${name} is there and holds something else`, 'Name another folder with --out, or clear it yourself.');
  return inLine(game, 'orc publish', async () => {
    const { answer, made, asked } = await judge(game, false);
    if (answer.verdict !== 'pass') return { ...answer, lines: [...answer.lines, 'Nothing was published: first the game has to be without a fault.'] };
    const { about, sounds } = new Game(made.module), whose = uncredited(game);
    if (whose.length) return { ...answer, verdict: 'fail', problems: whose, lines: [...answer.lines, 'Nothing was published: first CREDITS.md has to say whose the files in assets/ are.'] };
    // A game from before orc judge has no list of its starter's models: there it is only told, for it was good enough to go online until now.
    let born;
    try { born = JSON.parse(fs.readFileSync(path.join(game, 'engine/sums.json'), 'utf8')).models; } catch { /* then it is an old one */ }
    const { left, starters } = unjudged(game, born), unseen = left.map(({ file, why }) => ({ where: `assets/${file}`, what: `it has no verdict: ${why}`, fix: `Run: orc judge ${file.replace(/\.glb$/i, '')} --ask. engine/docs/models.md, "Beside the real thing"` }));
    const notes = starters.length ? [`${starters.length} of the starter's own models are still in assets/, and nobody judged them for this game: ${starters.slice(0, 8).join(', ')}${starters.length > 8 ? ', ..' : ''}`] : [];
    if (born && left.length) return { ...answer, verdict: 'fail', problems: unseen, unjudged: left.map((l) => l.file), lines: [...answer.lines, ...notes, `Nothing was published: ${left.length} model${left.length > 1 ? 's have' : ' has'} not passed orc judge, the worst first.`] };
    remove(stage);
    const hints = [...(answer.hints ?? []), ...unseen, ...writeFolder(game, stage, made.bytes, about)], sizes = () => filesIn(stage).map((f) => ({ file: f, bytes: fs.statSync(path.join(stage, f)).size }));
    // What is private is looked for before anything is packed: then nobody could read it any more.
    const own = privacy(stage), { problems } = own;
    hints.push(...own.hints);
    // In one file everything is packed by its own way, below.
    let packed = null;
    if (!one && !named['no-pack'] && !problems.length) {
      packed = pack(stage, filesIn(stage).filter((f) => f.startsWith('assets/')));
      const page = path.join(stage, 'index.html');
      if (packed.before) fs.writeFileSync(page, namedIn(fs.readFileSync(page, 'utf8'), packed.list));
    }
    const files = sizes(), total = files.reduce((n, f) => n + f.bytes, 0);
    const keys = about.actions.flatMap((a) => a.keys.slice(0, 1)).slice(0, 8), more = [...notes, ...(files.some((f) => /^assets\/(?!engine\/)/.test(f.file) && WHOSE.test(f.file)) ? ['whether what CREDITS.md says of the files in assets/ is true, and whether their licences allow this game'] : [])];
    if (one) {
      // What is private is looked for above, in the folder: packed into the page nobody could read it any more.
      const alone = path.join(game, '.orc/one-file'), page = path.join(alone, 'index.html'), lines = [...answer.lines];
      let bytes = 0;
      const shown = named.out ?? short(game, to);
      try {
        if (!problems.length) {
          fs.mkdirSync(alone, { recursive: true });
          // Here everybody loads everything. So of the engine's surfaces only those come along that the game is known to want.
          const surfaces = files.map((f) => f.file.replace(/^assets\//, '')).filter((f) => f.startsWith('engine/'));
          if (surfaces.some((f) => !asked.has(f))) for (const f of (await visit(stage, keys)).asked) asked.add(f.replace(/^assets\//, ''));
          const none = surfaces.filter((f) => !asked.has(f));
          for (const f of none) removeFile(path.join(stage, 'assets', f));
          // Told only where the game may want one: its code names it, or puts names together, or a model of its own is made of something with such a name.
          const code = filesIn(game).filter((f) => f.endsWith('.blood') && !f.startsWith('engine/')).map((f) => fs.readFileSync(path.join(game, f), 'utf8')).join('\n');
          const maybe = files.some((f) => /\.(glb|gltf)$/i.test(f.file) && !f.file.startsWith('assets/engine/')) || /surfaces\/|from_name|materials/.test(code), known = (f) => path.basename(f, path.extname(f));
          const missed = none.filter((f) => maybe || new RegExp(`\\b${known(f)}\\b`, 'i').test(code));
          if (missed.length) hints.push({ where: shown, what: `${missed.length} of the engine's surfaces are left out, because neither the first visit nor a kept play wanted them: ${missed.map(known).join(', ')}`, fix: 'If a later level uses one, keep a play that gets there: orc check plays it, and then it comes along. Without it the plain pattern is shown.' });
          fs.writeFileSync(page, oneFile(stage));
          problems.push(...(await visit(alone, keys, [], 'index.html')).problems);
        }
        if (problems.length) return { verdict: 'fail', checks: answer.checks, problems, hints, lines: [...lines, 'Nothing was published.'] };
        bytes = fs.statSync(page).size;
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(page, to);
      } finally { for (const f of [stage, alone]) remove(f); }
      if (bytes > 16e6) hints.push({ where: shown, what: `it is ${MB(bytes)}, and all of it has to come before the game begins`, fix: 'Smaller pictures and models help most. Or use the folder: orc publish' });
      lines.push(`${shown}: the whole game in one file, ${MB(bytes)}; opened by itself, without a web host, it showed its first picture`, 'A double click opens it. Whose work is in it stands in it, too: put #licences behind its address.', 'Nothing is online yet.');
      return { verdict: 'pass', file: shown, name: about.name, bytes, checks: answer.checks, problems: [], hints, unchecked: [...answer.unchecked, ...more, 'the page or host that will show it: some allow no scripts inside a page'], lines };
    }
    for (const f of files) if (f.bytes > 25e6) hints.push({ where: f.file, what: `it is ${MB(f.bytes)}`, fix: 'Some hosts take no file over 25 MB. Make it smaller, or ask your host.' });
    const seen = problems.length ? null : await visit(stage, keys, sounds.filter((s) => s.file && (s.preload || !laterFiles(about).includes(s.file))).map((s) => `assets/${s.file}`));
    if (seen) problems.push(...seen.problems);
    const lines = [...answer.lines];
    if (problems.length) return { verdict: 'fail', checks: answer.checks, problems, hints, lines: [...lines, 'Nothing was published.'] };
    const kept = bringOver(stage, to, files.map((f) => f.file), record);
    const shown = named.out ?? short(game, to);
    if (kept.length) lines.push(`Left as they were, because orc didn't write them: ${kept.slice(0, 5).join(', ')}${kept.length > 5 ? `, and ${kept.length - 5} more` : ''}`);
    if (packed?.before) lines.push(`Packed: ${MB(packed.before)} of models and sounds are ${MB(packed.after)} in the folder, and the page puts them together again`);
    // Models that come while one plays are counted by themselves, also those that this short visit didn't get to.
    const { visited, later } = parted(seen, files, laterFiles(about), packed?.has), first = total - later.bytes, many = later.files.filter((f) => f.startsWith('assets/')).length;
    if (first > 30e6) hints.push({ where: 'the folder', what: `it is ${MB(total)}${later.bytes ? `, ${MB(first)} of it before the game begins` : ''}`, fix: 'Whoever plays has to wait for it. Smaller pictures and models help most, and what only a later place needs can come while one plays: .later in `about`.' });
    lines.push(`${shown}/: ${files.length} files, ${MB(total)}; a visitor's first visit asks for ${MB(visited.bytes)}, and the first picture was there`, ...(many ? [`${MB(later.bytes)} more in ${many} file${many > 1 ? 's' : ''} marked .later come${many > 1 ? '' : 's'} while somebody plays`] : []), 'Nothing is online yet. Upload what is in this folder to any web host with https, for example Vercel, Netlify or GitHub Pages; it needs no settings.');
    return { verdict: 'pass', folder: shown, name: about.name, files, bytes: total, ...(packed?.before && { packed: { before: packed.before, after: packed.after } }), ...(kept.length && { leftAlone: kept }), firstVisit: visited, ...(later.files.length && { later }), checks: answer.checks, problems: [], hints, unchecked: [...answer.unchecked, ...more, 'your web host itself: open the address once when it is there'], lines };
  });
}
