// A game's module, called by the rules of ../CONTRACT.md. No page and no files in here: the start page, its workers
// and `orc play` in Node all use this one file.

import { fromWord, judge, readValues } from './values.js';

export const ABI = 1;
export const STEPS = 60;      // steps in a second of game time
/** Where an action may lie on a phone (touch.js). */
const PLACES = ['main', 'side', 'menu', 'left', 'right', 'ahead', 'back', 'nowhere'];
export const MUST = ['orc_abi', 'orc_about', 'orc_new', 'orc_step', 'orc_draw', 'orc_commands', 'orc_clear', 'orc_numbers', 'orc_camera', 'orc_problem', 'orc_free'];
export const MAY = ['orc_auto', 'orc_free_camera', 'orc_sharp', 'orc_took', 'orc_words', 'orc_drawn', 'orc_want', 'orc_file', 'orc_job', 'orc_run_job', 'orc_job_done', 'orc_read_model', 'orc_late', 'orc_sounds', 'orc_sound', 'orc_heard', 'orc_two', 'orc_other', 'orc_keep', 'orc_back', 'orc_mark', 'orc_drop', 'orc_many', 'orc_seat', 'orc_tell', 'orc_whole', 'orc_from', 'orc_set', 'orc_hands', 'orc_lean', 'orc_asks', 'orc_calm', 'orc_turned', 'orc_save', 'orc_load'];
const PAIRS = [['orc_two', 'orc_other'], ['orc_other', 'orc_keep'], ['orc_keep', 'orc_back'], ['orc_back', 'orc_mark'], ['orc_mark', 'orc_drop'], ['orc_drop', 'orc_two'], ['orc_many', 'orc_seat'], ['orc_seat', 'orc_tell'], ['orc_tell', 'orc_many'], ['orc_many', 'orc_keep'], ['orc_whole', 'orc_from'], ['orc_from', 'orc_whole'], ['orc_whole', 'orc_many'], ['orc_want', 'orc_file'], ['orc_job', 'orc_run_job'], ['orc_run_job', 'orc_job_done'], ['orc_job_done', 'orc_job'], ['orc_file', 'orc_want'], ['orc_sounds', 'orc_sound'], ['orc_sound', 'orc_heard'], ['orc_heard', 'orc_sounds'], ['orc_save', 'orc_load'], ['orc_load', 'orc_save']];
/** So many bytes a save may have, in and out: 200 KiB, as in kit/save.blood. */
export const MOST_SAVE = 204800;
/** So many can play one game at once, as in kit/seats.blood. */
export const MOST_SEATS = 16;
const STATES = ['playing', 'won', 'lost', 'menu'];

/** Something is wrong with the game itself. `what` says it, `fix` says what to do. */
export class GameError extends Error {
  constructor(what, fix, kind = 'contract') { super(what); this.name = 'GameError'; this.fix = fix; this.kind = kind; }
}

/** What keeps a compiled module from being a game: a list of { what, fix }, empty when all is well. */
export function lacks(module) {
  const wrong = [], has = new Set(WebAssembly.Module.exports(module).map((e) => e.name));
  const imports = WebAssembly.Module.imports(module);
  if (imports.length) wrong.push({ what: `the game asks its host for ${imports.map((i) => i.name).slice(0, 4).join(', ')}, and there is nobody to answer`, fix: 'Take the `extern service` or the host access out of the game: it gets everything through the functions in web.blood.' });
  for (const name of MUST) if (!has.has(name)) wrong.push({ what: `the game does not export ${name}`, fix: 'Add it to game/web.blood. A new game has that file complete: compare with `orc new`.' });
  for (const [a, b] of PAIRS) if (has.has(a) && !has.has(b)) wrong.push({ what: `the game exports ${a} without ${b}`, fix: `Add ${b} to game/web.blood, or take ${a} out.` });
  return wrong;
}

