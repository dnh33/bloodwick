// What two browsers have to know of each other before they can speak, as a short text that people copy: whose certificate it is, two words that open the
// way, and the places in the network where one may be found. Everything in such a text was maybe written by a stranger: it is read byte by byte, and only
// what is built anew from it goes to the browser.
import { Reader, Writer, sum } from './turns.js';

const FORM = 1, INVITES = 1, ANSWERS = 2;
/** So many places somebody may be at, so many letters a name may have, and so many signs a text. */
const PLACES = 8, NAME = 40, MOST = 6000;
const V4 = 4, V6 = 6, HIDDEN = 7;                     // a browser hides an address at home behind a name of random digits that only that home understands
const UDP = /^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gim, WORD = /^[A-Za-z0-9+/]{4,64}$/;
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(''), unhex = (t) => Uint8Array.from(t.match(/../g) ?? [], (x) => parseInt(x, 16));

/** An address as [kind, bytes], or null for one that can't be read. */
function place(text) {
  const hidden = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i.exec(text);
  if (hidden) return [HIDDEN, unhex(hidden.slice(1).join(''))];
  if (/^\d+\.\d+\.\d+\.\d+$/.test(text)) return [V4, Uint8Array.from(text.split('.'), Number)];
  if (!/^[0-9a-f:]+$/i.test(text) || !text.includes(':')) return null;
  const [front, back] = text.split('::').map((p) => (p ? p.split(':') : [])), all = back ? [...front, ...Array(Math.max(0, 8 - front.length - back.length)).fill('0'), ...back] : front;
  return all.length === 8 ? [V6, unhex(all.map((g) => g.padStart(4, '0')).join(''))] : null;
}
const named = (kind, b) => {
  if (kind === V4) return b.join('.');
  const h = hex(b);
  return kind === V6 ? h.match(/..../g).join(':') : `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}.local`;
};

