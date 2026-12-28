// The things. Behind frame.wgsl, the sun's functions (packages/sun) and stuff.wgsl. After a change: node kit/plain/make-shader.mjs

@group(2) @binding(0) var color_picture: texture_2d<f32>;
@group(2) @binding(1) var normal_picture: texture_2d<f32>;
// how closed in (red), how rough (green), how much metal (blue)
@group(2) @binding(2) var surface_picture: texture_2d<f32>;
@group(2) @binding(3) var glow_picture: texture_2d<f32>;
@group(2) @binding(4) var pictures: sampler;
// how much of the sky each point sees (package lens)
@group(3) @binding(0) var sky_seen: texture_2d<f32>;
@group(3) @binding(1) var soft_: sampler;
// what a mirror sees, blurred more in each smaller size (around.wgsl)
@group(3) @binding(2) var around: texture_2d<f32>;
// what stands between the lamps and it (cube.wgsl)
@group(3) @binding(3) var lamp_depths: texture_depth_2d_array;
@group(3) @binding(4) var lamp_sampler: sampler_comparison;

// A file says at most 1 for a light; this is what it means.
const MADE_TO_SHINE = 4.0;
// Kinds of thing: a model or an own shape, a box, a cylinder.
const BOX = 1u;
const CYLINDER = 2u;

struct Point {
  // the same to the bit as in form.wgsl
  @invariant @builtin(position) at: vec4f,
  @location(0) place: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec3f,
  @location(3) glow: vec3f,
  @location(4) uv: vec2f,
  // how rough, how much metal
  @location(5) surface: vec2f,
  // metres from its middle, along its own sides; half its size; which kind it is, and what it is made of
  @location(6) within: vec3f,
  @location(7) @interpolate(flat) half_size: vec3f,
  @location(8) @interpolate(flat) kind: vec2u,
  // its own sides, one metre long
  @location(9) @interpolate(flat) side_x: vec3f,
  @location(10) @interpolate(flat) side_y: vec3f,
  @location(11) @interpolate(flat) side_z: vec3f,
}

@vertex fn vs(
  @builtin(vertex_index) vertex: u32,
  // a corner: place, normal, place in its pictures; its own colour and roughness; its own light and metal. A roughness
  // below 0 says that the shape has no surface of its own and takes the thing's.
  @location(0) corner: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f, @location(3) paint: vec4f, @location(4) shine: vec4f,
  // the thing: three rows that place it, its colour and glow, its roughness, metal and kind
  @location(5) x: vec4f, @location(6) y: vec4f, @location(7) z: vec4f, @location(8) color: vec4f, @location(9) surface: vec4f,
  // how much of each pose, where its poses lie, how far it sways
  @location(10) much: vec4f, @location(11) more: vec4f, @location(12) how: vec4f,
) -> Point {
  let own = bent(vertex, corner, normal, much, more, how, max(-shine.r, 0.0));
  let c = vec4f(own.place, 1.0);
  let place = vec3f(dot(x, c), dot(y, c), dot(z, c));
  // the thing's own sides; a normal is stretched the other way round than a place
  let a = vec3f(x.x, y.x, z.x);
  let b = vec3f(x.y, y.y, z.y);
  let d = vec3f(x.z, y.z, z.z);
  let long = vec3f(length(a), length(b), length(d));
  let plain = paint.a < 0.0;
  var out: Point;
  out.at = frame.matrix * vec4f(place, 1.0);
  out.place = place;
  out.normal = a * (own.normal.x / dot(a, a)) + b * (own.normal.y / dot(b, b)) + d * (own.normal.z / dot(d, d));
  out.color = paint.rgb * color.rgb;
  // a shape shines in its colour, a model where it was made to
  out.glow = select(max(shine.rgb, vec3f(0.0)) * color.rgb * MADE_TO_SHINE * max(1.0 + color.a, 0.0), out.color * max(color.a, 0.0), plain);
  out.uv = uv;
  out.surface = select(vec2f(paint.a, shine.a), surface.xy, plain);
  out.within = corner * long;
  out.half_size = long * 0.5;
  // a corner without pictures may say what it is made of where its place in them would stand
  out.kind = vec2u(u32(surface.z), max(u32(surface.w), select(0u, u32(max(-uv.x - 1.0, 0.0)), uv.y < -0.5)));
  out.side_x = a / long.x;
  out.side_y = b / long.y;
  out.side_z = d / long.z;
  return out;
}

