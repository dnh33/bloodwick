// A timekeeper on this computer, for this computer alone: pages and tools come to it over WebSockets at 127.0.0.1. Nothing from outside gets in, and
// it needs no account and no package. For a server in the internet timekeeper.js is the same, and only this file is another one.
import crypto from 'node:crypto';
import http from 'node:http';
import { performance } from 'node:perf_hooks';
import { Timekeeper } from '../web/timekeeper.js';

/** The longest message somebody may send, and so much may wait for one who doesn't read. */
const LONGEST = 1 << 16, WAITS = 32e6;
const HERE = /^(127\.0\.0\.1|localhost)(:\d+)?$/;      // another name that leads here is another page's
const TEXT = 1, BINARY = 2, CLOSE = 8, PING = 9, PONG = 10;

const frame = (kind, body) => {
  const n = body.length, head = n < 126 ? Buffer.from([128 | kind, n]) : n < 65536 ? Buffer.from([128 | kind, 126, n >> 8, n & 255]) : Buffer.alloc(10);
  if (n >= 65536) { head[0] = 128 | kind; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([head, body]);
};
/** Speaks WebSocket on a socket (RFC 6455), as far as a game needs it: whole binary messages. Anything else ends it. */
function talks(socket, head, { hears, ends }) {
  let got = head, over = false;
  const end = () => { if (over) return; over = true; ends(); socket.destroySoon(); };
  const says = (kind, body) => { if (over) return; if (socket.writableLength > WAITS) end(); else socket.write(frame(kind, body)); };
  const line = {
    send(bytes) { says(BINARY, Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)); },
    close() { if (!over) { socket.write(frame(CLOSE, Buffer.from([3, 232]))); end(); } },
  };
  const reads = () => {
    while (!over && got.length >= 2) {
      const kind = got[0] & 15, last = got[0] >> 7, masked = got[1] >> 7;
      let n = got[1] & 127, at = 2;
      if (n === 127 || !masked || !last || got[0] & 112 || kind === TEXT || kind === 0) return end();
      if (n === 126) { if (got.length < 4) return undefined; n = got.readUInt16BE(2); at = 4; }
      if (n > LONGEST) return end();
      if (got.length < at + 4 + n) return undefined;
      const mask = got.subarray(at, at + 4), body = Buffer.from(got.subarray(at + 4, at + 4 + n));
      for (let k = 0; k < n; k++) body[k] ^= mask[k & 3];
      got = got.subarray(at + 4 + n);
      if (kind === BINARY) hears(new Uint8Array(body)); else if (kind === PING) says(PONG, body); else if (kind === CLOSE) line.close(); else if (kind !== PONG) return end();
    }
    return undefined;
  };
  socket.setNoDelay(true);
  socket.on('data', (d) => { got = Buffer.concat([got, d]); reads(); });
  for (const e of ['close', 'end', 'error']) socket.on(e, end);
  return { line, reads };
}

/** Lets pages of this computer in at `/orc-room` of an http server. `keeper()`: the timekeeper that they come to. */
export function admits(server, keeper) {
  server.on('upgrade', (ask, socket, head) => {
    socket.on('error', () => socket.destroy());          // one that breaks off, also while it is refused, must not end the program
    const key = ask.headers['sec-websocket-key'], from = ask.headers.origin;
    if (ask.url !== '/orc-room' || !HERE.test(ask.headers.host ?? '') || (from && from !== `http://${ask.headers.host}`) || ask.headers['sec-websocket-version'] !== '13' || !/^[\w+/]{22}==$/.test(key ?? '')) { socket.end('HTTP/1.1 403 Forbidden\r\nconnection: close\r\n\r\n'); return; }
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-accept: ${crypto.createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`);
    let guest = null;
    const { line, reads } = talks(socket, head, { hears: (b) => guest.receive(b), ends: () => guest?.leaves() });
    guest = keeper().comes(line);
    reads();
  });
}
/** Lets time go by for a timekeeper. Gives what stops it. */
export function runs(keeper) {
  let was = performance.now();
  const clock = setInterval(() => { const now = performance.now(); keeper().advance((now - was) / 1000); was = now; }, 5);
  return () => clearInterval(clock);
}
/** One by itself: { keeper, url, close() }. `how` as for a Timekeeper. */
export async function room(how, port = 0) {
  const keeper = new Timekeeper(how), server = http.createServer((_, answer) => { answer.writeHead(404); answer.end(); }), open = new Set();
  server.on('connection', (s) => { open.add(s); s.on('close', () => open.delete(s)); });
  admits(server, () => keeper);
  await new Promise((done, fail) => { server.on('error', fail); server.listen(port, '127.0.0.1', done); });
  const stop = runs(() => keeper);
  return { keeper, url: `ws://127.0.0.1:${server.address().port}/orc-room`, close() { stop(); server.close(); for (const s of open) s.destroy(); } };
}
