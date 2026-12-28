// Work with files that others work with, too, also on Windows. There nobody may move a file or take it away while another
// program has it open, and a virus scanner opens every new one for a moment. One that is just being taken away can't be
// opened either. All of that passes, so it is tried again for a few seconds before it counts as refused.
import fs from 'node:fs';

export const WINDOWS = process.platform === 'win32';
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Does it, and again while Windows refuses. `never` says that waiting is of no use. */
export function patiently(work, { never = () => false, patience = 5000, windows = WINDOWS } = {}) {
  for (const end = Date.now() + patience; ;) try { return work(); } catch (e) {
    if (!windows || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code) || Date.now() >= end || never()) throw e;
    nap(20);
  }
}
/** fs.renameSync. On Windows a folder that is there already is never replaced, however long one waits: that is told at once. */
export const move = (from, to) => patiently(() => fs.renameSync(from, to), { never: () => !fs.existsSync(from) || fs.statSync(to, { throwIfNoEntry: false })?.isDirectory() });
/** Takes away one file, or nothing when there is none. A folder that somebody put in its place stays, and that is an error. */
export const removeFile = (at) => patiently(() => fs.rmSync(at, { force: true }));
/** Takes away a file or a whole folder, or nothing when there is none. Elsewhere Node itself tries again when somebody still writes there. */
export const remove = (at) => patiently(() => fs.rmSync(at, { recursive: true, force: true, maxRetries: WINDOWS ? 0 : 3 }));
