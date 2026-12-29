// The start page of every game: ?seed=7, ?level=low|medium|high. With ?tool it does nothing by itself, and `orc see`
// steps and draws the game through `window.orc`.
import { Game, STEPS } from './game.js';
import { Host } from './host.js';
import { Bench } from './bench.js';
import { Keys, Panel } from './keys.js';
import { Pads, TURN } from './pad.js';
import { LEVELS, Player } from './play.js';
import { Pair } from './pair.js';
import { Sounds, decoded, SoundLog, mixed, opus, readHeard } from './sound.js';
import { Saves, store } from './saves.js';
import { Values, listen } from './values.js';
import { Words, readWords } from './words.js';

document.querySelector('#late')?.remove();
const canvas = document.querySelector('canvas'), stopped = document.querySelector('#stop');
const params = new URLSearchParams(location.search), tool = params.has('tool');
const problems = [];
/** A phone or a tablet: its first pointer is a finger. ?touch=1 and ?touch=0 say it by hand. */
const phone = !tool && (params.has('touch') ? params.get('touch') !== '0' : matchMedia('(pointer: coarse)').matches);
let running = true, workers = [], sound = null, maker = null, own = null;
// A page that holds the whole game in one file (orc publish --one-file) hands out its files and workers itself.
const { get, worker } = globalThis.orcInside ?? { get: (name) => fetch(name), worker: (name) => new Worker(`${name}.js`, { type: 'module' }) };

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
  if (!globalThis.orcLost) return stop('The game didn’t load completely', 'A part of it got lost on the way. Check that you are online, then load the page again.');
  running = false;
  for (const w of workers) w.terminate();
  maker?.terminate();
  sound?.close();
  globalThis.orcLost();
}
let begun = false;

function note(p) { if (problems.length < 50 && !problems.some((q) => q.kind === p.kind && q.text === p.text && q.line === p.line)) { problems.push(p); if (!tool) console.error(p.text); } }      // a visitor's browser keeps it, and orc publish reads it there
/** Ends the game with a sentence for whoever plays. */
function stop(title, text) {
  if (!running) return;
  running = false;
  document.querySelector('#loading')?.remove();
  for (const w of workers) w.terminate();
  maker?.terminate();
  sound?.close();
  if (document.pointerLockElement) document.exitPointerLock();
  stopped.hidden = false;
  stopped.querySelector('h1').textContent = title;
  stopped.querySelector('p').textContent = text;
}

