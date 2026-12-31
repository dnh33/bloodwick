// Marks (kit.Mark): each is a box, and what is solid inside it gets the mark, from the depth and the normals of the picture. All of them are drawn
// into one picture before the light, which looks into it once for each pixel, so many marks cost no more there than one. That picture has two halves,
// one below the other or side by side (marked.wgsl): colour and how much it covers; how rough, how high and what the corners see of the sky.
// The light has no place for another picture, so this one stands in the place of the sky's and brings it along.
// Behind frame.wgsl and lens' NORMAL_WGSL. After a change: node kit/plain/make-shader.mjs

@group(1) @binding(0) var depth_seen: texture_depth_2d;
@group(1) @binding(1) var normals: texture_2d<f32>;
@group(1) @binding(2) var sky: texture_2d<f32>;
@group(1) @binding(3) var letters: texture_2d<f32>;
@group(1) @binding(4) var soft_: sampler;

const BLOOD = 0u;
const SOOT = 1u;
const SCRATCHES = 2u;
// The first of all is no mark: it lays the sky over the second half.
const SKY = 9u;

struct Spot {
  @builtin(position) at: vec4f,
  // 1 in the second half
  @location(0) @interpolate(flat) second: u32,
  // its middle, and which stain it is
  @location(1) @interpolate(flat) mid: vec4f,
  // half of it to the right and up, metres, and how wet and how much
  @location(2) @interpolate(flat) right: vec4f,
  @location(3) @interpolate(flat) up: vec4f,
  // half its depth, and how far it runs
  @location(4) @interpolate(flat) out_: vec4f,
  @location(5) @interpolate(flat) color: vec4f,
  // a letter: its place among all, and how wide and high it is, metres. Width 0: none
  @location(6) @interpolate(flat) letter: vec4f,
}

fn beside() -> bool { return frame.size.x < frame.size.y; }
// From the whole picture into one of its halves.
fn into_half(c: vec4f, second: bool) -> vec4f {
  if (beside()) { return vec4f((c.x + select(-c.w, c.w, second)) * 0.5, c.yzw); }
  return vec4f(c.x, (c.y + select(c.w, -c.w, second)) * 0.5, c.zw);
}

@vertex fn vs(@builtin(vertex_index) vertex: u32, @location(0) mid: vec4f, @location(1) right: vec4f, @location(2) up: vec4f, @location(3) out_: vec4f, @location(4) color: vec4f, @location(5) letter: vec4f) -> Spot {
  if (u32(mid.w) == SKY) {
    let corner = vec2f(select(-1.0, 1.0, vertex == 2u || vertex == 4u || vertex == 5u), select(-1.0, 1.0, vertex == 1u || vertex == 2u || vertex == 4u));
    return Spot(into_half(vec4f(select(vec2f(0.0), corner, vertex < 6u), 0.5, 1.0), true), 1u, mid, right, up, out_, color, letter);
  }
  // six sides, and all of it again for the second half
  let i = vertex % 36u;
  let side = i / 6u;
  let k = i % 6u;
  let a = select(-1.0, 1.0, k == 1u || k == 2u || k == 4u);
  let b = select(-1.0, 1.0, k == 2u || k == 4u || k == 5u);
  let s = select(-1.0, 1.0, side >= 3u);
  // turned so that each side is seen against the clock from outside
  var c = vec3f(a * s, b, s);
  if (side % 3u == 1u) { c = c.zxy; } else if (side % 3u == 2u) { c = c.yzx; }
  let place = mid.xyz + right.xyz * c.x + up.xyz * c.y + out_.xyz * c.z;
  return Spot(into_half(frame.matrix * vec4f(place, 1.0), vertex >= 36u), select(0u, 1u, vertex >= 36u), mid, right, up, out_, color, letter);
}

fn mixed(v: u32) -> u32 {
  let s = v * 747796405u + 2891336453u;
  let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
fn luck(c: vec2i, seed: u32) -> f32 { return f32(mixed(bitcast<u32>(c.x) + mixed(bitcast<u32>(c.y) + mixed(seed))) >> 8u) / 16777215.0; }
fn cloud(p: vec2f, seed: u32) -> f32 {
  let c = vec2i(floor(p));
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(luck(c, seed), luck(c + vec2i(1, 0), seed), u.x), mix(luck(c + vec2i(0, 1), seed), luck(c + vec2i(1, 1), seed), u.x), u.y);
}
// Two shapes that flow into one another. Both say how far inside a place is, metres, below 0 outside.
fn joined(a: f32, b: f32, soft: f32) -> f32 {
  let h = saturate(0.5 + 0.5 * (a - b) / soft);
  return mix(b, a, h) + soft * h * (1.0 - h);
}

