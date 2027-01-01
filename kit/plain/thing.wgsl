// The things. Behind frame.wgsl, the sun's functions (packages/sun), stuff.wgsl and laid.wgsl. After a change: node kit/plain/make-shader.mjs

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
// what the walls give back to each point (bounce.wgsl), what stands between the lamps and it (cube.wgsl), the picture before
@group(3) @binding(3) var bounced: texture_2d<f32>;
@group(3) @binding(4) var lamp_depths: texture_depth_2d_array;
@group(3) @binding(5) var lamp_sampler: sampler_comparison;
@group(3) @binding(6) var light_before: texture_2d<f32>;
@group(3) @binding(7) var depth_seen: texture_depth_2d;
// what a polished floor mirrors, blurred more in each smaller size; its alpha says how high above the floor that is (fs)
@group(3) @binding(11) var polished: texture_2d<f32>;
@group(3) @binding(12) var small_depths: texture_depth_2d_array;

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
  // and the number that a game gave it to look unlike others; 1: no shadow falls on it, and the clear layer above that bit
  @location(8) @interpolate(flat) kind: vec4u,
  // its own sides, one metre long
  @location(9) @interpolate(flat) side_x: vec3f,
  @location(10) @interpolate(flat) side_y: vec3f,
  @location(11) @interpolate(flat) side_z: vec3f,
  // for a ribbon as thin as hair (thin.wgsl): from its middle in pixels, and half its width
  @location(12) @interpolate(linear) across: vec2f,
  @location(13) half_: f32,
  // MORE OF A POINT
}

// True in the copy of this shader that lights the thin ribbons. There `sky_seen` holds how much they cover, not the sky.
const THIN = false;
// And another for what has a clear layer, so that nothing else pays for its second mirror (prepare_coat in plain.blood).
const COATED = false;
// And in those for what a game's own surface picture lies on (covered.wgsl).
const COVERED = false;
// And in the one for what one looks through (clear.blood). There `sky_seen` holds the picture behind it, and `depth_seen` how far that is.
const CLEAR = false;
// Whether there are small shadows and truer metal at all. False in the shaders of the lowest level (for_level in plain.blood).
const FINER = true;

// Numbers of `kit.Stuff` that light goes into.
const SKIN = 16u;
const WAX = 17u;
const HAIR = 18u;
const EYE = 19u;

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
  // on a thin ribbon: its normal is twice as long, and where a glow and the metal stand is the way from its middle
  let long_normal = length(normal);
  let ribbon = long_normal > 1.5;
  let own = bent(vertex, corner, normal / select(1.0, long_normal, ribbon), much, more, how, max(-shine.r, 0.0));
  let c = vec4f(own.place, 1.0);
  var place = vec3f(dot(x, c), dot(y, c), dot(z, c));
  // the thing's own sides; a normal is stretched the other way round than a place
  let a = vec3f(x.x, y.x, z.x);
  let b = vec3f(x.y, y.y, z.y);
  let d = vec3f(x.z, y.z, z.z);
  let long = vec3f(length(a), length(b), length(d));
  let plain = paint.a < 0.0;
  var out: Point;
  out.normal = a * (own.normal.x / dot(a, a)) + b * (own.normal.y / dot(b, b)) + d * (own.normal.z / dot(d, d));
  out.across = vec2f(0.0);
  out.half_ = 1000.0;
  // everywhere else, in mirrors, a ribbon is as it was made
  if (THIN && ribbon) {
    // the middle of the ribbon goes the way of this corner, joints and all
    let m = vec4f(bent(vertex, corner - posed_side(vertex, corner, shine.gba, much, more, how), normal / long_normal, much, more, how, max(-shine.r, 0.0)).place, 1.0);
    let mid = vec3f(dot(x, m), dot(y, m), dot(z, m));
    let t = thinned(mid, place - mid, out.normal, long_normal - 2.0);
    out.normal = thin_normal(out.normal, place - mid, frame.eye.xyz - mid, t.half_);
    out.across = t.across;
    out.half_ = t.half_;
    place = t.place;
  }
  out.at = frame.matrix * vec4f(place, 1.0);
  out.place = place;
  out.color = paint.rgb * color.rgb;
  // a shape shines in its colour, a model where it was made to
  out.glow = select(select(max(shine.rgb, vec3f(0.0)), vec3f(0.0), ribbon) * color.rgb * MADE_TO_SHINE * max(1.0 + color.a, 0.0), out.color * max(color.a, 0.0), plain);
  out.uv = uv;
  // what light goes into is said together with how rough it is, twos for each
  let into = floor(max(paint.a, 0.0) * 0.4999);
  out.surface = select(vec2f(paint.a - into * 2.0, select(shine.a, 0.0, ribbon)), vec2f(surface.x, min(surface.y, 1.0)), plain);
  out.within = corner * long;
  out.half_size = long * 0.5;
  // a corner without pictures may say what it is made of where its place in them would stand
  // surface.w: what it is made of, 0 to 31, and 32 more when no shadow falls on it; above that its clear layer,
  // how much and how rough, 0 to 15 (thing_bytes in plain.blood). surface.z: its kind, its number from 0 to 1023, and which of the game's own
  // surfaces it has, one more than its number, 0 to 15, and above that its frost, 0 to 255; these two go on top of what stands above the stuff.
  // Above the clear layer in surface.w: which of the game's surface pictures lies on it, one more than its number; that goes on top of all
  out.kind = vec4u(u32(surface.z) & 3u, max(max(u32(surface.w) & 31u, u32(into)), select(0u, u32(max(-uv.x - 1.0, 0.0)), uv.y < -0.5 && into == 0.0)), (u32(surface.z) >> 2u) & 1023u, ((u32(surface.w) >> 5u) & 1023u) | ((u32(surface.z) >> 12u) << 10u) | ((u32(surface.w) >> 15u) << 22u));
  // an eye has no sides: what the thing says of its pupil goes there (`pupil`). It comes above 2 where a shape without a surface of its own has its metal
  if (out.kind.y == EYE) { out.half_size = vec3f(max(surface.y - 2.0, 0.0)); }
  out.side_x = a / long.x;
  out.side_y = b / long.y;
  out.side_z = d / long.z;
  // MORE OF A CORNER
  return out;
}

