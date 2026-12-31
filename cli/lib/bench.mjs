// orc bench: say what you want, and a model grows while you watch. The page is cli/bench/ on the model maker of orc make; the
// one who writes the scripts is Claude, through the Claude Code of whoever sits here, signed in as themselves. Nothing of it
// comes with orc: no key, no account, and nothing is sent to anybody but by that program.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { program } from './find.mjs';
import { isOurs, mayMake, write } from './make.mjs';
import { bringMaker, fileOf, rulesOf } from './maker.mjs';
import { remove, WINDOWS } from './move.mjs';
import { opener } from './open.mjs';
import { findGame } from './project.mjs';
import { options, print, stopped, tell } from './say.mjs';

export const help = `orc bench [FOLDER] [--model NAME] [--no-browser] [--port N] [--json]
  Say or type what you want, and a 3D model of it grows in your browser: Claude writes its script, looks at pictures of
  what came out, and makes it better. Then "Put it into the game" writes assets/NAME.glb and models/NAME.py, the same files
  as with orc make, so either can go on with them.
  Claude is asked through Claude Code on this computer, with your own account and its limits; orc has none. Install it from
  https://claude.com/claude-code and run "claude" once to sign in. It gets the talk, the script and pictures of the model,
  and no tools: it can't read your files or run anything. Without it the page still builds the scripts you write yourself.
  Talking needs a browser that knows speech (Chrome, Edge); Chrome and Edge send it to their makers to be understood.
  --model NAME   another model than the one that Claude Code uses by itself
  The page is only for this computer, and Ctrl+C ends it. With another agent than Claude, let it use orc make.`;

const PAGE = path.join(import.meta.dirname, '../bench'), PORT = 4720, MOST = 60e6;
const FILES = { 'index.html': 'index.html', 'css/bench.css': 'bench.css', 'start.py': 'start.py', ...Object.fromEntries(['app', 'bank', 'brain', 'checkpoint', 'claude', 'own', 'stage', 'voice'].map((n) => [`js/${n}.js`, `${n}.js`])) };
const KIND = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.py': 'text/plain; charset=utf-8', '.wasm': 'application/wasm' };

/** Claude Code's program, as [program, ...what stands before its own words]. npm on Windows leaves only a claude.cmd, which
 *  can't be started without a shell: then the package beside it says what stands behind it. */
