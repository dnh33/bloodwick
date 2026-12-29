// Puts it together: what is said goes to Claude, Claude's script to Python, the parts on the stage, and every step is kept.
import { Stage } from './stage.js';
import { Voice } from './voice.js';
import { own } from './own.js';
import { prompt, anew, whole, read, apply } from './brain.js';
import { bake } from './bake.js';
import { Checkpoint } from './checkpoint.js';
import { wants, cardPrompt, readCard, lessons } from './bank.js';

const $ = (s) => document.querySelector(s), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const use = (n) => (globalThis.claude ? globalThis.claude.use(n).catch(() => null) : Promise.resolve(null));
const start = async () => (await fetch(new URL(`../${own.start.file}`, import.meta.url))).text(), VIEWS = (part) => [['front left', -35, 14], ['back right', 145, 22], [part ? `close: ${part}` : 'close', -25, 12, 1.9, part], ['above', 25, 52]];

const s = { id: null, name: own.start.name, script: '', model: null, versions: [], now: -1, talk: [], picked: null, reference: null, busy: null, queue: [], forGame: false, bank: false, card: null, wish: null, doing: null, trace: [], where: 'bench', mood: 'day', base: 0 };
let sample = null, db = null, comments = null, downloads = null, images = false, baked = null;

// ---------- small things on the screen
const busy = (text) => { $('#busy').hidden = !text; if (text) $('#busy span').textContent = text; };
let noteEnds; const note = (text, long) => { const n = $('#note'); n.textContent = text; n.hidden = !text; clearTimeout(noteEnds); noteEnds = setTimeout(() => { n.hidden = true; }, long ?? 6000); };
const line = (who, text) => { const p = el('p', { className: who, textContent: text }); $('#log').append(p); $('#log').scrollTop = 1e9; return p; };
const reply = (t) => { line('claude', t); voice.say(t); };
const offer = (label, act) => { const b = el('button', { type: 'button', textContent: label }), box = el('div', { className: 'ideas' }, b); b.onclick = () => { box.remove(); act(); }; $('#log').append(box); $('#log').scrollTop = 1e9; return box; };
const press = (group, v) => { for (const b of group.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === v)); };
const thousands = (n) => n.toLocaleString('en-US');
const checkpoint = new Checkpoint(() => ({ id: s.id, name: s.name, script: s.script, talk: s.talk.slice(-12), forGame: s.forGame, bank: s.bank, card: s.card, wish: s.wish, picked: s.picked, queue: s.queue, fresh: !!s.fresh, doing: s.doing, failed: s.failed ?? null, trace: s.trace.slice(-16), log: [...$('#log').querySelectorAll('p.you, p.claude, p.bad')].slice(-40).map((p) => [p.className, p.textContent]) }), own.place), saveLocal = () => checkpoint.save(true);

// ---------- Python
let py, waits = new Map(), number = 0, pyReady;
function python() {
  pyReady = new Promise((ok, no) => {
    py = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    py.onerror = (e) => no(Error(e.message || 'Python could not start'));
    py.onmessage = ({ data }) => { if (data.step) busy(data.step); else if (data.ready) ok(); else if (data.dead) no(Error(data.dead)); else if (data.id) { waits.get(data.id)?.(data); waits.delete(data.id); } };
  });
  pyReady.catch(() => {});
}
async function make(code) {
  await pyReady; const id = ++number;
  return new Promise((done) => {
    const late = setTimeout(() => { py.terminate(); waits.clear(); python(); done({ wrong: { text: 'It ran for more than 90 seconds and was stopped. Use fewer parts or a larger res.' } }); }, 90000);
    waits.set(id, (d) => { clearTimeout(late); done(d); }); py.postMessage({ id, code });
  });
}
python();

// ---------- the stage
const stage = new Stage($('#stage'), (name) => choose(name)), engine = own.engine?.($('#engine')) ?? null;      // another edition of this page can show the model in a game's engine, too
new ResizeObserver(() => { const b = $('#view').getBoundingClientRect(); if (b.width > 1 && b.height > 1) stage.resize(b.width, b.height); }).observe($('#view'));
if (engine) { engine.onWrong = (t) => { note(`The engine stopped: ${t}`); where('bench'); }; engine.onLost = () => { where('bench'); note('The graphics card let go of the engine view. Open it again.'); }; } else $('#where').hidden = true;

function choose(name) {
  s.picked = name; stage.pick(name); $('#chosen').hidden = !name; if (name) $('#chosen span').textContent = name;
  for (const b of $('#parts').querySelectorAll('button')) { const on = b.dataset.part === name; b.setAttribute('aria-pressed', String(on)); if (on) b.scrollIntoView({ block: 'nearest' }); }
}
$('#chosen button').onclick = () => choose(null);

function put(model, keep) {
  s.model = model; stage.model.visible = true; model.name = s.name; baked = null; const was = s.picked; stage.show(model, keep); choose(model.parts.some((p) => p.name === was) ? was : null); stage.wires($('#wires').checked);
  facts(); parts(); $('#code textarea').value = s.script; $('#title').textContent = s.name;
}
function facts() { const m = s.model; if (!m) return; const big = Math.max(...m.size) >= 1.2, k = big ? 1 : 100; $('#facts').textContent = `${m.size.map((v) => (v * k).toFixed(big ? 2 : v < .1 ? 1 : 0)).join(' × ')} ${big ? 'm' : 'cm'} · ${m.parts.length} parts · ${thousands(m.tris || 12000)} triangles in the game`; }
const measured = (m) => { const open = m.parts.filter((p) => !p.closed).map((p) => p.name), n = m.parts.reduce((a, p) => a + p.idx.length / 3, 0); return `${m.size.map((v) => v.toFixed(3)).join(' x ')} m (width, depth, height); ${m.parts.length} parts; ${n} triangles.${m.floating.length ? ` FLOATING, touching nothing: ${m.floating.slice(0, 12).join(', ')}.` : ' No part floats.'}${open.length ? ` Not closed solids: ${open.slice(0, 10).join(', ')}.` : ''} Parts: ${m.parts.map((p) => p.name).join(', ').slice(0, 2500)}`; };

