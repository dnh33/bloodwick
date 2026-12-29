// Writing puts itself into the depth, so that glass, smoke and flames behind it stay behind it and the film knows how far it is.
// Behind frame.wgsl. The instances are those of sign.wgsl. After a change: node kit/plain/make-shader.mjs

@group(1) @binding(0) var sign_atlas: texture_2d<f32>;
@group(1) @binding(1) var sign_look: sampler;

struct Mark {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
  // x: 1 for a letter; y: alpha
  @location(1) @interpolate(flat) how: vec2f,
}

@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) origin: vec4f, @location(1) right: vec4f, @location(2) down: vec4f, @location(3) uv_size: vec4f, @location(4) light: vec4f) -> Mark {
  let qx = select(0.0, 1.0, i == 1u || i == 2u || i == 4u);
  let qy = select(0.0, 1.0, i == 0u || i == 1u || i == 3u);
  let uv = vec2f(right.w + uv_size.x * qx, down.w + uv_size.y * qy);
  return Mark(frame.matrix * vec4f(origin.xyz + right.xyz * qx + down.xyz * qy, 1.0), uv, vec2f(select(0.0, 1.0, origin.w == 1.0 || origin.w == 3.0), uv_size.w));
}

@fragment fn fs(p: Mark) {
  let d = textureSample(sign_atlas, sign_look, p.uv).r;
  // half seen or more
  if (select(1.0, step(0.5, d), p.how.x > 0.5) * p.how.y < 0.5) { discard; }
}
