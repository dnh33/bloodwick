// The last step to the screen: what the many pictures made soft gets its edges back, and the grain of the film. Behind frame.wgsl. After a change: node kit/plain/make-shader.mjs

@group(1) @binding(0) var picture: texture_2d<f32>;
@group(1) @binding(1) var smooth_: sampler;

struct Spot {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vs(@builtin(vertex_index) i: u32) -> Spot {
  // one triangle over the whole picture; uv from the top left
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Spot(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}

fn dot_of(p: vec2u, t: u32) -> f32 {
  var h = p.x * 0x8da6b343u + p.y * 0xd8163841u + t * 0xcb1ab31fu;
  h = (h ^ (h >> 15u)) * 0x9e3779b1u;
  h = (h ^ (h >> 13u)) * 0x85ebca6bu;
  return f32((h ^ (h >> 16u)) & 0xffffu) / 65535.0;
}
@fragment fn fs(s: Spot) -> @location(0) vec4f {
  let size = vec2i(textureDimensions(picture));
  let at = vec2i(s.at.xy);
  let last = size - 1;
  let mid = textureLoad(picture, min(at, last), 0).rgb;
  let n = textureLoad(picture, clamp(at + vec2i(0, -1), vec2i(0), last), 0).rgb;
  let o = textureLoad(picture, clamp(at + vec2i(0, 1), vec2i(0), last), 0).rgb;
  let w = textureLoad(picture, clamp(at + vec2i(-1, 0), vec2i(0), last), 0).rgb;
  let e = textureLoad(picture, clamp(at + vec2i(1, 0), vec2i(0), last), 0).rgb;
  // only as far as there is room between the darkest and the brightest beside it (as in AMD's CAS)
  let low = min(mid, min(min(n, o), min(w, e)));
  let high = max(mid, max(max(n, o), max(w, e)));
  let room = sqrt(saturate(min(low, 1.0 - high) / max(high, vec3f(0.001))));
  let k = room * -0.155;
  var c = saturate(((n + o + w + e) * k + mid) / (4.0 * k + 1.0));
  // grain: finer than a dot of the picture where it is dark, and hardly any in black and white
  let y = dot(c, vec3f(0.299, 0.587, 0.114));
  let t = u32(frame.moved.w) % 1024u;
  let p = vec2u(at);
  let g = (dot_of(p, t) + dot_of(p, t + 7u) - 1.0) * 0.7 + (dot_of(p / 2u, t + 13u) - 0.5) * 0.45;
  c += g * frame.film.w * (0.35 + 0.65 * sqrt(saturate(y))) * (1.0 - y * 0.75);
  return vec4f(c + (dot_of(p, t + 29u) - 0.5) / 255.0, 1.0);
}