// ---------- versions
function keep(ask, said) { s.versions.splice(s.now + 1); s.versions.push({ script: s.script, name: s.name, ask, said, thumb: stage.sheet([['', -35, 14]], 200, 'image/jpeg', .72), model: s.model }); s.now = s.versions.length - 1; for (const v of s.versions.slice(0, -5)) v.model = null; film(); saveLocal(); store(); }
function film() { $('#film').replaceChildren(...s.versions.map((v, i) => { const b = el('button', { type: 'button', title: v.ask || 'The beginning' }, el('img', { src: v.thumb ?? '', alt: `Version ${i + 1}` }), el('span', { textContent: i + 1 })); if (i === s.now) b.setAttribute('aria-current', 'true'); b.onclick = () => back(i); return b; })); $('#film').lastElementChild?.scrollIntoView({ block: 'nearest', inline: 'end' }); }
async function back(i) { const v = s.versions[i]; if (!v || s.busy) return; s.now = i; s.script = v.script; s.name = v.name; film(); if (v.model) put(v.model, true); else { busy('Building'); const r = await make(v.script); busy(null); if (r.model) { v.model = r.model; put(r.model, true); } } saveLocal(); store(); if (s.where === 'engine') intoEngine(); }

// ---------- kept models, which Claude in the project can read too
let writing = Promise.resolve();
const nth = () => s.base + s.now + 1;      // base: earlier versions that could not be loaded again, so that none is written over
const slug = (n) => `${n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'model'}-${Math.random().toString(36).slice(2, 7)}`;
function store() {
  if (!db || !s.model || !s.touched) return; s.id ??= slug(s.name); const v = s.versions[s.now], id = s.id, n = nth();
  const doc = { name: s.name, script: s.script, updated: Date.now(), version: n, forGame: s.forGame, size: s.model.size, parts: s.model.parts.length, tris: s.model.tris || 12000, thumb: v.thumb, last: s.base + s.versions.length, bank: s.bank, card: s.card }, step = { thumb: v.thumb, script: v.script, ask: (v.ask ?? '').slice(0, 1500), said: (v.said ?? '').slice(0, 1500), at: Date.now() };
  writing = writing.then(async () => { await db.doc(`models/${id}`).set(doc); await db.doc(`models/${id}/versions/${String(n).padStart(3, '0')}`).set(step); }).catch((e) => note(`This version was not saved (${e?.code ?? e?.message ?? 'no connection'}).`)); saveLocal(); keepButton();
}
/** The steps of a kept model, so that one can go back after the page was closed. */
async function steps(d) {
  if (!db || !d.id) return null; try {
    const q = await Promise.race([db.collection(`models/${d.id}/versions`).get(), new Promise((ok) => setTimeout(ok, 5000))]); const v = (q?.docs ?? []).filter((x) => +x.id <= (d.last ?? d.version ?? 0)).sort((a, b) => +a.id - +b.id).map((x) => { const y = x.data(); return { n: +x.id, script: y.script, name: d.name, ask: y.ask, said: y.said, thumb: /^data:image\/jpeg;/.test(y.thumb ?? '') ? y.thumb : null, model: null }; });
    while (v.some((x, i) => i && x.n !== v[i - 1].n + 1)) v.shift();      // only an unbroken run
    const now = v.findIndex((x) => x.n === d.version); return v[now]?.script === d.script && v.at(-1).n === (d.last ?? d.version) ? { versions: v, now, base: v[0].n - 1 } : null;
  } catch { return null; }
}
async function refilm(d) { s.busy = {}; const f = await steps(d); s.busy = null; if (!f) { s.base = d.last ?? d.version ?? 0; return; } const only = s.versions[0]; f.versions[f.now].model = only.model; f.versions[f.now].thumb ??= only.thumb; Object.assign(s, f); film(); }

