// Which keys and buttons do what: as the game says it in `about`, with a gamepad's buttons for a game that names none, and as the player has
// changed it. Kept in the player's browser, by the names of the actions. No page in here but for `Panel`, at the end.

/** A standard gamepad's buttons, in the order in which a browser counts them. */
export const BUTTONS = ['PadA', 'PadB', 'PadX', 'PadY', 'PadL1', 'PadR1', 'PadL2', 'PadR2', 'PadBack', 'PadStart', 'PadL3', 'PadR3', 'PadUp', 'PadDown', 'PadLeft', 'PadRight'];
export const STICK = ['PadStickLeft', 'PadStickRight', 'PadStickUp', 'PadStickDown'];
const ways = (way, ...keys) => keys.map((k) => [k, [`PadStick${way}`, `Pad${way}`]]);
/** What a key usually is on a gamepad. */
const USUAL = new Map([...ways('Up', 'KeyW', 'ArrowUp'), ...ways('Down', 'KeyS', 'ArrowDown'), ...ways('Left', 'KeyA', 'ArrowLeft'), ...ways('Right', 'KeyD', 'ArrowRight'),
  ['Space', ['PadA']], ['KeyE', ['PadX']], ['KeyX', ['PadX']], ['KeyF', ['PadY']], ['Tab', ['PadY']], ['KeyC', ['PadB']], ['ControlLeft', ['PadB']], ['KeyQ', ['PadL1']], ['ShiftLeft', ['PadR1']], ['Mouse2', ['PadL2']], ['Mouse0', ['PadR2']], ['KeyR', ['PadBack']], ['Enter', ['PadStart']]]);
const FREE = ['PadA', 'PadX', 'PadB', 'PadY', 'PadR1', 'PadL1', 'PadR2', 'PadL2', 'PadR3', 'PadL3', 'PadBack', 'PadStart'];
export const isPad = (code) => code.startsWith('Pad');

/** Every action with its keys, and with buttons for a gamepad when the game names none itself. */
export function withPad(actions) {
  const own = actions.map((a) => [...a.keys]);
  if (own.some((keys) => keys.some(isPad))) return own;
  const taken = new Set();
  const more = own.map((keys) => { const k = keys.find((c) => USUAL.get(c)?.every((b) => !taken.has(b))), found = USUAL.get(k) ?? []; for (const b of found) taken.add(b); return found; });
  // What is left takes the next free button. An action without any key is the page's own, and stays so.
  own.forEach((keys, i) => { if (!keys.length || more[i].length) return; const b = FREE.find((f) => !taken.has(f)); if (b) { taken.add(b); more[i] = [b]; } });
  return own.map((keys, i) => [...keys, ...more[i]]);
}

const NAMES = { Space: 'Space', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt',
  Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse back', Mouse4: 'Mouse forward', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: '\'', Backquote: '`', Backslash: '\\', Comma: ',', Period: '.', Slash: '/',
  PadL1: 'L1', PadR1: 'R1', PadL2: 'L2', PadR2: 'R2', PadL3: 'Left stick click', PadR3: 'Right stick click', PadBack: 'Back', PadStart: 'Start', PadUp: 'D-pad up', PadDown: 'D-pad down', PadLeft: 'D-pad left', PadRight: 'D-pad right', PadStickUp: 'Left stick up', PadStickDown: 'Left stick down', PadStickLeft: 'Left stick left', PadStickRight: 'Left stick right' };
const SONY = { PadA: 'Cross', PadB: 'Circle', PadX: 'Square', PadY: 'Triangle' };
/** What a code is called for whoever plays. `layout` is the browser's own map: on a French keyboard KeyQ says A. */
export function called(code, { layout = null, sony = false } = {}) {
  if (sony && SONY[code]) return SONY[code];
  const printed = isPad(code) ? '' : layout?.get(code) ?? '';
  if (/^\S{1,2}$/.test(printed)) return printed.toUpperCase();
  return NAMES[code] ?? code.replace(/^(Key|Digit|Pad)(?=.$)/, '').replace(/^Numpad/, 'Num ');
}

/** These stay the browser's and the page's: M and P only when the game has them for itself. */
const KEPT = { Escape: 'Escape gives the mouse back', F1: 'F1 shows this list', F5: 'F5 loads the page again', F9: 'F9 measures the speed', F11: 'F11 fills the screen', F12: 'F12 is the browser\'s own', MetaLeft: 'that key is the system\'s own', MetaRight: 'that key is the system\'s own' };
const PAGES = { KeyM: 'M turns the sound off', KeyP: 'P shows the speed' };
const good = (codes) => Array.isArray(codes) && codes.length <= 8 && codes.every((c) => typeof c === 'string' && /^[A-Z][A-Za-z0-9]{0,24}$/.test(c));

