// What the parts are made of: one GLSL function for the live view and for the baked pictures, so that what one sees is
// what goes into the .glb. It follows the layers of material() in the Blender kit: base, second colour, dirt in recesses,
// worn edges, dust on top.
import * as THREE from 'three';

/** What finer things a surface can have, in the order that finely() knows them. */
export const FINE = ['grain', 'cracks', 'pits', 'broken', 'weave', 'chisel', 'hammered'];
export const KINDS = ['plain', 'wood', 'metal', 'paint', 'stone', 'leather', 'skin'];

export const VARYINGS = /* glsl */`
varying vec3 vR; varying vec3 vL; varying vec4 vAux; varying vec3 vMask; varying vec3 vUp; varying vec3 vPic;`;

export const SURF = /* glsl */`
uniform int uKind, uMasks, uHairs, uGlowBy; uniform bool uSmooth, uEdged;
uniform vec3 uBase, uBase2, uEdge, uGrime, uGlow; uniform vec3 uMaskColor[3];
uniform float uRough, uMetal, uDirt, uDust, uVar, uScale, uBump;
uniform sampler2D uPic, uPicMore; uniform bool uPainted; uniform float uRelief;
uniform int uFines; uniform vec4 uFine[4];      // kind, how many a metre, how deep in metres, how much of the surface has it
struct Surf { vec3 col; float rough; float metal; float height; vec3 glow; float open; vec2 slope; };      // slope: how much higher it is one pixel to the right and one up
uvec3 mixed(uvec3 v) { v = v*1664525u+1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 lean(ivec3 i) { return vec3(mixed(uvec3(i)) & 0xffffu)/32767.5-1.; }
float perlin(vec3 p) {
  vec3 c = floor(p), f = p-c, u = f*f*f*(f*(f*6.-15.)+10.); ivec3 i = ivec3(c); ivec2 e = ivec2(1, 0);
  return mix(mix(mix(dot(lean(i), f), dot(lean(i+e.xyy), f-vec3(1, 0, 0)), u.x), mix(dot(lean(i+e.yxy), f-vec3(0, 1, 0)), dot(lean(i+e.xxy), f-vec3(1, 1, 0)), u.x), u.y),
             mix(mix(dot(lean(i+e.yyx), f-vec3(0, 0, 1)), dot(lean(i+e.xyx), f-vec3(1, 0, 1)), u.x), mix(dot(lean(i+e.yxx), f-vec3(0, 1, 1)), dot(lean(i+e.xxx), f-vec3(1)), u.x), u.y), u.z);
}
// About 0 to 1 around a half. What is finer than a pixel fades out instead of flickering.
float cloud(vec3 p, float wide, int octaves) {
  float sum = 0., amp = 1., all = 0.;
  for (int k = 0; k < octaves; k++) { float seen = 1.-smoothstep(.35, 1., wide); if (seen > 0.) sum += amp*seen*perlin(p); all += amp; amp *= .62; p = p*2.+17.3; wide *= 2.; }
  return clamp(sum/all*.75+.5, 0., 1.);
}
float cells(vec3 p) {
  ivec3 c = ivec3(floor(p)); vec3 f = fract(p); float a = 9., b = 9.;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { ivec3 g = ivec3(x, y, z); vec3 d = vec3(g)+lean(c+g)*.4+.5-f; float q = dot(d, d); if (q < a) { b = a; a = q; } else if (q < b) b = q; }
  return (sqrt(b)-sqrt(a))*.5;
}
const float PI_ = 3.14159265;
float ramp(float v, float a, float b) { float t = clamp((v-a)/(b-a), 0., 1.); return t*t*(3.-2.*t); }
// The nearest of points strewn about, one in each unit: how far, how far the second, and a number and a lean of its own.
vec3 strewn(vec3 p, out vec3 own) {
  ivec3 c = ivec3(floor(p)); vec3 f = p-vec3(c); float a = 9., b = 9.; own = vec3(0.); vec3 to = vec3(0.);
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { ivec3 g = ivec3(x, y, z); vec3 d = vec3(g)+lean(c+g)*.45+.5-f; float q = dot(d, d); if (q < a) { b = a; a = q; to = d; own = lean(c+g+71); } else if (q < b) b = q; }
  return vec3(sqrt(a), sqrt(b), dot(to, own));
}
// One fine detail: x its height from about -1 to 1, y how deep a hole it is, for dirt and shade. wide: a pixel, in its own measure.
vec2 finely(int kind, vec3 q, vec3 n, float wide, float much) {
  vec3 own; float seen = 1.-smoothstep(.35, 1., wide), some = much >= 1. ? 1. : ramp(cloud(q*.23+41., wide*.23, 2), .78-much*.6, .92-much*.6);
  if (kind == 0) return vec2(cloud(q, wide, 4)*2.-1., 0.)*some;                                          // grain
  if (kind == 1) {                                                                                          // cracks
    float v = abs(cloud(q, 0., 4)-.5), line = 1.-smoothstep(0., max(.016, wide*.5), v), tail = ramp(cloud(q*.5+13., 0., 2), .72-much*.5, .84-much*.5); return vec2(-1., 1.)*line*tail;
  }
  if (kind == 2) { vec3 d = strewn(q, own); float h = ramp(d.x, .34+.12*own.x, .10)*seen*some; return vec2(-h, h*.8); }      // pits
  if (kind == 3) { vec3 d = strewn(q, own); return vec2(own.x*.55-d.z*.8, (1.-ramp(d.y-d.x, 0., .10))*.5*seen)*some; }       // broken stone
  if (kind == 4) {                                                                                          // weave
    vec2 t = n.z > n.x && n.z > n.y ? q.xy : n.x > n.y ? q.yz : q.xz; vec2 w = fract(t); float over = mod(floor(t.x)+floor(t.y), 2.), a = over > .5 ? sin(PI_*w.x)*(.4+.6*sin(PI_*w.y)) : sin(PI_*w.y)*(.4+.6*sin(PI_*w.x));
    return vec2(a*2.-1., 1.-ramp(a, 0., .35))*vec2(seen, seen*.7)*some;
  }
  if (kind == 5) {                                                                                          // chisel
    vec3 d = strewn(q*.16, own), way = normalize(vec3(own.x*.35+1., own.y*.35, own.z*.35+.55)); float g = fract(dot(q, way)+cloud(q*.4, wide*.4, 2)*.7); return vec2(-abs(g*2.-1.)*(.6+.4*own.y), 0.)*seen*some;
  }
  vec3 d = strewn(q, own); return vec2(min(d.x*d.x*2.2, 1.)-.6, 0.)*seen*some;                             // hammered
}
vec2 fines(vec3 L, vec3 n, float px) { vec2 s = vec2(0.); for (int k = 0; k < 4; k++) if (k < uFines) { vec4 e = uFine[k]; vec2 d = finely(int(e.x), L*e.y+float(k)*7.7, n, px*e.y, e.w); s.x += d.x*e.z; s.y = max(s.y, d.y); } return s; }
Surf surf(vec3 R, vec3 L, vec4 aux, vec3 mask, float up, vec3 pic) {
  Surf s; s.height = 0.; s.glow = uGlow; s.open = 1.; s.slope = vec2(0.);
  float px = max(length(dFdx(R)), length(dFdy(R))), ao = aux.w;
  if (uSmooth && !uPainted) { s.col = uBase; s.rough = uRough; s.metal = uMetal; return s; }
  float big = cloud(R*uScale, px*uScale, 5), mid = cloud(R*uScale*5., px*uScale*5., 5), fine = cloud(R*uScale*32., px*uScale*32., 3);
  vec3 col = mix(uBase*(1.-uVar*.7), min(uBase*(1.+uVar*.5), 1.), ramp(big, .3, .7)); float rough = uRough+(mid-.5)*uVar*.7, h = fine*.25, metal = uMetal, bare = 0.;
  if (uKind == 1) {
    vec3 w = L*vec3(.1, 1., 1.), q = w+(vec3(cloud(w*7., 0., 3), cloud(w*7.+31., 0., 3), cloud(w*7.+57., 0., 3))-.5)*.07;
    float ring = .5+.5*sin(length(q.yz)*440.+7.*(cloud(q*44., px*44., 3)-.5)); ring = mix(ring, .5, smoothstep(.002, .008, px));
    float fib = cloud(L*vec3(6.5, 260., 260.), px*260., 4), fib2 = cloud(L*vec3(3., 60., 60.), px*60., 4);
    col = mix(col, uBase2, ramp(ring, .35, .95)*.65); col = mix(col, uBase2, ramp(fib, .48, .72)*.75); col = mix(col, uBase2*.8, ramp(fib2, .5, .75)*.55); rough += fib*.18; h = fib*.8+ring*.25;
  } else if (uKind == 2) {
    float scr = ramp(cloud(R*vec3(27., 540., 540.), px*540., 3), .60, .68), pat = ramp(big+(mid-.5)*.6, .48, .66);
    col = mix(col, uBase2, pat*.8); rough += pat*.2-scr*.08; h = fine*.3+mid*.3; metal -= pat*.25;
  } else if (uKind == 3) {
    float q = mid+aux.x*.45, pr = ramp(q, .70, .72); bare = ramp(q, .76, .78);
    col = mix(col, uBase2, pr); col = mix(col, uEdge, bare); metal = bare; rough += pr*.15; h = fine*.15-pr;
  } else if (uKind == 4) { col = mix(col, uBase2, ramp(mid, .55, .75)); h = mid*.8+fine*.6; }
  else if (uKind == 5) { float c = mix(cells(R*420.), .2, smoothstep(.0006, .002, px)); col = mix(col, col*.3, 1.-ramp(c, 0., .12)); h = ramp(c, 0., .25)*.8; }
  // The slope is measured for every single pixel: what the graphics card measures itself is one value for four of them, and small pits came out as squares.
  float deep = 0.;
  if (uFines > 0) { vec3 x = dFdx(L), y = dFdy(L), n = abs(cross(x, y)); vec2 at = fines(L, n, px); deep = at.y; s.slope = vec2(fines(L+x, n, px).x, fines(L+y, n, px).x)-at.x; }
  float paint = 0., lift = 0.;
  if (uPainted) {      // a picture painted on the part
    vec4 q = texture(uPic, pic.xy), r = texture(uPicMore, pic.xy); vec2 inside = step(vec2(0.), pic.xy)*step(pic.xy, vec2(1.)); paint = q.a*pic.z*inside.x*inside.y;
    col = mix(col, q.rgb*(1.-uVar*.25+uVar*.5*mid), paint); metal = mix(metal, r.g, paint); rough = mix(rough, r.b+(mid-.5)*.12, paint); h *= 1.-.75*paint; s.slope *= 1.-.75*paint; deep *= 1.-.75*paint; lift = (texture(uPicMore, pic.xy, 1.2).r*2.-1.)*uRelief*paint;
  }
  // each part differs a little from its neighbour
  float t = aux.z; col = mix(mix(vec3(dot(col, vec3(.2126, .7152, .0722))), col, .85+.25*t)*(.95-.35*uVar+t*(.7*uVar+.1))*(1.+(t-.5)*uVar*vec3(.12, 0., -.12)), col, paint);
  float cav = min(max(aux.y, 1.-ramp(ao, .35, .85))*mix(.5, 1., ramp(mid, .2, .6))*uDirt*(1.-.6*paint), 1.); cav = max(cav, deep*min(uDirt, 1.)*.85); s.open = 1.-.55*deep; col = mix(col, uGrime, cav); rough += cav*.3; if (uKind == 2) metal -= cav*.5;
  if (uEdged && uKind != 3) { float w = aux.x*ramp(mid+fine*.3, .42, .72)*(1.-.7*paint); col = mix(col, uEdge, w*.9); rough += w*(uKind == 2 ? -.12 : .05); }
  if (uDust > 0.) { float w = ramp(up, .4, 1.)*ramp(big, .35, .65)*uDust; col = mix(col, vec3(.30, .25, .19), w); rough += w*.3; if (uKind == 2) metal -= w; }
  if (uKind == 6) {      // skin: blood and brown lie in it in soft patches, and what is painted on it has no hard edge. Hair grows on it in dots
    h = -.40*ramp(cloud(R*1300., px*1300., 1), .54, .80)+.55*cloud(R*vec3(560., 560., 400.), px*560., 2)+.8*cloud(R*90., px*90., 2); rough += (cloud(R*60.+4., px*60., 3)-.5)*.16;      // pores, fine lines between them, and where it is greasy
    float red = cloud(R*23.+9., px*23., 4), tan = cloud(R*4.+3., px*4., 3); col *= 1.+(cloud(R*240., px*240., 3)-.5)*.22*min(uVar*4., 1.); col = mix(col, col*vec3(.62, .48, .40), ramp(cloud(R*95.+5., px*95., 1), .80, .90)*min(uVar*3., 1.)); col *= mix(vec3(1.), mix(vec3(1.05, 1.03, 1.), vec3(.99, .86, .84), ramp(red, .32, .72)), min(uVar*4., 1.))*mix(vec3(1.), mix(vec3(1.05), vec3(.90, .86, .81), ramp(tan, .35, .7)), min(uVar*3., 1.));
    for (int k = 0; k < 3; k++) if (k < uMasks) { float w = k == uHairs ? min(mask[k]*1.4, 1.)*mix(.42+.58*ramp(cloud(R*1100., px*1100., 1), .42, .62), 1., ramp(mask[k], .6, 1.))*.95 : mask[k]*(.80+.4*mid)*.9; col = mix(col, uMaskColor[k]*mix(.88, 1.12, fine), clamp(w, 0., 1.)); rough += k == uHairs ? .2*w : 0.; }
  } else for (int k = 0; k < 3; k++) if (k < uMasks) { float w = ramp(mask[k]+mix(-.25, .25, ramp(mid, .25, .75)), .40, .60); col = mix(col, uMaskColor[k]*mix(.6, 1.4, ramp(fine, .35, .65)), w); metal *= 1.-w; s.slope *= 1.-.85*w; s.open = mix(s.open, 1., w); }
  float open = clamp((ao-.25)/.55, 0., 1.);
  s.col = clamp(col*(.45+.55*open), 0., 1.); s.rough = clamp(rough+.18*(1.-open), .06, 1.); s.metal = clamp(metal, 0., 1.); s.height = h*.00048*uBump+lift;
  if (uGlowBy >= 0) s.glow = uGlow*mix(.55, 1., ramp(mid, .3, .7))*mask[uGlowBy];
  return s;
}
// tilts n by a height in metres that changes from pixel to pixel over the surface p
vec3 tilted(vec3 p, vec3 n, float h, vec2 slope) {
  vec3 x = dFdx(p), y = dFdy(p), a = cross(y, n), b = cross(n, x); float d = dot(x, a);
  return abs(d) < 1e-20 ? n : normalize(abs(d)*n-sign(d)*((dFdx(h)+slope.x)*a+(dFdy(h)+slope.y)*b));
}`;

