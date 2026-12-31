// What one sees where a limb came off: skin, fat, each muscle, bone and vessel where anatomy.blood has it, wet with blood, and the blood that runs down the
// skin beside it. Only in the shader of what package figure closes a cut with (flesh_text in cuts.blood, which also writes SECTION, FAT and PARTS). Lengths
// are millimetres of a grown man. Behind stuff.wgsl. After a change: node kit/plain/make-shader.mjs

// `high`: millimetres towards who looks at it. `cover`: how much of what is below it hides.
struct Raw { color: vec3f, rough: f32, high: f32, cover: f32 }
fn turned2(p: vec2f, a: f32) -> vec2f { let c = cos(a); let s = sin(a); return vec2f(p.x * c + p.y * s, p.y * c - p.x * s); }
// small cells in the plane: nearest, gap to the next, a chance, and the way of the nearest
fn cells(p: vec2f) -> vec3f {
  let c = floor(p);
  var a = 9.0; var b = 9.0; var own = 0.0;
  for (var i = -1; i <= 1; i++) { for (var k = -1; k <= 1; k++) {
    let o = c + vec2f(f32(i), f32(k));
    let r = three(vec3i(vec2i(o), 7));
    let d = o + 0.1 + 0.8 * r.xy - p;
    let far = dot(d, d);
    if (far < a) { b = a; a = far; own = r.z; } else if (far < b) { b = far; }
  } }
  return vec3f(sqrt(a), sqrt(b) - sqrt(a), own);
}
fn soft(p: vec2f, z: f32) -> f32 { return cloudy(vec3f(p, z)); }
// How much blood wells over the edge there, the same for the cut and for the skin beside it. `ring`: a place on the edge, in millimetres.
fn lip(ring: vec2f, seed: f32, far: f32) -> f32 {
  return 0.55 * soft(turned2(ring, 0.7) * 0.075, seed + far * 0.02) + 0.27 * cloudy(vec3f(ring * 0.23, seed + far * 0.07)) + 0.18 * cloudy(vec3f(ring * 0.7, seed + far * 0.3));
}
// `up`: how much it lies like a bowl; there more blood stands. `q`: where in the section, 1 at its edge. `mm`: how many millimetres 1 is. `dot_mm`: how large a pixel is there.
fn section(q0: vec2f, place: u32, mm: f32, seed: f32, dot_mm: f32, up: f32) -> Raw {
  let r0 = length(q0);
  let p = q0 * mm;
  // nothing in a body is drawn with a ruler, but the skin's own edge stays
  let loose = 1.0 - smoothstep(0.75, 1.0, r0);
  let bend = vec2f(soft(p * 0.11, seed + 3.0), soft(p * 0.11, seed + 13.0)) - 0.5 + 0.35 * (vec2f(soft(p * 0.4, seed + 23.0), soft(p * 0.4, seed + 33.0)) - 0.5);
  let q = q0 + bend * loose * min(4.5 / mm, 0.14);
  let head = SECTION[place];
  let fats = FAT[place];
  let way = q0 / max(r0, 1e-4);
  // front, inner side, back, outer side
  let sides = vec4f(max(way.y, 0.0), max(way.x, 0.0), max(-way.y, 0.0), max(-way.x, 0.0));
  let edge = (1.0 - r0) * mm;
  let skin = head.x * (0.75 + 0.9 * soft(way * 5.0, seed));
  let fat = dot(fats, sides * sides) * (0.45 + 1.15 * soft(way * 1.7, seed + 5.0));
  let fine = 1.0 - smoothstep(0.25, 0.8, dot_mm);
  let finest = 1.0 - smoothstep(0.08, 0.3, dot_mm);
  // what lies over the muscles, nearest first
  var best = 1e3; var second = 1e3; var own = vec4f(0.0); var turn = 0.0; var id = 0;
  var top = -1; var inside = 1e3; var within = vec2f(0.0);
  var clear_ = 1e3;
  for (var i = i32(head.z); i < i32(head.w); i++) {
    let a = PARTS[i * 2]; let b = PARTS[i * 2 + 1];
    let d = turned2(q - a.xy, b.x) / a.zw;
    let l = length(d);
    if (b.y < 0.5) {
      let v = (l - 1.0) * (0.5 * min(a.z, a.w) + 0.5 * sqrt(a.z * a.w));
      if (v < best) { second = best; best = v; own = a; turn = b.x; id = i; } else if (v < second) { second = v; }
    } else {
      let v = (l - 1.0) * min(a.z, a.w) * mm;
      if (v < 0.0 && (v < inside || top < 0)) { top = i; inside = v; within = d; }
      if (b.y != 1.0 && b.y != 2.0) { clear_ = min(clear_, v); } else { clear_ = min(clear_, v + 1.0); }
    }
  }
  var o = Raw(vec3f(0.0), 0.4, 0.0, 1.0);
  let wave = vec2f(soft(p * 0.7, seed + 140.0), soft(p * 0.7, seed + 150.0)) - 0.5;
  // a finger's are smaller
  let small = 1.0 + 0.9 * (1.0 - smoothstep(8.0, 20.0, mm));
  let lump = cells(p * 0.30 * small + wave * 0.9 + seed);
  let lump2 = cells(p * 0.72 * small + wave * 1.3 + 31.0 + seed);
  // fat: soft wet grains, large and small, with a little blood between them
  let round1 = saturate(1.0 - lump.x * lump.x * 1.5);
  let round2 = saturate(1.0 - lump2.x * lump2.x * 1.5);
  let between = (1.0 - smoothstep(0.0, 0.22, lump.y)) * 0.8 + (1.0 - smoothstep(0.0, 0.25, lump2.y)) * 0.35 * fine;
  o.color = mix(vec3f(0.50, 0.30, 0.125), vec3f(0.60, 0.40, 0.190), round2 * 0.6 + 0.4 * lump.z);
  o.color = mix(o.color, vec3f(0.40, 0.150, 0.065), saturate(between) * 0.55);
  o.rough = 0.34;
  o.high = (0.75 * round1 * (0.6 + 0.7 * lump.z) + 0.22 * round2 * fine) / small;
  // muscles, each in its own pale skin
  let depth = edge - skin - fat;
  if (place != 3u && best < 1e2) {
    let gap = (second - best) * 0.5 * mm;
    let to_edge = min(min(gap, depth), clear_ - 0.4);
    let sheath = 0.12 + 0.55 * smoothstep(0.35, 0.75, soft(p * 0.16, seed + 50.0));
    if (to_edge > 0.0) {
      let t = PARTS[id * 2 + 1].z;
      // bundles are longer one way, and lie another way in each muscle
      let lie = turned2(p + bend * 5.0, t * 9.0) + wave * 0.8;
      let big = cells(lie * vec2f(0.15, 0.23) + t * 40.0);
      let small_ = cells(lie * vec2f(0.62, 0.88) + t * 17.0);
      let line1 = 1.0 - smoothstep(0.02, 0.13, big.y);
      let line2 = (1.0 - smoothstep(0.03, 0.20, small_.y)) * fine;
      let thread = mix(0.5, soft(lie * 5.0, t * 9.0) * 0.6 + soft(lie * 11.0, t * 5.0) * 0.4, finest);
      var c = mix(vec3f(0.115, 0.0085, 0.0075), vec3f(0.215, 0.022, 0.017), 0.25 + 0.5 * t + 0.5 * (big.z - 0.5));
      c *= 0.78 + 0.30 * small_.z * fine + 0.30 * (thread - 0.5) + 0.07;
      c = mix(c, vec3f(0.34, 0.105, 0.078), line1 * 0.22 + line2 * 0.05);
      // fat between the bundles here and there
      c = mix(c, vec3f(0.52, 0.27, 0.11), line1 * smoothstep(0.62, 0.76, soft(p * 0.13, seed + 71.0)) * 0.25);
      let inside_ = smoothstep(sheath * 0.5, sheath, to_edge);
      let film = mix(vec3f(0.40, 0.19, 0.145), vec3f(0.52, 0.35, 0.28), soft(p * 0.3, seed + 52.0));
      c = mix(film, c, inside_);
      o.color = mix(o.color, c, smoothstep(0.0, 0.15 + dot_mm, to_edge));
      o.rough = 0.31;
      // drawn back at its rim, full in the middle
      let full = 1.0 - exp(-max(to_edge, 0.0) / (2.2 + 3.0 * t));
      o.high = -0.6 + 2.6 * full * (0.5 + t) + 0.45 * saturate(1.0 - big.x * big.x) + 0.16 * saturate(1.0 - small_.x * small_.x * 1.6) * fine + 0.05 * (thread - 0.5);
    }
    // the strong skin round all of them
    let fascia = 1.0 - smoothstep(0.15, 0.40 + dot_mm, abs(depth));
    o.color = mix(o.color, vec3f(0.52, 0.36, 0.29), fascia * 0.65);
    o.high += fascia * 0.25;
  }
  // sinews, vessels, nerves and bone
  if (top >= 0) {
    let a = PARTS[top * 2]; let b = PARTS[top * 2 + 1];
    let kind = i32(b.y + 0.5);
    let deep = -inside;
    let l = length(within);
    let n = soft(p * 0.9, seed + 80.0);
    if (kind == 1 || kind == 2) {
      let hollow = b.z + 0.10 * (soft(within * 2.6, seed + 91.0) - 0.5);
      let pores = cells(p * 2.2 + 5.0);
      let hard = vec3f(0.62, 0.47, 0.31) * (0.86 + 0.20 * n) * (1.0 - 0.22 * (1.0 - smoothstep(0.05, 0.25, pores.x)) * finest);
      let mesh = cells(p * vec2f(0.95, 0.80) + 11.0);
      let bars = 1.0 - smoothstep(0.06, 0.30, mesh.y);
      let red = mix(vec3f(0.155, 0.014, 0.010), vec3f(0.30, 0.080, 0.032), soft(p * 0.35, seed + 95.0));
      let near_wall = smoothstep(hollow - 0.42, hollow, l);
      let web = bars * max(near_wall, f32(kind == 2)) ;
      let inner = mix(red, vec3f(0.55, 0.36, 0.22), web * 0.85);
      let wall = smoothstep(hollow - 0.03, hollow + 0.03, l);
      o.color = mix(inner, hard, wall);
      // the thin skin on the bone
      o.color = mix(o.color, vec3f(0.30, 0.075, 0.055), (1.0 - smoothstep(0.1, 0.45, deep)) * 0.8);
      o.rough = mix(mix(0.22, 0.45, web), 0.36, wall);
      o.high = 1.0 + mix(-1.8 + 0.9 * web, 0.25 * n, wall);
    } else if (kind == 3) {
      let wall = smoothstep(0.58, 0.66, l);
      o.color = mix(vec3f(0.030, 0.0012, 0.0012), mix(vec3f(0.62, 0.34, 0.27), vec3f(0.45, 0.13, 0.10), smoothstep(0.8, 0.95, l)), wall);
      o.high = mix(-2.5, 1.6, wall);
      o.rough = mix(0.10, 0.30, wall);
    } else if (kind == 4) {
      // a vein falls together
      let flat_ = length(within * vec2f(1.0, 1.9 + n));
      let wall = smoothstep(0.62, 0.72, flat_);
      o.color = mix(vec3f(0.022, 0.0012, 0.0020), vec3f(0.30, 0.115, 0.105), wall);
      o.high = mix(-1.6, 0.4, wall);
      o.rough = mix(0.10, 0.30, wall);
    } else if (kind == 5) {
      let strands = cells(p * 1.35 + 60.0);
      let strand = smoothstep(0.10, 0.30, strands.y) * (1.0 - smoothstep(0.80, 0.92, l));
      o.color = mix(vec3f(0.46, 0.25, 0.15), vec3f(0.74, 0.60, 0.38), strand);
      o.high = 0.9 + 0.6 * strand;
      o.rough = 0.28;
    } else if (kind == 6) {
      let strands = cells(p * 2.1 + wave + 90.0);
      o.color = mix(vec3f(0.58, 0.45, 0.36), vec3f(0.70, 0.61, 0.50), smoothstep(0.0, 0.16, strands.y) * (0.6 + 0.4 * strands.z)) * (1.0 - 0.45 * (1.0 - smoothstep(0.1, 0.5, deep)));
      o.high = 1.2 * smoothstep(0.0, 0.5, deep) + 0.10 * smoothstep(0.0, 0.3, strands.y);
      o.rough = 0.24;
    } else if (kind == 7) {
      // the windpipe: wet and pale within a ring of gristle that is open behind
      let ring = smoothstep(0.70, 0.74, l) * (1.0 - smoothstep(0.90, 0.95, l)) * smoothstep(-0.75, -0.55, within.y);
      let skin_ = smoothstep(0.60, 0.64, l);
      o.color = mix(mix(vec3f(0.012, 0.0015, 0.0015), vec3f(0.38, 0.12, 0.10), skin_), vec3f(0.60, 0.56, 0.47), ring);
      o.high = mix(-9.0, mix(0.4, 1.8, ring), skin_);
      o.rough = 0.22;
    } else if (kind == 8) {
      let bone = smoothstep(0.74, 0.80, l);
      let c = within / vec2f(0.46, 0.40);
      let cord = 1.0 - smoothstep(0.94, 1.0, length(c));
      // grey within white, with four horns
      let grey = 1.0 - smoothstep(0.0, 0.12, min(abs(abs(c.x) - 0.30) - 0.09 - 0.05 * c.y, 1.0) + max(abs(c.y) - 0.55, 0.0)) * smoothstep(0.0, 0.10, max(abs(c.y) - 0.08, abs(c.x) - 0.3));
      o.color = mix(mix(vec3f(0.07, 0.008, 0.007), mix(vec3f(0.70, 0.60, 0.48), vec3f(0.42, 0.27, 0.22), grey * 0.7), cord), vec3f(0.60, 0.45, 0.30), bone);
      o.high = mix(mix(-2.0, 0.6, cord), 1.0, bone);
      o.rough = 0.24;
    } else {
      let grains = cells(p * 0.6 + 44.0);
      let folds = 1.0 - smoothstep(0.02, 0.25, grains.y);
      let tint = select(vec3f(0.17, 0.028, 0.018), vec3f(0.36, 0.13, 0.10), kind == 9);
      o.color = tint * (0.7 + 0.5 * grains.z) * (1.0 - 0.45 * folds);
      if (kind == 9) { o.color = mix(vec3f(0.02), o.color, smoothstep(0.25, 0.4, length(within * vec2f(0.7, 1.6)))); }
      o.high = 0.8 - 0.9 * folds;
      o.rough = 0.26;
    }
  }
  // under the outermost line the true skin: pale, tough, with small lumps of fat reaching into it
  let teeth = 0.35 * (soft(p * 1.1, seed + 40.0) - 0.5) * head.x;
  let in_skin = 1.0 - smoothstep(skin - 0.10, skin + 0.10 + dot_mm * 0.5, edge + teeth);
  let hide = mix(vec3f(0.60, 0.33, 0.255), vec3f(0.50, 0.215, 0.165), smoothstep(0.5, 1.0, edge / max(skin, 0.01))) * (0.92 + 0.16 * soft(p * 3.0, seed));
  o.color = mix(o.color, hide, in_skin);
  o.high = mix(o.high, 1.3, in_skin);
  o.rough = mix(o.rough, 0.42, in_skin);
  // blood: a glaze on all of it, and thick where it stands low
  let flow = max(0.085, 2.6 / mm);
  let bent_ = p + 5.0 * (vec2f(soft(p * 0.17, seed + 61.0), soft(p * 0.17, seed + 67.0)) - 0.5);
  let much = soft(turned2(bent_, 0.6) * flow, seed + 7.0) * 0.55 + soft(turned2(bent_, 1.9) * flow * 2.3, seed + 17.0) * 0.30 + soft(turned2(bent_, 2.9) * flow * 5.1, seed + 19.0) * 0.15;
  let thin_ = 0.6 * soft(turned2(p, 0.9) * flow * 1.7, seed + 27.0) + 0.4 * soft(turned2(p, 2.2) * flow * 6.0, seed + 37.0);
  // on the muscles a film, on fat and skin it comes in patches: pale fat under a thin red film would be orange
  let on_pale = max(in_skin, 1.0 - smoothstep(-0.3, 0.5, depth));
  let glaze = mix(0.50 + 0.46 * smoothstep(0.36, 0.62, thin_ - 0.05 * o.high), 0.30 + 0.62 * smoothstep(0.40, 0.64, thin_ - 0.04 * o.high), on_pale);
  o.color = mix(o.color, mix(o.color * vec3f(0.72, 0.13, 0.10), vec3f(0.33, 0.060, 0.034), on_pale * 0.85), glaze);
  // it wells over the edge where it runs down outside
  let wells = (lip(way * mm + 2.5 * wave, seed, 0.0) - 0.455 + 0.10 * (soft(p * 0.5, seed + 77.0) - 0.5)) * 9.0 - edge / 7.0;
  let stands = smoothstep(0.0, 1.6, max((much - 0.535 + 0.045 * up) * 14.0 - o.high * 0.55, wells * 2.2));
  o.color = mix(o.color, mix(vec3f(0.215, 0.0085, 0.0060), vec3f(0.105, 0.0030, 0.0024), stands), stands * 0.95);
  // from afar all of it is one red, and paler at the rim
  let afar = smoothstep(0.9, 4.0, dot_mm) * 0.85;
  o.color = mix(o.color, mix(vec3f(0.150, 0.0085, 0.0070), vec3f(0.330, 0.105, 0.060), on_pale * (1.0 - stands)), afar);
  o.high = mix(o.high, 0.3 + (much - 0.53 + 0.045 * up) * 5.0, stands);
  o.rough = mix(mix(o.rough, 0.25, glaze * 0.7), 0.14, stands);
  return o;
}
// A bone that stands out of the flesh. `up`: how high it is there, of ten millimetres; the shader knows its side by its normal.
fn bone_side(p: vec2f, up: f32, seed: f32) -> Raw {
  let along = up * 10.0;
  let scraped = soft(vec2f((p.x + p.y) * 0.8, along * 0.35), seed + 3.0);
  let blood = smoothstep(0.42, 0.62, soft(vec2f((p.x - p.y) * 0.55, along * 0.16), seed + 9.0) + 0.22 - 0.055 * along);
  var c = mix(vec3f(0.60, 0.42, 0.28), vec3f(0.42, 0.17, 0.115), smoothstep(0.45, 0.7, scraped));
  c = mix(c, vec3f(0.115, 0.0035, 0.003), blood * 0.9);
  return Raw(c, mix(0.36, 0.12, blood), 0.35 * blood + 0.15 * scraped, 1.0);
}
fn joined(a: f32, b: f32) -> f32 {
  let k = 0.35;
  let h = max(k - abs(a - b), 0.0) / k;
  return max(a, b) + h * h * k * 0.25 * clamp(min(a, b) / k, 0.0, 1.0);
}
// How thick the blood is on the skin, 0 to 1, `far` millimetres from the edge. It wets the edge all round, and where it falls from there it runs down in threads that swell at their
// ends. `runs`: how steeply down it goes.
fn deep(q: vec2f, far: f32, mm: f32, runs: f32, seed: f32, dot_mm: f32) -> f32 {
  let turn = atan2(q.y, q.x) / 6.2831853 + 0.5;
  let p = normalize(q + vec2f(1e-5)) * mm;
  let down = max(runs, 0.0);
  // the wet edge, torn, and wider where it falls
  // one sheet with a soft lower edge, deepest where the threads leave it
  let torn = 0.68 * soft(turned2(p, 0.7) * 0.075, seed) + 0.32 * soft(p * 0.15, seed + 4.0);
  // where it doesn't fall it only wets the edge: narrow and frayed
  let falls = smoothstep(-0.2, 0.3, runs);
  let fray = (soft(turned2(p, 1.1) * 0.55, seed + 21.0) - 0.45) * 7.0 * (1.0 - falls);
  let collar = fray + mix(0.4, 1.0, falls) * (0.8 + (24.0 + 95.0 * down) * max(torn - 0.36, 0.0) + (1.5 + 7.0 * down) * (soft(p * 0.21, seed + 14.0) - 0.4));
  var thick = mix(0.42, 0.85, falls) * (1.0 - smoothstep(collar * 0.6, max(collar, 0.3), far));
  // threads, each in its own lane round the limb
  let many = max(floor(mm * 6.2831853 / 9.0), 5.0);
  let lane = turn * many;
  let wide = max(length(q), 1.0) * mm * 6.2831853 / many;
  for (var i = -1; i <= 1; i++) {
    let own = floor(lane) + f32(i);
    let k = three(vec3i(i32((own + many) % many), i32(seed * 10.0), 3));
    let m = three(vec3i(i32((own + many) % many), i32(seed * 10.0), 11));
    let steep = smoothstep(0.08, 0.7, down);
    let long = (14.0 + 330.0 * k.x * k.x * k.x) * steep;
    if (k.y < 0.45 - 0.5 * smoothstep(0.42, 0.62, lip(vec2f(cos((own + 0.5) / many * 6.2831853 - 3.1415927), sin((own + 0.5) / many * 6.2831853 - 3.1415927)) * mm, seed, 0.0)) || far > long + 6.0 || steep < 0.02) { continue; }
    let sway = (cloudy(vec3f(far * 0.03, k.x * 90.0, seed)) - 0.5) * 7.0 + (cloudy(vec3f(far * 0.12, k.y * 90.0, seed)) - 0.5) * 1.6;
    let off = (lane - own - 0.5 - (k.z - 0.5) * 0.6) * wide - sway * smoothstep(0.0, 30.0, far);
    // broad where it leaves the edge, a thread on the way, a drop at its end
    let strong = (1.2 + 2.6 * m.x * m.x) * mix(1.5, 0.55, saturate(far / max(long, 1.0)));
    let half_ = strong * (0.8 + 0.5 * cloudy(vec3f(far * 0.07, k.z * 50.0, seed)) + 2.4 * exp(-far * 0.10));
    // never so thin that it breaks into dots
    let thread = off / max(half_, min(dot_mm, 6.0) * 1.1);
    let end = strong * 1.5 + 0.45;
    let drop = length(vec2f(off, (far - long) * select(0.30, 0.9, far > long))) / end;
    let body_ = (1.0 - thread * thread) * (1.0 - smoothstep(long - 2.0, long, far)) * (0.35 + 0.5 * cloudy(vec3f(far * 0.05, k.z * 70.0, seed)));
    // all of it is one liquid: where two meet there is no seam
    thick = joined(thick, joined(body_, 1.0 - drop * drop));
  }
  return thick;
}
fn rise(thick: f32) -> f32 { let t = saturate(thick); return 1.35 * t * (2.0 - t); }
// What one sees of it, `thick` as deep.
fn bleeds(thick: f32, q: vec2f, far: f32, mm: f32, runs: f32, seed: f32, dot_mm: f32) -> Raw {
  let sheet = vec2f((atan2(q.y, q.x) / 6.2831853 + 0.5) * mm * 6.2831853, far);
  let down = max(runs, 0.0);
  // smeared thin
  let smear = 0.85 * smoothstep(0.30, 0.62, soft(turned2(sheet, 0.5) * 0.11, seed + 5.0)) * (0.55 + 0.45 * soft(turned2(sheet, 1.4) * 0.8, seed + 6.0)) * exp(-far * mix(0.050, 0.022, down)) * (1.0 - smoothstep(6.0, 21.0 + 250.0 * down, far));
  let t = saturate(thick);
  let film = smoothstep(0.0, max(0.12, dot_mm * 0.25), thick);
  let color = mix(vec3f(0.250, 0.0115, 0.0080), vec3f(0.072, 0.0021, 0.0018), smoothstep(0.05, 0.65, t));
  return Raw(mix(vec3f(0.20, 0.012, 0.009), color, film), mix(0.38, max(0.15 + 0.4 * saturate(dot_mm * 0.5), 0.45 - 0.4 * saturate(runs + 0.5)), film), rise(thick), max(film * min(1.0, 1.6 / max(dot_mm, 1e-3)) * mix(0.80, 0.985, smoothstep(0.0, 0.4, t)), smear));
}
// A drop that hangs from the edge.
fn hangs() -> Raw { return Raw(vec3f(0.125, 0.0036, 0.0030), 0.22, 0.0, 1.0); }
