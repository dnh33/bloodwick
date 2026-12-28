// Plays a play in Node, in a thread of its own, so that a step that never ends can be stopped. Everything is played twice
// side by side, and the second one is also drawn now and then: so a game that isn't the same every time is found here.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { STEPS, readNumbers } from '../web/game.js';
import { Player } from '../web/play.js';
import { readWords } from '../web/words.js';
import { asProblem, isGameError, newGame, reader } from './project.mjs';
import { stopped } from './say.mjs';

const clock = (n) => `${(n / STEPS).toFixed(n % STEPS ? 2 : 0)}s`;
/** The second game is drawn in each step of the first second, then in every so many, and at the end. */
const LOOKS = 7;

/** Plays it here and now. { verdict, problems, judged, steps, numbers, watched, inputs, seconds } */
async function playHere(game, module, play, beat, { name, watch = [], every = STEPS, auto = 0 } = {}) {
  const problems = [], watched = [], inputs = [], files = reader(game), at = (line) => (line ? `${name}:${line}` : name);
  const done = (verdict, more) => {
    problems.push(...files.problems());
    if (!problems.length && verdict === 'void') return { steps: one?.steps ?? 0, watched, inputs, verdict, ...more, problems: [{ where: name, what: 'this play has no expect or until line, so it can\'t pass or fail', fix: 'Say in it what has to be true, for example: expect state = won. If it is only for looking, use it with orc see.' }] };
    return { steps: one?.steps ?? 0, watched, inputs, problems, files: [...new Set([...one?.files ?? [], ...two?.files ?? []])], verdict: problems.length ? 'fail' : verdict, ...more };
  };
  const where = () => at(player.play.orders[Math.min(player.order, player.play.orders.length - 1)]?.line);
  /** Whether both games still say the same. The second one was drawn, so this finds a picture that changes the game. */
  const same = (text) => {
    const other = two.numbersText();
    if (text !== other) {
      const [a, b] = [readNumbers(text), Object.fromEntries(readNumbers(other))], [key, value] = a.find(([k, v]) => b[k] !== v) ?? ['numbers', '?'];
      problems.push({ where: where(), what: `the game isn't the same every time: after ${one.steps} steps ${key} is ${value} in one run and ${b[key]} in the other`, fix: 'The second run is also drawn. So look whether orc_draw or orc_took changes the game; if not, look for something that isn\'t made from the seed.' });
      return false;
    }
    const heard = two.hearAgain();      // after its picture, which may not touch it
    if (one.heard !== heard) {
      problems.push({ where: where(), what: `the game doesn't ask for the same sounds every time: after ${one.steps} steps ${JSON.stringify(one.heard.trim())} in one run and ${JSON.stringify(heard.trim())} in the other`, fix: 'The second run is also drawn. Look for something in `step` that isn\'t made from the seed and the input.' });
      return false;
    }
    for (const why of [one.problem(), two.problem()]) if (why) { problems.push({ where: where(), what: `the game says after ${one.steps} steps: ${why}`, fix: 'That sentence comes from the game (orc_problem). Mend what it names.' }); return false; }
    return true;
  };
  let one = null, two = null, player = null, input = null;
  try {
    [one, two] = [newGame(module, play), newGame(module, play)];
    two.forgets = true;
    player = new Player(one, play);
    const began = one.memory();
    if (auto && !one.auto()) throw stopped('this game has no player of its own', 'Export orc_auto (cli/CONTRACT.md), or write a play.');
    let text = '', numbers = {};
    for (let n = 0; ; n++) {
      Atomics.store(beat, 0, n + 1);
      await one.settle(files.read);
      await two.settle(files.read);
      // The very first picture is shown before the first step.
      if (!n) readWords(two.words());
      text = one.numbersText();
      if (!same(text)) break;
      numbers = Object.fromEntries(readNumbers(text));
      const told = watch.length || !n ? one.told() : numbers;      // and once in any case: a name may be taken
      if (watch.length && n % every === 0) {
        const none = watch.find((k) => !(k in told));
        if (none) throw stopped(`the game has no number called ${none}`, `It has: ${Object.keys(told).join(', ')}.`);
        watched.push({ step: one.steps, ...Object.fromEntries(watch.map((k) => [k, told[k]])) });
      }
      if (auto && (n >= auto || ['won', 'lost'].includes(numbers.state))) break;
      input = auto ? one.auto() : player.input();
      if (auto) {
        const other = two.auto();
        if (JSON.stringify(other) !== JSON.stringify(input)) { problems.push({ where: name, what: `it isn't the same every time: after ${one.steps} steps it wants something else in a second run`, fix: 'orc_auto may use only what the game knows and the seed, and must not change the game.' }); break; }
      }
      if (!input) break;
      inputs.push(input);
      one.step(input);
      two.step(input);
      // Each step fills its picture, painted or not: orc_words does that without painting. So a name that isn't there is
      // told by orc_problem, however short the thing was there that asked for it, and a line that can't be read is found.
      if (n < STEPS || n % LOOKS === 0) two.draw(640, 360, 1);
      readWords(two.words());
      // Now a slow computer and now a quick one: the picture may follow that, the game may not.
      if (one.i.has('orc_took')) { const ms = n % 240 < 120 ? 60 : 4; two.took(ms, ms); }
    }
    // Once more at the very end, where the last step's picture would show.
    // It may want a file that nothing asked for before.
    if (!problems.length) { two.draw(640, 360, 1); same(one.numbersText()); await two.settle(files.read); }
    for (const [name, { step, why }] of one.unheard) problems.push({ where: why === 'form' ? 'orc_heard' : `the sound ${name}`, ...({
      __proto__: null,
      number: { what: `it was asked for in step ${step} with a loudness, pitch, place or reach that is infinite or no number`, fix: 'Something was divided by 0 there. The page leaves such a sound out.' },
      play: { what: `it is a loop, and step ${step} plays it once`, fix: 'Use s.hold in every step in which it is to be heard.' },
      hold: { what: `it sounds once, and step ${step} holds it`, fix: 'Use s.play in the step in which it begins.' },
      none: { what: `it was asked for in step ${step}, and the game has none of that number`, fix: 'The first .sound(..) in `about` is .Own(0), the next .Own(1).' },
      many: { what: `with it, step ${step} asks for more than 64 sounds, and the rest is left out`, fix: 'Look for a sound inside a loop, or one that has no condition.' },
      unknown: { what: `it was asked for in step ${step}, and orc_sounds doesn't name it`, fix: 'Give it the name that stands there, or add it.' },
      form: { what: `it wrote in step ${step}: ${JSON.stringify(name)}`, fix: 'A line is `play NAME LOUD PITCH` or `hold NAME LOUD PITCH`, with X Y Z REACH after it for a place. See "Sound" in CONTRACT.md.' },
    }[why] ?? { what: `the game says that something is wrong with it in step ${step}: ${why}`, fix: 'Look for that word in the code that writes orc_heard.' }) });
    const judged = player.judged;
    for (const j of judged) if (!j.ok) problems.push({ where: at(j.line), what: `${j.said}: it is ${j.got} after ${j.step} steps (${clock(j.step)})`, fix: j.said.startsWith('until') ? 'Watch the numbers on the way with --watch, or look with: orc see. What comes after this line was not played.' : 'Either the game is wrong or the play expects the wrong thing. Look with: orc see' });
    return done(judged.length || auto ? 'pass' : 'void', { judged, numbers, memory: { began, ended: one.memory() } });
  } catch (e) {
    if (!isGameError(e)) throw e;
    const line = e.line ?? player?.play.orders[player.order]?.line, held = input && one ? one.about.actions.filter((_, k) => input.held & (1 << k)).map((a) => a.name).join('+') : '';
    problems.push(asProblem({ message: `${e.message}${e.kind === 'trap' ? ` (step ${one?.steps ?? 0}${held ? `, with ${held} held` : ''})` : ''}`, fix: e.fix }, at(line)));
    return done('fail', { judged: player?.judged ?? [], numbers: null });
  }
}

