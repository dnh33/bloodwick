// The view of the model as it is being made: parts, light, shade in the corners, picking a part, pictures for Claude.
import * as THREE from 'three';
import { OrbitControls } from '../lib/OrbitControls.js';
import { live } from './surf.js';
import { ball, geometry, shade } from './fine.js';

export const MOODS = ['day', 'candle', 'night'];
const LIGHT = {
  day: { low: 0x1b1c1d, high: 0x3a3b3c, floor: 0x2b2c2d, env: .85, exposure: 1.05, boxes: [[-4, 5, -5, 4, 9, 0xfff1de], [6, 3, 1, 3, 5, 0xc9dcff], [0, 7, 3, 7, 2.2, 0xffffff], [-5, 2, 5, 3, 3, 0xdfe8ff]], key: [0xfff0dc, 2.6] },
  candle: { low: 0x090706, high: 0x130d09, floor: 0x1a130d, env: .10, exposure: 1.15, boxes: [[-4, 3, -4, 3, 5, 0xffa04d], [5, 2, 5, 3, 2, 0xff8a3a]], key: [0xffa050, 0] },
  night: { low: 0x06080c, high: 0x0e131b, floor: 0x0e1116, env: .22, exposure: 1.1, boxes: [[-5, 5, -2, 3, 6, 0x8fb0ea], [5, 3, 5, 3, 3, 0x5a78b8]], key: [0x9dbcf5, 1.1] },
};

