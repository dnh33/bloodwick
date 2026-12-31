// Written plays: reading them, and playing them one step at a time. Used by Node (`orc play`) and by the page (`orc see`),
// so that both do exactly the same.
//
//     # what this shows
//     seed 7                                       the game's seed, 1 without it
//     level medium                                 low, medium (without it) or high
//     hold thrust+left 60                          these actions for 60 steps; 1.5s is the same as 90
//     hold thrust 60 look 90 0                     and the mouse turns 90 degrees right in that time, 0 up
//     hold ahead 60 lean 0.4                       a stick pushes them only so far, 0 to 1: slow walking
//     wait 2s                                      nothing held; also with look, point and wheel
//     tap restart                                  held for one step, then let go for one
//     set door_width 0.78                          what a page around the game may set, before the next step; a colour without its #: 8a3b2c
//     until state = won within 60s hold thrust     plays on until it is true; a fail when it never is
//     expect score >= 3                            is it true now?
//     expect sound.pass >= 3                       how often a sound was begun so far
//     see [LABEL]                                  render checkpoint at this step during orc check
//     see at TIME [LABEL]                          render checkpoint at TIME during orc check
import { GameError, STEPS } from './game.js';

const OPS = { '=': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b };
export const LEVELS = { low: 0, medium: 1, high: 2 };
const LONGEST = STEPS * 60 * 60;

export const steps = (word) => {
  const m = /^(\d+(?:\.\d+)?)(s?)$/.exec(word ?? '');
  const n = m ? Math.round(Number(m[1]) * (m[2] ? STEPS : 1)) : NaN;
  return n >= 1 && n <= LONGEST && (m[2] || !m[1].includes('.')) ? n : null;
};
const number = (word) => (/^[-+]?\d+(\.\d+)?$/.test(word ?? '') ? Number(word) : null);

