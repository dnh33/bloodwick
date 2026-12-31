// Rooms in the internet: whoever has a room's code plays there with the others. A Cloudflare Worker with one Durable Object for each room, which runs
// timekeeper.mjs, and one, the hall, that knows which rooms there are. Nothing in here knows a game, so it serves any. How to use it and what it costs
// stands in docs/many-players.md, "Rooms in the internet"; its settings are in wrangler.json.
//   POST /open {many, build, everybody}     makes a room: {code, key}. All three may be left out
//   POST /lets?code= {key, everybody}       whoever opened it says whether strangers see it: {everybody}
//   POST /away?code= {key, seat}            whoever opened it sends away who sits there: {seat}
//   GET /list                               the rooms that everybody may see: [{code, here, many}]
//   WebSocket /in?code=                     the timekeeper of that room
// What is refused answers {no: why}, and on a WebSocket with the timekeeper's own NO, so that the page can show it.
import { DurableObject } from 'cloudflare:workers';
import { MOST_MESSAGES, Timekeeper } from '../lib/timekeeper.mjs';
import { MOST_SEATS, MOST_TEXT, MOST_WHOLE, NO, WELCOME, Writer } from '../web/turns.js';

const SECOND = 1000, MINUTE = 60 * SECOND;
/** A room that nobody is in ends after so long: time to load the page again. */
const EMPTY = MINUTE;
/** So long somebody may be there without a seat, without sending anything at all, and without playing: a hidden page sends, but presses nothing. */
const HELLO_IN = 10 * SECOND, DEAD = 30 * SECOND, AWAY = 5 * MINUTE;
/** Whoever has just come may be silent for longer: a page answers nothing until it has fetched the game and caught up. */
const LOADS = 2 * MINUTE;
/** The longest message in, as on one computer (lib/room.mjs). */
const LONGEST = 1 << 16;
/** What one room takes, from all and from one address: more lines without a seat than it has seats, and comings in a minute. Friends in one house have one
 *  address, and may all come at once. Who was sent away stands at the door for as long as a line takes to close. */
const DOOR = 8, OWN_DOOR = 1, COME = 60, OWN_COME = 20, CLOSES = 10 * SECOND;
/** So many bytes may be on their way to those who come in: they wait in memory for whoever doesn't read. And so long may the list be that they get. */
const WELCOMES = 60e6, LIST = 8e6;
/** A line can only be asked to close. Who sends more than `ONE` on it after that is cut off: a whole game that was on its way when they were sent away is
 *  less. When so much still comes on lines that were cut, or so many stay open, the room ends: nothing less would stop it, and each message costs. */
const ONE = MOST_WHOLE + 1e5, DEAF = 4e6, EACH = 100, HELD = 100;
/** So long whoever floods a room stays out of it, and whoever was sent away by the one who opened it. */
const FLOODED = MINUTE, SENT = 10 * MINUTE;
/** So often a machine that reckons another game gets the right one again, once a minute at most. */
const MENDS = 20;
/** A seat that was left is kept for so many steps for whoever sat there. */
const KEEPS = 3600;
/** A Durable Object has 128 MB. A turn takes some 230 bytes more there than its own, measured in Node. */
const HEAVY = 90e6, TURN = 230;
/** Each room tells the hall that it is there, and the hall forgets one that it hasn't heard of for so long. */
const TELLS = MINUTE, FORGETS = 3 * MINUTE;
/** Letters and digits that nobody takes for another. Eight of them are a million million codes. */
const SIGNS = '0123456789abcdefghjkmnpqrstvwxyz', CODE = /^[0-9a-hjkmnp-tv-z]{8}$/;

const number = (env, name, from, to) => {
  const n = Number(env[name]);
  if (!Number.isInteger(n) || n < from || n > to) throw new Error(`${name} in wrangler.json has to be a whole number from ${from} to ${to}, and is ${JSON.stringify(env[name])}`);
  return n;
};
const random = (n) => crypto.getRandomValues(new Uint8Array(n));

