// Skin that creases where it is pressed together and that blood comes into and leaves (`creases` and `flush` of kit.Thing). Only in the shader of
// what has any of it, behind thing.wgsl (face.blood). After a change: node kit/plain/make-shader.mjs

// How far a crease goes in where its picture is black, metres.
const CREASE_DEEP = 0.0016;
// A picture says nothing with this: neither in nor out.
const LEVEL_SKIN = vec2f(128.0 / 255.0);

// How much the skin is pressed together at this corner, by all its poses: along its picture's height, which folds it across, and along its width.
// Below 0 it is stretched. Both of a pose lie in one number, as `pressed` in face.blood puts them.
fn pressed_at(v: u32, corner: vec3f, much: vec4f, more: vec4f, how: vec4f) -> vec2f {
  var out = vec2f(0.0);
  for (var k = 0u; k < (u32(how.z) & 15u); k++) {
    let w = weight_of(k, corner, much, more, how);
    if (w == 0.0) { continue; }
    let both = u32(poses[u32(how.x) + (k * corners_of(how) + v) * 2u].w);
    if (both > 0u) { out += (vec2f(f32(both & 4095u), f32(both >> 12u)) - 2048.0) / 2047.0 * w; }
  }
  return out;
}

struct Creased {
  // how the skin leans, along the picture's right and its top
  lean: vec2f,
  // how deep in a crease it is, 0 to 1
  deep: f32,
  // more blood than at rest, or less
  blood: f32,
}
// `right`, `down`: how the place in the picture changes from pixel to pixel; `long`: metres that the whole picture is wide and high here.
fn creased(uv: vec2f, right: vec2f, down: vec2f, long: vec2f, pressed: vec2f, creases: f32, flush: f32) -> Creased {
  let size = vec2f(textureDimensions(glow_picture));
  // without a picture there are no creases, and blood comes everywhere alike
  let drawn = size.x > 1.0;
  let here = select(vec3f(LEVEL_SKIN, 1.0), textureSampleGrad(glow_picture, pictures, uv, right, down).rgb, drawn);
  let folds = smoothstep(vec2f(0.03), vec2f(0.30), pressed) * creases;
  var out = Creased(vec2f(0.0), 0.0, 0.0);
  if (drawn && folds.x + folds.y > 0.001) {
    // no finer than a pixel, or it would sparkle
    let step_ = max(1.0 / size, 0.5 * (abs(right) + abs(down)));
    let high = dot(here.rg - LEVEL_SKIN, folds);
    let beside = dot(textureSampleGrad(glow_picture, pictures, uv + vec2f(step_.x, 0.0), right, down).rg - LEVEL_SKIN, folds);
    let above = dot(textureSampleGrad(glow_picture, pictures, uv - vec2f(0.0, step_.y), right, down).rg - LEVEL_SKIN, folds);
    out.lean = clamp(vec2f(beside - high, above - high) * 2.0 * CREASE_DEEP / max(step_ * long, vec2f(1e-6)), vec2f(-1.6), vec2f(1.6));
    out.deep = saturate(-high * 2.2);
  }
  // skin that is stretched tight goes pale, and where it is pressed together the blood stands
  let tight = saturate(-min(pressed.x, pressed.y) * 1.6) * creases;
  out.blood = flush * here.b - 0.30 * tight * select(0.0, 1.0, drawn) + 0.22 * max(folds.x, folds.y) * select(0.0, 1.0, drawn);
  return out;
}
// What blood does to the colour of skin: it takes the green and the blue. Without it skin is dull and a little cold.
fn with_blood(albedo: vec3f, blood: f32) -> vec3f {
  let pale = vec3f(0.86, 1.02, 1.06);
  return albedo * select(mix(vec3f(1.0), pale, saturate(-blood)), exp(-vec3f(0.10, 0.80, 0.66) * blood), blood > 0.0);
}
