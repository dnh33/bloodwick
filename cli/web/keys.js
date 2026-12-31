// Which keys and buttons do what: as the game says it in `about`, with a gamepad's buttons for a game that names none, and as the player has
// changed it. Kept in the player's browser, by the names of the actions. No page in here: that is settings.js.

/** A standard gamepad's buttons, in the order in which a browser counts them. */
export const BUTTONS = ['PadA', 'PadB', 'PadX', 'PadY', 'PadL1', 'PadR1', 'PadL2', 'PadR2', 'PadBack', 'PadStart', 'PadL3', 'PadR3', 'PadUp', 'PadDown', 'PadLeft', 'PadRight'];
export const STICK = ['PadStickLeft', 'PadStickRight', 'PadStickUp', 'PadStickDown'];
const ways = (way, ...keys) => keys.map((k) => [k, [`PadStick${way}`, `Pad${way}`]]);
/** What a key usually is on a gamepad. */
const USUAL = new Map([...ways('Up', 'KeyW', 'ArrowUp'), ...ways('Down', 'KeyS', 'ArrowDown'), ...ways('Left', 'KeyA', 'ArrowLeft'), ...ways('Right', 'KeyD', 'ArrowRight'),
  ['Space', ['PadA']], ['KeyE', ['PadX']], ['KeyR', ['PadX']], ['KeyF', ['PadY']], ['Tab', ['PadY']], ['KeyC', ['PadB']], ['ControlLeft', ['PadB']], ['KeyQ', ['PadL1']], ['ShiftLeft', ['PadR1']], ['Mouse2', ['PadL2']], ['Mouse0', ['PadR2']], ['Enter', ['PadStart']]]);
const FREE = ['PadA', 'PadX', 'PadB', 'PadY', 'PadR1', 'PadL1', 'PadR2', 'PadL2', 'PadR3', 'PadL3'], AGAIN = ['PadY', ...FREE];      // the first that is left, and for a restart one that nobody meets by accident
export const isPad = (code) => code.startsWith('Pad');

/** Leaning lies on the two shoulder buttons, and running then on the left stick, as players know it. */
const LEANING = new Map([['KeyE', ['PadR1']], ['ShiftLeft', ['PadL3']]]);
const again = ({ name, keys }) => name === 'restart' && keys.includes('KeyR');
/** Every action with its keys, and with buttons for a gamepad when the game names none itself. */
export function withPad(actions) {
  const own = actions.map((a) => [...a.keys]);
  if (own.some((keys) => keys.some(isPad))) return own;
  const leans = ['lean_left', 'lean_right'].every((n) => actions.some((a) => a.name === n)), usual = (key) => (leans && LEANING.get(key)) || USUAL.get(key);
  const taken = new Map();      // each button with the key that it stands for: two actions on one key are on one button, too
  const more = own.map((keys, i) => { const k = again(actions[i]) ? '' : keys.find((c) => usual(c)?.every((b) => (taken.get(b) ?? c) === c)), found = usual(k) ?? []; for (const b of found) taken.set(b, k); return found; });
  // What is left takes the next free button. An action without any key is the page's own, and stays so.
  own.forEach((keys, i) => { if (!keys.length || more[i].length) return; const b = [...taken].find(([, k]) => keys.includes(k))?.[0] ?? (again(actions[i]) ? AGAIN : FREE).find((f) => !taken.has(f)); if (b) { if (!taken.has(b)) taken.set(b, keys[0]); more[i] = [b]; } });
  return own.map((keys, i) => [...keys, ...more[i]]);
}

const NAMES = { Space: 'Space', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt',
  Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse back', Mouse4: 'Mouse forward', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: '\'', Backquote: '`', Backslash: '\\', Comma: ',', Period: '.', Slash: '/',
  PadL1: 'L1', PadR1: 'R1', PadL2: 'L2', PadR2: 'R2', PadL3: 'Left stick click', PadR3: 'Right stick click', PadBack: 'Back', PadStart: 'Start', PadUp: 'D-pad up', PadDown: 'D-pad down', PadLeft: 'D-pad left', PadRight: 'D-pad right', PadStickUp: 'Left stick up', PadStickDown: 'Left stick down', PadStickLeft: 'Left stick left', PadStickRight: 'Left stick right' };
