// Before the light: depth and normals, for package lens, and how far each point moved in the picture. Behind frame.wgsl, bend.wgsl
// and lens' NORMAL_WGSL. After a change: node kit/plain/make-shader.mjs

struct Point {
  // the same to the bit as in thing.wgsl, which draws only where its depth is the one from here
  @invariant @builtin(position) at: vec4f,
  @location(0) normal: vec3f,
  // where it is in the picture and where it was, both without the shake
  @location(1) now: vec3f,
  @location(2) was: vec3f,
  // for a thin ribbon (thin.wgsl): from its middle in pixels, and half its width
  @location(3) @interpolate(linear) across: vec2f,
  @location(4) half_: f32,
}

// True in the copies of this shader that are for thin ribbons: for their depth and movement, and in the second for how much
// of each pixel they cover.
const THIN = false;
const COVER = false;

@vertex fn vs(@builtin(vertex_index) vertex: u32, @location(0) corner: vec3f, @location(1) normal: vec3f, @location(4) shine: vec4f,
  @location(5) x: vec4f, @location(6) y: vec4f, @location(7) z: vec4f,
  @location(10) much: vec4f, @location(11) more: vec4f, @location(12) how: vec4f,
  @location(13) old_x: vec4f, @location(14) old_y: vec4f, @location(15) old_z: vec4f) -> Point {
  // on a thin ribbon (thin.wgsl): the same corner as in thing.wgsl, to the bit, or the light would fail the depth test
  let long_normal = length(normal);
  let ribbon = long_normal > 1.5;
  let own = bent(vertex, corner, normal / select(1.0, long_normal, ribbon), much, more, how, max(-shine.r, 0.0));
  var c = vec4f(own.place, 1.0);
  var place = vec3f(dot(x, c), dot(y, c), dot(z, c));
  let a = vec3f(x.x, y.x, z.x);
  let b = vec3f(x.y, y.y, z.y);
  let d = vec3f(x.z, y.z, z.z);
  var out: Point;
  out.normal = a * (own.normal.x / dot(a, a)) + b * (own.normal.y / dot(b, b)) + d * (own.normal.z / dot(d, d));
  // how it moved is told of the middle of a ribbon: its corners are turned to the eye anew each time
  var base = corner;
  out.across = vec2f(0.0);
  out.half_ = 1000.0;
  if (THIN && ribbon) {
    base = corner - posed_side(vertex, corner, shine.gba, much, more, how);
    c = vec4f(bent(vertex, base, normal / long_normal, much, more, how, max(-shine.r, 0.0)).place, 1.0);
    let mid = vec3f(dot(x, c), dot(y, c), dot(z, c));
    let t = thinned(mid, place - mid, out.normal, long_normal - 2.0);
    out.at = frame.matrix * vec4f(t.place, 1.0);
    out.normal = thin_normal(out.normal, place - mid, frame.eye.xyz - mid, t.half_);
    out.across = t.across;
    out.half_ = t.half_;
    place = mid;
  } else { out.at = frame.matrix * vec4f(place, 1.0); }
  out.now = (frame.steady * vec4f(place, 1.0)).xyw;
  var o = c;
  // on joints, in another shape than before, or swaying
  if (u32(how.z) > 15u || (how.w != 0.0 && shine.r < 0.0)) { o = vec4f(bent_before(vertex, base, normal, much, more, how, max(-shine.r, 0.0)), 1.0); }
  out.was = (frame.before * vec4f(dot(old_x, o), dot(old_y, o), dot(old_z, o), 1.0)).xyw;
  return out;
}

@fragment fn fs(p: Point) -> @location(0) vec4f {
  let cover = thin_cover(length(p.across), p.half_);
  // laid over each other by the blending: what is left of the pixel is what all of them leave
  if (COVER) { return vec4f(1.0, 1.0, 1.0, cover); }
  if (THIN && cover < FAINT) { discard; }
  let way = (p.now.xy / p.now.z - p.was.xy / max(p.was.z, 0.001)) * vec2f(0.5, -0.5);
  return vec4f(clamp(way, vec2f(-1.0), vec2f(1.0)), pack_normal(normalize(p.normal)));
}