// Whether the surface that a point lies on ends there, `past` metres beyond the edge that lies `to_edge` metres away along `way`: 1 there is air, 0
// something goes on in the same plane or stands in the way, such as the floor below a wall. Seen in the depth of the picture, so only the
// camera's own picture knows; in mirrors and small pictures every edge counts as free.
fn free_edge(place: vec3f, n: vec3f, way: vec3f, to_edge: f32) -> f32 {
  if (frame.shake.y == 0.0 || frame.room_mid.w > 0.5) { return 1.0; }
  let ahead = length(place - frame.eye.xyz);
  let along = dot(way, (place - frame.eye.xyz) / ahead);
  // far enough to be another dot of the depth, also where one looks along it
  let past = max(0.003, 1.6 * ahead * 2.0 * length(frame.up.xyz) * frame.size.w / max(sqrt(max(1.0 - along * along, 0.0)), 0.1));
  let c = frame.matrix * vec4f(place + way * (to_edge + past), 1.0);
  // outside of the picture nobody knows, and no edge is seen less than a wrong one
  if (c.w < frame.matrix[3].z) { return 0.0; }
  let dot_ = floor((c.xy / c.w * vec2f(0.5, -0.5) + 0.5) * frame.size.xy) + 0.5;
  if (any(dot_ < vec2f(0.0)) || any(dot_ > frame.size.xy)) { return 0.0; }
  // the same plane, exactly where that dot looks
  let p = dot_ * frame.size.zw * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0) - frame.shake.xy;
  let toward = dot(n, frame.ahead.xyz + frame.right.xyz * p.x + frame.up.xyz * p.y);
  let plane = dot(n, place) / select(toward, -1e-4, abs(toward) < 1e-4);
  let deeper = far_at(dot_ * frame.size.zw) - plane;
  // what stands far before it only hides the edge
  return max(smoothstep(0.25 * past, 0.6 * past, deeper), 1.0 - step(-max(20.0 * past, 0.1), deeper));
}
// Nothing real has an edge like a knife. Near the edges of a box and of a cylinder's lids the normal turns towards the
// next side, so that the edge catches the light. It costs no triangles. Where it meets something there is no edge: a wall that stands on the
// floor would have a line along its foot, and one made of two boxes a line where they meet.
fn worn(p: Point, n: vec3f) -> vec3f {
  let h = p.half_size;
  var own: vec3f;
  if (p.kind.x == BOX) {
    let r = min(0.035, 0.25 * min(h.x, min(h.y, h.z)));
    let sides = sign(p.within);
    own = sides * clamp((abs(p.within) - h + r) / r, vec3f(0.0), vec3f(1.0));
    // not for the side one looks at itself
    let facing = abs(vec3f(dot(n, p.side_x), dot(n, p.side_y), dot(n, p.side_z)));
    if (own.x != 0.0 && facing.x < 0.7) { own.x *= free_edge(p.place, n, p.side_x * sides.x, h.x - abs(p.within.x)); }
    if (own.y != 0.0 && facing.y < 0.7) { own.y *= free_edge(p.place, n, p.side_y * sides.y, h.y - abs(p.within.y)); }
    if (own.z != 0.0 && facing.z < 0.7) { own.z *= free_edge(p.place, n, p.side_z * sides.z, h.z - abs(p.within.z)); }
  } else {
    let r = min(0.03, 0.25 * min(h.x, h.y));
    let out = length(p.within.xz);
    let round = p.within.xz / max(out, 0.0001) * clamp((out - h.x + r) / r, 0.0, 1.0);
    own = vec3f(round.x, sign(p.within.y) * clamp((abs(p.within.y) - h.y + r) / r, 0.0, 1.0), round.y);
    if (own.y != 0.0 && abs(dot(n, p.side_y)) < 0.7) { own.y *= free_edge(p.place, n, p.side_y * sign(p.within.y), h.y - abs(p.within.y)); }
  }
  let turned = p.side_x * own.x + p.side_y * own.y + p.side_z * own.z;
  let size = length(turned);
  if (size < 0.5) { return n; }
  // from far away an edge is thinner than a pixel and would only flicker
  return normalize(mix(n, turned / size, clamp(1.6 - length(p.place) * 0.02, 0.0, 1.0)));
}

// Where in the picture one looks that way, from the eye that the floor mirrors.
fn seen_that_way(r: vec3f) -> vec2f {
  let way = vec3f(r.x, -r.y, r.z);
  let ahead = max(dot(way, frame.ahead.xyz), 0.05);
  return vec2f(dot(way, frame.right.xyz) / dot(frame.right.xyz, frame.right.xyz), -dot(way, frame.up.xyz) / dot(frame.up.xyz, frame.up.xyz)) * 0.5 / ahead;
}
// What a polished floor mirrors here, and how much that counts. It is a picture of its own: what stands above the floor, drawn from
// below it, so that the point of the picture where the floor is shows what is mirrored there.
fn from_floor(s: Surface, m: Into, view: vec3f, place: vec3f) -> vec4f {
  if (frame.room_high.w < 1.5 || m.even.y < 0.98 || abs(place.y - frame.horizon.w) > 0.02) { return vec4f(0.0); }
  let much = frame.eye.w * (1.0 - smoothstep(0.45, 0.70, s.roughness));
  if (much <= 0.0) { return vec4f(0.0); }
  let at = m.at * frame.size.zw;
  // what stands far above the floor is bent away more by its relief, and blurred more. At a flat angle a rough floor draws it out upwards
  let bent_ = clamp(seen_that_way(reflect(-view, s.normal)) - seen_that_way(reflect(-view, m.even)), vec2f(-0.25), vec2f(0.25));
  let wide = s.roughness * s.roughness * vec2f(max(dot(m.even, view), 0.2) / length(frame.right.xyz), 1.0 / length(frame.up.xyz));
  let high = textureSampleLevel(polished, soft_, at, 0.0).a;
  let turn = grain_at(m.at + 29.0) * 6.2831853;
  let dots = vec2f(textureDimensions(polished));
  var sum = vec3f(0.0);
  for (var i = 0; i < 6; i++) {
    let k = (f32(i) + 0.5) / 6.0;
    let a = turn + f32(i) * 2.3999632;
    let off = vec2f(cos(a), sin(a)) * sqrt(k) * 1.2 * wide;
    // twice: how far it goes by how high that is which stands there, so that nothing sharp beside something blurred tears an edge into it
    let there = textureSampleLevel(polished, soft_, at + (bent_ + off) * high, 0.0).a;
    let far = max(min(there, 1.0), high * 0.5);
    let size = wide * far * dots;
    let level = max(log2(max(sqrt(size.x * size.y) * 0.8, 0.001)), 0.0);
    sum += min(textureSampleLevel(polished, soft_, at + (bent_ + off) * far, level).rgb, vec3f(30.0));
  }
  return vec4f(sum / 6.0, much);
}

// Light from everywhere. Package sun gives it for the plain sky; here it takes the sky's own colour more, so that shade is
// cool beside warm sunlight, and what is smooth mirrors all that is really there (around.wgsl).
fn from_everywhere(s: Surface, m: Into, view: vec3f, place: vec3f) -> vec3f {
  let bright = dot(frame.sky.rgb, vec3f(0.3, 0.5, 0.2));
  let cool = min(mix(vec3f(1.0), frame.sky.rgb / max(bright, 0.004), 0.62), vec3f(1.9));
  let r = reflect(-view, s.normal);
  var there = around_in(r, s.roughness * (f32(textureNumLevels(around)) - 1.5));
  let stands = from_floor(s, m, view, place);
  there = mix(there, stands.rgb, stands.a);
  let f0 = mix(vec3f(0.04), s.albedo, s.metallic);
  let f = f0 + (max(vec3f(1.0 - s.roughness), f0) - f0) * pow(1.0 - saturate(dot(s.normal, view)), 5.0);
  // The mirror brings the sky's colour with it, so only the light that goes into the paint is made cooler. The package mixes its mirror
  // with the light around by the roughness; ours stays sharper for longer.
  let rough = s.roughness;
  let given = ambient_from(s.normal);
  // ink says by a `whole` of 0 that it mirrors nothing, and that means the light around as well
  let mirror = select(mix(there, given, rough * rough) + there * (m.whole - 1.0), vec3f(0.0), m.whole.x == 0.0);
  // light goes on between bright surfaces, so their hollows are less dark: as in the package's ambient_light
  let ao = vec3f(s.occlusion);
  let many = max(ao, ((ao * (2.0404 * s.albedo - 0.3324) + (-4.7951 * s.albedo + 0.6417)) * ao + (2.7552 * s.albedo + 0.6903)) * ao);
  let paint = (1.0 - f) * (1.0 - s.metallic) * s.albedo * given * many * cool;
  return max(paint + mirror * f * s.occlusion * (1.0 - 0.5 * rough), vec3f(0.0));
}