// ---------- the bank
let filed = new Map(), letter = null;
const isFiled = () => s.bank && filed.get(s.id)?.version === nth();
function keepButton() { const b = $('#keep'); b.hidden = !db || !own.bank; b.textContent = !s.bank ? 'Save to bank' : isFiled() ? 'In the bank' : 'Saved to bank'; b.setAttribute('aria-pressed', String(s.bank)); }
async function bank(game) {
  if (!own.bank) { if (s.busy) { s.wish = 'game'; saveLocal(); return reply('As soon as this step is done, it goes into the game.'); } s.wish = null; return $('#export').click(); }
  if (!s.model) return reply('There is no model to save yet.'); if (!db) return reply('This view can’t save. Open the page in the Claude app or on claude.ai.');
  if (s.busy) { s.wish = game ? 'game' : s.wish ?? 'bank'; saveLocal(); return reply(game ? 'As soon as this step is done, it goes into the bank and the game.' : 'As soon as this step is done, it goes into the bank.'); }
  s.wish = null; s.bank = true; if (game) s.forGame = true; s.touched = true; const name = s.name, id = s.id ??= slug(name), n = nth(), script = s.script, m = { name, size: s.model.size, parts: s.model.parts.length, talk: s.talk.slice(), script };
  store(); reply(game ? `${name} is in the bank, and marked for the game.` : `${name} is in the bank.`); send(id, name, n, game);
  if (!sample) return; try { const { text } = await sample(cardPrompt(m), { cache: false, modelTier: 'default' }), c = readCard(text); if (!c) return; if (s.id === id) { s.card = c; saveLocal(); } writing = writing.then(() => db.doc(`models/${id}`).update({ card: c })).catch(() => {}); } catch { /* the filing writes the card then */ }
}
/** Tells Claude in the project to file it in the repo. That needs a click, so a spoken wish may leave a button. */
async function send(id, name, n, game) {
  if (!comments) return; const t = `Bank: please file "${name}" (models/${id}, version ${n}) in the model bank${game ? ' and put it on the list for the game' : ''}.`;
  try { if (await comments.canSendToClaude() !== 'available') return; const r = await comments.sendToClaude(letter ? { threadId: letter, text: t } : { anchor: await comments.anchorFor($('#keep')), text: t }); letter = r.threadId; note('Claude in the project is filing it.'); } catch (e) { if (!['forbidden', 'not_granted', 'capability_disabled'].includes(e?.code)) { letter = null; offer('Send it to the project now', () => send(id, name, n, game)); } }
}
let kept = [];
async function openMade([name, file], forGame) { const r = await fetch(new URL(`../models/${file}.txt`, import.meta.url)); if (!r.ok) return note('That model did not load.'); await openKept({ id: null, name, script: await r.text(), forGame }); if (forGame && s.name === name && s.model) bank(true); }
const made = () => !own.made.length ? [] : [el('h3', { textContent: 'Come with the bench' }), ...own.made.map((m) => {
  const img = el('img', { src: new URL(`../models/${m[1]}.jpg`, import.meta.url).href, alt: '' }), pic = el('button', { type: 'button', ariaLabel: `Open ${m[0]}` }, img), open = el('button', { type: 'button', textContent: 'Open' }), game = el('button', { type: 'button', textContent: 'Use in the game', hidden: !db });
  pic.onclick = open.onclick = () => openMade(m, false); game.onclick = () => openMade(m, true); return el('div', { className: 'card' }, pic, el('div', {}, el('b', { textContent: m[0] })), el('div', {}, open, game));
})];
function shelf() {
  const box = $('#models'), fresh = el('button', { type: 'button', textContent: 'Start something new' }); fresh.onclick = () => { if (s.busy) return note('Claude is still working on this one.'); begin(); $('#text').focus(); };
  box.replaceChildren(fresh, ...(kept.length ? kept.map((d) => {
    const pic = el('button', { type: 'button', ariaLabel: `Open ${d.name}` }, ...(/^data:image\/jpeg;/.test(d.thumb ?? '') ? [el('img', { src: d.thumb, alt: '' })] : [])), open = el('button', { type: 'button', textContent: 'Open', disabled: d.id === s.id }), bk = el('button', { type: 'button', textContent: d.bank ? 'In the bank' : 'Save to bank', ariaPressed: String(!!d.bank), hidden: !own.bank }), game = el('button', { type: 'button', textContent: d.forGame ? 'For the game' : 'Use in the game', ariaPressed: String(!!d.forGame), hidden: !own.bank });
    pic.onclick = open.onclick = () => openKept(d); game.onclick = () => { const on = !d.forGame; if (d.id === s.id) { s.forGame = on; if (on) s.bank = true; keepButton(); saveLocal(); } if (on) send(d.id, d.name, d.version, true); db.doc(`models/${d.id}`).update({ forGame: on, ...(on ? { bank: true } : {}) }).catch(() => note('That was not saved.')); };
    bk.onclick = () => { const on = !d.bank; if (d.id === s.id) { s.bank = on; keepButton(); saveLocal(); } db.doc(`models/${d.id}`).update({ bank: on }).catch(() => note('That was not saved.')); if (on) send(d.id, d.name, d.version, false); };
    return el('div', { className: 'card' }, pic, el('div', {}, el('b', { textContent: d.name }), el('div', { className: 'dim', textContent: d.card?.about ?? `${new Date(d.updated).toLocaleDateString()} · version ${d.version}` })), el('div', {}, open, bk, game));
  }) : [el('p', { textContent: db ? 'Models you make are kept here.' : 'Models can’t be kept in this view. Export them, or copy the code.' })]), ...made());
}
async function openKept(d) { if (s.busy) return note('Claude is still working on this one.'); s.busy = {}; busy('Building'); const r = await make(d.script); busy(null); s.busy = null; if (!r.model) return note('This model no longer builds. Its code is under Code.'); Object.assign(s, { id: d.id, name: d.name, script: d.script, versions: [], now: -1, base: 0, talk: [], forGame: !!d.forGame, bank: !!d.bank, card: d.card ?? null, wish: null, doing: null, touched: false }); $('#log').replaceChildren(); line('claude', `Here is the ${d.name.toLowerCase()}. What shall I change?`); put(r.model); s.versions = []; keep('', ''); s.touched = true; s.now = 0; shelf(); await refilm(d); keepButton(); if (s.where === 'engine') intoEngine(); }
/** A version that Claude in the project made of the model on the table comes onto the table by itself. */
let taken = 0;      // each such version comes once, so going back to an older one stays possible
async function arrived() {
  const d = kept.find((x) => x.id === s.id); if (!d || d.from !== 'project' || d.updated === taken || d.script === s.script || s.busy || s.doing || !checkpoint.on) return;
  const talk = s.talk, log = [...$('#log').children]; taken = d.updated; await openKept(d); if (s.script !== d.script) return; s.talk = talk; $('#log').replaceChildren(...log); line('claude', NEWS); saveLocal();
}
const NEWS = 'The new version from the project chat is on the table now. The one before it is still in the strip of versions.';
function begin() { baked = null; stage.model.visible = false; stage.dirty = true; $('#facts').textContent = ''; Object.assign(s, { id: null, model: null, name: 'New model', script: '', versions: [], now: -1, base: 0, talk: [], forGame: false, bank: false, card: null, wish: null, doing: null, touched: false, fresh: true }); keepButton(); film(); choose(null); saveLocal(); $('#title').textContent = 'New model'; $('#log').replaceChildren(); line('claude', 'What shall we make?'); if (s.where === 'engine') where('bench'); }

