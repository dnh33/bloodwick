// The page that `orc make` opens without a window: one script in, one .glb out. A page with a live view uses the same
// files (worker.js, fine.js, bake.js), so a model comes out the same from both.
import * as THREE from 'three';
import { bake } from './bake.js';
import { ball, geometry, shade } from './fine.js';
import { flat } from './pictures.js';

const python = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const opened = new Promise((ok, no) => { python.addEventListener('message', ({ data }) => { if (data.ready) ok(); else if (data.dead) no(Error(data.dead)); }); python.onerror = (e) => no(Error(e.message || 'Python could not start')); });
opened.catch(() => {});

/** Runs the script, makes the model and hands its file to the server. Gives what there is to say about it, or { wrong }. */
globalThis.make = async (code, { name, size, triangles, draft }) => {
  await opened;
  const said = [], { model, wrong, all } = await new Promise((ok) => { python.addEventListener('message', ({ data }) => { if (data.id) ok(data); else if (data.print !== undefined && said.length < 40) said.push(String(data.print).slice(0, 300)); }); python.postMessage({ id: 1, code, side: size }); });
  // a model with holes in it is no result here, and every mistake is told at once, but not what only follows from another
  const bad = wrong ? all ?? [wrong] : model.skipped ?? [], first = bad.filter((b) => !b.follows); if (bad.length) return { wrong: first.length ? first : bad, said };
  const hand = async (body) => { const sent = await fetch('./made', { method: 'POST', body }); if (!sent.ok) throw Error('the file could not be handed over'); };
  if (model.sheet) { const { pictures, ...about } = model.sheet, made = await flat(pictures, size); await hand(new Blob(Object.values(made))); return { said, sheet: about, sizes: Object.fromEntries(Object.entries(made).map(([k, b]) => [k, b.length])) }; }
  Object.assign(model, { name, draft }); const gl = new THREE.WebGLRenderer({ canvas: document.getElementById('card') }), took = {};
  const parts = model.parts.map((p) => ({ name: p.name, mat: p.mat, joint: p.joint, tris: p.idx.length / 3, mesh: { geometry: geometry(p) } }));
  const asked = Math.round((triangles || model.tris || 12000) / (draft ? 3 : 1)); let from = performance.now(); shade(gl, parts, ball(model), draft); took.shade = performance.now() - from; from = performance.now();
  const r = await bake({ gl, parts }, model, { size, tris: asked }); took.bake = performance.now() - from;
  await hand(r.bytes);
  return { said, asked, triangles: r.tris, fine: r.fine, pieces: r.charts, parts: parts.length, bytes: r.bytes.length, joints: model.joints.length, clips: Object.keys(model.clips), floating: model.floating, open: model.parts.filter((p) => !p.closed).map((p) => p.name), took };
};