/** One instance of a module, with byte buffers in and out. */
export class Instance {
  constructor(module) {
    this.e = new WebAssembly.Instance(module, {}).exports;
    this.e.__wasm_call_ctors?.();
    this.room = 0;
  }
  has(name) { return typeof this.e[name] === 'function'; }
  // Every call goes through here, so that a trap says where it was.
  call(name, ...args) {
    if (this.dead) throw this.dead;
    try { return this.e[name](...args); } catch (e) {
      if (!(e instanceof WebAssembly.RuntimeError) && !(e instanceof RangeError)) throw e;
      const why = this.trap();
      this.dead = new GameError(`the game stopped inside ${name}: ${why || e.message}`, 'Look for it in the code that runs then: `orc blood guide traps` lists what stops a program. A unit test (`test "..." { }` in game/) names the line.', 'trap');
      throw this.dead;
    }
  }
  // Blood 0.0.26 leaves its last trap in memory. The first 32-bit word is its code; what the others mean is not
  // written down anywhere, so they are left alone.
  trap() {
    try {
      const at = this.e.__blood_last_trap_ptr?.() >>> 0;
      if (!at) return '';
      const [code] = new Uint32Array(this.e.memory.buffer, at, 1);
      return { 0: '', 1: 'a number got too big or below zero for its type', 2: 'a division by zero', 3: 'a shift by more bits than the number has', 4: 'an index past the end of a list', 5: 'a function got what it refuses (its `requires`), or the game was asked for as another type than it is (`plain.commands<..>` and its like in game/)', 6: 'a function gave back what it promises not to (its `ensures`)', 9: 'an assert was not true', 10: 'a text was cut inside a letter' }[code] ?? `trap code ${code}`;
    } catch { return ''; }
  }
  alloc(size) {
    const at = this.call('blood_alloc', size, 16) >>> 0;
    if (!at) throw new GameError('the game is out of memory', 'Look for a list that only grows.', 'trap');
    return at;
  }
  // Growing memory detaches old views, so each use makes a new one.
  bytes(at, n) { return new Uint8Array(this.e.memory.buffer, at, n); }
  /** Calls name(...before, pointer, length) with a copy of `data`. */
  send(name, data, ...before) {
    const size = Math.max(1, data.byteLength), at = this.alloc(size);
    this.bytes(at, data.byteLength).set(data);
    const r = this.call(name, ...before, at, data.byteLength);
    this.call('blood_free', at, size);
    return r;
  }
  /** Calls name(...before, out, room). The answer is a view that holds until the next call. */
  receive(name, ...before) {
    for (;;) {
      if (!this.room) { this.room = 1 << 16; this.out = this.alloc(this.room); }
      const n = this.call(name, ...before, this.out, this.room) >>> 0;
      if (n <= this.room) return this.bytes(this.out, n);
      this.call('blood_free', this.out, this.room);
      this.room = 0;
      const more = Math.ceil(n * 1.5 / 16) * 16;
      this.out = this.alloc(more);
      this.room = more;
    }
  }
  /** Gives back the room of a large answer once nobody reads it any more: it would stay as large for the whole game. */
  slim(most = 4e6) { if (this.room > most) { this.call('blood_free', this.out, this.room); this.room = 0; } }
  text(name, ...before) { return new TextDecoder().decode(this.receive(name, ...before)); }
  /** Up to `n` numbers from a function with `out: [f32]`. */
  floats(name, n, ...before) {
    const at = this.alloc(n * 4);
    const count = Math.min(n, this.call(name, ...before, at, n) >>> 0);
    const r = Array.from(new Float32Array(this.e.memory.buffer, at, count));
    this.call('blood_free', at, n * 4);
    return r;
  }
}

/** The lines of orc_numbers as [name, value] pairs. Throws when they break the contract's rules. */
export function readNumbers(text) {
  const out = [], seen = new Set();
  for (const line of text.split('\n')) {
    if (!line) continue;
    const m = /^([A-Za-z0-9_.]+) (\S+)$/.exec(line);
    if (!m) throw new GameError(`orc_numbers wrote a line that is not \`name value\`: ${JSON.stringify(line)}`, 'A name has letters, digits, _ and . only, and a value has no spaces.');
    const [, name, value] = m;
    if (seen.has(name)) throw new GameError(`orc_numbers names ${name} twice`, 'Give each number its own name.');
    seen.add(name);
    if (/^-?(nan|inf|infinity)$/i.test(value)) throw new GameError(`the number ${name} is ${value}`, `Look for a division by zero or the root of a negative number where ${name} is computed.`);
    if (/^[-+]?[\d.]+e[-+]?\d+$/i.test(value) || /^[-+]?\d*\.\d{5,}$/.test(value)) throw new GameError(`the number ${name} is written as ${value}`, 'Numbers have at most four decimals and no exponent. Round it where orc_numbers writes it.');
    out.push([name, value === 'true' ? true : value === 'false' ? false : /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value]);
  }
  if (out[0]?.[0] !== 'state' || !STATES.includes(out[0][1])) throw new GameError(`orc_numbers has to begin with \`state\` and one of ${STATES.join(', ')}, and begins with ${JSON.stringify(text.split('\n')[0])}`, 'Let the game say in its first line whether it is being played, won or lost.');
  return out;
}

const inside = (path) => !path.startsWith('/') && !path.includes('\\') && !path.split('/').includes('..');
/** What sounds can belong to. */
export const CHANNELS = ['effects', 'music', 'speech', 'ambient'];
/** The sounds a module has, in their order: [{ name, loops, vary, file, from, long, echo, near, channel, under, keep, hush, ears, preload, packed }], `file` only for one that comes from a file, `from` and `long`,
 *  in seconds, only for a loop that is a part of one, `preload` for one that is read behind the loading page, `packed` for one that is unpacked only when it is wanted. Empty for a game without any. `odd` beside them: what its
 *  `about` asks of a sound and can't be, [{ name, wrong }], for the tools. */