/** The rooms there are. One for all, so that the limits hold for all. */
export class Hall extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, key TEXT, who TEXT, many INTEGER, here INTEGER, everybody INTEGER, heard INTEGER)');
  }
  async opens({ who, many, build, everybody }) {
    this.sweeps();
    const { every, own } = this.sql.exec('SELECT count(*) AS every, count(CASE WHEN who = ? THEN 1 END) AS own FROM rooms', who).one();
    if (own >= number(this.env, 'ROOMS_EACH', 1, 1000)) return { no: 'you have too many rooms open' };
    if (every >= number(this.env, 'MOST_ROOMS', 1, 10000)) return { no: 'all rooms are taken' };
    const code = [...random(8)].map((b) => SIGNS[b & 31]).join(''), key = [...random(16)].map((b) => b.toString(16).padStart(2, '0')).join('');
    // It is written down before anything is waited for, so that many who ask at once can't get past the limits.
    this.sql.exec('INSERT INTO rooms VALUES (?, ?, ?, ?, 0, ?, ?)', code, key, who, many, everybody ? 1 : 0, Date.now());
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + FORGETS);
    try { await this.env.ROOM.getByName(code).begins({ code, many, build }); } catch (e) { this.ends(code); throw e; }
    return { code, key };
  }
  sweeps() { this.sql.exec('DELETE FROM rooms WHERE heard < ?', Date.now() - FORGETS); }
  /** While there are rooms: one that broke off can't say that it is over, and nobody's address stays here for that. */
  async alarm() {
    this.sweeps();
    if (this.sql.exec('SELECT count(*) AS n FROM rooms').one().n) await this.ctx.storage.setAlarm(Date.now() + FORGETS);
  }
  /** Why this key doesn't open this room, or null. */
  bars({ code, key }) {
    const [room] = this.sql.exec('SELECT key FROM rooms WHERE code = ?', code), bytes = (t) => new TextEncoder().encode(t);
    if (!room || room.key.length !== key.length || bytes(key).length !== key.length || !crypto.subtle.timingSafeEqual(bytes(room.key), bytes(key))) return { no: 'that key belongs to no such room' };
    return null;
  }
  lets({ code, key, everybody }) {
    const no = this.bars({ code, key });
    if (no) return no;
    this.sql.exec('UPDATE rooms SET everybody = ? WHERE code = ?', everybody ? 1 : 0, code);
    return { everybody };
  }
  lists() { return this.sql.exec('SELECT code, here, many FROM rooms WHERE everybody = 1 AND heard >= ? ORDER BY here = many, here DESC, code LIMIT 100', Date.now() - FORGETS).toArray(); }
  hears(code, here) { this.sql.exec('UPDATE rooms SET here = ?, heard = ? WHERE code = ?', here, Date.now(), code); }
  ends(code) { this.sql.exec('DELETE FROM rooms WHERE code = ?', code); }
}

/** One room. All of it is in memory: when nobody is there any more it ends, and then it costs nothing and its code leads nowhere. The same happens when
 *  Cloudflare restarts it, for instance after a new version of this file. */
