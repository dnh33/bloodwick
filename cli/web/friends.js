// Friends play one game straight from browser to browser, without a server and without an account: one hosts, and invites the others with a text that people
// send to each other in any chat. A page of a game's own gets this as live({ friends }), and friends-panel.js is a finished one.
//   const f = friends({ say })                      say as in direct.js
//   await f.hosts(); const text = await f.invites(['Ann', 'Ben']);      one text for all of them
//   const { came, wrong } = await f.takes(answers)                        what they sent back, all at once or one by one
//   const { names, no } = f.reads(text); const answer = await f.joins(text, 0)      a friend: which of the names, and what goes back to the host
import { cleanName, readAnswers, readInvitation, writeAnswer, writeInvitation } from './codes.js';
import { Direct, SEATS } from './direct.js';
import { Lines, STUN } from './lines.js';

/** So long a line may take once both know of each other. */
const REACHES = 30000, ELSE = 'Somebody else hosts now. They can invite, and you can\'t.';

export class Friends {
  /** `many`: as a page gets it. `beats(does)`: calls it often, also when nobody looks at the page, and gives what stops it. `stun`: null asks no helper. */
  constructor({ many, beats, say = () => {}, stun = STUN }) {
    Object.assign(this, { many, beats, say, stun, sent: new Map(), direct: null, reaches: REACHES, seats: Math.min(many.can, SEATS) });
    this.away = () => this.leaves();
    addEventListener('pagehide', this.away);
  }
  get hosting() { return !!this.direct?.hosting; }
  async makes() {
    const lines = this.lines = await Lines.make({ stun: this.stun });
    if (this.gone) throw new Error('it is over already');
    return new Direct({ lines, begins: ({ send, say }) => this.many.begin({ send, say, who: '' }),
      say: (what, more) => { if (what === 'no') { this.stops(); this.many.left(); } if (what === 'here') this.here = more; this.say(what, more); } });
  }
  runs() {
    let was = performance.now(), clock = Date.now();
    // The one clock says how long the game goes on, and the other also goes on while the lid is shut.
    this.still = this.beats(() => { const now = performance.now(), day = Date.now(), seconds = (now - was) / 1000; was = now; const slept = (day - clock) / 1000; clock = day; this.direct?.advance(seconds, Math.max(seconds, slept)); });
  }
  /** This player hosts, and plays at once. */
  async hosts(seats = this.seats) {
    if (!this.many.can) throw new Error('this game isn\'t for many');
    const direct = await this.makes();
    this.direct = direct;
    this.runs();
    direct.hosts({ seed: crypto.getRandomValues(new BigUint64Array(1))[0], many: Math.min(seats, this.seats) });
  }
  /** One text for all who are named, with a way in for each. It is good as long as this page is open and hosts. */
  async invites(names) {
    if (!this.hosting) throw new Error(ELSE);
    const all = names.map(cleanName).filter(Boolean).slice(0, SEATS - 1);
    if (!all.length) all.push('Friend');
    const ones = await Promise.all(all.map(() => this.lines.calls())), tag = crypto.getRandomValues(new Uint32Array(1))[0];
    this.sent.set(tag, all.map((name, k) => ({ name, one: ones[k] })));
    // who was invited long ago and never came doesn't take up room for ever
    for (const old of [...this.sent.keys()].slice(0, -4)) { for (const { one } of this.sent.get(old)) if (!one.taken) one.drop(); this.sent.delete(old); }
    return writeInvitation({ tag, build: this.many.build, names: all, them: ones.map((o) => o.known) });
  }
  /** Reads all answers in a text. { came: names, wrong: what to tell people }. Whoever came is in the game some seconds later. */
  async takes(text) {
    if (!this.hosting) return { came: [], wrong: [ELSE] };
    const { answers, bad } = readAnswers(text), came = [], wrong = bad ? ['An answer is cut off or changed. Copy all of it.'] : [];
    for (const { tag, which, known } of answers) {
      const it = this.sent.get(tag)?.[which];
      if (!it) { wrong.push('An answer belongs to another invitation, maybe from before this page was loaded.'); continue; }
      if (it.one.taken) { if (it.one.print !== known.print) wrong.push(`Somebody has answered as ${it.name} already. Send a new invitation.`); continue; }
      if (!await it.one.answered(known).catch(() => false)) { wrong.push(`The answer of ${it.name} can't be used. Send a new invitation.`); continue; }
      came.push(it.name);
      setTimeout(() => { if (!it.one.line && !this.gone) { it.one.drop(); this.say('unreached', it.name); } }, this.reaches);
      it.one.open.then((line) => { if (this.direct) this.direct.adds(line); else line.close(); });
    }
    return { came, wrong };
  }
  /** What an invitation says: { names }, { no: why }, or null when there is none in this text. */
  reads(text) { return readInvitation(text, this.many.build); }
  /** Takes the way of the `which`-th name. Gives the answer that has to go back to the host. The game begins when the host has taken it. */
  async joins(text, which = 0) {
    const it = this.reads(text), known = it?.them?.[which];
    if (!known) throw new Error(it?.no ?? 'There is no invitation in this text.');
    const direct = await this.makes(), one = this.one = await this.lines.answers(known).catch(() => { throw new Error('This invitation can\'t be used. Ask for a new one.'); });
    if (this.gone) { one.drop(); throw new Error('it is over already'); }
    one.open.then((line) => { if (this.gone) { line.close(); return; } this.direct = direct; this.runs(); direct.joins(line); });
    return writeAnswer({ tag: it.tag, which, known: one.known });
  }
  /** From the house to the game, on the host's machine alone: see `tells` of the timekeeper. */
  tells(text) { return !!this.direct?.keeper?.tells(text); }
  /** The host sends away whoever sits there. */
  sendsAway(seat) { const it = this.here?.find((h) => h.seat === seat); if (it && this.hosting) this.direct.sendsAway(it.print); }
  stops() {
    this.gone = true;
    removeEventListener('pagehide', this.away);
    this.still?.();
    for (const all of this.sent.values()) for (const { one } of all) if (!one.line) one.drop();
    this.sent.clear();
  }
  /** One goes, and the others hear it at once. Afterwards call many.end() for a game for one. */
  leaves() { if (this.gone) return; this.direct?.leaves(); if (this.one && !this.one.line) this.one.drop(); this.stops(); }
}
