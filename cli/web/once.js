// Crouching, running and leaning by one press instead of holding the key, for whoever chose that in the settings. The game only ever sees keys that are
// held, so no game's rules know of it, a written play stays as it is, and two machines still agree on what was pressed.
/** What can be had so, and the actions of a game it is about: those that `kit.About.first_person` and `leans` name. */
export const KINDS = { crouch: ['crouch'], run: ['run'], lean: ['lean_left', 'lean_right'] };
const WAYS = ['ahead', 'back', 'left', 'right'], ANEW = ['restart', 'again', 'new'];

export class Once {
  /** `actions`: those of the game. `chosen(kind)`: whether the player wants to press it once. */
  constructor(actions, chosen) {
    const bits = (names) => actions.reduce((all, { name }, k) => (names.includes(name) ? all | 1 << k : all), 0);
    Object.assign(this, { chosen, was: 0, on: 0, went: false, state: null, kinds: Object.entries(KINDS).map(([kind, names]) => [kind, bits(names)]).filter(([, b]) => b) });
    [this.crouch, this.run, this.lean] = Object.values(KINDS).map(bits);
    [this.ways, this.jump, this.anew] = [WAYS, ['jump'], ANEW].map(bits);
  }
  /** The kinds that this game has, for the settings. */
  get has() { return this.kinds.map(([kind]) => kind); }
  /** What the game hears for what is `held` in this step. `goes`: a stick that is pushed only partly walks, too. */
  held(held, goes = false) {
    const fresh = held & ~this.was, { crouch, run, lean, jump } = this, walks = goes || !!(held & this.ways);
    this.was = held;
    // Who jumps or runs gets up, and who crouches runs no more: else two of them would be on, and only one be seen.
    // A new game begins standing. Where the same key also shoots, it isn't that.
    if (fresh & this.anew && !(fresh & ~this.anew)) this.on = 0;
    if (fresh & jump) this.on &= ~(crouch | lean);
    if (fresh & run) this.on &= ~(crouch | lean);
    if (fresh & crouch) this.on &= ~run;
    if (fresh & lean) this.on &= ~(run | (lean & ~fresh));
    let all = 0;
    for (const [kind, bits] of this.kinds) if (this.chosen(kind)) { all |= bits; this.on ^= fresh & bits; } else this.on &= ~bits;
    // He runs until he stops. Pressed while he stands, it waits for him to go.
    if (this.went && !walks) this.on &= ~run;
    this.went = walks;
    return (held & ~all) | this.on;
  }
  /** A new game, by whatever key: everybody stands. */
  ends() { Object.assign(this, { on: 0, state: null }); }
  /** After each step. `state()` gives what the game says it is, and is asked only while something is on: a game that is played again begins standing. */
  after(state) {
    if (!this.on) { this.state = null; return; }
    const now = state(), anew = now === 'playing' && this.state !== null && this.state !== 'playing';
    if (anew) this.ends(); else this.state = now;
  }
  /** Which actions it speaks for now. */
  get all() { return this.kinds.reduce((all, [kind, bits]) => (this.chosen(kind) ? all | bits : all), 0); }
}
