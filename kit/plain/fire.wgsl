// Fire: a small volume of flame that each ray walks through, so it has depth, stands among the logs and looks right from every
// side, from above too. Added to the light. Behind frame.wgsl. After a change: node kit/plain/make-shader.mjs

@group(1) @binding(0) var depth_picture: texture_depth_2d;

struct Flame {
  @builtin(position) at: vec4f,
  @location(0) place: vec3f,
  // its foot, and half its width
  @location(1) @interpolate(flat) foot: vec4f,
  // from the foot to the tip, and how wild it is: 0 a candle in still air, 1 a wood fire
  @location(2) @interpolate(flat) rise: vec4f,
  // its light, and which one it is
  @location(3) @interpolate(flat) light: vec4f,
  // how far its bed goes to both sides
  @location(4) @interpolate(flat) bed: vec2f,
}

@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) at: vec4f, @location(1) tail: vec4f, @location(2) light: vec4f, @location(3) look: vec4f) -> Flame {
  let corner = vec2f(select(-1.0, 1.0, i == 1u || i == 2u || i == 4u), select(-1.0, 1.0, i == 2u || i == 4u || i == 5u));
  let wide = max(at.w * 0.5, 0.0005);
  var rise = tail.xyz - at.xyz;
  // one that is blown flat still has some height
  rise.y = max(rise.y, length(rise) * 0.2 + 0.0005);
  let bed = vec2f(light.w, look.w);
  let right = normalize(frame.right.xyz);
  let up = normalize(frame.up.xyz);
  let middle = at.xyz + rise * 0.55;
  // a picture large enough for all of it, also for what leans towards the eye
  let round = wide * (1.25 + 0.75 * tail.w);
  let half_ = vec2f(abs(dot(rise, right)) * 0.62 + abs(dot(vec3f(bed.x, 0.0, bed.y), right)), abs(dot(rise, up)) * 0.62 + abs(dot(vec3f(bed.x, 0.0, bed.y), up))) + round;
  let far = dot(middle - frame.eye.xyz, normalize(frame.ahead.xyz));
  let nearer = length(rise) * 0.6 + length(bed) + round;
  let grow = far / max(far - nearer, far * 0.35);
  let place = middle + (right * corner.x * half_.x + up * corner.y * half_.y) * grow;
  return Flame(frame.matrix * vec4f(place, 1.0), place, vec4f(at.xyz, wide), vec4f(rise, tail.w), vec4f(light.rgb * look.y, look.z), bed);
}

fn chance(c: vec3i) -> f32 {
  var h = u32(c.x) * 0xc4d1e96bu + u32(c.y) * 0x8f27b5d3u + u32(c.z) * 0xe5a90c17u;
  h = (h ^ (h >> 15u)) * 0x9d3c6f2bu;
  h ^= h >> 14u;
  return f32(h >> 8u) / 16777216.0;
}
// Soft chance in space, 0 to 1.
fn cloud(p: vec3f) -> f32 {
  let c = vec3i(floor(p));
  let f = fract(p);
  let k = f * f * (3.0 - 2.0 * f);
  let a = mix(mix(chance(c), chance(c + vec3i(1, 0, 0)), k.x), mix(chance(c + vec3i(0, 1, 0)), chance(c + vec3i(1, 1, 0)), k.x), k.y);
  let b = mix(mix(chance(c + vec3i(0, 0, 1)), chance(c + vec3i(1, 0, 1)), k.x), mix(chance(c + vec3i(0, 1, 1)), chance(c + vec3i(1, 1, 1)), k.x), k.y);
  return mix(a, b, k.z);
}

// How much burns at a place, and how high up in its flame that is. `q`: along the bed, up, across it, in half widths; `long`: half the
// bed and `high`: the flame, in the same.
fn burns(at: vec3f, long: f32, high: f32, wild: f32, seed: f32, time: f32, speed: f32) -> vec2f {
  var q = at;
  let s = q.y / high;
  if (s < 0.0 || s > 1.25) { return vec2f(0.0); }
  let up = q.y * 0.30 - time * speed * 0.30;
  // the hot air pulls it to and fro, more the higher it is
  if (wild > 0.0) {
    let slow = vec3f(q.x * 0.55 + seed, up * 0.8, q.z * 0.55 - seed);
    let sway = vec2f(cloud(slow), cloud(slow + 31.7)) - 0.5;
    q.x += sway.x * 2.6 * wild * smoothstep(0.0, 0.7, s);
    q.z += sway.y * 2.0 * wild * smoothstep(0.0, 0.7, s);
    // and in to the middle, where the draught is
    q.x *= 1.0 + 0.45 * wild * s * long / (long + 1.0);
  }
  let out = length(vec2f(max(abs(q.x) - long, 0.0), q.z));
  if (out > 1.6) { return vec2f(0.0); }
  // tongues: each place of the bed throws its own flame, higher and lower from moment to moment
  let tongue = cloud(vec3f(q.x * 1.7 + seed * 3.0, time * 2.1 + seed, q.z * 1.3));
  let ends = 1.0 - 0.45 * smoothstep(0.45, 1.0, abs(q.x) / (long + 1.0)) * wild;
  let reach = mix(1.0, (0.16 + 0.94 * smoothstep(0.18, 0.85, tongue)) * ends, wild);
  let h = s / reach;
  if (h > 1.4) { return vec2f(0.0); }
  // round below, widest at a quarter, drawn out to a tip
  let girth = 1.72 * pow(min(h, 1.0) + 0.07, 0.45) * pow(max(1.0 - h, 0.0), 0.85);
  var f = girth - out;
  if (wild > 0.0) {
    let fine = vec3f(q.x * 1.7, up * 2.3, q.z * 1.7) + seed * 7.0;
    f += ((cloud(fine) - 0.5) * 1.35 + (cloud(fine * 2.3 + 5.0) - 0.5) * 0.7) * wild * smoothstep(0.0, 0.35, h) * (1.0 - 0.5 * h);
    f -= 0.22 * wild * (1.0 + h);
  }
  // it burns where it meets the air, in a thin skin; within there is only little light
  let skin = smoothstep(0.0, 0.14, f) * (1.0 - 0.93 * wild * smoothstep(0.10, 0.36, f)) * (1.0 - smoothstep(1.0, 1.18, s) * wild);
  return vec2f(skin, h);
}

