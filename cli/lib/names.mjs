// The names of clips, joints and shapes that a game writes, held against those in its figures' files. The engine says it, too, but only when a call is
// reached: a clip for losing is asked for when somebody loses. This is no reader of Blood: it looks only at calls whose name is one plain text in the
// same line, and passes over everything else in silence. A miss costs little, and a false alarm sends an agent the wrong way.
import fs from 'node:fs';
import path from 'node:path';
import { readGlb } from './glb.mjs';
import { filesIn } from './project.mjs';

/** A plain text, without an escape or anything put in. What comes next is said with the call, so nothing is done to it. */
const TEXT = '"([^"\\\\$]+)"\\s*';
/** The calls of kit/actor.blood, kit/picture.blood and bones/bones.blood that take names, with as many arguments as they have, and which names. */
const CALLS = [
  [['clip'], `\\.(play|play_once|again)\\(${TEXT}\\)`],
  [['clip'], `\\.(stay|stay_between|passes)\\(${TEXT},`],
  [['joint', 'clip'], `\\.(play_on|play_on_once)\\(${TEXT},\\s*${TEXT}\\)`],
  [['joint'], `\\.(stop_on|look_away)\\(${TEXT}\\)`],
  [['joint'], `\\.(look|ball)\\(${TEXT},`],
  [['shape'], `\\.(shape|shape_in)\\(${TEXT},`],
  [['joint'], `\\.(held|hangs|lamp_on|lamp_held|sprite_on|line_on|at_joint)\\([\\w.]+,\\s*${TEXT},`],
  [['joint'], `\\.(joint|has)\\([\\w.]+,\\s*${TEXT}\\)`],
  [['joint', 'joint'], `\\.(limb)\\(${TEXT},\\s*${TEXT},`],
];
/** What may stand before a call in its line: no remark, no sign in ' ', and only whole plain texts. So the call itself is in none of them. */
const BEFORE = /^(?:[^"'/]|\/(?!\/)|"[^"\\$]*")*$/;

/** The names that a text surely asks for: [{ kind, name, line }]. `own`: methods that the game has itself, and whose names say nothing here. */
export function asked(source, own = new Set()) {
  // a raw text may hold anything over many lines, calls too
  if (/(^|[^\w".])r#*"/m.test(source)) return [];
  return source.split('\n').flatMap((text, i) => CALLS.flatMap(([kinds, call]) => [...text.matchAll(new RegExp(call, 'g'))]
    .filter((m) => !own.has(m[1]) && BEFORE.test(text.slice(0, m.index)))
    .flatMap((m) => kinds.map((kind, k) => ({ kind, name: m[2 + k], line: i + 1 })))));
}

/** The clips, joints and shapes of a figure's file, under the names that the engine gives them (packages/model/load.blood). */
export function namesIn(bytes) {
  const { json } = readGlb(bytes), clips = [];
  (json.animations ?? []).forEach((a, i) => {
    const name = a.name || `clip ${i + 1}`;
    let own = name;
    for (let k = 2; clips.includes(own); k++) own = `${name} ${k}`;
    clips.push(own);
  });
  // as many as the first part of a mesh has targets, for the file may name more or fewer
  const shapes = [...new Set((json.meshes ?? []).flatMap((m) => (m.primitives?.[0]?.targets ?? []).map((_, i) => m.extras?.targetNames?.[i] ?? `morph_${i}`)))];
  return { clips, joints: (json.nodes ?? []).map((n, i) => n.name || `node ${i}`), shapes };
}

/** { files, names, hints }: the figures' files, how many names were held against them, and those that none of them has. */
export function strangers(game) {
  const none = { files: [], names: 0, hints: [] }, texts = filesIn(path.join(game, 'game')).filter((f) => f.endsWith('.blood')).map((f) => ({ file: `game/${f}`, text: fs.readFileSync(path.join(game, 'game', f), 'utf8') })), all = texts.map((t) => t.text).join('\n');
  const lists = [...all.matchAll(/^\s*(?:pub |priv )?fn figures\(\)[^{\n]*\{\s*\[([^\]]*)\]\s*\}/gm)], files = [...(lists[0]?.[1] ?? '').matchAll(/"([^"\\$]+)"/g)].map((m) => m[1]);
  // One list of plain names, or it isn't known which figures there are.
  if (lists.length !== 1 || !files.length || !/^(\s*"[^"\\$]+"\s*(,|$))+\s*$/.test(lists[0][1])) return none;
  const assets = new Set(filesIn(path.join(game, 'assets'))), have = { clip: [], joint: [], shape: [] };
  if (!files.every((f) => assets.has(f))) return none;
  try { for (const f of files) { const n = namesIn(fs.readFileSync(path.join(game, 'assets', f))); have.clip.push(...n.clips); have.joint.push(...n.joints); have.shape.push(...n.shapes); } } catch { return none; }      // what is wrong with a file the picture says better
  // Methods of its own types and interfaces, and functions that take a text: those of another namespace are called with a point, too.
  const own = new Set([...all.matchAll(/\bfn\s+(?:\w[\w<>, ]*\.(\w+)|(\w+)\s*\([^)]*(?:\bSelf\b|:\s*str\b))/g)].map((m) => m[1] ?? m[2])), hints = [], seen = new Set(), who = files.length === 1 ? `assets/${files[0]} has no` : `none of the game's figures (${files.join(', ')}) has a`;
  for (const { file, text } of texts) if (!file.endsWith('_tests.blood')) for (const { kind, name, line } of asked(text, own)) {
    const there = have[kind], near = there.find((h) => h.toLowerCase() === name.toLowerCase());
    if (!there.includes(name) && !seen.has(`${kind} ${name}`)) hints.push({ where: `${file}:${line}`, what: `${who} ${kind} called "${name}", and the game would stop there`, fix: near ? `Write "${near}": capitals count.` : there.length ? `Take one that is there: ${there.slice(0, 24).join(', ')}${there.length > 24 ? `, and ${there.length - 24} more, see orc model` : ''}.` : `There are no ${kind}s in it at all. Export them with it.` });
    seen.add(`${kind} ${name}`);
  }
  return { files, names: seen.size, hints };
}