// What kind of light goes into it, its normal without any relief, the way its strands run (for skin and eyes: 1 when they are looked
// at from a hand's breadth away, else 0), and where in the picture it is.
// `lids`: only for an eye, how much of the light its lids and lashes let through to here.
// `coat`: how much of a clear layer lies on it, and how rough that is. `whole`: what light that goes to and fro in rough metal adds. `side`: the way its side looks, also where its edge is
// drawn round.
struct Into { kind: u32, even: vec3f, along: vec3f, at: vec2f, unshaded: bool, lids: f32, coat: vec2f, whole: vec3f, side: vec3f }

// Eyes. The picture is laid over the ball from the front: its middle is the pupil, `CORNEA` the edge of the iris.
const CORNEA = 0.155;
// The pupil as wide as the game wants it. In the picture it reaches `MADE` of the way to the edge of the iris, 0 to 1; a thing's `pupil`
// says how far it shall: the iris is drawn together or apart around it. 0 leaves the picture as it was painted. Its whole number says
// what is in it: 1 it shines back like a beast's, 2 to 65 a thread swims across, so many 64ths of its way (kit.pupil).
const MADE = 0.47;
fn pupil(says: f32) -> vec3f {
  if (says <= 0.0) { return vec3f(MADE, 0.0, -1.0); }
  let what = floor(says);
  return vec3f(clamp(fract(says), 0.12, 0.92), select(0.0, 1.0, what == 1.0), select(-1.0, (what - 2.0) / 64.0, what >= 2.0));
}
fn through_iris(at: vec2f, wide: f32) -> vec2f {
  let off = (at - 0.5) / CORNEA;
  let far = length(off);
  if (far >= 1.0 || far < 1e-4 || wide == MADE) { return at; }
  let was = select(1.0 - (1.0 - far) * (1.0 - MADE) / (1.0 - wide), far * MADE / wide, far < wide);
  return 0.5 + off / far * was * CORNEA;
}
// How much of the light the lids and lashes let through: whatever stands a few millimetres in front of the ball, seen in the depth of the
// picture. So it follows every blink. `right`, `top`: along the ball, as its picture lies on it.
fn under_lids(place: vec3f, n: vec3f, right: vec3f, top: vec3f, at: vec2f) -> f32 {
  let reach = 0.008;
  // how wide a dot of the depth is there, or a slope would hide itself
  let dot_ = length(place - frame.eye.xyz) * 2.0 * length(frame.up.xyz) * frame.size.w;
  let facing = max(dot(n, normalize(frame.eye.xyz - place)), 0.25);
  let slack = 0.0004 + dot_ * 0.6 * sqrt(max(1.0 - facing * facing, 0.0)) / facing;
  let turn = grain_at(at + 29.0) * 6.2831853;
  let start = grain_at(at.yx + 11.0);
  var way = vec2f(cos(turn), sin(turn));
  var hidden = 0.0;
  var all = 0.0;
  for (var i = 0; i < 16; i++) {
    let r = reach * sqrt((f32(i) + start) / 16.0);
    let p = place + (right * way.x + top * way.y) * r - n * (r * r * 40.0);
    let c = frame.matrix * vec4f(p, 1.0);
    let stands = c.w - far_at(c.xy / c.w * vec2f(0.5, -0.5) + 0.5);
    // the upper lid hangs over, the lower one hardly
    let much = (1.0 - r / reach) * (0.35 + 0.65 * smoothstep(-0.4, 0.8, way.y));
    hidden += much * smoothstep(slack, slack + 0.0012, stands) * step(stands, 0.03);
    all += much;
    way = vec2f(way.x * -0.73736888 - way.y * 0.67549030, way.x * 0.67549030 + way.y * -0.73736888);
  }
  return 1.0 - 0.8 * smoothstep(0.04, 0.75, hidden / all);
}

