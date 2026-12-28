// Shapes that move: up to eight poses are added to a corner, each as much as the thing says, and what is loose sways.
// Behind frame.wgsl. After a change: node kit/plain/make-shader.mjs

// two for each corner of each pose: how far it goes, how its normal turns
@group(0) @binding(1) var<storage, read> poses: array<vec4f>;

struct Bent { place: vec3f, normal: vec3f }

fn waves(p: vec3f, t: f32) -> vec3f {
  let a = sin(p.yzx * vec3f(7.1, 5.3, 6.7) + vec3f(1.7, 2.3, 2.9) * t);
  let b = sin(p.zxy * vec3f(13.7, 17.9, 11.3) + vec3f(4.1, 3.7, 5.3) * t + a * 1.7);
  return a * 0.62 + b * 0.38;
}
fn bent(v: u32, corner: vec3f, normal: vec3f, much: vec4f, more: vec4f, how: vec4f, loose: f32) -> Bent {
  var out = Bent(corner, normal);
  let first = u32(how.x);
  let corners = u32(how.y);
  for (var k = 0u; k < u32(how.z); k++) {
    let w = select(more[k & 3u], much[k & 3u], k < 4u);
    if (w == 0.0) { continue; }
    let i = first + (k * corners + v) * 2u;
    out.place += poses[i].xyz * w;
    out.normal += poses[i + 1u].xyz * w;
  }
  if (loose > 0.0 && how.w != 0.0) { out.place += waves(corner, frame.more.w) * (how.w * loose); }
  return out;
}
