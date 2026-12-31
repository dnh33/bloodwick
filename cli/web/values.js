// Values that a page may set in a running game (../CONTRACT.md, "Values"): what the game's `about` says of them, whether something can be one, and
// who may set them from outside a frame. Whatever comes in is data: it is compared with that list and becomes one number, or it is left out.
// The game looks at every number once more by itself (kit/values.blood).

const NAME = /^[a-z][a-z0-9_-]*$/, KINDS = ['number', 'whole', 'choice', 'flag', 'color'], MOST = 64, OFTEN = 64;
const HERE = /^(?:127\.0\.0\.1|localhost|\[::1\])$/;
/** A 32-bit number from its bits, as people write it: 0.78, not 0.7799999713897705. */
function fromBits(bits) {
  if (!/^[0-9A-F]{8}$/.test(bits ?? '')) return NaN;
  return written(new Float32Array(new Uint32Array([parseInt(bits, 16)]).buffer)[0]);
}
function written(x) {
  for (let n = 1; n < 10; n++) { const short = Number(x.toPrecision(n)); if (Math.fround(short) === x) return short; }
  return x;
}
/** Whether `site` is written as a browser writes a sender's origin, and one that nobody on the way can pretend to be. */
export function isSite(site) {
  try { const u = new URL(site); return u.origin === site && !site.includes('*') && (u.protocol === 'https:' || (u.protocol === 'http:' && HERE.test(u.hostname))); } catch { return false; }
}

/** The values and sites that `about` names: { list: [{ name, kind, low, high, of, first }], pages }, or { wrong: { what, fix } }. */
export function readValues(about) {
  const no = (what, fix) => ({ wrong: { what, fix } }), { values = [], pages = [] } = about, seen = new Set(), list = [];
  if (!Array.isArray(values) || !Array.isArray(pages)) return no('the values in orc_about do not have the form of the contract', 'See "Values" in CONTRACT.md.');
  if (values.length > MOST) return no(`the game has ${values.length} values that a page may set`, `${MOST} is the most.`);
  for (const v of values) {
    const { name, kind, of } = v ?? {}, first = fromBits(v?.first), low = fromBits(v?.low), high = fromBits(v?.high);
    if (!NAME.test(name ?? '')) return no(`a value is called ${JSON.stringify(name)}`, 'A name begins with a small letter and has only small letters, digits, _ and -.');
    if (seen.has(name)) return no(`two values are called ${name}`, 'Give each a name of its own.');
    seen.add(name);
    if (!KINDS.includes(kind)) return no(`the value ${name} is of the kind ${JSON.stringify(kind)}`, `There are ${KINDS.join(', ')}.`);
    if (kind === 'choice') {
      if (!Array.isArray(of) || !of.length || !of.every((w) => NAME.test(w)) || new Set(of).size !== of.length) return no(`the choice ${name} has the words ${JSON.stringify(of)}`, 'It needs one at least, each once, written as names are: small letters, digits, _ and -.');
      if (!(first in of)) return no(`the choice ${name} begins with number ${first}, and it has ${of.length} words`, 'The first of them is 0.');
      list.push({ name, kind, of: [...of], first: of[first] });
    } else if (kind === 'flag') {
      if (first !== 0 && first !== 1) return no(`the value ${name} begins as ${first}`, 'It is on or off: .flag("bar", true).');
      list.push({ name, kind, first: first === 1 });
    } else if (kind === 'color') {
      if (!(Number.isInteger(first) && first >= 0 && first <= 0xffffff)) return no(`the colour ${name} begins as ${first}`, 'Write it as kit.rgb(0x8A3B2C).');
      list.push({ name, kind, first: hex(first) });
    } else {
      if (![low, high, first].every(Number.isFinite) || low > high || first < low || first > high) return no(`the value ${name} goes from ${low} to ${high} and begins at ${first}`, 'Write the lowest, the highest and the first, which lies between them.');
      if (kind === 'whole' && [low, high, first].some((x) => !Number.isInteger(x) || Math.abs(x) > 2 ** 24)) return no(`the whole number ${name} goes from ${low} to ${high}`, 'It can be 16 million at most, either way.');
      list.push({ name, kind, low, high, first });
    }
  }
  const odd = pages.find((s) => typeof s !== 'string' || !isSite(s));
  if (odd !== undefined) return no(`the game listens to ${JSON.stringify(odd)}`, 'Write a site exactly as the browser does, with https and without a path or a / at its end: .listens_to("https://www.example.com"). http is only for 127.0.0.1 and localhost. There is no sign for "everybody".');
  if (pages.length && !list.length) return no(`the game listens to ${pages[0]}, and has no value that it could set`, 'Name the values in `about`, or take .listens_to away.');
  return { list, pages: [...pages] };
}
const hex = (x) => `#${x.toString(16).padStart(6, '0')}`;

