// Friends in real browser windows with real lines between them (friends.js, lines.js): copied texts, a slow and leaky network, routers that let nobody in
// who wasn't asked, a line that breaks and a host that goes. The game is a small one without a picture, so that eight windows fit on one computer.
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { launch } from '../lib/browser.mjs';
import { joined } from '../lib/onefile.mjs';

const WEB = path.join(import.meta.dirname, '../web'), HERE = Object.values(os.networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal)?.address ?? '127.0.0.1';

/** Every way that was opened, and every helper: a test that fails closes nothing, and an open one would keep this program from ending. */
const sockets = new Set();
const socket = () => { const s = dgram.createSocket('udp4'); sockets.add(s); s.on('close', () => sockets.delete(s)); return s; };
const shuts = (s) => { if (sockets.delete(s)) s.close(); };
/** What every packet goes through: each window is told another port for each of the others, and this is behind it. */
class Net {
  constructor({ lag = 0, varies = 0, loses = 0, routers = false } = {}) { Object.assign(this, { lag, varies, loses, routers, ways: new Map(), owner: new Map(), all: [], asked: new Map() }); }
  /** The port that `from` has to use for whoever sits behind `port` really. */
  async way(from, port) {
    const key = `${from} ${port}`;
    if (this.ways.has(key)) return this.ways.get(key);
    const front = socket(), way = { from, port, front, backs: new Map(), dead: false };
    front.on('message', (b, a) => {
      let back = way.backs.get(a.port);
      if (!back) { back = socket(); way.backs.set(a.port, back); back.on('message', (m) => this.passes(way, this.owner.get(port), from, m, () => front.send(m, a.port, a.address))); back.bind(0); }
      this.passes(way, from, this.owner.get(port), b, () => back.send(b, port, HERE));
    });
    await new Promise((done) => { front.bind(0, done); });
    this.all.push(way);
    this.ways.set(key, front.address().port);
    return front.address().port;
  }
  passes(way, from, to, bytes, goes) {
    this.asked.set(`${from} ${to}`, Date.now());
    // a router lets in only who was asked from inside in the last seconds
    if (way.dead || this.off?.(from, to) || Math.random() < this.loses || (this.routers && !(Date.now() - this.asked.get(`${to} ${from}`) < 8000))) return;
    const { lag } = this, late = lag + Math.random() * this.varies;
    if (late) setTimeout(() => { try { goes(); } catch { /* closed */ } }, late); else goes();
  }
  /** The lines that two have now are dead for good. New ones work. */
  breaks(a, b) { for (const w of this.all) if ([w.from, this.owner.get(w.port)].sort().join() === [a, b].sort().join()) w.dead = true; }
  close() { for (const w of this.all) { shuts(w.front); for (const b of w.backs.values()) shuts(b); } }
}
/** What runs in the window. */
async function page({ seats }) {
  const { Friends } = await import('/friends.js'), { Many } = await import('/many.js');
  const kept = new Map(), all = new Map(), mix = (h, x) => Math.imul(h ^ (x | 0), 0x01000193) >>> 0, said = [];
  let state = 1, next = 1, steps = 0, it = null, was = performance.now();
  const game = { begin({ seed, many }) { state = Number(seed & 0xffffn) + many; steps = 0; }, keep: () => { kept.set(next, [state, steps]); return next++; }, back: (n) => { [state, steps] = kept.get(n); }, drop: (n) => kept.delete(n), mark: (n) => kept.get(n)[0],
    whole: () => { const b = new Uint8Array(200000), v = new DataView(b.buffer); v.setUint32(0, steps); v.setUint32(4, state); return b; }, from(b, k) { const v = new DataView(b.buffer, b.byteOffset); steps = v.getUint32(0); state = v.getUint32(4); return steps === k; },
    step({ seats: s }) { steps++; for (const p of s) state = p ? mix(mix(state, p[0] + 1), p[1] * 1e6) : mix(state, 7); all.set(steps, state); } };
  const many = { can: seats, build: 'toy', left() { it?.close(); it = null; }, end() {}, begin: ({ send, say }) => { it = new Many({ send, say, build: 'toy', game, read: () => [Math.random() < 0.1 ? 1 << (Math.random() * 8) : 0, Math.random() * 0.01, 0] }); return { receive: (b) => it.receive(b), many: it }; } };
  const beats = (does) => { const w = new Worker('/clock.js', { type: 'module' }); w.onmessage = does; return () => w.terminate(); };
  setInterval(() => { const now = performance.now(); it?.advance((now - was) / 1000); was = now; }, 16);
  window.f = new Friends({ many, beats, stun: null, say: (what, more) => { said.push([what, ...(what === 'here' ? [more.length] : more === undefined ? [] : [more]), performance.now() | 0]); } });
  window.now = () => ({ said, base: it?.base ?? 0, seat: it?.seat, hosting: f.hosting, here: f.here?.length, late: f.direct?.keeper?.stats.late, bad: f.direct?.keeper?.stats.bad, wholes: f.direct?.keeper?.stats.wholes, waits: it?.stats.waits });
  window.at = (k) => all.get(k);
}
/** Its own ports, and other ones for those of the others. */
function ports(address) {
  const P = RTCPeerConnection.prototype, set = P.setRemoteDescription, add = P.addIceCandidate, own = P.setLocalDescription;
  const other = async (c) => { const p = c.split(' '); p[5] = await window.way(Number(p[5])); if (address) p[4] = address; return p.join(' '); };
  P.setLocalDescription = async function (d) { this.addEventListener('icecandidate', ({ candidate: c }) => { if (c?.port) window.mine(c.port); }); return own.call(this, d); };
  P.setRemoteDescription = async function ({ type, sdp }) { const lines = []; for (const l of sdp.split('\r\n')) lines.push(l.startsWith('a=candidate') ? await other(l) : l); return set.call(this, { type, sdp: lines.join('\r\n') }); };
  P.addIceCandidate = async function (c) { return add.call(this, { ...c, candidate: await other(c.candidate) }); };
}
/** Every test has an end, which names it: a page that stands still answers nothing, and whoever asks it waits. */
const how = { timeout: 180000 };
let browser, server, url;
before(async () => {
  server = http.createServer((ask, answer) => { const f = path.join(WEB, path.basename(ask.url)), there = /\.js$/.test(ask.url) && fs.existsSync(f); answer.writeHead(200, { 'content-type': there ? 'text/javascript' : 'text/html' }); answer.end(there ? fs.readFileSync(f) : '<!doctype html><title>friends</title>'); });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  url = `http://127.0.0.1:${server.address().port}/`;
  browser = await launch();
});
after(async () => { await browser?.close(); server?.close(); server?.closeAllConnections(); for (const s of [...sockets]) shuts(s); });

