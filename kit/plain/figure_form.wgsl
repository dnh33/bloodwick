// A figure before the light: depth and normals. Behind frame.wgsl, lens' NORMAL_WGSL, form.wgsl (its `vs` under another name) and package
// figure's POSED_WGSL. After a change: node kit/plain/make-shader.mjs

@group(0) @binding(1) var<storage, read> figure_joints: array<vec4f>;

// A figure is moved by its joints, not by poses: thing.wgsl's and form.wgsl's own corners stay as they are, and these
// stand in for bend.wgsl, whose storage would take the place of the joints'.
struct Bent { place: vec3f, normal: vec3f }
fn posed_side(v: u32, corner: vec3f, side: vec3f, much: vec4f, more: vec4f, how: vec4f) -> vec3f { return side; }
fn bent(v: u32, corner: vec3f, normal: vec3f, much: vec4f, more: vec4f, how: vec4f, loose: f32) -> Bent { return Bent(corner, normal); }
fn bent_before(v: u32, corner: vec3f, normal: vec3f, much: vec4f, more: vec4f, how: vec4f, loose: f32) -> vec3f { return corner; }

@vertex fn vs(
  @builtin(vertex_index) vertex: u32, @location(0) corner: vec3f, @location(1) normal: vec3f,
  @location(10) joints: vec4u, @location(11) weights: vec4f, @location(12) figure: u32, @location(14) shape: u32,
  // its joints and its shape in the picture before, or those of now
  @location(5) old_figure: u32, @location(6) old_shape: u32,
) -> Point {
  let r = figure_rows(figure, joints, weights);
  let c = figure_corner(shape, vertex, corner, normal);
  let place = figure_place(r, c.place);
  var out: Point;
  out.at = frame.matrix * vec4f(place, 1.0);
  out.normal = figure_normal(r, c.normal);
  out.now = (frame.steady * vec4f(place, 1.0)).xyw;
  // joints of now are seen from the eye of now, and those of before from the eye of before
  var old = place + frame.moved.xyz;
  if (old_figure != figure) { old = figure_place(figure_rows(old_figure, joints, weights), figure_corner(old_shape, vertex, corner, normal).place); }
  out.was = (frame.before * vec4f(old, 1.0)).xyw;
  return out;
}
