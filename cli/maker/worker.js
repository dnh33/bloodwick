// Runs the modelling scripts: Python (Pyodide), numpy, the kit and Manifold for cutting and joining solids.
// It has no page and no network: a script only gets what stands in `js` below.
import { loadPyodide } from '../py/pyodide.mjs';
import Manifold from '../lib/manifold.js';

const at = (path) => new URL(path, import.meta.url).href;
const bytes = async (path) => { const r = await fetch(at(path)); if (!r.ok) throw Error(`${path} did not load (${r.status})`); return new Uint8Array(await r.arrayBuffer()); };
// These names are what a page can serve too that lets only some kinds of file through; for orc make the server gives the files as they come.
const say = (step) => postMessage({ step });
let py, solid;

async function open() {
  say('Loading Python');
  const js = { setTimeout: setTimeout.bind(self), clearTimeout: clearTimeout.bind(self), Object, Array, Uint8Array };
  const lock = { info: { abi_version: '2026_0', arch: 'wasm32', platform: 'emscripten_5_0_3', python: '3.14.2' }, packages: {} };
  const [p, numpy, kit, sheets, people, form, m] = await Promise.all([
    loadPyodide({ indexURL: at('../py/'), stdLibURL: at('../py/python_stdlib.wasm'), lockFileContents: JSON.stringify(lock), jsglobals: js, stdout: (t) => postMessage({ print: t }), stderr: () => {} }),
    bytes('../py/numpy.wasm'), bytes('../py/kit.txt'), bytes('../py/sheets.txt'), bytes('../py/people.txt'), bytes('../py/form.glb'), Manifold({ locateFile: () => at('../lib/manifold.wasm') }),
  ]);
  py = p; solid = m; solid.setup();
  say('Loading the modelling kit');
  py.unpackArchive(numpy, 'zip', { extractDir: '/lib/python3.14/site-packages' });
  for (const [name, b] of Object.entries({ 'kit.py': kit, 'sheets.py': sheets, 'people.py': people, 'form.glb': form })) py.FS.writeFile(`/lib/python3.14/site-packages/${name}`, b);
  py.runPython('import kit');
  const k = py.pyimport('kit');
  k._js_extrude = extrude; k._js_bool = bool; k._js_refine = refine;
}

const plain = (x) => (x?.toJs ? x.toJs({ create_proxies: false }) : x);
const f32 = (P) => { const b = P.getBuffer('f32'), r = b.data.slice(); b.release(); return r; };
const u32 = (F) => { const b = F.getBuffer('u32'), r = b.data.slice(); b.release(); return r; };
const give = (m) => {
  const g = m.getMesh(), n = g.numProp, P = new Float32Array(g.vertProperties.length / n * 3);
  for (let i = 0; i < P.length / 3; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = g.vertProperties[i * n + k];
  // corners that were split for their normals are one point again
  const to = Uint32Array.from({ length: P.length / 3 }, (_, i) => i), from = g.mergeFromVert ?? [];
  for (let i = 0; i < from.length; i++) to[from[i]] = g.mergeToVert[i];
  m.delete();
  return py.toPy([P, Uint32Array.from(g.triVerts, (v) => to[v])]);
};
function body(P, F) {
  const mesh = new solid.Mesh({ numProp: 3, vertProperties: f32(P), triVerts: u32(F) });
  mesh.merge();
  let m;
  try { m = new solid.Manifold(mesh); } catch (e) { throw Error(`it is not a closed solid (${e.message ?? e})`); }
  if (m.isEmpty()) throw Error('it is not a closed solid');
  // inside out: turn every face
  if (m.volume() < 0) { const t = mesh.triVerts; for (let i = 0; i < t.length; i += 3) [t[i], t[i + 1]] = [t[i + 1], t[i]]; m.delete(); m = new solid.Manifold(mesh); }
  return m;
}
function extrude(rings, thick) {
  const c = new solid.CrossSection(plain(rings), 'EvenOdd'), m = c.extrude(thick, 0, 0, [1, 1], true);
  c.delete();
  return give(m);
}
function refine(P, F, length, angle) {
  const a = body(P, F), n = a.calculateNormals(angle), b = n.smoothByNormals(), c = b.refineToLength(length);
  a.delete(); n.delete(); b.delete();
  return give(c);
}
function bool(op, P, F, P2, F2) {
  const a = body(P, F);
  let b;
  try { b = body(P2, F2); } catch (e) { a.delete(); throw e; }
  const m = a[op](b);
  a.delete(); b.delete();
  return give(m);
}

const ready = open().then(() => postMessage({ ready: true }), (e) => postMessage({ dead: String(e.message ?? e) }));

onmessage = async ({ data: { id, code, side } }) => {
  await ready;
  const from = performance.now();
  let out;
  try {
    out = py.pyimport('kit')._run(code, side ?? 0);
    const r = out.toJs({ dict_converter: Object.fromEntries });
    out.destroy(); if (r.wrong) return postMessage({ id, wrong: r.wrong, all: r.all });
    const send = [];
    const own = (u8, T) => { const c = u8.slice().buffer; send.push(c); return new T(c); };
    if (r.sheet) { for (const k of Object.keys(r.sheet.pictures)) r.sheet.pictures[k] = own(r.sheet.pictures[k], Uint8Array); return postMessage({ id, model: r, ms: performance.now() - from }, send); }
    r.parts = r.parts.map((p) => ({ name: p.name, mat: p.mat, joint: p.joint ?? null, closed: p.closed, pos: own(p.pos, Float32Array), nor: own(p.nor, Float32Array), loc: own(p.loc, Float32Array), idx: own(p.idx, Uint32Array), aux: own(p.aux, Float32Array), mask: own(p.mask, Float32Array), ...(p.light && { light: own(p.light, Uint32Array) }), ...(p.hang && { hang: { ids: own(p.hang.ids, Uint8Array), w: own(p.hang.w, Float32Array) } }), ...(p.near && { near: own(p.near, Float32Array) }), ...(p.strand && { strand: own(p.strand, Float32Array) }), ...(p.pic && { pic: own(p.pic, Float32Array) }) }));
    for (const m of Object.values(r.materials)) if (m.pic) m.pic = { ...m.pic, rgba: own(m.pic.rgba, Uint8Array), more: own(m.pic.more, Uint8Array) };
    if (r.skin) r.skin = { P: own(r.skin.P, Float32Array), ids: own(r.skin.ids, Uint8Array), w: own(r.skin.w, Float32Array) };
    postMessage({ id, model: r, ms: performance.now() - from }, send);
  } catch (e) { postMessage({ id, wrong: brief(String(e.message ?? e)) }); }
};

/** The last lines of a Python error, and which line of the script it was. */
function brief(text) {
  const lines = text.trim().split('\n'), last = lines.findLastIndex((l) => /^\w[\w.]*(Error|Exception|Interrupt|Warning)?\b.*:/.test(l) || /^\w+Error$/.test(l));
  const where = [...text.matchAll(/File "model\.py", line (\d+)/g)].pop()?.[1];
  const inKit = [...text.matchAll(/File "[^"]*(?:kit|people)\.py", line \d+, in (\w+)/g)].pop()?.[1];
  return { text: lines.slice(last < 0 ? -1 : last).join('\n').slice(0, 900), line: where ? +where : null, inside: inKit && !inKit.startsWith('_') ? inKit : null };
}
