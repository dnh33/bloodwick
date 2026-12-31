// What a mark looks like (kit.Mark): splashes, runs, soot and grooves, worked out for each place on it. The marks of a room (marks.wgsl) and those on
// a body (wounds.wgsl) are the same ones. After a change: node kit/plain/make-shader.mjs

const BLOOD = 0u;
const SOOT = 1u;
const SCRATCHES = 2u;
const CUT = 3u;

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
    // a short run is thin, so that on a growing splash it comes bit by bit and not all at once
    let thick = (0.0024 + 0.0040 * luck(vec2i(i, 3), seed + 11u)) * saturate(len / 0.02);
    let bent_ = (cloud(vec2f(v * 24.0, f32(i) * 7.3), seed + 12u) - 0.5) * 0.007;
    let line = thick * (1.0 - 0.45 * saturate(t)) + thick * 1.6 * exp(-max(v - from_, 0.0) / 0.014) - abs(u - mid - bent_);
    // it stops in a drop
    let end = vec2f(u - mid - bent_, (v - from_ - len) * 0.6);
    // and begins round: a small splash may not reach that far, and a straight edge would show
    let begun = select(-1.0, thick * 2.6 - length(vec2f(u - mid - bent_, (v - from_) * 0.8)), t < 0.0);
    most = max(most, max(max(select(line, -1.0, t < 0.0 || t > 1.0), begun), thick * 1.45 - length(end)));
  }
  return most;
}
// `grown`: 1 all of it. Below that the drops are there already, the middle spreads, and then it begins to run.
fn splash(p: vec2f, size: f32, down: vec2f, whole: f32, grown: f32, seed: u32) -> f32 {
  let r = size * 0.36;
  let wide = mix(0.12, 1.0, saturate(grown * 1.5));
  let long = whole * saturate(grown * 1.6 - 0.6);
  let off = vec2f(cloud(p / r * 1.7, seed), cloud(p / r * 1.7, seed + 5u)) - 0.5;
  let fine = vec2f(cloud(p / r * 5.5, seed + 6u), cloud(p / r * 5.5, seed + 7u)) - 0.5;
  let q = p + off * r * 0.75 + fine * r * 0.20;
  var d = r * 0.80 * wide - length(q);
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
    let len = r * (0.62 + 1.25 * k * k * k * k) * wide;
    let thick = r * (0.022 + 0.050 * luck(own, seed + 13u));
    let line = thick * (1.25 - 0.95 * saturate(along / len)) - abs(side);
    d = joined(d, max(select(line, -1.0, along < 0.0 || along > len), thick * 0.75 - length(vec2f(along - len, side))), r * 0.05);
  }
  d = max(d, max(drops(p, r, size * 0.13, seed + 20u), drops(p + 7.7, r, size * 0.055, seed + 40u)));
  if (long > 0.0) {
    let u = dot(p, vec2f(-down.y, down.x));
    let v = dot(p, down);
    d = joined(d, runs_from(u, v, r * mix(0.7, 1.0, wide), max(size * 0.07, 0.012), long, seed + 60u), 0.0025);
  }
  return d;
}
// Grooves side by side, each begun and ended by itself.
fn grooves(p: vec2f, half_: vec2f, grown: f32, seed: u32) -> f32 {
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
    if (t < 0.0 || t > grown) { continue; }
    // pressed in at once, let go slowly
    let press = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.35, 1.0, t)) * (0.7 + 0.6 * cloud(vec2f(p.y * 90.0, f32(i)), seed + 5u));
    most = max(most, clamp(half_.x * 0.045, 0.0008, 0.0060) * press - abs(p.x - x) - 0.0001);
  }
  return most;
}

struct Lies { color: vec3f, cover: f32, rough: f32, high: f32 }

