// From the fine parts to one .glb for the engine: a light mesh, and pictures of the fine one on it (colour, occlusion with
// roughness and metal, normals, glow). The pictures are taken with the same surf() as the live view.
import * as THREE from 'three';
import { near } from './near.js';
import { pictures } from './pictures.js';
import { eased, figure, skeleton, told, weights, worn } from './joints.js';
import { SURF, uniforms, isGlass, isLeaf } from './surf.js';
import { lighten, unwrap } from './unwrap.js';

const OUT = 'layout(location = 0) out vec4 oBase; layout(location = 1) out vec4 oOrm; layout(location = 2) out vec4 oNormal; layout(location = 3) out vec4 oGlow;';
/** close: the skin nearest to the light mesh is painted and not the outermost, or the inside of a nostril gets the colour of the nose. Only where the light mesh lies on the fine one. */
const frag = (close) => `precision highp float; precision highp int; ${OUT}
in vec3 vR, vL, vMask, vN, vPic; in vec4 vAux; in float vD; uniform sampler2D ground; uniform vec3 ax, ay, an; uniform vec4 box; uniform float reach; uniform bool fine; ${SURF}
vec3 srgb(vec3 c) { return mix(12.92*c, 1.055*pow(max(c, 0.), vec3(1./2.4))-.055, step(.0031308, c)); }
void main() {
  vec4 g = texelFetch(ground, ivec2(gl_FragCoord.xy), 0); vec3 n = normalize(vN), pos = vec3(-vR.x, vR.z, vR.y);
  Surf s = surf(vR, vL, vAux, vMask, n.y, vPic); n = tilted(pos, n, s.height, s.slope);
  if (dot(g.xyz, g.xyz) < .1) discard; vec3 N = normalize(g.xyz);
  if (fine && (any(lessThan(gl_FragCoord.xy, box.xy)) || any(greaterThan(gl_FragCoord.xy, box.zw)) || abs(vD-g.w) > reach || dot(normalize(vN), an) < .05)) discard;${close ? '\n  gl_FragDepth = min(abs(vD-g.w)/reach, 1.);' : ''}
  vec3 T = normalize(ax-N*dot(ax, N)), B = cross(N, T); vec3 t = vec3(dot(n, T), dot(n, B), max(dot(n, N), .05));
  oBase = vec4(srgb(s.col), 1.); oOrm = vec4(vAux.w*s.open, s.rough, s.metal, 1.); oNormal = vec4(normalize(t)*.5+.5, 1.); oGlow = vec4(srgb(s.glow/max(1., max(s.glow.r, max(s.glow.g, s.glow.b)))), 1.);
}`;

