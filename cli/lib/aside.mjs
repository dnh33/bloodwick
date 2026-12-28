// What `orc upgrade` keeps aside in a game, the engine from before, and what it wrote there about how far it got. Every
// command that works in a game asks here first, so that nobody works on half an upgrade.
import fs from 'node:fs';
import path from 'node:path';
import { move } from './move.mjs';
import { stopped } from './say.mjs';

export const ASIDE = '.orc/before-upgrade';
/** Writes a file of a game: never half of it, whatever happens, and nothing beside it either. */
export const put = (game, file, bytes) => { const to = path.join(game, file), half = path.join(game, '.orc/upgrade.half'); for (const f of [to, half]) fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(half, bytes); move(half, to); };
/** About the last upgrade, or null: { state, from, to, pid, small }. `state` is 'swapping' while files change places,
 *  'checking' while orc check runs, then 'done', or 'kept' when the game doesn't pass yet. */
export const asideState = (game) => { try { return JSON.parse(fs.readFileSync(path.join(game, ASIDE, 'state.json'), 'utf8')); } catch { return null; } };
export const setAside = (game, state) => put(game, `${ASIDE}/state.json`, JSON.stringify(state));

const lives = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
/** Stops when an upgrade of this game was killed while files changed places. `alone`: nobody else is at work here, so it
 *  can't be one that still goes on. */
export function wholeGame(game, alone = false) {
  const s = asideState(game);
  if (s?.state === 'swapping' && (alone || !lives(s.pid))) throw stopped('an upgrade of this game was broken off halfway', 'Run: orc upgrade --back', 'engine');
}
/** Whether an upgrade was ended while its check ran: the new engine is there whole, and nobody knows yet whether the game passes. */
export const unjudged = (game) => { const s = asideState(game); return s?.state === 'checking' && !lives(s.pid); };