export class Keys {
  constructor(about, kept = null) {
    this.actions = about.actions;
    this.first = withPad(about.actions);
    this.now = this.first.map((k) => [...k]);
    this.kept = kept;
    this.at = `orc keys ${about.name}`;
    this.pad = false;      // whether a gamepad was used last, for `label`
    this.how = {};
    this.count = 0;
    let read = null;
    try { read = JSON.parse(kept?.getItem(this.at) ?? 'null'); } catch { /* nothing kept, or nothing that can be read */ }
    if (read && typeof read === 'object') this.actions.forEach(({ name }, i) => { if (Object.hasOwn(read, name) && good(read[name])) this.now[i] = [...read[name]]; });
    this.fresh();
  }
  fresh() { this.known = new Set(this.now.flat()); this.count += 1; }
  index(name) { return this.actions.findIndex((a) => a.name === name); }
  /** Every action: its keys now, those that the game gave it, and what to call them. */
  list() { return this.actions.map(({ name }, i) => ({ name, keys: [...this.now[i]], first: [...this.first[i]], called: this.now[i].map((c) => called(c, this.how)) })); }
  /** Why this key can't be given to an action, or nothing. */
  why(code) { return good([code]) ? KEPT[code] ?? (this.first.flat().includes(code) ? undefined : PAGES[code]) : 'that is no key'; }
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
    const mine = this.now[this.index(name)] ?? [], code = mine.find((c) => isPad(c) === this.pad) ?? mine[0];
    return code ? called(code, this.how) : 'no key';
  }
  /** The game's words with `{key jump}` as the key that jumps now. */
  said(text) { return text.includes('{key ') ? text.replace(/\{key ([a-z][a-z0-9_-]*)\}/g, (all, name) => (this.index(name) < 0 ? all : this.label(name))) : text; }
}

/** The list of keys on the usual page: F1 opens and closes it. `next` gives the key or button that is pressed next, null for Escape. */
export class Panel {
  constructor(keys, next, before) { Object.assign(this, { keys, next, before, open: false }); }
  toggle() { if (this.open) this.close(); else this.show(); }
  close() { this.open = false; this.place?.remove(); this.place = null; this.next(null); }
  show() {
    const make = (tag, css, text = '') => { const e = document.createElement(tag); e.style.cssText = css; e.textContent = text; return e; };
    const button = 'min-height:44px;padding:6px 14px;border:1px solid #eee5;border-radius:6px;background:#ffffff14;color:inherit;font:inherit;text-align:left;cursor:pointer';
    this.open = true;
    this.place?.remove();
    const all = this.place = make('div', 'position:fixed;inset:0;overflow:auto;display:grid;place-content:safe center;padding:16px;background:#000d;color:#eee;font:16px/1.4 system-ui,sans-serif'), says = make('p', 'min-height:1.4em;margin:12px 0');
    all.setAttribute('role', 'dialog'); all.setAttribute('aria-modal', 'true'); all.setAttribute('aria-label', 'Keys');
    all.append(make('h1', 'font-size:22px;margin:0 0 12px', 'Keys'));
    says.setAttribute('role', 'status');
    const rows = make('div', 'display:grid;grid-template-columns:auto minmax(12em,1fr);gap:6px 16px;align-items:center'), nice = (name) => name[0].toUpperCase() + name.slice(1).replace(/[_-]/g, ' '), shown = [];
    const write = () => { const list = this.keys.list(); for (const [name, b] of shown) { const a = list.find((x) => x.name === name); b.textContent = a.called.join(' or ') || 'no key'; b.setAttribute('aria-label', `${nice(name)}: ${b.textContent}. Change it`); } };
    for (const { name, keys, first } of this.keys.list()) {
      if (!keys.length && !first.length) continue;      // what only the page can hold
      const b = make('button', button);
      b.onclick = async () => {
        says.textContent = `Press the key or button for ${nice(name)}. Escape leaves it as it is.`;
        b.textContent = '...';
        const code = await this.next();
        if (!this.open || this.place !== all) return;
        const why = code && this.keys.change(name, code), also = code && !why ? this.keys.shared(name, code) : [];
        says.textContent = why ? `That one can't be taken: ${why}.` : also.length ? `${also.map(nice).join(' and ')} ${also.length > 1 ? 'have' : 'has'} the same one.` : '';
        write();
      };
      shown.push([name, b]);
      rows.append(make('span', '', nice(name)), b);
    }
    const back = make('button', button, 'As they were'), done = make('button', button, 'Done'), foot = make('div', 'display:flex;gap:8px');
    back.onclick = () => { this.keys.reset(); says.textContent = ''; write(); };
    done.onclick = () => this.close();
    foot.append(done, back);
    all.append(rows, says, foot);
    write();
    this.before.before(all);
    done.focus();
  }
}
