// orc check: is anything wrong that a program can find? Types, rules, files, shaders, and the plays that passed once.
// It ends with what it did not look at, because "ok" without that would be a lie.
import fs from 'node:fs';
import path from 'node:path';
import { Instance, STEPS, readAbout } from '../web/game.js';
import { asideState, setAside, unjudged } from './aside.mjs';
import { uncredited } from './credits.mjs';
import { inLine } from './line.mjs';
import { engineFor } from './new.mjs';
import { badLines, kept, loadPlay, lostSaves } from './play.mjs';
import { bringPackages, build, filesIn, findGame, fromBlood, isGameError, short, sum } from './project.mjs';
import { strangers } from './names.mjs';
import { runPlay } from './run.mjs';
import { options, stopped } from './say.mjs';
import { emptiness } from './see.mjs';
import { heardOf } from './sound.mjs';
import { Stage } from './stage.mjs';
import { BLOOD, runBlood, systemClang } from './tools.mjs';
import { VERSION, changesSince, engine as thisEngine, named as versionOf, newer, stands } from './version.mjs';

export const help = `orc check [--quick | --tests] [--json]
  Looks at everything a program can judge, and says for each mistake what it is, where it is and what to do:
  types, the rules of a game's folder, files, shaders, sounds, the game's own unit tests, and every play that passed once.
  A LOOK for shader maths that an iPhone or a Mac may work out differently: a smoothstep with its edges the wrong way round, pow or
  sqrt of what can fall below 0. In a game with figures also a LOOK for a clip or joint that none of them has, where its name stands plainly in a call.
  --quick   only types, rules and those names, in a second or two. The rest is then named as not checked.
  --tests   only types, rules, those names and the game's own unit tests: for tuning numbers. The rest is named, too.`;

/** What in engine/ isn't as it came, by its record. An open patch counts only with exactly its own sum, and with `folders`
 *  what lies beside them is the game's own. */
export function faults(game, { files = {}, folders = null, patches = [] }) {
  const here = new Set(filesIn(path.join(game, 'engine')).filter((f) => !folders || Object.hasOwn(files, f) || folders.some((d) => f.startsWith(`${d}/`)) || patches.some((p) => p.file === f)));
  const again = 'Bring it back from Git. What your game needs differently belongs into game/.', out = [], ends = [], want = new Map([...Object.entries(files), ...patches.map((p) => [p.file, p.sha256])]);
  for (const [f, s] of want) {
    const there = here.delete(f);
    if (s === null) { if (there) out.push({ where: `engine/${f}`, what: 'an open patch took this file away, and it is there', fix: 'Take it away again, or take the patch out of engine/sums.json.' }); } else if (!there) out.push({ where: `engine/${f}`, what: 'this file of the engine is gone', fix: again });
    else if (sum(fs.readFileSync(path.join(game, 'engine', f))) !== s) if (sum(fs.readFileSync(path.join(game, 'engine', f), 'latin1').replaceAll('\r\n', '\n'), 'latin1') === s) ends.push(f); else out.push({ where: `engine/${f}`, what: 'the engine\'s copy was changed by hand', fix: again });
  }
  if (ends.length) out.push({ where: ends.length === 1 ? `engine/${ends[0]}` : 'engine', what: `Git changed the ends of the lines in ${ends.length === 1 ? 'this file' : `${ends.length} files`} of the engine, as it does on Windows`, fix: 'Write the line "/engine/** -text" into .gitattributes in the game\'s folder. Then move the folder engine to .orc/engine-before and bring it back: git checkout -- engine. If something in it was changed or is your own, it lies in .orc/engine-before: copy only that back.' });
  here.delete('sums.json');
  for (const f of here) out.push({ where: `engine/${f}`, what: 'this file is not the engine\'s', fix: 'Move it into game/.' });
  return out;
}
/** How the engine in a game stands to this orc: { how, changed, added, gone, engine }. `how` is 'same', 'older', 'newer' or
 *  'unknown'; the lists name the files that this orc would bring, bring anew or take away; `engine` is what it would bring. */
