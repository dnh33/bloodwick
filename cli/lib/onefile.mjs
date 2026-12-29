// A finished folder as one .html that needs nothing beside it: the page, its scripts, the game, its assets and the licences.
// It opens by a double click, and inside another page's frame. main.js asks `orcInside` for files and workers.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { filesIn } from './project.mjs';

/** Every such file says so of itself, and only such a one is written over. */
export const SIGN = '<meta name="generator" content="orc publish --one-file">';
const fault = (what) => { throw new Error(`the page can't be put into one file: ${what}. This is a fault of orc, please report it`); };
const replaced = (s, from, to) => { if (s.split(from).length !== 2) fault(`"${from}" stands there ${s.split(from).length - 1} times`); return s.replace(from, () => to); };

/** A script of the page and all that it imports as plain text, each file once and before whoever needs it. */
export function joined(name, read, done = new Set()) {
  if (done.has(name)) return '';
  done.add(name);
  let before = '';
  const code = read(name).replace(/^import \{([^}]+)\} from '\.\/([\w-]+\.js)';$/gm, (_, what, from) => { before += joined(from, read, done); return `const {${what.replace(/ as /g, ': ')}} = files['${from}'];`; });
  const names = [...code.matchAll(/^export (?:async )?(?:const|let|class|function) (\w+)/gm)].map((m) => m[1]), body = code.replace(/^export (?=(?:async )?(?:const|let|class|function) )/gm, '');
  if (/^\s*(?:import|export)\b/m.test(body)) fault(`${name} imports or exports in a way that isn't known here`);
  return `${before}files['${name}'] = (() => {\n${body}\nreturn { ${names.join(', ')} };\n})();\n`;
}
const START = "'use strict';\nconst files = {};\n";
// What ends a script, or hides its end, for whoever reads the page.
const quiet = (s) => s.replace(/<(?=\/script|!--)/gi, '\\x3c');

/** What stands before the page's own scripts: hands out files and workers from inside. */
const inside = (workers) => `const WORKERS = ${JSON.stringify(workers)};
const held = new Map([...document.querySelectorAll('script[data-file]')].map((e) => [e.dataset.file, e]));
globalThis.orcInside = {
  async get(address) {
    const e = held.get(decodeURIComponent(address));
    if (!e) return new Response(null, { status: 404 });
    const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(e.textContent) : Uint8Array.from(atob(e.textContent), (c) => c.charCodeAt(0));
    return new Response(e.dataset.packed === undefined ? bytes : new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
  },
  worker: (name) => new Worker(URL.createObjectURL(new Blob([WORKERS[name]], { type: 'text/javascript' }))),
};
`;

/** `folder`: what orc publish wrote. Gives the whole page as text. */
export function oneFile(folder) {
  const bytes = (f) => fs.readFileSync(path.join(folder, f)), read = (f) => bytes(f).toString('utf8'), attribute = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const held = filesIn(folder).filter((f) => f === 'game.wasm' || f.startsWith('assets/')).map((f) => {
    const whole = bytes(f), small = zlib.gzipSync(whole, { level: 9 }), packed = small.length < whole.length * 0.95;
    return `<script type="text/plain" data-file="${attribute(f)}"${packed ? ' data-packed' : ''}>${(packed ? small : whole).toString('base64')}</script>`;
  });
  const workers = Object.fromEntries(['worker', 'sound-worker'].map((n) => [n, START + joined(`${n}.js`, read)]));
  const licences = /<h1>[\s\S]*(?=<\/html>)/.exec(read('licences.html'))?.[0] ?? fault('the page of licences has no beginning');
  let page = read('index.html');
  page = replaced(page, '<link rel="license" href="licences.html">', `${SIGN}\n<link rel="license" href="#licences">`);
  // here nothing can get lost on the way
  page = replaced(page, '<script src="lost.js"></script>\n', '').replace(/<div id="late">.*?<\/div>\n/, '');
  page = replaced(page, 'url(letters.ttf)', `url(data:font/ttf;base64,${bytes('letters.ttf').toString('base64')})`);
  page = replaced(page, '</style>', `  /* Whose work is in this file: open it with #licences behind its address. */
  #licences { display: none; }
  #licences:target, #licences:has(:target) { display: block; position: fixed; inset: 0; overflow: auto; z-index: 9; padding: 24px 16px; background: #111; color: #ddd; font: 16px/1.5 system-ui, sans-serif; }
  #licences a { color: #9cf; }
  #licences pre { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; }
</style>`);
  const back = replaced(licences, '<a href="./">', '<a href="#">');
  return replaced(page, '<script type="module" src="main.js"></script>', `<section id="licences">\n${back.trim()}\n</section>\n${held.join('\n')}\n<script type="module">\n${quiet(START + inside(workers) + joined('main.js', read))}</script>`);
}