export function theirs(env = process.env, { windows = WINDOWS } = {}) {
  const at = program('claude', env, { windows }); if (!windows || fs.existsSync(at)) return [at];
  const own = path.join(env.USERPROFILE ?? os.homedir(), '.local', 'bin', 'claude.exe'); if (fs.existsSync(own)) return [own];
  for (const d of (env.PATH ?? env.Path ?? '').split(';').map((x) => x.replaceAll('"', '')).filter((x) => path.isAbsolute(x) && fs.existsSync(path.join(x, 'claude.cmd')))) {
    const pack = path.join(d, 'node_modules', '@anthropic-ai', 'claude-code'); let bin; try { ({ bin } = JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8'))); } catch { continue; }
    const f = path.join(pack, typeof bin === 'string' ? bin : bin?.claude ?? ''); if (fs.statSync(f, { throwIfNoEntry: false })?.isFile()) return /\.exe$/i.test(f) ? [f] : [process.execPath, f];
  }
  return [at];
}
/** Whether Claude Code is here and signed in. Anything it doesn't say clearly counts as yes: then the first question tells. */
export function reach(claude = theirs(), env = process.env) {
  return new Promise((done) => {
    let said = ''; const [name, ...before] = [claude].flat(), p = spawn(name, [...before, 'auth', 'status'], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, env }), late = setTimeout(() => p.kill(), 15000);
    p.on('error', () => { clearTimeout(late); done({ claude: false, why: 'Claude Code is not here. Install it from https://claude.com/claude-code, run "claude" once to sign in, and begin again.' }); });
    p.stdout.on('data', (d) => { said += d; }); p.on('close', () => { clearTimeout(late); let out = false; try { out = JSON.parse(said).loggedIn === false; } catch { /* an older one, that says it in words */ } done(out ? { claude: false, why: 'Claude Code is here, but nobody is signed in. Run "claude" once, sign in, and begin again.' } : { claude: true }); });
  });
}

const SYSTEM = 'You build 3D models together with a person. Everything you need stands in the message. Answer in exactly the form that it asks for.\n';
/** What is asked, as one message: Claude Code takes no half answer to go on with, so that is told in words. */
export function asked({ messages, pictures = [] }) {
  const [first, half, on] = messages, text = half ? `${first.content}\n\nYOUR ANSWER SO FAR, which broke off:\n<sofar>${half.content}</sofar>\n\n${on.content}` : first.content;
  return `${JSON.stringify({ type: 'user', message: { role: 'user', content: [...pictures.map((p) => ({ type: 'image', source: { type: 'base64', media_type: p.type, data: p.data } })), { type: 'text', text }] } })}\n`;
}
const codeOf = (t) => (/limit|quota/i.test(t) ? 'rate_limited' : /sign(ed)? ?in|log(ged)? ?in|authenticat|api key/i.test(t) ? 'session_expired' : /too long|too large/i.test(t) ? 'prompt_too_large' : /connect|network|socket|timed? ?out|overloaded|ECONN|ENOTFOUND|(error|status)\D{0,12}5\d\d\b/i.test(t) ? 'upstream_error' : 'told');      // told: it says itself what is wrong, and asking again wouldn't help
/** Asks once and calls add(text) for each piece. Gives { truncated } or { code, message }. */
export function ask(what, { claude = theirs(), model, signal, env = process.env, system = SYSTEM }, add) {
  const room = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-bench-'));      // an empty folder: there is nothing here to know about
  fs.writeFileSync(path.join(room, 'system.txt'), system);
  return new Promise((done) => {
    let rest = '', end = null, wrong = ''; const effort = ['low', 'medium', 'high'].includes(what.effort) ? what.effort : 'low';
    const [name, ...before] = [claude].flat(), p = spawn(name, [...before, '-p', '--input-format=stream-json', '--output-format=stream-json', '--include-partial-messages', '--verbose', '--tools=', '--strict-mcp-config', '--setting-sources=', '--disable-slash-commands', '--no-session-persistence', '--system-prompt-file=system.txt', `--effort=${effort}`, ...(model ? [`--model=${model}`] : [])], { cwd: room, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env });
    const over = (r) => { if (end === true) return; end = true; signal?.removeEventListener('abort', stop); try { remove(room); } catch { /* the system clears it one day */ } done(r); }, stop = () => p.kill(); signal?.addEventListener('abort', stop);
    p.on('error', () => over({ code: 'session_expired', message: 'Claude Code is not here any more' })); p.stdin.on('error', () => {});
    p.stderr.on('data', (d) => { wrong = (wrong + d).slice(-2000); }); p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d) => {
      rest += d; const lines = rest.split('\n'); rest = lines.pop();
      for (const l of lines) { let x; try { x = JSON.parse(l); } catch { continue; } if (x.type === 'stream_event' && x.event?.delta?.type === 'text_delta') add(x.event.delta.text); else if (x.type === 'result') end = x; }
    });
    p.on('close', () => { const t = String(end?.result ?? '') || wrong; over(!end || end.is_error ? { code: t ? codeOf(t) : 'upstream_error', message: t.trim().slice(0, 300) || 'Claude Code ended without an answer' } : { truncated: end.stop_reason === 'max_tokens' }); });
    p.stdin.end(asked(what));
  });
}

