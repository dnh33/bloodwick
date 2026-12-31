// The screen with which friends come together: whoever hosts writes who comes, sends one text to all of them, and puts in what they send back. A friend opens
// the link, says who they are, and sends the answer. For pages that aren't a game's own; those make a screen of their own with friends.js.
import { readInvitation } from './codes.js';
import { STUN } from './lines.js';
import { SEATS } from './direct.js';

const STYLE = `
#friends { box-sizing: border-box; width: min(560px, 100vw); max-width: none; max-height: 100dvh; margin: auto; padding: 18px 22px; border: 1px solid #ffffff2e; border-radius: 12px; background: #0b0e14f5; color: #f2f3f6; font: 600 17px/1.4 Own, Letters, system-ui, sans-serif; }
#friends::backdrop { background: #000a; }
#friends h1 { margin: 0 0 8px; font: inherit; font-size: 24px; }
#friends p { margin: 8px 0; }
#friends .small { color: #b9bdc9; font-size: 15px; }
#friends .says { color: #ffd48a; }
#friends .says:empty { display: none; }
#friends :is(input:not([type=checkbox]), textarea) { box-sizing: border-box; width: 100%; margin: 4px 0 8px; padding: 10px; border: 1px solid #ffffff59; border-radius: 8px; background: #000; color: inherit; font: inherit; }
#friends textarea { height: 5em; resize: none; overflow-wrap: anywhere; font: 14px/1.4 monospace; }
#friends label { display: block; }
#friends .line { display: flex; align-items: center; gap: 10px; min-height: 44px; }
#friends .line span { flex: 1; overflow: hidden; text-overflow: ellipsis; }
#friends input[type=checkbox] { width: 22px; height: 22px; margin: 0; }
#friends button { min-height: 46px; padding: 6px 16px; border: 1px solid #ffffff59; border-radius: 8px; background: none; color: inherit; font: inherit; cursor: pointer; }
#friends button:hover { background: #ffffff14; }
#friends button:disabled { color: #b9bdc9; cursor: default; }
#friends :is(button, input, textarea):focus-visible { outline: 2px solid #fff; outline-offset: 1px; }
#friends .row { display: flex; flex-wrap: wrap; gap: 10px; margin: 10px 0; }
#friends-note { position: fixed; left: 50%; top: 5%; transform: translateX(-50%); padding: 8px 16px; border-radius: 8px; background: #000a; color: #f2f3f6; font: 600 18px Own, Letters, system-ui, sans-serif; pointer-events: none; }
#friends-note[hidden] { display: none; }
`;
const make = (tag, text = '', name = '') => { const e = document.createElement(tag); if (name) e.className = name; e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
const button = (text, does) => { const b = make('button', text); b.onclick = does; return b; };
const row = (...all) => { const e = make('div', '', 'row'); e.append(...all); return e; };
const field = (text, what, value = '') => { const l = make('label', text), f = l.appendChild(document.createElement(what)); f.value = value; f.spellcheck = false; f.autocomplete = 'off'; return [l, f]; };
const HELPER = new URL(STUN.replace(':', '://')).hostname;

export class FriendsPanel {
  open = false;
  /** `friends(how)` makes a Friends, `many` is as a page gets it. `home`: the game's address, null for a file on this computer, where a link leads nobody. `turns(on)`: it was opened or
   *  closed. `ends(why)`: the game with the others is over for this player. */
  constructor({ friends, many, home, turns, ends }) {
    Object.assign(this, { make: friends, many, home, turns, ends, f: null, here: [], sent: null, helper: true });
    // the page is open already, and somebody opens an invitation in it: then only what is behind the # changes
    addEventListener('hashchange', () => this.begins(false));
  }
  /** Looks whether the page was opened with an invitation. `asked`: opens in any case. */
  begins(asked) {
    const invited = /^#friend-/.test(location.hash) ? location.hash : null;
    // An answer is good once, so the next visit is without it
    if (invited) history.replaceState(history.state, '', location.pathname + location.search);
    if (!invited && !asked) return;
    this.shows(true);
    if (invited && !this.f) this.invited(invited);
  }
  shows(on) {
    if (on === this.open) return;
    this.open = on;
    this.turns(on);
    if (!on) { this.box.remove(); return; }
    this.style ??= document.head.appendChild(make('style', STYLE));
    const box = this.box = document.body.appendChild(make('dialog'));
    box.id = 'friends';
    box.setAttribute('aria-label', 'Play with friends');
    box.addEventListener('close', () => { if (this.box === box) this.shows(false); });
    // what is written here is not for the game
    for (const what of ['keydown', 'keyup']) box.addEventListener(what, (e) => e.stopPropagation());
    if (this.f?.hosting) this.hosts(); else if (this.answer) this.waits(); else if (this.f) this.plays(); else this.asks();
    box.showModal();
  }
  fills(...all) { this.says = make('p', '', 'says'); this.says.setAttribute('role', 'status'); this.box.replaceChildren(make('h1', 'Play with friends'), ...all, this.says); this.box.querySelector('input:not([type=checkbox]), textarea, button')?.focus(); }
  /** Copies in the very moment of the click, or marks the text to copy by hand. */
  copies(text, area, done) {
    return button('Copy it', async () => { try { await navigator.clipboard.writeText(text); this.says.textContent = done; } catch { area.focus(); area.select(); this.says.textContent = 'This browser didn\'t copy it. It is marked now, copy it by hand.'; } });
  }
  tells() {
    const l = make('label', '', 'line'), c = make('input');
    c.type = 'checkbox'; c.checked = !this.helper;
    c.onchange = () => { this.helper = !c.checked; };
    l.append(c, make('span', 'We are all in one home'));
    return [make('p', `The game goes straight between your computers. For that everybody in it can see the network address of the others, and ${HELPER} is asked how yours looks from outside. In one home nobody has to be asked.`, 'small'), l];
  }

  asks() {
    this.fills(row(button('I invite', () => this.begin()), button('I was invited', () => this.pastes())), ...this.tells());
  }
  pastes() {
    const [l, area] = field('Put the invitation in here', 'textarea');
    area.oninput = () => this.invited(area.value);
    this.fills(l, row(button('Back', () => this.asks())));
  }
  new() {
    const f = this.make({ stun: this.helper ? undefined : null, say: (what, more) => {
      if (this.f !== f) return;
      if (what === 'in') { this.answer = null; if (this.open) { if (f.hosting) this.hosts(); else this.shows(false); } this.note(''); }
      else if (what === 'here') { if (more.length < this.here.length) this.note(more.length > 1 ? 'Somebody has left.' : 'Nobody else is here now.', 4); this.here = more; this.lists?.(); }
      else if (what === 'unreached') { const why = `${more} can't be reached: the two networks let no line through. One of you can try another network.`; if (this.open) this.says.textContent = why; else this.note(why, 8); }
      else if (what === 'apart') this.note('This computer reckons another game than the host\'s.', 6);
      else if (what === 'lost') this.note('The host is silent. Looking for a way to go on.');
      else if (what === 'back' || what === 'moved') this.note(what === 'back' ? '' : 'Somebody else hosts now.', 4);
      else if (what === 'hosts') { this.sent = null; this.note('You host now. The settings let you invite others.', 6); }
      else if (what === 'no') { this.f = null; this.answer = null; this.note(''); this.shows(false); this.ends(more); }
      else console.warn(`orc: ${what}: ${more}`);
    } });
    return this.f = f;
  }
  note(text, seconds = 0) {
    this.noted ??= Object.assign(document.body.appendChild(make('div')), { id: 'friends-note' });
    this.noted.setAttribute('role', 'status');
    this.noted.textContent = text; this.noted.hidden = !text;
    clearTimeout(this.goes);
    if (seconds) this.goes = setTimeout(() => { this.noted.hidden = true; }, seconds * 1000);
  }
  async tries(does) { try { return await does(); } catch (e) { this.f?.leaves(); this.f = null; if (this.open) { this.asks(); this.says.textContent = e.message; } return null; } }

  // ---- whoever hosts
  async begin() {
    if (this.f) return;
    const f = this.new();
    await this.tries(() => f.hosts());
  }
  hosts() {
    const [names, who] = field(`Who comes? Up to ${this.f.seats - 1} names, with commas between them`, 'input'), all = make('div'), list = make('div');
    const invites = button('Make the invitation', async () => {
      const named = who.value.split(',').map((n) => n.trim()).filter(Boolean);
      if (named.length > this.f.seats - 1) { this.says.textContent = `There is room for ${this.f.seats - 1}.`; return; }
      invites.disabled = true;
      this.says.textContent = 'A few seconds.';
      try { const code = await this.f.invites(named); this.sent = this.home ? `${this.home}#${code}` : code; if (this.says.isConnected) { this.says.textContent = ''; shares(); } } catch (e) { this.says.textContent = e.message; }
      invites.disabled = false;
    });
    const shares = () => {
      if (!this.sent) return;
      const [l1, area] = field('1. Send this to all of them. One message is enough.', 'textarea', this.sent), [l2, back] = field('2. Put in here what they send back, one by one or all at once.', 'textarea');
      area.readOnly = true;
      back.oninput = async () => {
        const text = back.value;
        if (!/answer-/.test(text)) return;
        const { came, wrong } = await this.f.takes(text);
        this.says.textContent = [...(came.length ? [`${came.join(' and ')} should be here in a few seconds.`] : []), ...wrong].join(' ');
        if (!wrong.length) back.value = '';
      };
      all.replaceChildren(l1, row(this.copies(this.sent, area, 'Copied. Leave this window open.')), l2);
    };
    this.lists = () => {
      if (!list.isConnected && list.childNodes.length) return;
      list.replaceChildren(make('p', `${this.here.length} of ${this.f.seats} are here.`), ...this.here.filter((h) => !h.me).map((h) => { const l = make('div', '', 'line'); l.append(make('span', `On seat ${h.seat + 1}`), button('Send away', () => this.f.sendsAway(h.seat))); return l; }));
    };
    this.fills(names, row(invites), all, list, row(button('Play', () => this.shows(false)), button('End it', () => this.goesAway())));
    shares(); this.lists();
  }

  // ---- whoever was invited
  invited(text) {
    const it = readInvitation(text, this.many.build);
    if (!it || it.no) { this.says.textContent = it?.no ?? (text.trim() ? 'There is no invitation in this text.' : ''); return; }
    const joins = async (k) => {
      for (const b of this.box.querySelectorAll('button')) b.disabled = true;
      this.says.textContent = 'A few seconds.';
      const f = this.new();
      this.answer = await this.tries(() => f.joins(text, k));
      if (this.answer && this.open) this.waits();
    };
    this.fills(make('p', it.names.length > 1 ? 'You are invited. Who are you?' : 'You are invited.'), row(...it.names.map((n, k) => button(it.names.length > 1 ? n : 'Join', () => joins(k)))), ...this.tells());
  }
  waits() {
    const [l, area] = field('Send this back to whoever invited you, and leave this window open. The game begins when they have put it in. If it doesn\'t within half a minute after that, your two networks let no line through: then try another one, and ask for a new invitation.', 'textarea', this.answer);
    area.readOnly = true;
    this.fills(l, row(this.copies(this.answer, area, 'Copied. Now send it.'), button('Leave it', () => this.goesAway())));
  }
  plays() { this.fills(make('p', `${this.here.length} play together.`), row(button('Play', () => this.shows(false)), button('Leave the game', () => this.goesAway()))); }
  goesAway() { const { f } = this, was = f.direct; f.leaves(); this.f = null; this.answer = null; this.sent = null; if (was) this.many.end(); this.shows(false); }
}
