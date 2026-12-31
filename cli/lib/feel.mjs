// Whether a game that turns the view by the mouse does it the right way round, and whether one walks where one looks and stops when one lets go.
// Measured on the finished game and not read from its text, so it holds for every way of writing it: the game is put by in the middle of a play, the
// mouse goes up, and then the camera has to look higher than without that. All of it in a thread of its own, so that a step that never ends stops it.
import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { STEPS } from '../web/game.js';
import { Player } from '../web/play.js';
import { layout } from '../web/touch.js';
import { filesIn, isGameError, newGame, reader } from './project.mjs';

const REST = { held: 0, look: [0, 0], point: [0, 0], wheel: 0 };
const TURNS = 10, TURN = 0.02;      // steps, and radians in each: 11 degrees in all
const WALKS = 40, EVERY = 20, ENOUGH = 3, SECONDS = 25;
const LONGEST = 5 * 60 * STEPS;
const less = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0), flat = ([x, , z]) => [x, 0, z];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** What the game does here with the mouse and with the ways to go: { up, right, ahead, back, left, slides, inside }. Each is 1 as it should be, -1 the other
 *  way round, 0 when nothing came of it, as in a menu. The game goes on afterwards as if nothing had been. */
function probe(game, ways) {
  const kept = game.keep(), { steps, begun, heard, holding } = game, was = { ...begun };
  const after = (n, input, then = 0) => {
    game.back(kept);
    for (let k = 0; k < n; k++) game.step({ ...REST, ...input });
    const one = game.camera();
    for (let k = 0; k < then; k++) game.step(REST);
    return { ...one, later: then ? game.camera().eye : null };
  };
  const sign = (x, least) => (x > least ? 1 : x < -least ? -1 : 0);
  try {
    const rest = after(TURNS, {}), up = after(TURNS, { look: [0, TURN] }), down = after(TURNS, { look: [0, -TURN] }), right = after(TURNS, { look: [TURN, 0] });
    const side = cross(rest.ahead, rest.up), out = { up: sign(up.ahead[1] - down.ahead[1], 0.05), right: sign(dot(less(right.ahead, rest.ahead), side), 0.05) };
    // The eyes of whoever turns stay where they are. A camera behind somebody goes round him.
    out.inside = out.right !== 0 && Math.hypot(...less(right.eye, rest.eye)) < 0.05;
    if (!out.inside) return out;
    const stood = after(WALKS, {}, EVERY + WALKS), way = flat(rest.ahead), sideways = flat(side);
    for (const [name, to] of [['ahead', way], ['back', way.map((x) => -x)], ['left', sideways.map((x) => -x)], ['right', sideways]]) {
      if (!ways[name]) continue;
      const went = after(WALKS, { held: game.held([ways[name]]) }), by = flat(less(went.eye, stood.eye)), far = Math.hypot(...by);
      // a wall turns the way, but never round
      out[`goes ${name}`] = far < 0.15 ? 0 : sign(dot(by, to) / Math.hypot(...to) / far, 0.5);
      if (name === 'ahead' && out['goes ahead'] === 1) {
        const a = after(WALKS, { held: game.held([ways.ahead]) }, WALKS).later, b = after(WALKS, { held: game.held([ways.ahead]) }, WALKS + EVERY).later, c = after(WALKS, {}, WALKS).later;
        out.slides = Math.hypot(...flat(less(less(b, a), less(stood.later, c))));
      }
    }
    return out;
  } finally {
    game.back(kept);
    game.drop(kept);
    Object.assign(game, { steps, heard, holding });
    Object.assign(begun, was);
  }
}

async function measure(game, module, plays) {
  const files = reader(game), found = [], until = performance.now() + SECONDS * 1000;
  for (const play of plays.length ? plays : [null]) {
    const g = newGame(module, play ?? { seed: 1n, level: 0 }), { ways } = layout(g.about), player = play && new Player(g, play);
    if (!g.i.has('orc_keep')) return null;
    g.drops = true;
    for (let n = 0; n < LONGEST && performance.now() < until; n++) {
      await g.settle((f) => files.read(f));
      if (n % EVERY === EVERY - 1 && g.numbers().state === 'playing') {
        const now = probe(g, ways);
        if (now.up || now.right) found.push(now);
        if (found.filter((f) => f.up && f.right && (!f.inside || !ways.ahead || f['goes ahead'])).length >= ENOUGH) return found;
      }
      if (player ? !player.next() : !g.auto()) break;
      if (!player) g.step(g.auto());
    }
  }
  return found;
}

