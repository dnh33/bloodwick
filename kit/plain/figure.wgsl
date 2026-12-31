// A figure's corners in the light: the same surface as a thing's, on joints. Behind frame.wgsl, the sun's functions, air.wgsl,
// stuff.wgsl, thing.wgsl (its `vs` under another name) and package figure's POSED_WGSL. After a change: node kit/plain/make-shader.mjs

@group(0) @binding(1) var<storage, read> figure_joints: array<vec4f>;
// for each figure its tint as light, and its glow
@group(0) @binding(2) var<storage, read> figure_looks: array<vec4f>;

// A figure is moved by its joints, not by poses: thing.wgsl's and form.wgsl's own corners stay as they are, and these
// stand in for bend.wgsl, whose storage would take the place of the joints'.
struct Bent { place: vec3f, normal: vec3f }
fn posed_side(v: u32, corner: vec3f, side: vec3f, much: vec4f, more: vec4f, how: vec4f) -> vec3f { return side; }
fn bent(v: u32, corner: vec3f, normal: vec3f, much: vec4f, more: vec4f, how: vec4f, loose: f32) -> Bent { return Bent(corner, normal); }

@vertex fn vs(
  @builtin(vertex_index) vertex: u32,
  @location(0) corner: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f, @location(3) paint: vec4f, @location(4) shine: vec4f,
  @location(10) joints: vec4u, @location(11) weights: vec4f, @location(12) figure: u32, @location(13) number: u32, @location(14) shape: u32,
) -> Point {
  let r = figure_rows(figure, joints, weights);
  let c = figure_corner(shape, vertex, corner, normal);
  let place = figure_place(r, c.place);
  let look = figure_looks[number];
  let a = vec3f(r.a.x, r.b.x, r.c.x);
  let b = vec3f(r.a.y, r.b.y, r.c.y);
  let d = vec3f(r.a.z, r.b.z, r.c.z);
  let long = max(vec3f(length(a), length(b), length(d)), vec3f(1e-9));
  var out: Point;
  out.at = frame.matrix * vec4f(place, 1.0);
  out.place = place;
  out.normal = figure_normal(r, c.normal);
  out.color = paint.rgb * look.rgb;
  out.glow = max(shine.rgb, vec3f(0.0)) * look.rgb * MADE_TO_SHINE * max(1.0 + look.a, 0.0);
  out.uv = uv;
  out.surface = vec2f(paint.a - floor(max(paint.a, 0.0) * 0.4999) * 2.0, shine.a);
  // in metres, and by the corner as it was made: so the pattern of a cloth goes along with an arm
  out.within = corner * long;
  out.half_size = long * 0.5;
  out.kind = vec4u(0u, select(0u, u32(max(-uv.x - 1.0, 0.0)), uv.y < -0.5), 0u, 0u);
  out.side_x = a / long.x;
  out.side_y = b / long.y;
  out.side_z = d / long.z;
  // RESTS
  return out;
}