// ---------- one turn with Claude
const ORDERS = [
  [/^(please )?(go back|undo( that)?|back one|one back|the one before)\.?$/i, () => back(s.now - 1)], [/^(stop|never ?mind|cancel( that)?|wait stop)\.?$/i, () => halt()],
  [/^(show (it|me|this) |put (it|this) )?in (our|the) (game )?engine\.?$/i, () => where('engine')], [/^(show (it|me) |go )?(back )?(on|to) the bench\.?$/i, () => where('bench')],
  [/^(candle ?light|(\w+ (it|me|this) )?(by|in) candle ?light)\.?$/i, () => mood('candle')], [/^((\w+ (it|me|this) )?((by|in) )?day ?light)\.?$/i, () => mood('day')], [/^((\w+ (it|me|this) )?(at night|(by |in )?moon ?light))\.?$/i, () => mood('night')],
  [/^((make|show) it )?(dithered|dither( it)?|like an old (horror )?game)\.?$/i, () => look('dithered')], [/^((make|show) it )?(in )?(two inks|two colou?rs|black and white)\.?$/i, () => look('inks')], [/^((the )?full look|normal look|no dither(ing)?)\.?$/i, () => look('full')],
  [/^(turn|spin|rotate) (it|the model)( around)?\.?$/i, () => { stage.turn.autoRotate = true; }], [/^hang up\.?$/i, () => voice.end()],
];
function hear(text) {
  text = text.trim(); if (!text) return; const w = wants(text, own.game); if (w) { line('you', text); return bank(w === 'game'); } const order = ORDERS.find(([r]) => r.test(text)); if (order) { line('you', text); return order[1](); }
  if (s.busy) { s.queue.push(text); line('you', text); saveLocal(); return; }
  line('you', text); turn(text);
}
function halt() { s.queue = []; s.wish = null; s.busy?.stop?.abort(); voice.hush(); }

async function ask(job, pictures, onSay, had) {
  if (had?.whole) return read(had.text);      // it had finished writing before the page went away
  const stop = s.busy.stop, input = [{ role: 'user', content: prompt(job) }]; let said = !!(had && read(had.text).say), from = performance.now(), status = line('work', 'Thinking');
  const GO = 'Your answer was cut off. Go on exactly where it stops, with the next character, without repeating anything and without a remark.', then = (part) => [...input, { role: 'assistant', content: part }, { role: 'user', content: GO }];
  const grow = (text) => { if (s.doing) { s.doing.had = { text }; checkpoint.save(); } const r = read(text); if (r.say && !said) { said = true; onSay(r.say); $('#log').append(status); } const n = text.split('\n').length; status.textContent = r.script || r.edits.length || /<edit>/.test(text) ? `Writing the model, line ${n}` : 'Thinking'; };
  const beat = setInterval(() => { if (status.textContent.startsWith('Thinking')) status.textContent = `Thinking, ${Math.round((performance.now() - from) / 1000)} s`; }, 1000);
  const opts = { cache: false, modelTier: job.light || job.quick ? 'default' : 'complex', effort: 'low', signal: stop.signal, ...(pictures.length && images ? { images: pictures } : {}) };
  const t = { at: Date.now(), kind: job.error ? 'repair' : job.check ? 'check' : job.first ? 'new' : 'change', light: !!job.light, quick: !!job.quick, from: had?.text?.length ?? 0, pictures: pictures.length }, seen = () => { if (document.hidden) t.hidden = true; }; seen(); document.addEventListener('visibilitychange', seen); s.trace.push(t);
  try {
    const start = had?.text ?? ''; let r = await sample(start.trim() ? then(start) : input, { ...opts, onText: ({ text }) => { if (text && text !== 'Thinking...') { t.first ??= Math.round((performance.now() - from) / 1000); grow(start + text); } } }), text = start + r.text;
    for (let i = 0; r.truncated && i < 2; i++) { const part = text; r = await sample(then(part), { ...opts, onText: ({ text: t }) => { if (t && t !== 'Thinking...') grow(part + t); } }); text = part + r.text; }
    if (s.doing) { s.doing.had = { text, whole: true }; saveLocal(); } const out = read(text); if (out.say && !said) onSay(out.say); t.code = 'ok'; return out;
  } catch (e) { t.code = e?.code ?? e?.name ?? 'unknown'; t.why = String(e?.message ?? '').slice(0, 200); throw e; } finally { t.secs = Math.round((performance.now() - from) / 1000); t.wrote = s.doing?.had?.text?.length ?? 0; document.removeEventListener('visibilitychange', seen); clearInterval(beat); status.remove(); }
}
const blob = (url) => { const [h, b] = url.split(','), raw = atob(b), a = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) a[i] = raw.charCodeAt(i); return new Blob([a], { type: /:(.*?);/.exec(h)[1] }); };
const REASON = { empty_completion: 'Claude thought twice and wrote nothing. Ask for one part of it first, or press the button to try once more.', not_granted: 'This page may not ask Claude yet. Send it once more and allow it.', rate_limited: 'Your Claude limit is reached for now. The model is safe; go on later.', aborted: null, cancelled: null, upstream_error: 'The connection to Claude dropped again. Nothing is lost; press the button to go on from here.', session_expired: 'You are signed out of Claude. Sign in again, then press the button.', image_rejected: 'Claude could not take that picture. Remove it or choose another one.', images_unavailable: 'This view can’t show Claude pictures. Remove the picture and say it in words, or open the page on claude.ai.', refused: 'Claude declined that one. Say it another way.', prompt_too_large: 'That was too much text for one request. Start a new model or say less at a time.' };
const DROPPED = (e) => !!e && (e.code === 'upstream_error' || (e.code && e.code !== 'told' && !(e.code in REASON) && !/invalid|disabled|declared|removed|unavailable|overflow|transform/.test(e.code)));
/** After a drop: a moment's pause, and on a phone until the page is in front and online again. */
async function rested(ms) {
  const signal = s.busy.stop.signal, ready = () => !document.hidden && navigator.onLine !== false; busy(ready() ? 'Connecting to Claude again' : 'Waiting until you are back');
  await new Promise((ok) => setTimeout(ok, ms)); const until = Date.now() + 20000; while (!ready() && !signal.aborted && Date.now() < until) await new Promise((ok) => setTimeout(ok, 500)); busy(null); if (signal.aborted) throw { code: 'cancelled' };
}
let lamp = null; const awake = async (on) => { try { if (on) lamp ??= await navigator.wakeLock?.request('screen'); else { await lamp?.release(); lamp = null; } } catch { lamp = null; } };      // a sleeping phone cuts the answer off
document.addEventListener('visibilitychange', () => { if (!document.hidden && s.busy) { lamp = null; awake(true); } });

