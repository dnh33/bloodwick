// Bodies of smoke and fog (kit.Body): each ray walks through them, so they have depth, curl as they rise, and are lit where they are by the
// flames, whose shadows cut into them. Half the size of the light, into a picture of their own. Behind frame.wgsl, the sun's functions,
// air.wgsl, cube.wgsl, room.wgsl and known.wgsl. After a change: node kit/plain/make-shader.mjs

@group(2) @binding(0) var depth_seen: texture_depth_2d;
@group(2) @binding(1) var lamp_depths: texture_depth_2d_array;
@group(2) @binding(2) var lamp_sampler: sampler_comparison;
@group(2) @binding(3) var around: texture_2d<f32>;
@group(2) @binding(4) var light_before: texture_2d<f32>;
@group(2) @binding(5) var soft_: sampler;
@group(2) @binding(6) var small_depths: texture_depth_2d_array;

struct Body {
  @builtin(position) at: vec4f,
  @location(0) place: vec3f,
  // the middle of its foot, and what it is: 0 rises, 1 lies
  @location(1) @interpolate(flat) foot: vec4f,
  // what rises: half as wide as at its foot and at its top; what lies: half as wide and as deep. Then how high, and metres a second
  @location(2) @interpolate(flat) size: vec4f,
  // where its top is carried, and how much it curls
  @location(3) @interpolate(flat) leans: vec4f,
  // its colour, and the share of light that a metre of it takes
  @location(4) @interpolate(flat) color: vec4f,
  // which one it is, how far it has come, and how much of it the fog it stands in lets through at its foot and at its top
  @location(5) @interpolate(flat) more: vec4f,
}

// The box around it, from its foot.
fn low_of(size: vec4f, leans: vec4f, lies: bool) -> vec3f {
  if (lies) { return vec3f(-size.x, 0.0, -size.y); }
  let round = size.y * (1.0 + 2.4 * leans.w);
  return vec3f(min(leans.x, 0.0) - round, 0.0, min(leans.z, 0.0) - round);
}
fn high_of(size: vec4f, leans: vec4f, lies: bool) -> vec3f {
  if (lies) { return vec3f(size.x, size.z, size.y); }
  let round = size.y * (1.0 + 2.4 * leans.w);
  return vec3f(max(leans.x, 0.0) + round, size.z, max(leans.z, 0.0) + round);
}

@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) foot: vec4f, @location(1) size: vec4f, @location(2) leans: vec4f, @location(3) color: vec4f, @location(4) more: vec4f) -> Body {
  // the box's far sides, so that it is there also for an eye within it: two triangles for each of six sides
  let side = i / 6u;
  let k = i % 6u;
  let a = select(0.0, 1.0, k == 1u || k == 2u || k == 4u);
  let b = select(0.0, 1.0, k == 2u || k == 4u || k == 5u);
  let c = f32(side & 1u);
  let turned = select(vec2f(a, b), vec2f(b, a), c == 0.0);
  var corner = vec3f(c, turned);
  if (side / 2u == 1u) { corner = vec3f(turned.y, c, turned.x); }
  if (side / 2u == 2u) { corner = vec3f(turned, c); }
  let lies = foot.w == 1.0;
  let place = foot.xyz + mix(low_of(size, leans, lies), high_of(size, leans, lies), corner);
  return Body(frame.matrix * vec4f(place, 1.0), place, foot, size, leans, color, more);
}

fn chance(c: vec3i) -> f32 {
  var h = u32(c.x) * 0xc4d1e96bu + u32(c.y) * 0x8f27b5d3u + u32(c.z) * 0xe5a90c17u;
  h = (h ^ (h >> 15u)) * 0x9d3c6f2bu;
  h ^= h >> 14u;
  return f32(h >> 8u) / 16777216.0;
}
// Soft chance in space, 0 to 1.
fn cloud(p: vec3f) -> f32 {
  let c = vec3i(floor(p));
  let f = fract(p);
  let k = f * f * (3.0 - 2.0 * f);
  let a = mix(mix(chance(c), chance(c + vec3i(1, 0, 0)), k.x), mix(chance(c + vec3i(0, 1, 0)), chance(c + vec3i(1, 1, 0)), k.x), k.y);
  let b = mix(mix(chance(c + vec3i(0, 0, 1)), chance(c + vec3i(1, 0, 1)), k.x), mix(chance(c + vec3i(0, 1, 1)), chance(c + vec3i(1, 1, 1)), k.x), k.y);
  return mix(a, b, k.z);
}