// Nothing real has an edge like a knife. Near the edges of a box and of a cylinder's lids the normal turns towards the
// next side, so that the edge catches the light. It costs no triangles.
fn worn(p: Point, n: vec3f) -> vec3f {
  let h = p.half_size;
  var own: vec3f;
  if (p.kind.x == BOX) {
    let r = min(0.035, 0.25 * min(h.x, min(h.y, h.z)));
    own = sign(p.within) * clamp((abs(p.within) - h + r) / r, vec3f(0.0), vec3f(1.0));
  } else {
    let r = min(0.03, 0.25 * min(h.x, h.y));
    let out = length(p.within.xz);
    let round = p.within.xz / max(out, 0.0001) * clamp((out - h.x + r) / r, 0.0, 1.0);
    own = vec3f(round.x, sign(p.within.y) * clamp((abs(p.within.y) - h.y + r) / r, 0.0, 1.0), round.y);
  }
  let turned = p.side_x * own.x + p.side_y * own.y + p.side_z * own.z;
  let size = length(turned);
  if (size < 0.5) { return n; }
  // from far away an edge is thinner than a pixel and would only flicker
  return normalize(mix(n, turned / size, clamp(1.6 - length(p.place) * 0.02, 0.0, 1.0)));
}

// Light from everywhere. Package sun gives it for the plain sky; here it takes the sky's own colour more, so that shade is
// cool beside warm sunlight, and what is smooth mirrors all that is really there (around.wgsl).
fn from_everywhere(s: Surface, view: vec3f) -> vec3f {
  let bright = dot(frame.sky.rgb, vec3f(0.3, 0.5, 0.2));
  let cool = min(mix(vec3f(1.0), frame.sky.rgb / max(bright, 0.004), 0.62), vec3f(1.9));
  let r = reflect(-view, s.normal);
  var q = r.xz / (abs(r.x) + abs(r.y) + abs(r.z));
  if (r.y < 0.0) { q = (1.0 - abs(q.yx)) * select(vec2f(-1.0), vec2f(1.0), q >= vec2f(0.0)); }
  let there = textureSampleLevel(around, soft_, q * 0.5 + 0.5, s.roughness * (f32(textureNumLevels(around)) - 1.5)).rgb;
  let known = select(sun.ambient_down.rgb, sky_color(r), r.y > 0.0);
  let f0 = mix(vec3f(0.04), s.albedo, s.metallic);
  let f = f0 + (max(vec3f(1.0 - s.roughness), f0) - f0) * pow(1.0 - saturate(dot(s.normal, view)), 5.0);
  // the package mixes its mirror with the light around by the roughness; ours stays sharper for longer
  let rough = s.roughness;
  let better = there * (1.0 - rough * rough) - known * (1.0 - rough) + ambient_from(s.normal) * (rough * rough - rough);
  return max(ambient_light(s, view) * cool + better * f * s.occlusion * (1.0 - 0.5 * rough), vec3f(0.0));
}