/** again: a step from a checkpoint, which goes on where it stopped. */
async function turn(text, again) {
  if (again && s.queue.length && !again.job.check && !again.job.error && !again.had) { text = [text, ...s.queue.splice(0)].join('. '); again = { ...again, text, job: { ...again.job, ask: text } }; }      // what they added while it was stuck belongs to it
  if (!sample) { line('bad', own.alone); return; }
  s.busy = { stop: new AbortController() }; awake(true); $('#stop').hidden = false; let mends = 0, born = null, fresh = s.fresh || !s.model; let said = '', script = fresh ? '' : s.script, model = fresh ? null : s.model, wrong = null, changed = false, checks = 0, repairs = 0, first = 0, had = null, left = null;
  const speak = (t) => { said = said ? `${said} ${t}` : t; if (s.doing) s.doing.said = said; line('claude', t); voice.say(t); }, extra = s.reference && images ? [s.reference.blob] : [];
  if (s.reference && !images) line('bad', REASON.images_unavailable); else if (s.reference?.fresh) line('work', 'Claude gets your picture with this'); if (s.reference) s.reference.fresh = false;
  const see = (m) => (images ? [blob(stage.sheet(VIEWS(s.picked ?? finest(m)), 512))] : []);
  try {
    const other = fresh || anew(text), bare = other && !fresh; if (bare) script = '';      // something new: the model on the table would only be in the way
    let job = { ask: text, first: other, whole: !other && whole(text), ...lessons(kept, text, s.id), script, name: s.name, picked: s.picked, talk: s.talk.slice(-10), facts: model && !bare && measured(model), hasPicture: !!model && !bare && images, hasReference: !!extra.length && images }, pictures = [...(model && !bare ? see(model) : []), ...extra];
    if (bare) Object.assign(job, { name: null, picked: null });
    if (again && !(bare && !again.job.error && !again.job.check && !again.had && !again.job.first)) { ({ job, said, changed, checks, fresh, had = null, born = null } = again); repairs = again.repairs ?? 0; script = again.script; first = again.round; model = job.script && !job.error ? s.model : model; job = { ...job, hasReference: !!extra.length && !job.error }; pictures = job.error ? [] : [...(job.hasPicture && s.model ? see(s.model) : []), ...extra]; }
    for (let round = first; round < 9; round++) {
      s.doing = { text, round, job, said, changed, checks, repairs, fresh, script, had, born }; saveLocal();
      busy(job.error ? 'Claude repairs its script' : job.check ? 'Claude looks at its work' : null);
      const tell = (t) => { if (job.check && /^fine\W*$/i.test(t)) return; if (!job.error) speak(t); }; let a;
      for (;;) try { a = await ask(job, pictures, tell, had); break; } catch (e) {
        if (DROPPED(e) && mends < 2 && (s.doing.had?.text || !job.quick)) {      // the line dropped: from the last word on, or, when nothing had come yet, with a shorter request
          mends++; had = s.doing.had?.text ? { text: s.doing.had.text } : null; if (had && /<\/script>\s*$/.test(had.text)) had.whole = true;
          if (!had) { job = { ...job, quick: true }; s.doing.job = job; } saveLocal(); line('work', had ? 'The connection dropped. Claude goes on from its last word.' : 'The connection dropped while Claude was thinking. It tries again, writing sooner.'); await rested(mends * 2500); continue;
        }
        if (e?.code !== 'empty_completion' || had?.text) throw e;      // it thought until its space was used up: once more, with less to do
        if (job.check) a = read('<say>fine</say>');
        else if (!job.quick) { job = { ...job, quick: true }; s.doing.job = job; saveLocal(); line('work', 'Claude thought too long and wrote nothing. It tries again and writes at once.'); continue; }      // the same ambition, on the tier that thinks less
        else if (!job.light) { job = { ...job, light: true, like: null, techniques: '', hasPicture: false }; pictures = job.hasReference ? extra : []; s.doing.job = job; saveLocal(); line('work', 'Again nothing. Claude takes a smaller step.'); continue; }
        else throw e;
        break;
      }
      had = null; let next = null; if (a.keep) s.wish = a.keep;
      if (a.name && a.script && !job.error && !job.check && !fresh) { fresh = true; born = { other: true }; }      // something else entirely: a model of its own, but only once it is there
      if (a.name && fresh) born = { ...born, name: a.name };
      try { next = a.script ?? (a.edits.length ? apply(script, a.edits) : null); } catch (e) { wrong = { text: e.message }; }
      if (!next && !wrong) { if (job.error) { line('bad', 'Claude could not repair it. Say it another way, or try again.'); } break; }
      let lame = null; if (next) { script = next; wrong = null; busy('Building'); const r = await make(script); busy(null); if (r.wrong) wrong = r.wrong; else { model = r.model; changed = true; if (born?.other) { Object.assign(s, { id: null, versions: [], now: -1, base: 0, forGame: false, bank: false, card: null }); choose(null); } if (born) s.name = born.name ?? s.name; born = null; s.script = script; s.fresh = false; put(model, !fresh || checks > 0); if (model.skipped?.length) { const [one, ...more] = model.skipped; lame = { ...one, more, partial: true }; } } }
      if (s.busy.stop.signal.aborted) break; const t = s.trace.at(-1); if (t && (wrong || lame)) t.err = `${(wrong ?? lame).line ?? '?'}: ${(wrong ?? lame).text}`.slice(0, 300);
      if (wrong || lame) {
        const fault = wrong ?? lame; wrong = null; s.failed = { script, error: fault };
        if (++repairs > 3) { if (fault.partial) line('work', 'Some parts could not be made and are left out.'); else { line('bad', s.model && !fresh ? `The change did not run, so you still see the version before it. (${fault.text.split('\n').pop()})` : `The script still stops: ${fault.text.split('\n').pop()}`); break; } }
        else { job = { ask: text, script, name: born?.name ?? s.name, error: fault, facts: null }; pictures = []; continue; }
      } else repairs = 0;
      // it looks at what it made: twice for a new model, once after a larger change, not after a small one
      const large = fresh || a.script; if (checks >= (fresh ? 2 : large ? 1 : 0) || !images) { if (model.floating.length && checks < 1 && !large) { checks++; job = { ask: text, script, name: s.name, check: true, facts: measured(model), hasPicture: images }; pictures = see(model); continue; } break; }
      checks++; s.touched = true; keep(checks === 1 ? text : 'Claude’s own correction', said); job = { ask: text, script, name: s.name, check: true, grow: fresh || !!a.script, facts: measured(model), hasPicture: true, hasReference: !!extra.length }; pictures = [...see(model), ...extra];
    }
  } catch (e) { const code = e?.code ?? (e?.name === 'AbortError' ? 'aborted' : null), why = code === 'told' ? `Claude Code says: ${e.message}` : code in REASON ? REASON[code] : `Claude’s answer broke off (${code ?? e?.message ?? 'no reason given'}). Send it again.`; if (why) line('bad', why); else line('work', 'Stopped'); if (why) left = s.doing; if (code === 'not_granted' || code === 'rate_limited') s.queue = []; }
  busy(null); if (changed && s.versions[s.now]?.script !== s.script) { s.touched = true; keep(text, said); } else if (changed) { s.touched = true; store(); }
  s.doing = left; if (!left) { s.talk.push({ who: 'you', text }); if (said) s.talk.push({ who: 'claude', text: said }); } saveLocal(); s.busy = null; awake(false); $('#stop').hidden = true; if (changed && s.where === 'engine') intoEngine();
  if (left) offer('Go on where it stopped', () => { if (!s.busy && s.doing === left) turn(left.text, left); }); else if (s.wish) bank(s.wish === 'game');
  if (s.queue.length && !left && !s.busy) turn(s.queue.splice(0).join('. '));
}
/** The part with the most small neighbours is most likely what the model is about. */
function finest(m) { const c = stage.parts.map((p) => ({ n: p.name, s: p.mesh.geometry.boundingSphere })).filter((p) => p.s.radius < stage.radius * .3 && p.s.center.z < stage.middle.z + stage.radius * .1); let best = null, most = -1; for (const p of c.slice(0, 220)) { const k = c.reduce((a, q) => a + (q.s.center.distanceTo(p.s.center) < stage.radius * .22 ? 1 : 0), 0) * (.3 + p.s.radius / stage.radius); if (k > most) { most = k; best = p.n; } } return best; }

