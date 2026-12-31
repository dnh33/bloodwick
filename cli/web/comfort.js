// What makes a game easier to read, to look at and to listen to, as the player chose it in the settings: larger words, a dark ground behind them, less
// motion, and how loud each kind of sound is.
// It belongs to the person and not to a game, so all games of one site share it.
const AT = 'orc comfort';
/** How many times as large the words may be. */
export const LARGER = [1, 1.25, 1.5];
/** What a player can make quieter: everything (`all`), and each kind of sound by itself. The names are those of `CHANNELS` in game.js. */
const KINDS = ['all', 'effects', 'music', 'speech', 'ambient'];

export class Comfort {
  /** `system`: the system's own wish for less motion, as matchMedia gives it. It counts until the player says something else. */
  constructor(kept = null, system = null) {
    Object.assign(this, { kept, system, chosen: {} });
    let read = null;
    try { read = JSON.parse(kept?.getItem(AT) ?? 'null'); } catch { /* nothing kept, or nothing that can be read */ }
    if (LARGER.includes(read?.letters)) this.chosen.letters = read.letters;
    for (const kind of KINDS) if (read?.loud?.[kind] >= 0 && read.loud[kind] <= 1) (this.chosen.loud ??= {})[kind] = read.loud[kind];
    for (const what of ['ground', 'calm']) if (typeof read?.[what] === 'boolean') this.chosen[what] = read[what];
  }
  get letters() { return this.chosen.letters ?? 1; }
  get ground() { return this.chosen.ground ?? false; }
  get calm() { return this.chosen.calm ?? !!this.system?.matches; }
  /** How loud a kind of sound is, 0 to 1. */
  loud(kind) { return this.chosen.loud?.[kind] ?? 1; }
  /** The same for a game that has these kinds. One that has no row in the settings doesn't count: it can't be what makes a game silent. */
  loudIn(kinds) { return (kind) => (kinds.length > (kind === 'all' ? 0 : 1) ? this.loud(kind) : 1); }
  makes(kind, loud) { this.set('loud', { ...this.chosen.loud, [kind]: loud }); }
  set(what, much) { this.chosen[what] = much; this.keep(); }
  reset() { this.chosen = {}; this.keep(); }
  keep() { try { if (Object.keys(this.chosen).length) this.kept?.setItem(AT, JSON.stringify(this.chosen)); else this.kept?.removeItem(AT); } catch { /* then it holds for this visit */ } }
}
