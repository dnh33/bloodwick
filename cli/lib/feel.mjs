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
const WALKS = 40, EVERY = 20, APART = 100, ENOUGH = 3, MOST = 40, SECONDS = 25;
const JUMPS = 0.5;      // metres in one step: nobody walks so fast, so somebody was put elsewhere
const LONGEST = 5 * 60 * STEPS;
const less = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0), flat = ([x, , z]) => [x, 0, z];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** What the game does here with the mouse and with the ways to go, put into `out`: { up, right, ahead, back, left, slides, inside }. Each is 1 as it should be,
 *  -1 the other way round, 0 when nothing came of it, as in a menu. The game goes on afterwards as if nothing had been. */
function probe(game, ways, out) {
  const kept = game.keep(), { steps, begun, heard, holding } = game, was = { ...begun };
  const after = (n, input, then = 0) => {
    game.back(kept);
    for (let k = 0; k < (input.turns ?? 0); k++) game.step({ ...REST, look: [input.turned, 0] });
    let one = game.camera(), odd = false;
    const from = one.eye;
    for (let k = 0; k < n; k++) { const was = one.eye; game.step({ ...REST, held: input.held ?? 0, look: input.look ?? REST.look }); one = game.camera(); odd ||= Math.hypot(...less(one.eye, was)) > JUMPS; }
    for (let k = 0; k < then; k++) game.step(REST);
    return { ...one, from, odd, later: then ? game.camera().eye : null };
  };
  const sign = (x, least) => (x > least ? 1 : x < -least ? -1 : 0);
  try {
    const rest = after(TURNS, {}), up = after(TURNS, { look: [0, TURN] }), down = after(TURNS, { look: [0, -TURN] }), right = after(TURNS, { look: [TURN, 0] });
    const side = cross(rest.ahead, rest.up), own = Math.hypot(...side);
    // by the view's own up and right, for a craft may hang upside down
    out.up = sign(dot(less(up.ahead, down.ahead), rest.up), 0.05);
    out.right = sign(dot(less(right.ahead, rest.ahead), side) / own, 0.05);
    // The eyes of whoever turns stay where they are. A camera behind somebody goes round him.
    out.inside = out.right !== 0 && Math.hypot(...less(right.eye, rest.eye)) < 0.05;
    if (!out.inside) return out;
    // Keys are judged only where they follow the view: a tank's steer its hull, wherever its driver looks.
    const stood = after(WALKS, {}, EVERY + WALKS), way = flat(rest.ahead), sideways = flat(side), much = { turns: 50, turned: TURN };
    const turned = ways.ahead ? { stood: after(WALKS, much), went: after(WALKS, { ...much, held: game.held([ways.ahead]) }), straight: after(WALKS, { held: game.held([ways.ahead]) }) } : null;
    if (!turned || [stood, ...Object.values(turned)].some((o) => o.odd)) return out;
    const a = flat(less(turned.straight.eye, stood.eye)), b = flat(less(turned.went.eye, turned.stood.eye)), about = (v) => Math.atan2(v[0], -v[2]);
    if (Math.hypot(...a) < 0.15 || Math.hypot(...b) < 0.15) return out;
    const by = about(b) - about(a), view = about(turned.stood.ahead) - about(stood.ahead), off = by - view;
    if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > 0.5 || Math.abs(Math.sin(view)) < 0.3) return out;
    for (const [name, to] of [['ahead', way], ['back', way.map((x) => -x)], ['left', sideways.map((x) => -x)], ['right', sideways]]) {
      if (!ways[name]) continue;
      const went = after(WALKS, { held: game.held([ways[name]]) });
      if (went.odd) continue;
      const by = flat(less(went.eye, stood.eye)), far = Math.hypot(...by);
      // a wall turns the way, but never round
      out[`goes ${name}`] = far < 0.15 ? 0 : sign(dot(by, to) / Math.hypot(...to) / far, 0.5);
      if (name === 'ahead' && out['goes ahead'] === 1) {
        const a = after(WALKS, { held: game.held([ways.ahead]) }, WALKS).later, b = after(WALKS, { held: game.held([ways.ahead]) }, WALKS + EVERY).later, c = after(WALKS, {}, WALKS).later;
        out.slides = Math.hypot(...flat(less(less(b, a), less(stood.later, c))));
      }
    }
    return out;
  } finally {
    // a game that has stopped can't be put back, and why it stopped is what has to come out
    if (!game.i.dead) {
      game.back(kept);
      game.drop(kept);
    }
    Object.assign(game, { steps, heard, holding });
    Object.assign(begun, was);
  }
}

