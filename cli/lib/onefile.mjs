// A finished folder as one .html that needs nothing beside it: the page, its scripts, the game, its assets and the licences.
// It opens by a double click, and inside another page's frame. main.js asks `orcInside` for files and workers.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { filesIn } from './project.mjs';
import { stopped } from './say.mjs';

/** Every such file says so of itself, and only such a one is written over. */
export const SIGN = '<meta name="generator" content="orc publish --one-file">';
const fault = (what) => { throw new Error(`the page can't be put into one file: ${what}. This is a fault of orc, please report it`); };
const replaced = (s, from, to) => { if (s.split(from).length !== 2) fault(`"${from}" stands there ${s.split(from).length - 1} times`); return s.replace(from, () => to); };

const IMPORTS = /^import \{([^}]+)\} from '\.\/([\w-]+\.js)';$/gm;
/** A script of the page and all that it imports as plain text, each file once and before whoever needs it. */
export function joined(name, read, done = new Set(), gives = new Map()) {
  if (done.has(name)) return '';
  done.add(name);
  let before = '';
  const code = read(name).replace(IMPORTS, (_, what, from) => { before += joined(from, read, done, gives); return `const {${what.replace(/ as /g, ': ')}} = files['${from}'];`; });
  // several plain numbers may stand in one line: export const A = 1, B = 1 << 4;
  const names = [...code.matchAll(/^export (?:async )?(?:const|let|class|function) (\w+)(?:( = [\w\s.<]+(?:, \w+ = [\w\s.<]+)+);)?/gm)].flatMap((m) => [m[1], ...(m[2] ?? '').split(',').slice(1).map((n) => n.trim().split(' ')[0])]), body = code.replace(/^export (?=(?:async )?(?:const|let|class|function) )/gm, '');
  if (/^\s*(?:import|export)\b/m.test(body)) fault(`${name} imports or exports in a way that isn't known here`);
  gives.set(name, names);
  for (const [, what, from] of read(name).matchAll(IMPORTS)) for (const n of what.split(',').map((w) => w.trim().split(' as ')[0]).filter(Boolean)) if (!gives.get(from).includes(n)) fault(`${name} takes ${n} from ${from}, which doesn't give it`);
  return `${before}files['${name}'] = (() => {\n${body}\nreturn { ${names.join(', ')} };\n})();\n`;
}
const START = "'use strict';\nconst files = {};\n";
// What ends a script, or hides its end, for whoever reads the page.
const quiet = (s) => s.replace(/<(?=\/script|!--)/gi, '\\x3c');

/** What stands before the page's own scripts: hands out files and workers from inside. */
const inside = (workers) => String.raw`const WORKERS = ${JSON.stringify(workers)};
const held = new Map([...document.querySelectorAll('script[data-file]')].map((e) => [e.dataset.file, e]));
// where the scripts of a page of the game's own say that they are, and the addresses of what lies beside them
const OWN = 'https://inside.invalid/', at = new Map();
globalThis.orcInside = {
  async get(address) {
    const e = held.get(decodeURIComponent(address));
    if (!e) return new Response(null, { status: 404 });
    const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(e.textContent) : Uint8Array.from(atob(e.textContent), (c) => c.charCodeAt(0));
    return new Response(e.dataset.packed === undefined ? bytes : new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
  },
  /** The page of the game's own. What lies beside it, or is named by it, gets an address of its own first, letters and pictures before the styles that name them. */
  async page(named) {
    const KINDS = { css: 'text/css', svg: 'image/svg+xml', html: 'text/html', json: 'application/json', txt: 'text/plain' }, folder = named.slice(0, named.lastIndexOf('/') + 1), all = [...held.keys()].filter((n) => n.startsWith(folder) || held.get(n).dataset.named !== undefined);
    const made = (n, what) => at.set(n, URL.createObjectURL(new Blob([what], { type: KINDS[n.split('.').pop().toLowerCase()] ?? '' })));
    // a page opened by a double click starts no worker and no sound script from a blob, but from an address that holds the script
    const code = async (n) => at.set(n, 'data:text/javascript;charset=utf-8,' + encodeURIComponent(await (await this.get(encodeURIComponent(n))).text()));
    await Promise.all(all.filter((n) => !/\.css$/i.test(n)).map(async (n) => (/\.m?js$/i.test(n) ? code(n) : made(n, await (await this.get(encodeURIComponent(n))).arrayBuffer()))));
    const styles = async (n) => {
      if (at.has(n)) return;
      at.set(n, '');      // one that names itself in a round finds this
      let text = await (await this.get(encodeURIComponent(n))).text();
      const near = (to) => (/^(?:[a-z][\w+.-]*:|#|\/)/i.test(to) ? null : decodeURIComponent(new URL(to, OWN + n).pathname.slice(1)));
      for (const [, to] of text.matchAll(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)/g)) if (held.has(near(to))) await styles(near(to));
      const other = (whole, to) => { const n = near(to); return at.get(n) ? at.get(n) + (/#.*$/.exec(to)?.[0] ?? '') : null; };
      text = text.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")\s]+))\s*\)/g, (whole, a, b, c) => { const to = other(whole, a ?? b ?? c); return to ? 'url("' + to + '")' : whole; });
      text = text.replace(/(@import\s+)(?:"([^"]*)"|'([^']*)')/g, (whole, begins, a, b) => { const to = other(whole, a ?? b); return to ? begins + '"' + to + '"' : whole; });
      made(n, text);
    };
    for (const n of all) if (/\.css$/i.test(n)) await styles(n);
    return import('orc:' + named);
  },
  /** URL and fetch as a script of that page has them: what it finds beside itself is in here. */
  near() {
    const own = (a) => (a.startsWith(OWN) ? decodeURIComponent(new URL(a).pathname.slice(1)) : null);
    return {
      URL: class extends URL { constructor(to, from) { const whole = new URL(to, from).href; super(at.get(own(whole)) || whole); } },
      fetch: (what, how) => {
        const to = String(what?.url ?? what), name = own(to) ?? (held.has(to.replace(/^\.\//, '')) ? to.replace(/^\.\//, '') : null);
        return name === null ? fetch(what, how) : globalThis.orcInside.get(encodeURIComponent(name));
      },
    };
  },
  worker: (name) => new Worker(URL.createObjectURL(new Blob([WORKERS[name]], { type: 'text/javascript' }))),
};
`;

