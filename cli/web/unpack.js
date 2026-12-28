// Puts together again what `orc publish` packed (cli/lib/pack.mjs). The page asks for a file as it always did and gets
// it byte for byte; only the way here was shorter. A published folder names what is packed in #orc-packed; without that
// this file does nothing.
//
// A packed file is gzip over its own parts. A part is a number (so many bytes as they are), a list
// [bytes, stride, width, order] (numbers laid side by side, see `restore`), or the name of a piece in packed/ that
// several files have in common.

/** The bytes of a part of numbers as they were. Items of `stride` bytes, numbers of `width` bytes in them: each number
 *  was held as how far it is from the one `stride` bytes before (`order` times over), and then all first bytes of the
 *  items came together, all second bytes, and so on. */
export function restore(packed, stride, width, order) {
  const many = packed.length / stride, out = new Uint8Array(packed.length);
  for (let k = 0; k < stride; k++) for (let i = 0, from = k * many, to = k; i < many; i++, to += stride) out[to] = packed[from + i];
  const v = width === 4 ? new Uint32Array(out.buffer) : width === 2 ? new Uint16Array(out.buffer) : out, lanes = stride / width;
  // small numbers below and above zero were folded into one row: 0, -1, 1, -2, 2, ...
  for (let i = 0; i < v.length; i++) { const z = v[i]; v[i] = (z >>> 1) ^ -(z & 1); }
  for (let o = 0; o < order; o++) for (let i = lanes; i < v.length; i++) v[i] += v[i - lanes];
  return out;
}

/** The body of an answer, unpacked. `heard` is told of each piece that arrives. A server that unpacked it on the way
 *  already, which some do for gzip, is taken at its word. */
async function opened(answer, gzipped, heard) {
  const from = answer.body.getReader(), first = [];
  let have = 0, done = false;
  while (have < 3 && !done) { const r = await from.read(); if (r.done) done = true; else { first.push(r.value); have += r.value.length; heard(); } }
  const raw = new ReadableStream({
    start(to) { for (const p of first) to.enqueue(p); if (done) to.close(); },
    async pull(to) { const r = await from.read(); if (r.done) to.close(); else { heard(); to.enqueue(r.value); } },
  });
  const head = new Uint8Array(3);
  for (let at = 0, k = 0; at < 3 && k < first.length; k++) for (const b of first[k]) { if (at === 3) break; head[at++] = b; }
  return gzipped && head[0] === 0x1f && head[1] === 0x8b && head[2] === 8 ? raw.pipeThrough(new DecompressionStream('gzip')) : raw;
}

/** Takes exactly so many bytes from a stream, again and again. */
function taker(stream) {
  const from = stream.getReader();
  let rest = new Uint8Array(0);
  return async (n) => {
    const out = new Uint8Array(n);
    for (let have = 0; have < n;) {
      if (!rest.length) { const r = await from.read(); if (r.done) throw new Error('a packed file ends too early'); rest = r.value; continue; }
      const some = Math.min(n - have, rest.length);
      out.set(rest.subarray(0, some), have);
      rest = rest.subarray(some);
      have += some;
    }
    return out;
  };
}

/** A fetch that knows the packing. `list`: what `pack` wrote; `plain`: the fetch beneath; `key`: an address to its name
 *  in the list. Other addresses go through as they are. */
export function unpacking(list, plain, key = decodeURIComponent) {
  const held = new Map(), wanted = new Map();
  for (const [, parts] of Object.values(list.files)) for (const p of parts) if (typeof p === 'string') wanted.set(p, (wanted.get(p) ?? 0) + 1);

  async function pour(take, parts, shared, give) {
    for (const p of parts) {
      if (typeof p === 'string') give(await shared(p));
      else if (typeof p === 'number') { for (let left = p; left;) { const some = Math.min(left, 1 << 18); give(await take(some)); left -= some; } } else give(restore(await take(p[0]), p[1], p[2], p[3]));
    }
  }
  /** A piece that several files have, asked for once. { bytes: a promise, ears: who wants to hear that it is coming } */
  function piece(name) {
    let p = held.get(name);
    if (p) return p;
    const ears = new Set(), [size, gzipped, parts] = list.shared[name];
    p = { ears, left: wanted.get(name) };
    p.bytes = (async () => {
      const answer = await plain(`packed/${name}`);
      if (!answer.ok) throw new Error(`packed/${name} didn't come`);
      const take = taker(await opened(answer, gzipped, () => ears.forEach((hear) => hear()))), out = new Uint8Array(size);
      let at = 0;
      await pour(take, parts, null, (b) => { out.set(b, at); at += b.length; });
      return out;
    })();
    p.bytes.catch(() => held.delete(name));
    held.set(name, p);
    return p;
  }

  return async (what, how) => {
    let name = '';
    try { if (typeof what === 'string') name = key(what); } catch { /* an address with a stray %: not one of ours */ }
    const entry = Object.hasOwn(list.files, name) ? list.files[name] : null;
    if (!entry) return plain(what, how);
    const [, parts] = entry, pieces = new Map(parts.filter((p) => typeof p === 'string').map((p) => [p, null]));
    const answer = await plain(what, how);
    if (!answer.ok) return answer;
    // all that is shared is asked for at once, beside the file's own bytes
    for (const name of pieces.keys()) pieces.set(name, piece(name));
    let open = true;
    return new Response(new ReadableStream({
      async start(to) {
        // An empty piece says that bytes are on their way: the page gives up on a line that is quiet too long.
        const beat = () => { if (open) to.enqueue(new Uint8Array(0)); };
        const shared = async (name) => {
          const p = pieces.get(name);
          p.ears.add(beat);
          try { return (await p.bytes).slice(); } finally { p.ears.delete(beat); if (!--p.left) held.delete(name); }
        };
        try {
          await pour(taker(await opened(answer, true, beat)), parts, shared, (b) => to.enqueue(b));
          to.close();
        } catch (e) { to.error(e); }
        open = false;
      },
    }));
  };
}

const list = typeof document === 'undefined' ? null : document.querySelector('#orc-packed')?.textContent;
if (list) globalThis.fetch = unpacking(JSON.parse(list), globalThis.fetch.bind(globalThis));