export function fits(game, had) {
  const engine = engineFor(game), now = new Map([...engine.files].map(([f, bytes]) => [f, sum(bytes)]).sort(([a], [b]) => (a < b ? -1 : 1))), was = had.files ?? {};
  const changed = [...now].filter(([f, s]) => Object.hasOwn(was, f) && was[f] !== s).map(([f]) => f), added = [...now.keys()].filter((f) => !Object.hasOwn(was, f)), gone = Object.keys(was).filter((f) => !now.has(f));
  const how = stands(had);      // a newer one with the same files still has newer rules, and may ask for another Blood
  return { how: how !== 'newer' && !(changed.length + added.length + gone.length) ? 'same' : how, changed, added, gone, engine };
}
/** The version of the game's engine in words, and a LOOK when it and this orc may not go together. */
function versions(game, had, byHand) {
  const its = `ORC BLOOD ${versionOf(had)}${byHand ? ', changed by hand since' : ''}`, mine = `this orc is ${versionOf(thisEngine())}`, SEE = 'Run: orc upgrade. It only shows what would change, and what the game has to change.';
  if (had.folders || had.patches?.length) return { how: 'unknown', what: `${its}${had.patches?.length ? `, with ${had.patches.length} open ${had.patches.length === 1 ? 'patch' : 'patches'}` : ''}. The game's own script brings it, not orc upgrade` };
  let fit;
  try { fit = fits(game, had); } catch (e) { if (e.name !== 'Stopped') throw e; return { how: 'unknown', what: its, hint: { where: 'engine', what: `${its}; ${mine}, and it doesn't go with this game any more: ${e.message}`, fix: SEE } }; }
  const { how } = fit, many = fit.changed.length + fit.added.length + fit.gone.length, breaks = changesSince(had.version).filter((c) => c.breaks);
  if (how === 'same') return { how, what: byHand ? its : `${its}, the same files as in this orc` };
  if (how === 'newer') return { how, what: its, hint: { where: 'engine', what: `the game has ${its}, and ${mine}, which is older`, fix: newer() } };
  if (how === 'unknown') return { how, what: its, hint: { where: 'engine', what: `the game has ${its}, and ${mine}: ${many} files differ, and nobody can say which is newer`, fix: newer() } };
  const what = `${its}. ${mine[0].toUpperCase()}${mine.slice(1)} and would change ${many} of its files: orc upgrade shows them`;
  return { how, what, ...(breaks.length && { hint: { where: 'engine', what: `${mine}, newer than the game's engine, and what it brings breaks something in games`, fix: SEE } }) };
}

/** The rules that need no compiler. */
export function rules(game, quick = false) {
  const problems = [], notes = [], read = (f) => { try { return fs.readFileSync(path.join(game, f), 'utf8'); } catch { return null; } };
  const wrong = (where, what, fix) => problems.push({ where, what, fix });
  const pin = /toolchain:\s*"([^"]*)"/.exec((read('workspace.blood') ?? '').replace(/\/\/.*$/gm, ''))?.[1];
  let sums = null, fit = null;
  try { sums = JSON.parse(read('engine/sums.json') ?? 'null'); } catch { wrong('engine/sums.json', 'it can\'t be read', 'Bring it back from Git, or copy engine/ from a game that `orc new` just made.'); }
  const hand = sums ? faults(game, sums) : [];
  if (sums) fit = versions(game, sums, hand.length > 0);
  if (pin && pin !== BLOOD && fit && fit.how !== 'unknown') wrong('workspace.blood', `it asks for Blood ${pin}, and this orc works with ${BLOOD}`, fit.how === 'newer' ? newer() : 'Both change together with the engine: orc upgrade shows how.');
  else if (pin !== BLOOD) wrong('workspace.blood', pin ? `it asks for Blood ${pin}, and this engine is made for ${BLOOD}` : 'it does not say which Blood', `Write: toolchain: "${BLOOD}"`);
  const manifest = (read('game/package.blood') ?? '').replace(/\/\/.*$/gm, '');
  if (!/caps:\s*\[\s*\]/.test(manifest)) wrong('game/package.blood', 'the game may reach for files, a clock or the network, and in the browser there is nobody to answer', 'Write: caps: []');
  if (!/name:\s*"game"/.test(manifest)) wrong('game/package.blood', 'the package has another name', 'Write: name: "game". orc builds the package of that name.');

  if (fs.lstatSync(path.join(game, 'assets/engine'), { throwIfNoEntry: false })) wrong('assets/engine', 'names that begin with engine/ are the engine\'s own, so nobody would ever get what lies there', 'Give the folder another name, here and in the game.');

  if (sums) problems.push(...hand);
  else if (!problems.some((p) => p.where === 'engine/sums.json') && fs.existsSync(path.join(game, 'engine'))) notes.push('whether engine/ was changed by hand: it has no sums.json');
  if (quick && unjudged(game)) notes.push('what the last upgrade was to check: it was ended before that was done. A whole orc check does the same. The engine from before comes back with: orc upgrade --back');
  return { problems, notes, fit };
}