// Drops around a splash, thinner and longer the farther out. `r`: how large the splash is.
fn drops(p: vec2f, r: f32, wide: f32, seed: u32) -> f32 {
  let c = vec2i(floor(p / wide));
  let mid = (vec2f(c) + 0.3 + 0.4 * vec2f(luck(c, seed + 1u), luck(c, seed + 2u))) * wide;
  let far = length(mid) / r;
  if (luck(c, seed + 3u) > 0.85 * exp(-1.3 * max(far - 0.8, 0.0))) { return -1.0; }
  let way = mid / max(length(mid), 1e-5);
  let k = luck(c, seed + 4u);
  let size = wide * (0.05 + 0.21 * k * k);
  let to = p - mid;
  // drawn out along the way it flew
  let along = dot(to, way) / (1.0 + 0.9 * smoothstep(1.0, 2.4, far));
  return size - length(vec2f(along, dot(to, vec2f(-way.y, way.x))));
}
// What runs down from places as wide as `r` around the middle: `v` metres down, `u` to the side.
fn runs_from(u: f32, v: f32, r: f32, wide: f32, long: f32, seed: u32) -> f32 {
  var most = -1.0;
  let c = i32(floor(u / wide));
  for (var i = c - 1; i <= c + 1; i++) {
    let k = luck(vec2i(i, 0), seed + 11u);
    let mid = (f32(i) + 0.2 + 0.6 * luck(vec2i(i, 1), seed + 11u)) * wide;
    if (abs(mid) > r * 0.92 || luck(vec2i(i, 2), seed + 11u) < 0.25) { continue; }
    let from_ = sqrt(max(r * r - mid * mid, 0.0)) * 0.55;
    let len = long * (0.18 + 0.82 * k);
    let t = (v - from_) / max(len, 1e-4);
    let thick = 0.0024 + 0.0040 * luck(vec2i(i, 3), seed + 11u);
    let bent_ = (cloud(vec2f(v * 24.0, f32(i) * 7.3), seed + 12u) - 0.5) * 0.007;
    let line = thick * (1.0 - 0.45 * saturate(t)) + thick * 1.6 * exp(-max(v - from_, 0.0) / 0.014) - abs(u - mid - bent_);
    // it stops in a drop
    let end = vec2f(u - mid - bent_, (v - from_ - len) * 0.6);
    most = max(most, max(select(line, -1.0, t < 0.0 || t > 1.0), thick * 1.45 - length(end)));
  }
  return most;
}
fn splash(p: vec2f, size: f32, down: vec2f, long: f32, seed: u32) -> f32 {
  let r = size * 0.36;
  let off = vec2f(cloud(p / r * 1.7, seed), cloud(p / r * 1.7, seed + 5u)) - 0.5;
  let fine = vec2f(cloud(p / r * 5.5, seed + 6u), cloud(p / r * 5.5, seed + 7u)) - 0.5;
  let q = p + off * r * 0.75 + fine * r * 0.20;
  var d = r * 0.80 - length(q);
  // fingers that shot out of it
  let many = 17.0;
  let turn = atan2(p.y, p.x + 1e-7) / 6.2831853 * many;
  for (var i = -1; i <= 1; i++) {
    let n = i32(floor(turn)) + i;
    let own = vec2i((n + 34) % 17, 0);
    let k = luck(own, seed + 8u);
    let a = (f32(n) + 0.25 + 0.5 * luck(own, seed + 9u)) / many * 6.2831853;
    let way = vec2f(cos(a), sin(a));
    let along = dot(p, way);
    let side = dot(p, vec2f(-way.y, way.x)) + (cloud(vec2f(along / r * 4.0, f32(n)), seed + 10u) - 0.5) * r * 0.10;
    let len = r * (0.62 + 1.25 * k * k * k * k);
    let thick = r * (0.022 + 0.050 * luck(own, seed + 13u));
    let line = thick * (1.25 - 0.95 * saturate(along / len)) - abs(side);
    d = joined(d, max(select(line, -1.0, along < 0.0 || along > len), thick * 0.75 - length(vec2f(along - len, side))), r * 0.05);
  }
  d = max(d, max(drops(p, r, size * 0.13, seed + 20u), drops(p + 7.7, r, size * 0.055, seed + 40u)));
  if (long > 0.0) {
    let u = dot(p, vec2f(-down.y, down.x));
    let v = dot(p, down);
    d = joined(d, runs_from(u, v, r, max(size * 0.07, 0.012), long, seed + 60u), 0.0025);
  }
  return d;
}
// How far inside a letter's strokes, metres. It is written by hand: nothing in it is quite straight or quite as wide as elsewhere.
fn letter_at(p: vec2f, letter: vec4f) -> f32 {
  let uv = vec2f(p.x / letter.z + 0.5, 0.5 - p.y / letter.w);
  if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) { return -letter.w * 0.09; }
  let there = textureSampleLevel(letters, soft_, letter.xy + uv * vec2f(23.0 / 384.0, 35.0 / 216.0), 0.0).r;
  // the atlas knows 0.56 of a third of its height from end to end
  return (there - 0.5) * 0.56 * letter.w / 3.0;
}
fn written(p: vec2f, letter: vec4f, seed: u32) -> f32 {
  let h = letter.w;
  let slow = vec2f(cloud(p / h * 3.0, seed), cloud(p / h * 3.0, seed + 1u)) - 0.5;
  let quick = vec2f(cloud(p / h * 17.0, seed + 2u), cloud(p / h * 17.0, seed + 3u)) - 0.5;
  return letter_at(p + slow * h * 0.13 + quick * h * 0.022, letter) + (cloud(p / h * 5.0, seed + 4u) - 0.15) * h * 0.034;
}
// What runs out of a letter, from the lowest stroke at two places of it.
fn runs_of(p: vec2f, letter: vec4f, long: f32, seed: u32) -> f32 {
  var most = -1.0;
  for (var i = 0; i < 2; i++) {
    let x = letter.z * (f32(i) * 0.36 - 0.18 + (luck(vec2i(i, 1), seed) - 0.5) * 0.26);
    if (luck(vec2i(i, 2), seed) < 0.3) { continue; }
    for (var j = 0; j < 7; j++) {
      let y = letter.w * (-0.30 + 0.085 * f32(j));
      if (written(vec2f(x, y), letter, seed) < letter.w * 0.004) { continue; }
      let len = long * (0.15 + 0.85 * luck(vec2i(i, 3), seed));
      let t = (y - p.y) / max(len, 1e-4);
      let thick = letter.w * (0.014 + 0.014 * luck(vec2i(i, 4), seed));
      let side = p.x - x - (cloud(vec2f(p.y * 24.0, f32(i) * 7.3), seed + 5u) - 0.5) * 0.006;
      let line = thick * (1.0 - 0.4 * saturate(t)) - abs(side);
      most = max(most, max(select(line, -1.0, t < 0.0 || t > 1.0), thick * 1.4 - length(vec2f(side, (y - p.y - len) * 0.6))));
      break;
    }
  }
  return most;
}
// Grooves side by side, each begun and ended by itself.
fn grooves(p: vec2f, half_: vec2f, seed: u32) -> f32 {
  var most = -1.0;
  let many = 4 + i32(luck(vec2i(0, 0), seed) * 1.99);
  let gap = 1.7 * half_.x / f32(many);
  for (var i = 0; i < many; i++) {
    let k = vec2f(luck(vec2i(i, 1), seed), luck(vec2i(i, 2), seed));
    let lean = (cloud(vec2f(p.y / half_.y * 1.3, 0.5), seed + 3u) - 0.5) * half_.x * 0.7;
    let own = (cloud(vec2f(p.y / half_.y * 9.0, f32(i) * 5.7), seed + 4u) - 0.5) * gap * 0.13;
    let x = (f32(i) + 0.5) * gap - 0.85 * half_.x + (k.x - 0.5) * gap * 0.35 + lean + own;
    let top = half_.y * (0.95 - 0.35 * k.x);
    let end = -half_.y * (0.95 - 0.50 * k.y);
    let t = (top - p.y) / max(top - end, 1e-4);
    if (t < 0.0 || t > 1.0) { continue; }
    // pressed in at once, let go slowly
    let press = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.35, 1.0, t)) * (0.7 + 0.6 * cloud(vec2f(p.y * 90.0, f32(i)), seed + 5u));
    most = max(most, clamp(half_.x * 0.045, 0.0008, 0.0060) * press - abs(p.x - x) - 0.0001);
  }
  return most;
}