async function open() {
  const no = (text) => Object.assign(new Error(text), { kind: 'card' });
  if (!isSecureContext) throw no('Browsers draw such games only from a safe address: one that begins with https, or 127.0.0.1 on your own computer. Open the game under such an address.');
  if (!navigator.gpu) throw no(`This browser can’t draw the game: it has no WebGPU. ${phone ? 'An iPhone or iPad needs iOS 26 or newer, an Android phone a current Chrome and Android 12 or newer.' : 'Open the same address in a current Chrome or Edge, or on a Mac in Safari 26 or newer.'}`);
  const adapter = await navigator.gpu.requestAdapter(tool && !params.has('card') ? { forceFallbackAdapter: true } : { powerPreference: 'high-performance' });
  if (!adapter) throw no(`Your browser finds no graphics card that it may use. First: in its settings, turn hardware acceleration (also called graphics acceleration) on, and start it again.${/Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent) ? ' On Linux, Chrome also needs this: open chrome://flags, set “Unsafe WebGPU Support” and “Vulkan” to Enabled, and start it again.' : ''} If that doesn’t help, bring the graphics driver up to date.`);
  // timing the passes is for the speed readout (F9 or ?bench); a card without it is as good as any other
  const device = await adapter.requestDevice(adapter.features?.has('timestamp-query') ? { requiredFeatures: ['timestamp-query'] } : {});
  const code = await patiently(async () => { const answer = await get('game.wasm'); return answer.ok ? pieces('game.wasm', answer) : null; });
  coming.done.add('game.wasm');
  if (!code) throw Object.assign(new Error('The game itself could not be loaded.'), { kind: 'file', lost: true });
  const module = await WebAssembly.compile(code);
  // two can only play together with the same game: its fingerprint says so
  const build = crypto.subtle.digest('SHA-256', code).then((b) => [...new Uint8Array(b).slice(0, 12)].map((x) => x.toString(16).padStart(2, '0')).join(''));
  const level = LEVELS[params.get('level')] ?? (phone ? 0 : 2), seed = /^\d+$/.test(params.get('seed') ?? '') ? BigInt(params.get('seed'))
    // a visitor gets a game of its own each time; `orc see` and written plays say theirs, or get the first
    : params.has('tool') ? 1n : BigInt(crypto.getRandomValues(new Uint32Array(1))[0]);
  let game = new Game(module, { seed, level }), saves = null;
  // Whoever names a seed wants that game and no other: it begins without what was kept, and keeps nothing.
  if (!tool && !params.has('seed')) {
    const keeps = () => new Saves(game, store(), (text) => note({ kind: 'save', text }));
    saves = keeps();
    try { saves.give(); } catch (e) {
      // A save that stops the game would stop it on every visit. It is put aside, and the game begins from the start.
      note({ kind: 'save', text: `the game stopped over its own save, and begins without it: ${e.message}` });
      saves.aside();
      game = new Game(module, { seed, level });
      saves = keeps();
      saves.give();
    }
  }
  document.title = game.about.name;
  // A game may bring a page of its own (assets/page/page.js): it sets the words and signs, holds actions of its own and can pause.
  const named = document.querySelector('meta[name="orc-page"]')?.content;
  if (named) {
    // A browser may remember an address that failed, so a second try has another one. A fault in the page itself is none of the line's: it is said at once.
    let why, its = false;
    const page = await patiently((i) => { const at = new URL(named, location.href); if (i) at.searchParams.set('again', i); return import(at.href).catch((e) => { why = e; its = !/dynamically imported module|importing a module script/i.test(e.message); throw e; }); }, () => its);
    const gone = page || its ? '' : await absent(new URL(named, location.href));
    if (gone) throw new Error(`${named} imports ${gone}, and that isn't there.`);
    if (its) throw why;
    if (!page) throw Object.assign(why ?? new Error('The page of the game could not be loaded.'), { kind: 'file', lost: true });
    own = await page.default({ tool, canvas, params, phone });
  }
  const host = new Host(device, canvas, note);
  game.flush = (stream) => host.run(stream);
  // The card begins with the drawing programs while the files are still on their way.
  if (!tool) { host.sideBySide(true); game.sendAhead(); }
  device.lost.then(({ message, reason }) => { if (reason !== 'destroyed') { note({ kind: 'card', text: `the graphics card was lost: ${message}` }); stop('The graphics card stopped responding', 'Reload the page to go on.'); } });
  return { game, saves, host, module, card: { fallback: !!(adapter.info?.isFallbackAdapter ?? adapter.isFallbackAdapter), name: [adapter.info?.vendor, adapter.info?.architecture, adapter.info?.description].filter(Boolean).join(' ') }, build: await build, letters: ownLetters(game.about.font), words: new Words(document.querySelector('#words')) };
}
/** What comes over the line before the game begins. Many hosts pack files on the way and then don't say how long they are,
 *  so `orc publish` and `orc open` write the sizes into the page. Without them every file counts the same. */