const STEP = /^[a-z0-9][a-z0-9-]{0,60}$/;
/** What the page keeps between two times: small JSON files in .orc/bench/, named as the page names them. */
export function keeper(game) {
  const root = path.join(game, '.orc', 'bench'), fail = (m) => Object.assign(Error(m), { code: 'invalid' });
  const at = (name) => { const steps = name.split('/'); if (!steps.every((s) => STEP.test(s))) throw fail('no such place'); for (let i = 0, f = path.join(game, '.orc'); i <= steps.length + 1; i++) { if (fs.lstatSync(f, { throwIfNoEntry: false })?.isSymbolicLink()) throw fail(`${f} is a link to somewhere else`); f = path.join(f, ['bench', ...steps][i] ?? ''); } return path.join(root, ...steps); };
  const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  return ({ at: name, data, part }) => {
    if (typeof name !== 'string') throw fail('no such place');
    if (name.endsWith('/')) { const d = at(name.slice(0, -1)); return (fs.existsSync(d) ? fs.readdirSync(d) : []).filter((f) => f.endsWith('.json')).sort().map((f) => ({ id: f.slice(0, -5), data: read(path.join(d, f)) })).filter((x) => x.data); }
    const f = `${at(name)}.json`, id = name.split('/').at(-1); if (data === undefined) return { id, data: read(f) };
    if (part && !fs.existsSync(f)) throw fail('it is not there'); write(game, path.relative(game, f), JSON.stringify(part ? { ...read(f), ...data } : data)); return { id };
  };
}

const sum = (x) => crypto.createHash('sha256').update(x).digest('hex');
/** Puts a model into the game under a name that is free, or that this very model has already. Somebody may have gone on with
 *  its script by hand or with orc make: then that stays, and the model gets another name. Gives { name, kept }. */
export function putInto(game, { id, name, script, glb }) {
  const bytes = Buffer.from(String(glb), 'base64'); if (bytes.length < 20 || bytes.toString('latin1', 0, 4) !== 'glTF' || bytes.readUInt32LE(8) !== bytes.length) throw Object.assign(Error('that is no .glb file'), { code: 'invalid' });
  if (typeof script !== 'string' || !STEP.test(id ?? '')) throw Object.assign(Error('that is no model'), { code: 'invalid' });
  const list = keeper(game), had = list({ at: 'put/names' }).data ?? {}, base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[_0-9]+|_+$/g, '').slice(0, 40) || 'model';
  const taken = (n) => ['assets', 'models'].some((d, i) => fs.lstatSync(path.join(game, d, n + ['.glb', '.py'][i]), { throwIfNoEntry: false })); const mine = Object.hasOwn(had, id) ? had[id] : null, now = mine && path.join(game, 'models', `${mine.name}.py`), same = mine && isOurs(path.join(game, 'assets', `${mine.name}.glb`)) && fs.lstatSync(now, { throwIfNoEntry: false })?.isFile() && sum(fs.readFileSync(now)) === mine.sum;
  let n = same ? mine.name : base; for (let i = 2; !same && taken(n); i++) n = `${base}_${i}`;
  for (const f of ['models', `models/${n}.py`]) if (fs.lstatSync(path.join(game, f), { throwIfNoEntry: false })?.isSymbolicLink()) throw stopped(`${f} is a link to somewhere else`, 'orc bench writes only inside the game.', f);
  mayMake(game, n); write(game, `models/${n}.py`, script); write(game, `assets/${n}.glb`, bytes); list({ at: 'put/names', data: { ...had, [id]: { name: n, sum: sum(script) } } }); return { name: n, ...(mine && !same && fs.existsSync(now) && { kept: mine.name }) };
}