struct Lies { color: vec3f, cover: f32, rough: f32, high: f32 }

@fragment fn fs(s: Spot) -> @location(0) vec4f {
  let size = vec2i(frame.size.xy);
  var at = vec2i(s.at.xy);
  if (s.second == 1u) { at -= select(vec2i(0, size.y), vec2i(size.x, 0), beside()); }
  // what reaches over into the other half
  if (any_below(at) || at.x >= size.x || at.y >= size.y) { return vec4f(0.0); }
  let uv = (vec2f(at) + 0.5) * frame.size.zw;
  if (u32(s.mid.w) == SKY) { return vec4f(0.0, 0.0, sky_at(uv), 1.0); }
  let z = textureLoad(depth_seen, at, 0);
  if (z <= 0.0) { return vec4f(0.0); }
  let far = frame.matrix[3].z / z;
  let ndc = uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0) - frame.shake.xy;
  let place = (frame.ahead.xyz + frame.right.xyz * ndc.x + frame.up.xyz * ndc.y) * far;
  let to = place - s.mid.xyz;
  let half_ = vec3f(length(s.right.xyz), length(s.up.xyz), length(s.out_.xyz));
  let right = s.right.xyz / half_.x;
  let up = s.up.xyz / half_.y;
  let out_ = s.out_.xyz / half_.z;
  let p = vec2f(dot(to, right), dot(to, up));
  let off = abs(dot(to, out_)) / half_.z;
  if (abs(p.x) >= half_.x || abs(p.y) >= half_.y || off >= 1.0) { return vec4f(0.0); }
  let n = unpack_normal(textureLoad(normals, at, 0).zw);
  // not on what turns its side to it
  let faces = smoothstep(0.10, 0.40, dot(n, out_)) * (1.0 - smoothstep(0.75, 1.0, off));
  if (faces <= 0.0) { return vec4f(0.0); }

  let which = u32(s.mid.w);
  let seed = u32(s.color.w) * 97u;
  let wet = s.right.w;
  // metres that a pixel covers here
  let spot = far * 2.0 * length(frame.up.xyz) * frame.size.w / max(abs(dot(n, normalize(place))), 0.25);
  // which way is down on it, and how steep it is
  let fall = vec2f(-right.y, -up.y);
  let steep = length(fall);
  let down = select(vec2f(0.0, -1.0), fall / max(steep, 1e-4), steep > 0.05);
  let small = min(half_.x, half_.y);
  let is_letter = s.letter.z > 0.0;
  let runs = select(0.0, s.out_.w, which == BLOOD) * smoothstep(0.25, 0.7, steep);
  // a letter stands at the top of its box, and what runs out of it below
  let on = vec2f(p.x, p.y - (half_.y - s.letter.w * 0.5));
  // so far it is to the edge of the box: nothing is cut off there
  let edge = min(half_.x - abs(p.x), half_.y - abs(p.y));

  var lies: Lies;
  if (which == SOOT && !is_letter) {
    // denser towards where the flame was, and drawn upwards on a wall
    var q = p / vec2f(half_.x, half_.y);
    let high = -dot(p, down) / max(abs(down.x) * half_.x + abs(down.y) * half_.y, 1e-4);
    let turned = vec2f(cloud(p / small * 1.6, seed), cloud(p / small * 1.6, seed + 1u)) - 0.5;
    q += turned * 0.45;
    let around = mix(length(q), length(vec2f(q.x * (1.05 + 0.45 * high), max(-high - 0.35 + turned.y * 0.2, 0.0) * 1.7 + max(high + 0.2, 0.0) * 0.80)), smoothstep(0.25, 0.7, steep));
    let wisps = 0.55 * cloud(p / small * vec2f(4.5, 2.6), seed + 2u) + 0.30 * cloud(p / small * vec2f(11.0, 6.0), seed + 3u) + 0.15 * cloud(p / small * 27.0, seed + 4u);
    let dense = saturate(1.15 - around) * (0.45 + 1.1 * wisps);
    let grain = mix(cloud(p * 900.0, seed + 5u), 0.5, smoothstep(0.0004, 0.0016, spot));
    lies = Lies(s.color.rgb * (0.8 + 0.4 * wisps), 0.97 * smoothstep(0.0, 1.05, dense * (0.9 + 0.2 * grain)) * saturate(edge / (small * 0.12)), 0.95, 0.0);
  } else {
    var d = -1.0;
    if (which == SCRATCHES && !is_letter) { d = grooves(p, half_.xy, seed); }
    else if (is_letter) {
      d = written(on, s.letter, seed);
      let long = (half_.y * 2.0 - s.letter.w) * 0.95 * runs;
      if (long > 0.0) { d = joined(d, runs_of(on, s.letter, long, seed + 50u), s.letter.w * 0.012); }
    } else {
      // with runs it begins higher, so that there is room for them
      let lift = runs * 0.55;
      let long = (abs(down.x) * half_.x + abs(down.y) * half_.y) * (1.0 + lift) * runs * 0.95;
      d = splash(p + down * small * lift, small * 2.0 * (1.0 - 0.3 * runs), down, long, seed) + (cloud(p * 170.0, seed + 14u) - 0.5) * 0.0025;
    }
    d = min(d, edge - 0.001);
    let soft = max(spot * 0.7, 0.00012);
    let cover = smoothstep(-soft, soft, d);
    if (cover <= 0.0) { return vec4f(0.0); }
    let inside = max(d, 0.0);
    if (which == SCRATCHES) {
      lies = Lies(s.color.rgb * (0.75 + 0.5 * cloud(p * 400.0, seed + 6u)), 0.88 * cover, 0.85, -0.9 * saturate(inside / 0.0015));
    } else if (which == SOOT) {
      // coal takes only on the grain of what it is drawn on
      let grain = mix(cloud(p * 700.0, seed + 5u), 0.55, smoothstep(0.0005, 0.0020, spot));
      lies = Lies(s.color.rgb, cover * smoothstep(0.15, 0.55, grain + saturate(inside / 0.006) * 0.35), 0.92, 0.0);
    } else {
      // thin and light towards the edge, thick and dark where it gathered: in a large splash over a hand's width, in a line over some millimetres
      let gathers = 0.6 * cloud(p / small * 3.1, seed + 8u) + 0.4 * cloud(p / small * 8.0, seed + 9u);
      let body = select(saturate(inside / (small * 0.34)) * (0.35 + 1.1 * gathers), 1.0, is_letter);
      let thick = smoothstep(0.0, 0.007, inside) * mix(0.30, 1.0, saturate(body));
      let pools = cloud(p * 38.0, seed + 6u);
      // it dries where it is thin first, turns brown and dull there, and leaves a dark rim. What is still wet lies in pools with an edge
      let still = smoothstep(1.15 - wet, 1.30 - wet, 0.15 + 0.60 * thick * (0.55 + 0.45 * pools) + 0.40 * pools * wet);
      let rim = (1.0 - smoothstep(0.0006, 0.0030, inside)) * (1.0 - still);
      var color = s.color.rgb * mix(2.1, 0.50, thick * (0.70 + 0.30 * pools));
      color = mix(color * vec3f(0.62, 0.95, 1.15), color, still) * (1.0 - 0.45 * rim);
      let crust = mix(cloud(p * 260.0, seed + 7u), 0.5, smoothstep(0.0010, 0.0040, spot));
      // thin places let what is below through
      let deep = cover * mix(0.62, 0.985, saturate(1.5 * thick + 0.25 * pools));
      lies = Lies(color, deep, mix(0.72 + 0.20 * crust, 0.11, still), mix(0.10 * crust + 0.12 * rim, 0.45 * sqrt(saturate(inside / 0.008)) + 0.12 * pools, still));
    }
  }
  let cover = lies.cover * faces * s.up.w;
  if (s.second == 0u) { return vec4f(lies.color, cover); }
  return vec4f(lies.rough, lies.high, sky_at(uv), cover);
}
fn any_below(at: vec2i) -> bool { return at.x < 0 || at.y < 0; }
// Without a film the lowest level has no such picture.
fn sky_at(uv: vec2f) -> f32 { return select(1.0, textureSampleLevel(sky, soft_, uv, 0.0).r, frame.up.w > 0.5 || frame.right.w > 0.0); }