export class Room extends DurableObject {
  begins({ code, many, build }) {
    if (this.keeper) throw new Error(`the room ${code} is there already`);
    Object.assign(this, { code, hours: number(this.env, 'HOURS', 1, 24), born: Date.now(), lines: new Map(), open: new Set(), waits: new Map(), parts: new Map(), out: [], fast: [], came: [], told: 0, tells: Date.now(), empty: Date.now(), after: 0 });
    this.keeper = new Timekeeper({ seed: crypto.getRandomValues(new BigUint64Array(1))[0], many, build, most: LIST, keeps: KEEPS, bars: (guest, who) => this.bars(guest, who) });
    this.watch = setInterval(() => this.looks(), SECOND);      // from the first moment to the last, whoever comes and goes
  }
  wakes() {
    // Time stands still in a Worker while it works, and goes on with the next event. What goes by between two of them is right all the same.
    let was = Date.now();
    this.clock = setInterval(() => { const now = Date.now(); this.keeper.advance((now - was) / SECOND); was = now; }, 10);
  }
  ends(why) {
    clearInterval(this.clock); clearInterval(this.watch);
    const { keeper } = this;
    this.keeper = null;
    if (why) for (const guest of [...keeper.guests]) keeper.refuses(guest, why);
    this.hall((h) => h.ends(this.code));
    // Whoever doesn't close their line would keep the room in memory, and so on the bill. They are cut off once the hall knows and the others have read why.
    setTimeout(() => { for (const part of [...this.parts.keys()]) this.drops(part); }, 2 * SECOND);
    setTimeout(() => { if (this.open.size) this.ctx.abort('the room is over'); }, 3 * SECOND);
  }
  says(here) { this.told = here; this.tells = Date.now(); this.hall((h) => h.hears(this.code, here)); }
  /** The hall may be away for a moment, and a game goes on without it. */
  hall(says) { this.ctx.waitUntil(says(hall(this.env)).catch((e) => console.error(`the hall can't be told of a room: ${e}`))); }

