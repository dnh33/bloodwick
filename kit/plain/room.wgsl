// What the room gives back: its picture as a mirror in its middle sees it, and what stands in the picture before. Whoever takes this in has
// `around`, `soft_`, `light_before` and `depth_seen`. Behind frame.wgsl. After a change: node kit/plain/make-shader.mjs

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
fn far_at(uv: vec2f) -> f32 {
  let size = vec2f(textureDimensions(depth_seen));
  let d = textureLoad(depth_seen, vec2i(clamp(uv * size, vec2f(0.0), size - 1.0)), 0);
  return select(1e6, frame.matrix[3].z / d, d > 0.0);
}
// Where a place stood in the picture before: uv, and how far ahead.
fn was_at(place: vec3f) -> vec3f {
  let c = frame.before * vec4f(place + frame.moved.xyz, 1.0);
  return vec3f(c.xy / max(c.w, 0.0001) * vec2f(0.5, -0.5) + 0.5, c.w);
}
// A ray through the depth of the picture. Colour of what it meets, and how sure that is.
fn traced(place: vec3f, way: vec3f, longest: f32, steps: i32, start: f32) -> vec4f {
  if (steps < 1 || frame.moved.w < 0.5) { return vec4f(0.0); }
  var before = 0.0;
  for (var i = 0; i < steps; i++) {
    let k = (f32(i) + start) / f32(steps);
    let t = longest * k * k + 0.01;
    let p = place + way * t;
    let c = frame.matrix * vec4f(p, 1.0);
    if (c.w < frame.matrix[3].z) { return vec4f(0.0); }
    let uv = c.xy / c.w * vec2f(0.5, -0.5) + 0.5;
    if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return vec4f(0.0); }
    let there = far_at(uv);
    let deep = c.w - there;
    if (deep > 0.004 + c.w * 0.002) {
      if (deep > 0.05 + (t - before) * 1.4) { before = t; continue; }
      // back and forth between the last two steps
      var a = before;
      var b = t;
      for (var j = 0; j < 5; j++) {
        let m = (a + b) * 0.5;
        let cm = frame.matrix * vec4f(place + way * m, 1.0);
        if (cm.w > far_at(cm.xy / cm.w * vec2f(0.5, -0.5) + 0.5) + 0.002) { b = m; } else { a = m; }
      }
      let old = was_at(place + way * b);
      if (any(old.xy < vec2f(0.002)) || any(old.xy > vec2f(0.998))) { return vec4f(0.0); }
      let edge = min(min(old.x, 1.0 - old.x), min(old.y, 1.0 - old.y));
      return vec4f(min(textureSampleLevel(light_before, soft_, old.xy, 0.0).rgb, vec3f(30.0)), smoothstep(0.0, 0.08, edge));
    }
    before = t;
  }
  return vec4f(0.0);
}