/** Reads the plays: those that passed once and are still there, and what is wrong with any of them. */
function plays(game) {
  const list = kept(game), problems = [], notes = [], good = [];
  const all = filesIn(path.join(game, 'plays')).filter((f) => f.endsWith('.play')).map((f) => `plays/${f}`);
  for (const name of Object.keys(list)) if (!all.includes(name)) problems.push({ where: name, what: 'this play passed once, and now the file is gone', fix: `Bring it back. If the game is meant to be different now: orc play --forget ${name}` });
  for (const name of all) {
    const p = loadPlay(game, path.join(game, name));
    if (p.wrong.length) problems.push(...badLines(p));
    else if (!(name in list)) notes.push(`${name}: it never passed yet. Run: orc play ${name}`);
    else { good.push(p); if (sum(p.text) !== list[name]) notes.push(`whether ${name} still asks for the same: it was changed since it passed`); }
  }
  if (!good.some((p) => p.orders.some((o) => o.name === 'state' && o.op === '=' && o.value === 'won'))) notes.push('whether the game can be won: no kept play expects state = won');
  if (!good.some((p) => p.orders.some((o) => o.name === 'state' && o.op === '=' && o.value === 'lost'))) notes.push('whether the game can be lost: no kept play expects state = lost');
  return { good, problems, notes };
}

/** Runs `work` for each, `wide` at a time, and keeps their order. */
async function some(list, wide, work) {
  const out = [], next = list.entries();
  await Promise.all(Array.from({ length: Math.min(wide, list.length) }, async () => { for (const [i, x] of next) out[i] = await work(x); }));
  return out;
}

/** Two pictures, at the beginning and after a second, for the errors of shaders and card. */
async function pictures(game, bytes) {
  const stage = await Stage.open(game, bytes, { width: 640, height: 360 });
  try {
    const empty = [];
    let drawn = null;
    for (const n of [0, STEPS]) {
      if (!stage.stands || !await stage.do('go', n)) break;      // also 0 steps: files come before the first picture
      const seen = await stage.do('draw');
      if (!seen) break;
      drawn = seen.drawn;
      const e = emptiness(seen, await stage.colours(await stage.bare()));
      if (e) empty.push({ where: n ? 'the picture after 1s' : 'the first picture', ...e });
    }
    const problems = await stage.problems(), shaky = problems.length || !stage.stands ? [] : await stage.shaky();
    // A broken shader leaves an empty picture too: then the shader is what to mend.
    return { problems: problems.length ? problems : empty, drawn, shaky };
  } finally { await stage.close(); }
}

/** Blood writes 1.5 as 1.50000000e+00, and nobody finds 999 in 9.99000000e+02: the same numbers as one writes them. */
export const plainNumbers = (text) => text.replace(/(?<![\w.])-?\d\.\d+e[+-]\d+(?!\w)/g, (n) => String(Number(n)));

