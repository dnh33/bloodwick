// Which file a program is on Windows. There a bare name is looked for in the folder one stands in before anywhere else, so
// a git.exe that lies in somebody's game would run instead of Git. With its whole path nothing is looked for.
import fs from 'node:fs';
import path from 'node:path';
import { WINDOWS } from './move.mjs';

/** A program that Windows brings itself. */
export const ofWindows = (name, env = process.env) => path.win32.join(env.SystemRoot || 'C:\\Windows', 'System32', `${name}.exe`);
/** What to start for a program of this computer. One that isn't there gets a path where nothing lies: starting it says ENOENT, as elsewhere. */
export function program(name, env = process.env, { windows = WINDOWS, has = (f) => fs.statSync(f, { throwIfNoEntry: false })?.isFile() ?? false } = {}) {
  if (!windows) return name;
  // A folder in quotes may have a ; in its name.
  const folders = ((env.PATH ?? '').match(/(?:"[^"]*"|[^;"])+/g) ?? []).map((d) => d.replaceAll('"', '')).filter((d) => /^([a-z]:)?[\\/]/i.test(d));
  return folders.map((d) => path.win32.join(d, `${name}.exe`)).find(has) ?? ofWindows(name, env);
}
