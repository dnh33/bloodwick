// Looking into the six sides around a point, and what a lamp's flame throws of shadow. Whoever takes this in has `lamp_depths`
// and `small_depths` (texture_depth_2d_array) and `lamp_sampler` (sampler_comparison). Behind frame.wgsl. After a change: node kit/plain/make-shader.mjs

// Where a way meets the cube: its place on the side, which side, and how far it goes along the side's middle.
fn cube_side(v: vec3f) -> vec4f {
  let a = abs(v);
  if (a.x >= a.y && a.x >= a.z) { return vec4f(v.z * sign(v.x) / a.x, v.y / a.x, select(1.0, 0.0, v.x > 0.0), a.x); }
  if (a.y >= a.z) { return vec4f(v.x * sign(v.y) / a.y, v.z / a.y, select(3.0, 2.0, v.y > 0.0), a.y); }
  return vec4f(-v.x * sign(v.z) / a.z, v.y / a.z, select(5.0, 4.0, v.z > 0.0), a.z);
}
// Metres to the first thing that way, along the middle of its side.
fn first_in(cube: u32, v: vec3f) -> vec2f {
  let c = cube_side(v);
  let size = frame.shake.z;
  let at = vec2i(clamp((c.xy * vec2f(0.5, -0.5) + 0.5) * size, vec2f(0.0), vec2f(size - 1.0)));
  let d = textureLoad(lamp_depths, at, cube * 6u + u32(c.z), 0);
  return vec2f(select(1e6, frame.cubes[cube].w / d, d > 0.0), c.w);
}
fn passes(cube: u32, v: vec3f, slack: f32) -> f32 {
  let c = cube_side(v);
  return textureSampleCompareLevel(lamp_depths, lamp_sampler, c.xy * vec2f(0.5, -0.5) + 0.5, cube * 6u + u32(c.z), frame.cubes[cube].w / (c.w * (1.0 - slack)));
}
// One look, for the air.
fn lamp_open(cube: u32, place: vec3f) -> f32 {
  let v = place - frame.cubes[cube].xyz;
  if (cube >= SMALL) { return small_passes(cube, v, 0.012); }
  return passes(cube, v, 0.004);
}

// The cubes from this one on are those of lamps with `casts`, in a texture of their own.
const SMALL = 4u;
fn small_passes(cube: u32, v: vec3f, slack: f32) -> f32 {
  let c = cube_side(v);
  return textureSampleCompareLevel(small_depths, lamp_sampler, c.xy * vec2f(0.5, -0.5) + 0.5, (cube - SMALL) * 6u + u32(c.z), frame.cubes[cube].w / (c.w * (1.0 - slack)));
}
// A look beside the middle one goes on along the surface, or a slope would lie in its own shadow: how far, for one that looks `there` where the
// middle one looks `facing`. Never further than the point itself: in a corner that look would end behind the next wall, and a strip beside
// it lie in a shadow that nothing throws.
// Nor much nearer where the surface turns away from the light: through wax it is asked there, too, and would look past all of the candle.
fn on_along(facing: f32, there: f32) -> f32 { return clamp(facing / min(there, -0.02), mix(0.75, 0.25, smoothstep(0.0, 0.2, -facing)), 1.0); }
// How much of a lamp with `casts` a point sees: an edge a few dots of the picture wide, whatever stands in between. That is what makes
// many of them cheap; how soft a flame's shadow is has to be found out first (lamp_shadow).
fn small_shadow(cube: u32, place: vec3f, n: vec3f, lift: f32, turn: f32, looks: i32) -> f32 {
  let out_ = place + n * lift - frame.cubes[cube].xyz;
  let far = max(length(out_), 0.0001);
  let texel = 2.0 / f32(textureDimensions(small_depths).x);
  let tilt = saturate(dot(n, -out_ / far));
  let v = out_ + n * far * texel * (0.8 + 1.4 * (1.0 - tilt));
  let mid = v / far;
  let t = normalize(cross(mid, select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(mid.y) > 0.9)));
  let b = cross(mid, t);
  let facing = dot(mid, n);
  var way = vec2f(cos(turn), sin(turn));
  var open = 0.0;
  // from the outermost look inwards. If the first three agree there is no edge of a shadow here, and that is most of a picture
  for (var k = looks - 1; k >= 0; k--) {
    let d = mid + (t * way.x + b * way.y) * (sqrt((f32(k) + 0.5) / f32(looks)) * 1.6 * texel);
    open += small_passes(cube, d * far * on_along(facing, dot(d, n)), texel * 0.5 + 0.001);
    if (k == looks - 3 && (open <= 0.0 || open >= 3.0)) { return open / 3.0; }
    way = vec2f(way.x * -0.73736888 - way.y * 0.67549030, way.x * 0.67549030 + way.y * -0.73736888);
  }
  return open / f32(looks);
}

