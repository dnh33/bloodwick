// The model maker behind `orc make`: cli/maker/ in the browser that orc draws with, and the pinned works it stands on.
// They are fetched at the first `orc make` and lie beside orc's other programs, for only who makes models needs them.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { launch } from './browser.mjs';
import { inLine } from './line.mjs';
import { mayWrite, stopped, tell } from './say.mjs';
import { HOME, fetchPart, wrongWith } from './tools.mjs';

const MAKER = path.join(import.meta.dirname, '../maker');
const npm = (name, version, sha, needs, size) => ({ part: { name: `${name} ${version}`, folder: `maker-${name}-${version}`, needs, size, wanted: (f) => { const at = f.slice(f.indexOf('/') + 1); return needs.includes(at) ? at : null; } }, pin: { url: `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`, sha } });
/** Python and numpy as WebAssembly, solids that are cut and joined, fewer triangles, and the drawing. */
export const WORKS = {
  python: npm('pyodide', '314.0.8', '9a52704e0ae5b07aaacb8e4fed9f1658e8024694a078695ea45ac79dee4cefcb', ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip'], '7 MB'),
  numpy: { part: { name: 'numpy 2.6.0', folder: 'maker-numpy-2.6.0', needs: ['numpy.whl'], size: '6 MB', whole: 'numpy.whl' }, pin: { url: 'https://files.pythonhosted.org/packages/03/bb/0b255999cbec85fd50dbfcbc231f2a4c2ad074e5684621e172ecb3740c42/numpy-2.6.0-cp314-cp314-pyemscripten_2026_0_wasm32.whl', sha: '25d2d483a1f15de63ea4a840f2ba0995bcf6e752a51394d67d3460632022a7fc' } },
  manifold: npm('manifold-3d', '4.0.0', '156cb8f8e693d1b13bf3702618cd17ba0e3779133584d1160d4b3295ef4bfa65', ['manifold.js', 'manifold.wasm', 'LICENSE'], '1 MB'),
  meshoptimizer: npm('meshoptimizer', '1.3.0', '6c3e8d653702333ce392cfa377065a9e38531285b74721d7ceffea53e025252b', ['meshopt_simplifier.js', 'LICENSE.md'], '1 MB'),
  three: npm('three', '0.188.0', '6a831e501974e52888e996ef7f02dd6e4d964e469717f3171249a14049d8b8d9', ['build/three.module.js', 'build/three.core.js', 'examples/jsm/controls/OrbitControls.js', 'LICENSE'], '5 MB'),
};
const folder = (k) => path.join(HOME, WORKS[k].part.folder), missing = () => Object.keys(WORKS).filter((k) => wrongWith(folder(k), WORKS[k].part, WORKS[k].pin.sha));

/** Brings what is missing of them. */
export async function bringMaker() {
  if (!missing().length) return;
  mayWrite(HOME);
  await inLine(HOME, 'orc make', async () => {
    const parts = missing(); if (!parts.length) return;
    tell(`the model maker comes once for all games: ${parts.reduce((n, k) => n + parseInt(WORKS[k].part.size, 10), 0)} MB`);
    const done = await Promise.allSettled(parts.map((k) => fetchPart(folder(k), WORKS[k].part, WORKS[k].pin, tell))), bad = done.find((r) => r.status === 'rejected');
    if (bad) throw bad.reason;
  });
}

// where the page finds each file; its names are those of a page that lets only some kinds of file through
const FILES = {
  'py/pyodide.mjs': ['python', 'pyodide.mjs'], 'py/pyodide.asm.mjs': ['python', 'pyodide.asm.mjs'], 'py/pyodide.asm.wasm': ['python', 'pyodide.asm.wasm'], 'py/python_stdlib.wasm': ['python', 'python_stdlib.zip'], 'py/numpy.wasm': ['numpy', 'numpy.whl'],
  'lib/manifold.js': ['manifold', 'manifold.js'], 'lib/manifold.wasm': ['manifold', 'manifold.wasm'], 'lib/meshopt_simplifier.js': ['meshoptimizer', 'meshopt_simplifier.js'], 'lib/three.module.js': ['three', 'build/three.module.js'], 'lib/three.core.js': ['three', 'build/three.core.js'], 'lib/OrbitControls.js': ['three', 'examples/jsm/controls/OrbitControls.js'],
};
/** What the page and its workers may do, told to the browser with every file, for a worker goes by what came with its own. A model's script is somebody's program:
 *  it gets this server and nothing else, no other address on this computer either, and no way to run JavaScript that it brings along. */
export const rulesOf = (page) => { const map = /<script type="importmap">([^]*?)<\/script>/.exec(fs.readFileSync(page, 'utf8'))[1]; return `default-src 'none'; script-src 'self' 'wasm-unsafe-eval' 'sha256-${crypto.createHash('sha256').update(map).digest('base64')}'; worker-src 'self'; connect-src 'self'; img-src 'self' blob: data:; base-uri 'none'; form-action 'none'; frame-src 'none'`; };
const LARGEST = 200e6;
const KIND = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm' };
/** Which file of this computer an address of the page means, or null. */
export function fileOf(address) {
  const f = address.replace(/^\/+/, '') || 'index.html';
  if (Object.hasOwn(FILES, f)) return path.join(folder(FILES[f][0]), FILES[f][1]);
  if (f === 'index.html') return path.join(MAKER, f);
  if (f === 'py/form.glb') return path.join(MAKER, 'form.glb');
  if (/^py\/(kit|sheets|people)\.txt$/.test(f)) return path.join(MAKER, f.slice(3, -4) + '.py');
  return /^js\/[a-z]+\.js$/.test(f) ? path.join(MAKER, f.slice(3)) : null;
}

/** code: a script for the kit. Gives { bytes, ... }, { pictures: { color, relief, surface }, sheet } for a surface that repeats, or { wrong: [{ text, line, inside, held }] }, every mistake that could be found at once. */
export async function makeModel(code, { name, size, triangles = 0, draft = false, patience = 10 * 60000 }) {
  await bringMaker();
  let made = null; const rules = rulesOf(path.join(MAKER, 'index.html'));
  const server = http.createServer((q, r) => {
    const here = `127.0.0.1:${server.address().port}`, { pathname } = new URL(q.url, 'http://here');
    // another page in somebody's browser can ask this address too, under a name of its own
    if (q.headers.host !== here || (q.headers.origin && q.headers.origin !== `http://${here}`)) { r.writeHead(403).end(); return; }
    if (q.method === 'POST' && pathname === '/made') { const parts = []; let many = 0; q.on('data', (d) => { many += d.length; if (many > LARGEST) q.destroy(); else parts.push(d); }); q.on('end', () => { made = Buffer.concat(parts); r.writeHead(204).end(); }); return; }
    const f = fileOf(pathname); if (!f || !fs.existsSync(f)) { r.writeHead(404).end(); return; }
    r.writeHead(200, { 'content-security-policy': rules, 'x-content-type-options': 'nosniff', 'content-type': KIND[path.extname(pathname)] ?? (pathname === '/' ? 'text/html' : 'application/octet-stream') }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok); });
  let browser, late;
  try {
    browser = await launch();
    const page = await browser.newPage(), home = `http://127.0.0.1:${server.address().port}/`; let dead = null;
    await page.route((u) => !u.href.startsWith(home) && u.protocol !== 'blob:' && u.protocol !== 'data:', (x) => x.abort());
    page.on('pageerror', (e) => { dead ??= e.message; });
    await page.goto(home); await page.waitForFunction('globalThis.make', null, { timeout: 60000 }).catch(() => { throw stopped(`the model maker doesn't start: ${dead ?? 'no answer'}`, 'Please report it.', 'maker'); });
    const said = await Promise.race([
      page.evaluate(([c, o]) => globalThis.make(c, o), [code, { name, size, triangles, draft }]).catch((e) => { throw stopped(`the model could not be made: ${e.message.split('\n')[0].replace(/^page\.evaluate: (Error: )?/, '')}`, 'Try --draft, or a script with fewer or simpler parts.', 'maker'); }),
      new Promise((_, no) => { late = setTimeout(() => no(stopped(`it was not finished after ${patience / 60000} minutes`, 'Use fewer parts, a larger res, or --draft while you look for the shape.', 'maker')), patience); }),
    ]);
    if (said.wrong) return said;
    if (said.sheet) {
      let at = 0; const pictures = Object.fromEntries(Object.entries(said.sizes).map(([k, n]) => [k, made?.subarray(at, at += n)]));
      if (made?.length !== at || Object.values(pictures).some((b) => b.readUInt16BE(0) !== 0xffd8)) throw stopped('what came out are no pictures', 'Please report it with the script.', 'maker');
      return { said: said.said, sheet: said.sheet, pictures };
    }
    // the script could have sent something else in its place
    if (!made || made.length < 20 || made.toString('latin1', 0, 4) !== 'glTF' || made.readUInt32LE(8) !== made.length) throw stopped('what came out is no .glb file', 'Please report it with the script.', 'maker');
    return { ...said, bytes: made };
  } finally { clearTimeout(late); await browser?.close(); server.close(); }
}
