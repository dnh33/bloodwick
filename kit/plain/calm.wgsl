// Takes the grain out of bounce.wgsl's light, but not across edges. Twice: near neighbours, then further ones. Behind frame.wgsl and lens' NORMAL_WGSL. After a change: node kit/plain/make-shader.mjs

@group(1) @binding(0) var light: texture_2d<f32>;
@group(1) @binding(1) var normals: texture_2d<f32>;
@group(1) @binding(2) var soft_: sampler;

const STRIDE = 2.0;

struct Spot {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vs(@builtin(vertex_index) i: u32) -> Spot {
  // one triangle over the whole picture; uv from the top left
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Spot(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}

@fragment fn fs(s: Spot) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(light));
  let full = vec2f(textureDimensions(normals));
  let mid = textureSampleLevel(light, soft_, s.uv, 0.0);
  let n = unpack_normal(textureLoad(normals, vec2i(s.uv * full), 0).zw);
  var sum = vec4f(mid.rgb, 1.0);
  for (var y = -2; y <= 2; y++) {
    for (var x = -2; x <= 2; x++) {
      if (x == 0 && y == 0) { continue; }
      let uv = s.uv + vec2f(f32(x), f32(y)) * STRIDE / size;
      if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { continue; }
      let c = textureSampleLevel(light, soft_, uv, 0.0);
      let m = unpack_normal(textureLoad(normals, vec2i(uv * full), 0).zw);
      let w = exp(-f32(x * x + y * y) * 0.22) * exp(-abs(c.a - mid.a) / (0.025 * mid.a + 0.004) * 0.7) * pow(saturate(dot(n, m)), 10.0);
      sum += vec4f(c.rgb, 1.0) * w;
    }
  }
  return vec4f(sum.rgb / sum.a, mid.a);
}
