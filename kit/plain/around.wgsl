// What a mirror sees: the whole sky and the ground in one small square, its middle straight up, its corners straight down.
// Behind frame.wgsl, the sun's functions and heavens.wgsl. After a change: node kit/plain/make-shader.mjs

struct Spot {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vs(@builtin(vertex_index) i: u32) -> Spot {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Spot(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}

@fragment fn fs(s: Spot) -> @location(0) vec4f {
  let p = s.uv * 2.0 - 1.0;
  var way = vec3f(p.x, 1.0 - abs(p.x) - abs(p.y), p.y);
  if (way.y < 0.0) { way = vec3f((1.0 - abs(p.y)) * select(-1.0, 1.0, p.x >= 0.0), way.y, (1.0 - abs(p.x)) * select(-1.0, 1.0, p.y >= 0.0)); }
  way = normalize(way);
  var light = min(heavens(way, false), vec3f(4.0));
  // the sun as a soft window and not as a dot: this is what makes metal look like metal
  let to_sun = dot(way, sun.to_sun.xyz);
  light += sun.sun_light.rgb / PI * (3.5 * smoothstep(0.93, 0.975, to_sun) + 0.5 * smoothstep(0.55, 0.95, to_sun));
  if (frame.more.x <= 0.0) {
    // on the ground there is ground below, with an edge where it meets the sky
    light = mix(light, sun.ambient_down.rgb * 0.8, 1.0 - smoothstep(-0.03, 0.015, way.y));
  } else {
    // in space there would be nothing to mirror but black: a band of light as from a far sun's haze, and dark below it
    let band = smoothstep(0.10, 0.16, way.y) * (1.0 - smoothstep(0.34, 0.44, way.y));
    light = light * mix(0.35, 1.2, smoothstep(-0.1, 0.1, way.y)) + (sun.sun_light.rgb / PI * 0.28 + frame.nebula.rgb * 0.25) * band;
  }
  return vec4f(light, 1.0);
}
