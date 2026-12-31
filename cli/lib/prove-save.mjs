// The second run writes a save. Only separate, fresh instances ever read one.
// Nothing goes into the player's store, and the play starts with its own seed as always.
import { GameError } from '../web/game.js';

export function written(game) {
  const { text, wrong } = game.save();
  if (wrong) throw new GameError(`the game can't save: ${wrong}`, 'Look in save at the values it writes. See "Saves" in the kit guide.');
  return text;
}

// One cut and at most eleven changed fields. Try one change per field before trying a second.
function* damaged(text) {
  yield ['cut short', text.slice(0, -1)];
  if (!text.startsWith('orc-save 1 ')) return;
  const lines = text.split('\n'), fields = lines.slice(1, -2);
  let left = 11;
  for (const value of ['0', '-1', '999999999999999999999', 'word']) {
    for (const [i, line] of fields.entries()) {
      const field = line.split(' ', 1)[0];
      if (!/^[a-zA-Z0-9_.]{1,64}$/.test(field) || line === `${field} ${value}`) continue;
      lines[i + 1] = `${field} ${value}`;
      yield [`${field} set to ${value}`, lines.join('\n')];
      lines[i + 1] = line;
      if (!--left) return;
    }
  }
}

/** `begins(save)`: told before each part that has a time of its own, with the save it is about. */
export async function proveSave(text, fresh, load, begins = () => {}) {
  if (!text) return;
  let look;
  for (const [change, copy] of [['', text], ...damaged(text)]) {
    const save = `the save${change ? ` with ${change}` : ''}`;
    begins(save);
    const game = fresh();
    game.drops = true;
    try {
      if (!game.load(copy)) {
        if (change) continue;
        throw new GameError('the game refused its own save', 'Check that load accepts what save writes.');
      }
      if (!change && written(game) !== text) look = 'The game writes a different save just after reading its own. Check what load leaves out.';
      for (let i = 0; i < 6; i++) {
        await game.settle(load);
        begins(save);
        game.step();
        const why = game.problem();
        if (why) throw new GameError(why);
      }
    } catch (e) {
      if (!(e instanceof GameError)) throw e;
      throw new GameError(`${save}: ${e.message}`, 'In load, check every value and refuse a save the game cannot use.');
    } finally { if (!game.i.dead) game.free(); }
  }
  return look;
}