async function world(how, seats = 4) {
  const net = new Net(how), wrong = [], w = { net, wrong,
    async window(name) {
      const p = await (await browser.newContext()).newPage();
      p.on('pageerror', (e) => wrong.push(`${name}: ${e.stack}`));
      await p.exposeFunction('way', (port) => net.way(name, port));
      await p.exposeFunction('mine', (port) => { net.owner.set(port, name); });
      await p.addInitScript(ports, net.routers ? HERE : null);      // through routers one sees a number, and at home a name
      await p.goto(url);
      await p.evaluate(page, { seats });
      return p;
    },
    async hosts() { const p = await w.window('host'); await p.evaluate(() => f.hosts()); return p; },
    /** All who are named, with one text to all of them, whose answers come after `late` thousandths of a second. */
    async invites(host, names, late = 0) {
      const text = await host.evaluate((n) => f.invites(n), names), pages = await Promise.all(names.map((n) => w.window(n)));
      const answers = await Promise.all(pages.map((p, k) => p.evaluate(([t, i]) => f.joins(t, i), [text, k])));
      await wait(late);
      assert.deepEqual(await host.evaluate((t) => f.takes(t), `here: ${answers.join('\nand ')}`), { came: names, wrong: [] });
      return pages;
    },
    async close(...pages) { net.close(); for (const p of pages) if (!p.isClosed()) await p.context().close(); assert.deepEqual(wrong, []); } };
  return w;
}
const until = async (what, ms, why) => { for (const from = Date.now(); ; await wait(100)) { if (await what()) return Date.now() - from; if (Date.now() - from > ms) assert.fail(typeof why === 'function' ? await why() : why); } };
const said = async (pages) => JSON.stringify(await Promise.all(pages.map((p) => p.evaluate(() => now()))), null, 1);
/** All sit in one game that goes on, and it is the same one. Gives how long that took. */
async function together(pages, ms = 15000) {
  const took = await until(async () => { const all = await Promise.all(pages.map((p) => p.evaluate(() => now()))); return all.every((n) => n.base > 0 && n.here === pages.length); }, ms, () => said(pages));
  const from = Math.max(...await Promise.all(pages.map((p) => p.evaluate(() => now().base))));
  await until(async () => (await Promise.all(pages.map((p) => p.evaluate(() => now().base)))).every((b) => b > from + 60), ms, () => said(pages));
  const at = Math.min(...await Promise.all(pages.map((p) => p.evaluate(() => now().base)))), states = await Promise.all(pages.map((p) => p.evaluate((k) => at(k), at)));
  assert.equal(new Set(states).size, 1, `at step ${at}: ${states}`);
  assert.ok(states[0]);
  return took;
}

