// Which engine this is, and how the one in a game stands to it. One number for all of it (packages, kit, orc, starters,
// guide), and it stands in cli/package.json. Everything else reads it here.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { CLI } from './browser.mjs';
import { program } from './find.mjs';
import { BLOOD } from './tools.mjs';

export const REPO = process.env.ORC_REPO ? path.resolve(process.env.ORC_REPO) : path.join(CLI, '..');
const number = [REPO, path.join(CLI, '..')].map((r) => path.join(r, 'cli/package.json')).find((f) => fs.existsSync(f));
export const VERSION = JSON.parse(fs.readFileSync(number, 'utf8')).version;

/** Git in the engine's own folder: its answer, or null when it says no or isn't on this computer. */
const git = (...args) => { const r = spawnSync(program('git'), ['-C', REPO, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 }); return r.status === 0 ? r.stdout.trim() : null; };
/** Whether the engine's folder is a checkout: not one unpacked from a .zip, also when that lies in somebody else's repository. */
const isRepo = () => { const top = git('rev-parse', '--show-toplevel'); return top !== null && fs.realpathSync.native(top) === fs.realpathSync.native(REPO); };

/** [0, 2, 0] of "0.2.0", or null. No other form is used here: no -beta, no +build. */
export const numbers = (v) => /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(v ?? '')?.slice(1).map(Number) ?? null;
/** Below 0 when a is the older one, 0 when they are the same. */
export const compare = (a, b) => { const [x, y] = [numbers(a), numbers(b)]; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };

/** { version, commit, since, changed, blood }. `since`: commits after the version's tag, null when the tag isn't here.
 *  `changed`: whether files of the engine aren't committed. */
export function engine() {
  const about = { version: VERSION, commit: null, since: null, changed: false, blood: BLOOD };
  if (!isRepo()) return about;
  const since = git('rev-list', '--count', `refs/tags/v${VERSION}..HEAD`);
  return { ...about, commit: git('rev-parse', 'HEAD'), since: since === null ? null : Number(since), changed: !!git('status', '--porcelain') };
}
/** A version with its commit, in a few words. A game's record from before 0.1.0 names no version. */
export const named = ({ version, commit }) => `${version ?? 'from before 0.1.0'}${commit ? ` (commit ${commit.slice(0, 12)})` : ''}`;
/** All of it in one line. */
export function inWords({ version, commit, since, changed, blood }) {
  const more = [commit && `commit ${commit.slice(0, 12)}`, since && `${since} ${since === 1 ? 'commit' : 'commits'} after v${version}`, changed && 'with changes that are not committed', `Blood ${blood}`];
  return `ORC BLOOD ${version} (${more.filter(Boolean).join(', ')})`;
}
/** The way to a newer orc. */
export const newer = () => (isRepo() ? `Bring this orc up to date: git -C "${path.resolve(REPO)}" pull` : 'Fetch the engine\'s repository anew.');

/** Whether the engine in a game is 'older' than this one, 'newer', or 'unknown', by its record in engine/sums.json. The same
 *  commit is 'older', too: whether anything differs shows only when the files are compared. */
export function stands({ version = null, commit = null, changed = false }) {
  if (!version) return 'older';      // records name it since 0.1.0
  if (!numbers(version)) return 'unknown';
  const by = compare(version, VERSION);
  if (by) return by < 0 ? 'older' : 'newer';
  if (!commit || !isRepo()) return 'unknown';
  if (changed && commit === git('rev-parse', 'HEAD')) return 'unknown';      // it had more than that commit
  if (git('merge-base', '--is-ancestor', commit, 'HEAD') !== null) return 'older';
  return git('merge-base', '--is-ancestor', 'HEAD', commit) !== null ? 'newer' : 'unknown';
}

/** CHANGELOG.md as [{ version, head, text, breaks }], the newest first. `version` is null for what is not out yet,
 *  `breaks` what stands under "### Breaks", or ''. */
export function changes(text = null) {
  const file = path.join(REPO, 'CHANGELOG.md');
  return (text ?? (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')).split(/^## /m).slice(1).map((part) => {
    const [head, ...more] = part.split('\n'), body = more.join('\n').trim();
    return { version: /^\d+\.\d+\.\d+(?=\s|$)/.exec(head)?.[0] ?? null, head: head.trim(), text: body, breaks: body.split(/^### /m).find((p) => p.startsWith('Breaks\n'))?.slice(7).trim() ?? '' };
  });
}
/** What a game with this version may not have seen yet. */
export const changesSince = (version, all = changes()) => all.filter((c) => c.text && (c.version === null || !numbers(version) || compare(c.version, version) > 0));
