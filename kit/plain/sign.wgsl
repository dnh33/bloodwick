// Writing in the world (kit.Sign). Behind frame.wgsl, the sun's functions, air.wgsl, cube.wgsl and room.wgsl.
// Each instance is one quad: either a solid background panel (kind < 0.5) or one glyph sampled from the R8 SDF atlas.
// After a change: node kit/plain/make-shader.mjs

@group(2) @binding(0) var sign_atlas: texture_2d<f32>;
@group(2) @binding(1) var sign_look: sampler;
@group(3) @binding(1) var soft_: sampler;
@group(3) @binding(2) var around: texture_2d<f32>;
@group(3) @binding(4) var lamp_depths: texture_depth_2d_array;
@group(3) @binding(5) var lamp_sampler: sampler_comparison;
@group(3) @binding(6) var light_before: texture_2d<f32>;
@group(3) @binding(7) var depth_seen: texture_depth_2d;
@group(3) @binding(12) var small_depths: texture_depth_2d_array;

struct Glyph {
  @builtin(position) at: vec4f,
  @location(0) place: vec3f,
  @location(1) uv: vec2f,
  @location(2) @interpolate(flat) light: vec3f,
  // x: 0 panel, 1 letter, and 2 more when the light of the place falls on it; y: alpha
  @location(3) @interpolate(flat) how: vec2f,
  @location(4) @interpolate(flat) even: vec3f,
}

@vertex fn vs(
  @builtin(vertex_index) i: u32,
  // origin.xyz: top-left corner relative to camera; origin.w: as Glyph.how.x
  @location(0) origin: vec4f,
  // right.xyz: left-to-right span in metres; right.w: atlas u0
  @location(1) right: vec4f,
  // down.xyz: top-to-bottom span in metres; down.w: atlas v0
  @location(2) down: vec4f,
  // uv_size.xy: atlas cell span (du, dv); uv_size.w: alpha
  @location(3) uv_size: vec4f,
  // light.rgb: linear HDR light
  @location(4) light: vec4f,
) -> Glyph {
  // CCW facing right x (-down): (0,1), (1,1), (1,0) and (0,1), (1,0), (0,0)
  let qx = select(0.0, 1.0, i == 1u || i == 2u || i == 4u);
  let qy = select(0.0, 1.0, i == 0u || i == 1u || i == 3u);
  let place = origin.xyz + right.xyz * qx + down.xyz * qy;
  let uv = vec2f(right.w + uv_size.x * qx, down.w + uv_size.y * qy);
  return Glyph(frame.matrix * vec4f(place, 1.0), place, uv, light.rgb, vec2f(origin.w, uv_size.w), normalize(cross(down.xyz, right.xyz)));
}

// What dull white paint gives back there, as thing.wgsl works it out for a wall, so that ink is never brighter than the wall it is on.
fn taken(place: vec3f, n: vec3f, at: vec2f) -> vec3f {
  let film = frame.up.w > 0.5;
  let turn = grain_at(at) * 6.2831853;
  var sum = vec3f(0.0);
  for (var i = 0u; i < u32(frame.nebula.w); i++) {
    let lamp = frame.lamps[i * 2u];
    let way = lamp.xyz - place;
    let far = length(way);
    let left = clamp(1.0 - pow(far / lamp.w, 4.0), 0.0, 1.0);
    let along = dot(n, way) / max(far, 0.001);
    let beam = in_cone(i, -way / max(far, 0.001));
    if (left <= 0.0 || along <= 0.0 || beam <= 0.0) { continue; }
    let light = frame.lamps[i * 2u + 1u];
    let more = frame.lamp_more[i];
    let near = select(0.15, more.y * more.y + select(0.0004, 0.028, more.y > 0.0), film);
    var open = 1.0;
    if (more.x >= 0.0) {
      let cube = u32(more.x);
      if (cube >= SMALL) { open = small_shadow(cube, place, n, 0.0, turn + f32(i), 4); }
      else { open = lamp_shadow(cube, place, n, 0.0, more.y, turn + f32(i), 6); }
      open = mix(1.0, open, more.z);
    }
    sum += light.rgb * (beam * left * left / (far * far + light.w * light.w + near) * open * along / PI);
  }
  if (!film) {
    sum = mix(sum, vec3f(dot(sum, vec3f(0.33))), 0.42);
    sum /= 1.0 + max(sum.r, max(sum.g, sum.b)) / 0.34;
  }
  let by_sun = max(dot(n, sun.to_sun.xyz), 0.0);
  if (by_sun > 0.0) { sum += sun.sun_light.rgb * (by_sun / PI * sun_shadow(place, n, at)); }
  // the shadow of somebody unseen lies on all of the wall's light, and so on the ink
  let stays = unseen_shadow(place, n, turn, 6);
  if (frame.room_low.w > 0.5) { return (sum + room_shade(place, n)) * stays; }
  return (sum + ambient_from(n)) * stays;
}

@fragment fn fs(p: Glyph) -> @location(0) vec4f {
  // uniform control flow before textureSample and fwidth
  let d = textureSample(sign_atlas, sign_look, p.uv).r;
  let w = clamp(fwidth(d) * 0.75, 0.015, 0.35);
  let edge = smoothstep(0.5 - w, 0.5 + w, d);
  let cover = select(1.0, edge, p.how.x == 1.0 || p.how.x == 3.0) * p.how.y;
  // not `discard`: Apple's chips draw coloured dots where a loop comes after one
  if (cover <= 0.001) { return vec4f(0.0); }
  var light = p.light;
  if (p.how.x >= 2.0) { light *= taken(p.place, p.even, p.at.xy); }
  return vec4f(min(in_haze(light, p.place), vec3f(20000.0)), cover);
}
