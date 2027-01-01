// The start page of every game: ?seed=7, ?level=low|medium|high. With ?tool it does nothing by itself, and `orc see`
// steps and draws the game through `window.orc`.
import { CHANNELS, Game, Line, STEPS, isSound, pointed } from './game.js';
import { Again, PAUSES, findCard, seen } from './again.js';
import { Host } from './host.js';
import { Bench } from './bench.js';
import { Comfort } from './comfort.js';
import { Keys } from './keys.js';
import { Once } from './once.js';
import { Pads, TURN } from './pad.js';
import { LEVELS, Player } from './play.js';
import { Friends } from './friends.js';
import { FriendsPanel } from './friends-panel.js';
import { Many } from './many.js';
import { Pair } from './pair.js';
import { invited } from './invited.js';
import { isLink, linkable, makeLink } from './link.js';
import { Keeper } from './saves.js';
import { Settings } from './settings.js';
import { Retold, Sounds, decoded, SoundLog, mixed, opus, readHeard } from './sound.js';
import { Touch, layout, playable } from './touch.js';
import { Values, listen } from './values.js';
import { Words, readWords } from './words.js';

document.querySelector('#late')?.remove();
const canvas = document.querySelector('canvas'), stopped = document.querySelector('#stop');
const params = new URLSearchParams(location.search), tool = params.has('tool');
const problems = [];
/** `orc open` says so in its page: whoever makes a game has to read why it fell, and whoever plays wants to go on. */
const making = !!document.querySelector('meta[name="orc-making"]'), again = new Again();
/** What the game is drawn with. */
let drawnBy = 'card';
/** A phone or a tablet: its first pointer is a finger. ?touch=1 and ?touch=0 say it by hand. */
const phone = !tool && (params.has('touch') ? params.get('touch') !== '0' : matchMedia('(pointer: coarse)').matches);
let running = true, workers = [], sound = null, maker = null, own = null, touch = null, keys = null, comfort = new Comfort();
// A page that holds the whole game in one file (orc publish --one-file) hands out its files and workers itself.
const { get, worker } = globalThis.orcInside ?? { get: (name) => fetch(name), worker: (name) => new Worker(`${name}.js`, { type: 'module' }) };

/** What a page that shows this game in a frame may know of it from the first moment on, and may ask of it: see `listen` in values.js and embed.js. */
const shown = { values: null,
  // The page says whom the game listens to (pageOf in project.mjs), so that a browser that can't draw it can tell them so. The game itself says it again.
  pages: document.querySelector('meta[name="orc-listens"]')?.content.split(' ') ?? null, numbers: () => null, rests: false, why: '', asks: false, hush() {} };
if (!tool) listen(() => shown.values, () => shown.pages, { told: (text) => console.warn(text), numbers: () => shown.numbers(),
  // One that lost a part on the way may be about to load itself anew (lost.js): it has failed once it says so.
  state: () => (running || stopped.hidden ? { is: begun ? 'playing' : 'loading', part: begun ? 1 : coming.part(), rests: shown.rests, since: performance.timeOrigin, ...(!begun && !stopped.hidden && { asks: true }) } : { is: 'failed', part: 0, rests: false, since: performance.timeOrigin, why: shown.why, ...(shown.asks && { asks: true }) }), rest: (on) => { shown.rests = on; shown.hush(); } });

/** What doesn't come is asked for again a little later: a line drops for a moment, and a site may just be renewed. `ask` gets the number of
 *  the try and gives null for nothing. Null at last. */
const waits = tool || globalThis.orcInside ? [] : [300, 1000, 3000];
async function patiently(ask, over = () => false) {
  for (let i = 0; ; i++) {
    const it = await Promise.resolve(i).then(ask).catch(() => null);
    if (it || i >= waits.length || !running || over()) return it;
    await new Promise((done) => { setTimeout(done, waits[i]); });
    coming.news = performance.now();
  }
}
/** What the game's own page imports though the site says that it isn't there. A browser says of that only that the page didn't come. */
async function absent(at) {
  const ask = (a) => fetch(a, { signal: AbortSignal.timeout(5000) }), text = await ask(at).then((a) => (a.ok ? a.text() : '')).catch(() => '');
  const from = [...text.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '').matchAll(/(?:\bfrom|\bimport)\s*['"](\.[^'"]+)['"]/g)].map((m) => new URL(m[1], at).href);
  const there = await Promise.all(from.map((a) => ask(a).then((b) => b.status !== 404, () => true)));
  return from.find((_, i) => !there[i])?.slice(new URL('.', location.href).href.length) ?? '';
}
/** The game can't begin without a part that didn't come (index.html). */
function lost(text) {
  note({ kind: 'file', text });
  if (!running || begun) return;
  shown.why = 'The game didn’t load completely.';
  if (!globalThis.orcLost) return stop('The game didn’t load completely', 'A part of it got lost on the way. Check that you are online, then load the page again.');
  ends();
  shown.asks = true;      // its button to try again
  globalThis.orcLost();
}
let begun = false;
/** Whether a file or the graphics card failed: then what the game stops on may not be its save's fault. */
let beside = false;
/** Keeps the player's progress at once, before the page stops or goes. */
let keepNow = () => {};
/** Why a game that is only looked at doesn't begin again: its progress came out of a link, and that isn't in the address any more. */
const LOOKED = 'You were looking at somebody’s progress: open their link again to go on with it.';
/** Whether others play along or are about to, and a link has to wait until they have ended. */
let busy = () => false;
/** A link that is opened while the page is there already. */
const follow = () => { if (isLink(location.hash) && !busy()) { keepNow(); location.reload(); } };

function note(p) { if (p.kind === 'file' || p.kind === 'card') beside = true; if (problems.length < 50 && !problems.some((q) => q.kind === p.kind && q.text === p.text && q.line === p.line)) { problems.push(p); if (!tool) console.error(p.text); } }      // a visitor's browser keeps it, and orc publish reads it there
/** Nothing runs or sounds any more. */
function ends() {
  running = false;
  for (const w of workers) w.terminate();
  maker?.terminate();
  sound?.close();
  if (document.pointerLockElement) document.exitPointerLock();
}
/** Ends the game with a sentence for whoever plays. `again`: what a button says that loads the page anew. */
function stop(title, text, again) {
  if (!running) return;
  ends();
  shown.why = `${title}. ${text}`;
  document.querySelector('#loading')?.remove();
  document.querySelector('#again').hidden = true;      // it would still say that the game goes on
  stopped.hidden = false;
  stopped.querySelector('h1').textContent = title;
  stopped.querySelector('p').textContent = text;
  if (!again) return;
  shown.asks = true;
  const button = stopped.appendChild(document.createElement('button'));
  button.textContent = again;
  button.onclick = () => location.reload();
  // Two games in one page: the one that stops doesn't take the keys away from the one that is played
  if (parent === globalThis || document.hasFocus()) button.focus();
}

/** The game fell. It begins again by itself, from its save if it has one. `stays`: why it is better that whoever plays decides, or ''. */
async function fall(title, text, stays) {
  if (!running) return;
  const why = busy() ? 'This is a game with others, so it doesn’t start again by itself: you would leave it.' : stays;
  if (making || why || !again.fell(drawnBy)) { stop(title, `${text} ${why}`.trim(), 'Start again'); return; }
  ends();
  await seen();
  location.reload();
}
/** One sentence over the game, for a few seconds. */
function remark(text) {
  const e = document.querySelector('#again');
  e.textContent = text;
  e.hidden = false;
  setTimeout(() => { e.hidden = true; }, 8000);
}