const SONY = { PadA: 'Cross', PadB: 'Circle', PadX: 'Square', PadY: 'Triangle', PadBack: 'Create', PadStart: 'Options' };
/** What a code is called for whoever plays. `layout` is the browser's own map: on a French keyboard KeyQ says A. */
export function called(code, { layout = null, sony = false } = {}) {
  if (sony && SONY[code]) return SONY[code];
  const printed = isPad(code) ? '' : layout?.get(code) ?? '';
  if (/^\S{1,2}$/.test(printed)) return printed.toUpperCase();
  return NAMES[code] ?? code.replace(/^(Key|Digit|Pad)(?=.$)/, '').replace(/^Numpad/, 'Num ');
}

/** These stay the browser's and the page's. A game that names one has it for itself. */
const KEPT = { Escape: 'Escape gives the mouse back', F1: 'F1 opens these settings', F5: 'F5 loads the page again', F9: 'F9 measures the speed', F11: 'F11 fills the screen', F12: 'F12 is the browser\'s own', MetaLeft: 'that key is the system\'s own', MetaRight: 'that key is the system\'s own' };
for (const c of ['ControlLeft', 'ControlRight', 'AltLeft', 'AltRight']) KEPT[c] = 'with another key it is the browser\'s own, and Ctrl and W closes the page';
for (const c of ['Mouse3', 'Mouse4']) KEPT[c] = 'that button leaves the page';
const PAGES = { KeyM: 'M turns the sound off', KeyP: 'P shows the speed', PadBack: 'that button opens these settings' };
const good = (codes) => Array.isArray(codes) && codes.length <= 8 && codes.every((c) => typeof c === 'string' && /^[A-Z][A-Za-z0-9]{0,24}$/.test(c));

const SENT = new RegExp(`^(?:Key[A-Z]|Digit\\d|F(?:[1-9]|1\\d|2[0-4])|Arrow(?:Up|Down|Left|Right)|(?:Shift|Control|Alt|Meta)(?:Left|Right)|Mouse[0-4]|${[...BUTTONS, ...STICK].join('|')}`
  + '|Numpad(?:\\d|Add|Subtract|Multiply|Divide|Decimal|Enter|Equal|Comma|ParenLeft|ParenRight|Backspace|Clear|ClearEntry|Hash|Star|Memory\\w+)|NumLock|CapsLock|ScrollLock|Space|Enter|Tab|Escape|Backspace|Delete|Insert|Home|End|PageUp|PageDown'
  + '|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash|Intl(?:Backslash|Ro|Yen)|PrintScreen|Pause|ContextMenu|Help|Fn|FnLock|Convert|NonConvert|KanaMode|Eject|Power|Sleep|WakeUp|Undo|Cut|Copy|Paste|Find|Open|Props|Select|Again|Lang[1-5]|(?:Media|Audio|Browser|Launch)\\w+)$');
