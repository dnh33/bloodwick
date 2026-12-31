// What the room gives back: its picture as a mirror in its middle sees it, and what stands in the picture before. Whoever takes this in has
// `around`, `soft_`, `light_before` and `depth_seen`. Behind frame.wgsl. After a change: node kit/plain/make-shader.mjs

fn fold(way: vec3f) -> vec2f {
  var q = way.xz / (abs(way.x) + abs(way.y) + abs(way.z));
  if (way.y < 0.0) { q = (1.0 - abs(q.yx)) * select(vec2f(-1.0), vec2f(1.0), q >= vec2f(0.0)); }
  return q * 0.5 + 0.5;
}
// Where a ray from here meets the wall, seen from the mirror's middle; w: how much further that is from here than from there.
fn in_room(place: vec3f, way: vec3f) -> vec4f {
  let p = clamp(place, frame.room_low.xyz + 0.02, frame.room_high.xyz - 0.02);
  let w = select(way, vec3f(1e-5), abs(way) < vec3f(1e-5));
  let t = max((frame.room_low.xyz - p) / w, (frame.room_high.xyz - p) / w);
  let far = min(t.x, min(t.y, t.z));
  let there = p + way * far - frame.room_mid.xyz;
  let from_mid = max(length(there), 0.01);
  return vec4f(there / from_mid, far / from_mid);
}
// The dot that lies beyond an edge of the folded picture: each half of an edge meets the other half of the same one.
fn fold_over(q: vec2i, size: i32) -> vec2i {
  var o = q;
  if (o.x < 0 || o.x >= size) { o = vec2i(select(2 * size - 1 - o.x, -1 - o.x, o.x < 0), size - 1 - o.y); }
  if (o.y < 0 || o.y >= size) { o = vec2i(size - 1 - o.x, select(2 * size - 1 - o.y, -1 - o.y, o.y < 0)); }
  return o;
}
// `level`: how far down the sizes. Within half a dot of an edge the card mixes with nothing, and one would see a line where the edges
// meet, all the way down from the horizon: in every shine and in the light on a flat wall. There the four dots are mixed here.
fn around_in(way: vec3f, level: f32) -> vec3f {
  let uv = fold(way);
  let last = i32(textureNumLevels(around)) - 1;
  let low = clamp(i32(floor(level)), 0, last);
  let high = min(low + 1, last);
  let full = i32(textureDimensions(around).x);
  let from_edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  if (from_edge * f32(full >> u32(high)) >= 0.5) { return textureSampleLevel(around, soft_, uv, level).rgb; }
  var both = array<vec3f, 2>(vec3f(0.0), vec3f(0.0));
  for (var l = 0; l < 2; l++) {
    let from_ = select(low, high, l == 1);
    let size = full >> u32(from_);
    let p = uv * f32(size) - 0.5;
    let c = vec2i(floor(p));
    let k = p - floor(p);
    for (var i = 0; i < 4; i++) {
      let o = vec2i(i & 1, i >> 1);
      let w = mix(1.0 - k, k, vec2f(o));
      both[l] += textureLoad(around, fold_over(c + o, size), from_).rgb * w.x * w.y;
    }
  }
  return mix(both[0], both[1], clamp(level - f32(low), 0.0, 1.0));
}
fn room_light(place: vec3f, way: vec3f, rough: f32) -> vec3f {
  let to = in_room(place, way);
  let last = f32(textureNumLevels(around)) - 1.0;
  // what is blurred here is blurred over more of the wall the further away that is. From the far end of a hall the relief of a door would else
  // draw a lamp's spot as thin bright worms
  // what is smooth mirrors it as clearly as from the middle
  let wider = clamp(log2(max(to.w, 0.01)), 0.0, 2.0) * smoothstep(0.1, 0.4, rough);
  return around_in(to.xyz, min(sqrt(rough) * last + wider, last));
}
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
