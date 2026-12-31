// The settings on the page of every game: F1, a gamepad's Back, or the game's own menu opens them. Keys are changed here, by keyboard, mouse or pad.
// The game stands still behind it and hears nothing.
import { FASTER, LARGER } from './comfort.js';
import { isPad } from './keys.js';

const STYLE = `
#settings { box-sizing: border-box; width: min(560px, 100vw); max-width: none; max-height: 100dvh; margin: auto; padding: 0; border: 1px solid #ffffff2e; border-radius: 12px; background: #0b0e14f5; color: #f2f3f6; font: 600 17px/1.3 Own, Letters, system-ui, sans-serif; overflow: auto; overscroll-behavior: contain; }
#settings::backdrop { background: #000a; }
#settings h1 { margin: 0; padding: 18px 22px 8px; font: inherit; font-size: 24px; }
#settings h2 { margin: 0; padding: 12px 22px 4px; font: inherit; color: #b9bdc9; }
#settings .rows { padding: 0 10px; }
#settings button { box-sizing: border-box; min-height: 46px; border: 0; border-radius: 8px; background: none; color: inherit; font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
#settings .rows button { display: flex; justify-content: space-between; align-items: center; gap: 20px; width: 100%; padding: 6px 12px; text-align: left; }
#settings .rows span + span { color: #b9bdc9; text-align: right; }
#settings .foot { position: sticky; bottom: 0; padding: 8px 22px 16px; background: #0b0e14; }
#settings .foot p { min-height: 2.6em; margin: 0 0 6px; color: #ffd48a; }
#settings .foot div { display: flex; gap: 10px; }
#settings .foot button { flex: 1; border: 1px solid #ffffff59; }
@media (max-height: 460px) { #settings h1 { padding: 10px 22px 4px; font-size: 20px; } #settings .foot { padding: 6px 22px 8px; } #settings .foot p { min-height: 0; margin: 0; } }
#settings button:disabled { color: #b9bdc9; cursor: default; }
#settings input { box-sizing: border-box; width: 100%; margin: 0 0 8px; padding: 10px; border: 1px solid #ffffff59; border-radius: 8px; background: #000; color: inherit; font: inherit; }
#settings button:hover { background: #ffffff14; }
#settings button:focus { outline: 2px solid #fff; outline-offset: -2px; background: #ffffff1f; }
`;
const make = (tag, name = '', text = '') => { const e = document.createElement(tag); if (name) e.className = name; e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
const nice = (name) => name[0].toUpperCase() + name.slice(1).replace(/[_-]/g, ' ');
/** What a player reads for each kind of sound, and how loud a press makes it: each one quieter than the last, then all of it again. */
const SOUNDS = { all: 'Sound', effects: 'Effects', music: 'Music', speech: 'Voices', ambient: 'Surroundings' }, LOUD = [1, 0.8, 0.6, 0.4, 0.2, 0];
const AGAIN = [24, 7];      // pictures until a way that is held goes on to the next row, and to the one after

export class Settings {
  open = false;
  waits = null;       // somebody chooses a key: the next one that is pressed goes there and does nothing else
  /** `pads`: pad.js. `comfort`: comfort.js. `calms`: the game can be told of less motion. `looks`: its view is turned by hand. `own`: the game's own page has fingers turn it. `fingers()`: whether it is played by touch, where there are
   *  no keys to change. `progress`: what goes into a link, { guest(), link(), earlier(), back() }. `turns(on)`: it was opened or closed. `used(pad)`: what was pressed last, a key or the mouse, or a pad.
   *  `once`: what the game has that can be held or pressed once, of KINDS in once.js. `kinds`: the kinds of sound the game has; `sounds()`: one of them was made louder or quieter.
   *  `friends()`: opens what friends are invited with, null for a game that isn't for many. */
  constructor(keys, pads, comfort, { calms = false, looks = false, own = false, progress = null, fingers = () => false, turns = () => {}, used = () => {}, once = [], kinds = [], sounds = () => {}, friends = null } = {}) {
    Object.assign(this, { keys, pads, comfort, calms, looks, own, progress, fingers, turns, used, once, kinds, sounds, friends });
    addEventListener('keydown', (e) => {
      const takes = () => { e.preventDefault(); e.stopPropagation(); }, way = { ArrowUp: -1, ArrowDown: 1 }[e.code];
      if (!e.repeat) used(false);
      if (!e.repeat && this.caught(e.code)) { this.last = e.code; return takes(); }
      if (e.code === 'F1' && (this.open || keys.opens)) { takes(); if (!e.repeat) this.shows(!this.open); return; }
      if (!this.open) return;
      if (way) { takes(); return this.moves(way); }
      e.stopPropagation();      // Tab, Enter and Escape are the browser's own here
      if (e.repeat && e.code !== 'Tab') e.preventDefault();
    }, { capture: true });
    // A browser may press the row again when the chosen key goes up, and a right click also asks for its menu.
    addEventListener('keyup', (e) => { if (e.code === this.last) e.preventDefault(); this.last = null; }, { capture: true });
    addEventListener('contextmenu', (e) => { if (this.open || this.last === 'Mouse2') e.preventDefault(); }, { capture: true });
    addEventListener('pointerdown', (e) => {
      used(false);
      this.last = null;
      // Who clicks another button has changed his mind.
      if (e.pointerType !== 'mouse' || e.target.closest?.('button, a, input, select, [role=button]')) this.caught('Escape'); else if (this.caught(`Mouse${e.button}`)) { this.last = `Mouse${e.button}`; e.preventDefault(); e.stopPropagation(); }
    }, { capture: true });
  }
  /** The key or button that is pressed next, null for Escape. */
  next() { this.waits?.(null); return new Promise((done) => { this.waits = done; }); }
  caught(code) { const done = this.waits; if (!done) return false; this.waits = null; done(code === 'Escape' ? null : code); return true; }

  /** What a pad has newly pressed. Gives back what is left of it for the game. */
  pad(pressed) {
    if (pressed.length && this.caught(pressed[0])) return [];
    const { keys, open } = this;
    if (pressed.some((c) => keys.doors.includes(c)) || (open && pressed.some((c) => c === 'PadB' || c === 'PadBack'))) { this.shows(!open); return []; }
    if (!open) return pressed;
    const { down } = this.pads, has = (...ways) => ways.some((way) => down.has(`Pad${way}`) || down.has(`PadStick${way}`)), way = has('Down', 'Right') - has('Up', 'Left');
    this.held = way && way === this.way ? this.held + 1 : 0;
    if (way && (!this.held || (this.held >= AGAIN[0] && (this.held - AGAIN[0]) % AGAIN[1] === 0))) this.moves(way);
    this.way = way;
    if (pressed.includes('PadA')) document.activeElement?.closest('#settings button')?.click();
    return [];
  }
  moves(by) {
    const all = [...this.box.querySelectorAll('button:not(:disabled)')], next = all[(all.indexOf(document.activeElement) + by + all.length) % all.length];
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'center' });
  }

  shows(on) {
    if (on === this.open) return;
    this.open = on;
    this.caught('Escape');
    if (on) this.builds(); else { this.box.remove(); this.box = null; }
    this.turns(on);
  }
  builds() {
    this.style ??= document.head.appendChild(make('style', '', STYLE));
    const box = this.box = document.body.appendChild(make('dialog')), foot = make('div', 'foot'), ends = make('div'), back = make('button', '', 'As they were'), done = make('button', '', 'Done');
    box.id = 'settings';
    box.setAttribute('aria-label', 'Settings');
    box.addEventListener('close', () => { if (this.box === box) this.shows(false); });      // Escape, or a phone's own way back
    this.says = make('p');
    this.says.setAttribute('role', 'status');
    back.onclick = () => { this.keys.reset(); this.comfort.reset(); this.sounds(); this.says.textContent = ''; this.writes(); };
    done.onclick = () => this.shows(false);
    ends.append(done, back);
    foot.append(this.says, ends);
    const { comfort } = this, yes = (on) => (on ? 'On' : 'Off'), eases = make('div', 'rows');
    this.eases = [
      ['Larger words', () => (comfort.letters === 1 ? 'Off' : `${comfort.letters} times`), () => comfort.set('letters', LARGER[(LARGER.indexOf(comfort.letters) + 1) % LARGER.length])],
      ['Dark ground behind words', () => yes(comfort.ground), () => comfort.set('ground', !comfort.ground)],
      ...(this.calms ? [['Less motion', () => yes(comfort.calm), () => comfort.set('calm', !comfort.calm)]] : []),
      ...(this.looks ? [...(this.fingers() ? [['finger', 'Finger']] : [['mouse', 'Mouse'], ...(this.own ? [['finger', 'Finger']] : [])]), ...(this.pads.there ? [['pad', 'Gamepad']] : [])] : []).flatMap(([what, name]) => [
        [`${name} look speed`, () => `${comfort.fast(what)} times`, () => comfort.set(what, FASTER[(FASTER.indexOf(comfort.fast(what)) + 1) % FASTER.length])],
        [`${name} look upside down`, () => yes(comfort.over(what)), () => comfort.set(`${what}_over`, !comfort.over(what))],
      ]),
      ...this.once.map((kind) => [`${nice(kind)} by`, () => (comfort.once(kind) ? 'Pressing once' : 'Holding'), () => comfort.set(`${kind}_once`, !comfort.once(kind))]),
      // Of one kind alone nobody needs a row beside that for everything.
      ...(this.kinds.length ? ['all', ...(this.kinds.length > 1 ? this.kinds : [])] : []).map((kind) => [SOUNDS[kind], () => (comfort.loud(kind) ? `${Math.round(comfort.loud(kind) * 100)} %` : 'Off'), () => { comfort.makes(kind, LOUD[(LOUD.findIndex((x) => x <= comfort.loud(kind)) + 1) % LOUD.length]); this.sounds(); }]),
    ].map(([name, value, does]) => { const b = make('button'); b.onclick = () => { does(); this.writes(); }; eases.append(b); return [name, value, b]; });
    this.rows = this.fingers() ? [] : this.keys.list().filter((a) => a.first.length || a.keys.length).map(({ name }) => { const b = make('button'); b.onclick = () => this.changes(name, b); return [name, b]; });      // what has none only the page can hold
    const rows = make('div', 'rows');
    rows.append(...this.rows.map(([, b]) => b));
    if (this.friends) { const b = eases.appendChild(make('button', '', 'Play with friends')); b.onclick = () => { this.shows(false); this.friends(); }; }
    box.append(make('h1', '', 'Settings'), eases, ...(this.progress ? [this.shares(foot)] : []), ...(this.rows.length ? [make('h2', '', 'Keys'), rows] : []), foot);
    this.writes();
    box.showModal();
    box.querySelector('button').focus();
  }
  /** The rows for progress as a link. A browser copies only in the very moment of a click, so the link is made before. */
  shares(foot) {
    const { progress, box } = this, rows = make('div', 'rows'), copy = make('button', '', 'Copy progress link'), field = make('input');
    let href = null;
    copy.disabled = true;
    field.setAttribute('aria-label', 'Progress link');
    field.readOnly = true;
    progress.link().then((made) => { if (this.box !== box) return; href = made.href ?? null; copy.disabled = !href; if (!href) copy.textContent = made.why; });
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(href);
        this.says.textContent = `Copied. Whoever opens the link can look at this progress or go on from it.${href.length > 2000 ? ' It is long, and some chats cut it off.' : ''}`;
      } catch {
        field.value = href;
        foot.prepend(field);
        field.select();
        this.says.textContent = 'This browser didn\'t copy it. Here is the link to copy by hand.';
      }
    };
    rows.append(copy);
    if (progress.guest() || progress.earlier()) {
      const back = rows.appendChild(make('button', '', progress.guest() ? 'Play my own game' : 'Bring back my earlier progress'));
      back.onclick = () => { if (!progress.back()) this.says.textContent = 'This browser has no room to change the two. All is as it was.'; };
    }
    return rows;
  }
  row(b, name, value) { b.replaceChildren(make('span', '', name), make('span', '', value)); b.setAttribute('aria-label', `${name}: ${value}`); }
  writes() {
    for (const [name, value, b] of this.eases) this.row(b, name, value());
    const list = this.keys.list();
    // A pad's buttons only for who has one: to all others they are riddles.
    for (const [name, b] of this.rows) { const a = list.find((x) => x.name === name); this.row(b, nice(name), a.called.filter((_, i) => this.pads.there || !isPad(a.keys[i])).join(' or ') || 'no key'); }
  }
  async changes(name, b) {
    this.says.textContent = `Press the key${this.pads.there ? ' or button' : ''} for ${nice(name)}. Escape leaves it as it is.`;
    this.row(b, nice(name), '...');
    const { box } = this, code = await this.next();
    if (this.box !== box) return;
    const why = code && this.keys.change(name, code), also = code && !why ? this.keys.shared(name, code).map(nice) : [];
    this.says.textContent = why ? `That one can't be taken: ${why}.` : also.length ? `${also.join(' and ')} ${also.length > 1 ? 'have' : 'has'} the same one.` : '';
    this.writes();
  }
}
