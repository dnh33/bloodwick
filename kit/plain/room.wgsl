// What the room gives back: its picture as a mirror in its middle sees it. Whoever takes this in has `around` and `soft_`.
// Behind frame.wgsl. After a change: node kit/plain/make-shader.mjs

fn fold(way: vec3f) -> vec2f {
  var q = way.xz / (abs(way.x) + abs(way.y) + abs(way.z));
  if (way.y < 0.0) { q = (1.0 - abs(q.yx)) * select(vec2f(-1.0), vec2f(1.0), q >= vec2f(0.0)); }
  return q * 0.5 + 0.5;
}
// The way from the mirror's middle to where a ray from here meets the wall.
fn in_room(place: vec3f, way: vec3f) -> vec3f {
  let p = clamp(place, frame.room_low.xyz + 0.02, frame.room_high.xyz - 0.02);
  let w = select(way, vec3f(1e-5), abs(way) < vec3f(1e-5));
  let t = max((frame.room_low.xyz - p) / w, (frame.room_high.xyz - p) / w);
  return normalize(p + way * min(t.x, min(t.y, t.z)) - frame.room_mid.xyz);
}
fn around_at(way: vec3f, rough: f32) -> vec3f {
  let last = f32(textureNumLevels(around)) - 1.0;
  let level = min(sqrt(rough) * last, last);
  // half a dot from the edge, where the folded picture has no neighbour
  let edge = 0.5 * exp2(floor(level)) / f32(textureDimensions(around).x);
  return textureSampleLevel(around, soft_, clamp(fold(way), vec2f(edge), vec2f(1.0 - edge)), level).rgb;
}
fn room_light(place: vec3f, way: vec3f, rough: f32) -> vec3f { return around_at(in_room(place, way), rough); }
// All of it on a white surface that looks this way.
fn room_shade(place: vec3f, n: vec3f) -> vec3f {
  return room_light(place, n, 1.0) * 0.6 + room_light(place, normalize(n + vec3f(0.7, 0.2, 0.1)), 0.75) * 0.2 + room_light(place, normalize(n - vec3f(0.6, 0.1, 0.4)), 0.75) * 0.2;
}

fn grain_at(at: vec2f) -> f32 {
  let p = at + 5.588238 * (frame.moved.w % 64.0);
  return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715))));
}
