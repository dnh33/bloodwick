// What the page asks of its surroundings, answered by orc bench: Claude, through the Claude Code that is signed in on this
// computer; a place to keep models; and a voice. The names are those of claude.ai, so the same page runs there, too.
// Its key comes with the address and stays out of reach of the workers, for a model's script runs in one of them.
const given = location.hash.slice(1); try { if (given) { sessionStorage.setItem('key', given); history.replaceState(null, '', location.pathname); } } catch { /* then until it is loaded again */ }
let key = given; try { key ||= sessionStorage.getItem('key') ?? ''; } catch { /* the same */ }
const send = (to, body, more = {}) => fetch(to, { method: 'POST', headers: { 'x-orc-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body), ...more });
const answer = async (r) => { const x = await r.json().catch(() => null); if (!r.ok) throw Object.assign(Error(x?.message ?? `it said ${r.status}`), { code: x?.code ?? 'upstream_error' }); return x; };
const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });

/** Asks Claude, and tells onText({ text }) all that was written so far. */
async function sample(input, { images = [], effort, signal, onText } = {}) {
  const messages = typeof input === 'string' ? [{ role: 'user', content: input }] : input, pictures = await Promise.all(images.map(async (b) => ({ type: b.type, data: await base64(b) })));
  const r = await send('ask', { messages, pictures, effort }, { signal }); if (!r.ok) await answer(r);
  let text = '', rest = '', end = null; const words = r.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) { const { done, value } = await words.read(); if (done) break; rest += value; const lines = rest.split('\n'); rest = lines.pop(); for (const l of lines) { const x = JSON.parse(l); if (x.add) { text += x.add; onText?.({ text }); } else end = x; } }
  if (!end) throw Object.assign(Error('it ended in the middle'), { code: 'upstream_error' }); if (end.code) throw Object.assign(Error(end.message), { code: end.code });
  if (!text.trim()) throw Object.assign(Error('no text came'), { code: 'empty_completion' }); return { text, truncated: end.truncated };
}
sample.limits = async () => ({ images: true });

const watchers = new Set(), shot = (d) => ({ id: d.id, exists: !!d.data, data: () => d.data });
const get = async (at) => answer(await send('kept', { at })), put = async (at, data, part) => { await answer(await send('kept', { at, data, part: !!part })); for (const w of watchers) if (at.startsWith(`${w.at}/`) && !at.slice(w.at.length + 1).includes('/')) w.tell(); };
const db = {
  doc: (at) => ({ get: async () => shot(await get(at)), set: (d) => put(at, d), update: (d) => put(at, d, true) }),
  collection: (at) => { const all = async () => ({ docs: (await get(`${at}/`)).map(shot) }); return { get: all, onSnapshot(fn, no) { const w = { at, tell: () => all().then(fn, no) }; watchers.add(w); w.tell(); return () => watchers.delete(w); } }; },
};

const voice = { heard: () => {}, onState(fn) { this.heard = fn; }, stop() { speechSynthesis.cancel(); },
  speak(text, { rate = 1 } = {}) { return new Promise((ok) => { const u = new SpeechSynthesisUtterance(text); u.rate = rate; u.lang = 'en-US'; u.onstart = () => this.heard({ state: 'speaking' }); u.onend = u.onerror = () => { this.heard({ state: 'idle' }); ok(); }; speechSynthesis.speak(u); }); } };
const can = send('can', {}).then(answer).catch(() => ({ claude: false }));
globalThis.claude = {
  async use(name) { if (name === 'db') return db; if (name === 'tts') return globalThis.speechSynthesis ? voice : null; if (name === 'sample') return (await can).claude ? sample : null; return null; },
  /** Which game this is, in a short word: all of them share one address, and so one memory of the browser. */
  place: async () => { const { game } = await can; return game ? `-${game}` : ''; },
  /** Puts a model and its script into the game. Gives { name, kept }: the name it has there, and an older one that somebody has changed since. */
  async keep({ glb, ...m }) { return answer(await send('keep', { ...m, glb: await base64(new Blob([glb])) })); },
};