/** The scripts of a page of the game's own, each under a name that the others find it by: { name: address }. `named` is the one that the page begins with. */
export function ownScripts(named, there, read) {
  const out = {}, IMPORT = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(['"])(\.[^'"]+)\2/g;
  const take = (name) => {
    if (`orc:${name}` in out) return;
    out[`orc:${name}`] = '';
    // what stands behind // or between /* and */ imports nothing
    const code = read(name), dead = [...code.matchAll(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm)].map((m) => [m.index, m.index + m[0].length]);
    const text = code.replace(IMPORT, (whole, begins, mark, to, where) => {
      if (dead.some(([a, b]) => where >= a && where < b)) return whole;
      const other = path.posix.join(path.posix.dirname(name), to.replace(/[?#].*$/, ''));
      if (!there.has(other)) throw stopped(`${name} imports ${other}, and that isn't there`, 'Put the file there, or take the line out.');
      take(other);
      return `${begins}${mark}orc:${other}${mark}`;
    }).replace(/\bimport\.meta\.url\b/g, () => `'https://inside.invalid/${encodeURI(name)}'`);
    // on its first line, so that every line keeps its number
    const near = /\bimport\.meta\.url\b|\bfetch\s*\(/.test(code) ? 'const { URL, fetch } = globalThis.orcInside.near(); ' : '';
    out[`orc:${name}`] = `data:text/javascript;base64,${Buffer.from(near + text).toString('base64')}`;
  };
  take(named);
  return out;
}

/** The files outside the page's folder that its scripts and styles name, and that a style among these names in turn. */
export function namedOutside(named, scripts, all, read) {
  const folder = named.slice(0, named.lastIndexOf('/') + 1), out = new Set(), text = (f) => /\.(?:m?js|css)$/i.test(f), left = all.filter((f) => text(f) && (f.startsWith(folder) || `orc:${f}` in scripts));
  const others = all.filter((f) => f.startsWith('assets/') && !f.startsWith(folder) && !(`orc:${f}` in scripts));
  while (left.length) {
    const code = read(left.pop());
    for (const f of others) {
      const last = path.posix.basename(f);
      if (out.has(f) || !(code.includes(last) || code.includes(encodeURIComponent(last)))) continue;
      out.add(f);
      if (text(f)) left.push(f);
    }
  }
  return out;
}

/** `folder`: what orc publish wrote. Gives the whole page as text. */
export function oneFile(folder) {
  const bytes = (f) => fs.readFileSync(path.join(folder, f)), read = (f) => bytes(f).toString('utf8'), attribute = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const all = filesIn(folder), named = /<meta name="orc-page" content="([^"]+)">/.exec(read('index.html'))?.[1], scripts = named ? ownScripts(named, new Set(all), read) : null, outside = named ? namedOutside(named, scripts, all, read) : null;
  const held = all.filter((f) => (f === 'game.wasm' || f.startsWith('assets/')) && !(scripts && `orc:${f}` in scripts)).map((f) => {
    const whole = bytes(f), small = zlib.gzipSync(whole, { level: 9 }), packed = small.length < whole.length * 0.95;
    return `<script type="text/plain" data-file="${attribute(f)}"${packed ? ' data-packed' : ''}${outside?.has(f) ? ' data-named' : ''}>${(packed ? small : whole).toString('base64')}</script>`;
  });
  const workers = Object.fromEntries(['worker', 'sound-worker', 'clock'].map((n) => [n, START + joined(`${n}.js`, read)]));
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
  return replaced(page, '<script type="module" src="main.js"></script>', `<section id="licences">\n${back.trim()}\n</section>\n${held.join('\n')}\n${scripts ? `<script type="importmap">${quiet(JSON.stringify({ imports: scripts }))}</script>\n` : ''}<script type="module">\n${quiet(START + inside(workers) + joined('main.js', read))}</script>`);
}
