// What Blood keeps between two builds. It makes a store of 80 to 330 MB for each folder it works in and never removes one,
// also not when the folder is gone; its own limit, BLOOD_CACHE_MAX_GB, only counts what all folders share. So the ceiling
// is here: after a build, the stores of folders that are gone and then those not used for longest go, until it is kept.
//
// Only stores that orc had made ever go. Blood used without orc has its cache elsewhere (~/.cache/blood), and orc never
// looks there. And should somebody's own Blood work in this one, or a link lead from here to another, then what has no note
// in made/ is not counted and not touched.
//
// All games of a computer share the cache, and several orc commands run at once. Beside the cache lies a folder for that:
//   running/   a mark for each Blood that works, written before it begins, with its folder
//   going/     a note for each store that is about to go, written before anybody looks at the marks
//   made/      a note for each folder that orc ever ran Blood in
//   gone/      stores on their way out. They are moved here first, so nobody ever meets half a store
//   stores/    how large each store was when somebody last looked, and when it was last used
// Whoever builds writes its mark and then looks for notes; whoever tidies writes its note and then looks for marks. So of
// two that come at the same moment at least one sees the other.
//
// On Windows nobody may move or take away what a program holds open, and a virus scanner opens much for a moment. There
// a store that is held simply stays, and so does all else that can wait for the next tidying: no build fails for it.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { WINDOWS, move, patiently, remove } from './move.mjs';
import { stopped, tell } from './say.mjs';
import { bloodEnv } from './tools.mjs';

const GB = 1e9, MINUTE = 60e3;
export const LIMIT = 5;                        // GB: some thirty games, and little enough for a laptop
const RESTS = 10 * MINUTE;                     // a store that changed so lately stays: an older orc leaves no mark
const HOURS = 6 * 60 * MINUTE;                 // a mark older than that is nobody's: its number may belong to another program by now
const PATIENCE = 3000;                         // a build doesn't wait longer than this for tidying; the next one goes on with it
const here = (cache) => cache ?? bloodEnv().BLOOD_CACHE_DIR, beside = (cache, ...more) => path.join(`${cache}.orc`, ...more);
const list = (folder) => { try { return fs.readdirSync(folder); } catch (e) { if (['ENOENT', 'ENOTDIR'].includes(e.code)) return []; throw e; } };
const real = (folder) => { try { return fs.realpathSync.native(folder); } catch { return path.resolve(folder); } };
const within = (a, b) => a === b || a.startsWith(b.endsWith(path.sep) ? b : b + path.sep);
/** Whether a folder is surely not there. One that may not be looked at is. */
const missing = (folder) => { try { return !fs.lstatSync(folder, { throwIfNoEntry: false }); } catch { return false; } };
const lives = (pid) => { if (!(Number.isInteger(pid) && pid > 0)) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const BRIEFLY = { patience: 500 };             // how long Windows is asked again for a mark or a note
/** Whether Windows refuses because somebody has it open. Elsewhere that never happens, and an error is an error. */
const held = (e) => WINDOWS && ['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY'].includes(e.code);
/** Takes away what may also stay until the next tidying. Asks Windows only once. */
const drop = (at) => { try { fs.rmSync(at, { recursive: true, force: true, maxRetries: WINDOWS ? 0 : 3 }); } catch (e) { if (!held(e)) throw e; } };
let count = 0;
/** Writes a file so that nobody reads half of it. */
const put = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const next = path.join(path.dirname(file), `.${process.pid}-${++count}`);
  fs.writeFileSync(next, text);
  try { patiently(() => fs.renameSync(next, file), BRIEFLY); } catch (e) { drop(next); throw e; }
};

/** One's own limit for all one's shells: a number of GB, or off, in one line. ORC_CACHE_GB wins over it. */
const SETTING = path.join(os.homedir(), '.config/orc-blood/cache-gb');
/** What it says. The older PowerShell writes UTF-16 with >, and an "off" in it has to count, too. */
const setting = (file) => { const b = fs.readFileSync(file); return b.toString(b[0] === 0xff && b[1] === 0xfe ? 'utf16le' : 'utf8').trim(); };
/** GB that Blood's cache may take; Infinity for 0 or off. A file that says nothing sensible doesn't count. */
export function limitOf(text = process.env.ORC_CACHE_GB, file = SETTING) {
  if (!text) try { return limitOf(setting(file) || String(LIMIT)); } catch { return LIMIT; }
  if (/^(0+|off)$/i.test(text)) return Infinity;
  if (!/^\d+(\.\d+)?$/.test(text) || !(Number(text) > 0)) throw stopped(`ORC_CACHE_GB is "${text}", and that is no size`, `Give it a number of GB, such as ${LIMIT}, or off for no limit.`, 'ORC_CACHE_GB');
  return Number(text);
}