async function open() {
  const no = (text) => Object.assign(new Error(text), { kind: 'card' });
  if (!isSecureContext) throw no('Browsers draw such games only from a safe address: one that begins with https, or 127.0.0.1 on your own computer. Open the game under such an address.');
  if (!navigator.gpu) throw no(`This browser can’t draw the game: it has no WebGPU. ${phone ? 'An iPhone or iPad needs iOS 26 or newer, an Android phone a current Chrome and Android 12 or newer.' : 'Open the same address in a current Chrome or Edge, or on a Mac in Safari 26 or newer.'}`);
  const card = await findCard(navigator.gpu, tool && !params.has('card') ? { forceFallbackAdapter: true } : { powerPreference: 'high-performance' }, tool ? [] : PAUSES);
  if (!card) throw no(`Your browser finds no graphics card that it may use. First: in its settings, turn hardware acceleration (also called graphics acceleration) on, and start it again.${/Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent) ? ' On Linux, Chrome also needs this: open chrome://flags, set “Unsafe WebGPU Support” and “Vulkan” to Enabled, and start it again.' : ''} If that doesn’t help, bring the graphics driver up to date.`);
  const { adapter, device } = card, fallback = !!(adapter.info?.isFallbackAdapter ?? adapter.isFallbackAdapter);
  if (fallback) drawnBy = 'software';
  const code = await patiently(async () => { const answer = await get('game.wasm'); return answer.ok ? pieces('game.wasm', answer) : null; });
  coming.done.add('game.wasm');
  if (!code) throw Object.assign(new Error('The game itself could not be loaded.'), { kind: 'file', lost: true });
  const module = await WebAssembly.compile(code);
  // two can only play together with the same game: its fingerprint says so
  const build = crypto.subtle.digest('SHA-256', code).then((b) => [...new Uint8Array(b).slice(0, 12)].map((x) => x.toString(16).padStart(2, '0')).join(''));
  const level = LEVELS[params.get('level')] ?? (phone ? 0 : 2), seed = /^\d+$/.test(params.get('seed') ?? '') ? BigInt(params.get('seed'))
    // a visitor gets a game of its own each time; `orc see` and written plays say theirs, or get the first
    : params.has('tool') ? 1n : BigInt(crypto.getRandomValues(new Uint32Array(1))[0]);
  const anew = () => new Game(module, { seed, level, forgives: !tool });
  // `guest`: somebody's progress out of a link, which is only looked at.
  let game = anew(), keeper = null, guest = null;
  // Whoever names a seed wants that game from its beginning, and the tools want it every time.
  if (game.about.saves && !tool && !params.has('seed')) {
    keeper = new Keeper(game.about.saves, { say: (text) => note({ kind: 'save', text }), away: () => stop('The game goes on in another tab', 'It was played further there. This page has stopped, so that nothing of that gets lost.', 'Go on here') });
    if (game.about.link) addEventListener('hashchange', follow);
    if (game.about.link && isLink(location.hash)) guest = await invited(stopped, game.about.saves, keeper, anew);
    if (guest !== null) { keeper = null; game.load(guest); } else game = keeper.begin(game, anew);
  }
  document.title = game.about.name;
  shown.pages = game.pages;
  // A game may bring a page of its own (assets/page/page.js): it sets the words and signs, holds actions of its own and can pause.
  const named = document.querySelector('meta[name="orc-page"]')?.content;
  if (named) {
    // A browser may remember an address that failed, so a second try has another one. A fault in the page itself is none of the line's: it is said at once.
    let why, its = false;
    const page = globalThis.orcInside ? await globalThis.orcInside.page(named) : await patiently((i) => { const at = new URL(named, location.href); if (i) at.searchParams.set('again', i); return import(at.href).catch((e) => { why = e; its = !/dynamically imported module|importing a module script/i.test(e.message); throw e; }); }, () => its);
    const gone = page || its ? '' : await absent(new URL(named, location.href));
    if (gone) throw new Error(`${named} imports ${gone}, and that isn't there.`);
    if (its) throw why;
    if (!page) throw Object.assign(why ?? new Error('The page of the game could not be loaded.'), { kind: 'file', lost: true });
    own = await page.default({ tool, canvas, params, phone });
  }
  const host = new Host(device, canvas, note);
  coming.host = host;
  game.flush = (stream) => host.run(stream);
  // The card begins with the drawing programs while the files are still on their way.
  if (!tool) { host.sideBySide(true); game.sendAhead(); }
  device.lost.then(({ message, reason }) => { if (reason !== 'destroyed') { note({ kind: 'card', text: `the graphics card was lost: ${message}` }); keepNow(); fall('The graphics card stopped responding', 'If it keeps happening, close other windows and programs that draw a lot.', guest === null ? '' : LOOKED); } });
  return { game, host, module, keeper, guest, card: { fallback, name: [adapter.info?.vendor, adapter.info?.architecture, adapter.info?.description].filter(Boolean).join(' ') }, build: await build, letters: ownLetters(game.about.font), words: new Words(document.querySelector('#words')) };
}
// What the parts of loading take until this visit has measured them, in milliseconds. A cold browser on a middling card took 8 seconds for the
// programs of a large game.
const FILES = 6000, PROGRAMS = 8000, PICTURE = 1000;
/** What comes over the line before the game begins. Many hosts pack files on the way and then don't say how long they are,
 *  so `orc publish` and `orc open` write the sizes into the page. Without them every file counts the same. */
