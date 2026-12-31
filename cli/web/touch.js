// Two thumbs on a phone held sideways, for every game: a stick under the left one, buttons or the view under the right one, a sign to pause,
// and a card that asks to turn the phone. All of it ends in the names of the game's own actions, so no rule of a game knows of it.
// A computer never makes any of this: main.js asks for it only where a finger may come.

const WAYS = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], ahead: ['ArrowUp', 'KeyW'], back: ['ArrowDown', 'KeyS'] };
const ASIDE = /^(restart|again|new|pause|menu|options|settings|help|quit)$/, MOST = 7;      // names that belong behind the pause sign, and how many small buttons there is room for
const nice = (name) => name[0].toUpperCase() + name.slice(1).replace(/[_-]/g, ' ');

/** Where each action lies: { ways: { left, right, ahead, back }, main, sides, menu, points, begins }, each an action's name or a list of them,
 *  as the game's `thumbs` say it, and the rest by what its keys usually are. `says(name)` is what stands on its button. */
export function layout({ actions, mouse, thumbs = [] }) {
  const told = new Map(thumbs.map((t) => [t.action, t])), place = (a) => told.get(a.name)?.place, free = actions.filter((a) => !place(a) && a.keys.length), named = (p) => actions.filter((a) => place(a) === p).map((a) => a.name);
  const ways = {}, take = (a) => { if (free.includes(a)) free.splice(free.indexOf(a), 1); return a.name; };      // one action may be two ways
  // A key such as W that lies beside Space thrusts and doesn't walk: that is a button.
  const guess = Object.fromEntries(Object.entries(WAYS).map(([way, keys]) => [way, named(way).length ? null : free.find((a) => a.keys.some((k) => keys.includes(k)) && !a.keys.some((k) => k === 'Space' || k === 'Enter' || k.startsWith('Mouse')))]));
  const has = (way) => guess[way] || named(way).length;
  // One letter alone is no stick: D may drop something.
  const across = has('left') && has('right'), along = has('ahead') && has('back');
  for (const way of Object.keys(WAYS)) {
    if (named(way).length) [ways[way]] = named(way);
    else if (guess[way] && (across || along) && (way === 'left' || way === 'right' ? across : true)) ways[way] = take(guess[way]);
  }
  const with_ = (key) => free.find((a) => a.keys.includes(key));
  // Where one points, the finger on the picture is the mouse and its button.
  const points = mouse === 'point' && with_('Mouse0') ? take(with_('Mouse0')) : null;
  const begin = free.find((a) => a.name === 'begin');
  if (begin) take(begin);
  const menu = [...named('menu'), ...free.filter((a) => ASIDE.test(a.name)).map(take)], mains = named('main');
  if (!mains.length && !points && free.length) mains.push(take(with_('Mouse0') ?? with_('Space') ?? with_('Enter') ?? free[0]));
  const sides = [...mains.slice(1), ...named('side'), ...free.map((a) => a.name)], main = mains[0] ?? null;
  menu.push(...sides.splice(MOST));
  return { ways, main, sides, menu, points, mouse, begins: actions.find((a) => a.name === 'begin')?.name ?? points ?? main, says: (name) => told.get(name)?.says || nice(name) };
}
/** Whether there is anything for a finger to do. */
export const playable = (l) => !!(Object.keys(l.ways).length || l.main || l.sides.length || l.menu.length || l.begins || l.mouse !== 'none');

const REACH = 52, LEAST = 0.28, STRAIGHT = 0.38;      // from the middle of the stick to its edge, the share of that which counts, and how far off a straight way still is one: eight equal ways
const TURN = 0.0056, STILL = 12;      // radians for a dot that a finger turns the view, and how far a tap may slip
// Middles of the small buttons as seen from that of the large one: near it first, then in a second ring.
const RING = [[92, 180], [92, 135], [92, 90], [160, 174], [160, 150], [160, 126], [160, 102]].map(([far, turn]) => [-far * Math.cos(turn * Math.PI / 180), far * Math.sin(turn * Math.PI / 180)]);
const MAIN = 86, SIDE = 60, EDGE = 22, MIDDLE = EDGE + MAIN / 2, BASE = EDGE + 60;