export function readSounds(instance) {
  if (!instance.has('orc_sounds')) return Object.assign([], { odd: [] });
  let list;
  try { list = JSON.parse(instance.text('orc_sounds')); } catch (e) { if (e instanceof GameError) throw e; throw new GameError(`orc_sounds is not JSON: ${e.message}`, 'See "Sound" in CONTRACT.md for its form.'); }
  if (!Array.isArray(list) || !list.every((s) => typeof s?.name === 'string')) throw new GameError('orc_sounds does not have the form of the contract', 'It is a list, and each sound in it has a name and says whether it loops. See "Sound" in CONTRACT.md.');
  const odd = list.filter((s) => s.wrong), seen = new Set();
  list = list.filter((s) => !s.wrong);
  for (const { name, loops, file, from, long, echo, channel, under, hush, preload, packed } of list) {
    if (/\.(wav|mp3)$/i.test(name)) throw new GameError(`a sound is called ${JSON.stringify(name)}`, 'The name comes first and then the file: .sound_file("gate", "gate.wav").');
    if (!/^[a-z][a-z0-9_-]*$/.test(name)) throw new GameError(`a sound is called ${JSON.stringify(name)}`, 'A name begins with a small letter and has only small letters, digits, _ and -.');
    if (seen.has(name)) throw new GameError(`two sounds are called ${name}`, 'Give the game\'s own, in `.sound(..)`, `.sound_file(..)`, `.loop_file(..)` or `.loop_part(..)`, another name. If you want one of the kit\'s own to be different (pass, hit, win, ...), use `.retune(.Hit, kit.Tone { like: .Hit, .. })`.');
    if (typeof loops !== 'boolean') throw new GameError(`orc_sounds doesn't say whether ${name} loops`, 'Give it `loops`: true or false.');
    if (file !== undefined && (typeof file !== 'string' || !inside(file) || !/\.(wav|mp3)$/i.test(file))) throw new GameError(`the sound ${name} comes from the file ${JSON.stringify(file)}`, 'It has to be a .wav or an .mp3, which every browser reads, named from the folder assets/, with / between folders and without `..`.');
    if ((from !== undefined || long !== undefined) && !(file && Number.isFinite(from) && from >= 0 && Number.isFinite(long) && long >= (loops ? 0.2 : 0.01))) throw new GameError(`the part of ${name} that ${loops ? 'goes round' : 'is played'} begins at ${from} s and is ${long} s long`, loops ? 'Both are seconds in a file: .loop_part("music", "music.mp3", 0.12, 55.38) goes round from 0.12 to 55.5. It is for long loops, 0.2 s at least: a shorter one is a .wav with .loop_file.'
      : 'Both are seconds in a file: .cut("step1", "steps.wav", 0.5, 0.35) plays 0.35 s from 0.5 s on. It has to be 0.01 s long at least.');
    if (echo && (loops || file !== undefined)) throw new GameError(`the echo ${name} ${loops ? 'loops' : 'comes from a file'}`, 'An echo is worked out by the game itself, and is no loop: .echo("hall", kit.Hall { .. }).');
    if (channel !== undefined && !CHANNELS.includes(channel)) throw new GameError(`the sound ${name} belongs to the channel ${JSON.stringify(channel)}`, `There are: ${CHANNELS.join(', ')}.`);
    if (under !== undefined && !(under >= 0 && under <= 1)) throw new GameError(`${JSON.stringify(under)} is left of ${name} while somebody speaks`, 'Give it a number from 0 to 1: .under_speech(0.35).');
    if (hush !== undefined && !(Array.isArray(hush) && hush.length === 2 && hush[0] >= 0 && hush[0] <= 1 && hush[1] > 0 && hush[1] <= 10)) throw new GameError(`all others step back to ${JSON.stringify(hush)} for ${name}`, 'Give it how much of them is left, 0 to 1, and in how many seconds they are back, up to 10: .hushes("shot", 0.25, 0.5).');
    if (preload !== undefined && typeof preload !== 'boolean') throw new GameError(`orc_sounds doesn't say whether ${name} is preloaded`, 'Give it `preload`: true or false, or leave it out.');
    if (packed !== undefined && (typeof packed !== 'boolean' || (packed && (!file || (long && !loops))))) throw new GameError(`the sound ${name} can't stay packed`, 'Only one with a file of its own can, from `.sound_file`, `.loop_file` or `.loop_part`: `packed` is true or false there, or left out.');
    seen.add(name);
  }
  return Object.assign(list, { odd });
}
/** The samples of the `i`-th sound, copied out: a view would die when the module's memory grows. */
export function makeSound(instance, i) {
  for (let room = 1 << 20, tries = 0; ;) {
    const at = instance.alloc(room * 4), n = instance.call('orc_sound', i, at, room) >>> 0;
    const made = n <= room ? new Float32Array(instance.e.memory.buffer, at, n).slice() : null;
    instance.call('blood_free', at, room * 4);
    if (made) return made;
    if (n > 60 * 48000) throw new GameError(`sound ${i} is ${Math.round(n / 48000)} seconds long`, 'A minute is the most.');
    if (++tries === 3) throw new GameError(`sound ${i} gets longer each time it is asked for`, 'orc_sound has to give the same length for the same sound.');
    room = n;
  }
}

/** Why a save can't be kept, by the words of kit/save.blood. */
const UNKEPT = {
  name: () => 'the name of a value has something else than letters, digits, _ and ., or more than 64 of them',
  twice: (name) => `the value ${name} is written twice`,
  many: (name) => `${name} is one value more than the 4096 that a save can have`,
  number: (name) => `the number ${name} is infinite or none at all`,
  sign: (name) => `the text ${name} has a line end or a sign that can't be seen`,
  large: () => 'it has more than 200 KiB',
  about: () => 'the game has a `save`, and its `about` doesn\'t say .saves("name", 1), with a version from 1 on',
};
const NOTHING = { held: 0, look: [0, 0], point: [0, 0], wheel: 0 };