const v3 = (c) => new THREE.Vector3(...c), dark = (c, k) => c.map((x) => Math.min(1, x * k));

export function uniforms(m) {
  const names = m.masks, by = m.emit_mask ? (names.includes(m.emit_mask) ? names.indexOf(m.emit_mask) : Math.min(names.length, 2)) : -1;
  const second = { wood: .35, metal: .5, stone: .55 }[m.kind];
  const tex = (px, color) => { const t = new THREE.DataTexture(px, m.pic.w, m.pic.h, THREE.RGBAFormat); if (color) t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  return {
    uPainted: { value: !!m.pic }, uPic: { value: m.pic ? tex(m.pic.rgba, true) : null }, uPicMore: { value: m.pic ? tex(m.pic.more) : null }, uRelief: { value: m.pic?.relief ?? 0 },
    uKind: { value: KINDS.indexOf(m.kind) }, uSmooth: { value: m.kind === 'plain' && !m.var && !m.fine?.length },
    uBase: { value: v3(m.base) }, uBase2: { value: v3(m.base2 ?? (second ? dark(m.base, second) : [.055, .058, .062])) },
    uEdge: { value: v3(m.edge ?? [.45, .44, .42]) }, uEdged: { value: !!m.edge }, uGrime: { value: v3(m.grime ?? [.02, .014, .009]) },
    uRough: { value: m.rough }, uMetal: { value: m.metal }, uDirt: { value: m.dirt }, uDust: { value: m.dust }, uVar: { value: m.var }, uScale: { value: m.scale }, uBump: { value: m.bump },
    uMasks: { value: names.length }, uHairs: { value: names.indexOf('hairs') }, uMaskColor: { value: [0, 1, 2].map((k) => v3(m.maskColors[k] ?? [0, 0, 0])) },
    uFines: { value: m.fine?.length ?? 0 }, uFine: { value: [0, 1, 2, 3].map((k) => { const f = m.fine?.[k]; return f ? new THREE.Vector4(FINE.indexOf(f[0]), f[1], f[2], f[3]) : new THREE.Vector4(); }) },
    uGlow: { value: v3(m.emit ? m.emit.map((c) => c * m.strength) : [0, 0, 0]) }, uGlowBy: { value: by },
  };
}

export const isGlass = (m) => /^glass/i.test(m.name), isLeaf = (m) => /^leaf/i.test(m.name);

/** The material for the live view. */
export function live(m) {
  const more = Object.fromEntries(Object.entries(m.more ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  if (isGlass(m)) return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...m.base), roughness: m.rough, metalness: 0, transparent: true, opacity: .26, side: THREE.DoubleSide, depthWrite: false, specularIntensity: 1, envMapIntensity: 1.6, emissive: new THREE.Color(...(m.emit ?? [0, 0, 0])), emissiveIntensity: m.strength });
  const mat = new THREE.MeshPhysicalMaterial({ side: isLeaf(m) ? THREE.DoubleSide : THREE.FrontSide, clearcoat: more.coat_weight ?? 0, clearcoatRoughness: more.coat_roughness ?? .15, sheen: more.sheen_weight ?? 0, sheenRoughness: more.sheen_roughness ?? .5 });
  if (mat.sheen) mat.sheenColor.setRGB(...m.base).multiplyScalar(1.5);
  const own = uniforms(m);
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${VARYINGS}\nattribute vec3 lpos, mask, pic; attribute vec4 aux;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = vec3(-position.x, position.z, position.y); vL = lpos; vAux = aux; vMask = mask; vUp = normal; vPic = pic;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${VARYINGS}${SURF}`)
      .replace('#include <map_fragment>', 'Surf S = surf(vR, vL, vAux, vMask, normalize(vUp).y, vPic); diffuseColor.rgb = S.col;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = S.rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = S.metal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = tilted(-vViewPosition, normal, S.height, S.slope);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = S.glow;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vAux.w; reflectedLight.indirectSpecular *= mix(vAux.w, 1., .25*(1.-roughnessFactor));');
  };
  mat.customProgramCacheKey = () => 'surf';
  mat.addEventListener('dispose', () => { own.uPic.value?.dispose(); own.uPicMore.value?.dispose(); });
  return mat;
}