// ---------- light, engine, file
function mood(m) { s.mood = m; press($('#mood'), m); stage.setMood(m); if (engine) engine.mood = m; }
const LOOKS = ['full', 'dithered', 'inks'], NAMED = { full: 'Full look', dithered: 'Dithered', inks: 'Two inks' };
function look(v) { s.look = v; $('#look').textContent = NAMED[v]; $('#look').setAttribute('aria-pressed', String(v !== 'full')); stage.setLook(v); if (v !== 'full' && s.where === 'engine') where('bench'); }
$('#look').onclick = () => look(LOOKS[(LOOKS.indexOf(s.look ?? 'full') + 1) % 3]);
async function where(v) { s.where = v; press($('#where'), v); const on = v === 'engine' && !!engine; $('#engine').hidden = !on; $('#stage').hidden = on; stage.off = on; stage.dirty = true; if (on) await intoEngine(); else engine?.stop(); }
async function file(size) { if (baked?.size === size && baked.model === s.model) return baked; const m = s.model, r = await bake({ gl: stage.gl, parts: stage.parts }, { ...m, name: s.name }, { size, tris: m.tris, step: busy }); busy(null); return (baked = { ...r, model: m }); }
let entering = null;
async function intoEngine() {
  if (!s.model) return; const mine = entering = {};
  try { const r = await file(1024); if (mine !== entering || s.where !== 'engine') return; busy('Handing it to the engine'); const [x, y, z] = s.model.size; engine.stop(); await engine.show(r.bytes, { figure: !!s.model.joints?.length, reach: Math.hypot(x, y, z) / 2, high: z }); busy(null); if (s.where === 'engine') engine.start(); } catch (e) { busy(null); console.error(e); note(e.message, 9000); where('bench'); }
}
$('#where').onclick = (e) => { const v = e.target.dataset.v; if (v && v !== s.where) where(v); }; $('#mood').onclick = (e) => e.target.dataset.v && mood(e.target.dataset.v);
$('#keep').onclick = () => { if (s.bank && isFiled()) return panel('models'); bank(false); };
$('#export').onclick = async (e) => {
  if (!s.model) return note('There is no model yet.'); if (s.busy) return note('Claude is still working on this one. Press it again when that is done.'); const b = e.currentTarget; b.disabled = true; s.busy = {};      // nothing may change the model while its file is made
  try { const r = await file(1024); const where = await own.save({ id: () => (s.id ??= slug(s.name)), name: s.name, glb: r.bytes, script: s.script }, downloads); if (!where) return note('This view can’t save files. Open the page on claude.ai.'); saveLocal(); note(`${where}: ${thousands(r.tris)} triangles, ${(r.bytes.length / 1e6).toFixed(1)} MB.`); } catch (x) { console.error(x); note(x?.code ? `It was not saved (${x.code}).` : `The file could not be made: ${x.message}`, 9000); } finally { busy(null); b.disabled = false; s.busy = null; if (s.queue.length) turn(s.queue.splice(0).join('. ')); }
};