/** So many bytes for the card may wait in a game while it loads. */
export const WAITING = 24e6;

/** What a game says of itself in orc_about, without the values that a page may set: { name, mouse, actions, even?, font?, saves?, link? }. */
export function readAbout(instance) {
  const text = instance.text('orc_about');
  let a;
  try { a = JSON.parse(text); } catch (e) { throw new GameError(`orc_about is not JSON: ${e.message}`, 'See "Actions" in CONTRACT.md for its form.'); }
  const good = a && typeof a === 'object' && typeof a.name === 'string' && ['none', 'look', 'point'].includes(a.mouse)
    && [a.even, a.link].every((x) => [undefined, true, false].includes(x)) && Array.isArray(a.actions) && a.actions.every((x) => typeof x?.name === 'string' && Array.isArray(x.keys));
  if (!good) throw new GameError('orc_about does not have the form of the contract', 'It needs a name, mouse (none, look or point) and at most 24 actions, each with a name of its own in small letters and a list of keys. `even`, if it is there, is true or false.');
  if (a.actions.length > 24) {
    const more = a.actions.length - 25;
    throw new GameError(`the game has ${a.actions.length} actions, and at most 24 are allowed; action #25 is ${JSON.stringify(a.actions[24].name)}${more ? ` (and ${more} more)` : ''}`, 'Keep at most 24 actions in about(): share one action between keys, or remove the extra ones.');
  }
  const seen = new Set();
  for (const { name } of a.actions) {
    if (!/^[a-z][a-z0-9_-]*$/.test(name)) throw new GameError(`an action is called ${JSON.stringify(name)}`, 'An action name begins with a small letter and has only small letters, digits, _ and -.');
    if (seen.has(name)) throw new GameError(`two actions are called ${JSON.stringify(name)}`, 'Give each action in about() a name of its own.');
    seen.add(name);
  }
  if (a.thumbs !== undefined) {
    if (!Array.isArray(a.thumbs) || !a.thumbs.every((t) => typeof t?.action === 'string' && PLACES.includes(t.place) && ['string', 'undefined'].includes(typeof t.says))) throw new GameError('the `thumbs` in orc_about don\'t have the form of the contract', `Each has an action, a place (${PLACES.join(', ')}) and perhaps \`says\`.`);
    for (const { action } of a.thumbs) if (!seen.has(action)) throw new GameError(`about() says where the action ${JSON.stringify(action)} lies on a phone, and there is no such action`, `Name one of these in .thumb(..): ${[...seen].join(', ') || 'none'}.`);
  }
  if (a.font !== undefined && (typeof a.font !== 'string' || !inside(a.font) || !/\.ttf$/i.test(a.font))) throw new GameError(`the game's letters come from the file ${JSON.stringify(a.font)}`, 'It has to be a .ttf, named from the folder assets/, with / between folders and without `..`: .font("letters.ttf").');
  if (a.saves !== undefined && !(typeof a.saves === 'string' && /^[a-z0-9-]{1,64}$/.test(a.saves))) throw new GameError(`the game's save is called ${JSON.stringify(a.saves)}`, 'Its name has 1 to 64 small letters, digits and -, and its version is 1 or more: .saves("three-moons", 1).');
  if (a.seats !== undefined && !(Number.isInteger(a.seats) && a.seats >= 2 && a.seats <= MOST_SEATS)) throw new GameError(`the game is for ${JSON.stringify(a.seats)} players at once`, `From 2 to ${MOST_SEATS} can play one game: .seats(4). A game for one leaves it out.`);
  if (a.seats && !instance.has('orc_many')) throw new GameError('the game is for many, and does not export orc_many', 'Add orc_many and orc_seat to game/web.blood. A new game has that file complete: compare with `orc new`.');
  if (a.later !== undefined && !(Array.isArray(a.later) && a.later.every((p) => typeof p?.part === 'string' && Array.isArray(p.files) && p.files.every((f) => typeof f === 'string' && inside(f))))) throw new GameError('the `later` in orc_about doesn\'t have the form of the contract', 'It is a list of parts, each with a name and the files of its models and sounds: .later("cellar", ["stairs.glb", "drip.wav"]).');
  if (a.later && !(instance.has('orc_read_model') && instance.has('orc_late'))) throw new GameError('the game names parts that come later, and does not export orc_read_model and orc_late', 'Add both to game/web.blood. A new game has that file complete: compare with `orc new`.');
  if (a.link && !a.saves) throw new GameError('the game\'s progress is to go into a link, and it keeps none', 'Put .saves("three-moons", 1) into about, with `save` and `load` in the game, or take .save_link() out.');
  if (a.saves && !instance.has('orc_save')) throw new GameError('the game says that it saves, and does not export orc_save', 'Add orc_save and orc_load to game/web.blood. A new game has that file complete: compare with `orc new`.');
  return a;
}
/** The files of all parts that may come while one plays, each once. */
export const laterFiles = (about) => [...new Set((about.later ?? []).flatMap((p) => p.files))];
/** Whether the page keeps this file by itself, as it does with sounds, and the game only hears that it came. */
export const isSound = (path) => /\.(wav|mp3)$/i.test(path);
/** Where the arrow or a finger is, as orc_step takes it: right and up, -1 to 1. `even`: both in halves of the height. */
export const pointed = (x, y, width, height, even) => [even ? (x * 2 - width) / height : x / width * 2 - 1, 1 - y / height * 2];
/** A running game. */
export class Game {
  /** `forgives`: somebody plays, and a later model that never comes is no reason to stop. */
  constructor(module, { seed = 1n, level = 1, forgives = false } = {}) {
    this.forgives = forgives;
    const wrong = lacks(module);
    if (wrong.length) throw new GameError(wrong[0].what, wrong[0].fix);
    this.module = module;
    this.i = new Instance(module);
    const abi = this.i.call('orc_abi') >>> 0;
    if (abi !== ABI) throw new GameError(`the game was made for version ${abi} of the contract, and this orc knows ${ABI}`, 'Use the engine copy and the orc of the same version.');
    this.about = this.readAbout();
    this.laters = new Set(laterFiles(this.about));
    this.h = this.i.call('orc_new', BigInt.asUintN(64, BigInt(seed)), level);
    this.steps = 0;
    /** For the tools: how many steps long the picture stood still so far because a part was still on the way (`slow`). */
    this.stood = 0;
    this.wanted = 0;
    this.files = [];
    this.sounds = readSounds(this.i);
    /** What the last step asked to be heard, and how often each sound was begun since the start. */
    this.heard = '';
    /** The files of its sounds that are in a part and not here yet. */
    this.silent = new Set(this.sounds.map((s) => s.file).filter((f) => this.laters.has(f) && !this.sounds.some((s) => s.file === f && s.preload)));
    this.begun = Object.fromEntries(this.sounds.map((s) => [s.name, 0]));
    /** What was asked for and can't be heard: the first step of each name, and why. */
    this.unheard = new Map();
  }
  readAbout() {
    const about = readAbout(this.i);
    const { list, pages, wrong } = readValues(about);
    if (wrong) throw new GameError(wrong.what, wrong.fix);
    if (list.length && !this.i.has('orc_set')) throw new GameError('the game names values that a page may set, and does not export orc_set', 'Add it to game/web.blood, or take the whole file from a game that `orc new` just made.');
    /** What a page may set, and the sites that may do it from outside. */
    this.values = list;
    this.pages = pages;
    return about;
  }
  /** The bits for some action names. Throws with the names there are. */
  held(names) {
    let bits = 0;
    for (const name of names) {
      const k = this.about.actions.findIndex((a) => a.name === name);
      if (k < 0) throw new GameError(`this game has no action called ${name}`, `It has: ${this.about.actions.map((a) => a.name).join(', ') || 'none'}.`, 'play');
      bits |= 1 << k;
    }
    return bits;
  }
  /** `leans`: [action's number, how far a stick pushes it] for each that isn't pushed all the way. */
  step({ held, look, point, wheel, leans } = NOTHING) {
    if (leans && this.leans) for (const [k, far] of leans) this.i.call('orc_lean', this.h, k, far);
    this.i.call('orc_step', this.h, held, look[0], look[1], point[0], point[1], wheel);
    this.steps += 1;
    if (this.i.has('orc_heard')) this.listen();
  }
  /** Whether it can be told that a stick is pushed only partly. */
  get leans() { return this.i.has('orc_lean'); }
  /** Whether the last step wants the page to open its settings. */
  get asks() { return this.i.has('orc_asks') && this.i.call('orc_asks', this.h) === 1; }
  /** Sets a value between two steps, as the number that `judge` made of it. */
  put(name, number) {
    if (!(this.i.call('orc_set', this.h, this.values.findIndex((v) => v.name === name), number) >>> 0)) throw new GameError(`the game does not take ${number} for ${name}, though its \`about\` says that it can be that`, 'Take game/web.blood from a game that `orc new` just made. In a game for two nobody sets anything.');
  }
  /** What a word in a written play means for this value: { name, number }. Throws when there is no such value, or it can't be that. */
  value(name, word) {
    const slot = this.values.find((v) => v.name === name);
    if (!slot) throw new GameError(`this game has no value called ${name} that a page may set`, `It has: ${this.values.map((v) => v.name).join(', ') || 'none'}.`, 'play');
    const { number, why } = judge(slot, fromWord(slot, word));
    if (why) throw new GameError(`${name} can't be ${word}`, `${why}.${slot.kind === 'color' ? ' In a play without the #: set curtain 8a3b2c' : ''}`, 'play');
    return { name, number };
  }
  // ---- a game for two (pair.js)
  /** Whether two can play it: it has the functions for it. */
  get pairs() { return this.i.has('orc_two'); }
  /** Begins anew as a game for two, seen from this seat, 0 or 1; with 2 as one for one again. */
  two(seed, seat) { this.i.call('orc_two', this.h, BigInt.asUintN(64, BigInt(seed)), seat); this.anew(); }
  /** What the page has said of the player goes for the new run, too: it knows nothing of it. */
  anew() { this.steps = 0; this.heard = ''; this.holding = new Map(); if (this.inHand) this.hands(this.inHand); if (this.calms) this.calm(true); }
  other(held, look_x, look_y) { this.i.call('orc_other', this.h, held, look_x, look_y); }
  // ---- a game for many
  /** How many can play it at once, 0 when it isn't for many. */
  get seats() { return this.about.seats ?? 0; }
  /** Begins anew as a game for so many, seen from this seat, 0 the first. `two` with 2 makes it one for one again. */
  many(seed, many, seat) {
    if (!(Number.isInteger(many) && many >= 1 && many <= this.seats && Number.isInteger(seat) && seat >= 0 && seat < many)) throw new GameError(`seat ${seat} of ${many} was asked for, and the game has ${this.seats || 'none'}`, 'Seats count from 0, and `about` says with .seats(..) how many there can be.');
    this.i.call('orc_many', this.h, BigInt.asUintN(64, BigInt(seed)), many, seat);
    this.anew();
  }
  /** One step of a game for many: `all[k]` is what is pressed on seat k, [held, x, y], and nothing where nobody is. `told`: what the house says in it. */
  stepAll(all, told = []) {
    for (const text of told) this.i.send('orc_tell', new TextEncoder().encode(text), this.h);
    all.forEach((m, k) => { if (m) this.i.call('orc_seat', this.h, k, m[0], m[1], m[2]); });
    this.step();
  }
  /** All of a game for many as bytes, for a machine that comes later. Empty: this game can't. */
  whole() { return this.i.has('orc_whole') ? this.i.receive('orc_whole', this.h).slice() : new Uint8Array(0); }
  /** Goes on from there, before step `steps` counted from 0. Call `many` with the same numbers first. False: the bytes were of no use, and nothing has changed. */
  from(bytes, steps) {
    if (!this.i.has('orc_from') || !this.i.send('orc_from', bytes, this.h)) return false;
    this.anew(); this.steps = steps;
    return true;
  }
  /** Puts the game by, and gives a number for it. Whoever keeps one gives it to `drop` in the end, or the memory fills. */
  keep() { return this.i.call('orc_keep', this.h); }
  back(kept) { this.i.call('orc_back', this.h, kept); }
  /** One number for the whole of what was put by, to compare on two machines. */
  mark(kept) { return this.i.call('orc_mark', kept) >>> 0; }
  drop(kept) { this.i.call('orc_drop', kept); }
  /** The same as `heard`, asked for again: it stays until the next step. */
  hearAgain() { return this.i.has('orc_heard') ? this.i.text('orc_heard', this.h) : ''; }
  // After every step, for the page may take several for one picture.
  listen() {
    const were = this.holding ?? new Map(), once = new Set(), holding = this.holding = new Map();
    this.heard = this.i.text('orc_heard', this.h);
    for (const line of this.heard.split('\n')) {
      if (!line) continue;
      const w = line.split(' '), [what, name] = w, sound = this.sounds.find((s) => s.name === name);
      if (what === 'room' && w.length === 4 && sound?.echo && w.slice(2).every((x) => /^\d+(\.\d+)?$/.test(x))) continue;
      if (what === 'mix' && w.length === 3 && CHANNELS.includes(name) && /^\d+(\.\d+)?$/.test(w[2])) continue;
      if (what === 'soon' && w.length === 2 && sound && !sound.echo) continue;
      const why = what === 'wrong' && w.length === 3 ? w[2] : !['play', 'hold', 'follow'].includes(what) || ![4, 8, 9].includes(w.length) ? 'form' : !sound ? 'unknown' : sound.echo ? 'echo'
        : sound.loops !== (what === 'hold') ? what : w.slice(2).every((x) => /^-?\d+(\.\d+)?$/.test(x)) ? null : 'number';
      if (why) { const whose = why === 'form' ? line : name; if (!this.unheard.has(whose)) this.unheard.set(whose, { step: this.steps, why }); } else if (what === 'play') once.add(name); else if (what === 'hold') holding.set(name, (holding.get(name) ?? 0) + 1);
    }
    // As the page plays it: the same twice in a step is heard once, and a loop is begun when there are more of it than before.
    for (const name of once) this.begun[name] += 1;
    for (const [name, n] of holding) this.begun[name] += Math.max(0, n - (were.get(name) ?? 0));
  }
  /** The commands for one picture, as a copy. */
  draw(width, height, between = 1) {
    this.i.call('orc_draw', this.h, width, height, between);
    const stream = this.i.receive('orc_commands', this.h).slice();
    this.i.call('orc_clear', this.h);
    return stream;
  }
  numbersText() { return this.i.text('orc_numbers', this.h); }
  numbers() { return Object.fromEntries(readNumbers(this.numbersText())); }
  /** The game's numbers, and how often each sound was begun: `sound.pass`. That is what plays can expect. */
  told() {
    const own = this.numbers();
    if (!this.sounds.length) return own;
    const taken = Object.keys(own).find((k) => k.startsWith('sound.'));
    if (taken) throw new GameError(`the game has a number called ${taken}`, 'Names that begin with `sound.` are for how often each sound was begun. Give it another name.');
    return { ...own, ...Object.fromEntries(Object.entries(this.begun).map(([k, n]) => [`sound.${k}`, n])) };
  }
  /** Why the game can't go on. A file marked as later that never comes stops nobody who plays (`forgives`), but the tools say it. */
  problem() { return this.i.text('orc_problem', this.h) || (this.forgives ? '' : this.late().gone[0] ?? ''); }
  /** Of what may come later: which models the picture of now shows and hasn't, [{ file, things }], the names of the parts that the player stands in
   *  and that aren't whole, and why others never will be there. */
  late() {
    if (!this.about.later) return { lacks: [], waits: [], gone: [] };
    return { waits: [], ...JSON.parse(this.i.text('orc_late', this.h)) };
  }
  /** What the last picture says of itself, for the tools: { lights: { all, used, room, casting, cast, and reach in newer games } }, or nothing. */
  drawn() {
    if (!this.i.has('orc_drawn')) return {};
    const text = this.i.text('orc_drawn', this.h), form = 'It is JSON, and `lights` holds the whole numbers all, used, room, casting and cast: see cli/CONTRACT.md.';
    let d;
    try { d = JSON.parse(text); } catch { throw new GameError('orc_drawn gives no JSON', form); }
    if (!['all', 'used', 'room', 'casting', 'cast'].every((k) => Number.isInteger(d?.lights?.[k]) && d.lights[k] >= 0)) throw new GameError('orc_drawn does not have the form of the contract', form);
    return { lights: d.lights };
  }
  /** What somebody plays with now, for the words: 0 keys, 1 touch, 2 a gamepad. A game from before doesn't ask. */
  hands(which) { this.inHand = which; if (this.i.has('orc_hands')) this.i.call('orc_hands', this.h, which); }
  /** Whether the player wants less motion. */
  calm(on) { this.calms = on; this.i.call('orc_calm', this.h, on ? 1 : 0); }
  /** Whether its picture can have what the mouse did after the last step, and that: right and up, radians, for the next picture alone. */
  get turnable() { return this.i.has('orc_turned'); }
  turned(right, up) { this.i.call('orc_turned', this.h, right, up); }
  words() { return this.i.has('orc_words') ? this.i.text('orc_words', this.h) : ''; }
  camera() {
    const v = this.i.floats('orc_camera', 11, this.h);
    if (v.length !== 11) throw new GameError(`orc_camera gave ${v.length} numbers`, 'It has to give 11: eye, ahead, up, lens, near.');
    return { eye: v.slice(0, 3), ahead: v.slice(3, 6), up: v.slice(6, 9), lens: v[9] * 180 / Math.PI, near: v[10] };
  }
  /** `lens` in degrees. Without arguments the game's own camera is back. */
  look(from, to, lens = 60) {
    if (!this.i.has('orc_free_camera')) throw new GameError('this game has no free camera', 'Export orc_free_camera (CONTRACT.md), or leave --from away.');
    this.i.call('orc_free_camera', this.h, ...(from ?? [0, 0, 0]), ...(to ?? [0, 0, 0]), from ? lens * Math.PI / 180 : 0);
  }
  /** What the game's own player would do next, or null when it has none. */
  auto() {
    if (!this.i.has('orc_auto')) return null;
    const v = this.i.floats('orc_auto', 6, this.h);
    if (v.length !== 6) return null;
    return { held: v[0] >>> 0, look: [v[1], v[2]], point: [v[3], v[4]], wheel: v[5] };
  }
  /** What is to be there again at the next visit: { text }, empty for nothing, or { wrong } with the reason why it can't be kept. */
  save() {
    if (!this.about.saves) return { text: '' };
    const at = this.i.alloc(MOST_SAVE), n = this.i.call('orc_save', this.h, at, MOST_SAVE) >>> 0;
    let text;
    try {
      if (n <= MOST_SAVE) text = new TextDecoder('utf-8', { fatal: true }).decode(this.i.bytes(at, n));
    } catch { return { wrong: 'the save is not UTF-8' }; }
    finally { this.i.call('blood_free', at, MOST_SAVE); }
    if (n > MOST_SAVE) return { wrong: UNKEPT.large('-') };
    const [, name, why] = /^wrong (\S+) (\S+)/.exec(text) ?? [];
    return why ? { wrong: (Object.hasOwn(UNKEPT, why) ? UNKEPT[why] : () => `${name}: ${why}`)(name) } : { text };
  }
  /** Gives it back before the first step. False: refused, and then this game is not to be used any more. */
  load(text) {
    // A letter is a byte at least, so what is far too long isn't even looked at.
    if (!this.about.saves || text.length > MOST_SAVE || !text.isWellFormed()) return false;
    const bytes = new TextEncoder().encode(text);
    return bytes.length <= MOST_SAVE && this.i.send('orc_load', bytes, this.h) >>> 0 === 1;
  }
  /** Files the game has asked for since the last call: [{ i, path }]. */
  wants() {
    const out = [];
    if (!this.i.has('orc_want')) return out;
    for (let path; (path = this.i.text('orc_want', this.h, this.wanted)); this.wanted++) {
      if (!inside(path)) throw new GameError(`the game asks for the file ${path}`, 'Files are named from the folder assets/, with / between folders and without `..`.');
      out.push({ i: this.wanted, path, later: this.laters.has(path) });
      this.files.push(path);
      if (this.wanted > 10000) throw new GameError('the game asks for files without end', 'orc_want has to give nothing once `i` is past the last file.');
    }
    return out;
  }
  give(i, bytes) {
    this.i.send('orc_file', bytes ?? new Uint8Array(0), this.h, i, bytes ? 1 : 0);
    this.hand();
  }
  job() {
    if (!this.i.has('orc_job')) return null;
    const b = this.i.receive('orc_job', this.h);
    return b.length ? b.slice() : null;
  }
  jobDone(result) {
    this.i.send('orc_job_done', result, this.h);
    this.waiting = (this.waiting ?? 0) + result.length;
    this.hand();
  }
  /** Decoded pictures and the corners of models wait among the commands for the next picture. Many large ones would outgrow the memory a
   *  game can have, so whoever has a card (`flush`) takes them on the way, and whoever has none and looks at no picture lets them go (`drops`).
   *  A game may keep what jobs gave it somewhere else than among its commands, so the larger of the two counts. Asked without room,
   *  orc_commands only says how much there is. */
  hand() {
    if (!(this.flush || this.drops) || Math.max(this.waiting ?? 0, this.i.call('orc_commands', this.h, 16, 0) >>> 0) < WAITING) return;
    if (!this.drops) return this.sendAhead();
    this.waiting = 0;
    this.i.call('orc_clear', this.h);
  }
  /** Gives the card what is there for it so far, without a picture. */
  sendAhead() {
    if (!this.flush) return;
    this.waiting = 0;
    const stream = this.i.receive('orc_commands', this.h).slice();
    this.i.call('orc_clear', this.h);
    this.i.slim();
    this.flush(stream);
  }
  /** The tools' way with files and jobs: everything that is wanted is there before the next step. `read(path)` gives
   *  bytes or null, at once or as a promise. True when there was anything to do. */
  async settle(read) {
    for (let round = 0; ; round++) {
      let busy = false;
      for (const { i, path, later } of this.wants()) {
        const bytes = await read(path);
        // `slow` keeps it back for as long as a visitor's line would take (Line, below)
        if (later && bytes && this.slow && this.steps) this.slow.sends(i, bytes, this.steps + this.stood, path);
        else this.reads(i, bytes, later, path);
        busy = true;
      }
      for (const { i, bytes, path } of this.slow?.here(this.steps + this.stood) ?? []) { this.reads(i, bytes, true, path); busy = true; }
      for (let job; (job = this.job()); busy = true) {
        // With `forgets`, a new instance does each job: a job must not count on what another one left behind.
        if (!this.helper || this.forgets) this.helper = new Instance(this.module);
        this.jobDone(runJob(this.helper, job));
      }
      if (!busy) return round > 0;
      if (round > 1000) throw new GameError('the game hands out work without end', 'A finished job must not lead to the same job again.');
    }
  }
  /** Gives it a file. A later model is made ready first, as a thread beside the page does it for a player. */
  reads(i, bytes, later, path) {
    if (later && bytes && isSound(path)) { this.silent.delete(path); return this.give(i, new Uint8Array(0)); }
    if (!later || !bytes) return this.give(i, bytes);
    if (!this.helper || this.forgets) this.helper = new Instance(this.module);
    this.jobDone(readModel(this.helper, i, bytes));
  }
  /** Milliseconds between two pictures, and of the card's work on one. Only for how the picture is made. */
  /** How many dots the light was worked out for: wide, high. */
  sharp() { return this.i.has('orc_sharp') ? this.i.floats('orc_sharp', 2, this.h) : []; }
  took(between, work) { this.i.call('orc_took', this.h, between, work); }
  memory() { return this.i.e.memory.buffer.byteLength; }
  free() { this.i.call('orc_free', this.h); }
}

