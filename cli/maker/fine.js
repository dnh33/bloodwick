// The fine model on the graphics card: one geometry for each part, and how much of its surroundings every corner sees.
import * as THREE from 'three';

// The kit has Z up and the front at -Y; the engine and .glb have Y up and the front at -Z.
export const turned = (a) => { const r = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { r[i] = -a[i]; r[i + 1] = a[i + 2]; r[i + 2] = a[i + 1]; } return r; };

/** One part of the kit's model as a geometry. */
export function geometry(p) {
  const g = new THREE.BufferGeometry(), set = (name, a, k) => g.setAttribute(name, new THREE.BufferAttribute(a, k));
  set('position', turned(p.pos), 3); set('normal', turned(p.nor), 3); set('lpos', p.loc, 3); set('aux', p.aux, 4); set('mask', p.mask, 3); set('pic', p.pic ?? new Float32Array(p.loc.length), 3);
  g.setIndex(new THREE.BufferAttribute(p.idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

/** Middle and radius of the ball round a model of the kit, in the engine's axes. */
export function ball({ low, high }) { const [x0, y0, z0] = low, [x1, y1, z1] = high; return { mid: new THREE.Vector3(-(x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2), r: Math.max(.01, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2) }; }

/** How much of its surroundings every corner sees: 48 depth pictures from all round. Goes into aux.w. all: [{ mat, mesh: { geometry } }]. */
export function shade(gl, all, { mid, r }, quick = false) {
  const parts = all.filter((p) => !/^glass/i.test(p.mat)), total = parts.reduce((n, p) => n + p.mesh.geometry.attributes.position.count, 0); if (!total) return;
  const W = 2048, H = Math.ceil(total / W), D = quick ? 512 : 1024, dirs = quick ? 14 : 48;
  const depth = new THREE.WebGLRenderTarget(D, D, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), sum = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  const cam = new THREE.OrthographicCamera(-r, r, r, -r, 0, r * 4), scene = new THREE.Scene(), dots = new THREE.Scene(); scene.matrixWorldAutoUpdate = dots.matrixWorldAutoUpdate = false;
  const deep = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float z; void main() { vec4 p = modelViewMatrix*vec4(position, 1.); z = -p.z; gl_Position = projectionMatrix*p; }', fragmentShader: 'varying float z; void main() { gl_FragColor = vec4(z); }' });
  const seen = new THREE.ShaderMaterial({ blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true, uniforms: { deep: { value: depth.texture }, light: { value: new THREE.Matrix4() }, to: { value: new THREE.Vector3() }, first: { value: 0 }, r: { value: r }, size: { value: new THREE.Vector2(W, H) } },
    vertexShader: `uniform sampler2D deep; uniform mat4 light; uniform vec3 to; uniform int first; uniform float r; uniform vec2 size; varying vec2 v;
      void main() { int i = first+gl_VertexID; vec2 at = vec2(i%int(size.x), i/int(size.x))+.5; gl_Position = vec4(at/size*2.-1., 0., 1.); gl_PointSize = 1.; float c = dot(normal, to); v = vec2(0.);
        if (c > .02) { vec4 q = light*vec4(position+normal*r*.004, 1.); vec2 uv = q.xy*.5+.5; float z = (q.z*.5+.5)*r*4., hit = 0.; for (int k = 0; k < 4; k++) { float d = z-texture2D(deep, uv+vec2(k&1, k>>1)/1024.-.0005).x; hit += d > r*.005 ? 1.-smoothstep(r*.15, r*.9, d) : 0.; } v = vec2(c*(1.-hit*.25), c); } }`,
    fragmentShader: 'varying vec2 v; void main() { gl_FragColor = vec4(v, 0., 0.); }' });
  let at = 0; const groups = [];
  for (const p of parts) { const g = p.mesh.geometry; scene.add(new THREE.Mesh(g, deep)); const dot = new THREE.BufferGeometry(); dot.setAttribute('position', g.attributes.position); dot.setAttribute('normal', g.attributes.normal); const m = new THREE.Points(dot, seen), first = at; m.frustumCulled = false; m.onBeforeRender = () => { seen.uniforms.first.value = first; seen.uniformsNeedUpdate = true; }; dots.add(m); groups.push([p, first]); at += g.attributes.position.count; }
  const was = gl.getRenderTarget(), clear = gl.autoClear, back = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha(), shadows = gl.shadowMap.needsUpdate; gl.shadowMap.needsUpdate = false; gl.autoClear = false;
  gl.setRenderTarget(sum); gl.setClearColor(0, 0); gl.clear();
  for (let i = 0; i < dirs; i++) {
    const y = 1 - 2 * (i + .5) / dirs, s = Math.sqrt(1 - y * y), a = i * 2.39996, to = new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s);
    cam.position.copy(to).multiplyScalar(r * 2).add(mid); cam.up.set(Math.abs(y) > .9 ? 1 : 0, Math.abs(y) > .9 ? 0 : 1, 0); cam.lookAt(mid); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    gl.setRenderTarget(depth); gl.setClearColor(0xffffff, 1); gl.clear(); gl.setClearColor(0xffffff, 1); gl.getContext().clearBufferfv(gl.getContext().COLOR, 0, [r * 9, r * 9, r * 9, r * 9]); gl.render(scene, cam);
    seen.uniforms.light.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); seen.uniforms.to.value.copy(to); gl.setRenderTarget(sum); gl.render(dots, cam);
  }
  const half = new Uint16Array(W * H * 4); gl.readRenderTargetPixels(sum, 0, 0, W, H, half);
  gl.setRenderTarget(was); gl.autoClear = clear; gl.setClearColor(back, alpha); gl.shadowMap.needsUpdate = shadows;
  for (const [p, first] of groups) { const aux = p.mesh.geometry.attributes.aux; for (let i = 0; i < aux.count; i++) { const k = (first + i) * 4, all = THREE.DataUtils.fromHalfFloat(half[k + 1]); aux.array[i * 4 + 3] = all > 0 ? Math.min(1, THREE.DataUtils.fromHalfFloat(half[k]) / all) : 1; } aux.needsUpdate = true; }
  depth.dispose(); sum.dispose(); deep.dispose(); seen.dispose();
}