const MEANT = { mouseleft: 'Mouse0', leftmouse: 'Mouse0', click: 'Mouse0', mousemiddle: 'Mouse1', mouseright: 'Mouse2', rightmouse: 'Mouse2', shift: 'ShiftLeft', ctrl: 'ControlLeft', control: 'ControlLeft', alt: 'AltLeft', spacebar: 'Space', '': 'Space', return: 'Enter', esc: 'Escape', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
/** Null for a key, a button or a stick that the page can send. Else what was meant, as far as one can tell, or ''. A written play presses actions by their
 *  names, so it passes with a key that nobody can press. */
export function unknown(code) {
  if (SENT.test(code)) return null;
  const c = code.trim().toLowerCase();
  if (Object.hasOwn(MEANT, c)) return MEANT[c];
  for (const like of [/^[a-z]$/.test(c) && `Key${c.toUpperCase()}`, /^\d$/.test(c) && `Digit${c}`, `${c[0]?.toUpperCase()}${c.slice(1)}`, /^key[a-z]$/.test(c) && `Key${c[3].toUpperCase()}`]) if (like && SENT.test(like)) return like;
  return '';
}

export class Keys {
  constructor(about, kept = null) {
    this.actions = about.actions;
    this.first = withPad(about.actions);
    this.now = this.first.map((k) => [...k]);
    this.kept = kept;
    this.at = `orc keys ${about.name}`;
    this.pad = false;      // whether a gamepad was used last, for `label`
    this.how = {};
    this.opens = true;     // whether F1 and a button of the pad open the settings here
    let read = null;
    try { read = JSON.parse(kept?.getItem(this.at) ?? 'null'); } catch { /* nothing kept, or nothing that can be read */ }
    if (read && typeof read === 'object') this.actions.forEach(({ name }, i) => { if (Object.hasOwn(read, name) && good(read[name])) this.now[i] = [...read[name]]; });
    this.fresh();
  }
  fresh() { this.known = new Set(this.now.flat()); }
  /** Buttons of a pad that open the settings: those that the game leaves free. */
  get doors() { return this.opens ? ['PadBack', 'PadStart'].filter((c) => !this.known.has(c)) : []; }
  index(name) { return this.actions.findIndex((a) => a.name === name); }
  /** Every action: its keys now, those that the game gave it, and what to call them. */
  list() { return this.actions.map(({ name }, i) => ({ name, keys: [...this.now[i]], first: [...this.first[i]], called: this.now[i].map((c) => called(c, this.how)) })); }
  /** Why this key can't be given to an action, or nothing. */
  why(code) { return !good([code]) ? 'that is no key' : this.first.flat().includes(code) ? undefined : KEPT[code] ?? PAGES[code]; }
  /** Gives an action exactly these. Gives back what is wrong with it, or nothing. */
  set(name, codes) {
    const i = this.index(name);
    if (i < 0) return `there is no action called ${name}`;
    if (!good(codes)) return 'a list of up to 8 keys, such as KeyW, Mouse0 or PadA';
    const why = codes.map((c) => this.why(c)).find(Boolean);
    if (why) return why;
    this.now[i] = [...new Set(codes)];
    this.keep();
  }
  /** What a list of keys on a screen does: a key takes the place of the action's keys, a button that of its buttons. */
  change(name, code) { const i = this.index(name); return this.set(name, [...(isPad(code) ? this.now[i] ?? [] : [code]).filter((c) => !isPad(c)), ...(isPad(code) ? [code] : (this.now[i] ?? []).filter(isPad))]); }
  /** Other actions that have it, too. */
  shared(name, code) { return this.actions.filter((a, i) => a.name !== name && this.now[i].includes(code)).map((a) => a.name); }
  /** All as the game gave it. */
  reset() { this.now = this.first.map((k) => [...k]); this.keep(); }
  keep() {
    this.fresh();
    const other = this.actions.flatMap(({ name }, i) => (this.now[i].join() === this.first[i].join() ? [] : [[name, this.now[i]]]));
    try { if (other.length) this.kept?.setItem(this.at, JSON.stringify(Object.fromEntries(other))); else this.kept?.removeItem(this.at); } catch { /* then it holds for this visit */ }
  }
  /** What to press for an action, as the player would say it: of what was used last, a keyboard or a gamepad. */
  label(name) {
    const i = this.index(name), door = this.pad ? this.doors[0] : 'F1';
    const mine = i < 0 ? [door ?? 'F1'] : this.now[i], code = mine.find((c) => isPad(c) === this.pad) ?? mine[0];
    return code ? called(code, this.how) : 'no key';
  }
  /** The game's words with `{key jump}` as the key that jumps now, and `{key settings}` as the one that opens the settings. */
  said(text) { return text.includes('{key ') ? text.replace(/\{key ([a-z][a-z0-9_-]*)\}/g, (all, name) => (this.index(name) < 0 && !(name === 'settings' && this.opens) ? all : this.label(name))) : text; }
}