// ---------- panels
function panel(name) { const p = $('#panel'), same = !p.hidden && p.dataset.now === name; p.hidden = same || !name; $('#app').classList.toggle('open', !p.hidden); p.dataset.now = name; for (const x of p.querySelectorAll('.page')) x.hidden = x.id !== name; p.querySelector('h2').textContent = { parts: 'Parts', code: 'Code', models: 'Models' }[name] ?? ''; for (const b of $('#tools').querySelectorAll('[data-panel]')) b.setAttribute('aria-pressed', String(!p.hidden && b.dataset.panel === name)); if (name === 'models') shelf(); }
$('#tools').addEventListener('click', (e) => { if (e.target.dataset.panel) panel(e.target.dataset.panel); }); $('#shut').onclick = () => panel($('#panel').dataset.now);
function parts() {
  const by = new Map(); for (const p of s.model.parts) { if (!by.has(p.mat)) by.set(p.mat, []); by.get(p.mat).push(p); } const css = (c) => `rgb(${c.map((v) => Math.round(255 * Math.min(1, v) ** (1 / 2.2))).join(' ')})`;
  $('#parts').replaceChildren(...[...by].flatMap(([m, list]) => { const dot = el('i'); dot.style.background = css(s.model.materials[m].base); return [el('h3', {}, dot, m), ...list.map((p) => { const b = el('button', { type: 'button' }, el('span', { textContent: p.name }), el('small', { textContent: thousands(p.idx.length / 3) })); b.dataset.part = p.name; b.setAttribute('aria-pressed', String(p.name === s.picked)); b.onclick = () => { const on = s.picked !== p.name; choose(on ? p.name : null); if (on) stage.look(p.name); }; return b; })]; }));
}
$('#wires').onchange = (e) => stage.wires(e.target.checked);
$('#run').onclick = async () => { if (s.busy) return note('Claude is still working. Stop it first.'); const code = $('#code textarea').value; if (code === s.script) return; s.busy = {}; busy('Building'); const r = await make(code); busy(null); s.busy = null; if (r.wrong) return note(`${r.wrong.line ? `Line ${r.wrong.line}: ` : ''}${r.wrong.text.split('\n').pop()}`, 12000); s.script = code; s.touched = true; put(r.model, true); keep('Changed by hand', ''); if (s.where === 'engine') intoEngine(); };
$('#code textarea').addEventListener('keydown', (e) => { if (e.key === 'Tab' && !e.shiftKey && !e.altKey) { e.preventDefault(); e.target.setRangeText('    ', e.target.selectionStart, e.target.selectionEnd, 'end'); } if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('#run').click(); } if (e.key === 'Escape') $('#run').focus(); });

// ---------- writing, pictures, the call
const text = $('#text'), fit = () => { text.style.height = 'auto'; text.style.height = `${text.scrollHeight}px`; };
text.addEventListener('input', fit); text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#write').requestSubmit(); } });
$('#write').onsubmit = (e) => { e.preventDefault(); const t = text.value; text.value = ''; fit(); voice.hush(); hear(t.trim() || !s.reference?.fresh ? t : 'Look at the picture I just gave you.'); };
/** Any picture a phone or computer hands over, made small enough for Claude and for the checkpoint. */
async function picture(f) {
  if (!f) return; note('');
  try {
    if (!f.size) throw 0; const raw = new Uint8Array(await f.arrayBuffer()), kind = String.fromCharCode(...raw.slice(0, 12)), heic = /ftyp(hei|hev|mif|msf)/.test(kind);      // some phones give no file type
    const type = /^\xff\xd8/.test(kind) ? 'image/jpeg' : /^\x89PNG/.test(kind) ? 'image/png' : /^GIF8/.test(kind) ? 'image/gif' : /^RIFF.{4}WEBP/s.test(kind) ? 'image/webp' : heic ? 'image/heic' : f.type; if (!type.startsWith('image/')) return note(`“${f.name}” is not a picture.`, 9000);
    const b = new Blob([raw], { type }), pic = await createImageBitmap(b).catch(() => new Promise((ok, no) => { const r = new FileReader(), i = new Image(); i.onload = () => ok(i); i.onerror = () => no(heic ? 'heic' : 'bad'); r.onload = () => { i.src = r.result; }; r.readAsDataURL(b); }));
    const w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height; let url, side = 1024; do { const k = Math.min(1, side / Math.max(w, h)), c = el('canvas', { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }), pen = c.getContext('2d'); pen.fillStyle = '#fff'; pen.fillRect(0, 0, c.width, c.height); pen.drawImage(pic, 0, 0, c.width, c.height); url = c.toDataURL('image/jpeg', .85); side *= .8; } while (url.length > 240000 && side > 300);
    hold(url, true); checkpoint.picture(url);
  } catch (e) { console.error(e); note(e === 'heic' ? 'This browser can’t open iPhone HEIC pictures. Send a screenshot, JPEG or PNG.' : 'That picture can’t be read. Send a screenshot, JPEG or PNG.', 12000); }
}
function hold(url, fresh) { s.reference = url ? { blob: blob(url), fresh } : null; if (url) $('#reference img').src = url; $('#reference').hidden = !url; }
$('#file').onclick = (e) => { e.target.value = ''; }; $('#file').onchange = (e) => picture(e.target.files[0]); $('#reference button').onclick = () => { hold(null); checkpoint.picture(null); };
addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files ?? [])][0]; if (f) { e.preventDefault(); picture(f); } }); addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); picture(e.dataTransfer.files[0]); });