async function unitTests(game) {
  const r = await runBlood(['--json', 'test', 'game'], { cwd: game });
  if (r.code === 0) return [];
  let choices = [];
  try { choices = JSON.parse(r.out).choices ?? []; } catch { /* then it did not come to testing */ }
  const failed = choices.filter((c) => c.refusal || !['Complete', undefined].includes(c.observation?.stop)).map((c) => {
    const said = (c.refusal || c.observation.detail || c.observation.stop).split('\nbacktrace:')[0].trim(), at = /\b([\w./-]+\.blood):(\d+)/.exec(said);
    return { ...(at && { where: `${at[1]}:${at[2]}` }), what: `the unit test "${c.name.replace(/^game\./, '')}" failed: ${plainNumbers(said.replace(/^blood (trap|failure): /, '').replace(/ in game:\S+/, '').replaceAll('\n', ', '))}`, fix: 'Either the game is wrong or the test expects the wrong thing.' };
  });
  return failed.length ? failed : fromBlood(game, r);
}

/** Everything orc check does, for whoever is in line for the game: { answer, made }. */
export async function judge(game, quick, onlyTests = false) {
  const { problems, notes, fit } = rules(game, quick || onlyTests), p = plays(game), checks = [], lines = [];
  problems.push(...p.problems);
  const add = (name, found, what) => { checks.push({ name, ok: !found.length, what }); lines.push(`${found.length ? 'WRONG  ' : 'ok     '}  ${name}: ${what}`); };
  add('rules', [...problems], 'the folder, the engine\'s copy, the plays can be read');
  if (fit) add('engine', [], fit.what);
  const names = strangers(game), { hints } = names, odd = hints.length;
  if (fit?.hint) hints.unshift(fit.hint);
  if (names.names && !odd) add('names', [], `${names.names} ${names.names === 1 ? 'name' : 'names'} of clips and joints, written plainly in the game's calls, ${names.names === 1 ? 'is' : 'are'} in its figures' files`);
  let made = null;
  const asked = new Set();      // the files that a play or the first pictures wanted
  const answer = (unchecked) => ({ made, asked, answer: { verdict: problems.length ? 'fail' : 'pass', checks, problems, ...(hints.length && { hints }), unchecked: [...unchecked, ...notes, ...p.notes], lines } });
  const never = ['how it looks and whether it is fun: look with orc see, and let somebody play', 'speed: everything here is drawn in software', 'other browsers than Chromium'];
  const rest = (why) => [`files, shaders, sounds, unit tests and ${p.good.length} kept plays: ${why}`, ...never];

  await bringPackages(game);
  const types = fromBlood(game, await runBlood(['--json', '--all-errors', 'check'], { cwd: game }));
  problems.push(...types);
  add('types', types, 'Blood\'s own check');
  if (quick) return answer(rest('left out by --quick'));
  if (types.length) return answer(rest('the game doesn\'t build yet'));
  // The unit tests run without the browser's module.
  const clang = systemClang() >= 16, tests = filesIn(path.join(game, 'game')).filter((f) => f.endsWith('.blood') && /^\s*test\s+"/m.test(fs.readFileSync(path.join(game, 'game', f), 'utf8')));
  const tested = (unit) => { problems.push(...unit); add('unit tests', unit, tests.map((f) => `game/${f}`).join(', ')); };
  if (onlyTests) {
    if (!tests.length) throw stopped('the game has no unit tests', 'Write one: test "NAME" { ... } in a file in game/. A unit test needs no picture and no browser.');
    if (!clang) throw stopped('the game\'s unit tests need clang 16 or newer, and this computer has none', 'Install clang. Everything else works without it: orc check');
    tested(await unitTests(game));
    return answer([`files, shaders, sounds and ${p.good.length} kept plays: left out by --tests`, ...never]);
  }
  made = await build(game);
  problems.push(...made.problems);
  add('build', made.problems, 'the browser\'s module and what it exports');
  if (!made.module) return answer(rest('the game doesn\'t build yet'));
  try { readAbout(new Instance(made.module)); } catch (e) {
    if (!isGameError(e)) throw e;
    problems.push({ where: 'orc_about', what: e.message, fix: e.fix });
    add('about', problems.slice(-1), 'its name, mouse and actions');
    return answer(rest('the game doesn\'t start with this about'));
  }

  let heard;
  try { heard = await heardOf(game, made.module); } catch (e) {
    if (!isGameError(e)) throw e;
    // Nothing that runs the game gets past this: said once is enough.
    problems.push({ where: 'the sounds', what: e.message, fix: e.fix });
    add('sounds', problems.slice(-1), 'their names');
    return answer(rest('the game doesn\'t start with such sounds'));
  }
  problems.push(...heard.problems);
  if (heard.list.length) add('sounds', heard.problems, 'each made or read once and measured: not empty, not clipped, no tick at an end');
  notes.push(...heard.unchecked, ...uncredited(game).map((u) => `whose a file is: in ${u.where} ${u.what}, and orc publish asks for it. ${u.fix}`));
  hints.push(...heard.hints.map((h) => ({ ...h, where: h.where.startsWith('assets/') ? h.where : `the sound ${h.where}` })));

  // These three don't touch each other's files, so they go side by side.
  const [ran, seen, unit] = await Promise.all([
    some(p.good, Math.max(1, Math.floor(Number(process.env.ORC_SIDE)) || 4), (one) => runPlay(game, made.module, one, { name: one.name })),
    pictures(game, made.bytes).catch((e) => { if (e.name !== 'Stopped') throw e; return { stop: e }; }),
    clang && tests.length ? unitTests(game) : null,
  ]);
  if (seen.stop) notes.push(`shaders and files: ${seen.stop.message}. ${seen.stop.fix}`);
  else { hints.push(...seen.shaky); problems.push(...seen.problems); add('picture', seen.problems, `shaders, files and the graphics card, at the start and after 1s${seen.drawn ? ` (${seen.drawn.triangles} triangles)` : ''}`); }
  if (unit) tested(unit); else notes.push(tests.length ? 'the game\'s unit tests: this computer has no clang 16 or newer' : 'unit tests: the game has none');
  // The same mistake shows in every play: say it once.
  const told = new Set(problems.map((x) => `${x.where} ${x.what}`));
  ran.forEach((r, i) => {
    for (const f of r.files ?? []) asked.add(f);
    if (r.saves?.lost.length && !hints.some((h) => h.where === 'saves')) hints.push({ where: 'saves', what: `after ${p.good[i].name}, not all that the game keeps comes back: ${r.saves.lost.join(', ')}`, fix: lostSaves(r.saves) });
    if (r.verdict === 'void') r.problems[0].what += ', and it is one of those that passed once';
    add(p.good[i].name, r.problems, `${r.steps} steps, ${r.judged.filter((j) => j.ok).length} of ${r.judged.length} expected`);
    for (const x of r.problems) { const key = `${x.where} ${x.what}`; if (!told.has(key)) problems.push(x); told.add(key); }
  });
  return answer(['shaders and errors that show only later in the game than the first second', ...never]);
}

export async function check(argv) {
  const { named, plain } = options(argv, { quick: false, tests: false });
  if (plain.length) throw stopped(`check takes no "${plain[0]}"`, 'Run it inside the game\'s folder: orc check');
  if (named.quick && named.tests) throw stopped('--quick and --tests don\'t go together', '--quick looks at types and rules, --tests at those and the unit tests.');
  const game = findGame();
  return inLine(game, 'orc check', async () => {
    const { answer } = await judge(game, named.quick, named.tests);
    // What an upgrade was ended before is done now.
    if (!named.quick && !named.tests && unjudged(game)) setAside(game, { ...asideState(game), state: answer.verdict === 'pass' ? 'done' : 'kept' });
    return answer;
  });
}
