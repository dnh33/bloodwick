// Reads a picture of half the size without mixing what lies near with what lies far. Whoever takes this in has `depth_seen` and frame.wgsl.
// After a change: node kit/plain/make-shader.mjs

// The place that is seen there: that of the middle of the dot whose depth is read. Taken from beside it, a wall seen aslant would have no even plane.
fn seen_place(uv: vec2f) -> vec3f {
  let size = vec2f(textureDimensions(depth_seen));
  let dot_ = clamp(floor(uv * size), vec2f(0.0), size - 1.0);
  let d = textureLoad(depth_seen, vec2i(dot_), 0);
  let p = (dot_ + 0.5) / size * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0) - frame.shake.xy;
  return (frame.ahead.xyz + frame.right.xyz * p.x + frame.up.xyz * p.y) * select(1e6, frame.matrix[3].z / d, d > 0.0);
}
// A picture that was worked out smaller than this one, at this dot, which looks along `n`. The card's own reading mixes what lies on both sides
// of an outline: the wall behind a crate would have a pale rim, because the crate's front is open to the room and the wall behind it isn't, and
// the lit edge of a step would look nibbled. So only what lies in the dot's own plane counts, and all of it alike where nothing does.
fn as_far(picture: texture_2d<f32>, uv: vec2f, n: vec3f) -> vec4f {
  let size = vec2f(textureDimensions(picture));
  let here = seen_place(uv);
  // how wide a dot of that picture is there
  let wide = length(here) * 2.0 * length(frame.up.xyz) / size.y;
  let p = uv * size - 0.5;
  let low = floor(p);
  let part = p - low;
  var sum = vec4f(0.0);
  var total = 0.0;
  for (var i = 0u; i < 4u; i++) {
    let step_ = vec2f(f32(i & 1u), f32(i >> 1u));
    let q = clamp(low + step_, vec2f(0.0), size - 1.0);
    let share = mix(1.0 - part, part, step_);
    let off = abs(dot(seen_place((q + 0.5) / size) - here, n)) / wide;
    // at an outline often nothing of its own plane is there. Then what lies closest to it
    let w = share.x * share.y * (max(1.0 - off / 0.12, 0.0) + 0.02 * max(1.0 - off / 0.6, 0.0) + 1e-4);
    sum += textureLoad(picture, vec2i(q), 0) * w;
    total += w;
  }
  return sum / max(total, 1e-9);
}
