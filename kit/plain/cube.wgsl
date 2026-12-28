// Looking into the six sides around a point, and what a lamp's flame throws of shadow. Whoever takes this in has `lamp_depths`
// (texture_depth_2d_array) and `lamp_sampler` (sampler_comparison). Behind frame.wgsl. After a change: node kit/plain/make-shader.mjs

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
fn lamp_open(cube: u32, place: vec3f) -> f32 { return passes(cube, place - frame.cubes[cube].xyz, 0.004); }

// How much of the flame a point sees. The flame has a size: what stands near a wall has a sharp shadow there, and what stands near
// the flame a wide soft one.
fn lamp_shadow(cube: u32, place: vec3f, n: vec3f, size: f32, turn: f32, looks: i32) -> f32 {
  let out_ = place - frame.cubes[cube].xyz;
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
    let r = sqrt((f32(i) + 0.5) / f32(first)) * wide;
    let d = mid + (t * way.x + b * way.y) * r;
    let along = clamp(facing / min(dot(d, n), -0.02), 0.75, 1.15);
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
    // on along the surface, or a slope would lie in its own shadow
    let along = clamp(facing / min(dot(d, n), -0.02), 0.75, 1.15);
    lit += passes(cube, d * far * along, 0.004 + soft * 0.03);
    way = vec2f(way.x * -0.73736888 - way.y * 0.67549030, way.x * 0.67549030 + way.y * -0.73736888);
  }
  return lit / f32(looks);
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
