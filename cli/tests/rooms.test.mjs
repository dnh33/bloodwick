// Rooms in the internet (cli/rooms), in workerd, the program that Cloudflare itself runs Workers with: on this computer alone, without an account.
// The six calls, a game over real connections, and what somebody could try who means no good.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { throwAway } from '../lib/cache.mjs';
import { inLine } from '../lib/line.mjs';
import { HOME, fetchPart, systemName, wrongWith } from '../lib/tools.mjs';
import { Many } from '../web/many.js';
import { HELLO, NO, PRESSES, Reader, VERSION, Writer, writePress } from '../web/turns.js';

const REPO = path.join(import.meta.dirname, '../..'), read = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
const PIN = { url: 'https://registry.npmjs.org/@cloudflare/workerd-linux-64/-/workerd-linux-64-1.20261229.1.tgz', sha: '5a8895b05c9f44443dbfe35cc5a945d0f8b8ab5e578144a73bed075f5b393af7' };
const PART = { name: 'workerd 1.20261229.1', folder: 'workerd-1.20261229.1', programs: ['bin/workerd'], size: '51 MB', wanted: (f) => f.slice(f.indexOf('/') + 1) || null };
const skip = systemName === 'linux-x64' ? false : 'workerd is pinned here for Linux on x86-64 only';
/** Most tests wait for a line to close, and it never does when somebody gets in who shouldn't. So each has an end, which names it. */
const how = { skip, timeout: 120000 };
const SITE = 'https://game.example.com', at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-rooms-'));
let server, base, long, old;
/** What wrangler.json says, as workerd wants it. The limits of `rooms.mjs` that are waited for are shorter here; everything else is the file as it is. */
function config(port, vars, disk, more) {
  const how = JSON.parse(read('cli/rooms/wrangler.json')), q = JSON.stringify;
  const files = { 'cli/rooms/rooms.mjs': read('cli/rooms/rooms.mjs'), 'cli/web/timekeeper.js': read('cli/web/timekeeper.js'), 'cli/web/turns.js': read('cli/web/turns.js') };
  const at = 'cli/web/timekeeper.js', sat = 'const SAT = 600;';
  assert.ok(files[at].includes(sat));
  files[at] = files[at].replace(sat, 'const SAT = 60;');
  for (const [is, becomes] of [['const LOADS = 2 * MINUTE;', 'const LOADS = 4 * SECOND;'], ['const EMPTY = MINUTE;', 'const EMPTY = 2 * SECOND;'], ['HELLO_IN = 10 * SECOND, DEAD = 30 * SECOND, AWAY = 5 * MINUTE;', 'HELLO_IN = 2 * SECOND, DEAD = 3 * SECOND, AWAY = 5 * SECOND;'], ['const FLOODED = MINUTE,', 'const FLOODED = 10 * SECOND,'], ...more]) {
    assert.ok(files['cli/rooms/rooms.mjs'].includes(is), is);
    files['cli/rooms/rooms.mjs'] = files['cli/rooms/rooms.mjs'].replace(is, becomes);
  }
  const limits = `import { WorkerEntrypoint } from 'cloudflare:workers'; const seen = new Map();
${how.ratelimits.map((l) => `export class ${l.name} extends WorkerEntrypoint { limit({ key }) { const k = '${l.name} ' + key, n = (seen.get(k) ?? 0) + 1; seen.set(k, n); return { success: n <= ${l.simple.limit} }; } }`).join('\n')}
export default {};`;
  return `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (services = [(name = "rooms", worker = .rooms), (name = "limits", worker = .limits), (name = "disk", disk = (path = ${JSON.stringify(disk)}, writable = true))], sockets = [(name = "http", address = "127.0.0.1:${port}", http = (), service = "rooms")]);
const limits :Workerd.Worker = (compatibilityDate = "${how.compatibility_date}", modules = [(name = "limits.mjs", esModule = ${q(limits)})]);
const rooms :Workerd.Worker = (compatibilityDate = "${how.compatibility_date}", modules = [${Object.entries(files).map(([name, text]) => `(name = ${q(name)}, esModule = ${q(text)})`).join(', ')}],
  durableObjectNamespaces = [${how.migrations[0].new_sqlite_classes.map((c) => `(className = "${c}", uniqueKey = "${c}", enableSql = true)`).join(', ')}], durableObjectStorage = (localDisk = "disk"),
  bindings = [${[...how.durable_objects.bindings.map((b) => `(name = "${b.name}", durableObjectNamespace = "${b.class_name}")`), ...how.ratelimits.map((l) => `(name = "${l.name}", service = (name = "limits", entrypoint = "${l.name}"))`), ...Object.entries({ ...how.vars, ...vars }).map(([k, v]) => `(name = "${k}", text = ${q(v)})`)].join(', ')}]);
`;
}
/** All that were started, for a test that ran out of time never stops its own, and then this program wouldn't end. */
const started = new Set();
async function runs(vars, more = []) {
  const port = await new Promise((done) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => done(p)); }); }), file = path.join(at, `${port}.capnp`);
  const disk = path.join(at, `disk-${port}`);
  fs.mkdirSync(disk);
  fs.writeFileSync(file, config(port, vars, disk, more));
  const c = spawn(path.join(HOME, PART.folder, PART.programs[0]), ['serve', file], { stdio: ['ignore', 'inherit', 'inherit'] });
  started.add(c);
  for (let k = 0; ; k++) { try { await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(20000) }); break; } catch (e) { if (k > 100 || c.exitCode !== null) throw e; await wait(100); } }
  return { base: `http://127.0.0.1:${port}`, stop: () => c.kill('SIGKILL') };
}
before(async () => {
  if (skip) return;
  const to = path.join(HOME, PART.folder);
  fs.mkdirSync(HOME, { recursive: true });
  await inLine(HOME, 'the test of rooms', async () => { if (wrongWith(to, PART, PIN.sha)) await fetchPart(to, PART, PIN, console.error); });
  server = await runs({ SITES: `${SITE} https://other.example.com`, MOST_ROOMS: '12' });
  base = server.base;
  // goes on by itself beside the others: a game that is old enough to have been saved
  long = { server: await runs({ SITES: SITE, SEATS: '8' }) };
  const code = async () => (await (await fetch(`${long.server.base}/open`, { method: 'POST', headers: { origin: SITE }, body: '{}' })).json()).code;
  long.code = await code();
  long.players = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((who) => player(long.code, who, 'toy', long.server.base));
  // and a line that will not close, in a room beside
  const beside = await code();
  old = await stubborn(beside, { to: long.server.base, who: 'old' });
  Object.assign(old, { since: Date.now(), friend: player(beside, 'friend', 'toy', long.server.base) });
  old.clock = setInterval(() => old.s.write(old.frame(Buffer.from(writePress(new Writer(PRESSES).u32(0).u8(1), [0, 0, 0]).done()))), 500);
}, { timeout: 300000 });
after(() => { clearInterval(old?.clock); old?.s.destroy(); for (const c of started) c.kill('SIGKILL'); throwAway(at); });