// A number for each dot of the picture, another in every picture.
fn grain_at(at: vec2f) -> f32 {
  let p = at + 5.588238 * (frame.moved.w % 64.0);
  return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715))));
}
// Everything that throws light on it: the sun, the sky and what is in it, the lamps. `even`: its normal without the relief,
// and how steep a lamp has to stand for all of the relief to show.
// Paint and what it mirrors in a lamp are kept apart and softened near it. `at`: where in the picture it is.
fn lit(s: Surface, even: vec4f, view: vec3f, place: vec3f, shade: f32, at: vec2f) -> vec3f {
  var given = vec3f(0.0);
  var glint = vec3f(0.0);
  var bare = s;
  bare.albedo = s.albedo * s.metallic;
  let turn = grain_at(at) * 6.2831853;
  let looks = i32(frame.work.x);
  for (var i = 0u; i < u32(frame.nebula.w); i++) {
    let lamp = frame.lamps[i * 2u];
    let way = lamp.xyz - place;
    let far = length(way);
    // it ends softly at its reach
    let left = clamp(1.0 - pow(far / lamp.w, 4.0), 0.0, 1.0);
    if (left <= 0.0) { continue; }
    let light = frame.lamps[i * 2u + 1u];
    let more = frame.lamp_more[i];
    let to_lamp = way / max(far, 0.001);
    let along = dot(even.xyz, to_lamp);
    let come = light.rgb * left * left / (far * far + light.w * light.w + 0.15);
    var open = 1.0;
    if (more.x >= 0.0) { open = lamp_shadow(u32(more.x), place, even.xyz, more.y, turn + f32(i), looks); }
    if (open <= 0.0) { continue; }
    // near a lamp a face is fully lit at the least tilt. Where the light only grazes it the relief would be nothing but
    // bright and black blotches, so there the even face decides
    given += come * open * max(mix(along, dot(s.normal, to_lamp), smoothstep(0.0, even.w, along)), 0.0) / PI;
    glint += direct_light(bare, view, to_lamp, come * open);
  }
  // close to a lamp an eye gets used to it: paint keeps its colour and never gets brighter than a third of sunlight, and only
  // what is mirrored may shine. A coloured lamp is a little white too, or red paint would be black beside it
  given = mix(given, vec3f(dot(given, vec3f(0.33))), 0.42);
  given /= 1.0 + max(given.r, max(given.g, given.b)) / 0.34;
  glint /= 1.0 + max(glint.r, max(glint.g, glint.b)) / 2.5;
  let lamps = s.albedo * (1.0 - s.metallic) * given * mix(1.0, s.occlusion, 0.7) + glint;
  return direct_light(s, view, sun.to_sun.xyz, sun.sun_light.rgb * shade) + from_everywhere(s, view) + lamps;
}

