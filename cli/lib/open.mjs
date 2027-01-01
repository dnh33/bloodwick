// orc open: play the game in one's own browser. It serves the game on this computer only, and when a file changes it
// builds again and the page begins anew. Ctrl+C ends it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { Game } from '../web/game.js';
import { CLI } from './browser.mjs';
import { ofWindows } from './find.mjs';
import { inLine } from './line.mjs';
import { asProblem, assetsOf, build, filesIn, findGame, isGameError, pageOf, sizesOf } from './project.mjs';
import { admits, runs } from './room.mjs';
import { options, print, stopped, tell } from './say.mjs';
export { me, quoted } from './say.mjs';
import { ONLY_HERE, TYPES } from './stage.mjs';
import { Timekeeper } from '../web/timekeeper.js';

export const help = `orc open [FOLDER] [--together] [--no-browser] [--port N] [--json]
  Play the game in your own browser: builds it, serves it on this computer only, and says its address.
  At a terminal it also opens the browser. It doesn't when an agent or a script runs it, over SSH, with --json or
  --no-browser, or with ORC_NO_BROWSER set: then open the address yourself.
  --together     for a game with .seats(..): every window that opens the address, on this computer only, has a seat in the same game.
                 A window that is loaded again gets its seat back
  The game's sounds begin with the first key or click, and M turns them off and on, if it
  has any and doesn't use M itself.
  When a file of the game changes, it is built again and the page begins anew. A change that doesn't build is told here and
  on the page, and the game goes on as it was. Ctrl+C ends it.`;

const PORT = 4710;

/** The program that opens an address, or why none is to be opened. */
export function opener({ asked, json, tty, env, platform }) {
  if (json) return { why: '--json is for programs' };
  if (asked) return { why: '--no-browser' };
  if (env.ORC_NO_BROWSER) return { why: 'ORC_NO_BROWSER is set' };
  if (!tty) return { why: 'nobody sits at a terminal here' };
  if (env.CI || env.SSH_CONNECTION || env.SSH_TTY) return { why: 'this is not the computer you sit at' };
  if (platform === 'darwin') return { program: 'open' };
  if (platform === 'win32') return { program: ofWindows('rundll32', env), before: ['url.dll,FileProtocolHandler'] };
  if (env.DISPLAY || env.WAYLAND_DISPLAY) return { program: 'xdg-open' };
  return { why: 'there is no screen here' };
}

// Only here and never in the game itself: orc publish doesn't take it along.
const RELOAD = `// orc open: begins anew when the game was built again, and says it when a change doesn't build.
const from = new EventSource('orc-events');
let note = null;
from.addEventListener('built', () => location.reload());
from.addEventListener('broken', (e) => {
  note ??= document.body.appendChild(document.createElement('pre'));
  note.style.cssText = 'position:fixed;left:0;right:0;bottom:0;margin:0;padding:12px 16px;max-height:40%;overflow:auto;white-space:pre-wrap;background:#300;color:#fff;font:14px/1.5 monospace';
  note.textContent = 'The last change does not build, so this is the game from before.\\n' + JSON.parse(e.data);
});
`;

