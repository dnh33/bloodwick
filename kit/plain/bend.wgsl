// Shapes that move: up to eight poses are added to a corner, each as much as the thing says, joints turn it, and what is loose sways.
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
  return bent_by(v, corner, normal, much, more, how, loose, 4096u, frame.more.w);
}
// Where the corner was in the picture before. how.z has, from its smallest bits on: 4 for how many poses, 11 for the first joint, and the rest
// for where the weights of then lie, 0 if they are the same. All of these stand before the joints; the first of them is the moment of then.
fn bent_before(v: u32, corner: vec3f, normal: vec3f, much: vec4f, more: vec4f, how: vec4f, loose: f32) -> vec3f {
  let old = arrayLength(&poses) - 9216u;
  let slot = u32(how.z) >> 15u;
  let one = select(much, poses[old + slot * 2u], slot > 0u);
  let two = select(more, poses[old + slot * 2u + 1u], slot > 0u);
  return bent_by(v, corner, normal, one, two, how, loose, 8192u, poses[old].x).place;
}
// `back`: how far from the end the joints stand, 4096 for this picture's and 8192 for those of the picture before; `time`: the moment, for what sways
fn bent_by(v: u32, corner: vec3f, normal: vec3f, much: vec4f, more: vec4f, how: vec4f, loose: f32, back: u32, time: f32) -> Bent {
  var out = Bent(corner, normal);
  let first = u32(how.x);
  let corners = u32(how.y);
  for (var k = 0u; k < (u32(how.z) & 15u); k++) {
    let w = select(more[k & 3u], much[k & 3u], k < 4u);
    if (w == 0.0) { continue; }
    let i = first + (k * corners + v) * 2u;
    out.place += poses[i].xyz * w;
    out.normal += poses[i + 1u].xyz * w;
  }
  let bones = (u32(how.z) >> 4u) & 2047u;
  if (bones > 0u) {
    // which three joints move it, and how much each
    let s = poses[first + (u32(how.z) & 15u) * corners * 2u + v];
    let which = u32(s.x);
    let c = vec4f(out.place, 1.0);
    let at = arrayLength(&poses) - back + (bones - 1u) * 3u;
    var r = array<vec4f, 3>(vec4f(0.0), vec4f(0.0), vec4f(0.0));
    for (var k = 0u; k < 3u; k++) {
      let w = s[k + 1u];
      if (w <= 0.0) { continue; }
      let j = at + ((which >> (k * 8u)) & 255u) * 3u;
      r[0] += poses[j] * w; r[1] += poses[j + 1u] * w; r[2] += poses[j + 2u] * w;
    }
    out.place = vec3f(dot(r[0], c), dot(r[1], c), dot(r[2], c));
    out.normal = vec3f(dot(r[0].xyz, out.normal), dot(r[1].xyz, out.normal), dot(r[2].xyz, out.normal));
  }
  if (loose > 0.0 && how.w != 0.0) { out.place += waves(corner, time) * (how.w * loose); }
  return out;
}
// Where the side of a thin ribbon points (thin.wgsl) once its poses have turned it, before its joints do. `side`: from the ribbon's
// middle to this corner without a pose; it stays as long.
fn posed_side(v: u32, side: vec3f, much: vec4f, more: vec4f, how: vec4f) -> vec3f {
  let size = length(side);
  var out = side / max(size, 1e-9);
  let own = out;
  for (var k = 0u; k < (u32(how.z) & 15u); k++) {
    let w = select(more[k & 3u], much[k & 3u], k < 4u);
    let code = u32(poses[u32(how.x) + (k * u32(how.y) + v) * 2u + 1u].w);
    if (w == 0.0 || code == 0u) { continue; }
    out += (vec3f(f32(code & 255u), f32((code >> 8u) & 255u), f32(code >> 16u)) / 127.0 - 1.0 - own) * w;
  }
  return out * (size / max(length(out), 0.01));
}