  /** A page comes in, or hears in plain words why not: whoever is refused before gets no line to this object, for it couldn't sleep then. */
  async fetch(request) {
    const back = this.waits?.get(request.headers.get(BACK));
    if (back) return back.takes();
    const who = request.headers.get(WHO), why = this.keeper ? this.full(who) : NONE_SUCH;
    if (why) return Response.json({ no: why }, { status: 409 });
    const takes = (part) => {
      if (!this.keeper) return Response.json({ no: NONE_SUCH }, { status: 409 });
      const { 0: page, 1: ws } = new WebSocketPair();
      ws.binaryType = 'arraybuffer';
      ws.accept();
      if (part) {
        this.parts.set(part, ws);
        // here and not in `comes`, so that it also happens when a class that extends this one lets somebody in by itself, or not
        for (const e of ['close', 'error']) ws.addEventListener(e, () => setTimeout(() => { if (this.parts.get(part) === ws) this.drops(part); }, SECOND));
      }
      try { this.comes(ws, who); } catch (e) { if (part) this.parts.set(part, null); throw e; }
      return new Response(null, { status: 101, webSocket: page });
    };
    // The line goes through a part of this room that can be ended alone: see Line. Its names are used again, for each leaves something on the disk.
    const Line = this.ctx.exports?.Line, secret = crypto.randomUUID();
    if (!Line || !this.ctx.facets) { console.error('Line isn\'t exported beside Room, so who floods a room ends it for all'); return takes(); }
    let k = 0;
    while (this.parts.has(`line ${k}`)) k++;
    const part = `line ${k}`, asks = new Request(request);
    asks.headers.set(BACK, secret);
    this.parts.set(part, null);
    this.waits.set(secret, { who, takes: () => { this.waits.delete(secret); return takes(part); } });
    try { return await this.ctx.facets.get(part, () => ({ class: Line })).fetch(asks); } catch (e) {
      if (!this.waits.has(secret)) throw e;
      console.error(`${part} doesn't work, so who floods a room ends it for all: ${e}`);
      return takes();
    } finally {
      this.waits.delete(secret);
      if (!this.parts.get(part)) this.drops(part);      // it got no line
    }
  }
  drops(part) {
    try { this.ctx.facets.delete(part); this.parts.delete(part); } catch (e) { console.error(`${part} can't be ended: ${e}`); }
  }
  /** Ends one line whatever the one at its end does. The others notice nothing. */
  cuts(line) {
    if (line.cut) return;
    line.cut = true;
    for (const [part, ws] of this.parts) if (ws === line.ws) this.drops(part);
  }
  /** Too many messages at once also come from a player whose network hung for a while. So only the second time keeps them out. */
  tooFast(line) {
    const now = Date.now();
    this.fast = this.fast.filter((b) => now - b.at < SENT);
    if (this.fast.some((b) => b.from === line.who)) this.keepsOut(line, FLOODS, FLOODED);
    this.fast.push({ from: line.who, at: now });
  }
  /** They stay out for so long, by their secret and by their address. */
  keepsOut(line, why, long) {
    const now = Date.now(), seat = this.keeper.seats[line.guest.seat];
    this.out = this.out.filter((o) => now < o.until);
    this.out.push({ from: line.who, secret: line.secret, why, until: now + long });
    if (seat && !seat.guest && seat.who === line.secret) seat.who = null;      // and the seat isn't kept for them
  }
  /** Why somebody who says who they are gets no seat. Friends in one house have one address, so whoever sat here before comes back all the same. */
  bars(guest, secret) {
    const line = this.lines.get(guest), now = Date.now(), known = secret && this.keeper.seats.some((s) => s.who === secret);
    line.secret = secret || null;
    return this.out.find((o) => now < o.until && ((secret && o.secret === secret) || (o.from === line.who && !known)))?.why ?? null;
  }
  /** Whoever opened the room sends away who sits there. */
  away(seat) {
    const guest = this.keeper?.seats[seat]?.guest, line = this.lines?.get(guest);
    if (!line) return { no: this.keeper ? 'nobody sits there' : NONE_SUCH };
    this.keeper.refuses(guest, GONE);
    this.keepsOut(line, GONE, SENT);
    return { seat };
  }
  get here() { return this.keeper.seats.filter((s) => s.guest).length; }
  /** Why nobody can come in just now. */
  full(who) {
    const now = Date.now(), open = [...this.open], own = (l) => l.who === who, waits = [...this.waits.values()];
    if (this.out.some((o) => o.why === FLOODS && o.from === who && now < o.until)) return FLOODS;
    // without a seat, or sent away and still not closed
    const door = [...waits, ...open.filter((l) => (l.guest.over ? now - l.over < CLOSES : l.guest.seat === null))], { many } = this.keeper;
    if (door.length >= many + DOOR || door.filter(own).length >= many + OWN_DOOR) return 'too many are at the door';
    this.came = this.came.filter((c) => now - c.at < MINUTE);
    const coming = open.filter((l) => l.guest.over || now - l.came < MINUTE).reduce((n, l) => n + l.bytes, this.welcome() * (1 + waits.length));
    if (this.came.length >= COME || this.came.filter(own).length >= OWN_COME || coming > WELCOMES) return 'too many came at once, try again in a minute';
    this.came.push({ at: now, who });
    return null;
  }
  /** So many bytes whoever comes in now gets. */
  welcome() { return this.keeper.long + (this.keeper.whole?.length ?? 0); }
  comes(ws, who) {
    const line = { ws, who, secret: null, after: 0, cut: false, came: Date.now(), heard: Date.now(), bytes: this.welcome(), welcomes: 0, says: 0, over: 0 };
    if (!this.lines.size) this.wakes();
    const guest = this.keeper.comes({
      send(bytes) {
        if (bytes[0] === WELCOME) { line.welcomes++; if (line.welcomes > 1) line.bytes += bytes.length; }
        try { ws.send(bytes); } catch { leaves(); }
      },
      close() { leaves(); shuts(ws, 1000); },
    });
    line.guest = guest;
    this.lines.set(guest, line); this.open.add(line);
    const leaves = () => {
      guest.leaves();
      line.over ||= Date.now();
      if (!this.keeper || !this.lines.delete(guest)) return;
      if (guest.seat !== null && !this.here) this.empty = Date.now();
      if (!this.lines.size) clearInterval(this.clock);
    };
    ws.addEventListener('message', ({ data }) => {
      if (guest.over) {
        const n = EACH + (data.length ?? data.byteLength);
        if (!this.keeper) return;
        if (line.cut) { this.after += n; if (this.after > DEAF) this.ends(FLOOD); return; }
        line.after += n;
        if (line.after > ONE) { this.keepsOut(line, FLOODS, FLOODED); this.cuts(line); }
        return;
      }
      if (typeof data === 'string' || data.byteLength > LONGEST) { this.keeper.refuses(guest, 'a message that nobody can read'); return; }
      line.heard = Date.now(); line.says++;
      guest.receive(new Uint8Array(data));
      if (guest.messages > MOST_MESSAGES) this.tooFast(line);
    });
    for (const e of ['close', 'error']) ws.addEventListener(e, () => { this.open.delete(line); leaves(); shuts(ws, 1000); });
  }
  /** Once a second: who only stands there has to go, for the room costs as long as somebody is in it. */
  looks() {
    const { keeper } = this, now = Date.now();
    if (now - this.born > this.hours * 60 * MINUTE || keeper.list.length * TURN + keeper.long > HEAVY) { this.ends('the room has been open for too long and is over'); return; }
    if (!this.here && now - this.empty > EMPTY) { this.ends(NONE_SUCH); return; }
    const shut = (long) => [...this.open].filter((l) => l.guest.over && now - l.over > long);
    for (const line of shut(CLOSES)) this.cuts(line);
    if (shut(2 * CLOSES).length > HELD) { this.ends(FLOOD); return; }
    for (const [guest, line] of [...this.lines]) {
      if (guest.seat === null ? now - line.came > HELLO_IN : now - line.heard > (line.says > 1 ? DEAD : LOADS)) keeper.refuses(guest, 'nothing was heard from you');
      else if (guest.seat !== null && (keeper.now - guest.heard) / 60 * SECOND > AWAY) keeper.refuses(guest, 'you were away for too long');
      else if (line.welcomes > MENDS) keeper.refuses(guest, 'this machine reckons another game than the others');
    }
    const { here } = this;
    if (here !== this.told || now - this.tells >= TELLS) this.says(here);
  }
}
/** A part of a room (a facet, as Cloudflare calls it) through which one line goes. A line can only be asked to close, and whoever doesn't answer could go on
 *  sending. Ending this part cuts that one line, and the room goes on. The messages themselves go by without waking it. */