const coming = {
  sizes: JSON.parse(document.querySelector('#orc-files')?.textContent || 'null'),
  got: new Map(), far: new Map(), tries: new Map(), done: new Set(), wanted: null, news: performance.now(), most: 0, from: performance.now(), at: performance.now(),
  // what is made of the files, asked for and there: pictures unpacked by the workers, drawing programs by the card
  asked: 0, made: 0, host: null,
  heard(name, bytes = 0) { this.news = performance.now(); this.got.set(name, (this.got.get(name) ?? 0) + bytes); },
  /** Milliseconds that are probably left, from what this visit has measured so far, and how much of the files is there, 0 to 1. */
  left(now = performance.now()) {
    const all = this.wanted ? ['game.wasm', ...this.wanted] : this.sizes ? Object.keys(this.sizes).filter((n) => !n.startsWith('assets/engine/')) : ['game.wasm'], known = (n) => this.sizes?.[n] > 0;
    let there = 0, whole = 0;
    // One that isn't in the folder, or is empty, weighs next to nothing and takes nothing from the others.
    for (const n of all) { const size = known(n) ? this.sizes[n] : 1; whole += size; there += this.done.has(n) ? size : known(n) ? Math.min(this.got.get(n) ?? 0, size * 0.99) : 0; }
    const share = there / whole, gone = now - this.from, files = share ? gone * (1 - share) / share : Math.max(FILES, gone * 4);
    // Before the game itself is there nobody knows how many programs it wants. Later: between what a card usually takes for them and
    // what the ones that are there have taken, because the small ones are there long before the large ones.
    const asked = this.asked + (this.host?.asked ?? 0), made = this.made + (this.host?.made ?? 0);
    if (asked) this.began ??= now;
    let work = this.host ? 0 : PROGRAMS;
    if (asked > made) { const t = now - this.began, usual = Math.max(PROGRAMS - t, t / 4); work = made && t > 500 ? Math.sqrt(usual * Math.max(t * (asked - made) / made, t / 8)) : usual; }
    // Files come while programs are made, but the game itself has to be there first.
    // Once only the first picture is left, each second that it takes longer makes the guess longer, too.
    this.only = this.host && !work && share > 0.98 ? this.only ?? now : null;
    return { ms: (this.host ? Math.max(files, work) : files + work) + PICTURE + (this.only === null ? 0 : now - this.only), share: this.wanted || this.sizes ? share : share / 10 };
  },
  /** How much of the wait is over, 0 to below 1, and never back. What is still open shrinks as the time that is left does, so it rises evenly
   *  where the guess is right, and only faster or slower where it was wrong: it never jumps. With no files there it stays below a fifth. */
  part(now = performance.now()) {
    const { ms, share } = this.left(now), next = 1 - (1 - this.most) * ms / (ms + now - this.at);
    this.at = now;
    return (this.most = Math.max(this.most, Math.min(next, 0.99, 0.2 + 0.8 * share)));
  },
};
/** The bytes of an answer, told piece by piece as they arrive. Null when it breaks off. */
async function pieces(name, answer) {
  try {
    if (!answer.body) return new Uint8Array(await answer.arrayBuffer());
    const parts = [], from = answer.body.getReader();
    let there = 0;
    coming.tries.set(name, (coming.tries.get(name) ?? 0) + 1);      // since it last got further
    for (let r; !(r = await from.read()).done;) {
      parts.push(r.value);
      coming.heard(name, r.value.length);
      there += r.value.length;
      // A file that breaks off at the same place each time is no news for whoever waits. The next try after one that got further is: on a slow line
      // it takes long to get as far again. So is an empty piece, which says that a part that other files have, too, is on its way (unpack.js).
      if (there > (coming.far.get(name) ?? 0)) { coming.far.set(name, there); coming.tries.set(name, 1); } else if (coming.tries.get(name) > 2) continue;
      coming.came = performance.now();
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  } catch { return null; }
}
const address = (path) => `assets/${path.split('/').map(encodeURIComponent).join('/')}`;
/** On a phone the lighter copy of a file, if the game has one in assets/light/. */
const lighter = (path) => (phone && coming.sizes?.[`assets/light/${path}`] ? `light/${path}` : path);
async function file(asked, needed = true, told = {}) {
  const path = lighter(asked), name = `assets/${path}`;
  // one that isn't in the folder at all won't come later either
  let missing = false;
  const bytes = await patiently(async () => { told.refused = false; const answer = await get(address(path)); told.refused = answer.status >= 400 && answer.status < 500; missing = !answer.ok && !coming.sizes?.[name]; return answer.ok ? pieces(name, answer) : null; }, () => missing);
  coming.done.add(name);
  coming.heard(name);
  if (bytes) return bytes;
  // A game in one file has only those of the engine's surfaces that orc publish knew of, and it said which it left out.
  if (!(globalThis.orcInside && path.startsWith('engine/'))) { const text = `assets/${path} didn't come`; if (needed && coming.sizes?.[name] && !tool) lost(text); else note({ kind: 'file', text }); }
  return null;
}

/** The game's own letters. Ours stay behind them, and take over when they don't come. */
async function ownLetters(font) {
  const bytes = font && await file(font, false);
  if (!bytes) return;
  try { document.fonts.add(await new FontFace('Own', bytes, { weight: '600' }).load()); } catch { note({ kind: 'file', text: `assets/${font} can't be read as a font` }); }
}

/** Controls for fingers, wherever some may come. A page of the game's own that says anything of `touch` is left alone with it: it has its own, or wants none. */
function thumbs(game) {
  const lay = layout(game.about);
  if ((own && own.touch !== undefined) || !playable(lay) || !(tool ? params.has('phone') : phone || matchMedia('(any-pointer: coarse)').matches)) return null;
  return new Touch(game.about.name, lay, { on: phone || tool, changed: (on) => { if (!tool) game.hands(on ? 1 : 0); } });
}
/** What lies over the picture, after each one: the words, by the game's own page if it has one, and what the thumbs have. */
function writes(game, words, now) {
  const width = innerWidth, height = innerHeight;
  if (touch) { touch.show(/^state (\w+)/.exec(game.numbersText())?.[1], !!(own?.paused || own?.alone)); words.room = touch.room; }
  Object.assign(words, { letters: comfort.letters, ground: comfort.ground });
  const text = keys.said(game.words());
  if (own) own.show({ numbers: game.numbers(), texts: readWords(text), now, width, height }); else words.show(text, width, height);
}

/** A phone or a tablet without a mouse has most likely no keys either. It says so before the game begins and runs its
 *  battery down. Whoever has a keyboard all the same presses a key, and a tap goes on to look. */
async function keyboard({ actions }) {
  const byKeys = actions.some((a) => a.keys.length && !a.keys.some((k) => k.startsWith('Mouse')));
  const pad = () => { try { return own?.pad !== false && navigator.getGamepads().some((p) => p); } catch { return false; } };
  if (own?.touch || touch || !byKeys || pad() || !matchMedia('(any-pointer: coarse)').matches || matchMedia('(any-pointer: fine)').matches) return;
  stopped.hidden = false;
  stopped.querySelector('h1').textContent = 'This game needs a keyboard';
  stopped.querySelector('p').textContent = 'Open the same address on a computer to play it. If you have a keyboard here, press any key, or a button of a gamepad. To look at it without playing, tap the screen.';
  await new Promise((done) => { for (const e of ['keydown', 'click', 'gamepadconnected']) addEventListener(e, done, { once: true }); });
  if (running) stopped.hidden = true;      // meanwhile the card may be lost, and that has to stay on the page
}

/** The game's sounds, made in a worker of their own that holds nothing up, once the game asks for the first. A click or a key
 *  of any kind lets them begin. A game without any is left alone: no worker, no M. */
function sounds({ game, module }) {
  if (!game.sounds.length) return null;
  const made = new Map(), order = [], files = game.sounds.filter((s) => s.file).map((s) => s.file), bytes = new Map(), unread = [...files];
  const tones = [...game.sounds.keys()].filter((i) => !game.sounds[i].file), early = tones.filter((i) => game.sounds[i].preload), before = new Set(game.sounds.filter((s) => s.file && s.preload).map((s) => s.file));
  // Files come once the game stands, so that it doesn't wait for them, and are there when the first sound is asked for. The waiting page hears nothing
  // of them. Only what is preloaded comes behind it like the pictures, and one that doesn't come stops no game.
  const later = (f) => patiently(() => get(address(lighter(f))).then((a) => (a.ok ? a.arrayBuffer() : null))).then((b) => { if (!b) note({ kind: 'file', text: `assets/${f} didn't come` }); return b; });
  // One of a part comes when the game wants the part (orc_want), and `gives` brings it.
  const apart = new Map([...game.laters].filter((f) => isSound(f) && !before.has(f)).map((f) => { let gives; const it = new Promise((done) => { gives = done; }); return [f, { it, gives }]; }));
  const fetched = (f) => apart.get(f)?.it ?? bytes.get(f) ?? bytes.set(f, before.has(f) ? file(f, false).then((b) => b?.slice().buffer) : later(f)).get(f);
  // Many cuts of one file are one buffer: it is unpacked once.
  const whole = new Map(), read = (s) => { if (!s.long || s.packed) return unpacked(s); if (whole.has(s.file)) unread.splice(unread.indexOf(s.file), 1); else whole.set(s.file, unpacked({ file: s.file, loops: true })); return whole.get(s.file); };
  const unpacked = async ({ file: f, loops, packed }) => {
    const b = await fetched(f);
    // as it came it isn't needed any more once every sound of that file has it, but one that is let go is unpacked from it again
    if (!packed) unread.splice(unread.indexOf(f), 1);
    if (!unread.includes(f)) bytes.delete(f);
    if (!b || !globalThis.OfflineAudioContext) return null;
    // a copy, for a file may be two sounds, and decoding takes the bytes away
    try { return { buffer: await decoded(new Uint8Array(b.slice(0)), !loops) }; } catch { note({ kind: 'file', text: `assets/${f} can't be read as a sound` }); return null; }
  };
  let promised = null;
  const startTones = (want) => {
    promised = new Map();
    for (const i of want) promised.set(i, made.has(i) ? null : new Promise((done) => { made.set(i, done); }));
    const w = maker = worker('sound-worker');
    const finish = () => { w.terminate(); for (const done of made.values()) done(null); };      // whatever didn't come by now never will
    w.onmessage = ({ data }) => { if (data.done) finish(); else { coming.news = performance.now(); made.get(data.i)?.(data.samples && { samples: data.samples, channels: game.sounds[data.i].echo ? 2 : 1 }); } };
    w.onerror = (e) => { e.preventDefault(); finish(); };
    w.postMessage({ module, order: want });
  };
  const make = (i) => {
    if (game.sounds[i].file) return read(game.sounds[i]);
    if (!promised && early.length) startTones([...early, ...tones.filter((k) => !early.includes(k))]);
    if (promised) return promised.get(i);
    return new Promise((done) => {
      made.set(i, done);
      order.push(i);
      if (order.length === tones.length) startTones(order);      // all of them are asked for at once, in the order in which they are wanted
    });
  };
  const own = game.about.actions.some((a) => a.keys.includes('KeyM')), sign = document.querySelector('#sound');
  let gone = 0;
  const show = () => { sign.textContent = s.off ? 'Sound off (M)' : 'Sound on (M)'; sign.hidden = false; clearTimeout(gone); gone = setTimeout(() => { sign.hidden = true; }, 1500); };
  // If it was turned off another day, nobody should look for the reason.
  const s = new Sounds(game.sounds, make, { keep: !own, used: () => { if (s.off) show(); } });
  s.before = [...before];
  s.fetch = () => files.forEach((f) => before.has(f) || apart.has(f) || fetched(f));
  s.gives = (f, b) => apart.get(f)?.gives(b && b.slice().buffer);
  for (const e of ['keydown', 'pointerdown', 'click', 'touchend']) addEventListener(e, () => s.wake(), { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => s.sleep(document.hidden));
  if (!own) addEventListener('keydown', (e) => { if (s.used && e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { s.mute(); show(); } });
  window.orcSound = { stats: () => s.report() };
  return s;
}

const AWAY = 2;      // pictures that may wait for the card: one it works on, and the next
const PAUSE = 1500;      // milliseconds between two pictures
/** The page over everything while the game comes: its logo (assets/page/logo.svg, .webp or .png) or else its name, first without colour, and the
 *  colour rises through it. It moves by transforms and opacity alone, so it goes on while shaders keep this script busy (index.html, #loading). */
function curtain(name) {
  const page = document.createElement('div'), mark = page.appendChild(document.createElement('span')), logo = document.querySelector('meta[name="orc-logo"]')?.content, from = performance.now();
  page.id = 'loading';
  page.setAttribute('role', 'status');
  mark.className = 'mark';
  mark.setAttribute('role', 'progressbar');
  // three times the same: grey, in colour, and glowing where the colour has got to
  const copies = ['grey', 'rise', 'edge'].map((c) => { const e = mark.appendChild(document.createElement('span')); e.className = c; if (c !== 'grey') e.setAttribute('aria-hidden', 'true'); return c === 'grey' ? e : e.appendChild(document.createElement('span')); });
  const write = (text) => {
    mark.setAttribute('aria-label', text);
    if (mark.classList.contains('drawn')) return;
    mark.style.setProperty('--letters', Math.max(8, text.length));
    copies.forEach((e, i) => { if (i) e.dataset.name = text; else e.textContent = text; });
  };
  const draw = async () => {
    const shape = async (src) => { const i = new Image(); i.alt = ''; i.src = src; await i.decode(); return i; };
    let src = logo;
    if (globalThis.orcInside) { const kind = logo.endsWith('.svg') ? 'svg+xml' : logo.split('.').pop(); src = URL.createObjectURL(new Blob([await (await get(logo)).arrayBuffer()], { type: `image/${kind}` })); }
    const first = await shape(src);
    // one without a size of its own gives none, and is taken for a wide one
    mark.style.setProperty('--ratio', first.naturalWidth && first.naturalHeight ? first.naturalWidth / first.naturalHeight : 3);
    mark.classList.add('drawn');
    copies.forEach((e, i) => { delete e.dataset.name; e.replaceChildren(i ? first.cloneNode() : first); });      // the name may stand there already
  };
  mark.setAttribute('aria-label', name);
  if (logo) draw().catch(() => { note({ kind: 'file', text: `${logo} can't be shown as a picture` }); write(mark.getAttribute('aria-label')); }); else write(name);
  stopped.before(page);      // whatever stops the game has to be seen over it
  let glides = false;
  const show = (part) => { if (!glides) mark.style.setProperty('--part', part.toFixed(4)); mark.setAttribute('aria-valuenow', Math.round(part * 100)); };
  show(0);
  return {
    name: write, show,
    /** The last bit, while the first picture keeps this script busy: the browser moves the colour by itself, slower and slower. */
    async glide(part) { glides = true; page.classList.add('glides'); mark.style.setProperty('--part', (1 - (1 - part) / 5).toFixed(4)); await new Promise((done) => { setTimeout(done, 40); }); },
    /** All of it in colour. Whoever has waited sees that for a moment; who hasn't is not held up. */
    async full() { glides = false; page.classList.remove('glides'); show(1); page.classList.add('full'); if (performance.now() - from > 1000 && !document.hidden) await new Promise((done) => { setTimeout(done, 600); }); },
    /** The game goes on beneath while it fades. */
    end() { page.classList.add('gone'); setTimeout(() => page.remove(), 400); },
  };
}
const PATIENCE = 20000;      // milliseconds in which nothing at all arrives; then the game begins with what is there

/** What this browser keeps for the visitor, if it does. */
const store = () => { try { return localStorage; } catch { return null; } };
/** How many places are parts that come later: each picture from the second on asks for the programs of one of them. */
const ahead = ({ places = [], later = [] }) => places.filter((name) => later.some((l) => l.part === name)).length;
/** For whoever plays: the game's steps follow the clock here, and only here. */
function live({ game, host, module, keeper, guest, build, letters, words }, cover) {
  const pressed = new Set(), taps = new Set(), { actions, mouse, even } = game.about, pads = new Pads(() => (own?.pad === false ? [] : navigator.getGamepads?.()));
  keys = new Keys(game.about, store());
  comfort = new Comfort(store(), matchMedia('(prefers-reduced-motion: reduce)'));
  // A page of the game's own opens the settings itself.
  keys.opens = !own && actions.some((a) => a.keys.length);
  navigator.keyboard?.getLayoutMap?.().then((m) => { keys.how.layout = m; }, () => {});      // what is printed on this keyboard
  const look = [0, 0], point = [0, 0];
  let wheel = 0;
  /** The view turns so far, right and up, radians: by the page's own measure, and as fast and which way round the player wants it. */
  const turns = (what, right, up) => { const [x, y] = comfort.turns(what); look[0] += right * x * (own?.look.x ?? 1); look[1] += up * y * (own?.look.y ?? 1); };
  const down = (code) => { pressed.add(code); taps.add(code); }, up = (code) => pressed.delete(code), none = () => { pressed.clear(); taps.clear(); };
  /** Whether a pad was used last: the words say so then, and what lay there for fingers goes. */
  const used = (pad) => { if (keys.pad === pad) return; keys.pad = pad; if (pad) touch?.use(false); game.hands(pad ? 2 : touch?.on ? 1 : 0); };
  let locked = false;      // the mouse was held when the settings came
  let panel = null;        // what friends are invited with, on a page that isn't the game's own
  const progress = !game.about.link || (!keeper && guest === null) ? null : {
    guest: () => solo && guest !== null,
    /** { href } or { why }. Of a game for two there is none, and of what is only looked at it is the link that was opened. */
    async link() {
      if (!linkable(location.href)) return { why: 'A link needs the game on a web page' };
      const { text, wrong } = guest === null ? game.save() : { text: guest };
      if (!text) return { why: wrong ? 'This progress can\'t be put into a link' : 'There is no progress to share' };
      const href = await makeLink(game.about.saves, text, location.href).catch(() => null);
      return href ? { href } : { why: 'This progress is too long for a link' };
    },
    earlier: () => solo && !!keeper?.hasBefore(),
    /** False when the two couldn't be changed. */
    back() {
      if (!keeper) { location.reload(); return true; }
      keepNow();
      if (keeper.look()) return true;
      if (!keeper.back()) return false;
      keeper.gone = true;
      location.reload();
      return true;
    },
  };
  const has = CHANNELS.filter((c) => game.sounds.some((s) => !s.echo && (s.channel ?? 'effects') === c)), louder = () => sound?.chosen(comfort.loudIn(has));
  const once = new Once(actions, (kind) => comfort.once(kind)), state = () => /^state (\w+)/.exec(game.numbersText())?.[1];
  const settings = new Settings(keys, pads, comfort, { progress, once: once.has, kinds: has, sounds: louder, friends: own || !game.seats || mouse === 'point' ? null : () => panel.shows(true), calms: game.i.has('orc_calm'), looks: mouse === 'look', own: !!own?.turned, fingers: () => !!touch?.on, used, turns(on) { none(); look.fill(0); if (on) { locked = document.pointerLockElement === canvas; if (locked) document.exitPointerLock(); } else if (locked && !own) take().catch(() => {}); } });
  const halted = () => !!(own?.paused || settings.open || panel?.open);
  /** What the gamepads do now, as if it were keys. A window in the background hears nothing of them. */
  const padded = () => {
    const now = pads.poll(document.hidden || !document.hasFocus());
    keys.how.sony = pads.sony;
    if (pads.plays) used(true);
    now.released.forEach(up);
    for (const c of settings.pad(now.pressed)) if (keys.known.has(c)) { down(c); sound?.wake(); }
    // A stick that is still held after a pause goes on; a button wants to be pressed anew.
    for (const c of pads.down) if (c.startsWith('PadStick')) pressed.add(c);
  };
  /** Ctrl, Alt or the system's key is down, and the game doesn't have it itself: the browser's own shortcut. */
  const browsers = (e) => [['ctrlKey', 'Control'], ['altKey', 'Alt'], ['metaKey', 'Meta']].some(([is, key]) => e[is] && !keys.known.has(`${key}Left`) && !keys.known.has(`${key}Right`));
  addEventListener('keydown', (e) => {
    // one that rests leaves them to the page around it, which scrolls by some
    if (halted() || resting() || browsers(e) || !keys.known.has(e.code)) return;
    touch?.use(false);
    e.preventDefault();
    if (!e.repeat) down(e.code);
  });
  addEventListener('keyup', (e) => up(e.code));
  addEventListener('blur', none);
  document.addEventListener('visibilitychange', () => { if (document.hidden) none(); });
  // While one button of the mouse is down, a browser tells of the others only as a move. `buttons` has all that are down at
  // that moment, the right one before the middle one, and is right again even after one went up unseen.
  const clicked = new Set(), bit = (b) => [1, 4, 2][b] ?? 1 << b;
  const released = (e) => { if (e.pointerType === 'mouse') for (const b of clicked) if (!(e.buttons & bit(b))) { clicked.delete(b); up(`Mouse${b}`); } };
  const press = (e) => { if (e.pointerType === 'mouse') clicked.add(e.button); down(`Mouse${e.button}`); };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    released(e);
    const fresh = e.button >= 0 && e.buttons & bit(e.button);
    if (fresh && e.target === canvas && (mouse !== 'look' || loose || document.pointerLockElement === canvas)) press(e);
  });
  addEventListener('pointerup', (e) => { up(`Mouse${e.button}`); released(e); });
  // Inside somebody else's page the mouse often can't be taken. Then moving it over the picture turns the view, as far as the
  // picture goes. A page that had the mouse once is only left by Escape, and waits for the next click.
  let had = false, loose = false, near = false;
  const refused = () => { loose = !had; }, begins = (button) => actions.some((a, k) => a.name === 'begin' && keys.now[k].includes(`Mouse${button}`));
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === canvas) { had = true; loose = false; } else for (const b of clicked) up(`Mouse${b}`); });
  document.addEventListener('pointerlockerror', refused);
  /** Takes the mouse, as it moves by itself, without what the system makes of that. Otherwise Chrome on Windows reads a hidden
   *  pointer that it sets back to the middle now and then, and sometimes tells of that as movement: the view jumps round in one
   *  step (Chromium's issue 40547981). No limit could tell such a jump from a fast real turn. Where there is no raw movement, the
   *  plain one has to do. */
  const take = async () => {
    try { await canvas.requestPointerLock({ unadjustedMovement: true }); } catch (e) { if (e.name !== 'NotSupportedError') throw e; await canvas.requestPointerLock(); }
  };
  document.documentElement.addEventListener('mouseleave', () => { near = false; });      // the way outside is no turn
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if ((own?.touch || touch) && e.pointerType === 'touch') return;      // there are controls for fingers, the page's own or ours
    released(e);
    // A click that takes the mouse is no more than that. Only the very first one also begins a game that has this button on `begin`:
    // its title says so. Whoever comes back after Escape is in the middle of it, and there it would be a shot.
    if (mouse === 'look' && document.pointerLockElement !== canvas) { take().catch(refused); if (!loose && (had || !begins(e.button))) return; }
    press(e);
  });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas || (loose && near)) turns('mouse', e.movementX * 0.0022, -e.movementY * 0.0022);
    near = true;
    [point[0], point[1]] = pointed(e.clientX, e.clientY, innerWidth, innerHeight, even);
  });
  addEventListener('wheel', (e) => { wheel -= Math.max(-1, Math.min(1, e.deltaY / [100, 3, 1][e.deltaMode])); }, { passive: true });

  sound = sounds({ game, module });
  louder();
  if (touch) Object.assign(touch, { sound, settings: () => settings.shows(true) });
  const wrong = (e) => { if (running) keeper?.stopped(beside || !solo ? Infinity : game.steps); console.error(e); note({ kind: 'game', text: e.message });
    // What fails before the first step would fail again. With a save it may be the save, and that is put aside the second time.
    fall('The game stopped', e.message, guest !== null ? LOOKED : keeper?.blames() ? 'That was twice in a row soon after your save, so the next start is without it.' : !game.steps && !keeper?.loaded ? 'Starting again may not help.' : ''); };
  // who has sent an answer to a host waits to be let in, and it is good only for as long as this page is there
  busy = () => !solo || !!panel?.answer;
  // A game for two is another game. The player's own waits meanwhile, and is there again after it.
  keepNow = () => { if (running && solo) try { keeper?.keep(game, performance.now(), true); } catch (e) { wrong(e); } };
  addEventListener('pagehide', keepNow);
  addEventListener('storage', () => { if (running && solo) keeper?.look(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) keepNow(); });
  /** Round what a save could make endless: the first pictures, and the first step with its own. */
  const watched = (work) => { keeper?.enter(); work(); keeper?.leave(); };
  // Each keeps the memory that its largest picture took, and a phone has little: there they are few.
  // While one plays the page takes in one result for each picture, a decoded picture or a model that is ready: several at once would hold it up.
  const results = [], reading = [];
  let playing = false;
  const takes = (result) => { try { game.jobDone(result); } catch (e) { wrong(e); } };
  const hire = (most) => Array.from({ length: Math.min(most, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) }, () => {
    const w = worker('worker');
    w.postMessage({ module });
    w.busy = 0;
    w.onmessage = ({ data }) => { w.busy -= 1; coming.made += 1; coming.news = coming.came = performance.now(); if (!running) return; if (data.error && data.i !== undefined) { note({ kind: 'file', text: `a model could not be read beside the game: ${data.error}` }); game.give(data.i, null); } else if (data.error) wrong(Error(data.error)); else if (playing) results.push(data.result); else takes(data.result); };
    w.onerror = (e) => (e.message || begun ? wrong(Error(e.message || 'a background worker failed')) : lost('worker.js didn\'t come'));
    return w;
  });
  if (game.i.has('orc_job')) workers = hire(phone ? 2 : 4);
  let asked = 0, answered = 0;
  coming.wanted = [];
  // Letters and preloaded sounds are waited for like the other files, or the first words would be set in ours.
  if (game.about.font) { asked += 1; coming.wanted.push(`assets/${lighter(game.about.font)}`); letters.then(() => { answered += 1; }); }
  if (sound) {
    for (const f of sound.before) coming.wanted.push(`assets/${lighter(f)}`);
    for (const p of sound.preload()) { asked += 1; p.then(() => { coming.news = performance.now(); answered += 1; }); }
  }
  /** A file of a part, while one plays: the game goes on without it, so there is time to ask again when the line was away for a while, and at once
   *  when the picture waits for it: that isn't counted, for it ends by itself. One that the site doesn't have won't come later either. */
  const comes = async (path) => {
    for (let tries = 0; ;) {
      const told = {}, bytes = await file(path, false, told);
      if (bytes || !running || told.refused || tries >= 5) return bytes;
      const seconds = [5, 20][tries] ?? 60;
      // in a hidden page nothing is drawn, so nobody waits
      const waited = () => standing && performance.now() - standing.last < PAUSE;
      for (const from = performance.now(); performance.now() - from < (waited() ? 1 : seconds) * 1000;) await new Promise((done) => { setTimeout(done, 250); });
      if (!waited()) tries += 1;
    }
  };
  // ---- the player stands in a part that isn't here yet (`p.here`): the picture stands still until it is, and no step is made
  const moment = document.querySelector('#moment'), given = new Set(), stood = window.orcStood = {};
  /** Since when the picture stands still, and for which parts. */
  let standing = null;
  const waiting = () => (solo && game.about.later ? game.late().waits : []);
  /** Whether the picture has to stand still now. Where nothing came for too long the game goes on without, and doesn't wait for that part again. */
  const stands = (now) => {
    const waits = waiting().filter((p) => !given.has(p));
    if (waits.length) {
      // What is here and only has to be read counts as coming, and a page that was hidden or slept heard of nothing.
      if (!standing || now - standing.last > PAUSE || results.length || reading.length || workers.some((w) => w.busy)) coming.came = now;
      standing ??= { from: now };
      Object.assign(standing, { parts: waits, last: now });
      if (now - coming.came < PATIENCE) { if (now - standing.from > 1000) moment.hidden = false; return true; }
      for (const p of waits) { given.add(p); note({ kind: 'file', text: `the part ${p} didn't come, and the game goes on without it` }); }
    }
    if (standing) { for (const p of standing.parts) stood[p] = (stood[p] ?? 0) + now - standing.from; console.warn(`orc: the picture stood still for ${Math.round(now - standing.from)} ms, because ${standing.parts.join(', ')} was still on the way. \`p.near_place\` fetches it before one comes in.`); }
    standing = null;
    moment.hidden = true;
    return false;
  };
  /** Sees to files and jobs. True when there was something new. */
  const background = () => {
    const before = asked;
    let jobs = 0;
    // One that doesn't come is an answer, too.
    for (const { i, path, later } of game.wants()) {
      asked += 1;
      coming.wanted.push(`assets/${lighter(path)}`);
      const heard = later && isSound(path);
      (later && playing ? comes(path) : file(path, !heard)).then((b) => { if (heard) sound?.gives(path, b); if (!running) return; if (heard) game.give(i, b && new Uint8Array(0)); else if (later && b) reading.push({ i, bytes: b }); else game.give(i, b); }).catch(wrong).then(() => { answered += 1; });
    }
    if (playing && results.length) takes(results.shift());
    for (;;) {
      const free = workers.filter((w) => w.busy < 2).sort((a, b) => a.busy - b.busy)[0], model = free && reading.shift(), job = free && !model && game.job();
      if (!job && !model) return jobs > 0 || asked > before;
      jobs += 1;
      free.busy += 1;
      coming.asked += 1;
      if (model) free.postMessage(model, [model.bytes.buffer]); else free.postMessage({ job }, [job.buffer]);
    }
  };
  let last = null, owed = 0;
  // Whoever names a level gets that one, fixed. Else the game may choose by how long its pictures really take.
  const tells = game.i.has('orc_took') && !Object.hasOwn(LEVELS, params.get('level') ?? '');
  let work = 0, away = 0, ended = 0, paused = false, pauses = 0;
  document.addEventListener('visibilitychange', () => { paused = true; pauses += 1; work = 0; });
  // How fast it runs, for whoever wants to know: P shows and hides it, ?pace shows it from the start.
  const pace = document.querySelector('#pace'), times = [];
  let told = 0;
  if (pace && params.has('pace')) pace.hidden = false;
  addEventListener('keydown', (e) => { if (pace && e.code === 'KeyP' && !e.repeat) { pace.hidden = !pace.hidden; told = 0; } });
  const readout = (between, now) => {
    if (between > 0 && between < 20000) times.push(between);
    if (times.length > 120) times.shift();
    if (!pace || pace.hidden || now - told < 400 || times.length < 2) return;
    told = now;
    const mean = times.reduce((a, b) => a + b, 0) / times.length, worst = Math.max(...times), [wide, high] = game.sharp();
    pace.textContent = `${mean < 100 ? Math.round(1000 / mean) : (1000 / mean).toFixed(1)} pictures a second\n${mean.toFixed(1)} ms each, slowest ${worst.toFixed(1)} ms\ngraphics card ${work.toFixed(1)} ms\nscreen ${canvas.width} x ${canvas.height}${wide ? `, light ${wide} x ${high}` : ''}`;
  };
  const measure = (between) => {
    // A pause says nothing about this computer: a hidden page, or one that stood still because the computer slept or the
    // window was dragged.
    if (between >= PAUSE) { pauses += 1; work = 0; }
    // The card's own time for this picture: from when it was handed over, or from when the one before it was done if that was
    // later. Else a picture that only waits in the row would seem to take two or three times as long as it does.
    const from = performance.now(), before = pauses;
    away += 1;
    host.device.queue.onSubmittedWorkDone().then(() => { const now = performance.now(); if (before === pauses) work = now - Math.max(from, ended); ended = now; }, () => {}).then(() => { away -= 1; });
    if (between > 0 && between < PAUSE && !paused && !document.hidden) { window.orcTook = { between, work }; if (tells) game.took(between, work); }
    if (!document.hidden) paused = false;
  };
  const DOTS = 1.4e6, slow = [];
  let less = 1;
  /** A phone that draws fewer than 25 pictures a second over two seconds gets a smaller one, which is spread over the screen. It never goes back up:
   *  it would only swing between the two, and a phone that has grown warm stays slow. Saving its battery it draws 30, and that is fine. */
  const eases = (between) => {
    if (!phone || between <= 0 || between >= PAUSE || document.hidden || own?.paused) { slow.length = 0; return; }
    if (slow.push(between) < 60) return;
    const mean = slow.reduce((a, b) => a + b, 0) / slow.length;
    slow.length = 0;
    if (mean > 40 && less > 0.6) less *= 0.85;
  };
  const fit = () => {
    // on a phone at most so many dots, and fewer when it can't keep up
    const scale = Math.min(devicePixelRatio || 1, 2, phone ? Math.sqrt(DOTS / (innerWidth * innerHeight)) : 2) * less, width = Math.max(1, Math.round(innerWidth * scale)), height = Math.max(1, Math.round(innerHeight * scale));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    return [width, height];
  };
  /** Whether the game hears nothing of what is pressed and turned now. */
  const shut = () => !!(halted() || own?.alone || touch?.paused);
  /** What fingers have turned on our controls since it was asked last. */
  const fingers = () => { if (touch?.on) turns('finger', ...touch.turned()); };
  const sticks = (much) => { if (mouse === 'look') turns('pad', pads.look[0] * TURN[0] / STEPS * much, pads.look[1] * TURN[1] / STEPS * much); };
  /** What has been turned since the last step, for the picture alone: it stays for the next step. A stick that is held has turned a part of a step's way. */
  const since = (part) => {
    if (shut() || mouse !== 'look') return [0, 0];
    fingers();
    const were = [...look];
    sticks(part);
    const now = [...look];
    [look[0], look[1]] = were;
    return now;
  };
  /** What is pressed and turned here since the last step: it counts once. */
  const presses = () => {
    const deaf = shut(), leans = [];
    if (deaf) { none(); look.fill(0); wheel = 0; if (touch?.on) touch.none(); }
    fingers();
    // asked once a step, as the contract says: some pages give how fast and not how far
    const turned = own?.turned?.();
    if (turned) { const [x, y] = comfort.turns('finger'); look[0] += turned[0] * x; look[1] += turned[1] * y; }
    let held = own ? game.held(own.held()) : 0;
    if (touch?.on) {
      held |= game.held(touch.held());
      const { at } = touch;
      if (at) [point[0], point[1]] = pointed(at.x, at.y, innerWidth, innerHeight, even);
    }
    keys.now.forEach((mine, k) => {
      // A key beats a stick that is pushed only partly. Two machines tell each other only of what is held, so there is none of it for two.
      const far = deaf || !solo || held >> k & 1 || mine.some((c) => !c.startsWith('PadStick') && (pressed.has(c) || taps.has(c))) ? 0 : pads.far(mine);
      if (far) leans.push([k, far]);
      if (mine.some((c) => pressed.has(c) || taps.has(c))) held |= 1 << k;
    });
    held = once.held(held, leans.some(([k]) => once.ways >> k & 1));
    if (!deaf) sticks(1);
    if (!deaf && mouse === 'point') pads.look.forEach((x, i) => { const end = even && !i ? innerWidth / innerHeight : 1; if (x) point[i] = Math.max(-end, Math.min(end, point[i] + x * 1.5 / STEPS)); });
    const bound = mouse === 'look' ? { look: [...look], point: [0, 0] } : { look: [0, 0], point: mouse === 'point' ? [...point] : [0, 0] }, now = { held, ...bound, wheel, leans: leans.filter(([k]) => !(once.all >> k & 1)) };
    taps.clear();
    look.fill(0);
    wheel = 0;
    return now;
  };
  // ---- a game for two, when the game's page asks for one: it has the connection, and here is the game
  const GONE = 2 ** 30, retold = new Retold();
  let pair = null, seat = 0, solo = true, crowd = 0, went = 0;
  const moves = ([held, x, y]) => ({ held, look: [x, y], point: [0, 0], wheel: 0 });
  const hears = (k, fresh) => retold.step(k, game.heard, fresh);
  /** Plays on for as long as it was since the last time. Messages do it too, so that a hidden page doesn't keep the friend waiting. */
  const goes = (now = performance.now()) => {
    const was = game.steps, first = !went;
    pair.advance(first ? 0 : (now - went) / 1000);
    went = now;
    if (game.steps === was && !first) return;
    once.after(state);
    sound?.hear(retold.take(game.heard), game.steps, () => game.camera());
  };
  // What a page sets. Two machines play one game only as long as nothing but presses goes into it, so then nobody sets anything.
  const values = new Values(game, () => !solo);
  const safely = (work) => { try { return work(); } catch (e) { wrong(e); } };
  const two = {
    /** Whether the game can be played by two, and which game it is: both need the same. */
    can: game.pairs && mouse !== 'point', build,
    /** The game begins anew for two, on this seat, 0 or 1. Gives { receive(bytes), stats }: every message of the friend goes there. */
    begin({ seed, seat: mine, send, say }) {
      two.end();
      keepNow();
      crowd = 0;
      seat = mine; solo = false; went = 0; retold.clear(); once.ends();
      game.two(seed, seat);
      pair = new Pair({ seat, send, say, read: () => { const { held, look: [x, y] } = presses(); return [held, x, y]; },
        game: { keep: () => game.keep(), back: (n) => game.back(n), mark: (n) => game.mark(n), drop: (n) => game.drop(n), step(a, b, k, fresh) { game.other(...b); game.step(moves(a)); hears(k, fresh); } } });
      const { stats } = pair, p = pair;
      return { stats, pair, receive: (bytes) => safely(() => { p.receive(bytes); if (p === pair && running && performance.now() - went > 90) goes(); }) };
    },
    /** The friend is gone: whoever is left goes on alone in the same night. */
    left() { pair?.close(); pair = null; last = null; owed = 0; shown.hush(); },
    /** Back to a game for one, from its beginning. */
    end() { two.left(); crowd = 0; if (solo) return; solo = true; seat = 0; once.ends(); game.two(crypto.getRandomValues(new Uint32Array(1))[0], 2); safely(() => { if (keeper) keeper.again(game); else if (guest !== null) game.load(guest); }); values.again(); if (progress) follow(); },
  };
  /** The same for up to 16, with a timekeeper at the other end of the line (many.js). */
  const many = {
    /** How many can play it at once, 0 when it isn't for many, and which game it is. */
    can: mouse === 'point' ? 0 : game.seats, build,
    /** Asks for a seat, and the game begins anew once there is one. `who`: a secret of this player, for the same seat again after a break. `say('ready', seat)`,
     *  `say('apart', step)`: this machine has another game than the others, `say('no', why)`. Gives { receive(bytes), stats }. */
    begin({ send, who, say = () => {} }) {
      two.end();
      keepNow();
      solo = false; crowd = 1; seat = 0; went = 0; retold.clear(); once.ends();
      const p = pair = new Many({ send, who, build, read: () => { const { held, look: [x, y] } = presses(); return [held, x, y]; },
        say: (what, more) => { if (what === 'no' && p === pair) { if (p.seat === null) two.end(); else two.left(); } say(what, more); },
        game: { begin(how) { ({ many: crowd, seat } = how); game.many(how.seed, crowd, seat); }, keep: () => game.keep(), back: (n) => game.back(n), mark: (n) => game.mark(n), drop: (n) => game.drop(n), whole: () => game.whole(), from: (bytes, k) => game.from(bytes, k),
          // what was long ago, before one came or while the page slept, isn't heard any more
          step(turn, k, fresh) { game.stepAll(turn.seats, turn.told); if (p.running && k > p.sure - STEPS) hears(k, fresh); } } });
      return { stats: p.stats, many: p, receive: (bytes) => safely(() => { p.receive(bytes); if (p === pair && running && performance.now() - went > 90) goes(); }) };
    },
    /** The line is gone: one goes on alone, and the game plays on the other seats. */
    left: two.left, end: two.end,
  };
  /** `?together`: to the timekeeper of the very server that the page comes from, as `orc open --together` is one. */
  const joins = () => {
    const line = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/orc-room`);
    let ours = null, who = '';
    // A copied window gets a copy of what is kept, so the secret of this seat lies there only while the page is away
    try { who = sessionStorage.getItem('orc seat') ?? crypto.randomUUID(); sessionStorage.removeItem('orc seat'); addEventListener('pagehide', () => { try { sessionStorage.setItem('orc seat', who); } catch { /* full */ } }); } catch { /* then without the same seat again */ }
    const away = (why) => stop('This window is no longer in the game', `${why} Load the page again to come back.`, 'Come back');
    line.binaryType = 'arraybuffer';
    line.onopen = () => { ours = many.begin({ who, send: (b) => { if (line.readyState === WebSocket.OPEN) line.send(b); }, say: (what, more) => { if (what === 'no') away(`The game says: ${more}.`); else if (what !== 'ready') console.warn(`orc: ${what}: ${more}`); } }); };
    line.onmessage = ({ data }) => ours?.receive(new Uint8Array(data));
    line.onclose = () => { if (ours && ours.many === pair) away('The line to the game is gone.'); else if (!ours) console.warn('orc: there is no timekeeper here, so one plays alone'); };
  };
  /** Friends without a server: one hosts in this very page, and the others have a line straight to it (friends.js). */
  const beats = (does) => {
    const w = worker('clock');
    w.onmessage = () => safely(does);
    return () => w.terminate();
  };
  const friends = (how) => new Friends({ ...how, many, beats });
  if (!own && many.can) {
    panel = new FriendsPanel({ friends, many, turns(on) { none(); look.fill(0); if (on && document.pointerLockElement === canvas) document.exitPointerLock(); }, home: linkable(location.href) ? location.origin + location.pathname : null,
      ends: (why) => stop('This window is no longer in the game', `The game says: ${why}.`, 'Play on my own') });
  }
  /** For the game's own page: a screen of its own for the keys, or ours. */
  const chooses = { list: () => keys.list(), change: (name, code) => keys.change(name, code), set: (name, codes) => keys.set(name, codes), shared: (name, code) => keys.shared(name, code), reset: () => keys.reset(), next: () => settings.next(), label: (name) => keys.label(name), get pad() { return keys.pad; } };
  own?.live({ sound: sound ?? { loud() {} }, two, many, friends, values, keys: chooses, settings: { open: () => settings.shows(true), get opened() { return settings.open; } }, comfort: { get letters() { return comfort.letters; }, get ground() { return comfort.ground; }, get calm() { return comfort.calm; }, loud: comfort.loudIn(has) }, resume: take, locked: () => document.pointerLockElement === canvas });
  Object.assign(shown, { values, numbers: () => { try { return running ? game.numbers() : null; } catch { return null; } } });
  // What a picture costs here: F9 measures for some seconds and writes it over the game, ?bench does so from the start.
  const bench = new Bench(host, () => game.sharp());
  addEventListener('keydown', (e) => { if (e.code === 'F9' && !e.repeat) { e.preventDefault(); bench.toggle(); } });
  let drawn = null, wanted = false;
  let calm = false;
  const paint = (between) => {
    if (comfort.calm !== calm && game.i.has('orc_calm')) game.calm(calm = comfort.calm);
    // a view that waits for the next step comes later than the hand
    if (game.turnable && solo) game.turned(...since(between));
    drawn = host.run(game.draw(...fit(), between));
    writes(game, words, performance.now());
  };
  /** Whether the page around this one lets it rest. One of two doesn't. */
  const resting = () => shown.rests && !pair;
  const hush = () => sound?.rest(!!(resting() || own?.still || touch?.paused || (standing && performance.now() - standing.from > 250) || (settings.open && !pair)));
  // At once and not with the next picture: a browser asks for none from a frame that is out of sight, and there the sound would go on.
  shown.hush = () => { if (running) hush(); };
  const frame = (now) => {
    if (!running) return;
    // A card that can't keep up gets no third picture. A browser lets them pile up, and then the view follows the mouse three
    // pictures late. What the mouse does meanwhile counts for the next one.
    padded();
    if (away >= AWAY) { requestAnimationFrame(frame); return; }
    touch?.upright();      // some browsers tell of a turn too early or not at all
    try {
      hush();
      // A page that covers the whole picture spares a phone the drawing. What was asked for meanwhile still comes.
      if (pair) goes();
      if (resting() || own?.dark || touch?.stands) { last = null; none(); look.fill(0); wheel = 0; pauses += 1; work = 0; paused = true; background(); requestAnimationFrame(frame); return; }
      if (standing) {
        background();
        // nothing moves that it could hold up
        while (results.length) takes(results.shift());
        const why = game.problem();
        if (why) throw Error(why);
        if (stands(performance.now())) { last = null; owed = 0; taps.clear(); look.fill(0); wheel = 0; touch?.held(); touch?.turned(); own?.held?.(); own?.turned?.(); pauses += 1; work = 0; paused = true; requestAnimationFrame(frame); return; }
      }
      // After a pause the game goes on where it was, it doesn't run after the clock.
      owed = Math.min(owed + (last === null ? 0 : (now - last) / 1000 * STEPS), 6);
      const between = last === null ? 0 : now - last;
      last = now;
      if (pair) owed = pair.stuck ? 1 : Math.min(1, pair.clock);      // nothing stands still here for one of two
      else if (halted() || touch?.paused) { owed = own?.wants?.() ? 1 : 0; none(); look.fill(0); wheel = 0; }      // one step, when it has set something
      const from = performance.now();
      values.apply();
      if (!game.steps && solo && owed >= 1) keeper?.enter();
      while (!pair && owed >= 1) {
        const now = presses(), other = { held: GONE, look: [0, 0], point: [0, 0], wheel: 0 };
        if (crowd) game.stepAll(Array.from({ length: crowd }, (_, k) => (k === seat ? [now.held, ...now.look] : null)));
        else {
          if (!solo) game.other(...(seat ? [now.held, ...now.look] : [GONE, 0, 0]));
          game.step(seat ? other : now);
        }
        once.after(state);
        sound?.hear(game.heard, game.steps, () => game.camera());
        owed -= 1;
        // The game's own menu wants the settings. Once: a game that goes on wanting them doesn't lock anybody in.
        const asks = solo && game.asks;
        if (asks && !wanted) { owed = 0; settings.shows(true); }
        wanted = asks;
        // what is asked for now is on its way in the next picture's time
        if (stands(performance.now())) { keeper?.leave(); background(); requestAnimationFrame(frame); return; }
      }
      background();
      const why = game.problem();
      if (why) throw Error(why);
      paint(owed);
      misses();
      keeper?.leave();
      if (solo) keeper?.keep(game, now);
      again.played(game.steps);
      bench.picture(between, performance.now() - from, drawn);
      sound?.look(() => game.camera());
      measure(between);
      eases(between);
      readout(between, now);
    } catch (e) { return wrong(e); }
    requestAnimationFrame(frame);
  };

  // What the pictures had to leave out because its model was still on the way: the most things at once, for each model. A test can ask: window.orcLacks.
  // and window.orcLacking how many files the last picture lacked.
  const lacked = window.orcLacks = {}, without = new Set();
  const misses = () => {
    if (!game.about.later) return;
    const { lacks, gone } = game.late();
    window.orcLacking = lacks.length;
    for (const { file: f, things } of lacks) {
      if (!lacked[f]) console.warn(`orc: ${f} is wanted and not here yet, and ${things} thing${things > 1 ? 's' : ''} of it ${things > 1 ? 'are' : 'is'} not drawn until then. \`p.near_place\` fetches what a place needs before one comes in.`);
      lacked[f] = Math.max(lacked[f] ?? 0, things);
    }
    for (const why of gone) if (!without.has(why)) { without.add(why); note({ kind: 'file', text: why }); }
  };
  // Nothing is stepped or drawn before the files are there that the game wants at once, and what is made of them.
  // Otherwise the scene comes piece by piece, and somebody walks before there is a floor. What it wants later holds
  // nothing up. No picture is asked for here, so it goes on in a hidden page as well.
  /** Waits for all that is on its way. False when it gave up on something that doesn't come. */
  const settled = async () => {
    // Somebody on a slow line waits as long as something comes.
    for (coming.news = performance.now(); running && performance.now() - coming.news < PATIENCE; await new Promise((done) => { setTimeout(done, 30); })) {
      background();
      const why = game.problem();
      if (why) throw Error(why);
      if (answered === asked && !reading.length && workers.every((w) => !w.busy)) return true;
    }
    return false;
  };
  /** Draws each place that the game names, unseen: what it needs is made now and not when somebody first comes in. */
  const places = () => { for (let i = 0; i < (game.about.places?.length ?? 0); i++) host.run(game.draw(...fit(), -(i + 1))); };
  (async () => {
    let all = await settled();
    // The first picture takes long, because all shaders are made for it. It is made behind the curtain, and neither the
    // game's clock nor orc_took hears of it. It may be the first to want a file, and then it is made again with that.
    // Whoever has waited in vain once doesn't wait a second time.
    for (let i = 0; running && i < 8; i++) {
      values.apply();
      game.sendAhead();
      await host.ready();
      if (!running) return;
      if (!i) await cover.glide(coming.most);
      if (game.about.places?.length) {
        // First only so that their programs are asked for, all side by side, and nothing waits for one. Then for real.
        host.sideBySide(true);
        host.skips = true;
        watched(places);
        host.skips = false;
        await host.ready();
        if (!running) return;
        host.sideBySide(false);
        watched(places);
      }
      // What the picture itself still asks for it also draws with at once, so that is made in the usual way, and once.
      host.sideBySide(false);
      watched(() => paint(0));
      await host.device.queue.onSubmittedWorkDone().catch(() => {});
      if (!running) return;
      const more = background(), why = game.problem();
      if (why) throw Error(why);
      if (!all || !more) break;
      host.sideBySide(true);
      all = await settled();
    }
    if (!running) return;
    host.sideBySide(false);
    // Only Chrome and its kin really make a program beside the game. Safari and Firefox stand still for it, so there what the second picture brings
    // is made behind the curtain, too.
    if (!/Chrome\//.test(navigator.userAgent)) {
      for (let n = 0; n <= ahead(game.about); n++) watched(() => paint(0));
      await host.behind;
      if (!running) return;
    }
    coming.most = 1;
    await cover.full();
    if (!running) return;
    cover.end();
    if (again.came !== 'visit') remark(`The game had stopped ${keeper?.loaded ? 'and goes on from your last save' : 'and has begun again'}.${again.came === 'card' && drawnBy === 'software' ? ' It is drawn without the graphics card now, so it is slow: close the browser completely and open it again.' : ''}`);
    if (params.has('together') && many.can) joins();
    else panel?.begins(params.has('friends'));
    // From here on a program that is made stops the picture while the card works on it. A test can ask for none: window.orcLate.
    host.late = window.orcLate = [];
    const push = host.late.push.bind(host.late);
    host.late.push = (one) => { console.warn(one.meanwhile ? `orc: something was wanted before its drawing program was there (pipeline ${one.pipeline}, shader ${one.shader}), so until then it is ${one.meanwhile === 'left out' ? 'left out' : 'drawn without its effect'}. A place with \`.place\` in \`about\` makes it ready before.` : `orc: a drawing program was made after the loading page went away: pipeline ${one.pipeline}, shader ${one.shader}, ${one.characters} characters. A place with \`.place\` in \`about\` makes it ready before.`); return push(one); };
    // And no picture waits for an effect that comes by surprise, where the browser can make its program beside the game.
    host.goes = /Chrome\//.test(navigator.userAgent);
    // The pictures are read. A fresh one stands by for any that are wanted later, and the memory of the others is free again.
    if (phone && workers.every((w) => !w.busy)) { for (const w of workers) w.terminate(); workers = workers.length ? hire(1) : []; }
    sound?.fetch();
    // What was pressed meanwhile was meant for a game that wasn't there yet.
    none();
    look.fill(0);
    wheel = 0;
    playing = true;
    // whoever has waited in vain behind the loading page doesn't wait for the same a second time
    for (const p of waiting()) { given.add(p); note({ kind: 'file', text: `the part ${p} didn't come, and the game goes on without it` }); }
    window.orcFirst = [...coming.wanted];      // the files that this visit waited for
    if (params.has('bench')) bench.start();
    requestAnimationFrame(frame);
  })().catch(wrong);
}

