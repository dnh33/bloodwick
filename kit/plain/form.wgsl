// Before the light: depth and normals, for package lens, and how far each point moved in the picture. Behind frame.wgsl
// and lens' NORMAL_WGSL. After a change: node kit/plain/make-shader.mjs

struct Point {
  // the same to the bit as in thing.wgsl, which draws only where its depth is the one from here
  @invariant @builtin(position) at: vec4f,
  @location(0) normal: vec3f,
  // where it is in the picture and where it was, both without the shake
  @location(1) now: vec3f,
  @location(2) was: vec3f,
}

@vertex fn vs(@location(0) corner: vec3f, @location(1) normal: vec3f,
  @location(5) x: vec4f, @location(6) y: vec4f, @location(7) z: vec4f,
  @location(10) old_x: vec4f, @location(11) old_y: vec4f, @location(12) old_z: vec4f) -> Point {
  let c = vec4f(corner, 1.0);
  let place = vec3f(dot(x, c), dot(y, c), dot(z, c));
  let a = vec3f(x.x, y.x, z.x);
  let b = vec3f(x.y, y.y, z.y);
  let d = vec3f(x.z, y.z, z.z);
  var out: Point;
  out.at = frame.matrix * vec4f(place, 1.0);
  out.normal = a * (normal.x / dot(a, a)) + b * (normal.y / dot(b, b)) + d * (normal.z / dot(d, d));
  out.now = (frame.steady * vec4f(place, 1.0)).xyw;
  out.was = (frame.before * vec4f(dot(old_x, c), dot(old_y, c), dot(old_z, c), 1.0)).xyw;
  return out;
}

@fragment fn fs(p: Point) -> @location(0) vec4f {
  let way = (p.now.xy / p.now.z - p.was.xy / max(p.was.z, 0.001)) * vec2f(0.5, -0.5);
  return vec4f(clamp(way, vec2f(-1.0), vec2f(1.0)), pack_normal(normalize(p.normal)));
}