// What is mirrored of a light. `wide`: how large the light looks from here.
fn mirrored(n: vec3f, view: vec3f, l: vec3f, rough: f32, f0: vec3f, wide: f32) -> vec3f {
  let h = normalize(view + l + vec3f(1e-6));
  let nl = saturate(dot(n, l));
  let nv = max(dot(n, view), 1e-3);
  let nh = saturate(dot(n, h));
  let own = max(rough * rough, 0.0015);
  let a = min(own + wide * 0.5, 1.0);
  let a2 = a * a;
  let d = nh * nh * (a2 - 1.0) + 1.0;
  // a wide light is as bright as a small one in all: what is spread out is that much less
  let ndf = a2 / (PI * d * d) * (own / a) * (own / a);
  let v2 = own * own;
  let vis = 0.5 / max(nl * sqrt(nv * nv * (1.0 - v2) + v2) + nv * sqrt(nl * nl * (1.0 - v2) + v2), 1e-4);
  let f = f0 + (1.0 - f0) * pow(1.0 - saturate(dot(view, h)), 5.0);
  return f * (ndf * vis * nl);
}
// How far a light stands behind what one looks at: 1 straight behind, 0 from the side and from the front.
fn behind_it(view: vec3f, l: vec3f) -> f32 {
  let c = saturate(-dot(view, l));
  return c * c * c;
}
// One light on it. `light`: what comes there if nothing is between, `open`: how much of it comes, `deep`: through how many metres of it,
// `glows`: how much of what comes through it shows, `sun`: 1 for the sun, 0 for a lamp.
fn one_light(s: Surface, m: Into, view: vec3f, l: vec3f, light: vec3f, open: f32, deep: f32, glows: f32, wide: f32, relief: f32, sun: f32) -> vec3f {
  let raw = dot(s.normal, l);
  let flat_ = dot(m.even, l);
  let nl = saturate(mix(flat_, raw, relief));
  var f0 = mix(vec3f(0.04), s.albedo, s.metallic);
  let paint = s.albedo * (1.0 - s.metallic) / PI;
  switch m.kind {
    case SKIN: {
      f0 = vec3f(0.028);
      // red wanders furthest: pores stay in the blue and are gone in the red, and past the edge of the shade it glows
      // where the light stands high nothing is lost to that, or skin turns grey: only the edge of the shade gets more
      // from a hand's breadth away the shade is wide, and all of it would glow red: there the three go nearly together
      let near = m.along.x;
      let wander = mix(vec3f(0.18, 0.075, 0.04), vec3f(0.11, 0.070, 0.050), near);
      let turned = vec3f(mix(flat_, raw, 0.35), mix(flat_, raw, 0.75), raw);
      let soft = 0.5 * (turned + sqrt(turned * turned + 4.0 * wander * wander)) * saturate(1.0 + turned * 1.6);
      let shade = pow(vec3f(open), mix(vec3f(0.74, 0.94, 1.03), vec3f(0.84, 0.92, 0.98), near));
      let through = glows * exp(-deep / vec3f(0.0040, 0.0019, 0.0013)) * saturate(0.32 - flat_) * 0.26;
      let shine = mirrored(s.normal, view, l, s.roughness, f0, wide) * 0.72 + mirrored(s.normal, view, l, min(s.roughness * 1.7, 1.0), f0, wide) * 0.38;
      // what the skin mirrors doesn't go into it
      let kept = 1.0 - mirror_share(f0, s.roughness, saturate(dot(s.normal, view)));
      return (paint * kept * (soft * shade + through * vec3f(1.0, 0.55, 0.42)) + shine * open) * light;
    }
    case WAX: {
      let wrap = vec3f(0.55, 0.45, 0.32);
      let soft = saturate((vec3f(raw) + wrap) / ((1.0 + wrap) * (1.0 + wrap)));
      let through = glows * exp(-deep / vec3f(0.020, 0.0130, 0.0062)) * (0.55 - 0.35 * flat_);
      return (paint * 0.7 * (soft * open + through * vec3f(1.0, 0.78, 0.55)) + mirrored(s.normal, view, l, s.roughness, f0, wide) * open) * light;
    }
    case HAIR: {
      let h = normalize(view + l + vec3f(1e-6));
      let tl = dot(m.along, l);
      let th = dot(m.along, h);
      let lift = m.along + s.normal * 0.12;
      let th2 = dot(normalize(lift), h);
      let round = sqrt(max(1.0 - tl * tl, 0.0));
      // the rougher, the wider and the weaker: one so narrow that it takes a whole piece of a strand or none of it shows as dashes
      let narrow = clamp(1.0 / max(pow(s.roughness, 4.0), 0.001), 8.0, 120.0);
      let first = pow(sqrt(max(1.0 - th * th, 0.0)), narrow) * 0.018 * sqrt(narrow / 120.0);
      let second = pow(sqrt(max(1.0 - th2 * th2, 0.0)), 26.0) * 0.7;
      let side = saturate(flat_ * 0.8 + 0.2);
      let through = glows * exp(-deep / 0.012);
      // a light behind it: what goes through the outermost strands comes on nearly the same way, and draws a thin bright edge
      let edge = glows * (sqrt(s.albedo) + 0.015) * (round * behind_it(view, l) * exp(-deep / 0.014) * pow(1.0 - saturate(dot(s.normal, view)), 2.5) * 3.2);
      return (paint * round * 0.4 * side + (vec3f(first) + s.albedo * second / PI) * side) * light * mix(open, 1.0, through * 0.25) + edge * light;
    }
    case CLOTH, LEAVES: {
      let fuzz = pow(1.0 - saturate(dot(s.normal, view)), 3.0) * 0.55;
      let through = glows * exp(-deep / 0.0045) * saturate(-flat_ * 1.1 + 0.05) * 0.42;
      // the loose fibres at its rim catch a light that stands behind it
      let edge = glows * pow(1.0 - saturate(dot(s.normal, view)), 4.0) * behind_it(view, l) * exp(-deep / 0.006) * 1.6;
      return (paint * (nl * (1.0 + fuzz) * open + through + edge) + mirrored(s.normal, view, l, s.roughness, f0, wide) * open * 0.6) * light;
    }
    case EYE: {
      // the white is no paint: light goes in at one place and comes out all around, so its shade is soft and never black. The
      // film of tears mirrors the flame like glass; its small bright spot is what makes an eye look back
      let turned = 0.5 * (flat_ + sqrt(flat_ * flat_ + 0.09));
      let soft = turned * saturate(1.0 + flat_ * 1.6) * mix(0.35, 1.0, m.lids);
      // from very near the edge of a lid's shade is no line either: the light seeps along under the white
      let near = m.along.x;
      let seeps = mix(open, 1.0, 0.30 * near);
      let shade = mix(vec3f(seeps), pow(vec3f(seeps), mix(vec3f(0.6, 0.72, 0.8), vec3f(0.70, 0.74, 0.78), near)), 0.8);
      // all of the flame's light comes back, however wide the spot: `wide` would take some off
      let film = mirrored(s.normal, view, l, sqrt(min(s.roughness * s.roughness + wide * 0.5, 1.0)), vec3f(0.025), 0.0) * 1.8
        // and a candle across the room would stand in the pupil as a speck, where one looks for something else. The sun is as small,
        // but without its spot an eye looks dead
        * mix(1.0, max(sun, smoothstep(0.010, 0.030, wide)), near);
      return (paint * soft * shade + film * open * smoothstep(0.0, 0.4, m.lids)) * light;
    }
    default: {
      // in snow and the like light wanders a few centimetres and comes out blue past the edge of the shade
      let wrap = vec3f(0.10, 0.16, 0.24) * s.soft;
      // only the edge gets more: where it faces the light it would lose blue by this, and open snow turn yellow
      let soft = mix(vec3f(nl), max(vec3f(nl), saturate((vec3f(raw) + wrap) / ((1.0 + wrap) * (1.0 + wrap)))), s.soft);
      return (paint * soft + mirrored(s.normal, view, l, s.roughness, f0, wide) * m.whole) * open * light;
    }
  }
}
// How much a mirror of this roughness gives back of what is all around (Karis).
fn mirror_share(f0: vec3f, rough: f32, nv: f32) -> vec3f {
  let r = rough * vec4f(-1.0, -0.0275, -0.572, 0.022) + vec4f(1.0, 0.0425, 1.04, -0.04);
  let a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  return f0 * (a * -1.04 + r.z) + vec3f(a * 1.04 + r.w);
}
// How much of the sky this dot sees, or how much of it the thin ribbons cover. In a picture with marks it stands elsewhere (with_marks).
fn sky_at(at: vec2f, n: vec3f) -> f32 {
  if (THIN) { return textureSampleLevel(sky_seen, soft_, at * frame.size.zw, 0.0).r; }
  if (CLEAR || frame.room_mid.w > 0.5) { return 1.0; }
  return as_far(sky_seen, at * frame.size.zw, n).r;
}
// The light that the room gives back: from the walls to paint, and what is mirrored, seen in the picture itself where it is there.
fn from_room(s: Surface, m: Into, view: vec3f, place: vec3f) -> vec3f {
  let own = frame.room_mid.w > 0.5;
  var given: vec3f;
  if (own || frame.work.y < 0.5) { given = room_shade(place, s.normal); } else {
    given = as_far(bounced, m.at * frame.size.zw, m.side).rgb;
    // the relief, and an edge that is drawn round, see a little more of one side than of the other
    let open_ = normalize(m.side + vec3f(0.0, 0.35, 0.0));
    given *= clamp(1.0 + 0.55 * (dot(s.normal, open_) - dot(m.side, open_)), 0.5, 1.4);
  }
  let ao = vec3f(s.occlusion);
  let many = max(ao, ((ao * (2.0404 * s.albedo - 0.3324) + (-4.7951 * s.albedo + 0.6417)) * ao + (2.7552 * s.albedo + 0.6903)) * ao);
  let f0 = select(mix(vec3f(0.04), s.albedo, s.metallic), vec3f(0.028), m.kind == SKIN || m.kind == EYE);
  let nv = saturate(dot(s.normal, view));
  let share = mirror_share(f0, s.roughness, nv) * select(1.0, 0.5, m.kind == HAIR || m.kind == CLOTH);
  var r = reflect(-view, s.normal);
  // never into the surface itself
  let under = dot(r, m.even);
  if (under < 0.02) { r = normalize(r + m.even * (0.02 - under)); }
  var there = room_light(place, r, s.roughness);
  let stands = from_floor(s, m, view, place);
  if (stands.a > 0.0) { there = mix(there, stands.rgb, stands.a); }
  else if (!own && frame.work.w > 0.5 && s.roughness < 0.62) {
    let a = grain_at(m.at + 17.0) * 6.2831853;
    let k = grain_at(m.at.yx + 41.0);
    let t = normalize(cross(r, select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(r.y) > 0.9)));
    let spread = s.roughness * s.roughness * sqrt(k / (1.02 - k)) * 0.6;
    let way = normalize(r + (t * cos(a) + cross(r, t) * sin(a)) * min(spread, 0.8));
    let hit = traced(place + m.even * 0.004, way, 4.0, i32(frame.work.w), grain_at(m.at + 5.0));
    there = mix(there, hit.rgb, hit.a * (1.0 - smoothstep(0.42, 0.62, s.roughness)));
  }
  let open = saturate(pow(nv + s.occlusion, exp2(-16.0 * s.roughness - 1.0)) - 1.0 + s.occlusion);
  return s.albedo * (1.0 - s.metallic) * given * many + there * share * m.whole * open;
}
// Light that meets rough metal goes to and fro in it before it leaves. One formula for the first time only loses all of that, and rough
// brass gets too dark. This gives it back, in the metal's own colour (Turquin, as Filament and Three.js do it).
fn made_whole(s: Surface, view: vec3f) -> vec3f {
  let once = mirror_share(vec3f(1.0), s.roughness, saturate(dot(s.normal, view))).x;
  // glass says by a metal below 0 how much it covers
  return 1.0 + mix(vec3f(0.04), s.albedo, max(s.metallic, 0.0)) * (1.0 / max(once, 0.3) - 1.0);
}
// Where things touch: a few steps from the place towards the light through the depth of the picture. 1 nothing stands there.
// A flame's shadow picture has some millimetres to a dot and has to begin above the surface, so it misses just these.
fn touching(place: vec3f, n: vec3f, l: vec3f, far: f32, start: f32) -> f32 {
  let ahead = length(place - frame.eye.xyz);
  // how wide a dot of the depth is there
  let dot_ = ahead * 2.0 * length(frame.up.xyz) * frame.size.w;
  let reach = min(0.02 + ahead * 0.02, far * 0.5);
  // from afar all of it would lie within a dot or two
  let seen = 1.0 - smoothstep(0.12, 0.30, dot_ / reach);
  if (seen <= 0.0) { return 1.0; }
  let facing = max(dot(n, normalize(frame.eye.xyz - place)), 0.15);
  let slack = 0.0005 + dot_ * 0.7 * sqrt(max(1.0 - facing * facing, 0.0)) / facing;
  let from_ = place + n * (0.0006 + dot_ * 0.5);
  var hidden = 0.0;
  for (var i = 0; i < 8; i++) {
    let k = (f32(i) + start) / 8.0;
    let c = frame.matrix * vec4f(from_ + l * reach * k * k, 1.0);
    let uv = c.xy / c.w * vec2f(0.5, -0.5) + 0.5;
    if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { break; }
    let stands = c.w - far_at(uv);
    // what lies far in front of the ray has room behind it for the light
    hidden = max(hidden, smoothstep(slack, slack * 1.5 + 0.0008, stands) * (1.0 - smoothstep(0.5, 1.0, stands / (0.02 + reach * 0.5))) * (1.0 - smoothstep(0.6, 1.0, k)));
  }
  return 1.0 - hidden * seen;
}
// How much of the sun a place sees that the game wants to see closely (kit.Picture.sun_closeup): a finer picture from the sun of that one place, sharp where a
// thing stands on another and softer the farther away it is, as the sun's disc makes it. Around it the sun's own maps go on.
fn sun_seen(place: vec3f, n: vec3f, at: vec2f) -> f32 {
  let eye = frame.sun_close[0];
  if (eye.w <= 0.0) { return sun_shadow(place, n, at); }
  let ahead = frame.sun_close[1];
  let right = frame.sun_close[2].xyz;
  let from_ = place - eye.xyz;
  let z = dot(from_, ahead.xyz);
  let edge = max(abs(dot(from_, right)), abs(dot(from_, cross(right, ahead.xyz)))) / (z * ahead.w);
  if (z < 0.03 || edge > 0.93) { return sun_shadow(place, n, at); }
  let looks = select(i32(frame.work.x), 5, frame.room_mid.w > 0.5);
  let fine = seen_closely(from_, z, ahead.xyz, right, ahead.w, u32(eye.w) - 1u, n, frame.sun_close[2].w, 0.06, grain_at(at) * 6.2831853, looks);
  let out_ = smoothstep(0.80, 0.93, edge);
  if (out_ <= 0.0) { return fine; }
  return mix(fine, sun_shadow(place, n, at), out_);
}
// How much of `touching` counts. Light that only grazes skin or wax comes out of what lies round it as well (one_light), and no small thing
// before it takes that away: cut out there, the glow would have holes with hard edges.
fn touches(kind: u32, along: f32) -> f32 { return select(1.0, smoothstep(0.10, 0.50, along), kind == SKIN || kind == WAX); }
// Everything that throws light on it: the sun, the sky and what is in it, the lamps. `even`: its normal without the relief,
// and how steep a lamp has to stand for all of the relief to show.
// With a film (up.w) a light is as strong as it is, for the film's curve takes what is bright. Without one, paint and what
// it mirrors are kept apart and softened near a lamp. Skin, wax, hair and eyes are always worked out by themselves.
fn lit(s: Surface, m: Into, even: vec4f, view: vec3f, place: vec3f, shaded: f32) -> vec3f {
  var shade = shaded;
  var sum = vec3f(0.0);
  let film = frame.up.w > 0.5;
  let by_itself = film || m.kind == SKIN || m.kind == WAX || m.kind == HAIR || m.kind == EYE;
  var given = vec3f(0.0);
  var glint = vec3f(0.0);
  var bare = s;
  bare.albedo = s.albedo * s.metallic;
  let turn = grain_at(m.at) * 6.2831853;
  let looks = select(i32(frame.work.x), 5, frame.room_mid.w > 0.5);
  // the clear layer: what it mirrors of each light and of the room, and what it keeps from what lies below
  var clear = vec3f(0.0);
  let coat_f = m.coat.x * (0.04 + 0.96 * pow(1.0 - saturate(dot(m.even, view)), 5.0));
  let touch = select(frame.finer.x, 0.0, !FINER || m.unshaded || m.kind == HAIR || THIN);
  let goes_in = m.kind == SKIN || m.kind == WAX || m.kind == HAIR || m.kind == CLOTH || m.kind == LEAVES;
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
    let beam = in_cone(i, -to_lamp);
    if (beam <= 0.0) { continue; }
    let along = dot(even.xyz, to_lamp);
    if (film && along < -0.35 && !goes_in) { continue; }
    let near = select(0.15, more.y * more.y + select(0.0004, 0.028, more.y > 0.0), film);
    let come = light.rgb * beam * left * left / (far * far + light.w * light.w + near);
    var open = 1.0;
    var deep = 1.0;
    if (more.x >= 0.0 && !m.unshaded) {
      let cube = u32(more.x);
      // what light goes into starts its shade a little above itself, or its own edge would cut the glow off
      let off = select(0.0, 0.0035, m.kind == SKIN || m.kind == WAX || m.kind == HAIR || m.kind == EYE);
      if (cube >= SMALL) {
        open = small_shadow(cube, place, even.xyz, off, turn + f32(i), clamp(looks / 2, 4, 8));
        // how much it has gone through is not looked up: in shade nothing glows
        deep = 1.0 - open;
      } else {
        open = lamp_shadow(cube, place, even.xyz, off, more.y, turn + f32(i), looks);
        if (goes_in) { deep = lamp_deep(cube, place, even.xyz, turn + f32(i)); }
      }
      // shadows that come or go. `deep` stays as it is: a little more of it already takes all of the glow
      open = mix(1.0, open, more.z);
    }
    if (FINER && touch > 0.0 && more.x >= 0.0 && open > 0.0 && along > 0.0) {
      open = min(open, mix(1.0, touching(place, even.xyz, to_lamp, far, fract(turn * 0.15915494 + f32(i) * 0.618034)), touch * more.z * touches(m.kind, along)));
    }
    if (COATED && m.coat.x > 0.0) { clear += mirrored(m.even, view, to_lamp, m.coat.y, vec3f(0.04), (light.w + more.y) / max(far, 0.02)) * come * open; }
    // no light left. Wax lets it so far in that a nearer limit would cut its glow off with a hard edge
    if (open <= 0.0 && deep > select(0.06, 0.16, m.kind == WAX)) { continue; }
    if (by_itself) {
      sum += one_light(s, m, view, to_lamp, come, open, deep, more.z, (light.w + more.y) / max(far, 0.02), smoothstep(0.0, even.w, along), 0.0);
    } else {
      // near a lamp a face is fully lit at the least tilt. Where the light only grazes it the relief would be nothing but
      // bright and black blotches, so there the even face decides
      given += come * open * max(mix(along, dot(s.normal, to_lamp), smoothstep(0.0, even.w, along)), 0.0) / PI;
      glint += direct_light(bare, view, to_lamp, come * open) * m.whole;
    }
  }
  // close to a lamp an eye gets used to it: paint keeps its colour and never gets brighter than a third of sunlight, and only
  // what is mirrored may shine. A coloured lamp is a little white too, or red paint would be black beside it
  given = mix(given, vec3f(dot(given, vec3f(0.33))), 0.42);
  given /= 1.0 + max(given.r, max(given.g, given.b)) / 0.34;
  glint /= 1.0 + max(glint.r, max(glint.g, glint.b)) / 2.5;
  sum += s.albedo * (1.0 - s.metallic) * given * mix(1.0, s.occlusion, 0.7) + glint;
  let sun_there = dot(sun.sun_light.rgb, vec3f(1.0)) > 0.0;
  if (FINER && touch > 0.0 && sun_there && shade > 0.0 && dot(even.xyz, sun.to_sun.xyz) > 0.0) {
    shade = min(shade, mix(1.0, touching(place, even.xyz, sun.to_sun.xyz, 1000.0, turn * 0.15915494), touch * touches(m.kind, dot(even.xyz, sun.to_sun.xyz))));
  }
  if (COATED && m.coat.x > 0.0 && sun_there) { clear += mirrored(m.even, view, sun.to_sun.xyz, m.coat.y, vec3f(0.04), 0.009) * sun.sun_light.rgb * shade; }
  if (!by_itself && s.soft == 0.0) {
    sum += direct_light(s, view, sun.to_sun.xyz, sun.sun_light.rgb * shade);
    if (m.whole.x == 0.0 || (FINER && frame.finer.y > 0.5)) { sum += direct_light(bare, view, sun.to_sun.xyz, sun.sun_light.rgb * shade) * (m.whole - 1.0); }
  } else if (sun_there) {
    // the glow goes with the shade itself: switched on and off at half of it, the edge of the shade would be all grains
    sum += one_light(s, m, view, sun.to_sun.xyz, sun.sun_light.rgb, shade, 0.004, shade, 0.009, 1.0, 1.0);
  }
  var stays = 1.0;
  if (!m.unshaded) { stays = unseen_shadow(place, even.xyz, turn, looks); }
  let indoors = frame.room_low.w > 0.5;
  if (indoors) { sum += from_room(s, m, view, place); } else { sum += from_everywhere(s, m, view, place); }
  if (COATED && m.coat.x > 0.0) {
    // the layer is a surface of its own without paint, as even as the thing is without its relief
    var layer = s;
    layer.albedo = vec3f(0.0);
    layer.metallic = 0.0;
    layer.roughness = m.coat.y;
    layer.normal = m.even;
    var top = m;
    top.kind = 0u;
    top.whole = vec3f(1.0);
    if (indoors) { clear += from_room(layer, top, view, place); } else { clear += from_everywhere(layer, top, view, place); }
    sum = sum * (1.0 - coat_f) + clear * m.coat.x;
  }
  return sum * stays;
}