/** For the tools: everything happens when it is asked for, and nothing by the clock. */
function driven({ game, host, words, module, letters, card }) {
  keys = new Keys(game.about);
  keys.opens = !own;
  const settle = async () => { await letters; return game.settle(file); };
  // For `orc see --late`: what a picture had to leave out because its model was still on the way, by file: the most things at once, and since when.
  let missed = null, stood = null;
  // Sounds asked for before they were here count as well, each time.
  const unheard = () => { const names = new Set(game.silent.size ? readHeard(game.heard).map((a) => a.name) : []); return game.sounds.filter((s) => names.has(s.name) && game.silent.has(s.file)).map((s) => ({ file: s.file, things: 1 })); };
  const counts = () => { if (missed) for (const { file: f, things } of [...game.late().lacks, ...unheard()]) { const m = missed[f] ??= { file: f, things: 0, from: game.steps, steps: 0 }; m.things = Math.max(m.things, things); m.steps += 1; } };
  /** As on the page: while the player stands in a part that is on its way no step is made, and the line goes on. */
  const stands = async () => {
    for (let waits; game.slow?.files.length && (waits = game.late().waits).length;) {
      for (const p of waits) { const s = stood[p] ??= { part: p, from: game.steps, steps: 0 }; s.steps += 1; }
      game.stood += 1;
      await settle();
    }
  };
  touch = thumbs(game);      // `orc see --phone` shows them; nobody touches them
  if (touch) game.hands(1);
  return {
    about: game.about,
    problems,
    /** Plays on for `n` steps at most: { gone, over, judged }. */
    start(play) { this.player = new Player(game, play); },
    /** The same from the beginning, in a new game. */
    async again(play) {
      await host.done();
      const { flush } = game;
      // one that a trap has stopped can't give anything back, and the new one has a memory of its own
      try { game.free(); } catch { /* it was told where it happened */ }
      host.clear();
      words.clear();
      if (play.fresh) problems.length = 0;
      game = new Game(module, play);
      if (touch) game.hands(1);      // the new game knows nothing of it
      game.flush = flush;
      this.player = play.orders ? new Player(game, play) : null;
    },
    look(...a) { game.look(...a); },
    /** The programs made since `loaded`. */
    late: () => { if (!host.late) throw Error('the programs made after loading were not counted'); return host.late; },
    /** The things left out since `loaded`: [{ file, things, from, steps }]. */
    lacks: () => Object.values(missed ?? {}),
    /** The parts that the picture stood still for since `loaded`: [{ part, from, steps }]. */
    stood: () => Object.values(stood ?? {}),
    /** The texts of all shaders that the game has made so far. */
    shaders() { return host.shaders(); },
    card: () => card,
    /** For orc speed: plays on for so many seconds, in step with the clock as for a player, whatever the number of pictures: so a fast computer
     *  sees the same moments as a slow one. `rate` 0 draws as fast as the card and the computer can, 60 waits between two pictures as a screen
     *  does. It ends early where the play ends. Gives the milliseconds between pictures, and of the game's own work on each picture and each step. */
    async pace(seconds, rate) {
      const width = canvas.width = innerWidth, height = canvas.height = innerHeight, between = [], work = [], stepping = [], waits = [];
      const soon = () => new Promise((done) => { requestAnimationFrame(done); });
      const from = performance.now();
      let last = null, steps = 0, over = false;
      for (let n = 0; !over && performance.now() - from < seconds * 1000; n++) {
        if (rate) { const due = from + n * 1000 / rate, left = due - performance.now(); if (left > 1) await new Promise((done) => { setTimeout(done, left); }); } else await soon();
        const now = performance.now();
        if (last !== null) between.push(now - last);
        last = now;
        await settle();
        // a slow computer takes several steps between two pictures, four at most, as in a game that somebody plays
        for (let most = 4; most > 0 && steps <= (performance.now() - from) * STEPS / 1000; most--) {
          const began = performance.now();
          if (this.player ? !this.player.next() : (game.step(), false)) { over = true; break; }
          stepping.push(performance.now() - began);
          steps += 1;
          await settle();
        }
        const why = game.problem();
        if (why) throw Error(why);
        const begun = performance.now();
        host.run(game.draw(width, height, 1));
        writes(game, words, game.steps / STEPS * 1000);
        work.push(performance.now() - begun);
        // two pictures may be on their way to the card, as in a browser that somebody plays in; the third waits
        waits.push(host.done());
        if (waits.length > 2) await waits.shift();
      }
      await host.done();
      return { pictures: work.length, seconds: (performance.now() - from) / 1000, between, own: work, stepping, steps, over };
    },
    async go(n) {
      let gone = 0, over = false;
      for (await settle(), await stands(); gone < n; gone++) {
        if (!this.player?.next()) { if (this.player) { over = true; break; } game.step(); }
        this.log?.record(game.heard, game.steps, () => game.camera());
        await settle();
        await stands();
        counts();
      }
      return { gone, over, judged: this.player?.judged ?? [] };
    },
    /** For a film with sound: from now on what is heard is kept, and `mix` makes a track of it. */
    listen() { this.log = new SoundLog(); },
    async mix(begin, seconds) {
      const asked = new Set(this.log.steps.flatMap(({ text }) => { const h = readHeard(text); return [...h.map((a) => a.name), h.room?.name]; })), made = new Map(), silent = [];
      // whatever is made and not read from a file is made all together
      const list = game.sounds.map((s, i) => ({ s, i, on: asked.has(s.name) })).filter(({ s, on }) => on || !s.file);
      sound ??= sounds({ game, module });
      if (sound) for (const { s, got, on } of await Promise.all(list.map(async ({ s, i, on }) => ({ s, on, got: await sound.make(i) })))) if (got) made.set(s.name, got); else if (on) silent.push(s.name);
      const { buffer, began } = await mixed(this.log, { list: game.sounds, made, begin, seconds, rate: STEPS }), { packets, head } = await opus(buffer);
      const text = (b) => { let t = ''; for (const x of b) t += String.fromCharCode(x); return btoa(t); };
      return { began, silent, head: head && text(head), packets: packets.map((p) => ({ at: p.at, data: text(p.data) })) };
    },
    /** As the loading page does it: the places the game names and the first picture are drawn, and from then on each program made is noted. */
    async loaded(megabits) {
      const width = canvas.width = innerWidth, height = canvas.height = innerHeight;
      for (let i = 0; i < 8; i++) {
        const more = await settle();
        if (i && !more) break;
        for (let k = 0; k < (game.about.places?.length ?? 0); k++) host.run(game.draw(width, height, -(k + 1)));
        host.run(game.draw(width, height, 1));
      }
      // With the second picture comes what the first didn't need. A player has it a while later: whatever is drawn with it before that counts.
      host.run(game.draw(width, height, 1));
      // and with each one after it the programs of one more part that comes later
      for (let n = 0; n < ahead(game.about); n++) host.run(game.draw(width, height, 1));
      await host.done();
      host.late = [];
      host.seconds = () => game.steps / STEPS;
      // from now on later models take as long as on a line of so many megabits a second
      if (megabits) game.slow = new Line(megabits);
      missed ??= {}; stood ??= {};
    },
    async draw() {
      const width = canvas.width = innerWidth, height = canvas.height = innerHeight;
      // The picture itself may be the first to want a file. Then the same moment is drawn again, as it is with that file.
      let drawn = host.run(game.draw(width, height, 1));
      for (let i = 0; i < 8 && await settle(); i++) drawn = host.run(game.draw(width, height, 1));
      // light, mirrors and edges come together over several pictures of the same moment
      for (let i = 1; i < (Number(params.get('warm')) || 12); i++) {
        // with ?moving the game plays on between them, as it does for a player: this shows what smears
        if (params.has('moving') && !(this.player && this.player.next())) game.step();
        drawn = host.run(game.draw(width, height, 1)); await host.done();
      }
      writes(game, words, game.steps / STEPS * 1000);
      await document.fonts.ready;      // a font comes only once a word uses it
      await host.done();
      return { step: game.steps, camera: game.camera(), drawn: { ...drawn, ...game.drawn(), words: own ? readWords(game.words()).length : words.place.childElementCount, width, height }, numbers: game.numbers(), problem: game.problem() };
    },
  };
}