const STYLE = `
#touch { --l: env(safe-area-inset-left, 0px); --r: env(safe-area-inset-right, 0px); --b: env(safe-area-inset-bottom, 0px); --t: env(safe-area-inset-top, 0px); position: fixed; inset: 0; color: #fff; font: 600 16px Own, Letters, system-ui, sans-serif; }
#touch, #touch * { box-sizing: border-box; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
#touch[hidden], #touch [hidden], #turn[hidden] { display: none !important; }
#touch button { padding: 0; color: inherit; font: inherit; cursor: pointer; }
#touch :is(.stick, .thumb) { position: absolute; border-radius: 50%; border: 1.5px solid #ffffffa6; background: #0b0e1473; box-shadow: 0 0 0 1.5px #00000059, inset 0 1px 0 #ffffff26; transition: opacity 0.25s, background 0.12s; text-shadow: 0 1px 2px #000b, 0 0 6px #0008; }
#touch .stick { width: calc(120px * var(--k)); height: calc(120px * var(--k)); margin: calc(-60px * var(--k)); pointer-events: none; opacity: 0.8; }
#touch .stick.live { opacity: 1; }
#touch .stick i { position: absolute; inset: 50%; width: calc(50px * var(--k)); height: calc(50px * var(--k)); margin: calc(-25px * var(--k)); border-radius: 50%; background: #ffffff59; border: 1.5px solid #ffffffa6; }
#touch .stick b { position: absolute; left: 50%; top: 50%; width: 9px; height: 9px; margin: -4.5px; border: solid #fffffff0; border-width: 2px 2px 0 0; }
#touch .thumb { display: grid; place-items: center; line-height: 1; white-space: nowrap; }
#touch .thumb.main { border-width: 2px; border-color: #ffffffcc; }
#touch .thumb.down { background: #ffffffd9; color: #0b0e14; text-shadow: none; }
#touch.rests :is(.stick, .thumb.main):not(.live) { opacity: 0; pointer-events: none; }
#touch .hold { position: absolute; right: calc(var(--r) + 4px); top: calc(var(--t) + 4px); width: 48px; height: 48px; border: 0; background: none; opacity: 0.85; }
#touch .hold::before { content: ""; display: block; width: 5px; height: 16px; box-sizing: content-box; margin: auto; border: solid #fff; border-width: 0 5px; filter: drop-shadow(0 0 2px #000c); }
#touch .again { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: 14px 26px; border-radius: 10px; background: #0b0e14d9; font-size: 20px; pointer-events: none; }
#touch .sheet { position: absolute; inset: 0; display: grid; place-content: safe center; gap: 10px; overflow: auto; padding: 12px calc(var(--r) + 16px) 12px calc(var(--l) + 16px); background: #0b0e14c7; touch-action: pan-y; }
#touch .sheet h1 { margin: 0 0 4px; font: inherit; font-size: 24px; text-align: center; }
#touch .sheet button { min-width: 230px; min-height: 48px; border: 1.5px solid #ffffff59; border-radius: 10px; background: #ffffff14; font-size: 18px; touch-action: manipulation; }
#touch .sheet button:active, #touch .sheet .first { background: #fff; color: #0b0e14; }
#touch :focus-visible, #turn :focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
#turn { position: fixed; inset: 0; display: grid; place-content: center; justify-items: center; gap: 14px; padding: 24px; background: #07080c; color: #f2f3f6; text-align: center; font: 600 17px/1.4 Own, Letters, system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; }
#turn svg { width: 132px; height: 132px; }
#turn svg g { transform-origin: 50% 50%; animation: turn 3.2s cubic-bezier(0.6, 0, 0.3, 1) infinite; }
#turn b { font-size: 25px; line-height: 1.2; }
#turn p { max-width: 30ch; margin: 0; color: #a9adb9; text-wrap: balance; }
#turn .help { opacity: 0; animation: helps 0.5s 5s forwards; }
#turn button { min-height: 48px; padding: 0 24px; border: 1.5px solid #ffffff73; border-radius: 10px; background: none; color: inherit; font: inherit; }
@keyframes turn { 0%, 22% { transform: none; } 58%, 90% { transform: rotate(-90deg); } 100% { transform: rotate(-90deg); opacity: 0; } }
@keyframes helps { to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { #turn svg g { animation: none; transform: rotate(-90deg); } #touch * { transition: none !important; } }
/* The words keep clear of the camera's hole at the side. */
#words.touched { left: env(safe-area-inset-left, 0px); right: env(safe-area-inset-right, 0px); width: auto; overflow: visible; }
`;
const make = (tag, name = '', text = '') => { const e = document.createElement(tag); if (name) e.className = name; if (text) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
const apple = () => /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent);
/** The whole screen, and lying down, where a phone lets a page do that; an iPhone doesn't. */
async function wide() {
  if (apple() || window.top !== window || !document.fullscreenEnabled) return;
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch { /* then as it is */ }
}

