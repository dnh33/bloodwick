// What a test has to do differently on Windows.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { WINDOWS } from '../lib/move.mjs';

export { WINDOWS };
/** An address that `import` takes: on Windows a bare path is none. As text for a program. */
export const importable = (file) => JSON.stringify(pathToFileURL(file).href);
/** A path from `from` with / between its parts. */
export const below = (from, file) => path.relative(from, file).split(path.sep).join('/');

/** Makes a link. There Windows lets everybody link folders, but files only with a special right: false when it refused. */
export function link(to, at) {
  const folder = fs.statSync(to, { throwIfNoEntry: false })?.isDirectory();
  try { fs.symlinkSync(to, at, WINDOWS && folder ? 'junction' : undefined); return true; } catch (e) { if (WINDOWS && !folder && e.code === 'EPERM') return false; throw e; }
}

/** How a program is started that `interrupt` may end: with a console of its own, and no window for it. */
export const APART = { windowsHide: true };
/** Ends a program that was started with APART as somebody at the keyboard would. A signal from another program ends it on
 *  Windows without a word, so this sends Ctrl+Break to its console, and all in it hear that. Ctrl+C can be switched off
 *  there from outside, and whoever runs the tests may have done so. */
export async function interrupt(child, signal = 'SIGINT') {
  if (!WINDOWS) { child.kill(signal); return; }
  const call = (f) => `[DllImport("kernel32.dll")] public static extern bool ${f};`;
  const shell = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$k = Add-Type -PassThru -Namespace Orc -Name Console -MemberDefinition '${['FreeConsole()', 'AttachConsole(uint p)', 'GenerateConsoleCtrlEvent(uint e, uint g)'].map(call).join(' ')}'; [void]$k::FreeConsole(); if (-not $k::AttachConsole(${child.pid})) { exit 3 }; [void]$k::GenerateConsoleCtrlEvent(1, 0)`], { stdio: 'ignore', windowsHide: true });
  if (await new Promise((done) => { shell.on('close', done); }) === 3) throw Error('it has no console, or is over already');      // any other end is that it heard it itself
}
