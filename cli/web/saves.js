// What a game remembers from one visit to the next (orc_save and orc_load in ../CONTRACT.md): kept in the player's own browser, under the
// name of the game, and sent nowhere.

const MOST = 200000;      // letters; a site has about five million for everything it keeps
const EVERY = 60;         // steps between two looks at whether something changed
const YOUNG = 120;        // steps after which a game that stops has not stopped because of what it was given

/** The browser's store, or null: in somebody else's frame, or where a visitor allows none, even asking for it fails. */
export const store = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

export class Saves {
  /** `note` hears what a maker should know. */
  constructor(game, kept, note = () => {}) {
    this.game = game;
    this.kept = game.i.has('orc_save') ? kept : null;
    this.key = `orc save ${game.about.name}`;
    this.note = note;
    this.last = null; this.looked = 0; this.given = false;
  }
  read(key = this.key) { try { return this.kept?.getItem(key) ?? null; } catch { return null; } }
  /** Gives the game what is kept, once, before its first step. True when it took it. It throws when the game stops over it. */
  give() {
    const text = this.read();
    if (text) this.given = this.game.load(text);
    // From here on only what changes is written: whoever only looks in changes nothing.
    this.last = this.kept ? this.game.saved() : null;
    this.looked = this.game.steps;
    return this.given;
  }
  /** Writes it when it is another than before. `now`: at once, for the player is leaving. */
  look(now = false) {
    if (!this.kept || this.last === null || (!now && this.game.steps - this.looked < EVERY)) return;
    this.looked = this.game.steps;
    const text = this.game.saved();
    if (text === this.last) return;
    this.last = text;
    if (text.length > MOST) { this.note(`the game's save has ${text.length} letters, and ${MOST} are the most that is kept`); return; }
    try { if (text) this.kept.setItem(this.key, text); else this.kept.removeItem(this.key); } catch { this.note('the browser did not keep the game\'s save: it allows none here, or its store is full'); }
  }
  /** The game stopped. If that came right after it was given a save, the next visit begins without it, or nobody would ever get in again. */
  broke() { if (this.given && this.game.steps < YOUNG) this.aside(); this.kept = null; }
  /** Puts it where the game doesn't find it, but a maker can. */
  aside() { const text = this.read(); this.given = false; if (text) try { this.kept.setItem(`${this.key} (put aside)`, text); this.kept.removeItem(this.key); } catch { /* then there is no store */ } }
  /** For the game's own page: whether there is one, and away with it. What changes after that is kept again. */
  get any() { return !!this.read(); }
  forget() { try { this.kept?.removeItem(this.key); } catch { /* the same */ } }
}