export class Stage {
  constructor(canvas, onPick) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.toneMapping = THREE.AgXToneMapping; this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(32, 1, .01, 100); this.camera.position.set(-1, .7, -2);
    this.model = new THREE.Group(); this.scene.add(this.model);
    this.turn = new OrbitControls(this.camera, canvas); this.turn.enableDamping = true; this.turn.dampingFactor = .09; this.turn.autoRotateSpeed = -1.1; this.turn.maxPolarAngle = Math.PI * .96;
    this.turn.addEventListener('change', () => { this.dirty = true; }); this.turn.addEventListener('start', () => { this.turn.autoRotate = false; this.goal = null; });
    this.key = new THREE.DirectionalLight(0xffffff, 1); this.flame = new THREE.PointLight(0xffa050, 0, 0, 2); this.back = new THREE.PointLight(0xff8a3a, 0, 0, 2);
    this.key.castShadow = this.flame.castShadow = true; this.key.shadow.mapSize.set(2048, 2048); this.flame.shadow.mapSize.set(1024, 1024); this.key.shadow.radius = 3; this.flame.shadow.radius = 4;
    this.scene.add(this.key, this.key.target, this.flame, this.back);
    this.floor = floor(); this.scene.add(this.floor);
    this.wax = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.4, 1.3) })); this.scene.add(this.wax);
    this.glow = new THREE.MeshBasicMaterial({ color: 0xff5a2b, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.glow.onBeforeCompile = (s) => {      // a rim of light on the chosen part
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vN, vE;').replace('#include <project_vertex>', '#include <project_vertex>\nvN = normalMatrix*normal; vE = mvPosition.xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vN, vE;').replace('#include <color_fragment>', 'diffuseColor.a = .10+.9*pow(1.-abs(dot(normalize(vN), normalize(vE))), 2.2);');
    };
    this.quick = !!globalThis.benchQuick; this.parts = []; this.materials = new Map(); this.radius = 1; this.pmrem = new THREE.PMREMGenerator(this.gl);
    let from = null;
    canvas.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; });
    canvas.addEventListener('pointerup', (e) => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 5) onPick(this.at(e)); from = null; });
    this.setMood('day');
    const frame = (now) => { requestAnimationFrame(frame); if (!this.off) this.tick(now); };
    requestAnimationFrame(frame);
  }

  /** 'full', 'dithered' (few colours, coarse dots) or 'inks' (bone on black). Only on the screen: Claude's pictures and the file stay as they are. */
  setLook(name) { this.style = name; this.gl.domElement.classList.toggle('coarse', name !== 'full'); if (this.wide) this.resize(this.wide, this.tall); }
  draw() {
    const gl = this.gl; if (!this.style || this.style === 'full') return gl.render(this.scene, this.camera);
    const q = this.dots ??= dots(), size = gl.getDrawingBufferSize(new THREE.Vector2()); q.target.setSize(size.x, size.y); q.material.uniforms.inks.value = this.style === 'inks';
    const back = this.scene.background, bright = gl.toneMappingExposure, inks = this.style === 'inks'; this.scene.background = null; this.floor.visible = !inks;      // black behind it, so that the dots draw the model and not the room
    gl.setClearColor(0x000000, 1); gl.setRenderTarget(q.target); gl.clear(); gl.render(this.scene, this.camera); gl.setRenderTarget(null); gl.toneMappingExposure = bright * (inks ? 2.4 : 1.25); gl.render(q.scene, q.camera);
    this.scene.background = back; this.floor.visible = true; gl.toneMappingExposure = bright;
  }

  resize(width, height) { this.gl.setPixelRatio(this.style && this.style !== 'full' ? 1 / Math.max(2, Math.round(height / 330)) : Math.min(devicePixelRatio || 1, 2)); this.gl.setSize(width, height, false); this.camera.aspect = width / height; this.wide = width; this.tall = height; this.camera.setViewOffset(width, height, 0, Math.min(46, height * .06), width, height); this.dirty = true; }      // a little up, for what stands at the lower edge

  tick(now) {
    const dt = Math.min(.1, (now - (this.last ?? now)) / 1000); this.last = now;
    if (this.goal) {      // glides to where the camera should be
      const k = 1 - Math.exp(-dt * 5); this.camera.position.lerp(this.goal.eye, k); this.turn.target.lerp(this.goal.to, k); this.dirty = true;
      if (this.camera.position.distanceTo(this.goal.eye) < this.radius * .004) this.goal = null;
    }
    this.turn.update(dt);
    if (this.mood === 'candle') { const b = 1 + .05 * Math.sin(now * .0071) + .035 * Math.sin(now * .0173) + .02 * Math.sin(now * .031); this.flame.intensity = this.flameFull * b; this.dirty = true; }
    if (this.dirty) { this.dirty = false; this.draw(); }
  }

  setMood(name) {
    this.mood = name;
    const l = LIGHT[name], room = new THREE.Scene(), shell = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: l.high })); room.add(shell);
    for (const [x, y, z, w, h, c] of l.boxes) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(name === 'day' ? 5 : 9), side: THREE.DoubleSide })); p.position.set(x, y, z); p.lookAt(0, 0, 0); room.add(p); }
    this.scene.environment?.dispose(); this.scene.environment = this.pmrem.fromScene(room, .03).texture; this.scene.environmentIntensity = l.env;
    this.scene.background = backdrop(l.high, l.low); this.gl.toneMappingExposure = l.exposure;
    this.key.color.set(l.key[0]); this.key.intensity = l.key[1]; this.key.visible = l.key[1] > 0; this.flame.visible = this.back.visible = this.wax.visible = name === 'candle';
    this.floor.material.uniforms.tone.value.set(l.floor); this.light();
  }

  light() {      // everything goes by the size of the model
    const r = this.radius, c = this.middle ?? new THREE.Vector3(0, .5, 0), h = c.y * 2, d = Math.max(.3, r * 1.3);
    this.key.position.set(c.x - r * 1.6, c.y + r * 2.6, c.z - r * 2.2); this.key.target.position.copy(c);
    const s = this.key.shadow.camera; s.left = s.bottom = -r * 1.5; s.right = s.top = r * 1.5; s.near = r * .5; s.far = r * 7; s.updateProjectionMatrix(); this.key.shadow.normalBias = r * .004; this.key.shadow.bias = -.0004;
    this.flame.position.set(c.x - d * .95, Math.max(.2, h * .95), c.z - d * .75); this.back.position.set(c.x + d * 1.1, h * 1.1, c.z + d * .9);
    this.wax.position.copy(this.flame.position); this.wax.scale.set(.004, .016, .004); this.flameFull = 5 * d * d; this.flame.intensity = this.flameFull; this.back.intensity = 1.6 * d * d;
    Object.assign(this.flame.shadow.camera, { near: d * .05, far: d * 9 }); this.flame.shadow.camera.updateProjectionMatrix(); this.flame.shadow.normalBias = r * .006; this.flame.shadow.bias = -.002;
    this.floor.scale.setScalar(r * 9); this.floor.material.uniforms.metres.value = r * 9; this.floor.material.uniforms.contact.value.set(c.x / (r * 9), c.z / (r * 9), r * .62 / (r * 9));
    this.gl.shadowMap.needsUpdate = true; this.dirty = true;
  }

  /** Puts a finished model on the stage. `keep`: the camera stays where the person put it. */
  show(model, keep) {
    this.pick(null); for (const p of this.parts) { this.model.remove(p.mesh); p.mesh.geometry.dispose(); }
    for (const m of this.materials.values()) m.dispose();
    this.materials = new Map(Object.entries(model.materials).map(([k, m]) => [k, live(m)]));
    this.parts = model.parts.map((p) => {
      const g = geometry(p);
      const mesh = new THREE.Mesh(g, this.materials.get(p.mat)); mesh.castShadow = !/^glass/i.test(p.mat); mesh.receiveShadow = true; mesh.userData = { name: p.name, mat: p.mat, closed: p.closed }; this.model.add(mesh);
      return { name: p.name, mat: p.mat, joint: p.joint, closed: p.closed, mesh, tris: p.idx.length / 3 };
    });
    const [x0, y0, z0] = model.low, [x1, y1, z1] = model.high; this.model.position.set(0, -z0, 0);      // stands on the floor, whatever the script did
    this.middle = new THREE.Vector3(-(x0 + x1) / 2, (z1 - z0) / 2, (y0 + y1) / 2); this.radius = Math.max(.01, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2); this.half = [(x1 - x0) / 2, (z1 - z0) / 2, (y1 - y0) / 2];
    this.camera.near = this.radius * .02; this.camera.far = this.radius * 60; this.camera.updateProjectionMatrix(); this.turn.minDistance = this.radius * .12; this.turn.maxDistance = this.radius * 14;
    for (const l of this.lamps ?? []) this.scene.remove(l);      // small things that glow strongly light their surroundings
    this.lamps = this.parts.filter((p) => { const m = model.materials[p.mat]; return m.emit && m.strength >= 3 && p.mesh.geometry.boundingSphere.radius < this.radius * .3; }).slice(0, 3).map((p) => {
      const m = model.materials[p.mat], b = p.mesh.geometry.boundingSphere, l = new THREE.PointLight(new THREE.Color(...m.emit), m.strength * b.radius * b.radius * 9, 0, 2); l.position.copy(b.center).add(this.model.position); p.mesh.castShadow = false; this.scene.add(l); return l;
    });
    shade(this.gl, this.parts, ball(model), this.quick); this.light(); if (!keep) this.frame(true);
  }

  /** Where the camera stands to see all of it from that side; degrees round and up. */
  seat(round = -35, up = 16, close = 1, to = this.middle, radius = this.radius) {
    const a = round * Math.PI / 180, e = up * Math.PI / 180, f = this.camera.fov * Math.PI / 360, t = Math.min(Math.tan(f), Math.tan(f) * this.camera.aspect);
    const out = new THREE.Vector3(-Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); let d = radius * 1.08 / Math.sin(Math.atan(t));
    if (to === this.middle && this.half) {      // the corners of its box have to fit, which is closer than its ball
      const side = new THREE.Vector3(0, 1, 0).cross(out).normalize(), over = out.clone().cross(side), th = Math.tan(f), tw = th * this.camera.aspect; d = 0;
      for (let k = 0; k < 8; k++) { const q = new THREE.Vector3(...this.half.map((h, j) => (k >> j & 1 ? h : -h))); d = Math.max(d, q.dot(out) + Math.abs(q.dot(side)) / tw, q.dot(out) + Math.abs(q.dot(over)) / th); } d *= 1.04;
    }
    return { eye: out.multiplyScalar(d / close).add(to), to: to.clone() };
  }
  frame(at_once) { const s = this.seat(-35, 14, .86); if (at_once) { this.camera.position.copy(s.eye); this.turn.target.copy(s.to); this.goal = null; } else this.goal = s; this.turn.update(); this.dirty = true; }
  look(part) { const p = this.parts.find((q) => q.name === part); if (!p) return this.frame(); const s = p.mesh.geometry.boundingSphere, c = s.center.clone().add(this.model.position), out = c.clone().sub(this.middle), a = Math.atan2(-out.x, -out.z) * 180 / Math.PI; this.goal = this.seat(out.length() > this.radius * .1 ? Math.max(-80, Math.min(80, a)) : -30, 18, 1, c, Math.max(s.radius * 1.35, this.radius * .12)); }

  at(e) {
    const b = this.gl.domElement.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.camera);
    return ray.intersectObjects(this.parts.map((p) => p.mesh), false)[0]?.object.userData.name ?? null;
  }
  pick(name) {
    if (this.rim) { this.model.remove(this.rim); this.rim = null; }
    const p = name && this.parts.find((q) => q.name === name); this.picked = p ? name : null;
    if (p) { this.rim = new THREE.Mesh(p.mesh.geometry, this.glow); this.rim.renderOrder = 5; this.model.add(this.rim); }
    this.dirty = true;
  }
  wires(on) { for (const m of this.materials.values()) m.wireframe = on; this.dirty = true; }

  /** Pictures side by side on one sheet, as Claude gets them. views: [name, round, up, close, part] */
  sheet(views, size = 512, type = 'image/jpeg', quality = .82) {
    const cols = views.length > 1 ? 2 : 1, page = Object.assign(document.createElement('canvas'), { width: size * cols, height: size * Math.ceil(views.length / cols) }), pen = page.getContext('2d'), gl = this.gl;
    const old = gl.getSize(new THREE.Vector2()), ratio = gl.getPixelRatio(), keep = [this.camera.position.clone(), this.camera.quaternion.clone(), this.camera.aspect], rim = this.rim; if (rim) rim.visible = false;
    gl.setPixelRatio(1); gl.setSize(size, size, false); this.camera.clearViewOffset(); this.camera.aspect = 1; this.camera.updateProjectionMatrix();
    views.forEach(([name, round, up, close = 1, part], i) => {
      const p = part && this.parts.find((q) => q.name === part), b = p?.mesh.geometry.boundingSphere, s = p ? this.seat(round, up, 1, b.center.clone().add(this.model.position), Math.max(b.radius * 1.3, this.radius * .1)) : this.seat(round, up, close);
      if (rim) rim.visible = !!p; this.camera.position.copy(s.eye); this.camera.lookAt(s.to); this.floor.visible = up > -5; gl.render(this.scene, this.camera);
      const x = i % cols * size, y = Math.floor(i / cols) * size; pen.drawImage(gl.domElement, x, y); if (name) { pen.font = '600 16px sans-serif'; pen.fillStyle = '#ffdc00'; pen.fillText(name, x + 10, y + 24); }
    });
    if (rim) rim.visible = true; this.floor.visible = true; gl.setPixelRatio(ratio); gl.setSize(old.x, old.y, false); this.camera.position.copy(keep[0]); this.camera.quaternion.copy(keep[1]); this.camera.aspect = keep[2]; if (this.wide) this.camera.setViewOffset(this.wide, this.tall, 0, Math.min(46, this.tall * .06), this.wide, this.tall); this.camera.updateProjectionMatrix(); this.draw();
    return page.toDataURL(type, quality);
  }
}

