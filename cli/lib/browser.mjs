// A browser without a window that draws in software, so that a picture needs no screen and no graphics card. It is slow
// and always gives the same picture on the same computer. For looks and errors only, never for speed.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { stopped } from './say.mjs';
import { PARTS, SYSTEMS, folderOf, pins, programOf, systemName, wrong } from './tools.mjs';

export const CLI = path.join(import.meta.dirname, '..');
const FLAGS = ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--force-color-profile=srgb', '--disable-lcd-text',
  // The page itself has to be put together by the same software that draws. Else a canvas with what WebGPU drew stays
  // white (a Mac, where the page would go through Metal), or the browser's graphics process dies (a bare Linux).
  '--use-angle=swiftshader',
  // On Linux that goes through Vulkan, in software too. `--use-angle=vulkan` looks the same on a computer with a driver
  // of its own and dies on a bare one: tests/fresh.sh finds that.
  ...(process.platform === 'linux' ? ['--use-vulkan=swiftshader', '--enable-features=Vulkan', '--disable-vulkan-surface'] : [])];
// For orc speed alone: the real graphics card, and pictures as fast as they come instead of as fast as a screen shows them.
const CARD = ['--mute-audio', '--force-color-profile=srgb', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync',
  ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), ...(process.platform === 'linux' ? ['--enable-unsafe-webgpu', '--use-angle=vulkan', '--enable-features=Vulkan'] : [])];
const ANEW = 'Run: orc doctor --install --again';

/** How to get a library that the browser misses, on this computer. */
export function bringsLibrary(library, has = (f) => fs.existsSync(f)) {
  if (has('/usr/bin/apt-get')) return `Run: sudo "${process.execPath}" "${path.join(folderOf('playwright'), 'cli.js')}" install-deps chromium-headless-shell`;
  if (has('/usr/bin/dnf')) return `Run: dnf provides '*/${library}', and then sudo dnf install with the package it names.`;
  if (has('/usr/bin/pacman')) return `Run: pkgfile ${library} or pacman -F ${library}, and then sudo pacman -S with the package it names.`;
  return `Install the package of your system that has ${library}.`;
}

/** `card`: draw with the real graphics card, for measuring. `ownEnd`: whoever calls it ends the browser itself after Ctrl+C or a kill, and has something to save before. */
export async function launch({ ownEnd = false, card = false } = {}) {
  if (!pins) throw stopped(`orc knows no browser for ${systemName}`, SYSTEMS, 'system');
  for (const part of ['playwright', 'browser']) { const w = wrong(part); if (w) throw stopped(`${PARTS[part].name} ${w}`, 'Run: orc doctor --install', part); }
  let chromium;
  try { ({ chromium } = await import(pathToFileURL(path.join(folderOf('playwright'), 'index.mjs')).href)); } catch (e) { throw stopped(`Playwright can't be read: ${e.message.split('\n')[0]}`, ANEW, 'playwright'); }
  try { return await chromium.launch({ executablePath: programOf('browser'), headless: true, args: card ? CARD : FLAGS, ...(ownEnd && { handleSIGINT: false, handleSIGTERM: false }) }); } catch (e) {
    const library = /error while loading shared libraries: (\S+?):/.exec(e.message)?.[1];
    if (library) throw stopped(`the browser doesn't start: this computer has no ${library}`, bringsLibrary(library), 'browser');
    throw stopped(`the browser doesn't start: ${e.message.split('\n')[0]}`, ANEW, 'browser');
  }
}