let people = 0;
const somebody = () => `192.0.2.${++people}`;
const asks = async (way, { body, who = somebody(), origin = SITE, method = body === undefined ? 'GET' : 'POST', headers } = {}) => {
  const r = await fetch(base + way, { method, headers: { 'cf-connecting-ip': who, ...(origin && { origin }), ...headers }, body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body) });
  return { status: r.status, head: r.headers, says: r.status === 204 ? null : await r.json() };
};
const opens = async (body = {}, who) => { const r = await asks('/open', { body, who }); assert.equal(r.status, 200, JSON.stringify(r.says)); return r.says; };
/** A bare connection, and what it was told at the end. */
function line(code, { who = somebody(), origin = SITE, to = base } = {}) {
  const ws = new WebSocket(`${to.replace('http', 'ws')}/in?code=${code}`, { headers: { 'cf-connecting-ip': who, ...(origin && { origin }) } }), l = { ws, got: [], no: null };
  ws.binaryType = 'arraybuffer';
  l.open = new Promise((done) => { ws.onopen = () => done(true); ws.onerror = () => done(false); });
  l.over = new Promise((done) => { ws.onclose = () => done(l.no); });
  ws.onmessage = ({ data }) => { const b = new Uint8Array(data); l.got.push(b); if (b[0] === NO) { const r = new Reader(b); r.u8(); l.no = r.text(1024); } };
  return l;
}
/** A player with a small game, in which every press changes all that comes after it. */
function player(code, who, build = 'toy', to = base, from) {
  const l = line(code, { to, who: from }), kept = new Map(), p = { l, said: [], sure: new Map() }, mix = (h, x) => Math.imul(h ^ (x | 0), 0x01000193) >>> 0;
  let state = 0, next = 1, step = 0;
  const game = { begin: ({ seed, seat }) => { p.seed = seed; p.seat = seat; state = Number(seed & 0xffffffn); }, keep: () => { kept.set(next, state); return next++; }, back: (n) => { state = kept.get(n); }, drop: (n) => kept.delete(n), mark: (n) => kept.get(n), whole: () => new Uint8Array(Uint32Array.of(state).buffer), from: (b, k) => { p.from = k; [state] = new Uint32Array(b.slice().buffer); return true; },
    step({ seats }) { for (const s of seats) state = s ? mix(mix(state, s[0] + 1), s[1] * 1e6) : mix(state, 7); } };
  l.open.then(() => {
    p.many = new Many({ game, who, build, say: (...s) => p.said.push(s), send: (b) => { if (l.ws.readyState === 1) l.ws.send(b); }, read: () => [step++ % 40 < 20 ? 1 : 2, 0.01, 0] });
    l.ws.addEventListener('message', ({ data }) => p.many.receive(new Uint8Array(data)));
    p.clock = setInterval(() => p.many.advance(1 / 60), 1000 / 60);
  });
  p.leaves = () => { clearInterval(p.clock); l.ws.close(); };
  l.over.then(() => clearInterval(p.clock));
  return p;
}
const until = async (what, why, seconds = 10) => { for (const from = Date.now(); !await what(); await wait(50)) assert.ok(Date.now() - from < seconds * 1000, why); };
const lists = async () => (await asks('/list')).says;

