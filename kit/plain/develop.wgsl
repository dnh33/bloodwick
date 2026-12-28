// Light becomes colours of the screen: glow and exposure, then the tone curve, and a little darker towards the corners, so that
// the eye stays in the middle. Behind frame.wgsl and tone.wgsl. After a change: node kit/plain/make-shader.mjs

@group(1) @binding(0) var light: texture_2d<f32>;
@group(1) @binding(1) var glow: texture_2d<f32>;
@group(1) @binding(2) var smooth_: sampler;

struct Spot {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vs(@builtin(vertex_index) i: u32) -> Spot {
  // one triangle over the whole picture; uv from the top left
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Spot(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}

fn on_screen(c: vec3f) -> vec3f { return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c < vec3f(0.0031308)); }

@fragment fn fs(s: Spot) -> @location(0) vec4f {
  let off = s.uv - 0.5;
  let out = dot(off, off);
  let lit = textureSampleLevel(light, smooth_, s.uv, 0.0).rgb + textureSampleLevel(glow, smooth_, s.uv, 0.0).rgb * frame.tone.y;
  let shown = on_screen(clamp(tone(clamp(lit * frame.tone.x * (1.0 - 0.45 * out), vec3f(0.0), vec3f(60000.0))), vec3f(0.0), vec3f(1.0)));
  return vec4f(shown, dot(shown, vec3f(0.299, 0.587, 0.114)));
}