/** gl: a WebGLRenderer. parts: [{ name, mat, tris, mesh: { geometry } }] as fine.js makes them, model: what the kit gave. */
export async function bake({ gl, parts }, model, { size = 1024, tris = 0, step = () => {} } = {}) {
  const meshes = parts.map((p) => ({ ...p, kit: model.materials[p.mat], geo: p.mesh.geometry })), solid = meshes.filter((p) => !isGlass(p.kit) && !isLeaf(p.kit) && !p.strand), rest = meshes.filter((p) => !solid.includes(p)), lift = -model.low[2];
  const kept = rest.reduce((n, p) => n + p.tris, 0), all = Math.min(50000, tris || 12000), budget = Math.max(400, all - Math.min(kept, model.joints?.length ? Math.max(8000, all * .5) : 8000));
  step('Fewer triangles'); await rest_();
  // which joint moves which corner is worked out before there are fewer triangles, so that they are kept where the skin bends
  const fig = model.joints?.length ? figure(model, lift) : null, held = (p) => fig.joints.findIndex((b) => b.name === p.joint), placed = (P) => { const r = P.slice(); for (let i = 0; i < r.length; i += 3) { r[i] = -r[i]; r[i + 1] += lift; r[i + 2] = -r[i + 2]; } return r; };
  const light = await lighten(solid.map((p) => ({ pos: p.geo.attributes.position.array, idx: p.geo.index.array, light: p.light, near: p.near, ...(fig && p.hang ? { hangs: (P, F, at) => told(p.hang, at, fig.joints.length) } : fig && !p.light && held(p) < 0 && { hangs: (P, F) => weights(placed(P), F, fig.joints, -1, fig.skin) }) })), budget); light.forEach((m, i) => { m.near = solid[i].near; });
  step('Flattening the surface'); await rest_();
  const u = solid.length ? unwrap(light, size) : null, prims = []; let peak = 0, images = {};
  if (u) {
    step('Painting the pictures'); await rest_();
    peak = Math.max(0, ...solid.map((p) => (p.kit.emit ? p.kit.strength * Math.max(...p.kit.emit) : 0)));
    const n = u.pos.length / 3, geo = new THREE.BufferGeometry(), take = (name, k) => { const r = new Float32Array(n * k); for (let i = 0; i < n; i++) { const a = solid[u.part[i]].geo.attributes[name].array, f = u.from[i]; for (let j = 0; j < k; j++) r[i * k + j] = a[f * k + j]; } geo.setAttribute(name, new THREE.BufferAttribute(r, k)); };
    geo.setAttribute('position', new THREE.BufferAttribute(u.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(u.nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(u.uv, 2)); take('lpos', 3); take('aux', 4); take('mask', 3); take('pic', 3); geo.setIndex(new THREE.BufferAttribute(u.idx, 1));
    const target = (count, type) => new THREE.WebGLRenderTarget(size, size, { count, type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }), ground = target(1, THREE.FloatType), a = target(4, THREE.UnsignedByteType), b = target(4, THREE.UnsignedByteType);
    const shared = { ground: { value: ground.texture }, ax: { value: new THREE.Vector3() }, ay: { value: new THREE.Vector3() }, an: { value: new THREE.Vector3() }, box: { value: new THREE.Vector4() }, low: { value: new THREE.Vector4() }, reach: { value: 1 }, size: { value: size }, depth: { value: new THREE.Vector2(0, 1) } };
    const base = { glslVersion: THREE.GLSL3, side: THREE.DoubleSide, blending: THREE.NoBlending }, head = 'in vec3 lpos, mask, pic; in vec4 aux; out vec3 vR, vL, vMask, vN, vPic; out vec4 vAux; out float vD; uniform vec3 ax, ay, an; uniform vec4 low, box; uniform float size; uniform vec2 depth; void pass() { vR = vec3(-position.x, position.z, position.y); vL = lpos; vMask = mask; vAux = aux; vPic = pic; vN = normal; vD = dot(position, an); }';
    const floor = new THREE.RawShaderMaterial({ ...base, uniforms: shared, vertexShader: 'precision highp float; in vec3 position, normal; in vec2 uv; uniform vec3 an; out vec4 v; void main() { v = vec4(normal, dot(position, an)); gl_Position = vec4(uv.x*2.-1., 1.-uv.y*2., 0., 1.); }', fragmentShader: 'precision highp float; in vec4 v; out vec4 o; void main() { o = vec4(normalize(v.xyz), v.w); }', depthTest: false });
    const paints = new Map(), paint = (p, fine) => { const close = fine && !!p.light, k = `${p.mat}${fine}${close}`; if (!paints.has(k)) paints.set(k, new THREE.ShaderMaterial({ ...base, uniforms: { ...shared, ...uniforms(p.kit), fine: { value: fine } }, depthTest: fine, depthWrite: fine,
      vertexShader: `${head} void main() { pass(); ${fine ? 'vec2 q = (vec2(dot(position, ax), dot(position, ay))-low.xy)*low.z+box.xy+low.w; gl_Position = vec4(q/size*2.-1., clamp((depth.x-vD)/depth.y, -1., 1.), 1.);' : 'gl_Position = vec4(uv.x*2.-1., 1.-uv.y*2., 0., 1.);'} }`, fragmentShader: frag(close) })); return paints.get(k); };
    const cam = new THREE.Camera(), scene = new THREE.Scene(), mesh = new THREE.Mesh(geo, floor); mesh.frustumCulled = false; scene.add(mesh); const fines = solid.map((p) => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(p.geo.attributes)) g.setAttribute(k, a); const m = new THREE.Mesh(g); m.frustumCulled = false; const { position } = p.geo.attributes; const reach = Math.max(p.geo.boundingSphere.radius * (p.light ? .02 : .07), 2.5 / u.scale); return Object.assign(m, { reach, beside: near(position.array, p.geo.index.array, reach) }); });
    const was = { target: gl.getRenderTarget(), clear: gl.autoClear, tone: gl.toneMapping, color: gl.getClearColor(new THREE.Color()), alpha: gl.getClearAlpha(), shadow: gl.shadowMap.needsUpdate }; gl.autoClear = false; gl.toneMapping = THREE.NoToneMapping; gl.setClearColor(0, 0); gl.shadowMap.needsUpdate = false;
    const set = (c) => { shared.ax.value.set(...c.x); shared.ay.value.set(...c.y); shared.an.value.set(...c.n); shared.box.value.set(c.px - 1, c.py - 1, c.px + c.pw + 1, c.py + c.ph + 1); shared.low.value.set(c.low[0], c.low[1], c.scale, 1); };
    for (const t of [ground, a, b]) { gl.setRenderTarget(t); gl.clear(); }
    const touch = (m) => { m.uniformsNeedUpdate = true; return m; };
    try {
      for (const c of u.charts) { set(c); geo.setDrawRange(c.first, c.count); mesh.material = touch(floor); gl.setRenderTarget(ground); gl.render(scene, cam); mesh.material = touch(paint(solid[c.part], false)); gl.setRenderTarget(a); gl.render(scene, cam); }
      scene.remove(mesh); let k = 0;
      for (const c of u.charts) {
        const m = fines[c.part], s = solid[c.part].geo.boundingSphere, mid = s.center.dot(shared.an.value.set(...c.n)); set(c); shared.depth.value.set(mid, s.radius * 1.05); shared.reach.value = m.reach; m.geometry.setIndex(new THREE.BufferAttribute(m.beside(u.pos, u.idx.subarray(c.first, c.first + c.count)), 1)); m.material = touch(paint(solid[c.part], true)); scene.add(m); gl.setRenderTarget(a); gl.clearDepth(); gl.render(scene, cam); scene.remove(m);
        if (++k % 150 === 0) { step(`Painting the pictures ${Math.round(k / u.charts.length * 100)}%`); gl.setRenderTarget(was.target); gl.autoClear = was.clear; await rest_(); gl.autoClear = false; }
      }
      // what lies just outside a chart takes the colour of its edge, or seams would show
      const wide = new THREE.RawShaderMaterial({ ...base, depthTest: false, uniforms: { t0: { value: null }, t1: { value: null }, t2: { value: null }, t3: { value: null }, last: { value: 0 } }, vertexShader: 'precision highp float; in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `precision highp float; ${OUT} uniform sampler2D t0, t1, t2, t3; void main() { ivec2 p = ivec2(gl_FragCoord.xy), at = p, m = textureSize(t0, 0)-1; if (texelFetch(t0, p, 0).a < .5) for (int i = 0; i < 8; i++) { ivec2 q = clamp(p+ivec2(i == 0 || i == 4 || i == 5 ? 1 : i == 1 || i == 6 || i == 7 ? -1 : 0, i == 2 || i == 4 || i == 6 ? 1 : i == 3 || i == 5 || i == 7 ? -1 : 0), ivec2(0), m); if (texelFetch(t0, q, 0).a > .5) { at = q; break; } } oBase = texelFetch(t0, at, 0); oOrm = texelFetch(t1, at, 0); oNormal = texelFetch(t2, at, 0); oGlow = texelFetch(t3, at, 0); }` });
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), wide); sheet.frustumCulled = false; scene.add(sheet); let from = a, to = b;
      for (let i = 0; i < 6; i++) { from.textures.forEach((t, j) => { wide.uniforms[`t${j}`].value = t; }); gl.setRenderTarget(to); gl.clear(); gl.render(scene, cam); [from, to] = [to, from]; }
      const names = ['base', 'orm', 'normal', ...(peak ? ['glow'] : [])];
      for (const [j, name] of names.entries()) { const px = new Uint8Array(size * size * 4); await gl.readRenderTargetPixelsAsync(from, 0, 0, size, size, px, undefined, j); images[name] = px; }
      wide.dispose(); sheet.geometry.dispose();
    } finally { gl.setRenderTarget(was.target); gl.autoClear = was.clear; gl.toneMapping = was.tone; gl.setClearColor(was.color, was.alpha); gl.shadowMap.needsUpdate = was.shadow; for (const m of fines) { for (const k of Object.keys(m.geometry.attributes)) m.geometry.deleteAttribute(k); m.geometry.dispose(); } for (const t of [ground, a, b, geo, floor, ...paints.values()]) t.dispose(); }
    // the engine gives wax, skin and hair their own light by the name of the material
    const kind = (p) => /(^|[^a-z])(wax|skin|hair|eyeball)/i.exec(p.mat)?.[2].toLowerCase() ?? 'model', groups = new Map();
    for (const c of u.charts) { const k = kind(solid[c.part]); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(u.idx.subarray(c.first, c.first + c.count)); }
    for (const [k, list] of groups) prims.push({ name: k, idx: join(list), textured: true });
  }
  if (u) { step('Writing the pictures'); images = await pictures(images, size); }
  const extra = [];
  for (const m of new Set(rest.map((p) => p.mat))) { const g = rest.filter((p) => p.mat === m), pos = [], nor = [], idx = [], strand = g.every((p) => p.strand) ? joinF(g.map((p) => p.strand)) : null; let at = 0; const count = []; for (const p of g) { count.push([p, p.geo.attributes.position.count]); pos.push(p.geo.attributes.position.array); nor.push(p.geo.attributes.normal.array); idx.push(p.geo.index.array.map((i) => i + at)); at += p.geo.attributes.position.count; } extra.push({ kit: model.materials[m], pos: joinF(pos), nor: joinF(nor), idx: join(idx), strand, count }); }
  step('Writing the file'); await rest_();
  if (model.joints?.length) {      // which joint moves which corner. Not on the light mesh: over its long edges a sleeve would even out as far as the elbow, and stay behind the arm in it
    const n = fig.joints.length;
    if (u) { const each = light.map(({ P, F, w }, i) => (w && fig.skin && !solid[i].hang ? eased(P, F, w, n, fig.skin.cell) : w) ?? weights(placed(P), F, fig.joints, held(solid[i]), fig.skin)), w = new Float32Array(u.corner.length * n); u.corner.forEach((v, i) => w.set(each[u.part[i]].subarray(v * n, v * n + n), i * n)); u.worn = worn(w, fig.joints); }
    for (const e of extra) e.worn = worn(joinF(e.count.map(([p]) => weights(placed(p.geo.attributes.position.array), p.geo.index.array, fig.joints, held(p), fig.skin))), fig.joints);
  }
  const file = write(model.name || 'model', u, prims, images, peak, extra, lift, fig, { sculpted: model.sculpted, ...(model.eased && { eased: model.eased }), ...(model.plain && { plain: model.plain }), ...(model.draft && { draft: true }) });
  return { ...file, tris: (u ? u.idx.length / 3 : 0) + kept, fine: meshes.reduce((n, p) => n + p.tris, 0), charts: u?.charts.length ?? 0, size, images };
}