test('friends open a room, come in by its code and play one game; whoever comes back has the same seat', how, async () => {
  const { code, key } = await opens({ many: 3 });
  assert.match(code, /^[0-9a-hjkmnp-tv-z]{8}$/); assert.match(key, /^[0-9a-f]{32}$/);
  const a = player(code, 'a'), b = player(`${code.slice(0, 4).toUpperCase()}-${code.slice(4)}`, 'b');
  await until(() => a.said.length && b.said.length, 'both are in');
  assert.deepEqual([...a.said, ...b.said].map(([s]) => s), ['ready', 'ready']);
  assert.equal(a.seed, b.seed); assert.notEqual(a.seat, b.seat);
  const from = a.many.sure, t = Date.now();
  await wait(3000);
  const speed = (a.many.sure - from) / (Date.now() - t) * 1000;
  assert.ok(speed > 54 && speed < 66, `${speed} steps a second`);
  assert.ok(a.many.stats.marks > 1);
  // only who opened it may show it to strangers
  const row = async () => (await lists()).find((r) => r.code === code);
  assert.equal(await row(), undefined);
  assert.equal((await asks(`/lets?code=${code}`, { body: { key: '0'.repeat(32), everybody: true } })).status, 403);
  assert.equal(await row(), undefined);
  assert.deepEqual((await asks(`/lets?code=${code}`, { body: { key, everybody: true } })).says, { everybody: true });
  assert.deepEqual(await row(), { code, here: 2, many: 3 });
  assert.equal((await asks(`/lets?code=${code}`, { body: { key, everybody: false } })).status, 200);
  assert.equal(await row(), undefined);
  // away and back again
  b.leaves(); await b.l.over;
  const again = player(code, 'b');
  await until(() => again.said.length, 'back again');
  assert.deepEqual([again.seat, again.seed], [b.seat, b.seed]);
  assert.equal(await player(code, 'x', 'other').l.over, 'another version of the game');
  const c = player(code, 'c'); await until(() => c.said.length, 'the third');
  assert.equal(await player(code, 'd').l.over, 'all seats are taken');
  assert.ok([a, again, c].every((p) => p.said.length === 1), JSON.stringify([a, again, c].map((p) => p.said)));
  // a seat that somebody just left is kept for them, whoever else has the code
  await wait(1500);
  again.leaves(); await again.l.over;
  assert.equal(await player(code, 'd').l.over, 'all seats are taken');
  const back = player(code, 'b'); await until(() => back.said.length, 'the seat was kept');
  assert.equal(back.seat, b.seat);
  // nobody is there any more: the room is over, and its code leads nowhere
  for (const p of [a, back, c]) p.leaves();
  await wait(3500);
  assert.equal(await line(code).over, 'there is no such room, or it has ended');
  assert.equal((await asks(`/lets?code=${code}`, { body: { key, everybody: true } })).status, 403);
});
test('only the sites that are named get in', how, async () => {
  const { code } = await opens();
  for (const origin of ['https://bad.example.com', 'http://game.example.com', 'https://game.example.com.example.org', 'null']) {
    for (const [way, how] of [['/open', { body: {} }], ['/list', {}], [`/lets?code=${code}`, { body: {} }], [`/away?code=${code}`, { body: {} }], ['/open', { method: 'OPTIONS' }]]) { const r = await asks(way, { ...how, origin }); assert.equal(r.status, 403, `${origin} ${way}`); assert.equal(r.head.get('access-control-allow-origin'), null); }
    assert.equal(await line(code, { origin }).open, false);
  }
  assert.equal((await asks('/open', { body: {}, origin: null })).status, 403);
  assert.equal(await line(code, { origin: null }).open, false);
  assert.equal((await asks('/list', { origin: null })).status, 200);
  const r = await asks('/open', { method: 'OPTIONS' });
  assert.deepEqual([r.status, r.head.get('access-control-allow-origin'), r.head.get('access-control-allow-headers')], [204, SITE, 'content-type']);
  const none = await runs({});
  try { assert.equal((await fetch(`${none.base}/list`)).status, 503); } finally { none.stop(); }
});
test('what is asked wrongly is refused with a reason', how, async () => {
  for (const body of [{ many: 0 }, { many: 5 }, { many: 1.5 }, { many: '2' }, { build: 7 }, { build: 'x'.repeat(1025) }, { everybody: 1 }, '[]', 'x', 'null', `{"build":"${'x'.repeat(5000)}"}`]) { const r = await asks('/open', { body }); assert.equal(r.status, 400, JSON.stringify(body)); assert.ok(r.says.no.length > 5); }
  assert.equal((await asks('/open')).status, 405);
  assert.equal((await asks('/other')).status, 404);
  assert.equal((await asks('/__proto__')).status, 404);
  assert.equal((await asks('/in?code=00000000')).status, 426);
  for (const key of [undefined, 7]) assert.equal((await asks('/lets?code=00000000', { body: { key } })).status, 400);
  for (const code of ['', '0000000', '000000000', 'iiiiiiii', '../hall00', '%00', '00000000']) assert.equal(await line(code).over, 'there is no such room, or it has ended', code);
});
test('nobody opens rooms without end, and nobody guesses for long', how, async () => {
  await until(async () => (await lists()).length === 0, 'the rooms before are gone'); await wait(3000);
  const one = somebody(), all = await Promise.all(Array.from({ length: 10 }, () => asks('/open', { body: {}, who: one })));
  assert.equal(all.filter((r) => r.status === 200).length, 3);
  assert.equal(all.find((r) => r.status !== 200).says.no, 'you have too many rooms open');
  // all addresses behind one long one are one customer's
  const long = await Promise.all(Array.from({ length: 5 }, (_, k) => asks('/open', { body: {}, who: `2001:db8:7:${k}::${k}` })));
  assert.equal(long.filter((r) => r.status === 200).length, 3);
  const many = await Promise.all(Array.from({ length: 12 }, () => asks('/open', { body: {} })));
  assert.equal(many.filter((r) => r.status === 200).length, 6);
  assert.equal(many.find((r) => r.status !== 200).says.no, 'all rooms are taken');
  const guesser = somebody(), said = [];
  for (let k = 0; k < 32; k++) said.push(await line('00000000', { who: guesser }).over);
  assert.deepEqual(said.slice(29), ['there is no such room, or it has ended', 'too many tries, wait a minute', 'too many tries, wait a minute']);
  await wait(3500);      // nobody came into any of them
  await opens();
});
test('who sends rubbish, too much or nothing at all is sent away, and the others play on', how, async () => {
  const { code } = await opens({ many: 2 }), good = player(code, 'good');
  await until(() => good.said.length, 'in');
  const hello = (who = '') => new Writer(HELLO).u8(VERSION).text('toy').text(who).done();
  const tries = async (work) => { const l = line(code); await l.open; await work(l.ws); return l.over; };
  const unread = 'a message that nobody can read', quiet = 'nothing was heard from you';
  assert.deepEqual(await Promise.all([tries((ws) => ws.send('text')), tries((ws) => ws.send(new Uint8Array(70000))), tries((ws) => ws.send(new Uint8Array([99]))), tries(() => {})]), [unread, unread, unread, quiet]);
  // the count begins anew each second, and one may fall in between: also half of these is too much
  assert.equal(await tries((ws) => { ws.send(hello()); for (let k = 0; k < 600; k++) ws.send(writePress(new Writer(PRESSES).u32(0).u8(1), [0, 0, 0]).done()); }), 'too many messages');
  assert.equal(await tries((ws) => ws.send(hello())), quiet);
  // a hidden page still answers, but nobody plays there
  const hidden = player(code, 'hidden');
  await until(() => hidden.said.length, 'in'); clearInterval(hidden.clock);
  assert.equal(await hidden.l.over, 'you were away for too long');
  // from one address one more may stand at the door than there are seats, and from all eight more
  const one = somebody(), own = Array.from({ length: 5 }, () => line(code, { who: one })), others = Array.from({ length: 9 }, () => line(code)), ends = (l) => Promise.all(l.map((x) => x.over));
  const door = (l) => l.filter((why) => why === 'too many are at the door').length;
  const [mine, theirs] = await Promise.all([ends(own), ends(others)]);
  assert.ok(door(mine) >= 2, `${mine}`); assert.equal(door([...mine, ...theirs]), 4);
  // too much at once may be a network that hung: only the second time keeps somebody out
  const fast = somebody(), fresh = (await opens()).code, bursts = async () => { const l = line(fresh, { who: fast }); await l.open; for (let k = 0; k < 600; k++) if (l.ws.readyState === 1) l.ws.send(k ? new Uint8Array([PRESSES, 0, 0, 0, 0, 0]) : hello()); return l.over; };
  assert.deepEqual([await bursts(), await bursts(), await bursts()], ['too many messages', 'too many messages', TOO_MUCH]);
  assert.deepEqual(good.said, [['ready', good.seat]]);
  assert.ok(good.many.now - good.many.sure < 30);
  good.leaves();
});
/** A line that never closes, whatever it is asked. It says who it is with `who`, or else nonsense, and is sent away for that. */
async function stubborn(code, { to = base, from = somebody(), who } = {}) {
  const s = net.connect(new URL(to).port, '127.0.0.1'), frame = (body) => Buffer.concat([Buffer.from([0x82, 0x80 | body.length, 0, 0, 0, 0]), body]);
  const l = { s, frame, from, heard: '', cut: new Promise((done) => { s.on('close', () => done(true)); }) };
  s.on('error', () => {});
  s.on('data', (d) => { l.heard += d.toString('latin1'); });
  s.write(`GET /in?code=${code} HTTP/1.1\r\nhost: 127.0.0.1\r\norigin: ${SITE}\r\ncf-connecting-ip: ${from}\r\nconnection: Upgrade\r\nupgrade: websocket\r\nsec-websocket-version: 13\r\nsec-websocket-key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`);
  await until(() => l.heard.includes('101'), 'a line');
  s.write(frame(who === undefined ? Buffer.from([99]) : Buffer.from(new Writer(HELLO).u8(VERSION).text('toy').text(who).done())));
  if (who === undefined) await until(() => l.heard.includes('nobody can read'), 'sent away');
  return l;
}
/** Sends as fast as it goes, until the line is cut or so many messages are out. */
async function floods({ s, frame }, most = 400000) {
  const many = Buffer.concat(Array(1000).fill(frame(Buffer.from([99]))));
  let n = 0;
  for (const from = Date.now(); n < most && !s.destroyed && Date.now() - from < 30000; await wait(2)) if (s.writableLength < 1e6) { s.write(many); n += 1000; }
  return n;
}
const soon = (what, seconds = 8) => Promise.race([what, wait(seconds * 1000)]);
const TOO_MUCH = 'too much came from you, try again in a minute', GONE = 'whoever opened this room has sent you away';
test('who doesn\'t close their line can\'t keep a room open, and who floods it is cut off alone', how, async () => {
  const [first, second] = await Promise.all([opens({ many: 3 }), opens({ many: 3 })]), good = player(first.code, 'good'), other = player(second.code, 'other');
  await until(() => good.said.length && other.said.length, 'in');
  const quiet = await stubborn(first.code);
  await wait(500);
  assert.equal(good.said.length, 1);
  good.leaves();
  assert.equal(await soon(quiet.cut), true);
  // from many addresses, more in all than a room bears on lines that can't be cut; and one of them has a seat
  const from = other.many.sure, t = Date.now();
  let behind = 0;
  const looks = setInterval(() => { behind = Math.max(behind, other.many.now - other.many.sure); }, 10).unref();
  for (let k = 0; k < 5; k++) {
    const l = await stubborn(second.code, k ? {} : { who: 'loud' });
    await floods(l);
    assert.equal(await soon(l.cut), true, `line ${k} is cut`);
    // They stay out for a while, by address and by who they are, and nobody else does. Asked at once: on a slow computer the while is over soon.
    // The second time it also shows that a later one doesn't wipe out the first.
    if (k <= 1) assert.equal(await soon(player(second.code, 'loud').l.over), TOO_MUCH);
    if (k === 1) assert.equal(await soon(line(second.code, { who: l.from }).over), TOO_MUCH);
  }
  clearInterval(looks);
  const speed = (other.many.sure - from) / (Date.now() - t) * 1000;
  assert.ok(speed > 50 && speed < 70, `${speed} steps a second`);
  assert.ok(behind < 60, `${behind} steps behind`);
  assert.deepEqual(other.said, [['ready', other.seat]]);
  const friend = player(second.code, 'friend'); await until(() => friend.said.length, 'a friend');
  assert.equal(friend.said[0][0], 'ready');
  await wait(10500);
  const again = player(second.code, 'loud'); await until(() => again.said.length, 'after a while');
  assert.equal(again.said[0][0], 'ready');
  for (const p of [other, friend, again]) p.leaves();
});
test('where a line can\'t be cut alone, a flood ends the room and not the bill', how, async () => {
  // it isn't exported, or it doesn't work where the room runs
  await Promise.all([['export class Line', 'class Line'], ['    return this.env.ROOM.get(this.ctx.id)', '    throw new Error(\'not here\');\n    return this.env.ROOM.get(this.ctx.id)']].map(async (change) => {
    const one = await runs({ SITES: SITE }, [change]);
    try {
      const { code } = await (await fetch(`${one.base}/open`, { method: 'POST', headers: { origin: SITE }, body: '{}' })).json(), good = player(code, 'good', 'toy', one.base);
      await until(() => good.said.length, 'in');
      const loud = await stubborn(code, { to: one.base });
      await floods(loud);
      assert.equal(await soon(good.l.over), 'somebody floods this room, and it is over');
      assert.equal(await soon(loud.cut), true);
    } finally { one.stop(); }
  }));
});
test('where another class lets people in by itself, a room that is over still leaves nothing awake', how, async () => {
  const more = `\nclass Mine extends Room { comes(ws, who) { if (this.n = (this.n ?? 0) + 1, this.n === 1) return super.comes(ws, who); if (this.n === 2) throw new Error('not you'); ws.send('no'); return undefined; } }\nexport { Mine as Room };`;
  const one = await runs({ SITES: SITE }, [['export class Room extends', 'class Room extends'], ['export default {', `${more}\nexport default {`]]);
  try {
    const { code } = await (await fetch(`${one.base}/open`, { method: 'POST', headers: { origin: SITE }, body: '{}' })).json(), good = player(code, 'good', 'toy', one.base);
    await until(() => good.said.length, 'in');
    assert.equal(await line(code, { to: one.base }).open, false);
    const other = await stubborn(code, { to: one.base, who: 'other' });
    good.leaves();
    assert.equal(await soon(other.cut), true);
  } finally { one.stop(); }
});
test('a line can still be cut when it has been open for longer than Cloudflare keeps an idle part', how, async () => {
  await wait(Math.max(0, 15000 - (Date.now() - old.since)));
  clearInterval(old.clock);
  assert.deepEqual([old.s.destroyed, old.heard.includes('nothing was heard')], [false, false]);
  await floods(old);
  assert.equal(await soon(old.cut), true);
  await wait(500);
  assert.deepEqual([old.friend.said, old.friend.l.no, old.friend.l.ws.readyState], [[['ready', old.friend.seat]], null, 1]);      // the room goes on: only that line was cut
  old.friend.leaves();
});
test('whoever opened a room sends somebody away with its key, and they stay out', how, async () => {
  const { code, key } = await opens({ many: 3 }), house = somebody(), a = player(code, 'a', 'toy', base, house), b = player(code, 'b', 'toy', base, house), c = player(code, 'c');
  await until(() => [a, b, c].every((p) => p.said.length), 'in');
  const away = (body) => asks(`/away?code=${code}`, { body });
  assert.equal((await away({ key: '0'.repeat(32), seat: b.seat })).status, 403);
  assert.equal((await away({ seat: b.seat })).status, 400);
  for (const seat of [undefined, -1, 16, 1.5, '1']) assert.equal((await away({ key, seat })).status, 400);
  assert.deepEqual((await away({ key, seat: 9 })).says, { no: 'nobody sits there' });
  assert.equal(b.said.length, 1);
  assert.deepEqual((await away({ key, seat: b.seat })).says, { seat: b.seat });
  assert.equal(await b.l.over, GONE);
  assert.equal((await away({ key, seat: b.seat })).status, 409);
  // not as the same one, not as another from the same address; but whoever sat there before loads the page again as before
  assert.equal(await player(code, 'b').l.over, GONE);
  assert.equal(await player(code, 'new', 'toy', base, house).l.over, GONE);
  a.leaves(); await a.l.over;
  const back = player(code, 'a', 'toy', base, house); await until(() => back.said.length, 'back');
  assert.deepEqual(back.said, [['ready', a.seat]]);
  const d = player(code, 'd'); await until(() => d.said.length, 'the seat is free');
  assert.deepEqual(d.said, [['ready', b.seat]]);
  assert.deepEqual(c.said, [['ready', c.seat]]);
  for (const p of [back, c, d]) p.leaves();
});
test('eight play in one room, and whoever comes later begins with the whole game that the others gave', how, async () => {
  const [a] = long.players;
  await until(() => a.many.sure > 1980, 'half a minute', 40);
  const late = player(long.code, 'late', 'toy', long.server.base);
  await until(() => late.said.length, 'in');
  assert.ok(late.from >= 1800 && late.from % 1800 === 0, `from step ${late.from}`);
  await wait(2500);
  const all = [...long.players, late];
  assert.deepEqual(all.map((p) => p.seat).sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(await player(long.code, 'ninth', 'toy', long.server.base).l.over, 'all seats are taken');
  for (const p of all) { assert.deepEqual(p.said, [['ready', p.seat]]); p.leaves(); }
});
test('a house full of friends comes in at once, an empty room lets others in, and only who plays keeps one open', how, async () => {
  const { code } = await opens({ many: 4 }), house = somebody(), lines = Array.from({ length: 4 }, () => line(code, { who: house }));
  await Promise.all(lines.map((l) => l.open)); await wait(200);
  lines.forEach((l, k) => l.ws.send(new Writer(HELLO).u8(VERSION).text('toy').text(`friend ${k}`).done()));
  await wait(1500);
  assert.deepEqual(lines.map((l) => [l.no, l.got.length > 0]), Array(4).fill([null, true]));
  for (const l of lines) l.ws.close();
  await Promise.all(lines.map((l) => l.over));
  const other = player(code, 'somebody else'); await until(() => other.said.length, 'in');
  assert.equal(other.said[0][0], 'ready');
  other.leaves(); await other.l.over;
  let why = null;
  for (const from = Date.now(); !why && Date.now() - from < 6000; await wait(200)) { const l = line(code); await l.open; await wait(50); l.ws.close(); why = await l.over; }
  assert.equal(why, 'there is no such room, or it has ended');
});