/** What of a browser's own description counts: { print, ufrag, pwd, places: [[address, port, seen]] }. `seen`: that is where others outside see it. */
export function fromSdp(sdp) {
  const print = /^a=fingerprint:sha-256 ([0-9a-f:]{95})/im.exec(sdp)?.[1].replaceAll(':', '').toLowerCase(), ufrag = /^a=ice-ufrag:(\S+)/m.exec(sdp)?.[1], pwd = /^a=ice-pwd:(\S+)/m.exec(sdp)?.[1];
  if (!print || !ufrag || !pwd) throw new Error('this browser describes its connection in a way that isn\'t known here');
  const places = [...sdp.matchAll(UDP)].map((m) => [m[1].toLowerCase(), Number(m[2]), m[3].toLowerCase() === 'srflx']).filter(([a]) => place(a));
  // those that are seen from outside first: they must not be the ones that find no room
  return { print, ufrag, pwd, places: places.sort((a, b) => b[2] - a[2]).slice(0, PLACES) };
}
/** A browser takes no words that are shorter. */
const UFRAG = 4, PWD = 22;
const line = ([address, port, seen], k, round = 0) => `candidate:${round * PLACES + k + 1} 1 udp ${(seen ? 1686052607 : 2122260223) - k * 256} ${address} ${port} typ ${seen ? 'srflx raddr 0.0.0.0 rport 0' : 'host'}`;
/** The lines for the places, as a browser takes them one by one. One that it had already it passes over, unless it is of another `round`. */
export const candidates = ({ places }, round = 0) => places.map((p, k) => ({ candidate: line(p, k, round), sdpMid: '0', sdpMLineIndex: 0 }));
/** The other way: a description that a browser takes, with nothing in it but what stands in `known`. */
export const toSdp = ({ print, ufrag, pwd, places }, offers) => ['v=0', 'o=- 1 1 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', `a=ice-ufrag:${ufrag}`, `a=ice-pwd:${pwd}`,
  `a=fingerprint:sha-256 ${print.toUpperCase().match(/../g).join(':')}`, `a=setup:${offers ? 'actpass' : 'active'}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', ...places.map((p, k) => `a=${line(p, k)}`), ''].join('\r\n');

// Such words are base64 in most browsers, and then take a quarter less room.
const packs = (t) => { try { const b = atob(t); return t.length % 4 === 0 && btoa(b) === t ? Uint8Array.from(b, (c) => c.charCodeAt(0)) : null; } catch { return null; } };
function writeWord(w, t) { const b = packs(t); if (b) w.u8(b.length).bytes(b); else w.u8(128 | t.length).bytes(new TextEncoder().encode(t)); }
function readWord(r, least) {
  const n = r.u8(), b = r.bytes(n & 127), t = String.fromCharCode(...b), word = n & 128 ? t : btoa(t);
  if (!WORD.test(word) || word.length < least) throw new RangeError('no such word');
  return word;
}
function writePlaces(w, places, all) { w.u8(places.length); for (const [address, port, seen] of places) w.u8(all.indexOf(address) | (seen ? 128 : 0)).u16(port); }
function readPlaces(r, all) {
  const n = r.u8();
  if (n > PLACES) throw new RangeError('too many places');
  return Array.from({ length: n }, () => {
    const k = r.u8(), port = r.u16();
    if (!all[k & 127] || !port) throw new RangeError('no such place');
    return [all[k & 127], port, k > 127];
  });
}
/** Several of them that share a certificate and mostly the addresses, too, each of which is written once. */
export function writeKnown(w, them) {
  const all = [...new Set(them.flatMap((s) => s.places.map(([a]) => a)))];
  w.bytes(unhex(them[0].print)).u8(all.length);
  for (const a of all) { const [kind, b] = place(a); w.u8(kind).bytes(b); }
  w.u8(them.length);
  for (const s of them) { writeWord(w, s.ufrag); writeWord(w, s.pwd); writePlaces(w, s.places, all); }
  return w;
}
export function readKnown(r) {
  const print = hex(r.bytes(32)), all = Array.from({ length: Math.min(r.u8(), 127) }, () => { const kind = r.u8(); if (![V4, V6, HIDDEN].includes(kind)) throw new RangeError('no such address'); return named(kind, r.bytes(kind === V4 ? 4 : 16)); });
  return Array.from({ length: r.u8() }, () => ({ print, ufrag: readWord(r, UFRAG), pwd: readWord(r, PWD), places: readPlaces(r, all) }));
}

// Without _ and ~, for chats make slanted letters of them, and never with a dot at its end, which would be left out of a link.
const text = (kind, w) => { const b = w.u32(sum(w.done())).done(); let s = ''; for (const x of b) s += String.fromCharCode(x); return `${kind}-${btoa(s).replaceAll('+', '-').replaceAll('/', '.').replace(/=+$/, '')}z`; };
function open(kind, all) {
  const m = new RegExp(`(?:^|[^A-Za-z0-9])${kind}-([A-Za-z0-9.-]{40,${MOST}})z(?![A-Za-z0-9])`).exec(all);
  if (!m) return null;
  const b = Uint8Array.from(atob(m[1].replaceAll('-', '+').replaceAll('.', '/')), (c) => c.charCodeAt(0)), body = b.subarray(0, -4);
  if (new Reader(b.slice(-4)).u32() !== sum(body)) throw new RangeError('cut off or changed');
  const r = new Reader(body.slice());
  if (r.u8() !== FORM) throw new RangeError('another version');
  return r;
}
const mark = (build) => sum(new TextEncoder().encode(build));
/** One text for several friends: `them` has one way in for each, and `names` who takes which. `tag` finds it again when the answers come. */
export function writeInvitation({ tag, build, names, them }) {
  const w = new Writer(FORM).u8(INVITES).u32(tag).u32(mark(build));
  writeKnown(w, them);
  for (const n of names) w.text(n);
  return text('friend', w);
}
/** What stands in one, or { no: why } in words for people, or null when there is none in this text. */
export function readInvitation(all, build) {
  try {
    const r = open('friend', all);
    if (!r) return null;
    if (r.u8() !== INVITES) throw new RangeError('none');
    const tag = r.u32(), same = r.u32() === mark(build), them = readKnown(r), names = them.map(() => r.text(NAME * 4));
    if (!r.over || !them.length) throw new RangeError('too long');
    return same ? { tag, them, names } : { no: 'This invitation is for another version of the game. Both need the same one: load the page again.' };
  } catch { return { no: 'This invitation is cut off or changed. Copy all of it, or ask for a new one.' }; }
}
export const writeAnswer = ({ tag, which, known }) => text('answer', writeKnown(new Writer(FORM).u8(ANSWERS).u32(tag).u8(which), [known]));
/** All answers in a text, such as a whole chat: [{ tag, which, known }], and how many couldn't be read. */
export function readAnswers(all) {
  const good = new Map();
  let bad = 0;
  for (const [one] of all.matchAll(/answer-[A-Za-z0-9.-]+/g)) {
    try {
      const r = open('answer', one);
      if (!r || r.u8() !== ANSWERS) throw new RangeError('none');
      const tag = r.u32(), which = r.u8(), them = readKnown(r);
      if (them.length !== 1 || !r.over) throw new RangeError('too long');
      good.set(one, { tag, which, known: them[0] });
    } catch { bad++; }
  }
  return { answers: [...good.values()], bad };
}
/** A friend's name as it goes into a text: short, and without signs that nobody sees. */
export const cleanName = (n) => [...n.replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, NAME).join('');