const coming = {
  sizes: JSON.parse(document.querySelector('#orc-files')?.textContent || 'null'),
  got: new Map(), done: new Set(), wanted: null, news: performance.now(), most: 0,
  heard(name, bytes = 0) { this.news = performance.now(); this.got.set(name, (this.got.get(name) ?? 0) + bytes); },
  /** 0 to 1, and never back. Before the game says what it wants, everything in the folder counts. */
  part() {
    const all = this.wanted ? ['game.wasm', ...this.wanted] : this.sizes ? Object.keys(this.sizes).filter((n) => !n.startsWith('assets/engine/')) : ['game.wasm'], known = (n) => this.sizes?.[n] > 0;
    let there = 0, whole = 0;
    // One that isn't in the folder, or is empty, weighs next to nothing and takes nothing from the others.
    for (const n of all) { const size = known(n) ? this.sizes[n] : 1; whole += size; there += this.done.has(n) ? size : known(n) ? Math.min(this.got.get(n) ?? 0, size * 0.99) : 0; }
    return (this.most = Math.max(this.most, (this.wanted || this.sizes ? 1 : 0.1) * there / whole));
  },
};
/** The bytes of an answer, told piece by piece as they arrive. Null when it breaks off. */
async function pieces(name, answer) {
  try {
    if (!answer.body) return new Uint8Array(await answer.arrayBuffer());
    const parts = [], from = answer.body.getReader();
    for (let r; !(r = await from.read()).done;) { parts.push(r.value); coming.heard(name, r.value.length); }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  } catch { return null; }
}
const address = (path) => `assets/${path.split('/').map(encodeURIComponent).join('/')}`;
/** On a phone the lighter copy of a file, if the game has one in assets/light/. */
const lighter = (path) => (phone && coming.sizes?.[`assets/light/${path}`] ? `light/${path}` : path);
async function file(asked, needed = true) {
  const path = lighter(asked), name = `assets/${path}`;
  // one that isn't in the folder at all won't come later either
  let missing = false;
  const bytes = await patiently(async () => { const answer = await get(address(path)); missing = !answer.ok && !coming.sizes?.[name]; return answer.ok ? pieces(name, answer) : null; }, () => missing);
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

/** A phone or a tablet without a mouse has most likely no keys either. It says so before the game begins and runs its
 *  battery down. Whoever has a keyboard all the same presses a key, and a tap goes on to look. */
async function keyboard({ actions }) {
  const byKeys = actions.some((a) => a.keys.length && !a.keys.some((k) => k.startsWith('Mouse')));
  const pad = () => { try { return navigator.getGamepads().some((p) => p); } catch { return false; } };
  if (own?.touch || !byKeys || pad() || !matchMedia('(any-pointer: coarse)').matches || matchMedia('(any-pointer: fine)').matches) return;
  stopped.hidden = false;
  stopped.querySelector('h1').textContent = 'This game needs a keyboard';
  stopped.querySelector('p').textContent = 'Open the same address on a computer to play it. If you have a keyboard here, press any key, and the same with a gamepad. To look at it without playing, tap the screen.';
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
  const fetched = (f) => bytes.get(f) ?? bytes.set(f, before.has(f) ? file(f, false).then((b) => b?.slice().buffer) : later(f)).get(f);
  // Many cuts of one file are one buffer: it is unpacked once.
  const whole = new Map(), read = (s) => { if (!s.long) return unpacked(s); if (whole.has(s.file)) unread.splice(unread.indexOf(s.file), 1); else whole.set(s.file, unpacked({ file: s.file, loops: true })); return whole.get(s.file); };
  const unpacked = async ({ file: f, loops }) => {
    const b = await fetched(f);
    // as it came it isn't needed any more once every sound of that file has it
    unread.splice(unread.indexOf(f), 1);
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
  s.fetch = () => files.forEach((f) => before.has(f) || fetched(f));
  for (const e of ['keydown', 'pointerdown', 'click', 'touchend']) addEventListener(e, () => s.wake(), { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => s.sleep(document.hidden));
  if (!own) addEventListener('keydown', (e) => { if (s.used && e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { s.mute(); show(); } });
  window.orcSound = { stats: () => s.report() };
  return s;
}

const AWAY = 2;      // pictures that may wait for the card: one it works on, and the next
const PAUSE = 1500;      // milliseconds between two pictures
/** A quiet page over everything while the game's files come: its name, and a line for how many are there. */
function curtain(name) {
  const page = document.createElement('div'), title = page.appendChild(document.createElement('div')), track = page.appendChild(document.createElement('div')), line = track.appendChild(document.createElement('div'));
  page.id = 'loading';
  page.setAttribute('role', 'status');
  title.textContent = name;
  page.style.cssText = 'position:fixed;inset:0;display:grid;place-content:center;justify-items:center;gap:18px;padding:16px;text-align:center;background:#07080c;color:#c9ced8;font-size:22px;letter-spacing:.06em';
  track.style.cssText = 'width:min(240px,60vw);height:2px;background:#ffffff1c';
  line.style.cssText = 'height:100%;width:0;background:#c9ced8';
  stopped.before(page);      // whatever stops the game has to be seen over it
  return { name: (text) => { title.textContent = text; }, show: (part) => { line.style.width = `${Math.round(part * 100)}%`; }, end: () => page.remove() };
}
const PATIENCE = 20000;      // milliseconds in which nothing at all arrives; then the game begins with what is there

/** For whoever plays: the game's steps follow the clock here, and only here. */
function live({ game, saves, host, module, build, letters, words }, cover) {
  const held = new Set(), taps = new Set(), { actions, mouse } = game.about;
  const keys = new Keys(game.about, store()), pads = new Pads(() => navigator.getGamepads?.());
  navigator.keyboard?.getLayoutMap?.().then((m) => { keys.how.layout = m; }, () => {});      // what is printed on this keyboard
  const look = [0, 0], point = [0, 0];
  let wheel = 0;
  const down = (code) => { held.add(code); taps.add(code); }, up = (code) => held.delete(code), none = () => { held.clear(); taps.clear(); };
  // Somebody chooses a key: the next one that is pressed is told and does nothing else.
  let waits = null;
  const next = (code) => { waits?.(null); waits = null; return code === null ? null : new Promise((done) => { waits = done; }); };
  const caught = (e, code) => { if (!waits) return; e?.preventDefault(); e?.stopImmediatePropagation(); const done = waits; waits = null; done(code === 'Escape' ? null : code); };
  addEventListener('keydown', (e) => { if (!e.repeat) { keys.pad = false; caught(e, e.code); } }, { capture: true });
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    keys.pad = false;
    if (e.target.closest?.('button, a, input, select, [role=button]')) next(null); else caught(e, `Mouse${e.button}`);      // who clicks another button has changed his mind
  }, { capture: true });
  // A page of the game's own draws its settings itself, and gets the same list.
  const panel = own ? { open: false } : new Panel(keys, next, stopped), halted = () => own?.paused || panel.open;
  if (!own && actions.some((a) => a.keys.length)) addEventListener('keydown', (e) => {
    if (e.code === 'F1' && !e.repeat) { e.preventDefault(); if (document.pointerLockElement) document.exitPointerLock(); panel.toggle(); } else if (e.code === 'Escape' && panel.open) panel.close();
  });
  /** What the gamepads do now, as if it were keys. A window in the background hears nothing of them. */
  const padded = () => {
    const { pressed, released } = pads.poll(document.hidden || !document.hasFocus());
    keys.how.sony = pads.sony;
    if (pressed.length || pads.look.some((x) => x)) keys.pad = true;
    for (const c of released) up(c);
    for (const c of pressed) if (waits) caught(null, c); else { down(c); sound?.wake(); }
    // a stick that is still held after a pause goes on, a button wants to be pressed anew
    for (const c of pads.down) if (c.startsWith('PadStick')) held.add(c);
  };
  addEventListener('keydown', (e) => {
    if (halted() || e.ctrlKey || e.metaKey || e.altKey || !keys.known.has(e.code)) return;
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
  document.documentElement.addEventListener('mouseleave', () => { near = false; });      // the way outside is no turn
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (own?.touch && e.pointerType === 'touch') return;      // the page has controls of its own for fingers
    released(e);
    // A click that takes the mouse is no more than that. Only the very first one also begins a game that has this button on `begin`:
    // its title says so. Whoever comes back after Escape is in the middle of it, and there it would be a shot.
    if (mouse === 'look' && document.pointerLockElement !== canvas) { (async () => canvas.requestPointerLock())().catch(refused); if (!loose && (had || !begins(e.button))) return; }
    press(e);
  });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas || (loose && near)) { look[0] += e.movementX * 0.0022 * (own?.look.x ?? 1); look[1] -= e.movementY * 0.0022 * (own?.look.y ?? 1); }
    near = true;
    point[0] = e.clientX / innerWidth * 2 - 1;
    point[1] = 1 - e.clientY / innerHeight * 2;
  });
  addEventListener('wheel', (e) => { wheel -= Math.max(-1, Math.min(1, e.deltaY / [100, 3, 1][e.deltaMode])); }, { passive: true });

  sound = sounds({ game, module });
  const wrong = (e) => { saves?.broke(); console.error(e); note({ kind: 'game', text: e.message }); stop('The game stopped', `${e.message} Reload the page to start again.`); };
  // Each keeps the memory that its largest picture took, and a phone has little: there they are few.
  const hire = (most) => Array.from({ length: Math.min(most, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) }, () => {
    const w = worker('worker');
    w.postMessage({ module });
    w.busy = 0;
    w.onmessage = ({ data }) => { w.busy -= 1; coming.news = performance.now(); if (data.error) wrong(Error(data.error)); else if (running) try { game.jobDone(data.result); } catch (e) { wrong(e); } };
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
  /** Sees to files and jobs. True when there was something new. */
  const background = () => {
    const before = asked;
    let jobs = 0;
    // One that doesn't come is an answer, too.
    for (const { i, path } of game.wants()) { asked += 1; coming.wanted.push(`assets/${lighter(path)}`); file(path).then((b) => { if (running) game.give(i, b); }).catch(wrong).then(() => { answered += 1; }); }
    for (;;) {
      const free = workers.filter((w) => w.busy < 2).sort((a, b) => a.busy - b.busy)[0], job = free && game.job();
      if (!job) return jobs > 0 || asked > before;
      jobs += 1;
      free.busy += 1;
      free.postMessage({ job }, [job.buffer]);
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
  /** What is pressed and turned here since the last step: it counts once. */
  const presses = () => {
    const deaf = halted() || own?.alone;
    if (deaf) { none(); look.fill(0); wheel = 0; }
    let bits = own ? game.held(own.held()) : 0;
    keys.now.forEach((mine, k) => { if (mine.some((c) => held.has(c) || taps.has(c))) bits |= 1 << k; });
    if (!deaf && mouse === 'look') { look[0] += pads.look[0] * TURN[0] / STEPS * (own?.look.x ?? 1); look[1] += pads.look[1] * TURN[1] / STEPS * (own?.look.y ?? 1); }
    if (!deaf && mouse === 'point') for (const i of [0, 1]) point[i] = Math.max(-1, Math.min(1, point[i] + pads.look[i] * 1.5 / STEPS));
    const turned = own?.turned?.();      // what a finger has turned since the last step
    if (turned) { look[0] += turned[0]; look[1] += turned[1]; }
    const bound = mouse === 'look' ? { look: [...look], point: [0, 0] } : { look: [0, 0], point: mouse === 'point' ? [...point] : [0, 0] }, now = { held: bits, ...bound, wheel };
    taps.clear();
    look.fill(0);
    wheel = 0;
    return now;
  };
  // ---- a game for two, when the game's page asks for one: it has the connection, and here is the game
  const GONE = 2 ** 30, ECHO = 12, begun_at = new Map();
  let pair = null, seat = 0, solo = true, went = 0, plays = [];
  const moves = ([held, x, y]) => ({ held, look: [x, y], point: [0, 0], wheel: 0 });
  /** A step that is played again is heard only in what is new in it: the rest was heard already, maybe a moment earlier or later. */
  const hears = (k, fresh) => {
    for (const line of game.heard.split('\n')) {
      if (!line.startsWith('play ')) continue;
      const name = line.split(' ', 2)[1], at = (begun_at.get(name) ?? []).filter((x) => x > k - 60);
      if (fresh || !at.some((x) => Math.abs(x - k) <= ECHO)) { plays.push(line); at.push(k); }
      begun_at.set(name, at);
    }
  };
  /** Plays on for as long as it was since the last time. Messages do it too, so that a hidden page doesn't keep the friend waiting. */
  const goes = (now = performance.now()) => {
    const was = game.steps, first = !went;
    pair.advance(first ? 0 : (now - went) / 1000);
    went = now;
    if (game.steps === was && !first) return;
    sound?.hear([...plays, ...game.heard.split('\n').filter((l) => l && !l.startsWith('play '))].join('\n'), game.steps, () => game.camera());
    plays = [];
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
      seat = mine; solo = false; went = 0; begun_at.clear();
      game.two(seed, seat);
      pair = new Pair({ seat, send, say, read: () => { const { held, look: [x, y] } = presses(); return [held, x, y]; },
        game: { keep: () => game.keep(), back: (n) => game.back(n), mark: (n) => game.mark(n), drop: (n) => game.drop(n), step(a, b, k, fresh) { game.other(...b); game.step(moves(a)); hears(k, fresh); } } });
      const { stats } = pair, p = pair;
      return { stats, pair, receive: (bytes) => safely(() => { p.receive(bytes); if (p === pair && running && performance.now() - went > 90) goes(); }) };
    },
    /** The friend is gone: whoever is left goes on alone in the same night. */
    left() { pair?.close(); pair = null; last = null; owed = 0; },
    /** Back to a game for one, from its beginning. */
    end() { two.left(); if (solo) return; solo = true; seat = 0; game.two(crypto.getRandomValues(new Uint32Array(1))[0], 2); safely(() => saves?.give()); values.again(); },
  };
  // Written while it goes on and when the player leaves; a phone often tells of no more than that the page was hidden.
  const keep = (now) => { if (running && solo) saves?.look(now); };
  const leaves = () => safely(() => keep(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) leaves(); });
  addEventListener('pagehide', leaves);
  const kept = { get any() { return !!saves?.any; }, forget: () => saves?.forget() };
  /** For the game's own page: a screen for the keys. */
  const chooses = { list: () => keys.list(), change: (name, code) => keys.change(name, code), set: (name, codes) => keys.set(name, codes), shared: (name, code) => keys.shared(name, code), reset: () => keys.reset(), next: () => next(), label: (name) => keys.label(name), get pad() { return keys.pad; } };
  own?.live({ sound: sound ?? { loud() {} }, two, values, saves: kept, keys: chooses, resume: () => canvas.requestPointerLock(), locked: () => document.pointerLockElement === canvas });
  listen(values, game.pages, { told: (text) => console.warn(text), numbers: () => { try { return running ? game.numbers() : null; } catch { return null; } } });
  // What a picture costs here: F9 measures for some seconds and writes it over the game, ?bench does so from the start.
  const bench = new Bench(host, () => game.sharp());
  addEventListener('keydown', (e) => { if (e.code === 'F9' && !e.repeat) { e.preventDefault(); bench.toggle(); } });
  let drawn = null;
  const paint = (between) => {
    drawn = host.run(game.draw(...fit(), between));
    if (own) own.show({ numbers: game.numbers(), texts: readWords(keys.said(game.words())), now: performance.now(), width: innerWidth, height: innerHeight }); else words.show(keys.said(game.words()), innerWidth, innerHeight);
  };
  const frame = (now) => {
    if (!running) return;
    // A card that can't keep up gets no third picture. A browser lets them pile up, and then the view follows the mouse three
    // pictures late. What the mouse does meanwhile counts for the next one.
    if (away >= AWAY) { requestAnimationFrame(frame); return; }
    try {
      padded();
      if (own) sound?.rest(!!own.still);
      // A page that covers the whole picture spares a phone the drawing. What was asked for meanwhile still comes.
      if (pair) goes();
      if (own?.dark) { last = null; none(); look.fill(0); wheel = 0; pauses += 1; work = 0; paused = true; background(); requestAnimationFrame(frame); return; }
      // After a pause the game goes on where it was, it doesn't run after the clock.
      owed = Math.min(owed + (last === null ? 0 : (now - last) / 1000 * STEPS), 6);
      const between = last === null ? 0 : now - last;
      last = now;
      if (pair) owed = pair.stuck ? 1 : Math.min(1, pair.clock);      // nothing stands still here for one of two
      else if (halted()) { owed = own?.wants?.() ? 1 : 0; none(); look.fill(0); wheel = 0; }      // one step, when it has set something
      const from = performance.now();
      values.apply();
      while (!pair && owed >= 1) {
        const now = presses(), other = { held: GONE, look: [0, 0], point: [0, 0], wheel: 0 };
        if (!solo) game.other(...(seat ? [now.held, ...now.look] : [GONE, 0, 0]));
        game.step(seat ? other : now);
        sound?.hear(game.heard, game.steps, () => game.camera());
        owed -= 1;
      }
      keep(false);
      background();
      const why = game.problem();
      if (why) throw Error(why);
      paint(owed);
      bench.picture(between, performance.now() - from, drawn);
      sound?.look(() => game.camera());
      measure(between);
      eases(between);
      readout(between, now);
    } catch (e) { return wrong(e); }
    requestAnimationFrame(frame);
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
      if (answered === asked && workers.every((w) => !w.busy)) return true;
    }
    return false;
  };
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
      // What the picture itself still asks for it also draws with at once, so that is made in the usual way, and once.
      host.sideBySide(false);
      paint(0);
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
    cover.end();
    // The pictures are read. A fresh one stands by for any that are wanted later, and the memory of the others is free again.
    if (phone && workers.every((w) => !w.busy)) { for (const w of workers) w.terminate(); workers = workers.length ? hire(1) : []; }
    sound?.fetch();
    // What was pressed meanwhile was meant for a game that wasn't there yet.
    none();
    look.fill(0);
    wheel = 0;
    if (params.has('bench')) bench.start();
    requestAnimationFrame(frame);
  })().catch(wrong);
}