// The same for what a lamp looks at closely: a picture of its own of a head or a hand, so fine that a nose, a lid and a strand of hair
// throw their shadow on what lies a few millimetres behind them. Below 0: it doesn't see this place.
fn close_shadow(k: u32, place: vec3f, n: vec3f, size: f32, turn: f32, looks: i32) -> f32 {
  let ahead = frame.closes[k * 2u].xyz;
  let right = frame.closes[k * 2u + 1u];
  let from_ = place - frame.cubes[u32(frame.closes[k * 2u].w)].xyz;
  let z = dot(from_, ahead);
  return seen_closely(from_, z, ahead, right.xyz, right.w, 24u + k, n, size, clamp(size * (z / 0.10 - 1.0), 0.0, right.w * z * 0.5), turn, looks);
}
// `from_`: from the light to the place, `z` of it ahead; `reach`: metres around it in which something can still stand before a part of the light.
fn seen_closely(from_: vec3f, z: f32, ahead: vec3f, right: vec3f, wide_: f32, layer: u32, n: vec3f, size: f32, reach: f32, turn: f32, looks: i32) -> f32 {
  let up = cross(right, ahead);
  let dots = frame.shake.z;
  if (z < 0.03) { return -1.0; }
  let at = vec2f(dot(from_, right), dot(from_, up)) / (z * wide_);
  if (max(abs(at.x), abs(at.y)) > 0.94) { return -1.0; }
  let texel = 2.0 * z * wide_ / dots;
  let mid = normalize(from_);
  let slope = min(dot(mid, n), -0.12);
  let v = from_ + n * (0.0003 + texel * (0.7 + 1.3 * saturate(1.0 + slope)));
  var way = vec2f(cos(turn), sin(turn));
  var sum = 0.0;
  var many = 0.0;
  let first = max(looks * 2 / 3, 5);
  for (var i = 0; i < first; i++) {
    let x = f32(i) / f32(first);
    let r = max(x * x * x * reach, texel * 0.7);
    let d = close_at(v, right * way.x + up * way.y, r, n, slope, ahead, right, up, wide_);
    let there = frame.cubes[0].w / max(textureLoad(lamp_depths, vec2i(clamp(d.xy, vec2f(0.0), vec2f(0.9999)) * dots), layer, 0), 1e-9);
    if (there < d.z - texel * 1.5 - 0.0005) { sum += there; many += 1.0; }
    way = vec2f(way.x * -0.73736888 - way.y * 0.67549030, way.x * 0.67549030 + way.y * -0.73736888);
  }
  if (many < 0.5) { return 1.0; }
  let stands = max(sum / many, 0.01);
  let soft = clamp(size * (z - stands) / stands, texel * 1.5, wide_ * z * 0.4);
  var lit = 0.0;
  for (var i = 0; i < looks; i++) {
    let d = close_at(v, right * way.x + up * way.y, sqrt((f32(i) + 0.5) / f32(looks)) * soft, n, slope, ahead, right, up, wide_);
    lit += textureSampleCompareLevel(lamp_depths, lamp_sampler, d.xy, layer, frame.cubes[0].w / (d.z - texel - 0.0003 - soft * 0.05));
    way = vec2f(way.x * -0.73736888 - way.y * 0.67549030, way.x * 0.67549030 + way.y * -0.73736888);
  }
  return lit / f32(looks);
}
// A place `r` metres beside `v`, on along the surface: where it is in the lamp's picture, and how far ahead of it.
fn close_at(v: vec3f, side: vec3f, r: f32, n: vec3f, slope: f32, ahead: vec3f, right: vec3f, up: vec3f, wide: f32) -> vec3f {
  let p = v + side * r;
  let z = dot(p, ahead);
  return vec3f(vec2f(dot(p, right), -dot(p, up)) / (z * wide) * 0.5 + 0.5, z + clamp(-dot(side, n) / slope, -2.0, 2.0) * r);
}