// Half as wide as what rises is, so high up.
fn wide_at(p: Body, s: f32) -> f32 { return mix(p.size.x, p.size.y, pow(clamp(s, 0.0, 1.0), 1.35)); }
// Where its middle is, so high up: a still thread first, then it sways, and what sways climbs with it.
fn middle_at(p: Body, y: f32) -> vec2f {
  let s = clamp(y / p.size.z, 0.0, 1.0);
  let climbs = (y - p.size.w * frame.more.w) / (p.size.y * 3.2);
  let sway = vec2f(cloud(vec3f(climbs, p.more.x, 0.5)), cloud(vec3f(climbs, p.more.x, 7.5))) - 0.5;
  return p.leans.xz * s * sqrt(s) + sway * p.size.y * 3.0 * p.leans.w * smoothstep(0.02, 0.55, s);
}
// How much is at a place, from its foot, 0 to 1 and a little more.
fn rises(p: Body, at: vec3f) -> f32 {
  let s = at.y / p.size.z;
  if (s <= 0.0 || s >= 1.0) { return 0.0; }
  let r = wide_at(p, s);
  var q = at.xz - middle_at(p, at.y);
  if (dot(q, q) > r * r * 4.0) { return 0.0; }
  // it rolls in on itself: moved by chance, and what comes out moved again
  let big = 1.0 / (p.size.y * 1.15);
  let up = at.y - p.size.w * frame.more.w;
  let loose = p.leans.w * smoothstep(0.03, 0.40, s);
  let v = vec3f(q.x, up * 0.8, q.y) * big + p.more.x;
  let first = vec2f(cloud(v), cloud(v + 19.3)) - 0.5;
  let w = v + vec3f(first.x, 0.35 * first.y, first.y) * 2.2;
  let second = vec2f(cloud(w * 1.9 + 5.1), cloud(w * 1.9 + 37.7)) - 0.5;
  q += (first * 1.1 + second * 0.7) * r * loose;
  let off = dot(q, q) / (r * r);
  if (off >= 1.0) { return 0.0; }
  // thin sheets, folded: dense where the chance crosses its middle
  let sheet = 1.0 - abs(cloud(w * 1.5 + vec3f(first.x, second.x, second.y) * 1.6 + 11.0) * 2.0 - 1.0);
  let folds = mix(1.0, 0.05 + 2.2 * pow(sheet, 8.0), smoothstep(0.04, 0.35, s) * min(p.leans.w, 1.0));
  // the same smoke over more and more air
  let thin = pow(p.size.x / r, 0.5);
  let come = 1.0 - smoothstep(p.more.y * 0.75, p.more.y, at.y);
  return (1.0 - off) * (1.0 - off) * folds * thin * come * smoothstep(0.0, 0.012, s) * (1.0 - smoothstep(0.55, 1.0, s));
}
fn lies(p: Body, at: vec3f) -> f32 {
  let s = at.y / p.size.z;
  if (s < 0.0 || s >= 1.0) { return 0.0; }
  let side = abs(at.xz) / p.size.xy;
  let edge = max(side.x, side.y);
  if (edge >= 1.0) { return 0.0; }
  let big = 1.0 / clamp(p.size.z * 0.75, 0.12, 2.0);
  let t = frame.more.w * p.size.w;
  let v = vec3f(at.x + t, at.y * 1.7 - t * 0.25, at.z + t * 0.6) * big + p.more.x;
  let first = vec2f(cloud(v * 0.7), cloud(v * 0.7 + 19.3)) - 0.5;
  let n = cloud(v + vec3f(first.x, 0.4 * first.y, first.y) * 2.4 * p.leans.w) * 0.68 + cloud(v * 2.7 + vec3f(first.y, first.x, -first.x) * 3.0 * p.leans.w + 5.0) * 0.32;
  // its top is no plane: it swells up where there is much, and is torn at the sides
  let rim = smoothstep(0.55, 1.0, edge);
  return smoothstep(0.0, 0.5, n * 1.45 - s * 0.85 - rim * 0.95 - 0.20) * (1.0 - smoothstep(0.7, 1.0, s)) * (1.0 - smoothstep(0.8, 1.0, edge));
}
fn much(p: Body, at: vec3f) -> f32 {
  if (p.foot.w == 1.0) { return lies(p, at); }
  return rises(p, at);
}
// How much goes on in nearly the same way, and a part to all sides: smoke before a flame glows.
fn onward(c: f32) -> f32 {
  let d = 1.3025 - 1.1 * c;
  return (0.6975 / (d * sqrt(d)) * 0.6 + 0.4) / (4.0 * PI);
}

// Beyond the last map of its shadows the sun counts as shining. Within a room that is wrong.
fn indoors(at: vec3f) -> bool { return frame.room_low.w > 0.5 && all(at > frame.room_low.xyz) && all(at < frame.room_high.xyz); }