/** Serves the page. Gives { server, key }: without the key nothing is answered but the page's own files. */
export function serve(game, { port = 0, can, claude, model }) {
  const key = crypto.randomBytes(24).toString('base64url'), rules = `${rulesOf(path.join(PAGE, 'index.html'))}; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'`, kept = keeper(game), place = sum(fs.realpathSync(game)).slice(0, 12);
  const server = http.createServer(async (q, r) => {
    const own = server.address().port, head = { 'content-security-policy': rules, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin', 'referrer-policy': 'no-referrer' };
    const say = (status, x) => r.writeHead(status, { ...head, 'content-type': 'application/json' }).end(JSON.stringify(x));
    if (![`127.0.0.1:${own}`, `localhost:${own}`].includes(q.headers.host) || (q.headers.origin && q.headers.origin !== `http://${q.headers.host}`)) return say(403, { message: 'only for this computer' });
    let name; try { name = new URL(q.url, 'http://here').pathname.slice(1) || 'index.html'; } catch { return say(400, { message: 'that is no address' }); }
    if (q.method === 'GET') {
      const f = Object.hasOwn(FILES, name) ? path.join(PAGE, FILES[name]) : fileOf(name); if (!f || !fs.existsSync(f)) return say(404, { message: 'no such file' });
      return fs.createReadStream(f).pipe(r.writeHead(200, { ...head, 'content-type': KIND[path.extname(name)] ?? 'application/octet-stream' }));
    }
    const mine = Buffer.from(String(q.headers['x-orc-key'] ?? '')), right = Buffer.from(key); if (q.method !== 'POST' || mine.length !== right.length || !crypto.timingSafeEqual(mine, right)) return say(403, { message: 'Open the address that orc bench gave, with all that stands behind the #', code: 'session_expired' });
    let x; try { const parts = []; let many = 0; for await (const d of q) { many += d.length; if (many > MOST) throw Error('too much at once'); parts.push(d); } x = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch (e) { return say(400, { message: e.message, code: 'invalid' }); }
    try {
      if (name === 'can') return say(200, { ...can, game: place }); if (name === 'kept') return say(200, kept(x)); if (name === 'keep') { const put = putInto(game, x); tell(`put into the game: assets/${put.name}.glb`); return say(200, put); }
      if (name !== 'ask') return say(404, { message: 'no such thing' });
      const gone = new AbortController(); r.on('close', () => gone.abort()); r.writeHead(200, { ...head, 'content-type': 'application/x-ndjson' });
      const end = await ask(x, { claude, model, signal: gone.signal }, (add) => r.write(`${JSON.stringify({ add })}\n`)); if (end.code && !gone.signal.aborted) tell(`Claude didn't answer (${end.code}): ${end.message}`); return r.end(`${JSON.stringify(end)}\n`);
    } catch (e) { return r.headersSent ? r.end() : say(e.code === 'invalid' || e.name === 'Stopped' ? 400 : 500, { message: e.fix ? `${e.message}. ${e.fix}` : e.message, code: 'invalid' }); }
  });
  return new Promise((ok, no) => { server.once('error', (e) => (port && e.code === 'EADDRINUSE' ? server.listen(0, '127.0.0.1') : no(e))); server.listen(port, '127.0.0.1'); server.once('listening', () => ok({ server, key })); });
}

export async function bench(argv, { json = false } = {}) {
  const { named, plain } = options(argv, { 'no-browser': false, port: true, model: true });
  if (plain.length > 1) throw stopped('it works in one game at a time', 'Name one folder, or none inside the game.');
  const port = named.port === undefined ? PORT : Number(named.port); if (!(Number.isInteger(port) && port >= 1024 && port <= 65535)) throw stopped(`--port ${named.port} is no port`, 'Use a number from 1024 to 65535, or leave it away.');
  if (named.model !== undefined && !/^[a-z0-9][a-z0-9.[\]-]*$/i.test(named.model)) throw stopped(`--model ${named.model} is no name of a model`, 'For example: --model sonnet');
  const game = findGame(plain[0]); await bringMaker();
  const can = await reach(), { server, key } = await serve(game, { port, can, model: named.model }), url = `http://127.0.0.1:${server.address().port}/#${key}`;
  const way = opener({ json, asked: named['no-browser'], tty: !!process.stdout.isTTY, env: process.env, platform: process.platform });
  const lines = [`The model bench: ${url}`, ...(can.claude ? [] : [`Nobody writes the models yet. ${can.why}`]), way.program ? 'Your browser opens it.' : `Open this address in your browser (it isn't opened by itself: ${way.why}).`, 'Ctrl+C ends it.'];
  if (json) print('bench', { verdict: 'pass', url, claude: can.claude, ...(can.why && { why: can.why }) }, true); else process.stdout.write(`${lines.join('\n')}\n`);
  if (way.program) { const child = spawn(way.program, [...way.before ?? [], url], { stdio: 'ignore', detached: true }); child.on('error', () => tell(`${way.program} is not here. Open the address yourself.`)); child.unref(); }
  await new Promise((done) => { for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.once(s, done); });
  server.close(); server.closeAllConnections(); return { plain: 0 };
}
