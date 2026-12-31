// A part of the game didn't come, though it was asked for several times. Once the page loads itself anew, for a browser remembers a
// script that failed, and a site may just have been renewed. After that it says so, and whoever plays decides: it never goes round in circles.
// It is a script of its own, so that it is there even when main.js isn't, and in a file, for a strict site forbids scripts in the page.
globalThis.orcLost = async () => {
  if (globalThis.orcGone) return;
  globalThis.orcGone = true;
  const there = await fetch(location.href, { cache: 'no-store', signal: AbortSignal.timeout(5000) }).then((a) => a.ok, () => false);      // without a line, or on one that is silent, loading anew would end on the browser's own error page
  let first = false;
  try { first = !sessionStorage.getItem('orc-again'); if (there && first) sessionStorage.setItem('orc-again', '1'); } catch { first = false; /* nothing can be kept: then it can't tell a second time from the first */ }
  if (there && first) return location.reload();
  const stopped = document.querySelector('#stop'), button = document.createElement('button');
  document.querySelector('#loading')?.remove();
  document.querySelector('#late')?.remove();
  stopped.querySelector('h1').textContent = 'The game didn’t load completely';
  stopped.querySelector('p').textContent = 'A part of it got lost on the way. Check that you are online, then try again.';
  button.textContent = 'Try again';
  button.onclick = () => location.reload();
  stopped.append(button);
  stopped.hidden = false;
  if (parent === globalThis || document.hasFocus()) button.focus();      // not away from the page around it, or from another game there
};
// Only for the page's own two: a script that a host or the game added, such as one that counts visitors, may be blocked and nobody misses it.
addEventListener('error', (e) => { if (['main.js', 'unpack.js'].some((name) => e.target?.src === new URL(name, document.baseURI).href) && !new URLSearchParams(location.search).has('tool')) orcLost(); }, true);