@fragment fn fs(p: Flame) -> @location(0) vec4f {
  let wide = p.foot.w;
  let wild = p.rise.w;
  let high = p.rise.y / wide;
  let long = length(p.bed) / wide;
  // the flame's own room: along its bed, up, across, in half widths
  let a = select(vec2f(1.0, 0.0), p.bed / max(length(p.bed), 1e-6), long > 0.001);
  let way = normalize(p.place - frame.eye.xyz);
  let from_ = (frame.eye.xyz - p.foot.xyz) / wide;
  let o = vec3f(dot(from_.xz, a), from_.y, dot(from_.xz, vec2f(-a.y, a.x)));
  let d = vec3f(dot(way.xz, a), way.y, dot(way.xz, vec2f(-a.y, a.x)));
  let lean = vec2f(dot(p.rise.xz, a), dot(p.rise.xz, vec2f(-a.y, a.x))) / wide;
  // in and out of the box around it
  let more = 1.0 + 0.9 * wild;
  // a polished floor shows nothing of what is below it
  let foot = select(0.0, max((frame.horizon.w - p.foot.y) / wide, 0.0), frame.room_high.w == 1.0);
  let low = vec3f(-long - more, foot, -more) + vec3f(min(lean.x, 0.0), 0.0, min(lean.y, 0.0)) * 1.2;
  let top = vec3f(long + more, high * (1.0 + 0.2 * wild), more) + vec3f(max(lean.x, 0.0), 0.0, max(lean.y, 0.0)) * 1.2;
  let e = select(d, vec3f(1e-6), abs(d) < vec3f(1e-6));
  let t1 = (low - o) / e;
  let t2 = (top - o) / e;
  let near = max(max(max(min(t1.x, t2.x), min(t1.y, t2.y)), min(t1.z, t2.z)), 0.0);
  // what stands before it hides it
  let there = frame.matrix[3].z / max(textureLoad(depth_picture, vec2i(p.at.xy), 0), 1e-7) / max(dot(way, frame.ahead.xyz), 1e-4) / wide;
  let far = min(min(min(max(t1.x, t2.x), max(t1.y, t2.y)), max(t1.z, t2.z)), there);
  if (far <= near) { return vec4f(0.0); }
  let steps = i32(mix(8.0, 16.0, wild) + mix(5.0, 9.0, wild) * frame.right.w);
  let step_ = (far - near) / f32(steps);
  // each dot and each picture begins elsewhere, and together they are smooth
  let turn = fract(52.9829189 * fract(dot(p.at.xy + 5.588238 * (frame.moved.w % 64.0), vec2f(0.06711056, 0.00583715))));
  let time = frame.more.w;
  let speed = 1.5 * sqrt(high * wide) / wide;
  var hot = 0.0;
  var blue = 0.0;
  for (var i = 0; i < steps; i++) {
    var q = o + d * (near + (f32(i) + turn) * step_);
    let s = clamp(q.y / high, 0.0, 1.2);
    // it rises first and is carried off then
    q -= vec3f(lean.x, 0.0, lean.y) * s * sqrt(s);
    let b = burns(q, long, high, wild, p.light.w * 64.0, time, speed);
    if (b.x <= 0.0) { continue; }
    // faint and blue at the foot, hottest below the middle, dim where it dies
    let h = b.y;
    hot += b.x * mix(0.06, 1.0, smoothstep(0.02, mix(0.42, 0.20, wild), h)) * (1.0 - 0.72 * wild * smoothstep(0.35, 1.05, h));
    blue += b.x * (1.0 - smoothstep(0.0, 0.24, h));
  }
  // what is thin is red, what is thick yellow and then white
  hot *= step_;
  let sum = p.light.rgb * pow(vec3f(hot), vec3f(1.0, 1.6, 2.4)) + vec3f(0.05, 0.13, 0.62) * dot(p.light.rgb, vec3f(0.3)) * blue * step_ * 0.16 * (1.0 - 0.6 * wild);
  return vec4f(min(sum, vec3f(4000.0)), 0.0);
}