const plain = (e) => ({ kind: e.kind ?? (e.name === 'StreamError' ? 'stream' : 'game'), text: e.message, fix: e.fix, line: e.line });
if (tool) {
  // Errors leave here as plain objects: a thrown one would lose what to do about it.
  const safe = (work) => async (...a) => { try { return { ok: await work(...a) }; } catch (e) { return { wrong: plain(e) }; } };
  window.orc = open().then(driven).then((o) => ({ ok: true, about: o.about, problems, start: safe(async (p) => o.start({ ...p, seed: BigInt(p.seed) })), go: safe((n) => o.go(n)), listen: safe(async () => o.listen()), mix: safe((...a) => o.mix(...a)), draw: safe(() => o.draw()), look: safe(async (...a) => o.look(...a)), pace: safe((...a) => o.pace(...a)), card: safe(async () => o.card()), shaders: safe(() => o.shaders()), loaded: safe((n) => o.loaded(n)), lacks: safe(async () => o.lacks()), stood: safe(async () => o.stood()), late: safe(async () => o.late()), again: safe(async (p) => o.again({ ...p, seed: BigInt(p.seed) })) }), (e) => ({ ok: false, wrong: plain(e), problems }));
} else if (!globalThis.orcGone) {      // unpack.js runs before this one: without it the page is about to load anew, and nothing may begin beneath
  // The name stands in the page's title before the game itself is there.
  const cover = curtain(coming.sizes ? document.title : ''), moves = setInterval(() => { if (running) { cover.show(coming.part()); own?.comes?.(Math.min(0.99, coming.part())); } else clearInterval(moves); }, 50);
  open().then(async (o) => { cover.name(o.game.about.name); touch = thumbs(o.game); await keyboard(o.game.about); if (running) live(o, cover); }).catch((e) => { if (e.lost) return lost(e.message); note(plain(e)); stop('This game can’t start here', e.message); });
  const done = cover.end;
  cover.end = () => { begun = true; try { sessionStorage.removeItem('orc-again'); } catch { /* nothing was kept */ } clearInterval(moves); own?.comes?.(1); done(); };
}