/** What somebody wants a value to be, as the number that the game gets: { number }, or { why } when it can't be. */
export function judge(slot, want) {
  const { name, kind, low, high, of } = slot, is = want === null ? 'null' : Array.isArray(want) ? 'a list' : typeof want;
  if (kind === 'choice') return typeof want === 'string' && of.includes(want) ? { number: of.indexOf(want) } : { why: `${name} is one of ${of.join(', ')}` };
  if (kind === 'flag') return typeof want === 'boolean' ? { number: Number(want) } : { why: `${name} is true or false` };
  if (kind === 'color') return typeof want === 'string' && /^#[0-9a-f]{6}$/i.test(want) ? { number: parseInt(want.slice(1), 16) } : { why: `${name} is a colour, written as "#8a3b2c"` };
  if (typeof want !== 'number' || !Number.isFinite(want)) return { why: `${name} is a number, and this is ${is === 'number' ? 'none' : is}` };
  const number = Math.fround(want);
  if (number < Math.fround(low) || number > Math.fround(high)) return { why: `${name} goes from ${low} to ${high}` };
  return kind === 'whole' && !Number.isInteger(want) ? { why: `${name} has no fraction` } : { number };
}
/** The same from a word in a written play, where a colour has no #, because that begins a remark. */
export const fromWord = ({ kind }, word) => (kind === 'choice' ? word : kind === 'color' ? `#${word}` : kind === 'flag' ? { true: true, false: false }[word] : /^[-+]?\d+(\.\d+)?$/.test(word) ? Number(word) : word);

const plain = (o) => typeof o === 'object' && o !== null && !Array.isArray(o);
/** What the page of a running game has in its hand. What is set waits here for the next step, and of many for one value only the last counts:
 *  so however much comes in, a step has no more to do than there are values. */
export class Values {
  /** `closed()`: true while nobody may set anything, in a game for two. */
  constructor(game, closed = () => false) { this.game = game; this.closed = closed; this.given = new Map(); this.waiting = new Map(); }
  /** Takes `{ door_width: 0.78, fabric: 'wool' }`. Gives what was left out and why, [{ name, why }]; the rest counts from the next step on. */
  set(wants) {
    if (!plain(wants)) return [{ name: '', why: 'give the values as an object: { name: value }' }];
    const out = [], names = Object.keys(wants);
    for (const name of names.slice(0, MOST)) {
      const slot = this.game.values.find((v) => v.name === name);
      const { number, why } = !slot ? { why: 'the game has no value of this name' } : this.closed() ? { why: 'two are playing, and then nobody sets anything' } : judge(slot, wants[name]);
      if (why) { out.push({ name: name.slice(0, 64), why }); continue; }
      this.waiting.set(name, number);
    }
    if (names.length > MOST) out.push({ name: '', why: `these are ${names.length} values, and ${MOST} is the most` });
    return out;
  }
  /** Every value there is, with what it may be and what it is `now`. Copies: changing them changes nothing. */
  list() {
    return this.game.values.map((v) => {
      const x = this.closed() ? undefined : this.waiting.get(v.name) ?? this.given.get(v.name), now = x === undefined ? v.first : v.kind === 'choice' ? v.of[x] : v.kind === 'flag' ? x === 1 : v.kind === 'color' ? hex(x) : written(x);
      return { ...v, ...(v.of && { of: [...v.of] }), now };
    });
  }
  /** Before a step: hands on what waits. */
  apply() {
    if (this.closed()) return;      // it counts again when one plays alone
    for (const [name, number] of this.waiting) { this.game.put(name, number); this.given.set(name, number); }
    this.waiting.clear();
  }
  /** The game has begun anew by itself, with its first values: all that was set is set again. */
  again() { this.waiting = new Map([...this.given, ...this.waiting]); }
}