export class Touch {
  on = false;             // fingers were used last
  stands = false;         // the phone is upright: nothing can be seen, and nothing goes on
  waits = false;          // it was, or the page was hidden, in the middle of a game: it goes on with the next touch
  open = false;           // the sheet behind the pause sign
  plays = false;          // the game says `state playing`
  sound = null;
  settings = null;        // opens the settings over the sheet
  held_ = new Map();      // finger: the action it holds
  taps = new Set();
  way = [0, 0];
  turn = [0, 0];
  /** `lay`: what `layout` gives. `changed(on)`: fingers came, or keys and mouse again. */
  constructor(name, lay, { on = false, changed = () => {} } = {}) {
    Object.assign(this, { lay, changed, words: document.querySelector('#words') });
    document.head.append(Object.assign(make('style'), { textContent: STYLE }));
    // to the edge of the glass, also beside the camera
    document.querySelector('meta[name=viewport]')?.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');
    this.layer = make('div');
    this.layer.id = 'touch';
    this.layer.className = 'rests';
    this.layer.hidden = true;
    this.buttons = new Map();
    if (Object.keys(lay.ways).length) {
      this.stick = this.layer.appendChild(make('div', 'stick'));
      this.knob = this.stick.appendChild(make('i'));
      for (const [way, turned, x, y] of [['ahead', -45, 0, -1], ['right', 45, 1, 0], ['back', 135, 0, 1], ['left', 225, -1, 0]]) if (lay.ways[way]) this.stick.appendChild(make('b')).style.transform = `translate(calc(${x * 47}px * var(--k)), calc(${y * 47}px * var(--k))) rotate(${turned}deg)`;
    }
    for (const [i, act] of [lay.main, ...lay.sides].entries()) {
      if (!act) continue;
      const e = this.layer.appendChild(make('button', i ? 'thumb' : 'thumb main', lay.says(act))), size = i ? SIDE : MAIN, [x, y] = i ? RING[i - 1] : [0, 0], letters = Math.max(3, lay.says(act).length);
      e.style.cssText = `right:calc(var(--r) + ${MIDDLE + x - size / 2}px * var(--k));bottom:calc(var(--b) + ${MIDDLE + y - size / 2}px * var(--k));width:calc(${size}px * var(--k));height:calc(${size}px * var(--k));font-size:calc(${Math.min(i ? 15 : 20, size * 1.75 / letters).toFixed(1)}px * var(--k))`;
      e.dataset.act = act;
      this.buttons.set(act, e);
    }
    const hold = this.layer.appendChild(make('button', 'hold'));
    hold.setAttribute('aria-label', 'Pause');
    hold.addEventListener('click', () => this.shows(true));
    this.again = this.layer.appendChild(make('div', 'again', 'Touch to go on'));
    this.again.setAttribute('role', 'status');
    this.sheet = this.layer.appendChild(make('div', 'sheet'));
    this.sheet.setAttribute('role', 'dialog');
    this.sheet.setAttribute('aria-label', 'Pause');
    this.again.hidden = this.sheet.hidden = true;
    this.name = name;
    this.words.after(this.layer);
    this.card();
    this.fingers();
    this.fits();
    this.use(on);
  }
  /** The card for a phone that is held upright. */
  card() {
    const it = this.turned_ = make('div');
    it.id = 'turn';
    it.hidden = true;
    it.setAttribute('role', 'status');
    it.innerHTML = '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><g><rect x="29" y="11" width="42" height="78" rx="7"/><path d="M45 81h10"/></g></svg><b>Turn your phone sideways</b>';
    if (!apple() && document.fullscreenEnabled && screen.orientation?.lock && window.top === window) it.append(make('button', '', 'Turn it for me'));
    it.append(make('p', 'help', `Nothing happens? ${apple() ? 'Swipe down from the top right corner and tap the lock with the round arrow.' : 'Swipe down from the top and switch on Auto-rotate.'}`));
    it.addEventListener('click', wide);
    document.body.append(it);
  }
  use(on) {
    if (on === this.on) return;
    this.on = on;
    this.none();
    if (!on) { this.waits = false; this.again.hidden = true; this.shows(false); }
    this.layer.hidden = !on;
    this.words.classList.toggle('touched', on);
    this.upright();
    this.changed(on);
  }
  none() { this.held_.clear(); this.looks?.clear(); this.taps.clear(); this.turn = [0, 0]; this.tap = null; this.at = null; this.lets(); this.lights(); }
  lets() { this.walks = null; this.way = [0, 0]; if (!this.stick) return; this.stick.classList.remove('live'); this.knob.style.transform = ''; this.stick.style.left = `calc(var(--l) + ${BASE}px * var(--k))`; this.stick.style.top = `calc(100% - var(--b) - ${BASE}px * var(--k))`; }
  lights() { const on = new Set(this.held_.values()); for (const [act, e] of this.buttons) e.classList.toggle('down', on.has(act)); }