/** { found, why }: what each place said, and what stopped the measuring, if anything did. */
async function measure(game, module, plays) {
  const files = reader(game), found = [], until = performance.now() + SECONDS * 1000;
  let tries = 0;
  try {
    for (const play of plays.length ? plays : [null]) {
      const g = newGame(module, play ?? { seed: 1n, level: 0 }), { ways } = layout(g.about), player = play && new Player(g, play);
      if (!g.i.has('orc_keep')) return { found, why: 'the game does not export orc_keep, orc_back and orc_drop. Take game/web.blood from a game that `orc new` just made' };
      g.drops = true;
      // places that say something lie well apart, or one odd place would speak for the whole game
      for (let n = 0, next = EVERY - 1; n < LONGEST && tries < MOST && performance.now() < until; n++) {
        await g.settle((f) => files.read(f));
        if (n >= next) {
          next = n + EVERY;
          if (g.numbers().state === 'playing') {
            tries += 1;
            const now = {};
            found.push(now);
            probe(g, ways, now);
            if (now.up || now.right) next = n + APART;
            if (found.filter((f) => f.up && f.right && (!f.inside || !ways.ahead || f['goes ahead'])).length >= ENOUGH) return { found };
          }
        }
        if (player ? !player.next() : !g.auto()) break;
        if (!player) g.step(g.auto());
      }
    }
  } catch (e) {
    if (!isGameError(e)) throw e;
    return { found, why: `the game stopped meanwhile: ${e.message}` };
  }
  return { found };
}

const NAMES = {
  up: ['the view is upside down: with the mouse up it looks down', 'Above 0, look_y is up. Write `tilt + i.now.look_y`, or let the kit do it: `kit.Player` for somebody\'s own eyes, `kit.Follow` from behind (engine/kit/README.md). Who wants it the other way round chooses that in the settings of the page.'],
  right: ['the view turns the wrong way: with the mouse to the right it looks left', 'Above 0, look_x is right, and a greater yaw turns left. Write `yaw - i.now.look_x`, or let the kit do it: `kit.Player`, `kit.Follow` (engine/kit/README.md).'],
  ...Object.fromEntries([['ahead', 'back'], ['back', 'ahead'], ['left', 'right'], ['right', 'left']].map(([a, b]) => [`goes ${a}`, [`one goes ${b} with the key for ${a}`, 'Write kit.wish(i.axis(LEFT, RIGHT), i.axis(BACK, AHEAD), yaw), or let `kit.Player` do it (engine/kit/README.md).']])),
};
const LEFT_OUT = { up: 'whether mouse up looks up', right: 'whether mouse right looks right', goes: 'whether each key goes where one looks' };
/** What was found in all places together: { problems, hints, what, left }. `what` is what one can say of it, null when nothing could be measured, and
 *  `left` names the rest. Wrong is only what no place says otherwise: one alone may lie before a ledge or on a belt. */