/** Lets the page around the frame set values by messages. Only that page, and only from the game's own site or one that the game names: the browser
 *  says who sent a message, and nobody can pretend. A page from the game's own site could reach into the frame anyway.
 *    in   { orc: 1, id, set: { door_width: 0.78 } }    or { orc: 1, id, ask: 'values' }
 *    out  { orc: 1, id, refused: [{ name, why }] }     or { orc: 1, id, values: [..] }    only to the site that asked
 *  { ask: 'numbers' } gives what the game says of itself (`numbers`, null while it can't).
 *  { ask: 'state' } gives how far it is (`state`), and { rest: true } lets it stand still and draw nothing until { rest: false }: both from the first
 *  moment on, also in a game without values. `values` and `pages` may be functions, for what isn't known yet: null means that.
 *  `told(text)` hears once of each site that isn't listened to. `w` is the window. */
export function listen(values, pages, { told = () => {}, numbers = () => null, state = null, rest = null, w = globalThis, now = () => performance.now() } = {}) {
  const known = (x) => (typeof x === 'function' ? x() : x);
  if (w.parent === w || (!state && !known(values).game.values.length)) return () => {};
  // A file, a sandbox or a data address has no site: all of them are called "null", so that name says nothing.
  const may = (o) => /^https?:\/\//.test(o ?? '') && (o === w.origin || !!known(pages)?.includes(o)), strangers = new Set();
  let from = -Infinity, many = 0;
  const hears = ({ data, origin, source }) => {
    if (!plain(data) || data.orc !== 1 || source !== w.parent) return;
    if (!may(origin)) {
      // before the game is there nobody knows whom it listens to: whoever asks then asks again
      if (known(pages) && strangers.size < 5 && !strangers.has(origin)) { strangers.add(origin); told(`${origin} wants to set values in this game and isn't listened to. If it should be, name it in the game's \`about\`: .listens_to("${origin}")`); }
      return;
    }
    // A page that never stops talking must not hold the game up. Not counted by pictures: a hidden page draws none, and is still set.
    if (now() - from > 100) { from = now(); many = 0; }
    if (++many > OFTEN) { if (many === OFTEN + 1) told(`more than ${OFTEN} messages in a tenth of a second: the rest is passed over. One with all values in it is enough.`); return; }
    const answer = { orc: 1, ...((Number.isFinite(data.id) || (typeof data.id === 'string' && data.id.length <= 64)) && { id: data.id }) };
    const has = known(values);
    if (data.set !== undefined && has) answer.refused = has.set(data.set);
    if (data.ask === 'values' && has) answer.values = has.list();
    if (data.ask === 'numbers' && has) answer.numbers = numbers();
    if (state && typeof data.rest === 'boolean') rest(data.rest);
    if (state && (data.ask === 'state' || typeof data.rest === 'boolean')) answer.state = state();
    if (answer.refused || answer.values || answer.state || 'numbers' in answer) source.postMessage(answer, origin);
  };
  w.addEventListener('message', hears);
  return () => w.removeEventListener('message', hears);
}