@fragment fn fs(p: Point) -> @location(0) vec4f {
  let across = dpdx(p.place); let down = dpdy(p.place);
  // what is finer than a pixel would only flicker
  let within_right = dpdx(p.within); let within_down = dpdy(p.within);
  let size_of_pixel = abs(within_right) + abs(within_down);
  let uv_across = dpdx(p.uv); let uv_down = dpdy(p.uv);
  // many shifted pictures become one, so each may look at finer paint than its own dots: small marks stay drawn from afar, all the
  // more where the light is worked out smaller than the screen
  let finer = select(clamp(log2(frame.size.x * frame.screen.z) - 0.5, -1.5, 0.0), 0.0, frame.room_mid.w > 0.5 || frame.room_low.w < 0.5);
  var paint = textureSampleBias(color_picture, pictures, p.uv, finer);
  let bump = textureSampleBias(normal_picture, pictures, p.uv, finer).xyz * 2.0 - 1.0;
  var more = textureSampleBias(surface_picture, pictures, p.uv, finer);
  let shine = textureSample(glow_picture, pictures, p.uv);

  let covering = select(0u, p.kind.w >> 22u, COVERED && p.surface.y >= 0.0);
  var n = normalize(p.normal);
  // where the picture's right and its top point to, in the world
  let area = uv_across.x * uv_down.y - uv_down.x * uv_across.y;
  let right = (across * uv_down.y - down * uv_across.y) * sign(area);
  let flat_right = right - n * dot(n, right);
  // measured against how far a pixel reaches here: a fixed limit would take the relief away from whatever is seen from very near
  let reach = dot(uv_across, uv_across) + dot(uv_down, uv_down);
  if (dot(flat_right, flat_right) > 1e-8 * (dot(across, across) + dot(down, down)) * reach && abs(area) > 1e-5 * reach && covering == 0u) {
    let t = normalize(flat_right);
    let top = -(down * uv_across.x - across * uv_down.x) * sign(area);
    let b = cross(n, t);
    n = normalize(t * bump.x + b * select(-1.0, 1.0, dot(b, top) > 0.0) * bump.y + n * max(bump.z, 0.05));
  }
  if (p.kind.x != 0u) { n = worn(p, n); }
  var without_relief = n;
  let h = p.half_size;
  // wood grows along the longest side
  let long = select(select(vec3f(0.0, 0.0, 1.0), vec3f(1.0, 0.0, 0.0), h.x > h.z), vec3f(0.0, 1.0, 0.0), h.y >= max(h.x, h.z));
  // what a picture brings itself doesn't wait for the thing's own number of metal
  var metal = p.surface.y;
  var rough = p.surface.x;
  // COVER
  // an eye: the clear cornea stands out over the iris, which lies deep behind it and hollow like a bowl
  var behind = n;
  var lids = 1.0;
  if (p.kind.y == EYE) {
    let ball = normalize(p.normal);
    let t = normalize(right - ball * dot(ball, right) + vec3f(1e-9));
    let b = cross(ball, t) * select(-1.0, 1.0, dot(cross(ball, t), -(down * uv_across.x - across * uv_down.x) * sign(area)) > 0.0);
    let off = p.uv - 0.5;
    let q = length(off) / CORNEA;
    let within = 1.0 - smoothstep(0.80, 1.05, q);
    // away from the pupil along the ball
    let out = (t * off.x - b * off.y) / CORNEA;
    let to_eye = normalize(frame.eye.xyz - p.place);
    let slant = to_eye - ball * dot(to_eye, ball);
    // bent by the cornea a look goes in steeper; the bowl is deepest in the middle
    let deep = 0.055 * saturate(1.0 - q * q) / max(sqrt(1.0 - dot(slant, slant) * 0.53), 0.5) * 0.73;
    let there = p.uv - vec2f(dot(slant, t), -dot(slant, b)) * deep;
    let says = pupil(p.half_size.x);
    paint = mix(paint, textureSampleGrad(color_picture, pictures, through_iris(there, says.x), uv_across * exp2(finer), uv_down * exp2(finer)), within);
    if (says.y > 0.0) {
      // light comes back out of the depth, gold in the middle and green at its edge
      let deep_in = length(there - 0.5) / CORNEA / says.x;
      paint = vec4f(mix(paint.rgb, mix(vec3f(0.80, 0.40, 0.07), vec3f(0.12, 0.26, 0.10), smoothstep(0.15, 0.85, deep_in)), says.y * (1.0 - smoothstep(0.72, 1.0, deep_in)) * within), paint.a);
    }
    if (says.z >= 0.0) {
      // a pale thread under the wet film. It bends as it goes
      let w = off / CORNEA;
      let head = mix(-1.5, 2.6, says.z);
      let mid = -0.16 + 0.17 * sin(w.x * 4.6 - says.z * 19.0) + 0.05 * sin(w.x * 11.0 + says.z * 31.0);
      let along = head - w.x;
      let thick = 0.055 * smoothstep(0.0, 0.25, along) * (1.0 - smoothstep(0.75, 1.15, along));
      let d = abs(w.y - mid) / max(thick, 1e-4);
      paint = vec4f(mix(paint.rgb, vec3f(0.80, 0.70, 0.55) * (0.30 + 0.70 * saturate(1.0 - d * d)), step(1e-3, thick) * (1.0 - smoothstep(0.75, 1.1, d)) * (1.0 - smoothstep(1.15, 1.45, length(w)))), paint.a);
    }
    behind = normalize(mix(n, normalize(ball - out * 0.75), within));
    // the wet film lies smooth over the fine veins
    n = normalize(mix(n, ball, 0.7) + out * 0.42 * within);
    if (frame.room_mid.w < 0.5) { lids = under_lids(p.place, ball, t, b, p.at.xy); }
  }
  // what it is made of. Whatever brings normals of its own has said that already
  let painted_on = covering > 0u || textureDimensions(normal_picture).x > 1u;
  // places in a picture may be below 0 too, and then they say nothing about what it is made of
  // (skin that doesn't glow has the picture of its creases there, and stays skin)
  let creases = p.kind.y == SKIN && dot(p.glow, vec3f(1.0)) == 0.0;
  let kind = select(p.kind.y, 0u, max(max(textureDimensions(color_picture).x, textureDimensions(surface_picture).x), select(textureDimensions(glow_picture).x, 1u, creases)) > 1u);
  let side = vec3f(dot(n, p.side_x), dot(n, p.side_y), dot(n, p.side_z));
  let pixel = length(size_of_pixel);
  let near = 1.0 - clamp(pixel * 40.0, 0.0, 1.0);
  let fine = 1.0 - clamp(pixel * 90.0, 0.0, 1.0);
  var made = Made(vec3f(1.0), vec4f(0.0), 0.0, 1.0, 0.0, 1.0);
  // a picture of its stuff, if there is one, or else a pattern
  let picture_of = frame.laid[min(kind, 15u)];
  let is_laid = !painted_on && picture_of.x > 0.0;
  var lean = vec3f(0.0);
  if (is_laid) {
    let here = p.within + select(vec3f(0.0), three(vec3i(i32(p.kind.z), 11, 5)) * 8.0, p.kind.z > 0u);
    let on = laid_on(i32(picture_of.x) - 1, picture_of.y, here, within_right, within_down, side, frame.right.w > 0.0);
    // large soft spots, so that one doesn't see the picture come again
    made.tint = on.tint * picture_of.z * (0.86 + 0.28 * cloudy(here * 0.6 + 19.0));
    made.open = on.open;
    // the game's own roughness still counts: 0.6, what a thing has if nobody says anything, is the picture as it was made.
    // Pits, and the dark between leaves, don't shine
    made.rough = on.rough - 0.6 + 0.4 * (1.0 - on.open);
    made.metal = select(1.0, on.metal, kind == METAL || kind == RUST);
    lean = on.lean;
  } else if (!painted_on && !(kind == 0u && (p.kind.w & 512u) != 0u)) { made = made_of(kind, p.within, side, long, select(1.0, h.y - p.within.y, p.kind.x != 0u), near, fine, frame.right.w > 0.0); }
  // a step from one pixel to the next can't be steeper than this, or edges of things would sparkle
  let most = pixel * 0.7;
  // smooth paint and glass have no grain to see
  let much = select(1.0, smoothstep(0.1, 0.5, rough * more.g), kind == 0u);
  let by_x = clamp(dpdx(made.high), -most, most) * much;
  let by_y = clamp(dpdy(made.high), -most, most) * much;
  // every blade of grass would throw its own dark edge in the low light of a lantern
  let even = vec4f(select(n, select(normalize(p.normal), without_relief, covering > 0u), painted_on), select(0.3, 1.4, kind == GRASS));
  if (is_laid) { n = normalize(n + p.side_x * lean.x + p.side_y * lean.y + p.side_z * lean.z); }
  else if (!painted_on && frame.right.w > 0.0) { n = bumped(n, across, down, by_x, by_y); }

  // how much the normal turns from one pixel to the next
  let n_across = dpdx(n); let n_down = dpdy(n);
  var uneven = dot(n_across, n_across) + dot(n_down, n_down);

  var s: Surface;
  s.albedo = p.color * paint.rgb;
  s.roughness = clamp(rough * more.g, 0.045, 1.0);
  s.metallic = metal * more.b;
  s.normal = n;
  // only snow lets light wander in it (one_light, and direct_light of package sun)
  s.soft = select(0.0, 1.0, kind == SNOW);
  let there = sky_at(p.at.xy, normalize(p.normal));
  let seen = select(there, 1.0, THIN || CLEAR || frame.room_mid.w > 0.5);
  // how much of the pixel is covered by what this lies in front of, itself included
  let cover = select(1.0, there, THIN);
  s.occlusion = more.r * seen;
  // nothing throws back more light than comes, however bright a spot of a surface's picture is
  let limit = select(1e9, max(0.92, max(s.albedo.r, max(s.albedo.g, s.albedo.b))), is_laid);
  s.albedo = min(mix(s.albedo * made.tint, made.over.rgb, made.over.a), vec3f(limit));
  s.roughness = clamp(s.roughness + made.rough * smoothstep(0.0, 0.3, s.roughness), 0.045, 1.0);
  s.metallic = select(s.metallic * made.metal, s.metallic, s.metallic < 0.0);
  s.occlusion *= made.open;
  // dirt gathers where little sky comes in
  if (kind == OLD_STONE) { s.albedo *= mix(vec3f(0.42, 0.37, 0.28), vec3f(1.0), smoothstep(0.30, 0.92, seen)); }
  // Water on a polished floor stands where it is lowest, in soft spots a few steps wide. Around them the stone is damp: darker, and smoother
  // than dry (after a wet floor by OrcDev). Only what belongs to the stone says where: with the picture's own dark corners it would walk along
  // with whoever walks there.
  var relief = 1.0;
  if (!THIN && frame.finer.z > 0.0 && p.surface.y >= 0.0 && abs(p.place.y - frame.horizon.w) < 0.02 && normalize(p.normal).y > 0.98) {
    let ground = (p.place + sun.eye.xyz) * vec3f(1.0, 0.0, 1.0);
    let deep = 0.62 * cloudy(ground * 0.8 + 31.0) + 0.38 * cloudy(ground * 2.3 + 7.0) + 0.30 * (1.0 - more.r * made.open);
    let water = smoothstep(1.0 - frame.finer.z, 1.12 - frame.finer.z, deep);
    let damp = saturate(frame.finer.z * 1.6 + 0.4 * water) * smoothstep(0.0, 0.05, frame.finer.z);
    s.albedo *= mix(1.0, 0.55, damp);
    s.roughness = mix(mix(s.roughness, min(s.roughness, 0.34), damp), 0.045, water);
    relief = 1.0 - water * 0.97;
    s.normal = normalize(mix(s.normal, vec3f(0.0, 1.0, 0.0), water * 0.97));
  }

  let view = normalize(frame.eye.xyz - p.place);
  // strands run along the picture's height
  var strand = -(down * uv_across.x - across * uv_down.x) * sign(area);
  strand = select(vec3f(0.0, 1.0, 0.0), normalize(strand), dot(strand, strand) > 1e-16);
  if (p.kind.y == EYE) {
    s.occlusion = min(s.occlusion, lids);
    // from afar the flame in it is far smaller than a dot: spread over the dot, or it would only sparkle
    s.roughness = min(sqrt(0.006 + 45.0 * length(p.place - frame.eye.xyz) * 2.0 * length(frame.up.xyz) * frame.size.w), 1.0);
  }
  let coat = vec2f(f32((p.kind.w >> 1u) & 15u) / 15.0, max(f32((p.kind.w >> 5u) & 15u) / 15.0, 0.05));
  // the way out of the triangle itself, or the bent edges would shade themselves
  let shade = max(sun_seen(p.place, normalize(p.normal), p.at.xy), f32(p.kind.w & 1u));
  var shine_of_its_own = p.glow * shine.rgb;
  // how much ice covers it here
  var ice = 0.0;
  // FROST
  // OWN
  // MARKS
  var whole = vec3f(1.0);
  if (FINER && frame.finer.y > 0.5 && p.kind.y != EYE) {
    // relief finer than a pixel is roughness and no sparkle (Tokuyoshi and Kaplanyan)
    let r2 = s.roughness * s.roughness;
    s.roughness = sqrt(sqrt(saturate(r2 * r2 + min(0.5 * uneven * relief * relief, 0.18))));
    whole = made_whole(s, view);
  }
  if (p.kind.y == EYE || p.kind.y == SKIN) {
    strand = vec3f(1.0 - smoothstep(0.38, 0.52, length(p.place - frame.eye.xyz)));
    // a room's bright walls would lie over the whole iris; under the sky the eye keeps what it mirrors
    if (p.kind.y == EYE && frame.room_low.w > 0.5) { whole = vec3f(1.0 - 0.8 * strand.x); }
  }
  var into = Into(p.kind.y, select(even.xyz, behind, p.kind.y == EYE), strand, p.at.xy, (p.kind.w & 1u) != 0u, lids, coat, whole, normalize(p.normal));
  // Glass is lit twice, as paint and as a mirror alone, all else once. `lit` stands in one place only, in a loop: a card's compiler copies a function to
  // each place that calls it, and this one is most of the shader. Three places took it twice as long.
  let pane = p.surface.y < 0.0;
  // A pane as rough as can be is no glass but ink, frost or shadow in the air: it mirrors nothing, however near the lamp. So it is lit once, without what
  // it would mirror, and not at all where its picture is empty.
  // Skin, cloth and the like mirror in ways of their own that `whole` doesn't take away: they stay lit twice.
  let plain_ = p.kind.y != SKIN && p.kind.y != WAX && p.kind.y != HAIR && p.kind.y != EYE && p.kind.y != CLOTH && p.kind.y != LEAVES;
  let ink = pane && plain_ && rough * more.g >= 0.98;
  if (pane) {
    s.metallic = 0.0;
    s.occlusion = 1.0;
    if (ink) {
      // far less than a step of a picture's 255, or its soft rim would end in a line. What glows shows even there
      if (max(-p.surface.y * paint.a, ice) < 0.0005 && dot(shine_of_its_own, vec3f(1.0)) <= 0.0) { return vec4f(0.0); }
      into.whole = vec3f(0.0);
    }
  }
  // in a narrow corner a little of the sun is lost too, finer than a shadow map can tell
  let sunny = select(shade * mix(1.0, s.occlusion, 0.35), shade, pane);
  var c = vec3f(0.0);
  var mirror = vec3f(0.0);
  var painted_so = s;
  // How often is said by the way out at its end. As a number of turns that hangs on `ink` it took a compiler nearly twice as long to make the whole shader.
  for (var i = 0; i < 2; i++) {
    let got = lit(painted_so, into, even, view, p.place, sunny);
    if (i == 0) { c = got; } else { mirror = got; }
    if (!pane || ink) { break; }
    painted_so.albedo = vec3f(0.0);
  }
  if (pane) {
    // the tint darkens what is behind it more than it shines itself, or the pane would look like milk
    // glass: its colour covers a part of what is behind it, and what it mirrors lies on top, most at a flat angle
    let tint = max(clamp(-p.surface.y * paint.a, 0.0, 1.0), ice * 0.94);
    let glassy = 1.0 - smoothstep(0.90, 0.98, rough * more.g);
    let bare = mirror * glassy;
    let flat_on = (0.04 + 0.96 * pow(1.0 - saturate(dot(s.normal, view)), 5.0)) * glassy;
    let cover = max(tint + (1.0 - tint) * flat_on, 1e-4);
    return vec4f(min(in_haze((mix(bare, max(c - mirror * (1.0 - glassy), vec3f(0.0)), mix(0.35, 1.0, ice)) * tint + bare * (1.0 - tint)) / cover + shine_of_its_own, p.place), vec3f(20000.0)), cover);
  }
  if (kind == LEAF) {
    // the sun shines through a leaf, warm and yellow green, most where one looks towards it
    let through = 0.55 * saturate(-dot(n, sun.to_sun.xyz)) + 0.75 * pow(saturate(-dot(view, sun.to_sun.xyz)), 5.0);
    c += s.albedo * vec3f(1.5, 1.25, 0.35) * sun.sun_light.rgb * (shade * s.occlusion * through / PI);
  }
  // brighter than this the card has no number for
  // what a polished floor mirrors also says how much of the way to it lies above the floor: so much it is blurred
  let up = p.place.y - frame.horizon.w;
  let above = select(cover, saturate(up / max(up - frame.horizon.w, 0.001)), frame.room_high.w == 1.0);
  return vec4f(min(in_haze(c + shine_of_its_own, p.place), vec3f(20000.0)), above);
}
