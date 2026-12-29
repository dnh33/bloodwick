// Lays the air of dust.wgsl over the picture, without letting it run over edges. Behind frame.wgsl. After a change: node kit/plain/make-shader.mjs

@group(1) @binding(0) var depth_seen: texture_depth_2d;
@group(1) @binding(1) var air: texture_2d<f32>;

struct Spot {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vs(@builtin(vertex_index) i: u32) -> Spot {
  // one triangle over the whole picture; uv from the top left
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Spot(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}

fn deep_at(uv: vec2f) -> f32 {
  let size = vec2f(textureDimensions(depth_seen));
  let d = textureLoad(depth_seen, vec2i(clamp(uv * size, vec2f(0.0), size - 1.0)), 0);
  return min(select(1e6, frame.matrix[3].z / d, d > 0.0), max(50.0, frame.finer.w));
}
@fragment fn fs(s: Spot) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(air));
  let z = deep_at(s.uv);
  let at = s.uv * size - 0.5;
  let base = floor(at);
  let f = at - base;
  var sum = vec4f(0.0);
  var all = 0.0;
  // each point of the small picture took its steps a little shifted: over four by four of them the shifts even out
  for (var i = 0; i < 16; i++) {
    let o = vec2f(f32(i & 3), f32(i >> 2)) - 1.0;
    let q = clamp(base + o, vec2f(0.0), size - 1.0);
    let e = (o - f) * 0.5;
    let w = max(1.0 - e.x * e.x, 0.0) * max(1.0 - e.y * e.y, 0.0) / (0.02 + abs(deep_at((q + 0.5) / size) - z) / z) + 1e-4;
    sum += textureLoad(air, vec2i(q), 0) * w;
    all += w;
  }
  let c = sum / all;
  let cover = max(1.0 - c.a, 0.0005);
  return vec4f(c.rgb / cover, cover);
}