export class Line extends DurableObject {
  fetch(request) {
    this.awake ??= setInterval(() => {}, 5 * SECOND);      // without it this part is let go after ten seconds, and then nothing cuts the line
    return this.env.ROOM.get(this.ctx.id).fetch(request);
  }
}
/** Where the Worker tells a room who asks. Whatever a page writes there is written over. And where a Line says which one it is: a secret of that moment. */
const WHO = 'orc-who', BACK = 'orc-back', NONE_SUCH = 'there is no such room, or it has ended', FLOOD = 'somebody floods this room, and it is over';
const FLOODS = 'too much came from you, try again in a minute', GONE = 'whoever opened this room has sent you away';
const hall = (env) => env.HALL.getByName('hall');
const shuts = (ws, code) => { try { ws.close(code); } catch { /* it is shut already */ } };
const refuses = (ws, why) => { ws.send(new Writer(NO).text(why).done()); shuts(ws, 1000); };

/** Who asks: an address, and of a long one only the part that a provider gives to a customer, for whoever has one has all behind it. */
export function whoAsks(address) {
  if (!address?.includes(':')) return address || 'nobody';
  if (address.includes('.')) return address.slice(address.lastIndexOf(':') + 1);      // an old, short one in the form of a long one
  const [front, back] = address.toLowerCase().split('::').map((p) => (p ? p.split(':') : [])), all = back ? [...front, ...Array(Math.max(0, 8 - front.length - back.length)).fill('0'), ...back] : front;
  return all.slice(0, 3).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}
/** A small JSON object, or null. Whoever sends more is cut off, whatever length they say. */
async function reads(request) {
  const parts = [];
  let n = 0;
  if (request.body) for await (const part of request.body) { n += part.length; if (n > 4096) return null; parts.push(part); }
  if (!n) return {};
  try { const it = JSON.parse(await new Blob(parts).text()); return it && typeof it === 'object' && !Array.isArray(it) ? it : null; } catch { return null; }
}

