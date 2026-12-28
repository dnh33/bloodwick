// The room as a mirror in its middle sees it: from the six sides of a cube into one square, as around.wgsl folds the sky. After a change: node kit/plain/make-shader.mjs

@group(0) @binding(0) var sides: texture_2d_array<f32>;
@group(0) @binding(1) var smooth_: sampler;

struct Spot {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vs(@builtin(vertex_index) i: u32) -> Spot {
  // one triangle over the whole picture; uv from the top left
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Spot(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}

fn side_of(v: vec3f) -> vec3f {
  let a = abs(v);
  if (a.x >= a.y && a.x >= a.z) { return vec3f(v.z * sign(v.x) / a.x, v.y / a.x, select(1.0, 0.0, v.x > 0.0)); }
  if (a.y >= a.z) { return vec3f(v.x * sign(v.y) / a.y, v.z / a.y, select(3.0, 2.0, v.y > 0.0)); }
  return vec3f(-v.x * sign(v.z) / a.z, v.y / a.z, select(5.0, 4.0, v.z > 0.0));
}
fn unfold(uv: vec2f) -> vec3f {
  let p = uv * 2.0 - 1.0;
  var way = vec3f(p.x, 1.0 - abs(p.x) - abs(p.y), p.y);
  if (way.y < 0.0) { way = vec3f((1.0 - abs(p.y)) * select(-1.0, 1.0, p.x >= 0.0), way.y, (1.0 - abs(p.x)) * select(-1.0, 1.0, p.y >= 0.0)); }
  return normalize(way);
}
@fragment fn fs(s: Spot) -> @location(0) vec4f {
  var sum = vec3f(0.0);
  for (var i = 0; i < 4; i++) {
    let c = side_of(unfold(s.uv + (vec2f(f32(i & 1), f32(i >> 1)) - 0.5) * 0.5 * fwidth(s.uv)));
    // a flame is a dot in here and would spot everything: its light comes from its lamp
    sum += min(textureSampleLevel(sides, smooth_, c.xy * vec2f(0.5, -0.5) + 0.5, u32(c.z), 0.0).rgb, vec3f(6.0));
  }
  return vec4f(sum * 0.25, 1.0);
}
