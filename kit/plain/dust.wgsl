// The air of the room in the light: along each ray, how much light the smoke and dust there throw into the eye. The lamps' and the
// sun's shadows cut it into shafts. Half the size. Behind frame.wgsl, the sun's functions, cube.wgsl and room.wgsl. After a change: node kit/plain/make-shader.mjs

@group(2) @binding(0) var depth_seen: texture_depth_2d;
@group(2) @binding(1) var lamp_depths: texture_depth_2d_array;
@group(2) @binding(2) var lamp_sampler: sampler_comparison;
@group(2) @binding(3) var around: texture_2d<f32>;
@group(2) @binding(4) var light_before: texture_2d<f32>;
@group(2) @binding(5) var soft_: sampler;
@group(2) @binding(6) var small_depths: texture_depth_2d_array;

struct Spot {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vs(@builtin(vertex_index) i: u32) -> Spot {
  // one triangle over the whole picture; uv from the top left
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Spot(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}

fn chance(c: vec3i) -> f32 {
  var h = u32(c.x) * 0x8da6b343u + u32(c.y) * 0xd8163841u + u32(c.z) * 0xcb1ab31fu;
  h = (h ^ (h >> 13u)) * 0x9e3779b1u;
  return f32((h ^ (h >> 16u)) >> 8u) / 16777216.0;
}
fn cloudy(p: vec3f) -> f32 {
  let c = vec3i(floor(p));
  let f = fract(p);
  let k = f * f * (3.0 - 2.0 * f);
  var sum = 0.0;
  for (var i = 0; i < 8; i++) {
    let o = vec3i(i & 1, (i >> 1) & 1, i >> 2);
    let w = mix(1.0 - k, k, vec3f(o));
    sum += chance(c + o) * w.x * w.y * w.z;
  }
  return sum;
}
// How much goes on in nearly the same way (Henyey and Greenstein), and a part to all sides.
fn onward(c: f32) -> f32 {
  let g = frame.air.y;
  let d = max(1.0 + g * g - 2.0 * g * c, 0.01);
  return ((1.0 - g * g) / (d * sqrt(d)) * 0.7 + 0.3) / (4.0 * PI);
}
// Whether a map of the sun's shadows holds this place. Beyond the last one `sun_shadow_by` says all is lit, which would fill a closed nave with sun.
fn sun_known(rel: vec3f) -> bool {
  let count = u32(sun.maps.x);
  for (var c = 0u; c < count; c++) {
    let k = sun.cascades[c];
    let q = abs(vec2f(dot(rel, k.right.xyz) + k.right.w, dot(rel, k.up.xyz) + k.up.w));
    if (dot(rel, k.depth.xyz) + k.depth.w < 0.999 && max(q.x, q.y) < 0.87) { return true; }
  }
  return count == 0u;
}
@fragment fn fs(s: Spot) -> @location(0) vec4f {
  let z = far_at(s.uv);
  let p = s.uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0) - frame.shake.xy;
  let ray = frame.ahead.xyz + frame.right.xyz * p.x + frame.up.xyz * p.y;
  let long = length(ray);
  let way = ray / long;
  let far = min(z * long, frame.finer.w);
  let steps = i32(frame.air.w);
  let start = grain_at(s.at.xy);
  var left = 1.0;
  var sum = vec3f(0.0);
  // what comes from all sides is the same nearly everywhere
  let all = room_light(vec3f(0.0), vec3f(0.0, 1.0, 0.0), 1.0) * 0.5 + room_light(vec3f(0.0), way, 1.0) * 0.5;
  var before = 0.0;
  for (var i = 0; i < steps; i++) {
    // nearer steps are closer together
    let k = (f32(i) + start) / f32(steps);
    let next = far * pow((f32(i) + 1.0) / f32(steps), 1.35);
    let t = far * pow(k, 1.35);
    let at = way * t;
    let world = at + sun.eye.xyz;
    let drift = vec3f(0.05, -0.035, 0.03) * frame.more.w;
    let cloud = cloudy(world * 1.7 + drift) * 0.65 + cloudy(world * 4.9 - drift * 2.3) * 0.35;
    let thick = frame.air.x * mix(1.0, smoothstep(0.25, 0.78, cloud) * 2.0, frame.air.z);
    var light = all * 0.25;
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
      light += frame.lamps[j * 2u + 1u].rgb * (beam * reach * reach / (d * d + 0.02) * open * onward(dot(way, to / max(d, 0.001))));
    }
    if (dot(sun.sun_light.rgb, vec3f(1.0)) > 0.0 && (t < 9.0 || sun_known(at))) { light += sun.sun_light.rgb * (sun_shadow_by(at, vec3f(0.0), s.at.xy, 1) * onward(dot(way, sun.to_sun.xyz)) * frame.shake.w); }
    let gone = exp(-thick * (next - before));
    sum += light * (left * (1.0 - gone));
    left *= gone;
    before = next;
  }
  return vec4f(min(sum, vec3f(60.0)), left);
}