test('four windows play one game after one copied text, over a slow line that loses packets; the host goes, and the others play on and invite somebody new', how, async (t) => {
  const w = await world({ lag: 30, varies: 20, loses: 0.02 }), host = await w.hosts(), [ann, ben, cem] = await w.invites(host, ['Ann', 'Ben', 'Cem']);
  t.diagnostic(`all are in after ${await together([host, ann, ben, cem])} ms`);
  await wait(4000);
  await together([host, ann, ben, cem]);
  const { late, bad } = await host.evaluate(() => now()), seats = await Promise.all([ann, ben, cem].map((p) => p.evaluate(() => now().seat)));
  assert.equal(bad, 0);
  t.diagnostic(`presses that came late: ${late}`);
  // As when its window is closed. A busy computer may end a page before its goodbye is out: then the others wait some seconds, and keep the seat for a minute.
  const from = Date.now();
  await host.evaluate(() => { dispatchEvent(new Event('pagehide')); });
  await until(async () => (await Promise.all([ann, ben, cem].map((p) => p.evaluate(() => now().hosting)))).filter(Boolean).length === 1, 10000, () => said([ann, ben, cem]));
  t.diagnostic(`somebody else hosts after ${Date.now() - from} ms`);
  await host.close();
  await together([ann, ben, cem]);
  assert.deepEqual(await Promise.all([ann, ben, cem].map((p) => p.evaluate(() => now().seat))), seats);
  const all = [ann, ben, cem], next = all[(await Promise.all(all.map((p) => p.evaluate(() => now().hosting)))).indexOf(true)], [dee] = await w.invites(next, ['Dee']);
  await together([...all, dee]);
  await w.close(host, ...all, dee);
});
for (const routers of [true, false]) test(`${routers ? 'behind routers that let nobody in' : 'in one home'}, an answer is still good when it is put in after a good while`, how, async (t) => {
  const w = await world({ lag: 20, routers }, 2), host = await w.hosts(), [ann] = await w.invites(host, ['Ann'], Number(process.env.ORC_LATE ?? 28) * 1000);
  t.diagnostic(`in after ${await together([host, ann])} ms`);
  await w.close(host, ann);
});
test('a helper from outside is asked how the address looks there, and that is in the text', how, async () => {
  const helper = socket();
  helper.on('message', (m, a) => {
    if (m.readUInt16BE(0) !== 1) return;                // asks for its address, gets 203.0.113.7:4711 (RFC 5389)
    const b = Buffer.concat([Buffer.from([1, 1, 0, 12]), m.subarray(4, 20), Buffer.from([0, 32, 0, 8, 0, 1]), Buffer.alloc(6)]), magic = 0x2112a442;
    b.writeUInt16BE(4711 ^ magic >>> 16, 26); b.writeUInt32BE((0xcb007107 ^ magic) >>> 0, 28);
    helper.send(b, a.port, a.address);
  });
  await new Promise((done) => { helper.bind(0, done); });
  const p = await (await browser.newContext()).newPage();
  try {
    await p.goto(url);
    const [places, took] = await p.evaluate(async (stun) => { const { Lines } = await import('/lines.js'), l = await Lines.make({ stun }), was = performance.now(), one = await l.calls(); one.drop(); return [one.known.places, performance.now() - was]; }, `stun:${HERE}:${helper.address().port}`);
    assert.deepEqual(places[0], ['203.0.113.7', 4711, true]);
    assert.ok(places.length > 1 && took < 3500, `${took} ms`);
  } finally { shuts(helper); await p.context().close(); }
});
test('a line that breaks is made anew through the others, and nobody has to copy anything', how, async (t) => {
  const w = await world({ lag: 20 }), host = await w.hosts(), [ann, ben] = await w.invites(host, ['Ann', 'Ben']);
  await together([host, ann, ben]);
  await wait(1500);
  w.net.breaks('host', 'Ben');
  await until(() => ben.evaluate(() => now().said.some(([s]) => s === 'lost')), 8000, () => said([ben]));
  t.diagnostic(`back after ${await until(() => ben.evaluate(() => now().said.some(([s]) => s === 'back')), 12000, () => said([host, ann, ben]))} ms`);
  await together([host, ann, ben]);
  assert.equal(await host.evaluate(() => f.hosting), true);
  await w.close(host, ann, ben);
});
test('a host without a network for a while finds the others where they play on', how, async () => {
  const w = await world({ lag: 20 }), host = await w.hosts(), [ann, ben] = await w.invites(host, ['Ann', 'Ben']);
  await together([host, ann, ben]);
  await wait(1500);
  w.net.off = (a, b) => a === 'host' || b === 'host';
  await until(async () => (await ann.evaluate(() => f.hosting)) || ben.evaluate(() => f.hosting), 12000, () => said([ann, ben]));
  await wait(1500);
  w.net.off = null;
  await until(() => host.evaluate(() => !f.hosting), 15000, () => said([host, ann, ben]));
  await together([host, ann, ben]);
  await w.close(host, ann, ben);
});
test('a helper that never answers holds up nobody who looks for a new line in the middle of a game', how, async () => {
  const helper = socket(), p = await (await browser.newContext()).newPage();
  await new Promise((done) => { helper.bind(0, done); });
  await p.goto(url);
  const took = await p.evaluate(async (stun) => {
    const { Lines } = await import('/lines.js'), [a, b] = await Promise.all([0, 1].map(() => Lines.make({ stun }))), first = await a.calls(), from = performance.now();
    await b.answers(first.known);
    const slow = performance.now() - from, then = performance.now(), one = await a.calls(b.me), two = await b.answers(one.known, true);
    await one.answered(two.known); await one.open;
    return [slow, performance.now() - then];
  }, `stun:${HERE}:${helper.address().port}`).finally(() => { shuts(helper); return p.context().close(); });
  assert.ok(took[0] > 3000 && took[1] < 2500, `${took}`);
});
test('the host hears of somebody whose answer came and whose line didn\'t', how, async () => {
  const w = await world(), host = await w.hosts(), text = await host.evaluate(() => { f.reaches = 1000; return f.invites(['Ann', 'Ben']); }), ann = await w.window('Ann'), answer = await ann.evaluate((t) => f.joins(t, 0), text);
  await ann.context().close();
  await host.evaluate((a) => f.takes(a), answer);
  await until(() => host.evaluate(() => now().said.some((s) => s[0] === 'unreached' && s[1] === 'Ann')), 8000, () => said([host]));
  await w.close(host);
});
test('put together for a page in one file it hosts and is joined all the same', how, async () => {
  const code = `const files = {};\n${joined('friends.js', (f) => fs.readFileSync(path.join(WEB, f), 'utf8'))}`, w = await world();
  const all = await Promise.all(['host', 'Ann'].map(async (n) => { const p = await w.window(n); await p.evaluate((c) => { const { Friends } = new Function(`${c}; return files['friends.js'];`)(); const { many, beats, say } = f; f = new Friends({ many, beats, say, stun: null }); }, code); return p; }));
  await all[0].evaluate(() => f.hosts());
  const answer = await all[1].evaluate((t) => f.joins(t, 0), await all[0].evaluate(() => f.invites(['Ann'])));
  await all[0].evaluate((a) => f.takes(a), answer);
  await together(all);
  await w.close(...all);
});
test('eight windows play one game', how, async (t) => {
  const w = await world({}, 8), host = await w.hosts(), all = [host, ...await w.invites(host, ['A', 'B', 'C', 'D', 'E', 'F', 'G'])];
  t.diagnostic(`all are in after ${await together(all, 30000)} ms`);
  await wait(3000);
  await together(all);
  assert.equal(await host.evaluate(() => now().bad), 0);
  // a window that is really closed, not only told so
  const from = Date.now(), rest = all.slice(1);
  await all[0].close({ runBeforeUnload: true });
  await until(async () => (await Promise.all(rest.map((p) => p.evaluate(() => now().hosting)))).filter(Boolean).length === 1, 15000, () => said(rest));
  t.diagnostic(`somebody else hosts after ${Date.now() - from} ms`);
  await together(rest);
  await w.close(...all);
});