const voice = new Voice({ heard: (t) => hear(t), partial: (t) => { $('#heard').textContent = t; }, notice: (t) => note(t, 9000), step: (t) => busy(t),
  nowhere: (aloud) => {      // no microphone in this window: no dead button, and everything else as before
    const b = $('#call'); b.hidden = !aloud; $('#mute').hidden = true; $('#nomic').hidden = false; text.focus({ preventScroll: true }); const show = () => { b.dataset.state = 'off'; b.classList.toggle('quiet', true); b.setAttribute('aria-pressed', String(!!voice.aloud)); b.querySelector('span').textContent = voice.aloud ? 'Answers are read aloud' : 'Read answers aloud'; };
    b.onclick = () => { voice.aloud = !voice.aloud; if (!voice.aloud) voice.hush(); show(); }; show();
  },
  state: (st) => { const b = $('#call'); if (!$('#nomic').hidden) return; b.dataset.state = st; b.querySelector('span').textContent = { off: 'Call', listening: 'Listening', speaking: 'Speaking', muted: 'Muted' }[st]; b.title = st === 'off' ? '' : 'Hang up'; $('#mute').hidden = st === 'off'; $('#mute').textContent = st === 'muted' ? 'Unmute' : 'Mute'; } });
$('#call').onclick = () => voice.call(); $('#mute').onclick = () => voice.mute(); $('#stop').onclick = () => halt();
$('#view').addEventListener('pointerdown', () => voice.hush());

// ---------- beginning
/** Claude was in the middle of something when the page went away. */
async function goOn(old, asked) {
  s.busy = {}; const free = await checkpoint.free(old, () => busy('Claude is still working in another window')); busy(null);
  if (!free) { s.busy = null; const x = await checkpoint.last(); if (x?.script && x.script !== s.script) { const r = await make(x.script); if (r.model) { Object.assign(s, { id: x.id, name: x.name, script: x.script, talk: x.talk ?? [] }); put(r.model); keep('', ''); s.touched = !!s.id; } } $('#log').replaceChildren(); for (const [who, t] of x?.log ?? []) line(who, t); checkpoint.on = true; return saveLocal(); }
  const d = old.doing, url = d.job.hasReference && await checkpoint.lastPicture(); if (url && !s.reference) hold(url); if (old.picked) choose(old.picked);
  await Promise.race([asked, new Promise((ok) => setTimeout(ok, 15000))]); s.doing = d; s.busy = null; checkpoint.on = true; saveLocal(); const on = () => { if (s.busy || s.doing !== d) return; line('work', 'Going on where it stopped'); turn(d.text, d); };
  if (sample && Date.now() - old.at < 36e5) on(); else { line('claude', 'We were in the middle of something. Shall I go on?'); offer('Go on where it stopped', on); }
}
const ideas = () => { const box = el('div', { className: 'ideas' }); for (const t of own.ideas) { const b = el('button', { type: 'button', textContent: t }); b.onclick = () => { box.remove(); if (t !== own.ideas.at(-1)) s.fresh = true, s.id = null, s.versions = [], s.now = -1, s.base = 0, s.forGame = false; hear(t); }; box.append(b); } $('#log').append(box); };
(async () => {
  const asked = use('sample').then(async (x) => { sample = x; try { images = !!(await x?.limits())?.images; } catch { images = false; } }); use('downloads').then((x) => { downloads = x; }); use('comments').then((x) => { comments = x; }); voice.ready();
  use('db').then((x) => { db = x; checkpoint.haveDb(x); keepButton(); if (!x) return; try { x.collection('bank').onSnapshot((q) => { filed = new Map(q.docs.map((d) => [d.id, d.data()])); keepButton(); }, () => {}); x.collection('models').onSnapshot((q) => { kept = q.docs.map((d) => ({ id: d.id, ...d.data() })).filter((d) => typeof d.script === 'string').sort((a, b) => b.updated - a.updated); if (!$('#panel').hidden && $('#panel').dataset.now === 'models') shelf(); arrived(); }, () => {}); } catch { /* shown as not kept */ } });
  let old = await checkpoint.last(), news = false;
  if (old?.id && !old.doing && checkpoint.store) { const d = await Promise.race([checkpoint.store.doc(`models/${old.id}`).get().catch(() => null), new Promise((ok) => setTimeout(ok, 4000))]), m = d?.exists ? d.data() : null; if (m?.from === 'project') taken = m.updated; if (m?.from === 'project' && typeof m.script === 'string' && m.script !== old.script) { old.script = m.script; news = true; } }
  const nothing = !old?.script; if (old?.log?.length) for (const [who, t] of old.log) line(['you', 'claude', 'bad'].includes(who) ? who : 'work', String(t));
  if (!old?.log?.length || nothing) line('claude', old?.script ? `Here is your ${old.name.toLowerCase()} again. Go on, or say what we make next.` : own.hello);
  if (!old?.script) ideas();
  try {
    const first = old?.script ?? await start(); busy('Loading Python'); s.busy = {}; let r; try { await pyReady; busy('Building the model'); r = await make(first); } finally { s.busy = null; }
    if (r.wrong && old?.script) { r = await make(await start()); old = null; } if (r.wrong) throw Error(r.wrong.text); if (s.queue.length || s.fresh) { /* somebody was quicker */ }
    if (old?.script) { s.id = old.id; s.name = old.name; s.talk = old.talk ?? []; s.trace = old.trace ?? []; s.forGame = !!old.forGame; s.bank = !!old.bank; s.card = old.card ?? null; s.wish = old.wish ?? null; s.script = first; s.fresh = !!old.fresh; if (!s.busy) s.queue.unshift(...(old.queue ?? [])); } else s.script = r.code ?? await start();
    put(r.model); s.touched = false; keep('', ''); s.touched = !!s.id; busy(null); const doc = db && s.id && await db.doc(`models/${s.id}`).get().catch(() => null); if (doc?.exists && doc.data().script === s.script) await refilm({ id: s.id, ...doc.data() });
    if (news) line('claude', NEWS); if (!s.reference) { const url = await checkpoint.lastPicture(); if (url && !s.reference) hold(url, !old?.doing); }
    if (old?.doing) return goOn(old, asked); checkpoint.on = true; saveLocal(); arrived(); if (s.queue.length) turn(s.queue.splice(0).join('. '));
  } catch (e) { console.error(e); busy(null); note(`The bench could not start: ${e.message}. Reload the page; if it stays so, use a current Chrome or Edge.`, 60000); }
})();
Object.assign(globalThis, { bench: { s, stage, engine, voice, hear, file, make } });
