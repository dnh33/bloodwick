// Shapes that move: up to eight poses are added to a corner, each as much as the thing says, joints turn it, and what is loose sways.
// Behind frame.wgsl. After a change: node kit/plain/make-shader.mjs

// two for each corner of each pose: how far it goes, how its normal turns
@group(0) @binding(1) var<storage, read> poses: array<vec4f>;

// How many corners each pose has. Below 0: the thing's left side has numbers of its own.
fn corners_of(how: vec4f) -> u32 { return u32(abs(how.y)); }
// How much of a pose comes to a corner. With two sides both numbers lie in one, and in the middle, a centimetre to each side, one goes over into the
// other (`both_sides` in face.blood).
fn weight_of(k: u32, corner: vec3f, much: vec4f, more: vec4f, how: vec4f) -> f32 {
  let w = select(more[k & 3u], much[k & 3u], k < 4u);
  if (how.y >= 0.0) { return w; }
  let both = vec2f(f32(u32(w) & 4095u), f32(u32(w) >> 12u)) - 1024.0;
  let left = smoothstep(-0.01, 0.01, corner.x);
  return (both.x * (1.0 - left) + both.y * left) / 1024.0;
}

struct Bent { place: vec3f, normal: vec3f }

// Ground that keeps its heights (lay in plain.blood): how.z ends in 15, how.y has the corners along each side, 1024 times those along z and those
// along x. Four heights lie in each vec4.
const GROUND: u32 = 15u;
fn height_of(first: u32, i: u32) -> f32 { return poses[first + (i >> 2u)][i & 3u]; }
// The second number of a corner of ground, behind all the heights; 0 for ground without any and for all else.
fn mark_of(v: u32, how: vec4f) -> f32 {
  let y = u32(how.y);
  if ((u32(how.z) & 15u) != GROUND || (y >> 20u) == 0u) { return 0.0; }
  return height_of(u32(how.x), (y & 1023u) * ((y >> 10u) & 1023u) + v);
}
fn on_ground(v: u32, corner: vec3f, how: vec4f) -> Bent {
  let first = u32(how.x);
  let across = u32(how.y) & 1023u;
  let along = (u32(how.y) >> 10u) & 1023u;
  let x = v % across;
  let z = v / across;
  let a = max(x, 1u) - 1u; let b = min(x + 1u, across - 1u);
  let c = max(z, 1u) - 1u; let d = min(z + 1u, along - 1u);
  // in the mesh's own measure, which is one metre wide and deep
  let lean_x = (height_of(first, z * across + a) - height_of(first, z * across + b)) * f32(across - 1u) / f32(b - a);
  let lean_z = (height_of(first, c * across + x) - height_of(first, d * across + x)) * f32(along - 1u) / f32(d - c);
  return Bent(vec3f(corner.x, height_of(first, v), corner.z), vec3f(lean_x, 1.0, lean_z));
}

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
  if ((u32(how.z) & 15u) == GROUND) { return on_ground(v, corner, how); }
  var out = Bent(corner, normal);
  let first = u32(how.x);
  let corners = corners_of(how);
  for (var k = 0u; k < (u32(how.z) & 15u); k++) {
    let w = weight_of(k, corner, much, more, how);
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
fn posed_side(v: u32, corner: vec3f, side: vec3f, much: vec4f, more: vec4f, how: vec4f) -> vec3f {
  let size = length(side);
  var out = side / max(size, 1e-9);
  let own = out;
  for (var k = 0u; k < (u32(how.z) & 15u); k++) {
    let w = weight_of(k, corner, much, more, how);
    let code = u32(poses[u32(how.x) + (k * corners_of(how) + v) * 2u + 1u].w);
    if (w == 0.0 || code == 0u) { continue; }
    out += (vec3f(f32(code & 255u), f32((code >> 8u) & 255u), f32(code >> 16u)) / 127.0 - 1.0 - own) * w;
  }
  return out * (size / max(length(out), 0.01));
}