/** The look of old horror games: a small picture, an 8 by 8 pattern of dots, and few colours. */
function dots() {
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { map: { value: target.texture }, inks: { value: false } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D map; uniform bool inks; varying vec2 at;
      float two(vec2 p) { p = mod(floor(p), 2.); return p.x == p.y ? p.x : 3.-p.x; }
      float order(vec2 p) { return (two(p)*16.+two(p/2.)*4.+two(p/4.)+.5)/64.; }
      void main() {
        gl_FragColor = vec4(texture2D(map, at).rgb, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        const vec3 eye = vec3(.3, .59, .11);
        vec2 one = 1./vec2(textureSize(map, 0));
        vec3 near = .25*(texture2D(map, at+vec2(one.x, 0.)).rgb+texture2D(map, at-vec2(one.x, 0.)).rgb+texture2D(map, at+vec2(0., one.y)).rgb+texture2D(map, at-vec2(0., one.y)).rgb);
        float sharp = clamp(dot(texture2D(map, at).rgb-near, eye)/(dot(near, eye)+.04), -1., 1.), d = order(gl_FragCoord.xy);
        vec3 c = clamp(gl_FragColor.rgb*(1.+.35*sharp), 0., 1.);
        if (inks) gl_FragColor = vec4(smoothstep(.07, .72, dot(c, eye)) > d ? vec3(.90, .86, .76) : vec3(.055, .045, .05), 1.);
        else { c = clamp(mix(vec3(dot(c, eye)), c, 1.15), 0., 1.); gl_FragColor = vec4(floor(max(c-.055, 0.)*1.06*4.+d)/4.*vec3(.96, .92, .86)+vec3(.02, .016, .022), 1.); }
      }` });
  const scene = new THREE.Scene(); scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)); return { target, material, scene, camera: new THREE.Camera() };
}

function backdrop(high, low) {
  const c = Object.assign(document.createElement('canvas'), { width: 4, height: 256 }), p = c.getContext('2d'), g = p.createLinearGradient(0, 0, 0, 256), css = (n) => `#${n.toString(16).padStart(6, '0')}`;
  g.addColorStop(0, css(low)); g.addColorStop(.55, css(high)); g.addColorStop(1, css(low)); p.fillStyle = g; p.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** A floor with a line every ten centimetres that fades out, darker under the model, and takes shadows. */
function floor() {
  const m = new THREE.ShaderMaterial({
    transparent: true, lights: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { tone: { value: new THREE.Color() }, metres: { value: 1 }, contact: { value: new THREE.Vector3() } }]),
    vertexShader: `#include <common>\n#include <shadowmap_pars_vertex>\nvarying vec2 at;
      void main() { at = position.xz; vec3 transformedNormal = normalMatrix*vec3(0., 1., 0.); vec4 worldPosition = modelMatrix*vec4(position, 1.); gl_Position = projectionMatrix*viewMatrix*worldPosition;\n#include <shadowmap_vertex>\n}`,
    fragmentShader: `#include <common>\n#include <packing>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>\nuniform vec3 tone, contact; uniform float metres; varying vec2 at;
      float lines(vec2 p, float w) { vec2 g = abs(fract(p-.5)-.5)/fwidth(p); return (1.-min(min(g.x, g.y)/w, 1.))*(1.-smoothstep(.15, .5, max(fwidth(p).x, fwidth(p).y))); }
      void main() { float d = length(at), lit = getShadowMask(), near = length(at-contact.xy)/contact.z, l = max(lines(at*metres*10., 1.)*.35, lines(at*metres, 1.4)*.6)*(1.-smoothstep(.12, .42, d));
        vec3 c = tone*mix(.32, 1., lit)*mix(.55, 1., smoothstep(.35, 1.5, near)); c = mix(c, c*2.1+.012, l); gl_FragColor = vec4(c, 1.-smoothstep(.22, .62, d));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  });
  const g = new THREE.CircleGeometry(1, 64); g.rotateX(-Math.PI / 2); const f = new THREE.Mesh(g, m); f.receiveShadow = true; f.renderOrder = -1; return f;
}