/** Text to { seed, level, orders, wrong }. `wrong` has { line, what, fix } for each line that can't be read. */
export function readPlay(text) {
  const play = { seed: 1n, level: 1, orders: [], wrong: [] };
  text.split(/\r?\n/).forEach((raw, k) => {
    const line = k + 1, said = raw.replace(/(^|\s)#.*$/, '').trim();
    if (!said) return;
    const w = said.split(/\s+/), order = { line, said, kind: w[0], held: [], look: [0, 0], point: null, wheel: 0, lean: null, steps: 0 };
    const no = (what, fix) => { play.wrong.push({ line, what, fix }); };
    // `hold`, `look`, `point` and `wheel` may follow in any order.
    const rest = (from) => {
      const had = new Set(w[0] === 'hold' ? ['hold'] : []);
      for (let p = from; p < w.length;) {
        if (had.has(w[p])) return `"${w[p]}" stands there twice`;
        had.add(w[p]);
        const [a, b] = [number(w[p + 1]), number(w[p + 2])];
        if (w[p] === 'hold' && w[p + 1]) { order.held = w[p + 1].split('+'); p += 2; }
        else if ((w[p] === 'look' || w[p] === 'point') && a !== null && b !== null) { order[w[p]] = [a, b]; p += 3; }
        else if (w[p] === 'wheel' && a !== null) { order.wheel = a; p += 2; }
        else if (w[p] === 'lean' && order.held.length && a > 0 && a <= 1) { order.lean = a; p += 2; }
        else return `can't read "${w.slice(p).join(' ')}"`;
      }
      return null;
    };
    const time = 'A time is a number of steps, such as 60, or seconds, such as 1.5s. Sixty steps are a second.';
    const compare = () => {
      const [, name, op, value] = w;
      if (!OPS[op] || value === undefined) return 'Write it as `NAME = VALUE`, with one of = != < <= > >= and spaces around it.';
      Object.assign(order, { name, op, value: value === 'true' ? true : value === 'false' ? false : number(value) ?? value });
      return typeof order.value !== 'number' && op !== '=' && op !== '!=' ? `${op} needs a number.` : null;
    };
    switch (w[0]) {
      case 'seed':
        if (!/^\d+$/.test(w[1] ?? '') || w.length > 2) return no('a seed is a whole number', 'For example: seed 7');
        if (play.orders.length) return no('the seed comes too late', 'Put it above the first step.');
        play.seed = BigInt(w[1]);
        return;
      case 'level':
        if (!(w[1] in LEVELS) || w.length > 2) return no('a level is low, medium or high', 'For example: level low');
        if (play.orders.length) return no('the level comes too late', 'Put it above the first step.');
        play.level = LEVELS[w[1]];
        return;
      case 'hold': case 'wait': {
        const at = w[0] === 'hold' ? 2 : 1;
        if (w[0] === 'hold') order.held = (w[1] ?? '').split('+');
        order.steps = steps(w[at]);
        if (!order.steps) return no(`"${said}" has no time`, time);
        const bad = rest(at + 1);
        if (bad) return no(bad, 'After the time there may be, each once: look RIGHT UP (degrees), point X Y (-1 to 1; X may be more in a game with .even()), wheel NOTCHES, and lean 0.4 for a stick that is pushed only so far. Several actions at once: hold left+jump 30');
        break;
      }
      case 'set':
        if (w.length !== 3) return no(`can't read "${said}"`, 'Write: set NAME VALUE, for example: set door_width 0.78, set fabric wool, or set curtain 8a3b2c for a colour.');
        Object.assign(order, { name: w[1], value: w[2] });
        break;
      case 'tap':
        if (w.length !== 2) return no('a tap is one word', 'For example: tap jump, or tap jump+left');
        order.held = w[1].split('+');
        order.steps = 1;
        break;
      case 'until': {
        const bad = compare();
        if (bad) return no(`can't read "${said}"`, bad);
        order.steps = w[4] === 'within' ? steps(w[5]) : null;
        if (!order.steps) return no('it does not say how long to try', `Write: until ${w.slice(1, 4).join(' ')} within 30s. ${time}`);
        const more = rest(6);
        if (more) return no(more, 'After the time there may be, each once: hold ACTIONS, look RIGHT UP, point X Y, wheel NOTCHES, lean HOW_FAR (0 to 1, after hold).');
        break;
      }
      case 'expect': {
        const bad = compare() ?? (w.length > 4 ? 'One comparison a line.' : null);
        if (bad) return no(`can't read "${said}"`, bad);
        break;
      }
      case 'see': {
        const labelOk = (s) => /^[A-Za-z0-9._-]+$/.test(s);
        if (w.length === 1) break;
        if (w[1] === 'at') {
          if (w.length < 3) return no('it does not say when to look', `Write: see at TIME [LABEL]. ${time}`);
          const at = /^0+(\.0+)?s?$/.test(w[2]) ? 0 : steps(w[2]);
          if (at === null) return no(`"${w[2]}" is no time`, time);
          if (w.length > 4) return no('a see label is one word', 'Write: see at TIME [LABEL].');
          if (w[3] !== undefined && !labelOk(w[3])) return no(`"${w[3]}" is no label`, 'Use letters, digits, ., _ or - for a see label.');
          order.at = at;
          if (w[3] !== undefined) order.label = w[3];
          break;
        }
        if (w.length > 2) return no('a see label is one word', 'Write: see [LABEL] or see at TIME [LABEL].');
        if (!labelOk(w[1])) return no(`"${w[1]}" is no label`, 'Use letters, digits, ., _ or - for a see label.');
        order.label = w[1];
        break;
      }
      default: return no(`there is no order "${w[0]}"`, 'The orders are seed, level, hold, wait, tap, set, until, expect and see.');
    }
    play.orders.push(order);
  });
  return play;
}

const rad = Math.PI / 180;

/** Plays the orders. Each `next()` is one step of the game or null at the end; `judged` collects what was expected. */
export class Player {
  /** `beside`: other runs of the same game, which get what the play sets, too. */
  constructor(game, play, beside = []) {
    this.game = game;
    this.games = [game, ...beside];
    this.play = play;
    this.judged = [];
    this.sees = [];
    this.looks = new Map();      // for each step with a `see` how many orders belong into the picture that it asks for
    this.unseen = [];            // each `see` that a later one of the same moment took the place of, after a `set` between them
    this.since = [];             // each `see` of this moment, and the `set` that came after it
    // who played it before may tell where its looks were: only playing shows whether an `until` takes a step
    this.known = new Map(play.looks ?? []);
    this.point = [0, 0];
    this.order = 0;
    this.gone = 0;       // steps of this order that are done
    this.stopped = false;
    for (const o of play.orders) {
      if (o.lean !== null && !game.leans) throw Object.assign(new GameError('this game can\'t be told how far a stick is pushed', 'Export orc_lean in game/web.blood: `orc upgrade` brings it.', 'play'), { line: o.line });
      try { game.held(o.held); if (o.kind === 'set') o.put = game.value(o.name, o.value); } catch (e) { e.line = o.line; throw e; }
    }
    const first = this.known.get(0) ?? this.till(0);
    if (first) this.input(first);
  }
  judge(o, numbers) {
    if (!(o.name in numbers)) throw Object.assign(new GameError(`the game has no number called ${o.name}`, `It has: ${Object.keys(numbers).join(', ')}.`, 'play'), { line: o.line });
    const got = numbers[o.name], kind = (v) => ({ number: 'a number', boolean: 'true or false', string: 'a word' })[typeof v];
    // `true >= 1` is true in JavaScript, and a word is never equal to a number: neither says anything about the game.
    if (typeof got !== typeof o.value) throw Object.assign(new GameError(`${o.name} is ${kind(got)} (${got}), and ${o.value} is ${kind(o.value)}`, `Compare it with ${kind(got)}.`, 'play'), { line: o.line });
    return OPS[o.op](got, o.value);
  }
  /** The input for the next step, or null when the play is over. `till`: only the orders before that one, which take no step. */
  input(till = this.play.orders.length) {
    for (; !this.stopped && this.order < till; this.order++, this.gone = 0) {
      const o = this.play.orders[this.order], now = () => this.game.told();
      if (o.kind === 'see') {
        this.sees.push({ line: o.line, step: o.at ?? this.game.steps, ...(o.label && { label: o.label }), ...(o.at !== undefined && { at: true }) });
        if (o.at !== undefined) continue;
        for (const s of this.since) if (s.by) this.unseen.push(s);
        this.since = [...this.since.filter((s) => !s.by), { line: o.line, by: 0 }];
        this.looks.set(this.game.steps, this.order + 1);
        continue;
      }
      if (o.kind === 'expect' || o.kind === 'until') {
        const numbers = now(), ok = this.judge(o, numbers), late = o.kind === 'until' && !ok && this.gone >= o.steps;
        if (o.kind === 'expect' || ok || late) this.judged.push({ line: o.line, said: o.said, ok, got: numbers[o.name], step: this.game.steps });
        // What comes after a wait that never ended means nothing.
        if (late) { this.stopped = true; return null; }
        if (o.kind === 'expect' || ok) continue;
      }
      if (o.kind === 'set') {
        for (const g of this.games) g.put(o.put.name, o.put.number);
        for (const s of this.since) s.by ||= o.line;
        continue;
      }
      const long = o.kind === 'tap' ? 2 : o.steps;
      if (this.gone >= long) continue;
      if (o.point) this.point = o.point;
      const first = this.gone === 0;
      this.gone += 1;
      this.since = [];
      const held = o.kind === 'tap' && !first ? 0 : this.game.held(o.held);
      return {
        // as the page does it: from half its way on a stick is held like a key, too
        held: o.lean !== null && o.lean < 0.5 ? 0 : held,
        ...(o.lean !== null && { leans: this.game.about.actions.flatMap((_, k) => (held >> k & 1 ? [[k, o.lean]] : [])) }),
        look: [o.look[0] * rad / o.steps, o.look[1] * rad / o.steps],
        point: this.point,
        wheel: first ? o.wheel : 0,
      };
    }
    return null;
  }
  next() {
    const input = this.input();
    if (input) { this.game.step(input); this.ending(); }
    return input;
  }
  /** How far the orders from `from` on belong into the picture that is there: what is set after the last step, or before a `see`. 0: none do. */
  till(from) {
    const { orders } = this.play;
    let to = from, set = false, seen = 0;
    for (; to < orders.length && ['set', 'expect', 'see'].includes(orders[to].kind); to++) {
      if (orders[to].kind === 'set') set = true;
      if (set && orders[to].kind === 'see') seen = to + 1;
    }
    return set && to === orders.length && from ? to : seen;
  }
  /** Who takes a picture, a strip or a film never asks for one step more, so what belongs into this one is done now. */
  ending() {
    const known = this.known.get(this.game.steps);
    if (known) { if (known > this.order) this.input(known); return; }
    const o = this.play.orders[this.order], till = this.till(this.order + 1);
    if (!till) return;
    if (o.kind === 'until' ? this.judge(o, this.game.told()) : this.gone >= (o.kind === 'tap' ? 2 : o.steps)) this.input(till);
  }
}

/** How many steps a play has, if every `until` takes its whole time. */
export const longest = (play) => play.orders.reduce((n, o) => n + (o.kind === 'expect' || o.kind === 'set' || o.kind === 'see' ? 0 : o.kind === 'tap' ? 2 : o.steps), 0);

/** Steps that were taken, as a play that does the same. `inputs`: what each step got. */
export function writePlay(game, inputs, { seed, level, title, last }) {
  const lines = [`# ${title}`, `seed ${seed}`, `level ${Object.keys(LEVELS)[level]}`];
  const short = (x) => String(Number(x.toFixed(6)));
  let run = null;
  const close = () => {
    if (!run) return;
    const names = game.about.actions.filter((_, k) => run.held & (1 << k)).map((a) => a.name).join('+');
    const look = run.look.some((x) => x) ? ` look ${run.look.map((x) => short(x / rad * run.n)).join(' ')}` : '';
    lines.push(`${names ? `hold ${names}` : 'wait'} ${run.n}${look}${run.point.some((x) => x) || run.moved ? ` point ${run.point.map(short).join(' ')}` : ''}${run.wheel ? ` wheel ${short(run.wheel)}` : ''}`);
  };
  for (const i of inputs) {
    const same = run && !i.wheel && run.held === i.held && ['look', 'point'].every((k) => run[k][0] === i[k][0] && run[k][1] === i[k][1]);
    if (same) { run.n += 1; continue; }
    close();
    run = { ...i, n: 1, moved: run ? run.point[0] !== i.point[0] || run.point[1] !== i.point[1] : false };
  }
  close();
  return `${[...lines, ...last].join('\n')}\n`;
}
