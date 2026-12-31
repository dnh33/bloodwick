// Somebody opened a link that holds progress: what the page asks them then.
import { readLink } from './link.js';

/** A question over everything, one button for each answer. Gives the number of the one that was chosen. */
function ask(place, title, text, answers) {
  place.hidden = false;
  place.querySelector('h1').textContent = title;
  place.querySelector('p').textContent = text;
  return new Promise((done) => {
    const all = answers.map((says, i) => {
      const b = place.appendChild(document.createElement('button'));
      b.textContent = says;
      b.onclick = () => { for (const e of all) e.remove(); place.hidden = true; done(i); };
      return b;
    });
    all[0].focus();
  });
}

/** What is in the link was maybe written by a stranger: nothing of it is shown, a game of its own has to take it first, and the player's own
 *  progress is only touched when they say so. Gives the save to look at, or null for the player's own game. */
export async function invited(place, id, keeper, anew) {
  const text = await readLink(id, location.hash);
  // Whatever it does to the page from here on, the next visit is without it.
  history.replaceState(history.state, '', location.pathname + location.search);
  let good = false;
  if (text !== null) {
    const trial = anew();
    try { good = trial.load(text); } catch { /* then it is none that can be used */ }
    if (!trial.i.dead) trial.free();
  }
  if (!good) { await ask(place, 'This link can\'t be used', 'It is cut off or changed, or it belongs to another game or to a newer version of this one. Your own progress is as it was.', ['Play my own game']); return null; }
  const own = keeper.found()[0]?.text;
  if (own === text) return null;
  const over = keeper.fromLink() ? `Or take it over: it takes the place of what you play now, which came out of a link as well and is gone then.${keeper.hasBefore() ? ' Your own progress from before stays beside it.' : ''}`
    : 'Or take it over: it takes the place of yours, and the settings can bring yours back.';
  const answer = await ask(place, 'This link holds somebody\'s progress', own === undefined ? 'Look at it, and nothing of it is kept in this browser. Or take it over and go on from there.'
    : `Look at it: your own progress stays as it is, and nothing new is kept. ${over}`, ['Look at it', 'Take it over', 'Play my own game']);
  if (answer === 2 || (answer === 1 && keeper.takeOver(text))) return null;
  if (answer === 1) await ask(place, 'There is no room for it', 'This browser can\'t keep it, or allows no page to keep anything. Your own progress is as it was.', ['Look at it']);
  return text;
}