// What lies `d` metres within the edge of a stain, below 0 outside. `small`: half of the mark's shorter side; `spot`: metres that a pixel covers.
fn dried(which: u32, p: vec2f, d: f32, small: f32, spot: f32, wet: f32, color: vec3f, is_letter: bool, seed: u32) -> Lies {
  let soft = max(spot * 0.7, 0.00012);
  let cover = smoothstep(-soft, soft, d);
  if (cover <= 0.0) { return Lies(vec3f(0.0), 0.0, 0.0, 0.0); }
  let inside = max(d, 0.0);
  if (which == SCRATCHES) {
    return Lies(color * (0.75 + 0.5 * cloud(p * 400.0, seed + 6u)), 0.88 * cover, 0.85, -0.9 * saturate(inside / 0.0015));
  }
  if (which == SOOT) {
    // coal takes only on the grain of what it is drawn on
    let grain = mix(cloud(p * 700.0, seed + 5u), 0.55, smoothstep(0.0005, 0.0020, spot));
    return Lies(color, cover * smoothstep(0.15, 0.55, grain + saturate(inside / 0.006) * 0.35), 0.92, 0.0);
  }
  // thin and light towards the edge, thick and dark where it gathered: in a large splash over a hand's width, in a line over some millimetres
  let gathers = 0.6 * cloud(p / small * 3.1, seed + 8u) + 0.4 * cloud(p / small * 8.0, seed + 9u);
  let body = select(saturate(inside / (small * 0.34)) * (0.35 + 1.1 * gathers), 1.0, is_letter);
  let thick = smoothstep(0.0, 0.007, inside) * mix(0.30, 1.0, saturate(body));
  let pools = cloud(p * 38.0, seed + 6u);
  // it dries where it is thin first, turns brown and dull there, and leaves a dark rim. What is still wet lies in pools with an edge
  let still = smoothstep(1.15 - wet, 1.30 - wet, 0.15 + 0.60 * thick * (0.55 + 0.45 * pools) + 0.40 * pools * wet);
  let rim = (1.0 - smoothstep(0.0006, 0.0030, inside)) * (1.0 - still);
  var red = color * mix(2.1, 0.50, thick * (0.70 + 0.30 * pools));
  red = mix(red * vec3f(0.62, 0.95, 1.15), red, still) * (1.0 - 0.45 * rim);
  let crust = mix(cloud(p * 260.0, seed + 7u), 0.5, smoothstep(0.0010, 0.0040, spot));
  // thin places let what is below through
  let deep = cover * mix(0.62, 0.985, saturate(1.5 * thick + 0.25 * pools));
  return Lies(red, deep, mix(0.72 + 0.20 * crust, 0.11, still), mix(0.10 * crust + 0.12 * rim, 0.45 * sqrt(saturate(inside / 0.008)) + 0.12 * pools, still));
}
// One cut along the mark's height: it gapes in its middle, wet and dark within, and the skin beside it is red and swollen. Below `grown` 1 it is
// shorter and hardly open.
fn gash(p: vec2f, half_: vec2f, edge: f32, spot: f32, wet: f32, grown: f32, color: vec3f, seed: u32) -> Lies {
  let t = p.y / (half_.y * mix(0.35, 0.94, grown));
  let bent_ = (cloud(vec2f(p.y / half_.y * 1.6, 0.5), seed) - 0.5) * half_.x * 0.55;
  let gape = half_.x * 0.34 * mix(0.25, 1.0, grown) * pow(max(1.0 - t * t, 0.0), 0.7);
  let torn = (cloud(p / half_.x * vec2f(2.0, 9.0), seed + 1u) - 0.5) * gape * 0.7;
  let d = gape + torn - abs(p.x - bent_);
  let open_ = smoothstep(-max(spot * 0.7, 0.00012), max(spot * 0.7, 0.00012), d) * step(abs(t), 1.0);
  let deep = smoothstep(0.1, 0.75, d / max(gape, 1e-5));
  let strands = cloud(p / half_.x * vec2f(14.0, 3.0), seed + 2u);
  let flesh = color * mix(3.4 + 1.6 * strands, 0.30, deep);
  // so near to the cut the skin is red
  let sore = exp(max(-d, 0.0) / -(half_.x * 0.20)) * (1.0 - smoothstep(0.8, 1.25, abs(t))) * saturate(edge / (half_.x * 0.25));
  let cover = mix(0.55 * sore * (0.6 + 0.8 * cloud(p / half_.x * 4.0, seed + 3u)), 0.97, open_);
  return Lies(mix(color * 3.0, flesh, open_), cover, mix(0.55, mix(0.75, 0.16, wet), open_), mix(0.7 * sore, -1.8 * deep, open_));
}
// Any stain but writing, `p` metres from the middle of a mark that reaches `half_` to each side. `down`: which way down is on it, and how `steep`.
fn stained(which: u32, p: vec2f, half_: vec2f, down: vec2f, steep: f32, spot: f32, wet: f32, runs: f32, grown: f32, color: vec3f, seed: u32) -> Lies {
  let small = min(half_.x, half_.y);
  // so far it is to the edge of the box: nothing is cut off there
  let edge = min(half_.x - abs(p.x), half_.y - abs(p.y));
  if (which == CUT) { return gash(p, half_, edge, spot, wet, grown, color, seed); }
  if (which == SOOT) {
    // denser towards where the flame was, and drawn upwards on a wall
    var q = p / vec2f(half_.x, half_.y);
    let high = -dot(p, down) / max(abs(down.x) * half_.x + abs(down.y) * half_.y, 1e-4);
    let turned = vec2f(cloud(p / small * 1.6, seed), cloud(p / small * 1.6, seed + 1u)) - 0.5;
    q += turned * 0.45;
    let around = mix(length(q), length(vec2f(q.x * (1.05 + 0.45 * high), max(-high - 0.35 + turned.y * 0.2, 0.0) * 1.7 + max(high + 0.2, 0.0) * 0.80)), smoothstep(0.25, 0.7, steep));
    let wisps = 0.55 * cloud(p / small * vec2f(4.5, 2.6), seed + 2u) + 0.30 * cloud(p / small * vec2f(11.0, 6.0), seed + 3u) + 0.15 * cloud(p / small * 27.0, seed + 4u);
    let dense = saturate(mix(0.25, 1.15, grown) - around) * (0.45 + 1.1 * wisps);
    let grain = mix(cloud(p * 900.0, seed + 5u), 0.5, smoothstep(0.0004, 0.0016, spot));
    return Lies(color * (0.8 + 0.4 * wisps), 0.97 * smoothstep(0.0, 1.05, dense * (0.9 + 0.2 * grain)) * saturate(edge / (small * 0.12)), 0.95, 0.0);
  }
  var d = -1.0;
  if (which == SCRATCHES) { d = grooves(p, half_, grown, seed); } else {
    // with runs it begins higher, so that there is room for them
    let lift = runs * 0.55;
    let long = (abs(down.x) * half_.x + abs(down.y) * half_.y) * (1.0 + lift) * runs * 0.95;
    d = splash(p + down * small * lift, small * 2.0 * (1.0 - 0.3 * runs), down, long, grown, seed) + (cloud(p * 170.0, seed + 14u) - 0.5) * 0.0025;
  }
  return dried(which, p, min(d, edge - 0.001), small, spot, wet, color, false, seed);
}
