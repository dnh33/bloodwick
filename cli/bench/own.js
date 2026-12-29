// What is this edition's own: orc bench, on somebody's computer, beside a game. Another edition of the same page (one that
// runs on claude.ai, say) brings another own.js and leaves the rest as it is.
export const own = {
  start: { name: 'Iron lantern', file: 'start.py' },
  hello: 'This is an iron lantern to begin with. Press Call, or type, and say what to change, or what to make instead.',
  ideas: ['A crooked chair with a woven seat', 'A brass key as long as a hand', 'Give the lantern a dent and more rust'],
  alone: 'Claude can’t be asked from here. Install Claude Code, sign in with it once, and begin orc bench again. The code panel works without it.',
  place: await globalThis.claude.place(),
  made: [], bank: false, world: null, times: '', game: null, engine: null, mic: null,
  /** Puts the finished model into the game's folder. Gives where, in a word or two. */
  async save({ id, name, glb, script }) {
    const { name: f, kept } = await globalThis.claude.keep({ id: id(), name, script, glb });
    return `It is in the game as assets/${f}.glb, its script as models/${f}.py${kept ? ` (models/${kept}.py was changed since, so it stays as it is)` : ''}`;
  },
};
