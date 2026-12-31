// The folded picture of all that is around (around.wgsl, folded.wgsl) half the size, smoothly: the mean of four dots by four. shrink.wgsl knows no
// fold, so each smaller size had harder steps where the picture's edges meet. After a change: node kit/plain/make-shader.mjs

@group(0) @binding(0) var picture: texture_2d<f32>;
@group(0) @binding(1) var smooth_: sampler;

@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}
// As in room.wgsl.
fn fold_over(q: vec2i, size: i32) -> vec2i {
  var o = q;
  if (o.x < 0 || o.x >= size) { o = vec2i(select(2 * size - 1 - o.x, -1 - o.x, o.x < 0), size - 1 - o.y); }
  if (o.y < 0 || o.y >= size) { o = vec2i(size - 1 - o.x, select(2 * size - 1 - o.y, -1 - o.y, o.y < 0)); }
  return o;
}
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let size = i32(textureDimensions(picture).x);
  var sum = vec3f(0.0);
  for (var i = 0; i < 16; i++) { sum += textureLoad(picture, fold_over(vec2i(at.xy) * 2 + vec2i(i & 3, i >> 2) - 1, size), 0).rgb; }
  return vec4f(sum / 16.0, 1.0);
}