@fragment fn fs(p: Body) -> @location(0) vec4f {
  let way = normalize(p.place - frame.eye.xyz);
  let o = frame.eye.xyz - p.foot.xyz;
  let lying = p.foot.w == 1.0;
  let e = select(way, vec3f(1e-6), abs(way) < vec3f(1e-6));
  let t1 = (low_of(p.size, p.leans, lying) - o) / e;
  let t2 = (high_of(p.size, p.leans, lying) - o) / e;
  var near = max(max(max(min(t1.x, t2.x), min(t1.y, t2.y)), min(t1.z, t2.z)), 0.02);
  let uv = p.at.xy * 2.0 * frame.size.zw;
  let there = far_at(uv) / max(dot(way, frame.ahead.xyz), 1e-4);
  var far = min(min(min(max(t1.x, t2.x), max(t1.y, t2.y)), max(t1.z, t2.z)), there);
  if (!lying) {
    // only where the thread can be: around the point in which the ray passes its middle
    let flat_ = max(dot(way.xz, way.xz), 1e-6);
    var mid = clamp(-dot(o.xz, way.xz) / flat_, near, max(far, near));
    for (var i = 0; i < 2; i++) { mid = clamp(dot(middle_at(p, o.y + way.y * mid) - o.xz, way.xz) / flat_, near, max(far, near)); }
    let y = o.y + way.y * mid;
    let r = wide_at(p, y / p.size.z) * (1.0 + 0.95 * p.leans.w * smoothstep(0.03, 0.40, y / p.size.z)) + p.size.x * 0.5;
    let half_ = r / sqrt(flat_);
    near = max(near, mid - half_);
    far = min(far, mid + half_);
  }
  if (far <= near) { return vec4f(0.0); }
  let steps = 10 + i32(frame.right.w) * 5;
  let step_ = (far - near) / f32(steps);
  let turn = grain_at(p.at.xy);
  // what comes from all sides is the same nearly everywhere
  var all = ambient_from(vec3f(0.0, 1.0, 0.0)) * 0.5 + ambient_from(-way) * 0.5;
  if (frame.room_low.w > 0.5) { all = (room_light(vec3f(0.0), vec3f(0.0, 1.0, 0.0), 1.0) * 0.5 + room_light(vec3f(0.0), way, 1.0) * 0.5) * 0.25; }
  let day = dot(sun.sun_light.rgb, vec3f(1.0)) > 0.0;
  var left = 1.0;
  var sum = vec3f(0.0);
  // where most of what is seen of it hangs
  var place = vec3f(0.0);
  for (var i = 0; i < steps; i++) {
    let t = near + (f32(i) + turn) * step_;
    let q = o + way * t;
    // nothing hangs right on the eye
    let dense = much(p, q) * smoothstep(0.03, 0.35, t);
    if (dense <= 0.001) { continue; }
    let at = q + p.foot.xyz;
    var light = all;
    var most = vec3f(0.0);
    var to_most = vec3f(0.0);
    for (var j = 0u; j < u32(frame.nebula.w); j++) {
      let lamp = frame.lamps[j * 2u];
      let to = lamp.xyz - at;
      let d = length(to);
      let reach = clamp(1.0 - pow(d / lamp.w, 4.0), 0.0, 1.0);
      let beam = in_cone(j, -to / max(d, 0.001));
      if (reach * beam <= 0.0) { continue; }
      let more = frame.lamp_more[j];
      var open = 1.0;
      if (more.x >= 0.0) { open = mix(1.0, lamp_open(u32(more.x), at), more.z); }
      let its = frame.lamps[j * 2u + 1u].rgb * (beam * reach * reach / (d * d + 0.02) * open * onward(dot(way, to / max(d, 0.001))));
      if (dot(its, vec3f(1.0)) > dot(most, vec3f(1.0))) { light += most; most = its; to_most = to / max(d, 0.001); } else { light += its; }
    }
    // the side that is turned to the strongest light is brighter than what lies behind it
    let deep = select(wide_at(p, q.y / p.size.z), p.size.z * 0.5, lying) * 0.55;
    light += most * exp(-much(p, q + to_most * deep) * p.color.w * deep * 1.6);
    if (day && !(indoors(at) && !sun_known(at))) { light += sun.sun_light.rgb * (sun_shadow_by(at, vec3f(0.0), p.at.xy, 1) * onward(dot(way, sun.to_sun.xyz))); }
    let gone = exp(-dense * p.color.w * step_);
    sum += light * (left * (1.0 - gone));
    place += at * (left * (1.0 - gone));
    left *= gone;
    if (left < 0.01) { break; }
  }
  let cover = 1.0 - left;
  if (cover < 0.0005) { return vec4f(0.0); }
  // light goes to and fro within it before it comes out: nearly twice what one bounce gives
  let seen = in_haze(p.color.rgb * sum * 1.9 / cover, place / cover - frame.eye.xyz);
  let through = mix(p.more.z, p.more.w, clamp((place.y / cover - p.foot.y) / p.size.z, 0.0, 1.0));
  return vec4f(min(seen, vec3f(60.0)), cover * through);
}