const NAMES = {
  up: ['the view is upside down: with the mouse up it looks down', 'Above 0, look_y is up. Write `tilt + i.now.look_y`, or let the kit do it: `kit.Player` for somebody\'s own eyes, `kit.Follow` from behind (engine/kit/README.md). Who wants it the other way round chooses that in the settings of the page.'],
  right: ['the view turns the wrong way: with the mouse to the right it looks left', 'Above 0, look_x is right, and a greater yaw turns left. Write `yaw - i.now.look_x`, or let the kit do it: `kit.Player`, `kit.Follow` (engine/kit/README.md).'],
  ...Object.fromEntries([['ahead', 'back'], ['back', 'ahead'], ['left', 'right'], ['right', 'left']].map(([a, b]) => [`goes ${a}`, [`one goes ${b} with the key for ${a}`, 'Write kit.wish(i.axis(LEFT, RIGHT), i.axis(BACK, AHEAD), yaw), or let `kit.Player` do it (engine/kit/README.md).']])),
};
/** What was found in all places together: { problems, hints, what }. `what` is what one can say of it, null when nothing could be measured. */
export function judged(found) {
  const problems = [], good = [], sum = (k) => found.reduce((n, f) => n + (f[k] ?? 0), 0);
  for (const [k, [what, fix]] of Object.entries(NAMES)) if (sum(k) < 0) problems.push({ where: 'the controls', what, fix }); else if (sum(k) > 0) good.push(k);
  const slides = found.filter((f) => f.slides !== undefined), hints = [];
  if (slides.length && slides.every((f) => f.slides > 0.05)) hints.push({ where: 'the controls', what: `who lets go of the key still slides ${Math.min(...slides.map((f) => f.slides)).toFixed(2)} m in a third of a second, two thirds of a second later`, fix: 'On ice that is right. Else let him stop: `kit.Player` stands within a fifth of a second.' });
  const parts = [good.includes('up') && 'mouse up looks up', good.includes('right') && 'right looks right', good.some((k) => k.startsWith('goes')) && 'the keys go where one looks', slides.length && !hints.length && 'who lets go stands'].filter(Boolean);
  return { problems, hints, what: problems.length || parts.length ? parts.join(', ') || 'measured in the running game' : null };
}

/** Whether a game turns its view by code of its own: [{ where, what, fix }], one at most. A wrapper round the kit's is none. */
export function homemade(game) {
  for (const f of filesIn(path.join(game, 'game'))) {
    if (!f.endsWith('.blood') || f.endsWith('_tests.blood') || f === 'web.blood') continue;
    const lines = fs.readFileSync(path.join(game, 'game', f), 'utf8').split('\n');
    for (const [i, line] of lines.entries()) {
      const code = line.replace(/\/\/.*$/, '');
      if (/\.look_y\b/.test(code) && !/\.step\(|\blook_y:/.test(code)) return [{ where: `game/${f}:${i + 1}`, what: 'the game turns the view by code of its own', fix: 'Take the kit\'s: `kit.Player` for somebody\'s own eyes, with walking, jumping and crouching, or `kit.Follow` from behind (engine/kit/README.md). They look the right way, without a step\'s delay, and get better with every orc upgrade.' }];
    }
  }
  return [];
}

/** All of it for a game that is built. { problems, hints, what, note }: `note` says why nothing was measured. `plays`: those that passed. */
export function feel(game, module, plays) {
  const worker = new Worker(new URL(import.meta.url), { workerData: { feel: true, game, module, plays }, stdout: false });
  return new Promise((done, fail) => {
    const none = (note) => ({ problems: [], hints: [], what: null, note: `whether mouse up looks up, and whether one walks where one looks: ${note}` });
    const late = setTimeout(() => { worker.terminate(); done(none('the game took too long')); }, SECONDS * 3000);
    worker.on('message', ({ found, why }) => {
      if (why) return done(none(why));
      const j = judged(found);
      done(j.what ? j : none(plays.length ? 'in none of the kept plays does the mouse turn anything while the state is playing' : 'there is no kept play, and the game\'s own player never came to a place where the mouse turns the view'));
    });
    worker.on('error', fail);
    worker.on('exit', () => clearTimeout(late));
  });
}
if (!isMainThread && workerData?.feel) {
  const { game, module, plays } = workerData;
  try { const found = await measure(game, module, plays); parentPort.postMessage(found ? { found } : { why: 'the game does not export orc_keep, orc_back and orc_drop. Take game/web.blood from a game that `orc new` just made' }); } catch (e) {
    if (!isGameError(e)) throw e;
    parentPort.postMessage({ why: `the game stopped meanwhile: ${e.message}` });
  }
}