@fragment fn fs(p: Point) -> @location(0) vec4f {
  let across = dpdx(p.place); let down = dpdy(p.place);
  // what is finer than a pixel would only flicker
  let size_of_pixel = fwidth(p.within);
  let uv_across = dpdx(p.uv); let uv_down = dpdy(p.uv);
  let paint = textureSample(color_picture, pictures, p.uv);
  let bump = textureSample(normal_picture, pictures, p.uv).xyz * 2.0 - 1.0;
  let more = textureSample(surface_picture, pictures, p.uv);
  let shine = textureSample(glow_picture, pictures, p.uv);

  var n = normalize(p.normal);
  // where the picture's right and its top point to, in the world
  let area = uv_across.x * uv_down.y - uv_down.x * uv_across.y;
  let right = (across * uv_down.y - down * uv_across.y) * sign(area);
  let flat_right = right - n * dot(n, right);
  if (dot(flat_right, flat_right) > 1e-14 && abs(area) > 1e-14) {
    let t = normalize(flat_right);
    let top = -(down * uv_across.x - across * uv_down.x) * sign(area);
    let b = cross(n, t);
    n = normalize(t * bump.x + b * select(-1.0, 1.0, dot(b, top) > 0.0) * bump.y + n * max(bump.z, 0.05));
  }
  if (p.kind.x != 0u) { n = worn(p, n); }
  // what it is made of. Whatever brings normals of its own has said that already
  let painted_on = textureDimensions(normal_picture).x > 1u;
  // places in a picture may be below 0 too, and then they say nothing about what it is made of
  let kind = select(p.kind.y, 0u, max(max(textureDimensions(color_picture).x, textureDimensions(surface_picture).x), textureDimensions(glow_picture).x) > 1u);
  let side = vec3f(dot(n, p.side_x), dot(n, p.side_y), dot(n, p.side_z));
  let h = p.half_size;
  // wood grows along the longest side
  let long = select(select(vec3f(0.0, 0.0, 1.0), vec3f(1.0, 0.0, 0.0), h.x > h.z), vec3f(0.0, 1.0, 0.0), h.y >= max(h.x, h.z));
  let pixel = length(size_of_pixel);
  let near = 1.0 - clamp(pixel * 40.0, 0.0, 1.0);
  let fine = 1.0 - clamp(pixel * 90.0, 0.0, 1.0);
  var made = Made(vec3f(1.0), vec4f(0.0), 0.0, 1.0, 0.0, 1.0);
  if (!painted_on) { made = made_of(kind, p.within, side, long, select(1.0, h.y - p.within.y, p.kind.x != 0u), near, fine, frame.right.w > 0.0); }
  // a step from one pixel to the next can't be steeper than this, or edges of things would sparkle
  let most = pixel * 0.7;
  // smooth paint and glass have no grain to see
  let much = select(1.0, smoothstep(0.1, 0.5, p.surface.x * more.g), kind == 0u);
  let by_x = clamp(dpdx(made.high), -most, most) * much;
  let by_y = clamp(dpdy(made.high), -most, most) * much;
  // every blade of grass would throw its own dark edge in the low light of a lantern
  let even = vec4f(select(n, normalize(p.normal), painted_on), select(0.3, 1.4, kind == GRASS));
  if (!painted_on && frame.right.w > 0.0) { n = bumped(n, across, down, by_x, by_y); }

  var s: Surface;
  s.albedo = p.color * paint.rgb;
  s.roughness = clamp(p.surface.x * more.g, 0.045, 1.0);
  s.metallic = p.surface.y * more.b;
  s.normal = n;
  let seen = textureSampleLevel(sky_seen, soft_, p.at.xy * frame.size.zw, 0.0).r;
  s.occlusion = more.r * seen;
  s.albedo = mix(s.albedo * made.tint, made.over.rgb, made.over.a);
  s.roughness = clamp(s.roughness + made.rough * smoothstep(0.0, 0.3, s.roughness), 0.045, 1.0);
  s.metallic = select(s.metallic * made.metal, s.metallic, s.metallic < 0.0);
  s.occlusion *= made.open;

  let view = normalize(-p.place);
  let shine_of_its_own = p.glow * shine.rgb;
  // the way out of the triangle itself, or the bent edges would shade themselves
  let shade = sun_shadow(p.place, normalize(p.normal), p.at.xy);
  if (p.surface.y < 0.0) {
    // the tint darkens what is behind it more than it shines itself, or the pane would look like milk
    // glass: its colour covers a part of what is behind it, and what it mirrors lies on top, most at a flat angle
    let tint = clamp(-p.surface.y * paint.a, 0.0, 1.0);
    s.metallic = 0.0;
    s.occlusion = 1.0;
    let painted = lit(s, even, view, p.place, shade, p.at.xy);
    s.albedo = vec3f(0.0);
    // a pane as rough as can be is no glass but ink or shadow in the air: it mirrors nothing, however near the lamp
    let glassy = 1.0 - smoothstep(0.90, 0.98, p.surface.x * more.g);
    let mirror = lit(s, even, view, p.place, shade, p.at.xy);
    let bare = mirror * glassy;
    let flat_on = (0.04 + 0.96 * pow(1.0 - saturate(dot(s.normal, view)), 5.0)) * glassy;
    let cover = max(tint + (1.0 - tint) * flat_on, 1e-4);
    return vec4f(min(in_haze((mix(bare, max(painted - mirror * (1.0 - glassy), vec3f(0.0)), 0.35) * tint + bare * (1.0 - tint)) / cover + shine_of_its_own, p.place), vec3f(20000.0)), cover);
  }
  // in a narrow corner a little of the sun is lost too, finer than a shadow map can tell
  let c = lit(s, even, view, p.place, shade * mix(1.0, s.occlusion, 0.35), p.at.xy);
  // brighter than this the card has no number for
  return vec4f(min(in_haze(c + shine_of_its_own, p.place), vec3f(20000.0)), 1.0);
}