/** A visitor's line for the tools, in steps of the game: so a play finds the same holes each time. One file comes after the other. */
export class Line {
  constructor(megabits) { this.each = megabits * 1e6 / 8 / STEPS; this.files = []; this.step = 0; }
  sends(i, bytes, step, path) { if (!this.files.length) this.step = step; this.files.push({ i, bytes, path, left: bytes.length }); }
  here(steps) {
    let room = Math.max(0, steps - this.step) * this.each;
    this.step = steps;
    const out = [];
    while (this.files.length && room > 0) {
      const [f] = this.files, n = Math.min(room, f.left);
      room -= n;
      f.left -= n;
      if (f.left > 0) break;
      out.push(this.files.shift());
    }
    return out;
  }
}
/** The bytes of a later model made into what `orc_job_done` takes, in an instance that knows nothing of the game. */
export function readModel(instance, i, bytes) {
  const size = Math.max(1, bytes.length), at = instance.alloc(size);
  instance.bytes(at, bytes.length).set(bytes);
  const r = instance.receive('orc_read_model', i, at, bytes.length).slice();
  instance.call('blood_free', at, size);
  return r;
}
/** One job in an instance that knows nothing of the game. */
export function runJob(instance, job) {
  const size = Math.max(1, job.length), at = instance.alloc(size);
  instance.bytes(at, job.length).set(job);
  const r = instance.receive('orc_run_job', at, job.length).slice();
  instance.call('blood_free', at, size);
  return r;
}