  fingers() {
    const looks = this.looks = new Map(), early = { capture: true };
    const holds = (id, act) => { this.held_.set(id, act); this.taps.add(act); this.lights(); };
    // Whoever has both changes between them by using them.
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.use(true); }, early);
    addEventListener('pointermove', (e) => { if (this.on && e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.use(false); }, early);
    this.layer.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.hold, .sheet')) return;
      e.preventDefault();
      this.goes();
      const act = e.target.closest('[data-act]')?.dataset.act, { lay } = this, { clientX: x, clientY: y, pointerId: id } = e;
      if (act) { holds(id, act); if (lay.mouse === 'look') looks.set(id, [x, y]); return; }      // the same thumb goes on to look
      // Before and after a game a tap begins. It is one only once the finger is up again, for it may be on its way to the stick.
      if (!this.plays) this.tap = { id, x, y };
      // Where one points, what stands in the middle of the picture is for the finger: a keypad is 48 hundredths of the height wide.
      // But never less than the stick as it rests there, or a thumb on its right half would click: on a tablet held upright.
      if (this.stick && x < (lay.mouse === 'point' && lay.points ? Math.max((EDGE + 120) * this.k, innerWidth / 2 - innerHeight * 0.25) : innerWidth * 0.45)) {
        if (this.walks) return;
        this.walks = { id, x, y };
        this.stick.style.left = `${x}px`; this.stick.style.top = `${y}px`;
        if (this.plays) this.stick.classList.add('live');
      } else if (lay.mouse === 'look') looks.set(id, [x, y]);
      else if (lay.mouse === 'point') { this.at = { id, x, y }; if (lay.points && this.plays) holds(id, lay.points); }
      else if (lay.main && this.plays) holds(id, lay.main);      // nothing else is there for this thumb, so it needn't aim
    });
    // Whatever a finger lies on may go away meanwhile, so the window listens for the rest.
    addEventListener('pointermove', (e) => {
      const { clientX: x, clientY: y, pointerId: id } = e, w = this.walks, was = looks.get(id);
      if (this.tap?.id === id && Math.hypot(x - this.tap.x, y - this.tap.y) > STILL) this.tap = null;
      if (this.at?.id === id) Object.assign(this.at, { x, y });
      if (w?.id === id) {
        const reach = REACH * this.k, far = Math.hypot(x - w.x, y - w.y), over = Math.max(0, far - reach) / (far || 1);
        w.x += (x - w.x) * over; w.y += (y - w.y) * over;      // the stick comes along
        this.way = [(x - w.x) / reach, (y - w.y) / reach];
        this.stick.classList.add('live');
        this.stick.style.left = `${w.x}px`; this.stick.style.top = `${w.y}px`;
        this.knob.style.transform = `translate(${x - w.x}px, ${y - w.y}px)`;
      } else if (was) { this.turn[0] += (x - was[0]) * TURN; this.turn[1] -= (y - was[1]) * TURN; looks.set(id, [x, y]); }
    }, early);
    for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => {
      const { pointerId: id } = e;
      looks.delete(id);
      if (this.walks?.id === id) this.lets();
      if (this.held_.delete(id)) this.lights();
      if (this.tap?.id === id) { if (end === 'pointerup' && !this.plays && this.lay.begins) this.taps.add(this.lay.begins); this.tap = null; }
      // Only a finger that goes up lets a page fill the screen. Once: whoever leaves it wants to.
      if (this.on && end === 'pointerup' && e.pointerType === 'touch' && !this.widened) { this.widened = true; wide(); }
    }, early);
    // No loupe, no menu and no zoom from a long or a double touch.
    for (const n of ['contextmenu', 'touchstart', 'gesturestart', 'dblclick']) this.layer.addEventListener(n, (e) => { if (!e.target.closest('.hold, .sheet')) e.preventDefault(); }, { passive: false });
    addEventListener('blur', (e) => { if (e.target === window) this.none(); });      // a button that loses the focus is no window that is left
    document.addEventListener('visibilitychange', () => { if (!document.hidden || !this.on) return; this.none(); this.stops(); });
    for (const e of ['resize', 'orientationchange']) addEventListener(e, () => { this.fits(); this.upright(); });
  }
  fits() { this.k = Math.max(0.92, Math.min(1.35, Math.min(innerWidth, innerHeight) / 360)); this.layer.style.setProperty('--k', this.k); }
  /** A tablet has room enough upright, a phone hasn't. */
  upright() {
    const was = this.stands;
    this.stands = this.on && innerHeight > innerWidth && innerWidth < 600;
    if (this.stands === was) return;
    this.turned_.hidden = !this.stands;
    if (this.stands) { this.none(); this.stops(); }
  }
  /** In the middle of a game nobody is thrown back into it: the thumbs were elsewhere. */
  stops() { if (this.plays && !this.open) { this.waits = true; this.again.hidden = false; } }
  goes() { if (this.stands || !this.waits) return; this.waits = false; this.again.hidden = true; }
  shows(on) {
    if (on === this.open) return;
    this.open = on;
    this.none();
    this.goes();
    this.sheet.hidden = !on;
    if (!on) return;
    const button = (says, does, first) => { const b = make('button', first ? 'first' : '', says); b.addEventListener('click', does); return b; }, loud = () => `Sound: ${this.sound.off ? 'off' : 'on'}`;
    this.sheet.replaceChildren(make('h1', '', this.name), button('Go on', () => this.shows(false), true), ...this.lay.menu.map((act) => button(this.lay.says(act), () => { this.shows(false); this.taps.add(act); })));
    if (this.sound) { const b = button(loud(), () => { this.sound.mute(); b.textContent = loud(); }); this.sheet.append(b); }
    if (this.settings) this.sheet.append(button('Settings', this.settings));
    this.sheet.querySelector('.first').focus({ preventScroll: true });
  }
  get paused() { return this.stands || this.waits || this.open; }

  /** Names of the actions that are held in this step. */
  held() {
    const now = new Set([...this.held_.values(), ...this.taps]), [x, y] = this.way, far = Math.hypot(x, y), { ways } = this.lay;
    this.taps.clear();
    if (far > LEAST) {
      if (Math.abs(x) > far * STRAIGHT) now.add(ways[x < 0 ? 'left' : 'right']);
      if (Math.abs(y) > far * STRAIGHT) now.add(ways[y < 0 ? 'ahead' : 'back']);
    }
    now.delete(undefined);
    return [...now];
  }
  /** How far a finger turned the view since the last time, right and up, in radians. */
  turned() { const t = this.turn; this.turn = [0, 0]; return t; }

  /** After every picture: the game's state, and whether its own page has taken over for now. */
  show(state, covered = false) {
    const plays = state === 'playing' || state === undefined;
    if (plays !== this.plays) { this.plays = plays; this.tap = null; this.layer.classList.toggle('rests', !plays); }
    if (this.on && this.layer.hidden !== covered) { this.layer.hidden = covered; this.none(); }
  }
  /** How many dots at the lower corners and at the upper right one belong to the thumbs, for the words to keep clear of. */
  get room() {
    if (!this.on || this.layer.hidden) return null;
    const { lay, plays, k } = this, n = lay.sides.length;
    return { bl: plays && this.stick ? (EDGE + 120) * k : 0, br: (n > 3 ? MIDDLE + 160 + SIDE / 2 : n ? MIDDLE + 92 + SIDE / 2 : plays && lay.main ? EDGE + MAIN : 0) * k, tr: 44 };
  }
}