const isLink = (at) => fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;
/** Whether the way to the cache leads through a link below ORC_HOME: then it may be somebody else's, and nothing is tidied. */
export const linked = (cache = here()) => isLink(cache) || isLink(path.dirname(cache));
/** The note that orc ran Blood in a folder. */
const noteOf = (folder, cache) => beside(cache, 'made', crypto.createHash('sha256').update(folder).digest('hex').slice(0, 32));
export const isOurs = (folder, cache = here()) => { try { return fs.readFileSync(noteOf(folder, cache), 'utf8') === folder; } catch { return false; } };
/** A folder of the cache, or null when it isn't there or the way to it leads through a link. */
const ownFolder = (cache, name) => { const at = path.join(cache, name); try { return fs.realpathSync.native(at) === path.join(fs.realpathSync.native(cache), name) ? at : null; } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

/** The stores in a cache: [{ key, at, folder }]. Only what is surely one: a real folder with Blood's kind of name and a
 *  note that says which folder it belongs to. Nothing at all when the way there leads through a link. */
export function storesIn(cache = here()) {
  const all = ownFolder(cache, 'v1/ws');
  return !all ? [] : list(all).filter((key) => /^[0-9a-f]{32}$/.test(key)).flatMap((key) => {
    const at = path.join(all, key), note = path.join(at, 'origin');
    try {
      const folder = fs.lstatSync(at).isDirectory() && fs.lstatSync(note).isFile() && JSON.parse(fs.readFileSync(note, 'utf8')).physical_path;
      // With .. in it, it would seem to lie in a folder that it isn't in.
      return typeof folder === 'string' && path.isAbsolute(folder) && path.resolve(folder) === folder ? [{ key, at, folder }] : [];
    } catch { return []; }      // just being made, or taken away by somebody else
  });
}

/** Whether a cache lies where copies can share their blocks: Btrfs, XFS, bcachefs or a Mac's APFS. Blood makes most of a
 *  store as such a copy, and nobody but the file system can say what is shared. So there every size here is the most it
 *  can be. */
export function shares(cache = here()) {
  try { const { type } = fs.statfsSync(cache); return process.platform === 'darwin' || [0x9123683e, 0x58465342, 0xca451a4e].includes(type); } catch { return false; }
}

/** What a folder takes on the disk, counted in full also where it shares blocks with others, and when something in it
 *  last changed. Follows no link. `but`: what is left out. */
function measure(folder, but) {
  let bytes = 0, changed = 0;
  const look = (at) => {
    if (at === but) return;
    let s, inside = [];
    // What may not even be looked at is in use.
    try { s = fs.lstatSync(at, { throwIfNoEntry: false }); if (s?.isDirectory()) inside = list(at); } catch (e) { if (!held(e)) throw e; changed = Date.now(); }
    if (!s) return;
    bytes += (WINDOWS ? Math.ceil(s.size / 512) : s.blocks) * 512;
    changed = Math.max(changed, s.mtimeMs);
    for (const f of inside) look(path.join(at, f));
  };
  look(folder);
  return { bytes, changed };
}

/** The living among the marks or notes: [{ file, folder }]. Those of dead programs are cleared away. `folder` is null for
 *  one that Windows doesn't let anybody read: it may be about any. */
function living(kind, cache) {
  return list(beside(cache, kind)).filter((f) => !f.startsWith('.')).flatMap((f) => {
    const file = beside(cache, kind, f);
    let text, age;
    try { patiently(() => { text = fs.readFileSync(file, 'utf8'); age = Date.now() - fs.statSync(file).mtimeMs; }, BRIEFLY); } catch (e) { if (e.code === 'ENOENT') return []; if (held(e)) return [{ file, folder: null }]; throw e; }
    const [, pids, folder] = /^([\d ]+)\n([^]+)$/.exec(text) ?? [];
    if (pids && age < HOURS && pids.split(' ').some((p) => lives(Number(p)))) return [{ file, folder }];
    drop(file);
    return [];
  });
}

/** Says that Blood is about to work in a folder, and waits while its store is being taken away. Gives { runs(pid), ends() }. */
export async function working(folder, cache = here()) {
  const at = real(folder), file = beside(cache, 'running', `${process.pid}-${++count}`), mark = (...pids) => put(file, `${pids.join(' ')}\n${at}`);
  mark(process.pid);
  // A note that can't be read holds up nobody: a real one is there for a moment only.
  while (living('going', cache).some((n) => n.folder !== null && (within(n.folder, at) || within(at, n.folder)))) await wait(20);
  put(noteOf(at, cache), at);      // after waiting: whoever takes a store away removes its note, too
  // Neither may ever stop a build. Without the second number the first one still holds the store.
  const calmly = (work) => (...a) => { try { work(...a); } catch (e) { tell(`Blood's cache can't be marked: ${e.message}`); } };
  return { runs: calmly((pid) => mark(process.pid, pid)), ends: calmly(() => drop(file)) };
}

/** Takes one store away if nobody works with it. True when it is gone from its place. `insist`: Windows is asked again for
 *  some seconds. Otherwise only once, because a build may be waiting for the note to go. */
function take(store, cache, insist = false) {
  const note = beside(cache, 'going', `${process.pid}-${++count}`), away = beside(cache, 'gone', `${process.pid}-${count}-${store.key}`);
  put(note, `${process.pid}\n${store.folder}`);
  try {
    if (living('running', cache).some((m) => m.folder === null || within(m.folder, store.folder) || within(store.folder, m.folder))) return false;
    fs.mkdirSync(path.dirname(away), { recursive: true });
    try { (insist ? move : fs.renameSync)(store.at, away); } catch (e) {
      if (e.code === 'ENOENT') return true;      // somebody else was quicker
      if (held(e)) return false;
      throw e;
    }
    drop(noteOf(store.folder, cache));
  } finally { remove(note); }      // this one has to go: builds wait for it
  drop(away);
  drop(beside(cache, 'stores', store.key));
  return true;
}
/** What a tidying that was ended halfway left behind. */
function sweep(cache) {
  living('going', cache);
  for (const f of list(beside(cache, 'gone'))) if (!lives(Number(f.split('-')[0]))) drop(beside(cache, 'gone', f));
}

/** How orc's part of the cache stands: { bytes, stores: [{ key, at, folder, bytes, used, gone }], others, whole }. `others`:
 *  how many stores orc didn't make. They are in no number and are never chosen. Sizes come from the last look;
 *  only `anew` (a folder) and what nobody has looked at are measured. `whole` is false when `until` came first. */
export function look({ cache = here(), anew = null, until = Infinity } = {}) {
  // Behind a link nothing is read, measured or written.
  if (linked(cache)) return { bytes: 0, stores: [], others: 0, whole: true };
  const seen = (key, age, work) => {
    const file = beside(cache, 'stores', key);
    if (age > 0) try { const s = JSON.parse(fs.readFileSync(file, 'utf8')); if (Number.isFinite(s.bytes) && Date.now() - s.at < age) return s; } catch { /* nobody looked yet */ }
    if (Date.now() > until) return null;
    // What Blood finds unchanged it doesn't write, so the look after each build counts as use.
    const s = { ...work(), at: Date.now(), ...(age === 0 && { used: Date.now() }) };
    try { put(file, JSON.stringify(s)); } catch (e) { if (!held(e)) throw e; }      // then the next one looks again
    return s;
  };
  const every = storesIn(cache), all = every.filter((s) => isOurs(s.folder, cache)), keys = new Set([...all.map((s) => s.key), 'shared']);
  for (const f of list(beside(cache, 'stores'))) if (!keys.has(f) && !f.startsWith('.')) drop(beside(cache, 'stores', f));
  // Notes for folders where Blood never kept anything, such as after orc blood guide.
  const kept = new Set(every.map((s) => path.basename(noteOf(s.folder, cache))));
  for (const f of list(beside(cache, 'made'))) if (!kept.has(f) && Date.now() - (fs.statSync(beside(cache, 'made', f), { throwIfNoEntry: false })?.mtimeMs ?? Infinity) > 4 * HOURS) drop(beside(cache, 'made', f));
  let whole = true;
  const known = (s) => { if (!s) whole = false; return s ?? { bytes: 0, changed: Date.now() }; };
  const stores = all.map((s) => {
    const mine = anew !== null && within(anew, s.folder), k = known(seen(s.key, mine ? 0 : Infinity, () => measure(s.at)));
    return { ...s, bytes: k.bytes, used: Math.max(k.changed, mine ? Date.now() : k.used ?? 0), gone: missing(s.folder) };
  });
  const shared = known(seen('shared', 60 * MINUTE, () => measure(cache, path.join(cache, 'v1/ws')))).bytes;
  return { bytes: stores.reduce((n, s) => n + s.bytes, shared), stores, others: every.length - all.length, whole };
}

/** Which stores go, in this order: of folders that are gone, then those not used for longest, until the cache is a tenth
 *  below its limit, so that not every build has to tidy. `all`: every store whose folder is gone, also below the limit. */
export function chosen({ bytes, stores }, limit, { keep = null, all = false, rests = RESTS } = {}) {
  const out = [], over = bytes > limit * GB;
  let left = bytes;
  for (const s of [...stores].sort((a, b) => b.gone - a.gone || a.used - b.used)) {
    if ((keep !== null && within(keep, s.folder)) || Date.now() - s.used < rests) continue;
    if (!(over && left > limit * GB * 0.9) && !(all && s.gone)) continue;
    out.push(s);
    left -= s.bytes;
  }
  return out;
}

/** Tidies the cache: { bytes, removed: [{ folder, bytes, gone }] }. `rests`: how long a store must have been left alone. */
export function tidy({ cache = here(), limit = limitOf(), keep = null, all = false, patience = Infinity, rests = RESTS } = {}) {
  const until = Date.now() + patience, removed = [];
  sweep(cache);
  const now = look({ cache, anew: keep, until });
  for (const s of chosen(now, limit, { keep, all, rests })) {
    if (Date.now() > until) break;
    // An older orc may have used it since the last look, and that one leaves no mark.
    if (Date.now() - measure(s.at).changed < rests) continue;
    if (take(s, cache)) removed.push({ folder: s.folder, bytes: s.bytes, gone: s.gone });
  }
  return { bytes: now.bytes - removed.reduce((n, s) => n + s.bytes, 0), removed };
}
export const LESS = 'That is the most it can be: this disk can keep once what is the same in several stores';
export const size = (bytes) => (bytes >= GB ? `${(bytes / GB).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`);
export const inShort = ({ bytes, removed }, limit, shared = shares()) => `tidied Blood's cache: ${removed.length} of its stores removed (${size(removed.reduce((n, s) => n + s.bytes, 0))}), ${removed.filter((s) => s.gone).length} of them for folders that are gone. ${size(bytes)} left${Number.isFinite(limit) ? `, the limit is ${limit} GB (ORC_CACHE_GB)` : ''}${shared ? `. ${LESS}` : ''}`;

/** After a build in `folder`: keeps the cache below its limit. Whatever goes wrong here is said and fails no build. */
export function afterBuild(folder, cache = here()) {
  try {
    const limit = limitOf();
    if (limit === Infinity) return;
    const r = tidy({ cache, limit, keep: real(folder), patience: PATIENCE });
    if (r.removed.length) tell(inShort(r, limit, shares(cache)));
  } catch (e) { tell(`Blood's cache was not tidied: ${e.message}${e.fix ? `. ${e.fix}` : ''}`); }
}

/** Removes a folder that was only made to try something, and what Blood kept for it and for the folders inside it.
 *  Only for whoever made the folder and has nothing running in it any more. */
export function throwAway(folder, cache = here()) {
  if (!fs.lstatSync(folder, { throwIfNoEntry: false })?.isDirectory()) return;
  const at = fs.realpathSync.native(folder), locks = ownFolder(cache, 'v1/locks');
  // The folder goes last: if this is ended halfway, it can be done again.
  for (const s of linked(cache) ? [] : storesIn(cache)) if (within(s.folder, at) && take(s, cache, true) && locks) remove(path.join(locks, `${s.key}.lock`));
  remove(folder);
}
