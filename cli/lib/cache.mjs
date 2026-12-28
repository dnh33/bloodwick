// What Blood keeps between two builds. It makes a store of 80 to 330 MB for each folder it works in and never removes one,
// also not when the folder is gone; its own limit, BLOOD_CACHE_MAX_GB, only counts what all folders share.
import fs from 'node:fs';
import path from 'node:path';
import { remove } from './move.mjs';
import { bloodEnv } from './tools.mjs';

/** What is in a folder; nothing when somebody else has just removed it. */
const list = (folder) => { try { return fs.readdirSync(folder); } catch (e) { if (['ENOENT', 'ENOTDIR'].includes(e.code)) return []; throw e; } };
/** A folder of the cache, or null when it isn't there or the way to it leads through a link. */
const ownFolder = (cache, name) => { const at = path.join(cache, name); try { return fs.realpathSync.native(at) === path.join(fs.realpathSync.native(cache), name) ? at : null; } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

/** The stores in a cache: [{ key, at, folder }]. Only what is surely one: a real folder with Blood's kind of name and a
 *  note that says which folder it belongs to. Nothing at all when the way there leads through a link. */
export function storesIn(cache = bloodEnv().BLOOD_CACHE_DIR) {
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

/** Removes a folder that was only made to try something, and what Blood kept for it and for the folders inside it.
 *  Only for whoever made the folder and has nothing running in it any more. */
export function throwAway(folder, cache = bloodEnv().BLOOD_CACHE_DIR) {
  if (!fs.lstatSync(folder, { throwIfNoEntry: false })?.isDirectory()) return;
  const real = fs.realpathSync.native(folder), locks = ownFolder(cache, 'v1/locks');
  // The folder goes last: if this is ended halfway, it can be done again.
  for (const s of storesIn(cache)) {
    if (s.folder !== real && !s.folder.startsWith(real + path.sep)) continue;
    // The note goes last: if this is ended halfway, one still sees whose the rest is.
    for (const f of list(s.at)) if (f !== 'origin') remove(path.join(s.at, f));
    remove(s.at);
    if (locks) remove(path.join(locks, `${s.key}.lock`));
  }
  remove(folder);
}
