// What walls and things give back: rays from each point through the depth of the picture. Where they meet something its light of the
// picture before counts, else what the mirror in the room's middle saw there. Mixed with what was found before. Half the size. Behind
// frame.wgsl, room.wgsl and lens' NORMAL_WGSL. After a change: node kit/plain/make-shader.mjs

@group(1) @binding(0) var depth_seen: texture_depth_2d;
@group(1) @binding(1) var normals: texture_2d<f32>;
@group(1) @binding(2) var light_before: texture_2d<f32>;
@group(1) @binding(3) var around: texture_2d<f32>;
@group(1) @binding(4) var kept: texture_2d<f32>;
@group(1) @binding(5) var soft_: sampler;

struct Spot {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vs(@builtin(vertex_index) i: u32) -> Spot {
  // one triangle over the whole picture; uv from the top left
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Spot(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}

@fragment fn fs(s: Spot) -> @location(0) vec4f {
  let z = far_at(s.uv);
  if (z > 1000.0) { return vec4f(0.0, 0.0, 0.0, 1000.0); }
  let p = s.uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0) - frame.shake.xy;
  let place = (frame.ahead.xyz + frame.right.xyz * p.x + frame.up.xyz * p.y) * z;
  let n = unpack_normal(textureLoad(normals, vec2i(s.uv * vec2f(textureDimensions(normals))), 0).zw);
  let t = normalize(cross(n, select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(n.y) > 0.9)));
  let b = cross(n, t);
  let rays = i32(frame.work.y);
  var sum = vec3f(0.0);
  let one = grain_at(s.at.xy);
  let two = grain_at(s.at.yx + 23.0);
  for (var i = 0; i < rays; i++) {
    let k = fract(one + (f32(i) + 0.5) * 0.61803399);
    let a = 6.2831853 * fract(two + (f32(i) + 0.5) * 0.75487767);
    let r = sqrt(k);
    let way = normalize(t * (r * cos(a)) + b * (r * sin(a)) + n * sqrt(max(1.0 - k, 0.02)));
    let hit = traced(place + n * (0.004 + z * 0.002), way, 1.6, i32(frame.work.z), fract(one * 7.0 + f32(i) * 0.37));
    // one bright spot isn't let through whole: it would twinkle
    let seen = hit.rgb / (1.0 + max(hit.r, max(hit.g, hit.b)) * 0.12);
    sum += select(room_light(place, way, 0.5), seen, hit.a > 0.0);
  }
  let now = sum / f32(max(rays, 1));
  let old = was_at(place);
  var much = 1.0;
  var was = vec4f(0.0);
  if (frame.moved.w > 0.5 && all(old.xy > vec2f(0.0)) && all(old.xy < vec2f(1.0))) {
    was = textureSampleLevel(kept, soft_, old.xy, 0.0);
    much = select(1.0, max(0.07, 1.0 / (frame.moved.w + 1.0)), abs(was.a - old.z) < 0.06 * old.z + 0.02);
  }
  return vec4f(max(mix(was.rgb, now, much), vec3f(0.0)), z);
}
