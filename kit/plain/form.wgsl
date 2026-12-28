// Before the light: depth and normals, for package lens, and how far each point moved in the picture. Behind frame.wgsl, bend.wgsl
// and lens' NORMAL_WGSL. After a change: node kit/plain/make-shader.mjs

struct Point {
  // the same to the bit as in thing.wgsl, which draws only where its depth is the one from here
  @invariant @builtin(position) at: vec4f,
  @location(0) normal: vec3f,
  // where it is in the picture and where it was, both without the shake
  @location(1) now: vec3f,
  @location(2) was: vec3f,
}

@vertex fn vs(@builtin(vertex_index) vertex: u32, @location(0) corner: vec3f, @location(1) normal: vec3f, @location(4) shine: vec4f,
  @location(5) x: vec4f, @location(6) y: vec4f, @location(7) z: vec4f,
  @location(10) much: vec4f, @location(11) more: vec4f, @location(12) how: vec4f,
  @location(13) old_x: vec4f, @location(14) old_y: vec4f, @location(15) old_z: vec4f) -> Point {
  let own = bent(vertex, corner, normal, much, more, how, max(-shine.r, 0.0));
  let c = vec4f(own.place, 1.0);
  let place = vec3f(dot(x, c), dot(y, c), dot(z, c));
  let a = vec3f(x.x, y.x, z.x);
  let b = vec3f(x.y, y.y, z.y);
  let d = vec3f(x.z, y.z, z.z);
  var out: Point;
  out.at = frame.matrix * vec4f(place, 1.0);
  out.normal = a * (own.normal.x / dot(a, a)) + b * (own.normal.y / dot(b, b)) + d * (own.normal.z / dot(d, d));
  out.now = (frame.steady * vec4f(place, 1.0)).xyw;
  var o = c;
  // on joints, in another shape than before, or swaying
  if (u32(how.z) > 15u || (how.w != 0.0 && shine.r < 0.0)) { o = vec4f(bent_before(vertex, corner, normal, much, more, how, max(-shine.r, 0.0)), 1.0); }
  out.was = (frame.before * vec4f(dot(old_x, o), dot(old_y, o), dot(old_z, o), 1.0)).xyw;
  return out;
}

@fragment fn fs(p: Point) -> @location(0) vec4f {
  let way = (p.now.xy / p.now.z - p.was.xy / max(p.was.z, 0.001)) * vec2f(0.5, -0.5);
  return vec4f(clamp(way, vec2f(-1.0), vec2f(1.0)), pack_normal(normalize(p.normal)));
}