/** Seconds that one step may take. A good one takes less than a hundredth; the rest is for a busy computer. */
// A game with many large models needs a while before its first step on a computer without a graphics card.
const PATIENCE = Number(process.env.ORC_STEP_PATIENCE) || 15;

/** The same in a thread. { verdict, problems, judged, steps, numbers, watched, inputs, memory } */
export function runPlay(game, module, play, options) {
  const beat = new Int32Array(new SharedArrayBuffer(4));
  const worker = new Worker(new URL(import.meta.url), { workerData: { game, module, play, options, beat }, stdout: false });
  return new Promise((done, fail) => {
    let last = -1, still = 0;
    const watch = setInterval(() => {
      const now = Atomics.load(beat, 0);
      still = now === last ? still + 1 : 0;
      last = now;
      if (still < PATIENCE) return;
      worker.terminate();
      done({ verdict: 'fail', steps: Math.max(0, now - 1), judged: [], watched: [], inputs: [], numbers: null, problems: [{ where: options.name, what: `step ${now} did not end within ${PATIENCE} seconds`, fix: 'Look for a loop that never ends in what the game does then.' }] });
    }, 1000);
    worker.on('message', ({ result, stop }) => (stop ? fail(stopped(stop.what, stop.fix)) : done(result)));
    worker.on('error', fail);
    worker.on('exit', () => clearInterval(watch));
  });
}

if (!isMainThread && workerData?.beat) {
  const { game, module, play, options, beat } = workerData;
  try { parentPort.postMessage({ result: await playHere(game, module, play, beat, options) }); } catch (e) {
    if (e.name !== 'Stopped') throw e;
    parentPort.postMessage({ stop: { what: e.message, fix: e.fix } });
  }
}
