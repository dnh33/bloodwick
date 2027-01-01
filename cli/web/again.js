// @ts-check
// After a crash or a lost graphics card the page loads itself anew, and the game goes on from its save. Only twice in a row, so that
// nobody sits before a page that goes round for ever. The tools never come here.
// What it does and where it stops come from ORC BLOOD's again.js and card.js at 2d86ae2 (MIT or Apache-2.0, OrcDev). There the game begins
// anew inside the page; here the whole page does, so nothing of what fell is left.

/** So often in a row a game begins again by itself. */
export const TRIES = 2;
/** Steps of play after which a fall is no longer "in a row": a minute. */
export const STEADY = 3600;
/** Milliseconds before each further question for a card: about five seconds in all. */
export const PAUSES = [300, 700, 1500, 2500];

/** What the game was drawn with. @typedef {'card' | 'software'} Drawn */
/** How this page came: by somebody, or by itself after a fall of a game that was drawn like this. @typedef {'visit' | Drawn} Came */

/** Counts the falls in a row. The count lies in the entry of the browser's history: that outlives a reload, and each frame has its own. */
export class Again {
  /** @param {{ state: any, replaceState(state: any, unused: string): void }} past */
  constructor(past = history) {
    this.past = past;
    const { falls, came } = past.state?.orcAgain ?? {};
    /** @type {number} */
    this.falls = Number.isInteger(falls) && falls > 0 ? falls : 0;
    /** @type {Came} */
    this.came = came === 'card' || came === 'software' ? came : 'visit';
    // whoever loads the page by hand later isn't told of this fall
    if (this.came !== 'visit') this.note('visit');
  }
  /** False when the browser keeps nothing. @param {Came} came */
  note(came) {
    try { this.past.replaceState({ ...this.past.state, orcAgain: { falls: this.falls, came } }, ''); return true; } catch { return false; }
  }
  /** Notes one more fall. False when the game has to stay down: it fell too often, or nobody could count. @param {Drawn} drawn */
  fell(drawn) {
    if (this.falls >= TRIES) return false;
    this.falls += 1;
    return this.note(drawn);
  }
  /** The game has made so many steps since it began. @param {number} steps */
  played(steps) { if (this.falls && steps >= STEADY) { this.falls = 0; this.note('visit'); } }
}

/** A phone takes the card from a page that nobody sees, and gives it back only to one that is seen. */
export async function seen(page = document) {
  while (page.hidden) await new Promise((done) => { page.addEventListener('visibilitychange', done, { once: true }); });
}

/** A card and its device. Just after a crash a browser has none for a moment, so it is asked again after each pause. Null when there is none.
 *  @param {any} gpu @param {object} ask @param {number[]} pauses */
export async function findCard(gpu, ask, pauses) {
  for (let n = 0; ; n++) {
    const last = n >= pauses.length;
    try {
      const adapter = await gpu.requestAdapter(ask);
      // timing the passes is for the speed readout (F9 or ?bench); a card without it is as good as any other
      if (adapter) return { adapter, device: await adapter.requestDevice(adapter.features?.has('timestamp-query') ? { requiredFeatures: ['timestamp-query'] } : {}) };
    } catch (e) { if (last) throw e; }      // the browser can lose it between the card and its device, too
    if (last) return null;
    await new Promise((done) => { setTimeout(done, pauses[n]); });
  }
}
