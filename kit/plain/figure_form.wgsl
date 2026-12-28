// A figure before the light: depth and normals. Behind frame.wgsl, lens' NORMAL_WGSL, form.wgsl (its `vs` under another name) and package
// figure's POSED_WGSL. After a change: node kit/plain/make-shader.mjs

@group(0) @binding(1) var<storage, read> figure_joints: array<vec4f>;

// A figure is moved by its joints, not by poses: thing.wgsl's and form.wgsl's own corners stay as they are, and these two
// stand in for bend.wgsl, whose storage would take the place of the joints'.
struct Bent { place: vec3f, normal: vec3f }
fn bent(v: u32, corner: vec3f, normal: vec3f, much: vec4f, more: vec4f, how: vec4f, loose: f32) -> Bent { return Bent(corner, normal); }
fn bent_by(v: u32, corner: vec3f, normal: vec3f, much: vec4f, more: vec4f, how: vec4f, loose: f32, back: u32) -> Bent { return Bent(corner, normal); }

@vertex fn vs(
  @builtin(vertex_index) vertex: u32, @location(0) corner: vec3f, @location(1) normal: vec3f,
  @location(10) joints: vec4u, @location(11) weights: vec4f, @location(12) figure: u32, @location(14) shape: u32,
) -> Point {
  let r = figure_rows(figure, joints, weights);
  let c = figure_corner(shape, vertex, corner, normal);
  let place = figure_place(r, c.place);
  var out: Point;
  out.at = frame.matrix * vec4f(place, 1.0);
  out.normal = figure_normal(r, c.normal);
  // its own movement isn't known: only the camera's
  out.now = (frame.steady * vec4f(place, 1.0)).xyw;
  out.was = (frame.before * vec4f(place + frame.moved.xyz, 1.0)).xyw;
  return out;
}