/** A colour that glows, as a file can say it: no channel above 1, and the same hue. */
const lit = ({ emit, strength }) => { const c = emit.map((v) => v * strength), k = Math.max(1, ...c); return c.map((v) => v / k); };
const rest_ = () => new Promise((r) => setTimeout(r, 0));
const join = (l) => { const r = new Uint32Array(l.reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of l) { r.set(a, i); i += a.length; } return r; };
const joinF = (l) => { const r = new Float32Array(l.reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of l) { r.set(a, i); i += a.length; } return r; };

/** `notes`: what orc model asks of its making (finish.mjs). */
function write(name, u, prims, images, peak, extra, lift, fig, notes) {
  const even = (i) => { accessors[i].normalized = true; return i; };
  const bin = [], views = [], accessors = []; let at = 0;
  const view = (a, target) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; views.push({ buffer: 0, byteOffset: at, byteLength: b.length, ...(target && { target }) }); bin.push(b, new Uint8Array(pad)); at += b.length + pad; return views.length - 1; };
  const acc = (a, type, comp, target, range) => { const k = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type], o = { bufferView: view(a, target), componentType: comp, count: a.length / k, type }; if (range) { o.min = [1e9, 1e9, 1e9]; o.max = [-1e9, -1e9, -1e9]; for (let i = 0; i < a.length; i++) { const j = i % 3; o.min[j] = Math.min(o.min[j], a[i]); o.max[j] = Math.max(o.max[j], a[i]); } } accessors.push(o); return accessors.length - 1; };
  // places are rounded to what nobody sees, so that a host packs them smaller
  const long = Math.max(...(u ? [u.pos] : []).concat(extra.map((e) => e.pos)).map((p) => p.reduce((m, v) => Math.max(m, Math.abs(v)), 0)), 1e-3), fine = 2 ** (15 - Math.ceil(Math.log2(long))), about = (v, k) => Math.round(v * k) / k, turn = fig ? -1 : 1;
  const raise = (p) => { const r = p.slice(); for (let i = 0; i < r.length; i += 3) { r[i] = about(r[i] * turn, fine); r[i + 1] = about(r[i + 1] + lift, fine); r[i + 2] = about(r[i + 2] * turn, fine); } return r; }, way = (p) => { const r = p.slice(); for (let i = 0; i < r.length; i++) r[i] = about(r[i] * (i % 3 === 1 ? 1 : turn), 1024); return r; }, wear = (w) => (w ? { JOINTS_0: acc(w.ids, 'VEC4', 5121, 34962), WEIGHTS_0: even(acc(w.much, 'VEC4', 5121, 34962)) } : {}), index = (idx, n) => (n < 65536 ? acc(Uint16Array.from(idx), 'SCALAR', 5123, 34963) : acc(idx, 'SCALAR', 5125, 34963));
  const materials = [], primitives = [], doc = { asset: { version: '2.0', generator: 'Bloodwick, orc make', extras: notes }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }], meshes: [{ name, primitives }], materials, accessors, bufferViews: views };
  if (prims.length) {
    const order = Object.keys(images); doc.images = order.map((k) => ({ name: k, mimeType: 'image/jpeg', bufferView: view(images[k]) })); doc.samplers = [{ magFilter: 9729, minFilter: 9987 }]; doc.textures = order.map((_, i) => ({ sampler: 0, source: i })); const tex = (k) => ({ index: order.indexOf(k) });
    const attributes = { POSITION: acc(raise(u.pos), 'VEC3', 5126, 34962, true), NORMAL: acc(way(u.nor), 'VEC3', 5126, 34962), TEXCOORD_0: even(acc(Uint16Array.from(u.uv, (v) => Math.round(Math.max(0, Math.min(1, v)) * 65535)), 'VEC2', 5123, 34962)), ...wear(u.worn) };
    for (const p of prims) { primitives.push({ attributes, indices: index(p.idx, u.pos.length / 3), material: materials.length }); materials.push({ name: p.name, pbrMetallicRoughness: { baseColorTexture: tex('base'), metallicRoughnessTexture: tex('orm') }, normalTexture: tex('normal'), occlusionTexture: tex('orm'), ...(peak && { emissiveTexture: tex('glow'), emissiveFactor: [1, 1, 1] }) }); }
  }
  for (const e of extra) { const glass = isGlass(e.kit); primitives.push({ attributes: { POSITION: acc(raise(e.pos), 'VEC3', 5126, 34962, true), NORMAL: acc(way(e.nor), 'VEC3', 5126, 34962), ...(e.strand && { TEXCOORD_0: even(acc(Uint16Array.from(e.strand, (v) => Math.round(Math.max(0, Math.min(1, v)) * 65535)), 'VEC2', 5123, 34962)) }), ...wear(e.worn) }, indices: index(e.idx, e.pos.length / 3), material: materials.length }); materials.push({ name: e.kit.name, doubleSided: true, ...(glass && { alphaMode: 'BLEND' }), ...(e.kit.emit && e.kit.strength > 0 && { emissiveFactor: lit(e.kit) }), pbrMetallicRoughness: { baseColorFactor: [...e.kit.base, glass ? .26 : 1], metallicFactor: e.kit.metal, roughnessFactor: e.kit.rough } }); }
  if (fig) { doc.nodes[0].skin = 0; skeleton(doc, fig, (a, type, more = {}) => { const i = acc(a, type, 5126); accessors[i].count = a.length / { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type]; Object.assign(accessors[i], more); return i; }); }
  doc.buffers = [{ byteLength: at }]; let json = new TextEncoder().encode(JSON.stringify(doc)); json = new Uint8Array([...json, ...new Array((4 - json.length % 4) % 4).fill(32)]);
  const all = new Uint8Array(12 + 8 + json.length + 8 + at), v = new DataView(all.buffer); v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, all.length, true); v.setUint32(12, json.length, true); v.setUint32(16, 0x4e4f534a, true); all.set(json, 20); let o = 20 + json.length; v.setUint32(o, at, true); v.setUint32(o + 4, 0x004e4942, true); o += 8; for (const b of bin) { all.set(b, o); o += b.length; }
  return { bytes: all, name };
}
