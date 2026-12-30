// Through the lens: what isn't at the distance it is set to grows soft, and what moves while the shutter is open is drawn out. Behind frame.wgsl. After a change: node kit/plain/make-shader.mjs

@group(1) @binding(0) var light: texture_2d<f32>;
@group(1) @binding(1) var normals: texture_2d<f32>;
@group(1) @binding(2) var depth_seen: texture_depth_2d;
@group(1) @binding(3) var soft_: sampler;

struct Spot {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vs(@builtin(vertex_index) i: u32) -> Spot {
  // one triangle over the whole picture; uv from the top left
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Spot(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}

fn deep_at(uv: vec2f) -> f32 {
  let size = vec2f(textureDimensions(depth_seen));
  let d = textureLoad(depth_seen, vec2i(clamp(uv * size, vec2f(0.0), size - 1.0)), 0);
  return select(1e4, frame.matrix[3].z / d, d > 0.0);
}
// How wide a dot becomes, in pixels of the screen. Below 0 it is nearer than what is sharp.
var<private> set_to: f32;
// What is near stays readable: hands, and words that hang before the eyes, are blurred a quarter as much. With a true lens (`Film.glass`, sea_at.w)
// near things grow as soft as far ones, and all of it up to 3.2 hundredths of the picture's height instead of one.
fn soft_by(z: f32) -> f32 {
  let glass = frame.sea_at.w;
  let widest = 1.0 + 2.1 * glass;
  return clamp((z - set_to) / z * frame.film.y * select(1.0, mix(0.25, 1.0, glass), z < set_to), -widest, widest) * frame.screen.y * 0.0105;
}

const LOOKS = 28;
// So wide a blur needs more of them, or it is a pattern of dots.
const GLASS_LOOKS = 64;
// Where only the turning eye blurs, so many are enough: a quick turn blurs the whole screen at once.
const FEWEST = 9.0;
// A true lens: what is nearer than the sharp distance is a layer of its own that lies over the rest. As much of it is there as the lens sees
// past its edge, so it melts away and one looks through its rim at what is behind.
// What is only a little nearer than sharp counts as sharp: beside something very near the first look lands past its own small round, and nothing
// would find it but what lies behind.
fn through_glass(at: vec2f, here: vec3f, z: f32, own: f32, most: f32, turn: f32, way: vec2f) -> vec3f {
  let edge = -max(0.5, sqrt(0.5 / f32(GLASS_LOOKS)) * most + 0.5);
  let is_near = own < edge;
  var near = vec4f(here, 1.0) * 0.001;
  var there = vec4f(here, 1.0) * select(1.0 + 1.0 / max(own * own, 0.5), 0.001, is_near);
  var covers = 0.0;
  var dir = vec2f(cos(turn), sin(turn));
  for (var i = 0; i < GLASS_LOOKS; i++) {
    let r = sqrt((f32(i) + 0.5) / f32(GLASS_LOOKS)) * most;
    let along = fract((f32(i) + 0.5) * 0.61803399 + turn) - 0.5;
    let uv = clamp(at + dir * r * frame.screen.zw + way * along, vec2f(0.0), vec2f(1.0));
    let deep = deep_at(uv);
    let soft = soft_by(deep);
    let c = textureSampleLevel(light, soft_, uv, 0.0).rgb;
    if (soft < edge) {
      // its light is spread over a round of its own size, which may be smaller than the one that is looked at
      let w = smoothstep(r - 1.0, r + 0.5, -soft) * pow(most / max(-soft, 1.0), 2.0);
      near += vec4f(c, 1.0) * w;
      covers += w;
    } else {
      var its = abs(soft);
      // what lies behind doesn't run over what is sharp before it
      if (deep > z * 1.02) { its = min(its, abs(own)); }
      there += vec4f(c, 1.0) * select(smoothstep(r - 1.0, r + 0.5, its + select(0.0, 1.0, r < 1.0)), 1.0, is_near);
    }
    dir = vec2f(dir.x * -0.73736888 - dir.y * 0.67549030, dir.x * 0.67549030 + dir.y * -0.73736888);
  }
  return mix(there.rgb / there.a, near.rgb / near.a, clamp(covers / f32(GLASS_LOOKS), 0.0, 1.0));
}
@fragment fn fs(s: Spot) -> @location(0) vec4f {
  let here = textureSampleLevel(light, soft_, s.uv, 0.0).rgb;
  set_to = frame.film.x;
  if (set_to < 0.05) {
    // set to what is in the middle of the picture, the very middle most
    var near = vec2f(0.0);
    for (var i = 0; i < 24; i++) {
      let r = sqrt((f32(i) + 0.5) / 24.0);
      let a = f32(i) * 2.39996323;
      near += vec2f(1.0 / max(deep_at(vec2f(0.5) + vec2f(cos(a) * frame.screen.y * frame.screen.z, sin(a)) * r * 0.13), 0.3), 1.0) * (1.25 - r);
    }
    set_to = near.y / near.x;
  }
  let z = deep_at(s.uv);
  let own = soft_by(z);
  var way = textureLoad(normals, vec2i(s.uv * vec2f(textureDimensions(normals))), 0).xy * frame.film.z;
  let far = length(way * frame.screen.xy);
  way *= min(1.0, frame.screen.y * 0.03 / max(far, 0.001));
  // something soft in front may reach over here
  var most = abs(own);
  let turn = fract(52.9829189 * fract(dot(s.at.xy, vec2f(0.06711056, 0.00583715)))) * 6.2831853;
  if (frame.sea_at.w > 0.0) {
    // so far that every dot asks in directions of its own, or the soft edge ends as if cut off
    for (var i = 0; i < 20; i++) {
      let a = f32(i) * 2.39996323 + turn;
      let r = frame.screen.y * 0.0105 * (1.0 + 2.1 * frame.sea_at.w) * sqrt((f32(i) + 0.5) / 20.0);
      let c = -soft_by(deep_at(s.uv + vec2f(cos(a), sin(a)) * r * frame.screen.zw));
      if (c > r) { most = max(most, c); }
    }
  } else {
    for (var i = 0; i < 8; i++) {
      let a = f32(i) * 0.785398 + 0.3;
      let r = frame.screen.y * select(0.0085, 0.0045, (i & 1) == 0);
      let c = soft_by(deep_at(s.uv + vec2f(cos(a), sin(a)) * r * frame.screen.zw));
      if (c < 0.0) { most = max(most, -c); }
    }
  }
  if (most < 0.6 && far < 0.7) { return vec4f(here, 1.0); }
  if (frame.sea_at.w > 0.0 && most >= 0.6) { return vec4f(through_glass(s.uv, here, z, own, most, turn, way), 1.0); }
  // one look for each dot that the blur is long
  let looks = select(i32(clamp(far, FEWEST, f32(LOOKS))), LOOKS, most >= 0.6);
  var sum = vec4f(here, 1.0) * (1.0 + 1.0 / max(own * own, 0.5));
  var dir = vec2f(cos(turn), sin(turn));
  for (var i = 0; i < looks; i++) {
    let r = sqrt((f32(i) + 0.5) / f32(looks)) * most;
    let along = fract((f32(i) + 0.5) * 0.61803399 + turn) - 0.5;
    let uv = clamp(s.uv + dir * r * frame.screen.zw + way * along, vec2f(0.0), vec2f(1.0));
    let there = deep_at(uv);
    var its = abs(soft_by(there));
    // what lies behind doesn't run over what is sharp before it
    if (there > z * 1.02) { its = min(its, abs(own)); }
    let w = smoothstep(r - 1.0, r + 0.5, its + select(0.0, 1.0, r < 1.0));
    let c = textureSampleLevel(light, soft_, uv, 0.0).rgb;
    sum += vec4f(c, 1.0) * w;
    dir = vec2f(dir.x * -0.73736888 - dir.y * 0.67549030, dir.x * 0.67549030 + dir.y * -0.73736888);
  }
  return vec4f(sum.rgb / sum.a, 1.0);
}
