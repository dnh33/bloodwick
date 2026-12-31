// Reads a picture of half the size without mixing what lies near with what lies far. Whoever takes this in has `depth_seen` and frame.wgsl.
// After a change: node kit/plain/make-shader.mjs

fn how_far(uv: vec2f) -> f32 {
  let size = vec2f(textureDimensions(depth_seen));
  let d = textureLoad(depth_seen, vec2i(clamp(uv * size, vec2f(0.0), size - 1.0)), 0);
  return select(1e6, frame.matrix[3].z / d, d > 0.0);
}
// A picture that was worked out smaller than this one, at this dot. The card's own reading mixes what lies on both sides of an outline: the wall
// behind a crate would have a pale rim, because the crate's front is open to the room and the wall behind it isn't. So only what lies as far
// away as the dot itself counts, and all of it alike where nothing does.
fn as_far(picture: texture_2d<f32>, uv: vec2f) -> vec4f {
  let size = vec2f(textureDimensions(picture));
  let z = how_far(uv);
  let p = uv * size - 0.5;
  let low = floor(p);
  let part = p - low;
  var sum = vec4f(0.0);
  var total = 0.0;
  for (var i = 0u; i < 4u; i++) {
    let step_ = vec2f(f32(i & 1u), f32(i >> 1u));
    let q = clamp(low + step_, vec2f(0.0), size - 1.0);
    let share = mix(1.0 - part, part, step_);
    let w = share.x * share.y * (max(1.0 - abs(how_far((q + 0.5) / size) - z) / (0.04 * z + 0.02), 0.0) + 1e-4);
    sum += textureLoad(picture, vec2i(q), 0) * w;
    total += w;
  }
  return sum / max(total, 1e-9);
}