export function judged(found) {
  const problems = [], good = [], many = (k, x) => found.filter((f) => f[k] === x).length;
  for (const [k, [what, fix]] of Object.entries(NAMES)) {
    if (many(k, 1)) good.push(k); else if (many(k, -1) >= (k.startsWith('goes') ? 2 : 1)) problems.push({ where: 'the controls', what, fix });
  }
  const slides = found.filter((f) => f.slides !== undefined), hints = [];
  if (slides.length && slides.every((f) => f.slides > 0.05)) hints.push({ where: 'the controls', what: `who lets go of the key still slides ${Math.min(...slides.map((f) => f.slides)).toFixed(2)} m in a third of a second, two thirds of a second later`, fix: 'On ice that is right. Else let him stop: `kit.Player` stands within a fifth of a second.' });
  const goes = good.some((k) => k.startsWith('goes')), parts = [good.includes('up') && 'mouse up looks up', good.includes('right') && 'right looks right', goes && 'the keys go where one looks', slides.length && !hints.length && 'who lets go stands'].filter(Boolean);
  const wrong = (k) => problems.some((p) => p.what === NAMES[k][0]);
  const left = [!good.includes('up') && !wrong('up') && LEFT_OUT.up, !good.includes('right') && !wrong('right') && LEFT_OUT.right, !goes && !problems.some((p) => /with the key/.test(p.what)) && LEFT_OUT.goes].filter(Boolean);
  return { problems, hints, what: problems.length || parts.length ? parts.join(', ') || 'measured in the running game' : null, left };
}

/** Whether a game turns its view by code of its own: [{ where, what, fix }], one at most. Handing it on to a `step` of the kit is none, and neither is
 *  asking whether it was turned. */
export function homemade(game) {
  for (const f of filesIn(path.join(game, 'game'))) {
    if (!f.endsWith('.blood') || f.endsWith('_tests.blood') || f === 'web.blood') continue;
    const code = fs.readFileSync(path.join(game, 'game', f), 'utf8').replace(/\/\/.*$/gm, (t) => ' '.repeat(t.length));
    for (const { index, 0: { length } } of code.matchAll(/\.look_y\b/g)) {
      if (/^\s*(?:\.abs\(\)\s*)?(?:[!=]=|[<>])/.test(code.slice(index + length))) continue;
      if (/\blook_y:\s*[\w.]*$/.test(code.slice(0, index)) && /^\s*[,}]/.test(code.slice(index + length))) continue;      // only handed on
      let open = index, deep = 0;      // the bracket that it stands in
      for (; open >= 0 && deep >= 0; open--) deep += code[open] === ')' ? 1 : code[open] === '(' ? -1 : 0;
      if (deep < 0 && /\.step\s*$/.test(code.slice(0, open + 1))) continue;
      return [{ where: `game/${f}:${code.slice(0, index).split('\n').length}`, what: 'the game turns the view by code of its own', fix: 'Take the kit\'s: `kit.Player` for somebody\'s own eyes, with walking, jumping and crouching, or `kit.Follow` from behind (engine/kit/README.md). They look the right way and get better with every orc upgrade. A craft that rolls and loops needs its own.' }];
    }
  }
  return [];
}

/** All of it for a game that is built. { problems, hints, what, note }: `note` says what was not measured, and why. `plays`: those that passed. */
export function feel(game, module, plays) {
  const worker = new Worker(new URL(import.meta.url), { workerData: { feel: true, game, module, plays }, stdout: false });
  return new Promise((done, fail) => {
    const none = (note) => ({ problems: [], hints: [], what: null, note: `whether mouse up looks up, and whether one walks where one looks: ${note}` });
    const late = setTimeout(() => { worker.terminate(); done(none('the game took too long')); }, SECONDS * 3000);
    worker.on('message', ({ found, why }) => {
      const j = judged(found);
      if (j.what) return done({ ...j, note: j.left.length || why ? `${j.left.join(', ') || 'the controls everywhere'}: ${why ?? 'nowhere in the kept plays could it be told'}` : null });
      done(none(why ?? (plays.length ? 'in none of the kept plays does the mouse turn anything while the state is playing' : 'there is no kept play, and the game\'s own player never came to a place where the mouse turns the view')));
    });
    worker.on('error', fail);
    worker.on('exit', () => clearTimeout(late));
  });
}
if (!isMainThread && workerData?.feel) {
  const { game, module, plays } = workerData;
  parentPort.postMessage(await measure(game, module, plays));
}