// How much of the flame a point sees. The flame has a size: what stands near a wall has a sharp shadow there, and what stands near
// the flame a wide soft one.
// `lift`: how far above what light goes into its shade begins.
fn lamp_shadow(cube: u32, place: vec3f, n: vec3f, lift: f32, size: f32, turn: f32, looks: i32) -> f32 {
  for (var k = 0u; k < 2u; k++) {
    if (frame.closes[k * 2u].w == f32(cube)) {
      let close = close_shadow(k, place, n, size, turn, looks);
      if (close >= 0.0) { return close; }
    }
  }
  let out_ = place + n * lift - frame.cubes[cube].xyz;
  let far = max(length(out_), 0.0001);
  let texel = 2.0 * far / frame.shake.z;
  let tilt = saturate(dot(n, -out_ / far));
  let v = out_ + n * texel * (0.9 + 2.2 * (1.0 - tilt));
  let mid = v / far;
  let t = normalize(cross(mid, select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(mid.y) > 0.9)));
  let b = cross(mid, t);
  let facing = dot(mid, n);
  var way = vec2f(cos(turn), sin(turn));
  // first: how far away is what stands between?
  let wide = clamp(size * (1.0 / 0.10 - 1.0 / far), 0.0, 0.16);
  var sum = 0.0;
  var many = 0.0;
  let first = max(looks * 2 / 3, 4);
  for (var i = 0; i < first; i++) {
    // close to the middle most of all: a thin thing near the wall is hit only there, and what is missed there shows as dots
    let x = f32(i) / f32(first);
    let r = max(x * x * wide, 0.7 / frame.shake.z);
    let d = mid + (t * way.x + b * way.y) * r;
    let along = on_along(facing, dot(d, n));
    let there = first_in(cube, d * far * along);
    if (there.x < there.y * 0.992 - texel) { sum += there.x / there.y * far * along; many += 1.0; }
    way = vec2f(way.x * -0.73736888 - way.y * 0.67549030, way.x * 0.67549030 + way.y * -0.73736888);
  }
  if (many < 0.5) { return 1.0; }
  let stands = max(sum / many, 0.01);
  let soft = clamp(size * (far - stands) / (far * stands), 1.6 / frame.shake.z, 0.20);
  var lit = 0.0;
  for (var i = 0; i < looks; i++) {
    let r = sqrt((f32(i) + 0.5) / f32(looks)) * soft;
    let d = mid + (t * way.x + b * way.y) * r;
    let along = on_along(facing, dot(d, n));
    lit += passes(cube, d * far * along, 0.004 + soft * 0.03);
    way = vec2f(way.x * -0.73736888 - way.y * 0.67549030, way.x * 0.67549030 + way.y * -0.73736888);
  }
  return lit / f32(looks);
}
// The shadow of what nobody sees (kit.Shade): 1 none of it. Sharp where the body stands near the wall, soft far behind it.
fn unseen_shadow(place: vec3f, n: vec3f, turn: f32, looks: i32) -> f32 {
  var left = 1.0;
  for (var k = 0u; k < 2u; k++) {
    let from_ = frame.shades[k * 4u];
    if (from_.w <= 0.0) { break; }
    let ahead = frame.shades[k * 4u + 1u];
    let right = frame.shades[k * 4u + 2u];
    let more = frame.shades[k * 4u + 3u];
    let v = place - from_.xyz;
    let z = dot(v, ahead.xyz);
    if (z < more.x) { continue; }
    let up = cross(right.xyz, ahead.xyz);
    let span = z * right.w;
    let at = vec2f(dot(v, right.xyz), -dot(v, up)) / span;
    if (max(abs(at.x), abs(at.y)) > 0.995) { continue; }
    // what is turned away from the flame has no light of it to lose
    var much = from_.w * smoothstep(-0.05, 0.20, -dot(n, normalize(v)));
    if (more.y > 0.0 && frame.room_mid.w < 0.5) { much *= smoothstep(more.y * 0.8, more.y, length(place)); }
    if (much <= 0.0) { continue; }
    let layer = u32(more.z);
    let dots = frame.shake.z;
    let mid = at * 0.5 + 0.5;
    var way = vec2f(cos(turn), sin(turn));
    // first: how far away is what stands between?
    let wide = clamp(ahead.w * (z / max(more.x, 0.25) - 1.0) / span * 0.5, 1.5 / dots, 0.12);
    var sum = 0.0;
    var many = 0.0;
    let first = max(looks * 2 / 3, 5);
    for (var i = 0; i < first; i++) {
      let r = sqrt((f32(i) + 0.5) / f32(first)) * wide;
      let there = frame.cubes[0].w / max(textureLoad(lamp_depths, vec2i(clamp(mid + way * r, vec2f(0.0), vec2f(0.9999)) * dots), layer, 0), 1e-9);
      if (there < z - 0.02) { sum += there; many += 1.0; }
      way = vec2f(way.x * -0.73736888 - way.y * 0.67549030, way.x * 0.67549030 + way.y * -0.73736888);
    }
    if (many < 0.5) { continue; }
    let stands = sum / many;
    let soft = clamp(ahead.w * (z - stands) / stands / span * 0.5, 1.2 / dots, 0.12);
    var lit = 0.0;
    for (var i = 0; i < looks; i++) {
      let r = sqrt((f32(i) + 0.5) / f32(looks)) * soft;
      lit += textureSampleCompareLevel(lamp_depths, lamp_sampler, mid + way * r, layer, frame.cubes[0].w / (z - 0.02));
      way = vec2f(way.x * -0.73736888 - way.y * 0.67549030, way.x * 0.67549030 + way.y * -0.73736888);
    }
    left *= 1.0 - much * (1.0 - lit / f32(looks));
  }
  return left;
}
// How many metres of stuff the light has gone through to come here.
fn lamp_deep(cube: u32, place: vec3f, n: vec3f, turn: f32) -> f32 {
  // a few places around it, or the dots of the shadow picture would show in the glow
  let t = normalize(cross(n, select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(n.y) > 0.9)));
  let b = cross(n, t);
  let from_ = place - n * 0.0015 - frame.cubes[cube].xyz;
  let wide = max(0.0035, 1.6 * length(from_) / frame.shake.z);
  var sum = 0.0;
  for (var i = 0; i < 5; i++) {
    let a = turn + f32(i) * 1.2566371;
    let there = first_in(cube, from_ + (t * cos(a) + b * sin(a)) * wide * (0.4 + 0.3 * f32(i & 1)) );
    sum += max(there.y - there.x, 0.0);
  }
  return sum / 5.0;
}
