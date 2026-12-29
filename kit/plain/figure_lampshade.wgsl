// A figure's shadow in the light of a lamp: one side of the cube around it. Behind package figure's POSED_WGSL.
// After a change: node kit/plain/make-shader.mjs

@group(0) @binding(1) var<storage, read> figure_joints: array<vec4f>;
@group(1) @binding(0) var<uniform> side: mat4x4f;

@vertex fn vs(
  @builtin(vertex_index) vertex: u32, @location(0) corner: vec3f, @location(1) normal: vec3f,
  @location(10) joints: vec4u, @location(11) weights: vec4f, @location(12) figure: u32, @location(14) shape: u32,
) -> @builtin(position) vec4f {
  let place = figure_place(figure_rows(figure, joints, weights), figure_corner(shape, vertex, corner, normal).place);
  return side * vec4f(place, 1.0);
}