/** For the tools: everything happens when it is asked for, and nothing by the clock. */
function driven({ game, host, words, module, letters, card }) {
  const keys = new Keys(game.about);
  const settle = async () => { await letters; return game.settle(file); };
  return {
    about: game.about,
    problems,
    /** Plays on for `n` steps at most: { gone, over, judged }. */
    start(play) { this.player = new Player(game, play); },
    /** The same from the beginning, in a new game. */
    again(play) { const { flush } = game; game.free(); host.clear(); game = new Game(module, play); game.flush = flush; this.player = play.orders ? new Player(game, play) : null; },
    look(...a) { game.look(...a); },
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
        if (own) own.show({ numbers: game.numbers(), texts: readWords(keys.said(game.words())), now: game.steps / STEPS * 1000, width, height }); else words.show(keys.said(game.words()), width, height);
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
      for (await settle(); gone < n; gone++, await settle()) {
        if (!this.player?.next()) { if (this.player) { over = true; break; } game.step(); }
        this.log?.record(game.heard, game.steps, () => game.camera());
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
      if (own) own.show({ numbers: game.numbers(), texts: readWords(keys.said(game.words())), now: game.steps / STEPS * 1000, width, height }); else words.show(keys.said(game.words()), width, height);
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
  window.orc = open().then(driven).then((o) => ({ ok: true, about: o.about, problems, start: safe(async (p) => o.start({ ...p, seed: BigInt(p.seed) })), go: safe((n) => o.go(n)), listen: safe(async () => o.listen()), mix: safe((...a) => o.mix(...a)), draw: safe(() => o.draw()), look: safe(async (...a) => o.look(...a)), pace: safe((...a) => o.pace(...a)), card: safe(async () => o.card()), shaders: safe(() => o.shaders()), again: safe(async (p) => o.again({ ...p, seed: BigInt(p.seed) })) }), (e) => ({ ok: false, wrong: plain(e), problems }));
} else if (!globalThis.orcGone) {      // unpack.js runs before this one: without it the page is about to load anew, and nothing may begin beneath
  // The name stands in the page's title before the game itself is there.
  const cover = curtain(coming.sizes ? document.title : ''), moves = setInterval(() => { if (running) { cover.show(coming.part()); own?.comes?.(coming.part()); } else clearInterval(moves); }, 50);
  open().then(async (o) => { cover.name(o.game.about.name); await keyboard(o.game.about); if (running) live(o, cover); }).catch((e) => { if (e.lost) return lost(e.message); note(plain(e)); stop('This game can’t start here', e.message); });
  const done = cover.end;
  cover.end = () => { begun = true; try { sessionStorage.removeItem('orc-again'); } catch { /* nothing was kept */ } clearInterval(moves); own?.comes?.(1); done(); };
}
