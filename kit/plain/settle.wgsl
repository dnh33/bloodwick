// Pictures one after the other become one: each is shifted by a part of a pixel, and what was seen before is kept where it still fits. So edges
// are smooth, grain is gone, and a picture may be worked out smaller than it is shown. Behind frame.wgsl. After a change: node kit/plain/make-shader.mjs

@group(1) @binding(0) var light: texture_2d<f32>;
@group(1) @binding(1) var normals: texture_2d<f32>;
@group(1) @binding(2) var depth_seen: texture_depth_2d;
@group(1) @binding(3) var kept: texture_2d<f32>;
@group(1) @binding(4) var soft_: sampler;
// how much of each pixel ribbons as thin as hair cover (thin.wgsl)
@group(1) @binding(5) var covered: texture_2d<f32>;

struct Spot {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vs(@builtin(vertex_index) i: u32) -> Spot {
  // one triangle over the whole picture; uv from the top left
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Spot(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}

fn weigh(c: vec3f) -> f32 { return 1.0 / (1.0 + dot(c, vec3f(0.25, 0.6, 0.15)) * frame.tone.x); }
fn to_y(c: vec3f) -> vec3f { return vec3f(dot(c, vec3f(0.25, 0.5, 0.25)), dot(c, vec3f(0.5, 0.0, -0.5)), dot(c, vec3f(-0.25, 0.5, -0.25))); }
fn from_y(c: vec3f) -> vec3f { return vec3f(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
// Colours as bright as the eye takes them, so that one flame doesn't outvote all around it.
fn eased(c: vec3f) -> vec3f { return c * weigh(c); }
fn uneased(c: vec3f) -> vec3f { return c / max(1.0 - dot(c, vec3f(0.25, 0.6, 0.15)) * frame.tone.x, 0.002); }

fn old_at(uv: vec2f) -> vec3f {
  // sharper than the card's own reading (Catmull and Rom, in five looks)
  let size = frame.screen.xy;
  let p = uv * size;
  let c = floor(p - 0.5) + 0.5;
  let f = p - c;
  let w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  let w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  let w3 = f * f * (-0.5 + 0.5 * f);
  let w12 = w1 + w2;
  let a = (c - 1.0) * frame.screen.zw;
  let m = (c + w2 / w12) * frame.screen.zw;
  let b = (c + 2.0) * frame.screen.zw;
  var sum = vec4f(textureSampleLevel(kept, soft_, m, 0.0).rgb, 1.0) * (w12.x * w12.y);
  sum += vec4f(textureSampleLevel(kept, soft_, vec2f(m.x, a.y), 0.0).rgb, 1.0) * (w12.x * w0.y);
  sum += vec4f(textureSampleLevel(kept, soft_, vec2f(a.x, m.y), 0.0).rgb, 1.0) * (w0.x * w12.y);
  sum += vec4f(textureSampleLevel(kept, soft_, vec2f(b.x, m.y), 0.0).rgb, 1.0) * (w3.x * w12.y);
  sum += vec4f(textureSampleLevel(kept, soft_, vec2f(m.x, b.y), 0.0).rgb, 1.0) * (w12.x * w3.y);
  return max(sum.rgb / sum.a, vec3f(0.0));
}
@fragment fn fs(s: Spot) -> @location(0) vec4f {
  let size = frame.size.xy;
  let at = (s.uv + frame.shake.xy * vec2f(0.5, -0.5)) * size;
  let mid = floor(at);
  var sum = vec4f(0.0);
  var m1 = vec3f(0.0);
  var m2 = vec3f(0.0);
  var low = vec3f(1e6);
  var high = vec3f(-1e6);
  var nearest = 0.0;
  var there = vec2i(mid);
  var best = 0.0;
  var hair = 0.0;
  // without thin ribbons that picture is a single dot
  let ribbons = textureDimensions(covered).x > 1u;
  let sharp = clamp(frame.screen.y / size.y, 1.0, 2.0);
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let q = vec2i(clamp(mid + vec2f(f32(x), f32(y)), vec2f(0.0), size - 1.0));
      let c = eased(min(textureLoad(light, q, 0).rgb, vec3f(2000.0)));
      let d = (vec2f(q) + 0.5 - at) * sharp;
      let w = exp(-2.3 * dot(d, d));
      sum += vec4f(c, 1.0) * w;
      best = max(best, w);
      let k = to_y(c);
      m1 += k;
      m2 += k * k;
      low = min(low, k);
      high = max(high, k);
      if (ribbons) { hair += textureLoad(covered, q, 0).a; }
      let z = textureLoad(depth_seen, q, 0);
      if (z > nearest) { nearest = z; there = q; }
    }
  }
  let now = sum.rgb / max(sum.a, 1e-5);
  var way = textureLoad(normals, there, 0).xy;
  if (nearest <= 0.0) {
    // the sky moves only as the eye turns
    let p = s.uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0);
    let c = frame.before * vec4f((frame.ahead.xyz + frame.right.xyz * p.x + frame.up.xyz * p.y) * 1000.0, 1.0);
    way = s.uv - (c.xy / c.w * vec2f(0.5, -0.5) + 0.5);
  }
  let old_uv = s.uv - way;
  if (frame.moved.w < 0.5 || any(old_uv < vec2f(0.0)) || any(old_uv > vec2f(1.0))) { return vec4f(uneased(now), 1.0); }
  let mean = m1 / 9.0;
  let spread = sqrt(max(m2 / 9.0 - mean * mean, vec3f(0.0)));
  let moving = length(way * frame.screen.xy);
  // what stands still may differ more before it is thrown away: its grain is what we average
  // strands beside and over one another never look the same twice, however well one follows them: what they were counts longer
  hair = saturate(hair / 9.0 * 1.6);
  let slack = mix(2.6, mix(1.05, 2.2, hair), saturate(moving * 0.25));
  let a = max(mean - spread * slack, low - (high - low) * 0.25 * (1.0 - saturate(moving)));
  let b = min(mean + spread * slack, high + (high - low) * 0.25 * (1.0 - saturate(moving)));
  let old = to_y(eased(old_at(old_uv)));
  let middle = (a + b) * 0.5;
  let half_ = (b - a) * 0.5 + 1e-5;
  let off = old - middle;
  let out = max(abs(off.x) / half_.x, max(abs(off.y) / half_.y, abs(off.z) / half_.z));
  let fits = from_y(middle + off / max(out, 1.0));
  var much = mix(0.055, mix(0.16, 0.075, hair), saturate(moving * 0.12)) * mix(0.35, 1.0, saturate(best * 1.4));
  // the first pictures count alike
  much = max(much, 1.0 / (frame.moved.w + 1.0));
  return vec4f(min(uneased(max(mix(fits, now, much), vec3f(0.0))), vec3f(4000.0)), 1.0);
}