/** Serves the game as it is at the moment: `now` has { wasm }. Gives { server, say }. */
function serve(game, now, port) {
  const web = path.join(CLI, 'web'), listeners = new Set();
  const server = http.createServer((ask, answer) => {
    const head = { 'content-security-policy': ONLY_HERE, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin' };
    const send = (code, type, body) => { answer.writeHead(code, { ...head, 'content-type': type, 'content-length': Buffer.byteLength(body) }); answer.end(ask.method === 'HEAD' ? undefined : body); };
    // Another page in the same browser could ask under a name of its own that leads here.
    const { port: own } = server.address();
    if (![`127.0.0.1:${own}`, `localhost:${own}`].includes(ask.headers.host)) return send(403, 'text/plain', 'only for this computer');
    // Nor may another page read what is here. Somebody who follows a link to the game comes from another page, too: that
    // is a visit and no reading, and the browser says so.
    const from = ask.headers['sec-fetch-site'], visits = ask.headers['sec-fetch-mode'] === 'navigate' && ask.headers['sec-fetch-dest'] === 'document';
    if ((ask.headers.origin && ask.headers.origin !== `http://${ask.headers.host}`) || (from && !['same-origin', 'none'].includes(from) && !visits)) return send(403, 'text/plain', 'only for the game\'s own page');
    if (ask.method !== 'GET' && ask.method !== 'HEAD') return send(405, 'text/plain', 'only for reading');
    let name;
    try { name = decodeURIComponent(new URL(ask.url, 'http://x').pathname).slice(1) || 'index.html'; } catch { return send(400, 'text/plain', 'no address'); }
    if (name === 'orc-events') {
      if (ask.method === 'HEAD') return send(405, 'text/plain', 'only for listening');
      answer.writeHead(200, { ...head, 'content-type': 'text/event-stream' });
      answer.write('retry: 1000\n\n');
      listeners.add(answer);
      ask.on('close', () => listeners.delete(answer));
      return undefined;
    }
    if (name === 'orc-reload.js') return send(200, TYPES['.js'], RELOAD);
    if (name === 'game.wasm') return send(200, TYPES['.wasm'], now.wasm);
    // Only what is in these two lists: no way leads out of them.
    const file = filesIn(web).includes(name) ? path.join(web, name) : name.startsWith('assets/') ? assetsOf(game).get(name.slice(7)) : null;
    if (!file) return send(404, 'text/plain', 'there is no such file');
    let body;
    try { body = fs.readFileSync(file); } catch { return send(404, 'text/plain', 'the file is just gone'); }
    if (name === 'index.html') body = pageOf(body.toString(), now.name, sizesOf(game, now.wasm), '<meta name="orc-making" content="">\n', now.pages).replace('</html>', '<script type="module" src="orc-reload.js"></script>\n</html>');
    return send(200, TYPES[path.extname(name).toLowerCase()] ?? 'application/octet-stream', body);
  });
  const say = (event, data = '') => { for (const l of listeners) l.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
  return new Promise((done, fail) => {
    server.on('error', (e) => {
      if (e.code === 'EADDRINUSE' && port === null) { port = 0; server.listen(0, '127.0.0.1'); return; }
      fail(e.code === 'EADDRINUSE' ? stopped(`the port ${port} is taken`, 'Name another one, or leave --port away and orc finds one.') : stopped(`the page can't be served on this computer: ${e.code ?? e.message}`, 'Look whether 127.0.0.1 may be used here.'));
    });
    server.on('listening', () => done({ server, say }));
    server.listen(port ?? PORT, '127.0.0.1');
  });
}

/** What the game is made of, as it lies there: a text that changes when any of it does. */
const state = (game, folders) => ['workspace.blood', 'package.lock', ...folders.flatMap((d) => filesIn(path.join(game, d)).map((f) => `${d}/${f}`))].map((f) => { const s = fs.statSync(path.join(game, f), { throwIfNoEntry: false }); return `${f} ${s?.size} ${s?.mtimeMs}`; }).join('\n');

export async function open(argv, { json = false } = {}) {
  const { named, plain } = options(argv, { 'no-browser': false, together: false, port: true });
  if (plain.length > 1) throw stopped('it opens one game at a time', 'Name one folder, or none inside the game.');
  const port = named.port === undefined ? null : Number(named.port);
  if (port !== null && !(Number.isInteger(port) && port >= 1024 && port <= 65535)) throw stopped(`--port ${named.port} is no port`, 'Use a number from 1024 to 65535, or leave it away.');
  const game = findGame(plain[0]), code = ['game', 'engine'], everything = [...code, 'assets'];
  /** Builds it and lets it begin once: a game that can't even begin must not take the place of one that runs. */
  const make = async () => {
    const r = await inLine(game, 'orc open', () => build(game));
    if (!r.module) return r;
    try { const g = new Game(r.module); try { g.numbers(); } finally { g.free(); } return { ...r, about: g.about }; } catch (e) { if (!isGameError(e)) throw e; return { problems: [asProblem(e, 'the game\'s beginning')] }; }
  };

  // From the first moment on, Ctrl+C ends it and leaves nothing behind.
  let server = null, over = false, end;
  const ended = new Promise((done) => { end = done; }), leave = () => { if (over) return; over = true; server?.close(); server?.closeAllConnections(); tell('\nstopped'); end(); process.exit(0); };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.prependListener(signal, leave);

  tell('building');
  let seen = state(game, everything), built = state(game, code);
  const first = await make();
  if (!first.module) return { verdict: 'fail', problems: first.problems, lines: ['The game doesn\'t build or doesn\'t begin, so there is nothing to play yet.'] };
  if (named.together && !first.about.seats) throw stopped('this game is not for many', 'Say in `about` how many can play it at once, .seats(4), and write `fn seats` and `fn step_all`: see "Many players" in engine/kit/README.md.');
  const { about } = first, now = { wasm: first.bytes, name: about.name, pages: about.pages ?? [] }, made = await serve(game, now, port);
  ({ server } = made);
  // another build is another game, and begins anew
  const meets = (seats) => { now.keeper = new Timekeeper({ seed: crypto.getRandomValues(new Uint32Array(1))[0], many: seats }); };
  if (named.together) { meets(about.seats); admits(server, () => now.keeper); runs(() => now.keeper); }
  const url = `http://127.0.0.1:${server.address().port}/${named.together ? '?together' : ''}`, way = opener({ json, asked: named['no-browser'], tty: !!process.stdout.isTTY, env: process.env, platform: process.platform });
  const keys = about.actions.filter((a) => a.keys.length).map((a) => `${a.name}: ${a.keys.join(' or ')}`);
  if (json) print('open', { verdict: 'pass', url, name: about.name, keys, browser: way.program ? 'opened' : `not opened: ${way.why}` }, true);
  else process.stdout.write(`${[`${about.name}: ${url}`, ...(keys.length ? [`  ${keys.join(', ')}`] : []), way.program ? 'Your browser opens it.' : `Open this address in your browser (it isn't opened by itself: ${way.why}).`, 'A change to a file builds it again. Ctrl+C ends it.'].join('\n')}\n`);
  if (way.program) {
    const child = spawn(way.program, [...way.before ?? [], url], { stdio: 'ignore', detached: true });
    child.on('error', () => tell(`${way.program} is not here. Open the address yourself: ${url}`));
    child.unref();
  }

  // Looked at twice a second and not told by the system: that works the same everywhere, and with every editor.
  while (!over) {
    await Promise.race([wait(500), ended]);
    if (over) break;
    const next = state(game, everything);
    if (next === seen) continue;
    await wait(200);
    if (state(game, everything) !== next) continue;      // still being written
    seen = next;
    const nextBuilt = state(game, code);
    if (nextBuilt !== built) {
      built = nextBuilt;
      tell('building');
      const r = await make().catch((e) => { if (e.name !== 'Stopped') throw e; return { problems: [{ what: e.message, fix: e.fix }] }; });
      if (!r.module) {
        const text = r.problems.map((p) => `${p.where ? `${p.where}: ` : ''}${p.what}\n  Do: ${p.fix}`).join('\n');
        tell(`The change doesn't build, the game goes on as it was.\n${text}`);
        made.say('broken', text);
        continue;
      }
      now.wasm = r.bytes;
      now.name = r.about.name;
      if (named.together) meets(r.about.seats ?? 1);
      now.pages = r.about.pages ?? [];
    }
    tell('the page begins anew');
    made.say('built');
  }
  return { plain: 0 };
}