export default {
  async fetch(request, env) {
    const from = request.headers.get('origin'), sites = (env.SITES ?? '').split(/[\s,]+/).filter(Boolean);
    const head = { 'cache-control': 'no-store', vary: 'origin', ...(sites.includes(from) && { 'access-control-allow-origin': from }) };
    // Also when something is broken, or a day's free share is used up, the page gets an answer that it can read.
    try { return await answers(request, env, { from, sites, head }); } catch (e) { console.error(e); return Response.json({ no: 'the rooms are out of order just now' }, { status: 500, headers: head }); }
  },
};
async function answers(request, env, { from, sites, head }) {
  const url = new URL(request.url), who = whoAsks(request.headers.get('cf-connecting-ip'));
  const says = (what, status = 200) => Response.json(what, { status, headers: head }), no = (why, status) => says({ no: why }, status);
  const ways = { '/open': 'POST', '/lets': 'POST', '/away': 'POST', '/list': 'GET', '/in': 'GET' }, way = Object.hasOwn(ways, url.pathname) ? ways[url.pathname] : null;
  if (!way) return no('there is nothing here', 404);
  if (!sites.length) return no('SITES in wrangler.json names no site yet, so nobody gets in', 503);
  // A browser always says which site a page is from, except when it only reads from its own.
  if (!sites.includes(from) && !(from === null && url.pathname === '/list')) return no('this site isn\'t one of those in SITES', 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...head, 'access-control-allow-methods': way, 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
  if (request.method !== way) return no(`${url.pathname} wants ${way}`, 405);
  const socket = url.pathname === '/in';
  if (socket && request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return no('/in wants a WebSocket', 426);

  const { success } = await env[url.pathname === '/list' ? 'LOOKS' : 'KNOCKS'].limit({ key: who });
  const code = (url.searchParams.get('code') ?? '').toLowerCase().replace(/[\s-]/g, '');
  let why = success ? null : 'too many tries, wait a minute';
  if (why && !socket) return no(why, 429);
  if (socket) {
    if (!why && !CODE.test(code)) why = NONE_SUCH;
    if (!why) {
      const asks = new Request(request);
      asks.headers.set(WHO, who);
      const answer = await env.ROOM.getByName(code).fetch(asks);
      if (answer.status === 101) return answer;
      why = (await answer.json()).no;
    }
    const { 0: page, 1: ws } = new WebSocketPair();
    ws.accept();
    refuses(ws, why);
    return new Response(null, { status: 101, webSocket: page });
  }
  if (url.pathname === '/list') return says(await hall(env).lists());

  const asks = await reads(request);
  if (!asks) return no('that is no small JSON object', 400);
  const { everybody = false, key, build, seat } = asks;
  if (typeof everybody !== 'boolean') return no('everybody has to be true or false', 400);
  if (url.pathname === '/lets' || url.pathname === '/away') {
    if (typeof key !== 'string') return no('the key is missing', 400);
    if (url.pathname === '/away') {
      if (!Number.isInteger(seat) || seat < 0 || seat >= MOST_SEATS) return no(`seat has to be a whole number from 0 to ${MOST_SEATS - 1}`, 400);
      const wrong = await hall(env).bars({ code, key }), done = wrong ?? await env.ROOM.getByName(code).away(seat);
      return says(done, wrong ? 403 : done.no ? 409 : 200);
    }
    const answer = await hall(env).lets({ code, key, everybody });
    return says(answer, answer.no ? 403 : 200);
  }
  const most = number(env, 'SEATS', 1, MOST_SEATS), { many = most } = asks;
  if (!Number.isInteger(many) || many < 1 || many > most) return no(`many has to be a whole number from 1 to ${most}`, 400);
  if (build !== undefined && (typeof build !== 'string' || new TextEncoder().encode(build).length > MOST_TEXT)) return no(`build has to be a text of at most ${MOST_TEXT} bytes`, 400);
  const answer = await hall(env).opens({ who, many, build, everybody });
  return says(answer, answer.no ? 429 : 200);
}
