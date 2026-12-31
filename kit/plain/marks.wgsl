// Marks (kit.Mark): each is a box, and what is solid inside it gets the mark, from the depth and the normals of the picture. All of them are drawn
// into one picture before the light, which looks into it once for each pixel, so many marks cost no more there than one. That picture has two halves,
// one below the other or side by side (marked.wgsl): colour and how much it covers; how rough, how high and what the corners see of the sky.
// The light has no place for another picture, so this one stands in the place of the sky's and brings it along.
// Behind frame.wgsl, lens' NORMAL_WGSL, as_far.wgsl and stain.wgsl. After a change: node kit/plain/make-shader.mjs

@group(1) @binding(0) var depth_seen: texture_depth_2d;
@group(1) @binding(1) var normals: texture_2d<f32>;
@group(1) @binding(2) var sky: texture_2d<f32>;
@group(1) @binding(3) var letters: texture_2d<f32>;
@group(1) @binding(4) var soft_: sampler;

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
  let grown = 1.0 - fract(s.mid.w) / 0.9;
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
  if (is_letter) {
    var d = written(on, s.letter, seed);
    let long = (half_.y * 2.0 - s.letter.w) * 0.95 * runs;
    if (long > 0.0) { d = joined(d, runs_of(on, s.letter, long, seed + 50u), s.letter.w * 0.012); }
    lies = dried(which, p, min(d, edge - 0.001), small, spot, wet, s.color.rgb, true, seed);
  } else { lies = stained(which, p, half_.xy, down, steep, spot, wet, runs, grown, s.color.rgb, seed); }
  let cover = lies.cover * faces * s.up.w;
  if (s.second == 0u) { return vec4f(lies.color, cover); }
  return vec4f(lies.rough, lies.high, sky_at(uv), cover);
}
fn any_below(at: vec2i) -> bool { return at.x < 0 || at.y < 0; }
// Without a film the lowest level has no such picture.
fn sky_at(uv: vec2f) -> f32 { return select(1.0, as_far(sky, uv, unpack_normal(textureLoad(normals, vec2i(uv * vec2f(textureDimensions(normals))), 0).zw)).r, frame.up.w > 0.5 || frame.right.w > 0.0); }
